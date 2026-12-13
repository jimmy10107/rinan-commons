import {readFileSync,writeFileSync,appendFileSync,mkdtempSync,rmSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
const e=process.env,name='rinan-first-party-analytics';
if(!e.CLOUDFLARE_API_TOKEN||! /^[a-f0-9]{32}$/i.test(e.CLOUDFLARE_ACCOUNT_ID||''))throw Error('Missing scoped Cloudflare deployment credentials');
const api='https://api.cloudflare.com/client/v4/accounts/'+e.CLOUDFLARE_ACCOUNT_ID;
async function cf(path,method='GET',body){const r=await fetch(api+path,{method,headers:{Authorization:'Bearer '+e.CLOUDFLARE_API_TOKEN,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(20000)});const j=await r.json();if(!r.ok||!j.success)throw Error('Cloudflare HTTP '+r.status+' codes '+(j.errors||[]).map(x=>x.code).join(','));return j.result;}
const domain=(await cf('/workers/subdomain')).subdomain;
if(!/^[a-z0-9-]+$/.test(domain||''))throw Error('No workers.dev subdomain');
const list=await cf('/d1/database?name='+name);
let id=list.find(x=>x.name===name)?.uuid;
if(!id)id=(await cf('/d1/database','POST',{name})).uuid;
if(!/^[a-f0-9-]{36}$/i.test(id||''))throw Error('Invalid D1 id');
const dir=mkdtempSync(join(tmpdir(),'rinan-analytics-'));
try{
const config=join(dir,'wrangler.json');
writeFileSync(config,JSON.stringify({name,main:resolve('analytics-v1/worker.mjs'),compatibility_date:'2026-12-01',workers_dev:false,preview_urls:false,vars:{ALLOWED_ORIGINS:'https://www.rinancommons.com'},d1_databases:[{binding:'DB',database_name:name,database_id:id}],triggers:{crons:['0 19 * * *']}}));
const wr=args=>execFileSync('node_modules/.bin/wrangler',args,{stdio:'inherit'});
wr(['d1','execute',name,'--config',config,'--remote','--file=analytics-v1/schema.sql','--yes']);
wr(['d1','execute',name,'--config',config,'--remote','--file=analytics-v1/analysis-views.sql','--yes']);
wr(['deploy','--config',config]);
const check=await cf('/d1/database/'+id+'/query','POST',{sql:"SELECT name FROM sqlite_master WHERE type='table' AND name='events'"});
if(!check?.[0]?.results?.some(x=>x.name==='events'))throw Error('D1 schema not verified');
appendFileSync(e.GITHUB_STEP_SUMMARY,'Dedicated Worker and D1 schema provisioned. Public URL intentionally disabled until rate limiting and consent integration are verified.\\n');
}finally{rmSync(dir,{recursive:true,force:true});}
