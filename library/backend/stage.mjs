import { appendFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { catalogSql, readShelfCatalog } from './sync-books.mjs';

const name = 'rinan-library';
const origin = 'https://www.rinancommons.com';
const backend = fileURLToPath(new URL('.', import.meta.url));
const wrangler = fileURLToPath(new URL('../../node_modules/.bin/wrangler', import.meta.url));
const { CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: token, GITHUB_STEP_SUMMARY: summary } = process.env;
if (!/^[0-9a-f]{32}$/i.test(account ?? '') || !token) {
  throw Error('The repository Cloudflare deployment credential is unavailable.');
}

async function cloudflare(path, { method = 'GET', body, missing = false } = {}) {
  const response = await fetch('https://api.cloudflare.com/client/v4/accounts/' + account + path, {
    method,
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  });
  if (missing && response.status === 404) return null;
  const result = await response.json();
  if (!response.ok || !result.success) {
    throw Error('Cloudflare API HTTP ' + response.status + ' (' + (result.errors ?? []).map(error => error.code).join(',') + ').');
  }
  return result.result;
}

const { subdomain } = await cloudflare('/workers/subdomain');
if (!/^[a-z0-9-]+$/.test(subdomain ?? '')) throw Error('No account workers.dev subdomain found.');
const script = '/workers/scripts/' + name;
const existing = await cloudflare(script + '/settings', { missing: true });
if (existing && (await cloudflare(script + '/subdomain')).enabled) {
  throw Error('The existing library Worker is already live. Keep the live deployment intact.');
}

const databases = await cloudflare('/d1/database?name=' + name);
let database = databases.find(item => item.name === name);
if (existing && (!database || !existing.bindings?.some(binding =>
  binding.name === 'DB' && binding.type === 'd1' && binding.id === database.uuid
))) throw Error('The existing Worker does not match the dedicated library database.');

database ??= await cloudflare('/d1/database', { method: 'POST', body: { name } });
const databaseId = database.uuid;
if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(databaseId ?? '')) {
  throw Error('Cloudflare did not return the dedicated D1 UUID.');
}

const temp = mkdtempSync(join(backend, '.stage-'));
const config = join(temp, 'wrangler.toml');
const shelf = readShelfCatalog();

function run(args, capture = false) {
  return execFileSync(wrangler, [...args, '--config', config], {
    cwd: backend,
    env: { ...process.env, WRANGLER_SEND_METRICS: 'false', NO_COLOR: '1' },
    encoding: 'utf8',
    stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit',
    timeout: 150000,
  });
}

async function smokeTest(preview) {
  let healthy = false;
  for (let attempt = 0; attempt < 8 && !healthy; attempt++) {
    try {
      const response = await fetch(preview + '/api/health', {
        headers: { Origin: origin },
        signal: AbortSignal.timeout(5000),
      });
      healthy = response.ok && (await response.json()).ok === true &&
        response.headers.get('access-control-allow-origin') === origin;
    } catch {}
    if (!healthy) await new Promise(resolve => setTimeout(resolve, 2500));
  }
  if (!healthy) throw Error('The staged Worker did not report database readiness.');

  const check = async (path, status, { method = 'GET', headers } = {}) => {
    const response = await fetch(preview + path, { method, headers, signal: AbortSignal.timeout(10000) });
    if (response.status !== status) {
      const type = response.headers.get('content-type');
      const isWorkerError = type?.includes('application/json') && (await response.json().catch(() => null))?.error === 'not found';
      const detail = isWorkerError ? ' The Worker did not recognize the path.' : '';
      throw Error(method + ' ' + path + ' returned ' + response.status + ', expected ' + status + ' (' + type + ').' + detail);
    }
    return response;
  };

  const preflight = await check('/api/borrow', 204, {
    method: 'OPTIONS',
    headers: {
      Origin: origin,
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'authorization,content-type',
    },
  });
  if (preflight.headers.get('access-control-allow-origin') !== origin) throw Error('Unexpected browser origin.');
  await check('/api/books', 403, { headers: { Origin: 'https://unrelated.example' } });
  for (const path of ['/api/books', '/api/me/loans', '/api/admin/loans', '/api/admin/events']) {
    const response = await check(path, 401);
    if (response.headers.get('cache-control') !== 'no-store') throw Error('Personal endpoint may be cached.');
  }
  await check('/api/borrow', 401, { method: 'POST' });
  await check('/api/return', 401, { method: 'POST' });
  await check('/api/me/loans', 401, { headers: { Authorization: 'Bearer library-test-invalid' } });
}

try {
  const content = readFileSync(join(backend, 'wrangler.toml'), 'utf8')
    .replace('main = "worker.js"', 'main = "../worker.js"')
    .replace('preview_urls = false', 'preview_urls = true')
    .replace(/^database_id = ".*"$/m, 'database_id = "' + databaseId + '"');
  writeFileSync(config, content);
  const catalogFile = join(temp, 'catalog.sql');
  writeFileSync(catalogFile, catalogSql(shelf, { preserveStock: true }));
  for (const file of [join(backend, 'schema.sql'), catalogFile]) {
    run(['d1', 'execute', name, '--remote', '--file', file, '--yes']);
  }
  const [counts] = await cloudflare('/d1/database/' + databaseId + '/query', {
    method: 'POST',
    body: { sql: 'SELECT COUNT(*) AS books FROM books' },
  });
  if (!(counts?.results?.[0]?.books >= shelf.length)) throw Error('The remote catalog import did not match the source.');

  const deployment = run(['deploy', '--keep-vars'], true);
  const version = deployment.match(/Current Version ID:\s*([0-9a-f-]{36})/i)?.[1];
  const settings = await cloudflare(script + '/settings');
  if (!settings.bindings?.some(binding => binding.type === 'd1' && binding.name === 'DB' && binding.id === databaseId)) {
    throw Error('The deployed Worker is missing the dedicated DB binding.');
  }
  for (const [name, text] of Object.entries({
    APP_ORIGIN: origin, LINE_CHANNEL_ID: '2012936362', LOAN_DAYS: '14',
  })) {
    if (!settings.bindings.some(binding => binding.name === name && binding.text === text)) {
      throw Error('The deployed Worker is missing the expected ' + name + ' setting.');
    }
  }
  if (!version || (await cloudflare(script + '/subdomain')).enabled) {
    throw Error('The staged version could not be verified as separate from the live URL.');
  }
  const workerUrl = 'https://' + name + '.' + subdomain + '.workers.dev';
  const preview = 'https://' + version.slice(0, 8) + '-' + name + '.' + subdomain + '.workers.dev';
  console.log('Staged worker version: ' + preview);
  console.log('Reserved worker URL: ' + workerUrl);
  await smokeTest(preview);
  const report = [
    '## Library staging verification',
    '',
    '- Cloudflare D1 UUID: ' + databaseId,
    '- Synced books: ' + counts.results[0].books,
    '- Worker URL reserved for release: ' + workerUrl,
    '- Tested version URL: ' + preview,
    '- Passed database readiness, CORS, missing and invalid LINE authentication, and no-store checks.',
    '',
  ].join('\n');
  if (summary) appendFileSync(summary, report);
  console.log(report);
} finally {
  rmSync(temp, { recursive: true, force: true });
}
