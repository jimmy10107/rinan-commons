import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

test('the default production release changes only code and the reviewed public switch', () => {
  const deployUrl = new URL('./deploy-production.mjs', import.meta.url).href;
  const workerPath = fileURLToPath(new URL('./worker.js', import.meta.url));
  const { borrowingEnabled } = JSON.parse(readFileSync(new URL('../public-release.json', import.meta.url), 'utf8'));
  const script = `
    import assert from 'node:assert/strict';
    let active = false, uploaded = false;
    const borrowingEnabled = ${JSON.stringify(borrowingEnabled)};
    const calls = [];
    const origin = 'https://www.rinancommons.com';
    const base = 'https://api.cloudflare.com/client/v4/accounts/' + 'a'.repeat(32);
    const worker = '/workers/scripts/rinan-library';
    const binding = (name,text) => ({name,type:'plain_text',text});
    const bindings = [
      {name:'DB',type:'d1',id:'7e1794a9-a5da-47ff-84a1-5466463b5cbd'},
      {name:'ADMIN_IDS',type:'secret_text'},
      {name:'PRESERVED_SECRET',type:'secret_text'},
      binding('APP_ORIGIN',origin), binding('LINE_CHANNEL_ID','2012936362'),
      binding('LOAN_DAYS','14'), binding('LINE_REMINDERS_ENABLED','true'),
      binding('PUBLIC_BORROWING_ENABLED',String(!borrowingEnabled)),
    ];
    const config = {bindings,compatibility_date:'2026-05-01',compatibility_flags:[],observability:{enabled:true}};
    const crons = ['*/15 * * * *','0 2 * * *'];
    const ok = result => Response.json({success:true,result});
    const live = (body,status=200) => Response.json(body,{status,headers:{
      'cache-control':'no-store','access-control-allow-origin':origin,
      'access-control-allow-methods':'GET, POST, PUT, OPTIONS',
    }});
    globalThis.fetch = async (input,init={}) => {
      const url = String(input), method = init.method || 'GET';
      calls.push({url,method});
      if (url.startsWith(base)) {
        const path = url.slice(base.length);
        if (path === worker + '/deployments' && method === 'GET') return ok({deployments:[active ?
          {id:'current-deployment',versions:[{version_id:'new-version',percentage:100}]} :
          {id:'previous-deployment',versions:[{version_id:'previous-version',percentage:100}]}]});
        if (path === worker + '/settings' && method === 'GET') return ok({...config,bindings:bindings.map(b=>
          active && b.name === 'PUBLIC_BORROWING_ENABLED' ? binding(b.name,String(borrowingEnabled)) : b)});
        if (path === worker + '/subdomain' && method === 'GET') return ok({enabled:true});
        if (path === '/workers/subdomain' && method === 'GET') return ok({subdomain:'jimmy10107-tw'});
        if (path === worker + '/schedules' && method === 'GET') return ok({schedules:crons.map(cron=>({cron}))});
        if (path === worker + '/versions' && method === 'POST') {
          const metadata = JSON.parse(init.body.get('metadata'));
          assert.deepEqual(metadata.bindings,[binding('PUBLIC_BORROWING_ENABLED',String(borrowingEnabled))]);
          assert.deepEqual(metadata.keep_bindings,['d1','secret_text','plain_text']);
          assert.deepEqual(metadata.observability,config.observability);
          assert.ok((await init.body.get('worker.mjs').text()).includes('BORROWING_NOT_OPEN'));
          uploaded = true;
          return ok({id:'new-version'});
        }
        if (path === worker + '/deployments' && method === 'POST') {
          assert.equal(uploaded,true);
          assert.deepEqual(JSON.parse(init.body),{strategy:'percentage',versions:[{version_id:'new-version',percentage:100}]});
          active = true;
          return ok({id:'current-deployment'});
        }
        throw Error('Unapproved Cloudflare operation: '+method+' '+path);
      }
      const production = 'https://rinan-library.jimmy10107-tw.workers.dev';
      assert.ok(url.startsWith(production),'No email or LINE integration call is allowed in code-only mode');
      const path = url.slice(production.length);
      if (method === 'OPTIONS') return new Response(null,{status:204,headers:{
        'cache-control':'no-store','access-control-allow-origin':origin,'access-control-allow-methods':'GET, POST, PUT, OPTIONS',
      }});
      if (path === '/api/health') return live({ok:true,publicBorrowingEnabled:borrowingEnabled});
      if (path === '/api/shelf-status') return live([{id:'book-001',status:'已出借'}]);
      if (path === '/api/borrow') return borrowingEnabled ? live({error:'login required'},401) :
        live({code:'BORROWING_NOT_OPEN',error:'借閱服務尚未開放，開放時間將另行公告。'},503);
      return live({error:'login required'},401);
    };
    process.argv[2] = ${JSON.stringify(workerPath)};
    await import(${JSON.stringify(deployUrl)});
    assert.equal(active,true);
    assert.equal(calls.filter(c=>c.method !== 'GET' && c.url.startsWith(base)).length,2);
    assert.ok(calls.some(c=>c.url.endsWith('/api/borrow') && c.method === 'POST'));
    console.log('Code-only release verified without D1, credentials or schedule mutations.');
  `;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    encoding: 'utf8',
    env: {
      PATH: process.env.PATH,
      CLOUDFLARE_ACCOUNT_ID: 'a'.repeat(32),
      CLOUDFLARE_API_TOKEN: 'non-production-test-token',
      // Poison integrations: a code-only release must ignore full-mode prerequisites.
      LIBRARY_MAIL_KEY: 'invalid-for-full-mode',
      LIBRARY_REPORT_KEY: 'must-not-be-applied-in-code-only',
      LIBRARY_LINE_CHANNEL_SECRET: 'must-not-be-used',
      LIBRARY_LINE_MESSAGING_ACCESS_TOKEN: 'must-not-be-used',
    },
    timeout: 15000,
  });
  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.match(result.stdout, /code-only release/);
  assert.match(result.stdout, /without D1, credentials or schedule mutations/);
});
