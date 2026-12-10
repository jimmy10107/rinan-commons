import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { passportMigrationSql, passportRecipeMigrationSql, passportV2SchemaSql } from './passport-migration.mjs';

const cases = [
  { name:'default release verifies passport-v2 without a schema write', schema:passportV2SchemaSql },
  { name:'explicit passport-v2 upgrades a legacy table before code upload', migration:'passport-v2', schema:passportMigrationSql, writes:1 },
  { name:'explicit passport-v2 creates a missing table and adds the recipe column', migration:'passport-v2', schema:null, writes:2 },
  { name:'repeated passport-v2 leaves existing schema and data intact', migration:'passport-v2', schema:passportV2SchemaSql },
  { name:'default release with a missing table stops before Worker upload', schema:null, failure:'Passport schema is missing' },
  { name:'default release with old schema stops before Worker upload', schema:passportMigrationSql, failure:'Passport schema needs passport-v2' },
  { name:'explicit legacy migration cannot publish new recipe-reading code', migration:'passport-v1', schema:passportMigrationSql, failure:'Passport schema needs passport-v2' },
  { name:'an incompatible table stops default deployment without changing it', schema:'CREATE TABLE library_passport_stamps(loan_id TEXT)', failure:'Passport schema does not match' },
  { name:'an explicit migration does not replace an incompatible table', migration:'passport-v2', schema:'CREATE TABLE library_passport_stamps(loan_id TEXT)', failure:'Passport schema does not match' },
];

for (const scenario of cases) test(scenario.name, () => {
  const deployUrl = new URL('./deploy-production.mjs', import.meta.url).href;
  const workerPath = fileURLToPath(new URL('./worker.js', import.meta.url));
  const { borrowingEnabled } = JSON.parse(readFileSync(new URL('../public-release.json', import.meta.url), 'utf8'));
  const script = `
    import assert from 'node:assert/strict';
    let active = false, uploaded = false, schemaWrites = 0;
    let tableSchema = ${JSON.stringify(scenario.schema)};
    const passportSql = ${JSON.stringify(passportMigrationSql)};
    const recipeSql = ${JSON.stringify(passportRecipeMigrationSql)};
    const v2Schema = ${JSON.stringify(passportV2SchemaSql)};
    const expectedFailure = ${JSON.stringify(scenario.failure || null)};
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
      {name:'LINE_MESSAGING_ACCESS_TOKEN',type:'secret_text'}, {name:'LIBRARY_REPORT_KEY',type:'secret_text'},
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
        if (path === '/d1/database/7e1794a9-a5da-47ff-84a1-5466463b5cbd/query' && method === 'POST') {
          const {sql} = JSON.parse(init.body);
          if (sql === "SELECT sql FROM sqlite_master WHERE type='table' AND name='library_passport_stamps'") {
            return ok([{success:true,results:tableSchema ? [{sql:tableSchema}] : []}]);
          }
          assert.equal(process.env.LIBRARY_SCHEMA_MIGRATION,'passport-v2');
          assert.ok([passportSql,recipeSql].includes(sql),'Only the reviewed additive statements are allowed');
          assert.equal(uploaded,false,'Migration must finish before Worker upload');
          if (sql === passportSql) {
            assert.equal(tableSchema,null,'Existing tables cannot be recreated');
            tableSchema = passportSql;
          } else {
            assert.equal(tableSchema,passportSql,'Only known legacy schema can be altered');
            tableSchema = v2Schema;
          }
          schemaWrites++;
          return ok([{success:true,results:[]}]);
        }
        if (path === worker + '/versions' && method === 'POST') {
          assert.equal(tableSchema,v2Schema,'Missing recipe schema blocks publication');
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
      if (path === '/api/catalog') return live({schemaVersion:1,publicBorrowingEnabled:borrowingEnabled,summary:{titles:1},
        books:[{id:'book-001',title:'Test',author:'',isbn:'',cover:'',copies:1,borrowed:1,available:0,status:'已出借'}]});
      if (path === '/api/borrow') return borrowingEnabled ? live({error:'login required'},401) :
        live({code:'BORROWING_NOT_OPEN',error:'借閱服務尚未開放，開放時間將另行公告。'},503);
      return live({error:'login required'},401);
    };
    process.argv[2] = ${JSON.stringify(workerPath)};
    let failure;
    try { await import(${JSON.stringify(deployUrl)}); } catch (error) { failure = error; }
    if (expectedFailure) {
      assert.ok(failure && failure.message.includes(expectedFailure));
      assert.equal(uploaded,false);
      assert.equal(active,false);
    } else {
      if (failure) throw failure;
      assert.equal(active,true);
      assert.equal(calls.filter(c=>c.method === 'POST' && [base+worker+'/versions',base+worker+'/deployments'].includes(c.url)).length,2);
      assert.ok(calls.some(c=>c.url.endsWith('/api/catalog') && c.method === 'GET'));
      assert.ok(calls.some(c=>c.url.endsWith('/api/me/stamps') && c.method === 'POST'));
    }
    assert.equal(schemaWrites,${scenario.writes || 0});
    console.log('Release scope and additive passport schema verified.');
  `;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    encoding: 'utf8',
    env: {
      PATH: process.env.PATH,
      CLOUDFLARE_ACCOUNT_ID: 'a'.repeat(32),
      CLOUDFLARE_API_TOKEN: 'non-production-test-token',
      LIBRARY_SCHEMA_MIGRATION: scenario.migration || 'none',
      // Poison integrations: a code-only release must ignore full-mode prerequisites.
      LIBRARY_MAIL_KEY: 'invalid-for-full-mode',
      LIBRARY_REPORT_KEY: 'must-not-be-applied-in-code-only',
      LIBRARY_LINE_CHANNEL_SECRET: 'must-not-be-used',
      LIBRARY_LINE_MESSAGING_ACCESS_TOKEN: 'must-not-be-used',
    },
    timeout: 15000,
  });
  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.match(result.stdout, /Release scope and additive passport schema verified/);
});
