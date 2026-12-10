import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { isDeepStrictEqual } from 'node:util';
import { applyPassportMigration, assertPassportSchema } from './passport-migration.mjs';

const { CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: token } = process.env;
if (!/^[0-9a-f]{32}$/i.test(account ?? '') || !token) throw Error('Missing Cloudflare deployment credentials');
const mode = process.env.LIBRARY_DEPLOY_MODE || 'code-only';
if (!['code-only', 'full'].includes(mode)) throw Error('Unknown library deployment mode');
const schemaMigration = process.env.LIBRARY_SCHEMA_MIGRATION || 'none';
if (!['none', 'passport-v1', 'passport-v2'].includes(schemaMigration)) throw Error('Unknown library schema migration');
const release = JSON.parse(readFileSync(new URL('../public-release.json', import.meta.url), 'utf8'));
if (typeof release.borrowingEnabled !== 'boolean') throw Error('Invalid public borrowing release setting');
const publicBorrowingEnabled = release.borrowingEnabled;
const code = readFileSync(process.argv[2]);
const api = 'https://api.cloudflare.com/client/v4/accounts/' + account;
const worker = '/workers/scripts/rinan-library';
const databaseId = '7e1794a9-a5da-47ff-84a1-5466463b5cbd';
const origin = 'https://www.rinancommons.com';
const production = 'https://rinan-library.jimmy10107-tw.workers.dev';
const reminderCron = '*/15 * * * *';
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function cloudflare(path, method = 'GET', body) {
  const multipart = body instanceof FormData;
  const headers = { Authorization: 'Bearer ' + token };
  if (body && !multipart) headers['Content-Type'] = 'application/json';
  const response = await fetch(api + path, {
    method, headers, body: multipart ? body : JSON.stringify(body),
    redirect: 'error', signal: AbortSignal.timeout(30000),
  });
  const data = await response.json();
  if (!response.ok || !data.success) {
    const failures = (data.errors ?? []).map(({code, message = ''}) => {
      // Only log error classes/locations, never request data or remote error excerpts.
      const category = /syntaxerror|syntax error|unexpected token/i.test(message) ? 'JavaScript syntax' :
        /no such module|not found.*module/i.test(message) ? 'unresolved module' :
        /binding/i.test(message) ? 'Worker binding' : 'Cloudflare validation';
      const location = String(message).match(/worker\.mjs:\d+(?::\d+)?/i)?.[0] || '';
      return [code, category, location].filter(Boolean).join(' ');
    });
    throw Error(method + ' ' + path + ' returned HTTP ' + response.status + ' (' + failures.join(', ') + ')');
  }
  return data.result;
}

function validateWorker(bindings, checkRelease = false) {
  if (!bindings.some(b => b.name === 'DB' && b.type === 'd1' && b.id === databaseId) ||
      !bindings.some(b => b.name === 'ADMIN_IDS' && b.type === 'secret_text') ||
      !bindings.some(b => b.name === 'APP_ORIGIN' && b.text === origin) ||
      !bindings.some(b => b.name === 'LINE_CHANNEL_ID' && b.text === '2012936362') ||
      !bindings.some(b => b.name === 'LOAN_DAYS' && b.text === '14')) throw Error('Unexpected borrowing Worker configuration');
  if (checkRelease && !bindings.some(b => b.name === 'PUBLIC_BORROWING_ENABLED' &&
      b.type === 'plain_text' && b.text === String(publicBorrowingEnabled))) {
    throw Error('The public borrowing switch was not applied');
  }
}

async function query(sql) {
  const [statement] = await cloudflare('/d1/database/' + databaseId + '/query', 'POST', {sql});
  if (!statement?.success) throw Error('D1 schema operation failed');
  return statement.results;
}

async function applySchema() {
  // SQLite separates complete CREATE statements, including triggers with semicolons in their bodies.
  const parser = new DatabaseSync(':memory:');
  try {
    let rest = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8').replace(/^\s*--.*$/gm, '').trim();
    while (rest) {
      const statement = parser.prepare(rest);
      const sql = statement.sourceSQL;
      if (!/^CREATE (?:UNIQUE )?(?:TABLE|INDEX|TRIGGER) IF NOT EXISTS /i.test(sql)) throw Error('Expected additive D1 schema');
      statement.run();
      await query(sql);
      rest = rest.slice(sql.length).trim();
    }
  } finally {
    parser.close();
  }
}

async function lineBindings(existing) {
  const bindings = [];
  const currentId = existing.find(b => b.name === 'LINE_OFFICIAL_ACCOUNT_ID')?.text;
  const accountId = process.env.LIBRARY_LINE_OFFICIAL_ACCOUNT_ID?.trim() || '@914zikih';
  if (!/^@[a-z0-9_.-]{1,32}$/i.test(accountId)) throw Error('Invalid official account Basic or Premium ID');
  if (accountId !== currentId) bindings.push({name:'LINE_OFFICIAL_ACCOUNT_ID', type:'plain_text', text:accountId});
  const candidate = process.env.LIBRARY_LINE_MESSAGING_ACCESS_TOKEN;
  if (candidate) {
    const response = await fetch('https://api.line.me/v2/bot/info', {
      headers:{ Authorization:'Bearer ' + candidate }, redirect:'error', signal:AbortSignal.timeout(10000),
    }).catch(() => null);
    const bot = response?.ok ? await response.json() : {};
    if (![bot.basicId, bot.premiumId].includes(accountId)) {
      console.log('Messaging API token identity could not be verified; automatic sending disabled.');
      return [...bindings,{name:'LINE_REMINDERS_ENABLED',type:'plain_text',text:'false'}];
    }
    bindings.push({name:'LINE_MESSAGING_ACCESS_TOKEN', type:'secret_text', text:candidate});
  }
  if (process.env.LIBRARY_LINE_PUSH_ENABLED === 'true' &&
      (candidate || existing.some(b => b.name === 'LINE_MESSAGING_ACCESS_TOKEN' && b.type === 'secret_text'))) {
    bindings.push({name:'LINE_REMINDERS_ENABLED', type:'plain_text', text:'true'});
  } else if (accountId !== currentId || process.env.LIBRARY_LINE_PUSH_ENABLED === 'false') {
    bindings.push({name:'LINE_REMINDERS_ENABLED', type:'plain_text', text:'false'});
  }
  return bindings;
}

async function smokeTest() {
  for (let attempt = 0; attempt < 12; attempt++) {
    try {
      for (const [path, method, status] of [
        ['/api/health','GET',200], ['/api/shelf-status','GET',200], ['/api/catalog','GET',200],
        ['/api/borrow','POST',publicBorrowingEnabled ? 401 : 503],
        ['/api/books','GET',401], ['/api/me/account','GET',401],
        ['/api/me/contact','GET',401], ['/api/me/contact','PUT',401], ['/api/admin/loans','GET',401],
        ['/api/admin/events','GET',401], ['/api/admin/monitor','GET',401],
        ['/api/me/passport','GET',401], ['/api/me/stamps','POST',401],
        ['/api/integrations/library-report','GET',401], ['/api/me/contact','OPTIONS',204],
      ]) {
        const response = await fetch(production + path, {method, headers:{
          Origin: origin, 'Access-Control-Request-Method':'PUT',
          'Access-Control-Request-Headers':'authorization,content-type',
        }, redirect:'error', signal:AbortSignal.timeout(7000)});
        if (response.status !== status || response.headers.get('cache-control') !== 'no-store' ||
            response.headers.get('access-control-allow-origin') !== origin ||
            (method === 'OPTIONS' && !response.headers.get('access-control-allow-methods')?.includes('PUT'))) throw Error(path + ': ' + response.status);
        if (path === '/api/health') {
          const health = await response.json();
          if (!health.ok || health.publicBorrowingEnabled !== publicBorrowingEnabled) throw Error('Public release health mismatch');
        }
        if (path === '/api/shelf-status') {
          const shelf = await response.json();
          if (!Array.isArray(shelf) || !shelf.length || shelf.some(row =>
            Object.keys(row).sort().join(',') !== 'id,status' ||
            typeof row.id !== 'string' || typeof row.status !== 'string')) throw Error('Public shelf status unavailable');
        }
        if (path === '/api/catalog') {
          const catalog = await response.json();
          if (catalog.schemaVersion !== 1 || !Array.isArray(catalog.books) || !catalog.books.length ||
              catalog.summary?.titles !== catalog.books.length || catalog.publicBorrowingEnabled !== publicBorrowingEnabled ||
              catalog.books.some(row => Object.keys(row).sort().join(',') !== 'author,available,borrowed,copies,cover,id,isbn,status,title' ||
                !Number.isInteger(row.copies) || !Number.isInteger(row.borrowed) || !Number.isInteger(row.available))) {
            throw Error('Shared public catalog unavailable');
          }
        }
        if (path === '/api/borrow' && !publicBorrowingEnabled) {
          const closed = await response.json();
          if (closed.code !== 'BORROWING_NOT_OPEN' || closed.error !== '借閱服務尚未開放，開放時間將另行公告。') {
            throw Error('New borrowing is not safely suspended');
          }
        }
      }
      return;
    } catch (error) {
      if (attempt === 11) throw error;
      await sleep(2500);
    }
  }
}

const getDeployment = async () => (await cloudflare(worker + '/deployments')).deployments[0];
const deployVersions = versions => cloudflare(worker + '/deployments', 'POST', {strategy:'percentage', versions});
const schedules = async () => (await cloudflare(worker + '/schedules')).schedules.map(s => s.cron);
const previous = await getDeployment();
const settings = await cloudflare(worker + '/settings');
validateWorker(settings.bindings);
const subdomain = await cloudflare(worker + '/subdomain');
if (!subdomain.enabled || (await cloudflare('/workers/subdomain')).subdomain !== 'jimmy10107-tw') throw Error('Unexpected Worker URL');
const beforeCrons = await schedules();
const overrides = [{name:'PUBLIC_BORROWING_ENABLED',type:'plain_text',text:String(publicBorrowingEnabled)}];
if (mode === 'full') {
  overrides.push(...await lineBindings(settings.bindings));
  if (process.env.LIBRARY_MAIL_KEY) {
    if (process.env.LIBRARY_MAIL_KEY.length<32) throw Error('Invalid mail relay configuration');
    const relay = await fetch('https://oikecalsogotyqtbivhw.supabase.co/functions/v1/rinan-library-mail', {
      headers:{Authorization:'Bearer '+process.env.LIBRARY_MAIL_KEY}, redirect:'error', signal:AbortSignal.timeout(20000),
    });
    if (relay.status !== 204) throw Error('Email relay or Gmail SMTP is not ready; borrowing Worker was not changed');
    overrides.push({name:'LIBRARY_MAIL_KEY',type:'secret_text',text:process.env.LIBRARY_MAIL_KEY});
  }
  if (!overrides.some(b=>b.name==='LIBRARY_MAIL_KEY') && !settings.bindings.some(b=>b.name==='LIBRARY_MAIL_KEY')) throw Error('Configure the library email verification relay before deploying membership');
  if (process.env.LIBRARY_LINE_CHANNEL_SECRET) overrides.push({name:'LINE_MESSAGING_CHANNEL_SECRET',type:'secret_text',text:process.env.LIBRARY_LINE_CHANNEL_SECRET});
  if (process.env.LIBRARY_REPORT_KEY) {
    const key = process.env.LIBRARY_REPORT_KEY;
    if (key.length < 32 || key.length > 4096 || /\s/.test(key)) throw Error('Invalid read-only library report key');
    overrides.push({name:'LIBRARY_REPORT_KEY',type:'secret_text',text:key});
  }
  await applySchema();
}
if (schemaMigration !== 'none') {
  const migration = await applyPassportMigration(query, schemaMigration);
  console.log('Passport schema: ' + schemaMigration + ' verified; table created: ' + migration.created + '; nullable recipe column added: ' + migration.upgraded);
}
// Even an explicitly requested older migration cannot publish code that reads
// recipe_json before passport-v2 exists. Old Worker versions remain compatible
// with this additive nullable column, so rolling back code never removes data.
// With schema_migration=none this checks only schema and cannot write data.
await assertPassportSchema(query);

const metadata = {
  main_module:'worker.mjs', compatibility_date:settings.compatibility_date ?? '2026-05-01',
  compatibility_flags:settings.compatibility_flags ?? [],
  bindings:overrides, keep_bindings:[...new Set(settings.bindings.map(b => b.type))],
};
for (const field of ['placement','limits','tail_consumers','observability']) {
  if (settings[field] != null) metadata[field] = settings[field];
}
const form = new FormData();
form.set('metadata', JSON.stringify(metadata));
form.set('worker.mjs', new Blob([code], {type:'application/javascript+module'}), 'worker.mjs');
const version = await cloudflare(worker + '/versions', 'POST', form);
if (!version.id || (await getDeployment()).id !== previous.id) throw Error('Concurrent deployment; new version was not activated');
await deployVersions([{version_id:version.id, percentage:100}]);
try {
  const after = await cloudflare(worker + '/settings');
  validateWorker(after.bindings, true);
  for (const binding of settings.bindings) {
    const retained = after.bindings.find(b => b.name === binding.name && b.type === binding.type);
    if (!retained) throw Error('A previous binding was not preserved');
    if (mode === 'code-only' && binding.name !== 'PUBLIC_BORROWING_ENABLED' &&
        !isDeepStrictEqual(binding, retained)) throw Error('An existing binding changed during a code-only release');
  }
  await smokeTest();
  if (mode === 'full' && !beforeCrons.includes(reminderCron)) {
    await cloudflare(worker + '/schedules','PUT',[...beforeCrons.filter(c=>c!=='*/15 2-11 * * *'),reminderCron].map(cron => ({cron})));
  }
  const liveCrons = await schedules();
  if (mode === 'code-only') {
    if (!isDeepStrictEqual([...beforeCrons].sort(), [...liveCrons].sort())) throw Error('A schedule changed during a code-only release');
  } else if (![...beforeCrons.filter(c=>c!=='*/15 2-11 * * *'),reminderCron].every(c => liveCrons.includes(c))) throw Error('Cron verification failed');
  const binding = name => after.bindings.find(b => b.name === name);
  console.log('Production Worker ' + version.id + ': ' + mode + ' release; public shelf, protected endpoints and borrowing switch verified.');
  console.log('Public borrowing enabled: ' + publicBorrowingEnabled);
  if (mode === 'code-only') console.log((schemaMigration !== 'none' ? 'Only the reviewed additive ' + schemaMigration + ' schema was permitted; ' : 'D1 migrations were skipped; ') + 'LINE/mail configuration and schedule changes were skipped; previous bindings and schedules preserved.');
  console.log('Official account configured: ' + Boolean(binding('LINE_OFFICIAL_ACCOUNT_ID')?.text));
  console.log('Messaging token configured: ' + (binding('LINE_MESSAGING_ACCESS_TOKEN')?.type === 'secret_text'));
  console.log('Reminder sending enabled: ' + (binding('LINE_REMINDERS_ENABLED')?.text === 'true'));
  console.log('Read-only report key configured: ' + (binding('LIBRARY_REPORT_KEY')?.type === 'secret_text'));
} catch (error) {
  const live = await getDeployment();
  if (live.versions.length === 1 && live.versions[0].version_id === version.id) {
    await deployVersions(previous.versions.map(({version_id,percentage}) => ({version_id,percentage})));
  }
  throw error;
}
