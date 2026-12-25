import test from 'node:test';
import assert from 'node:assert/strict';
import { firstPartySource, firstPartyReadiness, firstPartyReportSource, validRange, behaviorFilter, previousRange } from './first-party.js';
const env = { VERCEL_ENV: 'production', FIRST_PARTY_API_URL: 'https://rinan-first-party-analytics.fixture.workers.dev' };
const token = async () => 'private-fixture-token';
const response = body => new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });
const page = { page: '/', views: 5, clicks: 2, visible_ms: 1000 };
const run = source => source('2026-12-01', '2026-12-13', 'pages');

test('range, section and comparison filters reject invalid input', async () => {
  assert.equal(validRange('2026-02-30', '2026-03-01'), false);
  assert.equal(validRange('2026-01-01', '2026-02-01'), false);
  await assert.rejects(firstPartySource(env)('2026-12-01', '2026-12-13', 'bad'));
  const now = new Date('2026-12-12T17:00:00Z');
  assert.deepEqual(behaviorFilter({}, now), { from: '2026-12-07', to: '2026-12-13', section: 'trend', compare: false });
  assert.equal(behaviorFilter({ to: '2026-12-14' }, now), null);
  assert.equal(behaviorFilter({ section: 'constructor' }, now), null);
  assert.equal(behaviorFilter({ compare: ['1', '0'] }, now), null);
  assert.deepEqual(previousRange({ from: '2026-12-07', to: '2026-12-13' }), { from: '2026-11-30', to: '2026-12-06' });
});
test('unconfigured, preview and untrusted origins make no network requests', async () => {
  for (const config of [{}, { ...env, VERCEL_ENV: 'preview' }, { ...env, FIRST_PARTY_API_URL: 'https://attacker.example' }, { ...env, FIRST_PARTY_API_URL: env.FIRST_PARTY_API_URL + '?secret=x' }]) {
    const out = await run(firstPartySource(config, () => { throw Error('unexpected request'); }, token));
    assert.equal(out.state, '未設定唯讀來源');
  }
});
test('fixed aggregate request uses transient OIDC and removes unapproved result fields', async () => {
  const out = await run(firstPartySource(env, async (url, options) => {
    assert.equal(url, env.FIRST_PARTY_API_URL + '/report?from=2026-12-01&to=2026-12-13&section=pages');
    assert.equal(options.headers.Authorization, 'Bearer private-fixture-token');
    assert.equal(options.redirect, 'error');
    assert.equal(options.cache, 'no-store');
    assert.equal(options.body, undefined);
    return response({ state: '已取得', rows: [{ ...page, session: 'must-not-cross-boundary' }], coverage: { first_event_at: '2026-12-01T00:00:00Z', retention_days: 90, secret: 'DO_NOT_DISCLOSE' } });
  }, token));
  assert.equal(out.state, '已取得');
  assert.deepEqual(out.rows, [page]);
  assert.doesNotMatch(JSON.stringify(out), /secret|session|DO_NOT_DISCLOSE|private-fixture/);
});
test('authorization, rate limit, malformed and unavailable results never become zero', async () => {
  for (const [status, state] of [[403, '授權失敗'], [401, '授權失敗'], [429, '查詢頻率超過限制'], [503, '查詢失敗']]) {
    const out = await run(firstPartySource(env, async () => new Response('private raw error', { status }), token));
    assert.equal(out.state, state);
    assert.deepEqual(out.rows, []);
    assert.doesNotMatch(JSON.stringify(out), /private/);
  }
  for (const body of [{ state: '已取得', rows: [{ ...page, clicks: '5' }] }, { state: '已取得', rows: [{ ...page, views: -1 }] }, { state: 'secret server error', rows: [] }, { state: '已取得', rows: Array(502).fill(page) }]) {
    const out = await run(firstPartySource(env, async () => response(body), token));
    assert.equal(out.state, '回傳格式無效');
    assert.deepEqual(out.rows, []);
  }
});
test('successful empty results and explicit zero are distinct from errors', async () => {
  const empty = await run(firstPartySource(env, async () => response({ state: '期間無回傳事件', rows: [] }), token));
  assert.equal(empty.state, '期間無回傳事件');
  const zero = await run(firstPartySource(env, async () => response({ state: '已取得', rows: [{ ...page, views: 0 }] }), token));
  assert.equal(zero.rows[0].views, 0);
});
test('null values stay missing and truncation remains explicit', async () => {
  const out = await run(firstPartySource(env, async () => response({ state: '已取得', rows: Array(501).fill({ ...page, visible_ms: null }) }), token));
  assert.equal(out.rows.length, 500);
  assert.equal(out.truncated, true);
  assert.equal(out.rows[0].visible_ms, null);
});
test('entire token and response decoding are bounded and aborted', async () => {
  const hungToken = await run(firstPartySource(env, () => { throw Error('must not fetch'); }, () => new Promise(() => {}), { timeoutMs: 20 }));
  assert.equal(hungToken.state, '查詢逾時或失敗');
  let signal;
  const hungBody = await run(firstPartySource(env, async (url, options) => { signal = options.signal; return { ok: true, json: () => new Promise(() => {}) }; }, token, { timeoutMs: 20 }));
  assert.equal(hungBody.state, '查詢逾時或失敗');
  assert.equal(signal.aborted, true);
  const noToken = await run(firstPartySource(env, () => { throw Error('must not fetch'); }, async () => { throw Error('DO_NOT_DISCLOSE_TOKEN'); }));
  assert.equal(noToken.state, '身分驗證未完成');
  assert.doesNotMatch(JSON.stringify(noToken), /DO_NOT_DISCLOSE/);
});

test('readiness coalesces requests, exposes only a boolean and expires after one minute', async () => {
  let time = Date.parse('2026-12-13T00:00:00Z'), calls = 0, resolve;
  const check = firstPartyReadiness(async (from, to, section) => {
    assert.equal(from, '2026-12-13'); assert.equal(to, from); assert.equal(section, 'quality'); calls++;
    return new Promise(done => { resolve = done; });
  }, () => time);
  const first = check(), second = check();
  assert.equal(calls, 1);
  resolve({ state: '已取得', rows: [{ secret: 'DO_NOT_EXPOSE', value: 999 }], coverage: { token: 'DO_NOT_EXPOSE' } });
  assert.deepEqual(await first, { ok: true, service: 'first-party-analytics' });
  assert.deepEqual(await second, await check());
  time += 59999;
  await check(); assert.equal(calls, 1);
  time += 1;
  const next = check(); assert.equal(calls, 2);
  resolve({ state: '授權失敗', rows: [] });
  assert.deepEqual(await next, { ok: false, service: 'first-party-analytics' });
  time += 4999;
  assert.deepEqual(await check(), { ok: false, service: 'first-party-analytics' });
  assert.equal(calls, 2);
  time += 1;
  const empty = check(); assert.equal(calls, 3);
  resolve({ state: '期間無回傳事件', rows: [] });
  assert.deepEqual(await empty, { ok: true, service: 'first-party-analytics' });
});

test('live report refreshes current data while coalescing and caching historical comparisons', async () => {
  let time = 0; const calls = [];
  const read = firstPartyReportSource(async (from, to, section) => {
    calls.push({ from, to, section });
    return { state: '已取得', rows: [{ value: calls.length }], coverage: {} };
  }, () => time);
  const filter = { from: '2026-12-13', to: '2026-12-13', section: 'pages', compare: true };
  await Promise.all([read(filter), read(filter)]);
  assert.equal(calls.filter(call => call.from === '2026-12-12').length, 1);
  assert.equal(calls.filter(call => call.from === '2026-12-13').length, 2);
  time = 59999; await read(filter);
  assert.equal(calls.filter(call => call.from === '2026-12-12').length, 1);
  time = 60000; await read(filter);
  assert.equal(calls.filter(call => call.from === '2026-12-12').length, 2);
});

test('per-site comparisons cannot reuse another site cache', async()=>{
  assert.equal(behaviorFilter({site:'constructor'}),null);
  const source=firstPartyReportSource(async(from,to,section,site)=>({state:'已取得',rows:[{site}]}));
  for(const site of ['train','speaker','train']){
    const filter=behaviorFilter({site,compare:'1'});
    const {result,prior}=await source(filter);
    assert.equal(result.rows[0].site,site);
    assert.equal(prior.result.rows[0].site,site);
  }
});
