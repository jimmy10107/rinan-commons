#!/usr/bin/env node
// Daily GA4 (BigQuery export) → Supabase aggregate sync. Run by .github/workflows/analytics-etl.yml.
// Reads only event_date, event_name and stream_id from complete daily tables (never intraday),
// writes one row per (date, event_name) through a service-role-only RPC, and records the run.
// Days without a daily table produce no rows: a missing measurement is never written as zero.
import { BigQuery } from '@google-cloud/bigquery';

export const SOURCE_ID = 'bigquery';
export const METRIC_KEY = 'ga4_event_count';
export const OFFICIAL_STREAM_ID = '16515275352';
const TIMEZONE = 'Asia/Taipei';

const taipeiDate = date => new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE, dateStyle: 'short' }).format(date);

// Completed Taiwan days only: yesterday back to `lookbackDays` days ago (inclusive).
export function dateRange(now, lookbackDays) {
  const days = Number.isInteger(lookbackDays) && lookbackDays >= 1 && lookbackDays <= 31 ? lookbackDays : 3;
  const to = taipeiDate(new Date(now.getTime() - 864e5));
  const from = taipeiDate(new Date(now.getTime() - days * 864e5));
  return { from, to, start: from.replaceAll('-', ''), end: to.replaceAll('-', '') };
}

export function buildQuery(projectId, property) {
  if (!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(projectId || '')) throw new Error('etl_invalid_project');
  if (!/^[1-9][0-9]+$/.test(property || '')) throw new Error('etl_invalid_property');
  // `events_*` also matches `events_intraday_*`; their suffix starts with "intraday_", which sorts
  // after any digit, so a numeric BETWEEN range only ever reads complete daily tables.
  return `
    SELECT event_date, event_name, COUNT(*) AS event_count
    FROM \`${projectId}.analytics_${property}.events_*\`
    WHERE _TABLE_SUFFIX BETWEEN @start AND @end
      AND stream_id = @stream
    GROUP BY event_date, event_name
    ORDER BY event_date, event_name`;
}

export function toFacts(rows) {
  const facts = [];
  for (const row of rows) {
    const day = String(row.event_date ?? '');
    const name = String(row.event_name ?? '');
    // Number(null) and Number('') are 0; a missing count must stay missing, not become zero.
    if (row.event_count == null || row.event_count === '') continue;
    const count = Number(row.event_count);
    if (!/^\d{8}$/.test(day) || !/^[A-Za-z0-9_]{1,64}$/.test(name) || !Number.isFinite(count) || count < 0) continue;
    facts.push({
      source_id: SOURCE_ID,
      metric_key: METRIC_KEY,
      metric_date: `${day.slice(0, 4)}-${day.slice(4, 6)}-${day.slice(6, 8)}`,
      dimension_key: `event_name=${name}`,
      metric_value: count,
      status: 'LIVE',
    });
  }
  return facts;
}

export function classifyError(error) {
  const code = Number(error?.code);
  const text = String(error?.message ?? '');
  if (code === 401 || code === 403 || /permission|denied|unauthenticated/i.test(text)) return 'AUTH_EXPIRED';
  return 'API_ERROR';
}

export async function ingest(fetcher, supabaseUrl, serviceRoleKey, facts, run) {
  const response = await fetcher(new URL('/rest/v1/rpc/analytics_ingest_daily', supabaseUrl), {
    method: 'POST',
    headers: {
      apikey: serviceRoleKey,
      // Legacy service_role keys are JWTs and go in Authorization too; new sb_secret_ keys must not.
      ...(serviceRoleKey.startsWith('eyJ') ? { Authorization: `Bearer ${serviceRoleKey}` } : {}),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ facts, run }),
    signal: AbortSignal.timeout(20000),
  });
  // Never echo the response body: it could contain request details.
  if (!response.ok) throw Object.assign(new Error(`supabase_http_${response.status}`), { code: response.status });
  return Number(await response.json());
}

export async function run({ env = process.env, now = new Date(), fetcher = fetch, makeBigQuery = options => new BigQuery(options), dryRun = false } = {}) {
  const startedAt = now.toISOString();
  const range = dateRange(now, Number(env.LOOKBACK_DAYS || 3));
  const supabaseReady = /^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(env.SUPABASE_URL || '') && Boolean(env.SUPABASE_SERVICE_ROLE_KEY);
  if (!dryRun && !supabaseReady) return { status: 'NOT_CONFIGURED', reason: 'SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY missing' };

  const runRecord = extra => ({ source_id: SOURCE_ID, started_at: startedAt, date_from: range.from, date_to: range.to, ...extra });
  let facts, bytes;
  try {
    const bigquery = makeBigQuery({ projectId: env.BQ_PROJECT });
    const [job] = await bigquery.createQueryJob({
      query: buildQuery(env.BQ_PROJECT, env.GA4_PROPERTY_ID),
      location: env.BQ_LOCATION,
      params: { start: range.start, end: range.end, stream: OFFICIAL_STREAM_ID },
      maximumBytesBilled: env.BQ_MAX_BYTES || String(100 * 1024 * 1024),
    });
    const [rows] = await job.getQueryResults();
    const [metadata] = await job.getMetadata();
    bytes = Number(metadata?.statistics?.totalBytesProcessed ?? 0);
    facts = toFacts(rows);
  } catch (error) {
    const status = classifyError(error);
    if (!dryRun) await ingest(fetcher, env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, [], runRecord({ status, error_code: String(error?.code ?? 'unknown').slice(0, 40) }));
    return { status, range, error: String(error?.code ?? 'unknown') };
  }

  if (dryRun) return { status: 'DRY_RUN', range, facts: facts.length, bytes };
  // Zero rows usually means the day's export has not landed yet. That is not a verified zero,
  // so the run is logged as NO_NEW_DATA and no fact rows are written.
  const status = facts.length ? 'LIVE' : 'NO_NEW_DATA';
  const upserted = await ingest(fetcher, env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, facts,
    runRecord({ status, bytes_processed: bytes }));
  return { status, range, facts: facts.length, upserted, bytes };
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('bigquery-daily.mjs')) {
  const result = await run({ dryRun: process.argv.includes('--dry-run') });
  console.log(JSON.stringify(result));
  if (!['LIVE', 'NO_NEW_DATA', 'DRY_RUN'].includes(result.status)) process.exitCode = 1;
}
