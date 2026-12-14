import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildQuery, classifyError, dateRange, run, toFacts } from './bigquery-daily.mjs';

const env = {
  BQ_PROJECT: 'rinan-commons-web-analytics', BQ_LOCATION: 'asia-east1', GA4_PROPERTY_ID: '568592996',
  SUPABASE_URL: 'https://fixtureproject.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'fixture-key',
};
const now = new Date('2026-12-13T02:00:00Z'); // 10:00 Taipei

function fakeBigQuery({ rows = [], error, bytes = 1234 } = {}) {
  const calls = [];
  return {
    calls,
    make: () => ({
      createQueryJob: async options => {
        calls.push(options);
        if (error) throw error;
        return [{ getQueryResults: async () => [rows], getMetadata: async () => [{ statistics: { totalBytesProcessed: String(bytes) } }] }];
      },
    }),
  };
}
function fakeFetch(status = 200, body = 0) {
  const calls = [];
  const fetcher = async (url, init) => { calls.push({ url: String(url), body: JSON.parse(init.body), headers: init.headers }); return { ok: status < 400, status, json: async () => body }; };
  return { calls, fetcher };
}

test('date range covers completed Taiwan days only', () => {
  assert.deepEqual(dateRange(now, 3), { from: '2026-12-10', to: '2026-12-12', start: '20261210', end: '20261212' });
  assert.equal(dateRange(now, 0).from, '2026-12-10', 'invalid lookback falls back to 3 days');
});

test('query reads only daily tables of the official stream with validated identifiers', () => {
  const sql = buildQuery('rinan-commons-web-analytics', '568592996');
  assert.match(sql, /analytics_568592996\.events_\*/);
  assert.match(sql, /_TABLE_SUFFIX BETWEEN @start AND @end/);
  assert.doesNotMatch(sql, /event_params|user_pseudo_id/, 'no per-user or parameter columns are scanned');
  assert.throws(() => buildQuery('x; DROP', '568592996'), /etl_invalid_project/);
  assert.throws(() => buildQuery('rinan-commons-web-analytics', '1 OR 1=1'), /etl_invalid_property/);
});

test('rows become idempotent facts and malformed rows are dropped, never zero-filled', () => {
  const facts = toFacts([
    { event_date: '20261211', event_name: 'page_view', event_count: 26 },
    { event_date: 'bad', event_name: 'page_view', event_count: 1 },
    { event_date: '20261211', event_name: 'drop table', event_count: 1 },
    { event_date: '20261211', event_name: 'rinan_control_click', event_count: null },
  ]);
  assert.deepEqual(facts, [{ source_id: 'bigquery', metric_key: 'ga4_event_count', metric_date: '2026-12-11', dimension_key: 'event_name=page_view', metric_value: 26, status: 'LIVE' }]);
});

test('a successful run upserts facts with a cost cap and records the run', async () => {
  const bq = fakeBigQuery({ rows: [{ event_date: '20261211', event_name: 'page_view', event_count: 26 }] });
  const { calls, fetcher } = fakeFetch(200, 1);
  const result = await run({ env, now, fetcher, makeBigQuery: bq.make });
  assert.equal(result.status, 'LIVE');
  assert.equal(bq.calls[0].maximumBytesBilled, String(100 * 1024 * 1024));
  assert.deepEqual(bq.calls[0].params, { start: '20261210', end: '20261212', stream: '16515275352' });
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /\/rest\/v1\/rpc\/analytics_ingest_daily$/);
  assert.equal(calls[0].body.facts.length, 1);
  assert.equal(calls[0].body.run.status, 'LIVE');
  assert.equal(calls[0].headers.apikey, 'fixture-key');
  assert.equal(calls[0].headers.Authorization, undefined, 'non-JWT secret keys are not sent as Bearer tokens');
});

test('no rows is logged as NO_NEW_DATA, not as a verified zero', async () => {
  const { calls, fetcher } = fakeFetch();
  const result = await run({ env, now, fetcher, makeBigQuery: fakeBigQuery().make });
  assert.equal(result.status, 'NO_NEW_DATA');
  assert.deepEqual(calls[0].body.facts, []);
});

test('BigQuery failures are classified and logged without writing facts', async () => {
  const { calls, fetcher } = fakeFetch();
  const denied = Object.assign(new Error('Permission denied on dataset'), { code: 403 });
  const result = await run({ env, now, fetcher, makeBigQuery: fakeBigQuery({ error: denied }).make });
  assert.equal(result.status, 'AUTH_EXPIRED');
  assert.deepEqual(calls[0].body.facts, []);
  assert.equal(calls[0].body.run.status, 'AUTH_EXPIRED');
  assert.equal(classifyError(new Error('socket hang up')), 'API_ERROR');
});

test('missing Supabase settings stop before any BigQuery query', async () => {
  const bq = fakeBigQuery();
  const result = await run({ env: { ...env, SUPABASE_SERVICE_ROLE_KEY: '' }, now, makeBigQuery: bq.make });
  assert.equal(result.status, 'NOT_CONFIGURED');
  assert.equal(bq.calls.length, 0);
});

test('Supabase errors surface without echoing the response body', async () => {
  const { fetcher } = fakeFetch(500, 'SECRET_BODY');
  await assert.rejects(run({ env, now, fetcher, makeBigQuery: fakeBigQuery({ rows: [{ event_date: '20261211', event_name: 'x', event_count: 1 }] }).make }),
    error => error.message === 'supabase_http_500' && !String(error.stack).includes('SECRET_BODY'));
});
