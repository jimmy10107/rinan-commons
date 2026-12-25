// Scheduled black-box canary. Synthetic rows are removed before reporting success.
// This cannot measure events blocked before reaching the collector.
import { randomUUID } from 'node:crypto';
import { appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const site = 'https://www.rinancommons.com';
const collector = 'https://rinan-first-party-analytics.jimmy10107-tw.workers.dev';
const dashboard = 'https://analytics.rinancommons.com';
const dbName = 'rinan-first-party-analytics';

function requireState(condition, label) {
  if (!condition) throw Error(label);
}
async function request(fetcher, url, options = {}) {
  return fetcher(url, {
    redirect: 'manual',
    signal: AbortSignal.timeout(12000),
    cache: 'no-store',
    ...options,
  });
}
async function getJson(fetcher, url, label) {
  const response = await request(fetcher, url, { headers: { Accept: 'application/json' } });
  requireState(response.status === 200, label + '_http_' + response.status);
  let body;
  try { body = await response.json(); } catch { throw Error(label + '_invalid_json'); }
  return body;
}
export async function runLiveCanary({ fetcher = fetch, accountId, apiToken, repository, ref, now = () => new Date() } = {}) {
  requireState(repository === 'jimmy10107/rinan-commons' && ref === 'refs/heads/main', 'untrusted_execution_context');
  requireState(/^[a-f0-9]{32}$/i.test(accountId || '') && Boolean(apiToken), 'missing_cloudflare_access');

  const started = Date.now();
  const config = await getJson(fetcher, site + '/analytics/config.json', 'public_config');
  requireState(config?.enabled === true && config.endpoint === collector + '/events', 'public_collection_disabled_or_mismatched');
  const tracker = await request(fetcher, site + '/analytics/track.js');
  requireState(tracker.status === 200, 'tracker_asset_http_' + tracker.status);
  const trackerSource = await tracker.text();
  requireState(trackerSource.includes('firstPartySend') && trackerSource.includes('control_change'), 'tracker_asset_missing_features');

  const worker = await getJson(fetcher, collector + '/health', 'collector_health');
  requireState(worker?.ok === true && /^\d+\.\d+\.\d+$/.test(worker.version || ''), 'collector_not_ready');
  const ready = await getJson(fetcher, dashboard + '/health/first-party', 'private_report_bridge');
  requireState(ready?.ok === true && ready.service === 'first-party-analytics', 'report_bridge_unavailable');

  // Node clients bypass browser CORS. Check the actual preflight and response policy.
  const preflight = await request(fetcher, collector + '/events', {
    method: 'OPTIONS',
    headers: {
      Origin: site, 'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'content-type',
    },
  });
  const methods = preflight.headers.get('Access-Control-Allow-Methods') || '';
  const allowedHeaders = preflight.headers.get('Access-Control-Allow-Headers') || '';
  requireState(preflight.status === 204
    && preflight.headers.get('Access-Control-Allow-Origin') === site
    && methods.includes('POST')
    && allowedHeaders.toLowerCase().includes('content-type'),
    'browser_cors_preflight_failed');

  const privateReport = await request(fetcher, collector + '/report?section=quality&from=2026-12-12&to=2026-12-12');
  requireState(privateReport.status === 401, 'collector_report_not_private');
  const privateRefresh = await request(fetcher, dashboard + '/behavior/refresh?section=quality&from=2026-12-12&to=2026-12-12');
  requireState(privateRefresh.status === 401, 'dashboard_refresh_not_private');

  const apiRoot = 'https://api.cloudflare.com/client/v4/accounts/' + accountId;
  async function cf(path, method = 'GET', body) {
    const response = await request(fetcher, apiRoot + path, {
      method,
      headers: { Authorization: 'Bearer ' + apiToken, 'Content-Type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    requireState(response.ok, 'cloudflare_api_http_' + response.status);
    let result;
    try { result = await response.json(); } catch { throw Error('cloudflare_invalid_json'); }
    requireState(result?.success === true, 'cloudflare_api_failure');
    return result.result;
  }
  const databases = await cf('/d1/database?name=' + dbName);
  requireState(Array.isArray(databases), 'database_lookup_failed');
  const match = databases.filter(db => db?.name === dbName && /^[a-f0-9-]{36}$/i.test(db.uuid || ''));
  requireState(match.length === 1, 'missing_or_ambiguous_dedicated_database');
  const dbId = match[0].uuid;
  async function query(sql, params = []) {
    const data = await cf('/d1/database/' + dbId + '/query', 'POST', { sql, params });
    requireState(Array.isArray(data) && data.length === 1 && data[0].success === true && Array.isArray(data[0].results), 'd1_query_failed');
    return data[0].results;
  }

  const ids = [randomUUID(), randomUUID(), randomUUID()];
  const session = randomUUID();
  const payload = {
    id: ids[0], session, event: 'control_change', page: '/copyright/',
    properties: { sequence: 1, target: 'canary_probe', control_type: 'checkbox', checked: true, value: 'DO_NOT_KEEP' },
  };
  async function post(event, origin = site, extraHeaders = {}) {
    return request(fetcher, collector + '/events', {
      method: 'POST',
      headers: { Origin: origin, 'Content-Type': 'application/json', ...extraHeaders },
      body: JSON.stringify(event),
    });
  }
  let collectorAckMs = null;
  let verified = false;
  try {
    const t = Date.now();
    const first = await post(payload);
    collectorAckMs = Date.now() - t;
    requireState(first.status === 204, 'live_write_not_acknowledged');
    requireState(first.headers.get('Access-Control-Allow-Origin') === site, 'collector_post_cors_headers_missing');
    const duplicate = await post(payload);
    requireState(duplicate.status === 204, 'duplicate_not_accepted_idempotently');
    const gpc = await post({ ...payload, id: ids[1], event: 'page_view' }, site, { 'Sec-GPC': '1' });
    requireState(gpc.status === 204, 'privacy_signal_not_respected');
    const foreign = await post({ ...payload, id: ids[2], event: 'page_view' }, 'https://unapproved.invalid');
    requireState(foreign.status === 403, 'foreign_origin_accepted');

    const rows = await query('SELECT id,site,page,event,properties FROM events WHERE id IN (?,?,?)', ids);
    requireState(rows.length === 1 && rows[0].id === ids[0], 'write_dedup_or_privacy_check_failed');
    requireState(rows[0].site === 'www.rinancommons.com' && rows[0].page === '/copyright/' && rows[0].event === 'control_change', 'stored_event_scope_incorrect');
    const safe = JSON.parse(rows[0].properties);
    requireState(JSON.stringify(safe) === JSON.stringify({
      sequence: 1, target: 'canary_probe', control_type: 'checkbox', checked: true,
    }), 'stored_properties_not_sanitized');
    verified = true;
  } finally {
    // Delete only the UUIDs from this run, including if an acknowledgement is lost.
    await query('DELETE FROM events WHERE id IN (?,?,?)', ids);
    const remaining = await query('SELECT count(*) AS n FROM events WHERE id IN (?,?,?)', ids);
    requireState(remaining.length === 1 && Number(remaining[0].n) === 0, 'synthetic_cleanup_failed');
  }
  requireState(verified, 'verification_did_not_complete');
  return {
    state: 'verified',
    checked_at: now().toISOString(),
    collector_version: worker.version,
    synthetic_rows_remaining: 0,
    collector_ack_ms: collectorAckMs,
    duration_ms: Date.now() - started,
    scope: 'synthetic HTTP client -> Worker -> real D1; not end-user delivery latency, all-action coverage, or visitor traffic',
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runLiveCanary({
    accountId: process.env.CLOUDFLARE_ACCOUNT_ID,
    apiToken: process.env.CLOUDFLARE_API_TOKEN,
    repository: process.env.GITHUB_REPOSITORY,
    ref: process.env.GITHUB_REF,
  }).then(result => {
    const summary = [
      '### Rinan Analytics live canary',
      '',
      '- Result: verified',
      '- Collector: ' + result.collector_version,
      '- Synthetic D1 rows after cleanup: 0',
      '- Collector response: ' + result.collector_ack_ms + ' ms (single GitHub runner sample; not visitor SLA)',
      '- Checks: public config, tracker asset, collector health, report bridge, browser CORS preflight/response, private reports, D1 write/read, duplicate, privacy, origin and cleanup',
      '',
      'Monitoring verifies infrastructure, not every browser event or real-visitor counts.',
      '',
    ].join('\n');
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
    console.info('rinan_live_canary_success', { version: result.collector_version, synthetic_rows_remaining: 0, checked_at: result.checked_at });
  }).catch(error => {
    console.error('rinan_live_canary_failed', { reason: String(error.message || 'unknown').slice(0, 100) });
    process.exitCode = 1;
  });
}
