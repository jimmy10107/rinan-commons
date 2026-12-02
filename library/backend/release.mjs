import { appendFileSync } from 'node:fs';

const { CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: token, GITHUB_STEP_SUMMARY: summary } = process.env;
if (!/^[0-9a-f]{32}$/i.test(account ?? '') || !token) throw Error('Deployment credential unavailable');
const script = '/workers/scripts/rinan-library';
const databaseId = '7e1794a9-a5da-47ff-84a1-5466463b5cbd';
const origin = 'https://www.rinancommons.com';
async function api(path, body) {
  const response = await fetch('https://api.cloudflare.com/client/v4/accounts/' + account + path, {
    method: body ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body), redirect: 'error', signal: AbortSignal.timeout(15000),
  });
  const data = await response.json();
  if (!response.ok || !data.success) throw Error('Cloudflare API failed: ' + response.status);
  return data.result;
}
const settings = await api(script + '/settings');
if (!settings.bindings.some(b => b.type === 'd1' && b.name === 'DB' && b.id === databaseId)) throw Error('DB mismatch');
for (const [name, text] of Object.entries({APP_ORIGIN:origin, LINE_CHANNEL_ID:'2012936362', LOAN_DAYS:'14'})) {
  if (!settings.bindings.some(b => b.name === name && b.text === text)) throw Error('Setting mismatch: ' + name);
}
const [counts] = await api('/d1/database/' + databaseId + '/query', {sql:'SELECT COUNT(*) AS books FROM books'});
if (counts.results[0].books < 132) throw Error('Catalog incomplete');
const { subdomain } = await api('/workers/subdomain');
if (subdomain !== 'jimmy10107-tw') throw Error('Unexpected account subdomain');
const workerUrl = 'https://rinan-library.' + subdomain + '.workers.dev';
const enabled = await api(script + '/subdomain', {enabled:true, previews_enabled:false});
if (!enabled.enabled) throw Error('Worker URL not enabled');
async function check(path, status, init = {}) {
  const response = await fetch(workerUrl + path, {...init, redirect:'error', signal:AbortSignal.timeout(15000)});
  if (response.status !== status) throw Error(path + ': expected ' + status + ', got ' + response.status);
  if (response.headers.get('cache-control') !== 'no-store') throw Error('Cache policy mismatch');
  return response;
}
let health;
for (let attempt=0;attempt<8;attempt++) {
  try { health=await check('/api/health',200,{headers:{Origin:origin}}); break; }
  catch(error) { if(attempt===7) throw error; await new Promise(resolve=>setTimeout(resolve,2500)); }
}
if (!(await health.json()).ok || health.headers.get('access-control-allow-origin') !== origin) throw Error('Health or CORS failed');
for (const path of ['/api/books','/api/me/loans','/api/admin/loans','/api/admin/events']) await check(path,401);
await check('/api/me/loans',401,{headers:{Authorization:'Bearer invalid-library-test'}});
await check('/api/books',403,{headers:{Origin:'https://unrelated.example'}});
const preflight = await check('/api/borrow',204,{method:'OPTIONS',headers:{Origin:origin,'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'authorization,content-type'}});
if(preflight.headers.get('access-control-allow-origin')!==origin)throw Error('Preflight failed');
const adminConfigured = settings.bindings.some(b=>b.name==='ADMIN_IDS');
const report = `## Library production release\n\n- Worker URL: ${workerUrl}\n- D1 UUID: ${databaseId}\n- Books: ${counts.results[0].books}\n- Health, CORS, invalid/missing authentication and no-store checks passed.\n- Administrator binding present: ${adminConfigured}\n`;
console.log(report);
if(summary) appendFileSync(summary,report);
