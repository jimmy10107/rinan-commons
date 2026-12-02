import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Miniflare, Response } from 'miniflare';
import { catalogSql, readShelfCatalog } from './sync-books.mjs';

const appOrigin = 'https://www.rinancommons.com';
const channelId = '2012936362';
const workerUrl = 'https://rinan-library.test';
const catalog = readShelfCatalog();
const schema = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');

function sqlStatements(source, parser) {
  const statements = [];
  for (let rest = source.trim(); rest;) {
    const statement = parser.prepare(rest);
    statements.push(statement.sourceSQL);
    statement.run();
    rest = rest.slice(statement.sourceSQL.length).trim();
  }
  return statements;
}

test('borrowing and authorization against a local Workers D1 binding', async t => {
  const runtime = new Miniflare({
    modules: true,
    scriptPath: fileURLToPath(new URL('./worker.js', import.meta.url)),
    compatibilityDate: '2026-05-01',
    d1Databases: { DB: 'rinan-library-test' },
    bindings: { APP_ORIGIN: appOrigin, LINE_CHANNEL_ID: channelId, LOAN_DAYS: '14', ADMIN_IDS: 'test-admin' },
    outboundService: async request => {
      assert.equal(request.url, 'https://api.line.me/oauth2/v2.1/verify');
      assert.equal(request.method, 'POST');
      const params = new URLSearchParams(await request.text());
      assert.equal(params.get('client_id'), channelId);
      const token = params.get('id_token');
      if (token === 'wrong-channel') return Response.json({ sub: 'test-other', aud: '0000000000' });
      if (!['test-a', 'test-b', 'test-admin'].includes(token)) return Response.json({}, { status: 400 });
      return Response.json({ sub: token, aud: channelId });
    },
  });
  t.after(() => runtime.dispose());

  const db = await runtime.getD1Database('DB');
  const parser = new DatabaseSync(':memory:');
  const statements = sqlStatements(schema + '\n' + catalogSql(catalog, { preserveStock: true }), parser);
  parser.close();
  await db.batch(statements.map(text => db.prepare(text)));

  function api(path, token, { origin = appOrigin, method, ids, body } = {}) {
    return runtime.dispatchFetch(workerUrl + path, {
      method: method ?? (ids ? 'POST' : 'GET'),
      headers: {
        Origin: origin,
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...(ids || body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: ids ? JSON.stringify({ ids }) : body,
    });
  }

  await t.test('health, origin policy and LINE verification on protected routes', async () => {
    const health = await api('/api/health');
    assert.equal(health.status, 200);
    assert.deepEqual(await health.json(), { ok: true });
    assert.equal(health.headers.get('cache-control'), 'no-store');
    const preflight = await api('/api/borrow', null, { method: 'OPTIONS' });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get('access-control-allow-origin'), appOrigin);
    const denied = await api('/api/borrow', null, { method: 'OPTIONS', origin: 'https://unrelated.test' });
    assert.equal(denied.status, 403);
    assert.equal(denied.headers.get('access-control-allow-origin'), null);
    for (const [path, method] of [
      ['/api/books', 'GET'], ['/api/me/loans', 'GET'], ['/api/admin/loans', 'GET'],
      ['/api/admin/events', 'GET'], ['/api/borrow', 'POST'], ['/api/return', 'POST'],
    ]) assert.equal((await api(path, null, { method })).status, 401);
    assert.equal((await api('/api/me/loans', 'invalid')).status, 401);
    assert.equal((await api('/api/me/loans', 'wrong-channel')).status, 401);
    assert.equal((await api('/api/borrow', 'test-a', { method: 'POST', body: '{' })).status, 400);
    assert.equal((await db.prepare('SELECT COUNT(*) AS count FROM members').first()).count, 0);
  });

  await t.test('official shelf numbers and covers match the imported catalog', async () => {
    for (const book of catalog) {
      if (book.cover) assert.ok(existsSync(new URL('../../public' + book.cover, import.meta.url)), book.id);
    }
    const rows = await (await api('/api/books', 'test-a')).json();
    assert.equal(rows.length, Math.min(200, catalog.length));
    const titleSearch = encodeURIComponent('攀向沒有頂點的山');
    const latest = await (await api('/api/books?q=' + titleSearch, 'test-a')).json();
    assert.equal(latest[0].id, 'book-132');
    assert.equal(latest[0].available, 1);
    assert.deepEqual(await (await api('/api/books?q=%25_', 'test-a')).json(), []);
  });

  await t.test('two readers compete for the last copy, with private records and a 14-day due date', async () => {
    const users = ['test-a', 'test-b'];
    const results = await Promise.all(users.map(user => api('/api/borrow', user, { ids: ['book-001'] })));
    assert.deepEqual(results.map(res => res.status).sort(), [200, 409]);
    const winner = results.findIndex(res => res.ok);
    const borrower = users[winner];
    const other = users[1 - winner];

    const [loan] = await (await api('/api/me/loans', borrower)).json();
    const { due } = await results[winner].json();
    assert.equal(Date.parse(due) - Date.parse(loan.borrowed_at), 14 * 86400000);
    assert.equal(loan.member_id, undefined);
    assert.deepEqual(await (await api('/api/me/loans', other)).json(), []);
    assert.equal((await (await api('/api/return', other, { ids: [loan.id] })).json()).changed, 0);
    assert.equal((await (await api('/api/return', borrower, { ids: [loan.id] })).json()).changed, 1);
    assert.equal((await (await api('/api/return', borrower, { ids: [loan.id] })).json()).changed, 0);
  });

  await t.test('failed batches roll back and repeat borrowing cannot use multiple copies', async () => {
    const bad = await api('/api/borrow', 'test-b', { ids: ['book-002', 'missing-book'] });
    assert.equal(bad.status, 409);
    assert.equal((await db.prepare("SELECT COUNT(*) AS count FROM loans WHERE book_id = 'book-002'").first()).count, 0);
    await db.prepare("UPDATE books SET copies = 2 WHERE id = 'book-002'").run();
    const latest = catalog.find(book => book.id === 'book-002');
    const sql = catalogSql([latest], { preserveStock: true });
    await db.prepare(sql).run();
    assert.equal((await db.prepare("SELECT copies FROM books WHERE id = 'book-002'").first()).copies, 2);
    assert.equal((await api('/api/borrow', 'test-b', { ids: ['book-002'] })).status, 200);
    assert.equal((await api('/api/borrow', 'test-b', { ids: ['book-002'] })).status, 409);
    assert.equal((await api('/api/borrow', 'test-a', { ids: ['book-002'] })).status, 200);
  });

  await t.test('both staff endpoints require the configured administrator and bypass caches', async () => {
    for (const path of ['/api/admin/loans', '/api/admin/events']) {
      assert.equal((await api(path, 'test-a')).status, 403);
      const response = await api(path, 'test-admin');
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('cache-control'), 'no-store');
      assert.ok((await response.json()).length > 0);
    }
  });
});
