import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Miniflare, Response as WorkerResponse } from 'miniflare';
import worker from './worker.js';

const origin = 'https://www.rinancommons.com';
const closed = {
  code: 'BORROWING_NOT_OPEN',
  error: '借閱服務尚未開放，開放時間將另行公告。',
};

test('new loans fail closed before authentication, JSON parsing or database access', async () => {
  for (const value of [undefined, '', 'false', 'TRUE', '1', true, false]) {
    let protectedReads = 0;
    const env = { APP_ORIGIN: origin, PUBLIC_BORROWING_ENABLED: value };
    for (const field of ['DB', 'LINE_CHANNEL_ID']) Object.defineProperty(env, field, {
      get() { protectedReads++; throw Error('Borrowing reached a protected dependency'); },
    });
    const response = await worker.fetch(new Request('https://library.test/api/borrow', {
      method: 'POST', headers: { Origin: origin, Authorization: 'Bearer old-browser-token' },
      body: '{invalid-json',
    }), env, {});
    assert.equal(response.status, 503, String(value));
    assert.deepEqual(await response.json(), closed);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(response.headers.get('access-control-allow-origin'), origin);
    assert.equal(protectedReads, 0);
  }
  const enabled = await worker.fetch(new Request('https://library.test/api/borrow', {
    method: 'POST', headers: { Origin: origin },
  }), { APP_ORIGIN: origin, PUBLIC_BORROWING_ENABLED: 'true', DB: {} }, {});
  assert.equal(enabled.status, 401, 'Only the explicit string true opens the authenticated borrowing path');
});

test('the pause keeps public stock, private loan history and authorized staff check-in usable', async t => {
  let authenticationRequests = 0;
  const runtime = new Miniflare({
    modules: true,
    scriptPath: fileURLToPath(new URL('./worker.js', import.meta.url)),
    compatibilityDate: '2026-05-01',
    d1Databases: ['DB'],
    bindings: { APP_ORIGIN: origin, LINE_CHANNEL_ID: 'test-channel', ADMIN_IDS: 'staff' },
    outboundService: async request => {
      authenticationRequests++;
      assert.equal(request.url, 'https://api.line.me/oauth2/v2.1/verify');
      const identity = new URLSearchParams(await request.text()).get('id_token');
      return ['reader', 'staff'].includes(identity)
        ? WorkerResponse.json({ sub: identity, aud: 'test-channel' })
        : WorkerResponse.json({}, { status: 400 });
    },
  });
  t.after(() => runtime.dispose());
  const db = await runtime.getD1Database('DB');
  const parser = new DatabaseSync(':memory:');
  try {
    let rest = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8').trim();
    while (rest) {
      const statement = parser.prepare(rest);
      statement.run();
      await db.prepare(statement.sourceSQL).run();
      rest = rest.slice(statement.sourceSQL.length).trim();
    }
  } finally { parser.close(); }
  await db.batch([
    db.prepare("INSERT INTO members(id) VALUES ('reader')"),
    db.prepare("INSERT INTO books(id,title,copies) VALUES ('book-001','既有館藏',1),('book-002','另一冊',1)"),
    db.prepare("INSERT INTO loans(id,member_id,book_id,borrowed_at,due_at) VALUES ('existing-loan','reader','book-001','2026-12-01T00:00:00Z','2099-12-15T00:00:00Z')"),
  ]);
  const api = (path, identity, body) => runtime.dispatchFetch('https://library.test' + path, {
    method: body ? 'POST' : 'GET',
    headers: { Origin: origin, ...(identity ? { Authorization: 'Bearer ' + identity } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const snapshot = async () => Promise.all(['members', 'books', 'loans', 'events'].map(async table =>
    [table, (await db.prepare('SELECT * FROM ' + table + ' ORDER BY id').all()).results]));
  const before = await snapshot();
  assert.deepEqual(await (await api('/api/health')).json(), { ok: true, publicBorrowingEnabled: false });
  const status = async () => (await (await api('/api/shelf-status')).json()).find(row => row.id === 'book-001').status;
  assert.equal(await status(), '已出借');
  for (const identity of [undefined, 'reader', 'staff']) {
    const response = await api('/api/borrow', identity, { ids: ['book-002'] });
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), closed);
  }
  assert.equal(authenticationRequests, 0);
  assert.deepEqual(await snapshot(), before, 'Paused borrow attempts must not alter any existing circulation records');
  assert.equal((await api('/api/me/loans')).status, 401);
  const history = await (await api('/api/me/loans', 'reader')).json();
  assert.equal(history.length, 1);
  assert.equal(history[0].id, 'existing-loan');
  assert.equal((await api('/api/admin/return', 'reader', { ids: ['existing-loan'] })).status, 403);
  assert.equal(await status(), '已出借');
  const returned = await api('/api/admin/return', 'staff', { ids: ['existing-loan'] });
  assert.equal(returned.status, 200);
  assert.deepEqual(await returned.json(), { changed: 1 });
  assert.equal(await status(), '可借閱');
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM loans').first()).n, 1);
  assert.ok((await db.prepare("SELECT returned_at FROM loans WHERE id='existing-loan'").first()).returned_at);
});
