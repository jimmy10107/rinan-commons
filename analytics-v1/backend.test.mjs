import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { createWorker, VERSION } from './worker.mjs';
import { authorizeReport, trust, verifyReportToken } from './auth.mjs';
import { report, rollupAndRetain, rollupDay, sections, timeBounds, validRange, SITE } from './reports.mjs';

const ORIGIN = `https://${SITE}`;
const NOW = new Date('2026-12-13T02:00:00.000Z');
const SCHEMA = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');

// The production SQL runs unchanged in SQLite. D1's batch transaction semantics
// are reproduced here; no mock SELECT answers or fake report rows are returned.
function database(t) {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(SCHEMA);
  t.after(() => sqlite.close());
  const state = { fail: null };
  const execute = (statement, mode = 'all') => {
    if (state.fail?.(statement.sql)) throw new Error('injected database failure');
    const prepared = sqlite.prepare(statement.sql);
    if (mode === 'all') return { success: true, results: prepared.all(...statement.args).map(row => ({ ...row })) };
    const result = prepared.run(...statement.args);
    return { success: true, results: [], meta: { changes: Number(result.changes) } };
  };
  const make = (sql, args = []) => ({
    sql, args,
    bind(...values) { return make(sql, values); },
    async run() { return execute(this, 'run'); },
    async all() { return execute(this); },
    async first(column) { const row = execute(this).results[0] || null; return column ? row?.[column] ?? null : row; },
  });
  const db = {
    prepare: make,
    async batch(statements) {
      sqlite.exec('BEGIN TRANSACTION');
      try {
        const result = statements.map(statement => execute(statement));
        sqlite.exec('COMMIT');
        return result;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
  };
  return { db, sqlite, state };
}

const limiter = success => ({ async limit() { return { success }; } });
function environment(db, overrides = {}) {
  return { DB: db, ALLOWED_ORIGINS: ORIGIN, SITE_LIMITER: limiter(true), EVENT_LIMITER: limiter(true), REPORT_LIMITER: limiter(true), ...overrides };
}
const payload = (overrides = {}) => ({ id: randomUUID(), session: randomUUID(), event: 'page_view', page: '/visit/', properties: { sequence: 1 }, ...overrides });
const post = (worker, env, body, headers = {}) => worker.fetch(new Request('https://collector.example/events', {
  method: 'POST', headers: { Origin: ORIGIN, 'Content-Type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body),
}), env);
const getReport = (worker, env, section, from = '2026-12-12', to = from) => worker.fetch(new Request(`https://collector.example/report?section=${section}&from=${from}&to=${to}`), env);

async function seed(db, { session = randomUUID(), sequence = 1, event = 'page_view', page = '/', time = '2026-12-12T00:00:00.000Z', site = SITE, properties = {}, id = randomUUID() } = {}) {
  await db.prepare('INSERT INTO events (id,session,event,site,page,properties,received_at) VALUES (?,?,?,?,?,?,?)')
    .bind(id, session, event, site, page, JSON.stringify({ sequence, ...properties }), time).run();
  return id;
}
const rows = async (db, section, from = '2026-12-12', to = from) => (await report(db, from, to, section)).rows;
const by = (items, key, value) => items.find(row => row[key] === value);

test('schema is idempotent and real SQLite enforces event-ID deduplication', async t => {
  const { db, sqlite } = database(t);
  sqlite.exec(SCHEMA);
  const env = environment(db), worker = createWorker({ now: () => NOW });
  const event = payload({ event: 'button_click', page: '/visit', properties: {
    sequence: 1, target: 'visit_map', source: 'search', email: 'someone@example.com', query: 'private text',
    duration_ms: -1, grid_x: 10, viewport: 'phone-specific', category: 'bad category',
  } });
  assert.equal((await post(worker, env, event)).status, 204);
  assert.equal((await post(worker, env, { ...event, page: '/maps/', properties: { sequence: 2, target: 'changed' } })).status, 204);
  const stored = sqlite.prepare('SELECT * FROM events').all();
  assert.equal(stored.length, 1);
  assert.equal(stored[0].site, SITE);
  assert.equal(stored[0].page, '/visit/');
  assert.equal(stored[0].received_at, NOW.toISOString());
  assert.deepEqual(JSON.parse(stored[0].properties), { sequence: 1, target: 'visit_map', source: 'search' });
  const result = await report(db, '2026-12-13', '2026-12-13', 'pages');
  assert.deepEqual(result.rows, [{ page: '/visit/', views: 0, clicks: 1, visible_ms: 0 }]);
});

test('transport guards, privacy headers and rate limits prevent database writes', async t => {
  const { db, sqlite } = database(t), env = environment(db), worker = createWorker();
  assert.equal((await post(worker, env, payload(), { Origin: 'https://evil.example' })).status, 403);
  assert.equal((await post(worker, env, payload(), { 'Content-Type': 'text/plain' })).status, 415);
  assert.equal((await post(worker, env, payload(), { 'Sec-GPC': '1' })).status, 204);
  assert.equal((await post(worker, env, payload(), { DNT: '1' })).status, 204);
  const options = await worker.fetch(new Request('https://collector.example/events', { method: 'OPTIONS', headers: { Origin: ORIGIN } }), env);
  assert.equal(options.status, 204);
  assert.equal(options.headers.get('Access-Control-Allow-Origin'), ORIGIN);
  assert.equal(options.headers.get('Vary'), 'Origin');
  assert.equal((await worker.fetch(new Request('https://collector.example/events', { headers: { Origin: ORIGIN } }), env)).status, 405);
  assert.equal((await worker.fetch(new Request('https://collector.example/missing'), env)).status, 404);
  for (const binding of ['SITE_LIMITER', 'EVENT_LIMITER']) {
    const response = await post(worker, { ...env, [binding]: limiter(false) }, payload());
    assert.equal(response.status, 429);
    assert.equal(response.headers.get('Retry-After'), '60');
  }
  assert.equal(sqlite.prepare('SELECT count(*) AS n FROM events').get().n, 0);
});

test('control changes persist only safe state and are visible before daily rollup', async t => {
  const { db, sqlite } = database(t), env = environment(db);
  const worker = createWorker({ now: () => NOW });
  const session = randomUUID();
  const observations = [
    { control_type: 'select', position: 3, value: 'private@example.com', text: 'private option' },
    { control_type: 'checkbox', checked: true, position: 5, value: 'private choice' },
    { control_type: 'radio', checked: false, value: 'private choice' },
    { control_type: 'range', position: 7, value: '73', checked: true },
  ];
  for (const [i, details] of observations.entries()) {
    const event = payload({ session, event: 'control_change', page: '/explore/', properties: {
      sequence: i + 1, target: 'control_' + i, surface: '/maps', destination: '/admin/', ...details,
    } });
    assert.equal((await post(worker, env, event)).status, 204);
    assert.equal((await post(worker, env, event)).status, 204);
    const saved = JSON.parse(sqlite.prepare('SELECT properties FROM events WHERE id=?').get(event.id).properties);
    const expected = { sequence: i + 1, target: 'control_' + i, surface: '/maps/', control_type: details.control_type };
    if (i === 1 || i === 2) expected.checked = details.checked;
    if (i === 3) expected.position = 7;
    assert.deepEqual(saved, expected);
  }
  const result = await report(db, '2026-12-13', '2026-12-13', 'features');
  assert.equal(result.rows.length, 4);
  assert.equal(result.rows.every(row => row.page === '/explore/' && row.interactions === 1), true);
  assert.deepEqual(result.rows.map(row => row.action).sort(), ['control_change_checkbox', 'control_change_radio', 'control_change_range', 'control_change_select']);
  assert.equal(sqlite.prepare('SELECT count(*) AS n FROM rollup_days').get().n, 0);
  assert.equal(result.coverage.last_event_at, NOW.toISOString());
  assert.equal(JSON.stringify(result).includes(session), false);
  await rollupDay(db, '2026-12-13', SITE, NOW);
  assert.deepEqual((await report(db, '2026-12-13', '2026-12-13', 'features')).rows, result.rows);
});

test('change contract rejects arbitrary input types and navigation strips private destinations', async t => {
  const { db, sqlite } = database(t), env = environment(db), worker = createWorker();
  for (const properties of [
    { sequence: 1, target: 'name', control_type: 'text' },
    { sequence: 1, target: 'secret', control_type: 'password' },
    { sequence: 1, control_type: 'select' },
    { sequence: 1, target: 'bad target', control_type: 'select' },
  ]) assert.equal((await post(worker, env, payload({ event: 'control_change', properties }))).status, 400);
  const event = payload({ event: 'navigation_click', properties: { sequence: 1, target: 'maps_link', destination: '/maps', surface: '/library/' } });
  assert.equal((await post(worker, env, event)).status, 204);
  assert.deepEqual(JSON.parse(sqlite.prepare('SELECT properties FROM events WHERE id=?').get(event.id).properties), {
    sequence: 1, target: 'maps_link', destination: '/maps/',
  });
  const privateQuery = payload({ properties: { sequence: 1, destination: '/maps/?email=private@example.com', surface: '/stories/private?token=x' } });
  assert.equal((await post(worker, env, privateQuery)).status, 204);
  assert.deepEqual(JSON.parse(sqlite.prepare('SELECT properties FROM events WHERE id=?').get(privateQuery.id).properties), { sequence: 1 });
});

test('collector acknowledgement waits for completed database write', async t => {
  const { db, sqlite } = database(t);
  let release;
  const pendingWrite = new Promise(resolve => { release = resolve; });
  const delayed = { prepare(sql) {
    const statement = db.prepare(sql);
    return { bind(...args) { return { async run() { await pendingWrite; return statement.bind(...args).run(); } }; } };
  } };
  const event = payload(), worker = createWorker();
  let acknowledged = false;
  const response = post(worker, environment(delayed), event).then(value => { acknowledged = true; return value; });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(acknowledged, false);
  assert.equal(sqlite.prepare('SELECT count(*) AS n FROM events').get().n, 0);
  release();
  assert.equal((await response).status, 204);
  assert.equal(sqlite.prepare('SELECT count(*) AS n FROM events').get().n, 1);
});

test('malformed, oversized and private-route payloads fail closed', async t => {
  const { db, sqlite } = database(t), env = environment(db), worker = createWorker();
  for (const page of ['/library/', '/admin/', '/auth/callback/', '/private/person/', '/visit/?email=person@example.com', '/brand-guide/lesson/25/']) {
    assert.equal((await post(worker, env, payload({ page }))).status, 400, page);
  }
  for (const patch of [
    { id: 'bad-id' }, { session: 'bad-session' }, { event: 'unlisted' }, { properties: null },
    { properties: { sequence: 0 } }, { properties: { sequence: 1.5 } }, { properties: { sequence: 100001 } },
    { event: 'engagement', properties: { sequence: 1, duration_ms: 120001 } },
    { event: 'click_heat', properties: { sequence: 1, grid_x: 0, grid_y: 10, viewport: 'small' } },
    { event: 'feature_interaction', properties: { sequence: 1, action: 'arbitrary' } },
  ]) assert.equal((await post(worker, env, payload(patch))).status, 400, JSON.stringify(patch));
  assert.equal((await post(worker, env, '{broken')).status, 400);
  assert.equal((await post(worker, env, 'x'.repeat(4097))).status, 413);
  assert.equal((await post(worker, env, payload(), { 'Content-Length': '4097' })).status, 413);
  assert.equal(sqlite.prepare('SELECT count(*) AS n FROM events').get().n, 0);
  for (const page of ['/stories/test-story/', '/brand-guide/lesson/01/', '/brand-guide/lesson/24/']) {
    assert.equal((await post(worker, env, payload({ page }))).status, 204);
  }
});

test('health reports unavailable database or limiter bindings; source errors are not zero', async t => {
  const { db, state } = database(t), env = environment(db), worker = createWorker({ authorize: async () => true });
  const health = () => worker.fetch(new Request('https://collector.example/health'), env);
  const healthy = await (await health()).json();
  assert.equal(healthy.ok, true);
  assert.equal(healthy.version, VERSION);
  assert.equal((await worker.fetch(new Request('https://collector.example/health'), { ...env, EVENT_LIMITER: undefined })).status, 503);
  state.fail = () => true;
  assert.equal((await health()).status, 503);
  assert.equal((await post(worker, env, payload())).status, 503);
  const unavailable = await getReport(worker, env, 'pages');
  assert.equal(unavailable.status, 503);
  assert.deepEqual(await unavailable.json(), { error: 'source_unavailable' });
});

test('health does not report ready when a required schema table is missing', async t => {
  const { db, sqlite } = database(t), worker = createWorker(), env = environment(db);
  sqlite.exec('DROP TABLE daily_rollups');
  const response = await worker.fetch(new Request('https://collector.example/health'), env);
  assert.equal(response.status, 503);
  assert.equal((await response.json()).ok, false);
});

test('private report route requires authentication before queries and validates ranges', async t => {
  const { db } = database(t), env = environment(db);
  const locked = createWorker();
  assert.equal((await getReport(locked, env, 'pages')).status, 401);
  assert.equal(await authorizeReport(new Request('https://collector.example/report', { headers: { Authorization: 'Bearer malformed' } })), false);
  assert.equal((await locked.fetch(new Request('https://collector.example/report', { method: 'POST' }), env)).status, 405);
  const unlocked = createWorker({ authorize: async () => true, now: () => NOW });
  assert.equal((await getReport(unlocked, { ...env, REPORT_LIMITER: limiter(false) }, 'pages')).status, 429);
  for (const [section, from, to] of [
    ['unknown', '2026-12-12', '2026-12-12'], ['pages', '2026-02-30', '2026-03-01'],
    ['pages', '2026-12-13', '2026-12-12'], ['pages', '2026-11-01', '2026-12-12'],
    ['pages', '2026-12-14', '2026-12-14'],
  ]) assert.equal((await getReport(unlocked, env, section, from, to)).status, 400);
  const empty = await getReport(unlocked, env, 'pages');
  assert.equal(empty.status, 200);
  assert.deepEqual((await empty.json()).rows, []);
  assert.equal(empty.headers.get('Cache-Control'), 'no-store');
  assert.equal(empty.headers.has('Access-Control-Allow-Origin'), false);
});

async function representativeData(db) {
  const session = randomUUID();
  const observations = [
    ['page_view', '/', {}], ['page_view', '/maps/', {}],
    ['feature_interaction', '/maps/', { action: 'map_place', target: 'station' }],
    ['feature_interaction', '/maps/', { action: 'map_route', target: 'route_1' }],
    ['click_heat', '/maps/', { viewport: 'small', grid_x: 1, grid_y: 2 }],
    ['button_click', '/maps/', { target: 'open_route' }],
    ['engagement', '/maps/', { duration_ms: 10000 }], ['scroll_depth', '/maps/', { depth: 75 }],
    ['device_class', '/maps/', { viewport: 'small' }], ['performance', '/maps/', { load_band: 'fast' }],
    ['page_view', '/books/', {}], ['feature_interaction', '/books/', { action: 'book_open' }],
    ['feature_interaction', '/books/', { action: 'book_borrow_open' }], ['page_view', '/plants/', {}],
    ['feature_interaction', '/plants/', { action: 'plant_stage' }], ['feature_interaction', '/plants/', { action: 'plant_download' }],
  ];
  // Receive out of order: sequence remains the behavioral ordering key.
  for (const i of [1, 0, ...Array.from({ length: observations.length - 2 }, (_, i) => i + 2)]) {
    const [event, page, properties] = observations[i];
    await seed(db, { session, sequence: i + 1, event, page, properties });
  }
  const outOfOrder = randomUUID();
  for (const [i, event, properties] of [[1, 'page_view', {}], [2, 'feature_interaction', { action: 'map_route' }], [3, 'feature_interaction', { action: 'map_place' }]]) {
    await seed(db, { session: outOfOrder, sequence: i, event, page: '/maps/', properties });
  }
  const overnight = randomUUID();
  await seed(db, { session: overnight, sequence: 1, page: '/maps/', time: '2026-12-11T15:59:59.999Z' });
  await seed(db, { session: overnight, sequence: 2, event: 'feature_interaction', page: '/maps/', properties: { action: 'map_place' } });
  await seed(db, { session: overnight, sequence: 3, event: 'feature_interaction', page: '/maps/', properties: { action: 'map_route' } });
  await seed(db, { site: 'other.example', event: 'page_view', page: '/visit/' });
  return { session, outOfOrder, overnight };
}

test('all ten report sections execute real SQL with correct measures and no identifiers', async t => {
  const { db } = database(t);
  const ids = await representativeData(db);
  const worker = createWorker({ authorize: async () => true, now: () => NOW }), env = environment(db), results = {};
  assert.equal(sections.length, 10);
  for (const section of sections) {
    const response = await getReport(worker, env, section);
    assert.equal(response.status, 200, section);
    const result = await response.json();
    assert.equal(result.state, '已取得', section);
    assert.equal(result.truncated, false, section);
    assert.equal(result.coverage.source, 'first_party');
    for (const id of Object.values(ids)) assert.equal(JSON.stringify(result).includes(id), false);
    results[section] = result.rows;
  }
  assert.deepEqual(by(results.pages, 'page', '/maps/'), { page: '/maps/', views: 2, clicks: 1, visible_ms: 10000 });
  assert.equal(results.pages.some(row => row.page === '/visit/'), false);
  assert.deepEqual(results.heat, [{ page: '/maps/', viewport: 'small', grid_x: 1, grid_y: 2, clicks: 1 }]);
  assert.equal(results.features.reduce((n, row) => n + row.interactions, 0), 10);
  assert.deepEqual(results.performance, [{ page: '/maps/', load_band: 'fast', observations: 1 }]);
  assert.deepEqual(results.viewport, [{ viewport: 'small', observations: 1 }]);
  assert.deepEqual(results.scroll, [{ page: '/maps/', depth: 75, observations: 1 }]);
  assert.equal(results.transitions.length, 3);
  assert.equal(results.transitions.every(row => row.transitions === 1), true);
  assert.equal(results.transitions.some(row => row.previous_page === '/' && row.page === '/maps/'), true);
  assert.deepEqual(results.trend, [{ day: '2026-12-12', views: 5, clicks: 1, visible_ms: 10000, sessions: 3 }]);
  assert.deepEqual(results.funnels.filter(row => row.funnel === 'map').map(row => row.sessions), [2, 2, 1]);
  for (const name of ['books', 'plants']) assert.deepEqual(results.funnels.filter(row => row.funnel === name).map(row => row.sessions), [1, 1, 1]);
  assert.equal(by(results.quality, 'metric', 'received_events').value, 21);
  assert.equal(by(results.quality, 'metric', 'events_without_sequence').value, 0);
});

test('Taipei period bounds are half-open and session-day counts remain day-scoped', async t => {
  const { db } = database(t);
  assert.equal(validRange('2026-12-01', '2026-12-31'), true);
  assert.equal(validRange('2026-12-01', '2027-01-01'), false);
  assert.deepEqual(timeBounds('2026-12-12', '2026-12-12'), ['2026-12-11T16:00:00.000Z', '2026-12-12T16:00:00.000Z']);
  const session = randomUUID();
  for (const [sequence, time] of [[1, '2026-12-11T15:59:59.999Z'], [2, '2026-12-11T16:00:00.000Z'], [3, '2026-12-12T15:59:59.999Z'], [4, '2026-12-12T16:00:00.000Z']]) {
    await seed(db, { session, sequence, time, page: sequence % 2 ? '/visit/' : '/maps/' });
  }
  assert.equal((await rows(db, 'pages')).reduce((n, row) => n + row.views, 0), 2);
  assert.deepEqual((await rows(db, 'transitions')).map(row => [row.previous_page, row.page]), [['/maps/', '/visit/']]);
  assert.deepEqual((await rows(db, 'trend', '2026-12-11', '2026-12-13')).map(row => [row.day, row.sessions]), [['2026-12-11', 1], ['2026-12-12', 1], ['2026-12-13', 1]]);
  assert.equal(by(await rows(db, 'quality', '2026-12-11', '2026-12-13'), 'metric', 'session_days').value, 3);
});

test('a funnel advances only for actions on that feature page', async t => {
  const { db } = database(t);
  const wrongMiddle = randomUUID(), wrongFinish = randomUUID();
  for (const session of [wrongMiddle, wrongFinish]) await seed(db, { session, sequence: 1, page: '/maps/' });
  await seed(db, { session: wrongMiddle, sequence: 2, event: 'feature_interaction', page: '/visit/', properties: { action: 'map_place' } });
  await seed(db, { session: wrongMiddle, sequence: 3, event: 'feature_interaction', page: '/maps/', properties: { action: 'map_route' } });
  await seed(db, { session: wrongFinish, sequence: 2, event: 'feature_interaction', page: '/maps/', properties: { action: 'map_place' } });
  await seed(db, { session: wrongFinish, sequence: 3, event: 'feature_interaction', page: '/visit/', properties: { action: 'map_route' } });
  assert.deepEqual((await rows(db, 'funnels')).filter(row => row.funnel === 'map').map(row => row.sessions), [2, 1, 0]);
});

test('daily rollups preserve every report and reruns do not double-count raw events', async t => {
  const { db, sqlite } = database(t);
  await representativeData(db);
  const before = {};
  for (const section of sections) before[section] = await rows(db, section);
  await rollupDay(db, '2026-12-12', SITE, NOW);
  await rollupDay(db, '2026-12-12', SITE, NOW);
  assert.equal(sqlite.prepare('SELECT count(*) AS n FROM rollup_days WHERE site=? AND day=?').get(SITE, '2026-12-12').n, 1);
  assert.equal(sqlite.prepare('SELECT count(DISTINCT section) AS n FROM daily_rollups WHERE site=? AND day=?').get(SITE, '2026-12-12').n, 10);
  for (const section of sections) assert.deepEqual(await rows(db, section), before[section], section);
  // Simulate removal after the raw-data retention period; aggregate answers stay identical.
  sqlite.prepare('DELETE FROM events WHERE site=? AND received_at>=? AND received_at<?').run(SITE, ...timeBounds('2026-12-12', '2026-12-12'));
  for (const section of sections) assert.deepEqual(await rows(db, section), before[section], section);
});

test('maintenance keeps 730-day aggregates after 90-day raw cleanup and never rolls up today', async t => {
  const { db, sqlite } = database(t);
  for (const [page, time] of [
    ['/about/', '2024-12-12T12:00:00.000Z'], // older than 730 Taipei dates
    ['/visit/', '2024-12-12T16:00:00.000Z'], // exactly 730 Taipei dates old
    ['/books/', '2026-09-01T00:00:00.000Z'], // raw retention expired, aggregate retained
    ['/maps/', '2026-12-12T00:00:00.000Z'], // recent complete day
    ['/plants/', '2026-12-13T01:00:00.000Z'], // current incomplete Taipei day
  ]) await seed(db, { page, time });
  await rollupAndRetain(db, NOW);
  const retainedRaw = sqlite.prepare('SELECT page FROM events ORDER BY page').all().map(row => row.page);
  assert.deepEqual(retainedRaw, ['/maps/', '/plants/']);
  assert.equal(sqlite.prepare('SELECT count(*) AS n FROM rollup_days WHERE day=?').get('2026-12-13').n, 0);
  assert.deepEqual(await rows(db, 'pages', '2024-12-12'), []);
  assert.equal((await rows(db, 'pages', '2024-12-13'))[0].views, 1);
  assert.equal((await rows(db, 'pages', '2026-09-01'))[0].views, 1);
  assert.equal((await rows(db, 'pages', '2026-12-12'))[0].views, 1);
  assert.equal((await rows(db, 'pages', '2026-12-13'))[0].views, 1);
  await rollupAndRetain(db, NOW);
  assert.equal((await rows(db, 'pages', '2026-09-01'))[0].views, 1);
  assert.equal((await report(db, '2026-09-01', '2026-09-01', 'pages')).coverage.last_rollup_at, NOW.toISOString());
});

test('failed rollup transaction preserves raw data and prior aggregates', async t => {
  const { db, sqlite, state } = database(t);
  await seed(db, { page: '/books/', time: '2026-09-01T00:00:00.000Z' });
  state.fail = sql => sql.startsWith('INSERT INTO daily_rollups') && sql.includes("'heat'");
  await assert.rejects(rollupAndRetain(db, NOW), /injected database failure/);
  assert.equal(sqlite.prepare('SELECT count(*) AS n FROM events').get().n, 1);
  assert.equal(sqlite.prepare('SELECT count(*) AS n FROM rollup_days').get().n, 0);
  assert.equal(sqlite.prepare('SELECT count(*) AS n FROM daily_rollups').get().n, 0);
  state.fail = null;
  await rollupDay(db, '2026-09-01', SITE, NOW);
  const before = await rows(db, 'pages', '2026-09-01');
  state.fail = sql => sql.startsWith('INSERT INTO daily_rollups') && sql.includes("'heat'");
  await assert.rejects(rollupDay(db, '2026-09-01', SITE, NOW), /injected database failure/);
  state.fail = null;
  assert.deepEqual(await rows(db, 'pages', '2026-09-01'), before);
});

test('scheduled entrypoint completes maintenance through its waitUntil promise', async t => {
  const { db, sqlite } = database(t);
  await seed(db, { page: '/books/', time: '2026-09-01T00:00:00.000Z' });
  const pending = [], worker = createWorker({ now: () => NOW });
  await worker.scheduled({}, environment(db), { waitUntil(promise) { pending.push(promise); } });
  assert.equal(pending.length, 1);
  await Promise.all(pending);
  assert.equal(sqlite.prepare('SELECT count(*) AS n FROM events').get().n, 0);
  assert.equal((await rows(db, 'pages', '2026-09-01'))[0].views, 1);
});

test('report row limits are explicit and do not expose identifiers', async t => {
  const { db } = database(t);
  for (let i = 0; i < 501; i++) await seed(db, { page: `/stories/item-${i}/` });
  const result = await report(db, '2026-12-12', '2026-12-12', 'pages');
  assert.equal(result.rows.length, 500);
  assert.equal(result.truncated, true);
  assert.equal(result.rows.every(row => !('session' in row) && !('id' in row) && row.views === 1), true);
});

test('OIDC verifies a real signature and rejects preview, wrong project, audience, issuer and expiry', async () => {
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const jwk = await exportJWK(publicKey);
  const keySet = createLocalJWKSet({ keys: [{ ...jwk, kid: 'backend-test-key', alg: 'RS256', use: 'sig' }] });
  const now = Math.floor(Date.now() / 1000);
  const claims = {
    iss: trust.issuer, aud: trust.audience, sub: trust.subject, project_id: trust.project_id,
    owner_id: trust.owner_id, environment: 'production', iat: now, nbf: now - 1, exp: now + 120,
  };
  const sign = patch => new SignJWT({ ...claims, ...patch }).setProtectedHeader({ alg: 'RS256', kid: 'backend-test-key', typ: 'JWT' }).sign(privateKey);
  assert.equal(await verifyReportToken(await sign({}), keySet), true);
  for (const patch of [
    { environment: 'preview' }, { sub: trust.subject.replace('production', 'preview') },
    { project_id: 'prj_wrong' }, { owner_id: 'team_wrong' }, { aud: 'https://untrusted.example' },
    { iss: 'https://untrusted.example' }, { exp: now - 60 }, { nbf: now + 60 },
    { project_id: undefined }, { exp: undefined },
  ]) await assert.rejects(verifyReportToken(await sign(patch), keySet), undefined, JSON.stringify(patch));
  const signed = await sign({});
  const [head, body, signature] = signed.split('.');
  const tampered = `${head}.${Buffer.from(JSON.stringify({ ...claims, environment: 'preview' })).toString('base64url')}.${signature}`;
  await assert.rejects(verifyReportToken(tampered, keySet));
  assert.ok(body);
});

test('separate sites use trusted origins, isolated raw and rolled reports', async t => {
  const {db} = database(t);
  const sites = ['www','train','speaker'];
  const env = environment(db,{ALLOWED_ORIGINS:sites.map(s=>'https://'+s+'.rinancommons.com').join(',')});
  const worker = createWorker({now:()=>NOW,authorize:async()=>true});
  for (const [i,site] of sites.entries()) {
    const headers = {Origin:'https://'+site+'.rinancommons.com'};
    for(let j=0;j<=i;j++) assert.equal((await post(worker,env,payload({site:'spoof'}),headers)).status,204);
    await post(worker,env,payload({event:'button_click',properties:{sequence:2,target:site}}),headers);
  }
  const read = site => worker.fetch(new Request('https://collector.example/report?from=2026-12-13&to=2026-12-13&section=pages&site='+site),env);
  assert.equal((await read('random')).status,400);
  for(const [i,site] of sites.entries()) {
    const host = site+'.rinancommons.com';
    const before = await (await read(site)).json();
    assert.equal(before.site,host);
    assert.equal(before.rows[0].views,i+1);
    assert.equal(before.rows[0].clicks,1);
    await rollupDay(db,'2026-12-13',host);
    assert.deepEqual((await (await read(site)).json()).rows,before.rows);
    if(i) assert.equal((await report(db,'2026-12-13','2026-12-13','features',host)).rows[0].target,site);
  }
});
