import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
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
  process.env.GOOGLE_OAUTH_CLIENT_SECRET = 'test-client-secret';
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

  const start = await visit('/oauth/start');
  assert.equal(start.status, 302);
  assert.match(start.headers.get('set-cookie'), /HttpOnly; Secure; SameSite=Lax/);
  const authorize = new URL(start.headers.get('location'));
  assert.equal(authorize.searchParams.get('code_challenge_method'), 'S256');
  assert.ok(authorize.searchParams.get('state'));
  assert.ok(authorize.searchParams.get('nonce'));
  assert.equal((await visit('/oauth/callback?state=wrong&code=wrong')).status, 400);
  assert.equal((await visit('/logout', { method: 'POST' })).status, 403);

  const workbook = Buffer.from(await createWorkbook({
    events: [{ occurred: '2026-12-10 02:16:00', path: '/', event: 'rinan_control_click', item: 'home-plan-visit' }],
    ranking: [{ page: '/', item: 'home-plan-visit', clicks: '1' }],
    funnel: { viewed: 1, ready: 1, selected: 1, submitted: 1, completed: 0 },
  }, { from: '2026-12-10', to: '2026-12-10', page: '' }));
  assert.equal(workbook.subarray(0, 4).toString('hex'), '504b0304');
  assert.ok(workbook.includes(Buffer.from('xl/worksheets/sheet4.xml')));

});
