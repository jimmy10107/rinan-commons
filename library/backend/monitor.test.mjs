import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Miniflare, Response } from 'miniflare';
import worker from './worker.js';
import { libraryMonitor, libraryReport, parseReportPage, reportKeyConfigured } from './monitor.mjs';

const origin = 'https://www.rinancommons.com';
const base = 'https://library.test';
const reportPath = '/api/integrations/library-report';
const reportKey = 'test-only-report-key-0123456789-abcdef';
const now = Date.parse('2026-12-03T02:00:00.000Z'); // Taipei 10:00
const hour = 3600000;
const due = '2026-12-04T08:00:00.000Z';
const schema = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');
const loanFields = ['loanId','contactCode','bookId','title','borrowedAt','dueAt','effectiveDueAt',
  'returnedAt','overdue','renewal','dueReminderStatus','overdueReminderStatus'].sort();
const cursorFor = value => Buffer.from(JSON.stringify(value)).toString('base64url');

test('report parameters are bounded, opaque and never accept credentials in the URL', () => {
  assert.deepEqual(parseReportPage(new URLSearchParams()), { limit: 200, cursor: null });
  assert.deepEqual(parseReportPage(new URLSearchParams('limit=500')), { limit: 500, cursor: null });
  for (const input of ['limit=0','limit=501','limit=-1','limit=01','limit=1.5','limit=1e2',
    'limit=','limit=2&limit=3','cursor=','cursor=a&cursor=b','key=secret','token=secret','cursor=%FF']) {
    assert.ok(parseReportPage(new URLSearchParams(input)).error, input);
  }
  for (const value of [null, {}, [], ['bad-date','id'], ['2026-13-01T00:00:00Z','id'],
    ['2026-12-03T02:00:00.000Z',''], ['2026-12-03T02:00:00.000Z','a'.repeat(129)],
    ['2026-12-03T02:00:00.000Z','\n']]) {
    assert.ok(parseReportPage(new URLSearchParams({ cursor: cursorFor(value) })).error);
  }
  assert.ok(parseReportPage(new URLSearchParams({ cursor: 'a'.repeat(1025) })).error);
  for (const borrowed of ['2026-12-03T02:00:00.000Z','2026-12-03 02:00:00']) {
    const cursor = [borrowed, 'loan-id'];
    assert.deepEqual(parseReportPage(new URLSearchParams({ cursor: cursorFor(cursor) })), { limit: 200, cursor });
  }
});

test('missing or invalid report configuration fails closed before touching the database', async () => {
  for (const key of [undefined, '', 'x'.repeat(31), 'x'.repeat(4097), 'a'.repeat(32) + ' ']) {
    const env = { LIBRARY_REPORT_KEY: key, DB: { prepare: assert.fail } };
    assert.equal(reportKeyConfigured(env), false);
    const result = await worker.fetch(new Request(base + reportPath), env, {});
    assert.equal(result.status, 401);
    assert.equal(result.headers.get('Cache-Control'), 'no-store');
  }
});

test('monitor and report use actual local D1 records with isolated read-only authorization', async t => {
  const verifiedTokens = [];
  const runtime = new Miniflare({
    modules: true, scriptPath: fileURLToPath(new URL('./worker.js', import.meta.url)),
    compatibilityDate: '2026-05-01', d1Databases: ['DB'],
    bindings: { APP_ORIGIN: origin, LINE_CHANNEL_ID: '2012936362', ADMIN_IDS: 'staff-line',
      LIBRARY_REPORT_KEY: reportKey, PUBLIC_BORROWING_ENABLED: 'true',
      LINE_REMINDERS_ENABLED: 'true', LINE_OFFICIAL_ACCOUNT_ID: '@test-rinan',
      LINE_MESSAGING_ACCESS_TOKEN: 'not-a-real-messaging-token' },
    outboundService: async request => {
      // Any accidental notification, credential forwarding or other external call fails the test.
      assert.equal(request.url, 'https://api.line.me/oauth2/v2.1/verify');
      const params = new URLSearchParams(await request.text());
      const token = params.get('id_token');
      assert.notEqual(token, reportKey);
      verifiedTokens.push(token);
      if (token === 'staff-token') return Response.json({ sub: 'staff-line', aud: '2012936362' });
      if (token === 'reader-token') return Response.json({ sub: 'reader-line', aud: '2012936362' });
      if (token === 'wrong-channel') return Response.json({ sub: 'staff-line', aud: '0000000000' });
      return Response.json({}, { status: 400 });
    },
  });
  t.after(() => runtime.dispose());
  const db = await runtime.getD1Database('DB');
  const parser = new DatabaseSync(':memory:');
  for (let rest = schema.trim(); rest;) {
    const statement = parser.prepare(rest);
    statement.run();
    await db.prepare(statement.sourceSQL).run();
    rest = rest.slice(statement.sourceSQL.length).trim();
  }
  parser.close();
  const env = { DB: db, LIBRARY_REPORT_KEY: reportKey, LINE_REMINDERS_ENABLED: 'true',
    LINE_OFFICIAL_ACCOUNT_ID: '@test-rinan', LINE_MESSAGING_ACCESS_TOKEN: 'not-a-real-messaging-token' };
  const api = (path, token, options = {}) => runtime.dispatchFetch(base + path, {
    ...options, headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}), ...options.headers },
  });

  async function seed(id, options = {}) {
    const member = 'PRIVATE-MEMBER-' + id;
    const book = 'catalog-' + id;
    const sql = [
      db.prepare('INSERT INTO members(id) VALUES (?)').bind(member),
      db.prepare('INSERT INTO library_profiles VALUES (?,?,?,?)').bind(member, 'PRIVATE-PHONE-' + id, 'PRIVATE-EMAIL-' + id, 'PRIVATE-NAME-' + id),
      db.prepare('INSERT INTO library_line_links VALUES (?,?)').bind('PRIVATE-LINE-' + id, member),
      db.prepare('INSERT INTO member_contacts VALUES (?,?,?,?)').bind(member, options.optedIn ?? 1, 'PRIVATE-CONTACT-PHONE-' + id, 'PRIVATE-CONTACT-EMAIL-' + id),
      db.prepare('INSERT INTO books(id,title,copies) VALUES (?,?,1)').bind(book, '日南測試選書 ' + id),
      db.prepare('INSERT INTO loans(id,member_id,book_id,borrowed_at,due_at) VALUES (?,?,?,?,?)')
        .bind(id, member, book, options.borrowedAt ?? '2026-11-01T00:00:00.000Z', options.dueAt ?? due),
      db.prepare('INSERT INTO library_followups(loan_id,staff,note) VALUES (?,?,?)').bind(id, 'PRIVATE-STAFF', 'PRIVATE-NOTE-' + id),
    ];
    if (options.linked !== false) sql.push(db.prepare('INSERT INTO library_chat_links VALUES (?,?,?)').bind(member, 'PRIVATE-RECIPIENT-' + id, now));
    if (options.friend !== undefined) {
      sql.push(db.prepare('INSERT INTO library_friend_loans(loan_id,original_due) VALUES (?,?)').bind(id, options.dueAt ?? due));
      if (options.friend) sql.push(db.prepare('UPDATE library_friend_loans SET renewed=1 WHERE loan_id=?').bind(id));
    }
    if (options.returned) sql.push(db.prepare('UPDATE loans SET returned_at=? WHERE id=?').bind(new Date(now).toISOString(), id));
    for (const [option, table] of [['reminder','loan_reminders'],['lateNotice','library_late_notices']]) {
      const attempt = options[option];
      if (attempt) sql.push(db.prepare(`INSERT INTO ${table} VALUES (?,?,?,?,?)`).bind(id,
        'PRIVATE-RETRY-' + option + '-' + id, attempt.first ?? now - hour, attempt.next ?? now + hour / 4, attempt.status));
    }
    await db.batch(sql);
  }

  async function snapshot() {
    const tables = (await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY name").all()).results;
    const rows = {};
    for (const { name } of tables) {
      assert.match(name, /^[a-z_]+$/);
      rows[name] = (await db.prepare(`SELECT * FROM ${name} ORDER BY rowid`).all()).results;
    }
    return rows;
  }

  await seed('queued-due', { dueAt: '2026-12-04T15:59:59.999Z' });
  await seed('queued-overdue', { dueAt: '2026-12-02T15:59:59.999Z' });
  await seed('future', { dueAt: '2026-12-04T16:00:00.000Z' });
  await seed('same-day-past', { dueAt: '2026-12-03T01:00:00.000Z' });
  await seed('unlinked', { linked: false });
  await seed('opted-out', { optedIn: 0 });
  await seed('returned', { dueAt: '2026-12-02T15:59:59.999Z', returned: true });
  await seed('friend-pending', { dueAt: '2026-12-02T08:00:00.000Z', friend: 0 });
  await seed('pending', { reminder: { status: 'pending', next: now + 12 * hour } });
  await seed('expired', { reminder: { status: 'pending', first: now - 23 * hour } });
  await seed('accepted', { reminder: { status: 'accepted', first: now - 4 * hour } });
  await seed('failed', { reminder: { status: 'failed', first: now - 3 * hour } });
  await seed('unknown', { dueAt: '2026-12-02T15:59:59.999Z', lateNotice: { status: 'unexpected-state', first: now - 2 * hour } });
  await seed('friend-completed', { dueAt: '2026-11-16T08:00:00.000Z', friend: 1, reminder: { status: 'accepted', first: now - 5 * hour } });

  await t.test('role checks are based on verified LINE identity; the report key has no member or write powers', async () => {
    const phoneToken = 'lib.' + 'a'.repeat(64);
    await db.prepare('INSERT INTO library_sessions VALUES (?,?,?)').bind(
      createHash('sha256').update(phoneToken).digest('hex'), 'PRIVATE-MEMBER-accepted', Date.now() + hour).run();
    const before = await snapshot();
    assert.equal((await api('/api/admin/monitor')).status, 401);
    assert.equal((await api('/api/admin/monitor', 'reader-token')).status, 403);
    assert.equal((await api('/api/admin/monitor', 'wrong-channel')).status, 401);
    assert.equal((await api('/api/admin/monitor', phoneToken)).status, 403);
    const staffResponse = await api('/api/admin/monitor', 'staff-token', { headers: { Origin: origin } });
    assert.equal(staffResponse.status, 200);
    assert.equal(staffResponse.headers.get('Cache-Control'), 'no-store');
    assert.equal(staffResponse.headers.get('Access-Control-Allow-Origin'), origin);
    assert.equal((await staffResponse.json()).schemaVersion, 1);

    const verifiedBefore = verifiedTokens.length;
    for (const token of [undefined, 'bad', reportKey.slice(0, -1), reportKey + 'extra', 'staff-token', 'not-a-real-messaging-token']) {
      assert.equal((await api(reportPath, token)).status, 401);
    }
    assert.equal((await api(reportPath, reportKey, { headers: { Origin: 'https://unrelated.test' } })).status, 403);
    assert.equal((await api(reportPath + '?key=' + reportKey)).status, 401);
    assert.equal((await api(reportPath + '?key=not-allowed', reportKey)).status, 400);
    for (const method of ['POST','PUT','DELETE','PATCH']) assert.equal((await api(reportPath, reportKey, { method })).status, 405);
    for (const [path, method] of [['/api/admin/monitor','GET'],['/api/admin/loans','GET'],
      ['/api/admin/events','GET'],['/api/admin/return','POST'],['/api/admin/catalog','POST'],
      ['/api/admin/followup','POST'],['/api/me/loans','GET'],['/api/me/contact','PUT'],
      ['/api/me/line','POST'],['/api/borrow','POST'],['/api/auth/start','POST']]) {
      assert.equal((await api(path, reportKey, { method })).status, 401, path);
    }
    const response = await api(reportPath, reportKey);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    assert.equal((await response.json()).schemaVersion, 1);
    assert.equal(verifiedTokens.length, verifiedBefore);
    assert.deepEqual(await snapshot(), before);
  });

  await t.test('rollups follow final Taipei dates, opt-in/link eligibility and the sender retry horizon', async () => {
    const result = await libraryMonitor(env, now);
    assert.deepEqual(result.summary, { totalLoans: 14, openLoans: 13, returnedLoans: 1, overdueLoans: 2,
      dueSoonLoans: 9, unlinkedOpenLoans: 1, optedOutOpenLoans: 1, borrowEvents: 14, returnEvents: 1, renewEvents: 1 });
    assert.deepEqual(result.notifications, { queued: 2, pending: 1, accepted: 2, failed: 1, expired: 1, unknown: 1, needsAttention: 3 });
    assert.equal(result.generatedAt, '2026-12-03T02:00:00.000Z');
    assert.equal(result.notificationService.latestAttemptAt, now - hour);
    assert.equal(result.notificationService.cronLastRunAt, null);
    assert.equal(result.notificationService.ready, true);
    assert.equal(result.notificationService.officialAccountId, '@test-rinan');
    assert.equal(result.recentAttempts.length, 6);
    assert.equal(result.recentAttemptsLimit, 100);
    assert.equal(result.recentAttemptsTruncated, false);
    assert.equal(result.recentAttempts.find(row => row.loanId === 'expired').status, 'expired');
    assert.equal(result.recentAttempts.find(row => row.loanId === 'accepted').status, 'accepted');
    assert.equal(result.recentAttempts.find(row => row.loanId === 'unknown').kind, 'overdue');
    assert.equal(result.recentAttempts.find(row => row.loanId === 'unknown').status, 'unknown');
    for (const attempt of result.recentAttempts) assert.deepEqual(Object.keys(attempt).sort(),
      ['loanId','contactCode','title','dueAt','kind','status','firstAttemptAt','nextAttemptAt'].sort());
    const report = await libraryReport(env, { limit: 200, cursor: null }, now);
    const friend = report.loans.find(row => row.loanId === 'friend-pending');
    assert.equal(friend.effectiveDueAt, '2026-12-20T08:00:00.000Z');
    assert.equal(friend.overdue, false);
    assert.equal(friend.renewal, 'pending');
    assert.equal(report.loans.find(row => row.loanId === 'friend-completed').renewal, 'completed');
  });

  await t.test('configuration is only readiness evidence; no cron or delivery success is invented', async () => {
    for (const [key, flag] of [['LINE_MESSAGING_ACCESS_TOKEN','messagingConfigured'],
      ['LINE_OFFICIAL_ACCOUNT_ID','accountConfigured'],['LINE_REMINDERS_ENABLED','enabled'],
      ['LIBRARY_REPORT_KEY','reportConfigured']]) {
      const result = await libraryMonitor({ ...env, [key]: '' }, now);
      assert.equal(result.notificationService[flag], false);
      if (key !== 'LIBRARY_REPORT_KEY') assert.equal(result.notificationService.ready, false);
      assert.equal(result.notificationService.cronLastRunAt, null);
      assert.equal(result.notificationService.latestAttemptAt, now - hour);
    }
  });

  await t.test('explicit report field allowlists exclude identities, contacts, staff notes and retry credentials', async () => {
    const before = await snapshot();
    const report = await libraryReport(env, { limit: 200, cursor: null }, now);
    const monitor = await libraryMonitor(env, now);
    assert.deepEqual(Object.keys(report).sort(), ['schemaVersion','generatedAt','summary','notificationService','notifications','loans','pagination'].sort());
    assert.deepEqual(Object.keys(report.notificationService).sort(), ['enabled','messagingConfigured','accountConfigured','ready','reportConfigured','latestAttemptAt','cronLastRunAt'].sort());
    assert.deepEqual(Object.keys(report.pagination).sort(), ['limit','nextCursor','hasMore'].sort());
    assert.equal(report.loans.length, 14);
    for (const row of report.loans) {
      assert.deepEqual(Object.keys(row).sort(), loanFields);
      assert.match(row.borrowedAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
      assert.match(row.dueAt, /Z$/);
      assert.match(row.effectiveDueAt, /Z$/);
      if (row.returnedAt !== null) assert.match(row.returnedAt, /Z$/);
      assert.equal(typeof row.overdue, 'boolean');
    }
    for (const result of [report, monitor]) {
      const serialized = JSON.stringify(result);
      assert.doesNotMatch(serialized, /PRIVATE-|not-a-real-messaging-token|test-only-report-key/);
      assert.doesNotMatch(serialized, /"(?:member_id|memberId|recipient|phone|email|retry_key|retryKey|followups|staff|note)":/);
      assert.doesNotMatch(serialized, /"(?:delivered|lastCronSuccess|lastSentAt)":/);
    }
    assert.deepEqual(await snapshot(), before);
  });

  await t.test('keyset pagination returns every row exactly once and declares all limits', async () => {
    // Use one member/book per loan to exercise the real schema and event triggers.
    for (let i = 0; i < 505; i++) await seed('page-' + String(i).padStart(4, '0'), {
      borrowedAt: i % 2 ? '2026-11-02 00:00:00' : '2026-11-02T00:00:00.000Z',
      ...(i < 101 ? { reminder: { status: 'accepted', first: now - i } } : {}),
    });
    const expected = (await db.prepare('SELECT id FROM loans ORDER BY borrowed_at DESC,id DESC').all()).results.map(row => row.id);
    const ids = [], cursors = new Set();
    let cursor = null;
    do {
      const params = new URLSearchParams({ limit: '37', ...(cursor ? { cursor } : {}) });
      const response = await api(reportPath + '?' + params, reportKey);
      assert.equal(response.status, 200);
      const result = await response.json();
      assert.equal(result.pagination.limit, 37);
      assert.ok(result.loans.length <= 37);
      assert.equal(result.pagination.hasMore, result.pagination.nextCursor !== null);
      ids.push(...result.loans.map(row => row.loanId));
      cursor = result.pagination.nextCursor;
      if (cursor) {
        assert.ok(cursor.length < 1024);
        assert.ok(!cursors.has(cursor));
        cursors.add(cursor);
        assert.ok(!parseReportPage(new URLSearchParams({ cursor })).error);
      }
    } while (cursor);
    assert.deepEqual(ids, expected);
    assert.equal(new Set(ids).size, 519);
    const normal = await (await api(reportPath, reportKey)).json();
    assert.equal(normal.loans.length, 200);
    assert.equal(normal.pagination.hasMore, true);
    const maximum = await (await api(reportPath + '?limit=500', reportKey)).json();
    assert.equal(maximum.loans.length, 500);
    assert.equal(maximum.pagination.hasMore, true);
    const empty = await (await api(reportPath + '?cursor=' + cursorFor(['1900-01-01T00:00:00.000Z','end']), reportKey)).json();
    assert.deepEqual(empty.loans, []);
    assert.deepEqual(empty.pagination, { limit: 200, nextCursor: null, hasMore: false });
    // A crafted loan ID remains a bound value rather than executable SQL.
    const injection = cursorFor(['1900-01-01T00:00:00.000Z', "' OR 1=1 --"]);
    assert.deepEqual((await (await api(reportPath + '?cursor=' + injection, reportKey)).json()).loans, []);
    const monitor = await libraryMonitor(env, now);
    assert.equal(monitor.recentAttempts.length, 100);
    assert.equal(monitor.recentAttemptsTruncated, true);
    assert.equal(monitor.notifications.accepted, 103);
    assert.equal(monitor.summary.totalLoans, 519);
  });
});
