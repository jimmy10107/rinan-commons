import { writeFileSync, appendFileSync, mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const env = process.env, name = 'rinan-first-party-analytics';
if (!env.CLOUDFLARE_API_TOKEN || !/^[a-f0-9]{32}$/i.test(env.CLOUDFLARE_ACCOUNT_ID || '')) throw Error('Missing scoped Cloudflare deployment credentials');
if (env.GITHUB_REPOSITORY !== 'jimmy10107/rinan-commons' || env.GITHUB_REF !== 'refs/heads/main' || !/^[a-f0-9]{40}$/.test(env.GITHUB_SHA || '')) throw Error('Production deployment requires the reviewed main commit');
const api = 'https://api.cloudflare.com/client/v4/accounts/' + env.CLOUDFLARE_ACCOUNT_ID;
async function cf(path, method = 'GET', body) {
  const response = await fetch(api + path, { method, headers: { Authorization: 'Bearer ' + env.CLOUDFLARE_API_TOKEN, 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(25000) });
  const result = await response.json();
  if (!response.ok || !result.success) throw Error('Cloudflare HTTP ' + response.status + ' codes ' + (result.errors || []).map(x => x.code).join(','));
  return result.result;
}
const domain = (await cf('/workers/subdomain')).subdomain;
if (!/^[a-z0-9-]+$/.test(domain || '')) throw Error('No registered workers.dev subdomain');
const base = `https://${name}.${domain}.workers.dev`;
const list = await cf('/d1/database?name=' + name);
let id = list.find(x => x.name === name)?.uuid;
if (!id) id = (await cf('/d1/database', 'POST', { name })).uuid;
if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id || '')) throw Error('Invalid dedicated D1 id');
const dir = mkdtempSync(join(tmpdir(), 'rinan-analytics-'));
const probeId = randomUUID(), privateProbeId = randomUUID(), controlProbeId = randomUUID();
const probeIds = [probeId, privateProbeId, controlProbeId];
const query = async (sql, params = []) => {
  const result = await cf('/d1/database/' + id + '/query', 'POST', { sql, params });
  if (!Array.isArray(result) || result.some(row => row.success === false)) throw Error('D1 query failed');
  return result;
};
try {
  const config = join(dir, 'wrangler.json');
  writeFileSync(config, JSON.stringify({
    name, main: resolve('analytics-v1/worker.mjs'), compatibility_date: '2026-12-01',
    workers_dev: true, preview_urls: false, observability: { enabled: false },
    vars: { ALLOWED_ORIGINS: 'https://www.rinancommons.com,https://train.rinancommons.com,https://speaker.rinancommons.com', RELEASE: env.GITHUB_SHA },
    d1_databases: [{ binding: 'DB', database_name: name, database_id: id }],
    ratelimits: [
      { name: 'EVENT_LIMITER', namespace_id: '613001', simple: { limit: 120, period: 60 } },
      { name: 'SITE_LIMITER', namespace_id: '613002', simple: { limit: 2400, period: 60 } },
      { name: 'REPORT_LIMITER', namespace_id: '613003', simple: { limit: 120, period: 60 } },
    ], triggers: { crons: ['0 19 * * *'] },
  }));
  const wr = args => execFileSync('node_modules/.bin/wrangler', args, { stdio: 'inherit', env: { ...env, WRANGLER_SEND_METRICS: 'false' } });
  wr(['d1', 'execute', name, '--config', config, '--remote', '--file=analytics-v1/schema.sql', '--yes']);
  wr(['deploy', '--config', config]);
  let health;
  for (let attempt = 0; attempt < 12; attempt++) {
    try {
      const response = await fetch(base + '/health', { signal: AbortSignal.timeout(10000), cache: 'no-store' });
      health = response.ok && await response.json();
      if (health?.ok && health.release === env.GITHUB_SHA) break;
    } catch { /* DNS and deployment propagation may take a few seconds. */ }
    await new Promise(resolve => setTimeout(resolve, 5000));
  }
  if (!health?.ok || health.release !== env.GITHUB_SHA) throw Error('Live health or deployed release did not match');
  const payload = { id: probeId, session: randomUUID(), event: 'page_view', page: '/copyright/', properties: { sequence: 1, target: 'deployment_probe' } };
  const post = (body, headers = {}) => fetch(base + '/events', { method: 'POST', headers: { Origin: 'https://www.rinancommons.com', 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
  const collectorAckMs = [];
  for (let i = 0; i < 2; i++) {
    const started = performance.now();
    if ((await post(payload)).status !== 204) throw Error('Live collector write failed');
    collectorAckMs.push(Math.round(performance.now() - started));
  }
  const controlPayload = { ...payload, id: controlProbeId, event: 'control_change', properties: { sequence: 2, target: 'deployment_probe', control_type: 'range', position: 7, surface: '/maps/', destination: '/visit/', value: 'never_store_this' } };
  const controlStarted = performance.now();
  if ((await post(controlPayload)).status !== 204) throw Error('Live control contract failed');
  collectorAckMs.push(Math.round(performance.now() - controlStarted));
  const storedControl = await query('SELECT properties FROM events WHERE id=?', [controlProbeId]);
  const expectedControl = { sequence: 2, target: 'deployment_probe', surface: '/maps/', destination: '/visit/', control_type: 'range', position: 7 };
  if (JSON.stringify(JSON.parse(storedControl[0]?.results?.[0]?.properties || '{}')) !== JSON.stringify(expectedControl)) throw Error('Control sanitization or read-after-ack failed');
  if ((await post(payload, { Origin: 'https://unapproved.invalid' })).status !== 403) throw Error('Origin rejection failed');
  if ((await post({ ...payload, id: privateProbeId }, { 'Sec-GPC': '1' })).status !== 204) throw Error('Privacy signal response failed');
  if ((await fetch(base + '/report?from=2026-12-13&to=2026-12-13&section=pages', { signal: AbortSignal.timeout(10000) })).status !== 401) throw Error('Aggregate authentication failed closed');
  const counts = await query('SELECT id,count(*) AS count FROM events WHERE id IN (?,?,?) GROUP BY id', probeIds);
  const rows = counts?.[0]?.results || [];
  if (rows.length !== 2 || ![probeId, controlProbeId].every(id => rows.some(row => row.id === id && row.count === 1))) throw Error('Write/dedup/privacy verification failed');
  await query('DELETE FROM events WHERE id IN (?,?,?)', probeIds);
  const cleaned = await query('SELECT count(*) AS remaining FROM events WHERE id IN (?,?,?)', probeIds);
  if (cleaned[0]?.results?.[0]?.remaining !== 0) throw Error('Probe cleanup was not verified');
  const record = { worker: base, endpoint: base + '/events', commit: env.GITHUB_SHA, version: health.version, checked_at: new Date().toISOString(), collector_ack_ms: collectorAckMs, latency_scope: 'GitHub Actions to collector HTTP acknowledgement; not visitor end-to-end latency or SLA', checks: ['health', 'deployed_commit', 'real_d1_write', 'idempotent_duplicate', 'control_change_contract', 'read_after_ack', 'private_fields_removed', 'denied_origin', 'gpc_no_write', 'private_aggregates', 'synthetic_rows_removed'] };
  writeFileSync('analytics-v1/deployment-result.json', JSON.stringify(record, null, 2) + '\n');
  if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, `### First-party analytics deployed\n\n- Worker: ${base}\n- Commit: ${env.GITHUB_SHA}\n- Live D1 write, duplicate suppression, privacy signal and origin/authentication checks passed.\n- Synthetic records removed; no visitor counts claimed.\n- Browser activation is controlled by public/analytics/config.json.\n`);
  console.log(JSON.stringify(record));
} finally {
  // Only the three UUIDs created by this run are eligible for deletion.
  try { await query('DELETE FROM events WHERE id IN (?,?,?)', probeIds); } catch { console.error('Probe cleanup must be checked for this run'); }
  rmSync(dir, { recursive: true, force: true });
}
