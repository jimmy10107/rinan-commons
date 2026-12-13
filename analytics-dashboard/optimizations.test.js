import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BigQuery } from '@google-cloud/bigquery';
import { dataSource, exportFilename, presentExportRows } from './data.js';
import { DATA_STATUSES, statusForFailure } from './integration.js';

const env = {
  BQ_PROJECT: 'fixture-analytics', BQ_LOCATION: 'asia-east1', GA4_PROPERTY_ID: '123',
  SESSION_HASH_SALT: 'fixture-salt-'.repeat(4),
};
const filter = { from: '2026-12-01', to: '2026-12-07', page: '' };
const result = { events: [], ranking: [], funnel: { home: 0, visit: 0, directions: 0 } };

test('failures map onto the six-state contract without over-claiming auth problems', () => {
  assert.equal(DATA_STATUSES.length, 6);
  assert.equal(statusForFailure('integration_not_configured'), 'NOT_CONFIGURED');
  for (const code of ['integration_auth', 'integration_scope_insufficient', 'integration_permission_denied', 'integration_http_401']) {
    assert.equal(statusForFailure(code), 'AUTH_EXPIRED');
  }
  for (const code of ['integration_http_403', 'integration_service_disabled', 'integration_timeout', 'integration_http_500', 'unavailable']) {
    assert.equal(statusForFailure(code), 'API_ERROR');
  }
});

test('event reads share one BigQuery job per filter and never cache failures', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
  let calls = 0;
  let fail = false;
  t.mock.method(BigQuery.prototype, 'query', async () => {
    calls++;
    if (fail) throw Object.assign(new Error('x'), { code: 503 });
    return [[result]];
  });
  const read = dataSource(env);
  await Promise.all([read(filter), read(filter)]);
  assert.equal(calls, 1, 'concurrent identical reads share one job');
  await read(filter);
  assert.equal(calls, 1, 'second read is served from cache');
  await read({ ...filter, page: '/visit/' });
  assert.equal(calls, 2, 'a different filter queries again');
  t.mock.timers.tick(120_001);
  await read(filter);
  assert.equal(calls, 3, 'cache expires after two minutes');
  fail = true;
  await assert.rejects(read({ ...filter, from: '2026-12-02' }));
  fail = false;
  await read({ ...filter, from: '2026-12-02' });
  assert.equal(calls, 5, 'a failed read is retried, not cached');
});

test('a missing intraday table is only explained as normal when the daily table exists', () => {
  const missing = '找不到表或資源';
  const normal = presentExportRows([['events_20261211', '表存在', '180'], ['events_intraday_20261211', missing, 'x']]);
  assert.match(normal[1][1], /屬正常/);
  const alarming = presentExportRows([['events_20261211', missing, 'x'], ['events_intraday_20261211', missing, 'x']]);
  assert.equal(alarming[0][1], '指定匯出資源尚未找到');
  assert.equal(alarming[1][1], '指定匯出資源尚未找到');
  assert.equal(presentExportRows([['events_20261211', '授權失敗', 'x']])[0][1], '授權失敗');
});

test('export filenames carry their dates', () => {
  assert.equal(exportFilename('rinan-analytics', '2026-12-07', '2026-12-13'), 'rinan-analytics-2026-12-07-2026-12-13.xlsx');
  assert.equal(exportFilename('rinan-source-reports', '2026-12-13'), 'rinan-source-reports-2026-12-13.xlsx');
  assert.throws(() => exportFilename('x', '../etc'), /invalid_export_dates/);
});
