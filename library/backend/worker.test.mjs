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
  // Operators can check real grants locally without committing or printing LINE subjects.
  const enrolledSubjects = (process.env.LIBRARY_TEST_ADMIN_SUBJECTS ?? '').split(',')
    .map(subject => subject.trim()).filter(Boolean);
  const identities = new Map(['test-a', 'test-b', 'test-admin'].map(token => [token, token]));
  const adminTokens = ['test-admin'];
  for (const [index, subject] of enrolledSubjects.entries()) {
    const token = 'enrolled-test-' + index;
    identities.set(token, subject);
    adminTokens.push(token);
  }
  const runtime = new Miniflare({
    modules: true,
    scriptPath: fileURLToPath(new URL('./worker.js', import.meta.url)),
    compatibilityDate: '2026-05-01',
    d1Databases: { DB: 'rinan-library-test' },
    bindings: { APP_ORIGIN: appOrigin, LINE_CHANNEL_ID: channelId, LOAN_DAYS: '14', ADMIN_IDS: 'test-admin', PUBLIC_BORROWING_ENABLED: 'true' },
    outboundService: async request => {
      assert.equal(request.url, 'https://api.line.me/oauth2/v2.1/verify');
      assert.equal(request.method, 'POST');
      const params = new URLSearchParams(await request.text());
      assert.equal(params.get('client_id'), channelId);
      const token = params.get('id_token');
      if (token === 'wrong-channel') return Response.json({ sub: 'test-admin', aud: '0000000000' });
      if (!identities.has(token)) return Response.json({}, { status: 400 });
      return Response.json({ sub: identities.get(token), aud: channelId });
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
    assert.deepEqual(await health.json(), { ok: true, publicBorrowingEnabled: true });
    assert.equal(health.headers.get('cache-control'), 'no-store');
    const preflight = await api('/api/borrow', null, { method: 'OPTIONS' });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get('access-control-allow-origin'), appOrigin);
    const denied = await api('/api/borrow', null, { method: 'OPTIONS', origin: 'https://unrelated.test' });
    assert.equal(denied.status, 403);
    assert.equal(denied.headers.get('access-control-allow-origin'), null);
    for (const [path, method] of [
      ['/api/me/account', 'GET'], ['/api/me/contact', 'GET'], ['/api/me/contact', 'PUT'],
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
    assert.equal(latest[0].available, 0);
    assert.equal(latest[0].status, '限館內閱讀');
    const shelf = await (await api('/api/shelf-status')).json();
    assert.equal(shelf.filter(book => book.status === '限館內閱讀').length, 17);
    for (const id of ['book-159','book-160','book-161','book-162','book-193','book-194','book-197']) {
      assert.equal(shelf.find(b => b.id === id)?.status, '限館內閱讀');
    }
    assert.ok(shelf.every(book => Object.keys(book).sort().join(',') === 'id,status'));
    assert.deepEqual(await (await api('/api/books?q=%25_', 'test-a')).json(), []);
  });

  await t.test('two readers compete for the last copy, with private records and a 14-day due date', async () => {
    const users = ['test-a', 'test-b'];
    assert.equal((await api('/api/borrow','test-a',{ids:['book-001']})).status,403);
    for (const [i,id] of users.entries()) await db.batch([
      db.prepare('INSERT OR IGNORE INTO members(id) VALUES (?)').bind(id),
      db.prepare('INSERT INTO library_profiles VALUES (?,?,?,?)').bind(id,'090000000'+i,id+'@example.org',id),
      db.prepare('INSERT INTO library_line_links VALUES (?,?)').bind(id,id),
    ]);
    assert.equal((await api('/api/borrow','test-a',{ids:['book-001','book-117']})).status,409);
    for (const id of ['book-159','book-160','book-161','book-162','book-193','book-194','book-197']) assert.equal((await api('/api/borrow','test-a',{ids:[id]})).status,409);
    const results = await Promise.all(users.map(async user => {
      const response = await api('/api/borrow', user, { ids: ['book-001'] });
      return { status: response.status, ok: response.ok, body: await response.json() };
    }));
    assert.deepEqual(results.map(res => res.status).sort(), [200, 409]);
    const shelf = await (await api('/api/shelf-status')).json();
    assert.equal(shelf.find(book => book.id === 'book-001').status, '已出借');
    const winner = results.findIndex(res => res.ok);
    const borrower = users[winner];
    const other = users[1 - winner];

    const [loan] = await (await api('/api/me/loans', borrower)).json();
    const { due } = results[winner].body;
    assert.equal(Date.parse(due) - Date.parse(loan.borrowed_at), 14 * 86400000);
    assert.equal(loan.member_id, undefined);
    assert.deepEqual(await (await api('/api/me/loans', other)).json(), []);
    assert.equal((await api('/api/return',borrower,{ids:[loan.id]})).status,403);
    assert.equal((await api('/api/admin/return',borrower,{ids:[loan.id]})).status,403);
    assert.equal((await (await api('/api/admin/return',adminTokens[0],{ids:[loan.id]})).json()).changed,1);
    assert.equal((await (await api('/api/admin/return',adminTokens[0],{ids:[loan.id]})).json()).changed,0);
    assert.equal((await (await api('/api/me/loans',borrower)).json())[0].stamp,1);
    assert.equal((await db.prepare("SELECT actor FROM events WHERE loan_id=? AND action='return'").bind(loan.id).first()).actor,identities.get(adminTokens[0]));
  });

  await t.test('overdue blocks borrowing until a staff check-in, without awarding a stamp', async () => {
    assert.equal((await api('/api/borrow','test-a',{ids:['book-003']})).status,200);
    const loan=await db.prepare("SELECT id FROM loans WHERE book_id='book-003'").first();
    await db.prepare("UPDATE loans SET due_at='2020-01-01T00:00:00Z' WHERE id=?").bind(loan.id).run();
    assert.equal((await api('/api/borrow','test-a',{ids:['book-004']})).status,409);
    await api('/api/admin/return',adminTokens[0],{ids:[loan.id]});
    assert.equal((await (await api('/api/me/loans','test-a')).json()).find(row=>row.id===loan.id).stamp,0);
    assert.equal((await api('/api/borrow','test-a',{ids:['book-004']})).status,200);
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

  await t.test('only staff can update lending policy and log follow-ups',async()=>{
    const path='/api/admin/catalog';
    const save=(token,ids,roomOnly)=>api(path,token,{method:'POST',body:JSON.stringify({ids,roomOnly})});
    assert.equal((await save('test-a',['book-005'],true)).status,403);
    assert.equal((await save(adminTokens[0],['book-005','book-006'],true)).status,200);
    assert.equal((await api('/api/borrow','test-a',{ids:['book-005']})).status,409);
    assert.equal((await save(adminTokens[0],['book-005'],false)).status,200);
    assert.equal((await api('/api/borrow','test-a',{ids:['book-005']})).status,200);
    const loan=await db.prepare("SELECT id FROM loans WHERE book_id='book-005'").first();
    const opts={method:'POST',body:JSON.stringify({id:loan.id,note:'已約定面交'})};
    assert.equal((await api('/api/admin/followup','test-a',opts)).status,403);
    assert.equal((await api('/api/admin/followup',adminTokens[0],opts)).status,200);
    const staff=await (await api('/api/admin/loans',adminTokens[0])).json();
    assert.match(staff.find(r=>r.id===loan.id).followups,/已約定面交/);
  });
  await t.test('account status comes only from the verified LINE identity', async () => {
    for (const token of [...adminTokens, 'test-b']) {
      const response = await api('/api/me/account?member=test-admin', token);
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('cache-control'), 'no-store');
      const account = await response.json();
      assert.ok(account.memberId === identities.get(token));
      assert.equal(account.isAdmin, adminTokens.includes(token));
    }
  });

  await t.test('readers manage their own optional contacts; staff only see open loans', async () => {
    await db.prepare("INSERT INTO library_chat_links VALUES ('test-b','bot-reader',0)").run();
    const endpoint = '/api/me/contact';
    const baseline = { lineReminder: false, phone: '', email: '', officialAccountId: null, pushConfigured: false };
    const prefs = { lineReminder: true, phone: '0900-000-001', email: 'reader@example.org' };
    const save = (value, token = 'test-b') => api(endpoint, token, { method: 'PUT', body: JSON.stringify(value) });
    const preflight = await api(endpoint, null, { method: 'OPTIONS' });
    assert.equal(preflight.status, 204);
    assert.match(preflight.headers.get('access-control-allow-methods'), /PUT/);
    assert.deepEqual(await (await api(endpoint, 'test-b')).json(), baseline);
    const response = await save(prefs);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ...baseline, ...prefs });
    assert.deepEqual(await (await api(endpoint + '?memberId=test-b','test-a')).json(), baseline);
    assert.equal((await save({ ...prefs, memberId: 'test-a' })).status, 400);
    assert.equal((await save({ ...prefs, lineReminder: 'yes' })).status, 400);
    assert.equal((await save({ ...prefs, phone: '123xxx' })).status, 400);
    assert.equal((await save({ ...prefs, email: 'invalid' })).status, 400);

    const borrow = await api('/api/borrow','test-b',{ids:['book-003']});
    assert.equal(borrow.status, 200);
    const receipt = (await borrow.json()).loans[0];
    assert.match(receipt.contact_code, /^[0-9A-F]{8}$/);
    assert.equal(receipt.book_id, 'book-003');
    const loans = await (await api('/api/me/loans','test-b')).json();
    const mine = loans.find(row => row.book_id === receipt.book_id);
    assert.equal(mine.contact_code, receipt.contact_code);
    assert.equal(mine.contact_phone, undefined);
    const staff = async () => (await (await api('/api/admin/loans','test-admin')).json()).find(row => row.id === mine.id);
    const visible = await staff();
    assert.equal(visible.contact_code, receipt.contact_code);
    assert.equal(visible.contact_phone, "0900000001");
    assert.equal(visible.contact_email, "test-b@example.org");
    assert.equal((await api('/api/admin/return',adminTokens[0],{ids:[mine.id]})).status, 200);
    const closed = await staff();
    assert.equal(closed.contact_email, null);
    assert.equal(closed.contact_phone, null);
    assert.deepEqual(await (await save({ lineReminder: false, phone: '', email: '' })).json(), baseline);
    assert.equal(await db.prepare('SELECT 1 FROM member_contacts WHERE member_id=?').bind('test-b').first(), null);
  });

  await t.test('both staff endpoints require a verified administrator and bypass caches', async () => {
    for (const path of ['/api/admin/loans', '/api/admin/events']) {
      assert.equal((await api(path, 'wrong-channel')).status, 401);
      assert.equal((await api(path, 'test-a')).status, 403);
      for (const token of adminTokens) {
        const response = await api(path, token);
        assert.equal(response.status, 200);
        assert.equal(response.headers.get('cache-control'), 'no-store');
        assert.ok((await response.json()).length > 0);
      }
    }
  });
});
