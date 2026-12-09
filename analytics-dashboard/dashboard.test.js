import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { OAuth2Client } from 'google-auth-library';
import { filters } from './data.js';

test('filters use Taiwan dates and reject invalid or excessive query ranges', () => {
  const now = new Date('2026-12-09T17:00:00Z');
  assert.deepEqual(filters({}, now), { from: '2026-12-04', to: '2026-12-10', page: '' });
  assert.equal(filters({ from: '2026-11-31' }, now), null);
  assert.equal(filters({ from: '2026-11-08' }, now), null);
  assert.equal(filters({ page: '/private/' }, now), null);
});

test('dashboard and Excel require a signed session even when OAuth is configured', async t => {
  process.env.VERCEL = '1';
  process.env.GOOGLE_OAUTH_CLIENT_ID = 'test-client';
  process.env.ANALYTICS_ALLOWED_EMAILS = 'allowed@example.com';
  process.env.ANALYTICS_AUTH_SECRET = 'a'.repeat(32);
  const { default: app, createWorkbook } = await import('./server.js');
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const base = 'http://127.0.0.1:' + server.address().port;
  const visit = (path, options) => fetch(base + path, { redirect: 'manual', ...options });

  const dashboard = await visit('/');
  assert.equal(dashboard.status, 302);
  assert.equal(dashboard.headers.get('location'), '/login');
  assert.equal(dashboard.headers.get('cache-control'), 'private, no-store');
  assert.equal((await visit('/export.xlsx')).status, 401);
  assert.equal((await visit('/export.xlsx', { headers: { Cookie: '__Host-rinan_session=fake' } })).status, 401);

  const login = await visit('/login');
  assert.equal(login.status, 200);
  const html = await login.text();
  const nonce = html.match(/data-nonce="([A-Za-z0-9_-]+)"/)[1];
  assert.match(html, /data-login_uri="https:\/\/analytics\.rinancommons\.com\/oauth\/callback"/);
  const cookie = login.headers.get('set-cookie');
  assert.match(cookie, /HttpOnly; Secure; SameSite=None/);
  const cookieHeader = cookie.split(';')[0] + '; g_csrf_token=csrf-test';
  const submit = (csrf = 'csrf-test') => visit('/oauth/callback', {
    method: 'POST', headers: { Cookie: cookieHeader },
    body: new URLSearchParams({ g_csrf_token: csrf, credential: 'test-credential' }),
  });
  const user = { sub: 'test-user', email: 'allowed@example.com', email_verified: true, nonce };
  const verifier = t.mock.method(OAuth2Client.prototype, 'verifyIdToken', async ({ idToken, audience }) => {
    assert.equal(audience, 'test-client');
    assert.equal(idToken, 'test-credential');
    return { getPayload: () => user };
  });
  assert.equal((await submit('wrong')).status, 400);
  assert.equal(verifier.mock.callCount(), 0);
  const success = await submit();
  assert.equal(success.status, 303);
  assert.equal(success.headers.get('location'), '/');
  assert.match(success.headers.getSetCookie().find(value => value.startsWith('__Host-rinan_session=')), /HttpOnly; Secure; SameSite=Lax/);
  user.email = 'outside@example.com';
  assert.equal((await submit()).status, 403);
  user.email = 'allowed@example.com';
  user.email_verified = false;
  assert.equal((await submit()).status, 403);
  user.email_verified = true;
  user.nonce = 'unrelated';
  assert.equal((await submit()).status, 403);
  verifier.mock.mockImplementation(async () => { throw new Error('test token verification failed'); });
  assert.equal((await submit()).status, 401);
  assert.equal((await visit('/logout', { method: 'POST' })).status, 403);

  const workbook = Buffer.from(await createWorkbook({
    events: [{ occurred: '2026-12-10 02:16:00', path: '/', event: 'rinan_control_click', item: 'home-plan-visit' }],
    ranking: [{ page: '/', item: 'home-plan-visit', clicks: '1' }],
    funnel: { home: 1, visit: 1, directions: 0 },
  }, { from: '2026-12-10', to: '2026-12-10', page: '' }));
  assert.equal(workbook.subarray(0, 4).toString('hex'), '504b0304');
  assert.ok(workbook.includes(Buffer.from('xl/worksheets/sheet4.xml')));

});
