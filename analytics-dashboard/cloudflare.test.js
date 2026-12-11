import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { cloudflareSource } from './cloudflare.js';

const env={VERCEL_ENV:'production',CLOUDFLARE_ANALYTICS_TOKEN:'fixture-only',CLOUDFLARE_ACCOUNT_ID:'a'.repeat(32)};
const date='2026-12-10';
const names=['rinan-library','rinan-quiz-stamp','url-tracking'];
const payload=(requests,cpu)=>({data:{viewer:{accounts:[{workersInvocationsAdaptive:[{
  sum:{requests,errors:0},quantiles:{cpuTimeP50:cpu,cpuTimeP99:cpu+1},
}]}]}}});
const response=(requests,cpu=100)=>({status:200,json:async()=>payload(requests,cpu)});
const workerResults=results=>results.filter(result=>result.name.startsWith('Cloudflare Workers'));
const databases=[
  {name:'fixture-library',id:'aaaaaaaa-0000-0000-0000-000000000001'},
  {name:'fixture-stamp',id:'bbbbbbbb-0000-0000-0000-000000000002'},
  {name:'fixture-links',id:'cccccccc-0000-0000-0000-000000000003'},
];
const databaseResults=results=>results.filter(result=>result.name.startsWith('Cloudflare D1'));
const databaseResponse=(reads,p90)=>({status:200,json:async()=>({data:{viewer:{accounts:[{
  d1AnalyticsAdaptiveGroups:[{sum:{readQueries:reads,writeQueries:0,rowsRead:reads*2},quantiles:{queryBatchTimeMsP90:p90}}],
}]}}})});

test('explicit worker allowlist makes separate equality-filtered queries and keeps quantiles separate',async()=>{
  const calls=[];
  const source=cloudflareSource({...env,CLOUDFLARE_WORKER_NAMES:names.join(',')},async(url,options)=>{
    assert.equal(url,'https://api.cloudflare.com/client/v4/graphql');
    const body=JSON.parse(options.body);calls.push(body);
    assert.match(body.query,/workersInvocationsAdaptive\(limit:1,filter:\{scriptName:\$scriptName,/);
    assert.doesNotMatch(body.query,/scriptName_in|mutation/);
    assert.deepEqual(Object.keys(body.variables).sort(),['accountTag','end','scriptName','start']);
    assert.equal(body.variables.accountTag,env.CLOUDFLARE_ACCOUNT_ID);
    assert.equal(body.variables.start,'2026-12-09T16:00:00.000Z');
    assert.equal(body.variables.end,'2026-12-10T16:00:00.000Z');
    const i=names.indexOf(body.variables.scriptName);
    assert.ok(i>=0);
    return response((i+1)*10,(i+1)*100);
  });
  const rows=workerResults(await source(date));
  assert.deepEqual(calls.map(call=>call.variables.scriptName),names);
  assert.deepEqual(rows.map(row=>row.name),names.map(name=>'Cloudflare Workers · '+name));
  assert.deepEqual(rows.map(row=>row.values[0][1]),[10,20,30]);
  assert.deepEqual(rows.map(row=>row.values[2][1]),[100,200,300]);
  assert.ok(rows.every(row=>row.state==='已取得'&&row.period.includes('臺灣完整日')));
});

test('single-worker configuration remains supported and an explicit list overrides it without duplicates',async()=>{
  const calls=[];
  const fetcher=async(_url,options)=>{calls.push(JSON.parse(options.body).variables.scriptName);return response(0);};
  const legacy=workerResults(await cloudflareSource({...env,CLOUDFLARE_WORKER_NAME:'legacy-worker'},fetcher)(date));
  assert.deepEqual(calls,['legacy-worker']);
  assert.equal(legacy[0].name,'Cloudflare Workers · legacy-worker');
  assert.equal(legacy[0].values[0][1],0);
  calls.length=0;
  const rows=workerResults(await cloudflareSource({...env,CLOUDFLARE_WORKER_NAME:'must-not-fallback',
    CLOUDFLARE_WORKER_NAMES:'rinan-library, url-tracking, rinan-library'},fetcher)(date));
  assert.deepEqual(calls,['rinan-library','url-tracking']);
  assert.equal(rows.length,2);
});

test('invalid or excessive allowlists fail closed instead of using the old single-worker setting',async()=>{
  for(const list of ['',',','rinan-library,','rinan-*','rinan-library,../../private',Array.from({length:6},(_,i)=>'worker-'+i).join(',')]){
    const rows=workerResults(await cloudflareSource({...env,CLOUDFLARE_WORKER_NAME:'must-not-fallback',CLOUDFLARE_WORKER_NAMES:list},
      ()=>{throw new Error('must_not_fetch');})(date));
    assert.equal(rows.length,1);
    assert.match(rows[0].state,/清單設定無效/);
    assert.deepEqual(rows[0].values,[]);
  }
  const preview=workerResults(await cloudflareSource({...env,VERCEL_ENV:'preview',CLOUDFLARE_WORKER_NAMES:names.join(',')},
    ()=>{throw new Error('must_not_fetch');})(date));
  assert.equal(preview.length,3);
  assert.ok(preview.every(row=>row.state==='未設定唯讀授權或資源'));
});

test('a rejected worker does not discard other resources and failures are not cached',async()=>{
  const calls=new Map();
  const source=cloudflareSource({...env,CLOUDFLARE_WORKER_NAMES:names.join(',')},async(_url,options)=>{
    const name=JSON.parse(options.body).variables.scriptName;
    const n=(calls.get(name)||0)+1;calls.set(name,n);
    if(name==='rinan-quiz-stamp'&&n===1)return {status:403,json:async()=>({errors:[{message:'DO_NOT_DISCLOSE_PRIVATE_RESPONSE'}]})};
    return response(0);
  });
  const first=workerResults(await source(date));
  assert.deepEqual(first.map(row=>row.state),['已取得','授權失敗','已取得']);
  assert.doesNotMatch(JSON.stringify(first),/DO_NOT_DISCLOSE|fixture-only/);
  assert.ok(workerResults(await source(date)).every(row=>row.state==='已取得'));
  assert.deepEqual([...calls.entries()],[[names[0],1],[names[1],2],[names[2],1]]);
});

test('one stalled response body has its own deadline and cannot overwrite the retry cache',async()=>{
  let resolveLate,stalledSignal;
  const late=new Promise(resolve=>{resolveLate=resolve;});
  const calls=new Map();
  const source=cloudflareSource({...env,CLOUDFLARE_WORKER_NAMES:names.join(',')},async(_url,options)=>{
    const name=JSON.parse(options.body).variables.scriptName;
    const n=(calls.get(name)||0)+1;calls.set(name,n);
    if(name==='url-tracking'&&n===1){stalledSignal=options.signal;return {status:200,json:()=>late};}
    return response(22);
  },{timeoutMs:20});
  const first=workerResults(await source(date));
  assert.deepEqual(first.map(row=>row.state),['已取得','已取得','查詢逾時']);
  assert.equal(stalledSignal.aborted,true);
  assert.deepEqual(workerResults(await source(date)).map(row=>row.values[0][1]),[22,22,22]);
  resolveLate(payload(999,999));
  await nextTurn();
  assert.deepEqual(workerResults(await source(date)).map(row=>row.values[0][1]),[22,22,22]);
  assert.deepEqual([...calls.entries()],[[names[0],1],[names[1],1],[names[2],2]]);
});

test('concurrent reads share in-flight requests while worker count and timeout stay bounded',async()=>{
  let resolve;
  const ready=new Promise(done=>{resolve=done;});
  let calls=0;
  const five=Array.from({length:5},(_,i)=>'worker-'+i);
  const source=cloudflareSource({...env,CLOUDFLARE_WORKER_NAMES:five.join(',')},async()=>{calls++;await ready;return response(0);});
  const first=source(date),second=source(date);
  assert.equal(calls,5);
  resolve();
  const results=await Promise.all([first,second]);
  assert.ok(results.every(result=>workerResults(result).length===5));
  assert.equal(calls,5);
  for(const timeoutMs of [0,-1,8001,Infinity,NaN,1.5]){
    assert.throws(()=>cloudflareSource(env,undefined,{timeoutMs}),/invalid_cloudflare_timeout/);
  }
});

test('D1 allowlist queries each exact database ID and retains separate UTC counts and P90 values',async()=>{
  const calls=[];
  const source=cloudflareSource({...env,CLOUDFLARE_D1_DATABASES:JSON.stringify(databases)},async(_url,options)=>{
    const body=JSON.parse(options.body);calls.push(body);
    assert.match(body.query,/d1AnalyticsAdaptiveGroups\(limit:1,filter:\{databaseId:\$databaseId,date_geq:\$date,date_leq:\$date\}/);
    assert.doesNotMatch(body.query,/databaseId_in|mutation/);
    assert.deepEqual(Object.keys(body.variables).sort(),['accountTag','databaseId','date']);
    assert.equal(body.variables.accountTag,env.CLOUDFLARE_ACCOUNT_ID);
    assert.equal(body.variables.date,date);
    const index=databases.findIndex(database=>database.id===body.variables.databaseId);
    assert.ok(index>=0);
    return databaseResponse(index*10,index+1);
  });
  const rows=databaseResults(await source(date));
  assert.deepEqual(calls.map(call=>call.variables.databaseId),databases.map(database=>database.id));
  assert.deepEqual(rows.map(row=>row.name),databases.map(database=>'Cloudflare D1 · '+database.name));
  assert.deepEqual(rows.map(row=>row.values[0][1]),[0,10,20]);
  assert.deepEqual(rows.map(row=>row.values[4]),[['SQL 查詢 P90',1,'ms'],['SQL 查詢 P90',2,'ms'],['SQL 查詢 P90',3,'ms']]);
  assert.ok(rows.every(row=>row.state==='已取得'&&row.period===date+'（UTC 日桶，不與臺灣完整日混算）'));
  assert.ok(rows.every(row=>row.values[3][1]===null));
});

test('legacy D1 ID remains compatible and matching duplicate JSON entries make one query',async()=>{
  const calls=[];
  const fetcher=async(_url,options)=>{calls.push(JSON.parse(options.body).variables.databaseId);return databaseResponse(0,0);};
  const legacy=databaseResults(await cloudflareSource({...env,CLOUDFLARE_D1_DATABASE_ID:databases[0].id},fetcher)(date));
  assert.deepEqual(calls,[databases[0].id]);
  assert.equal(legacy[0].name,'Cloudflare D1');
  assert.equal(legacy[0].values[0][1],0);
  calls.length=0;
  const rows=databaseResults(await cloudflareSource({...env,CLOUDFLARE_D1_DATABASE_ID:databases[0].id,
    CLOUDFLARE_D1_DATABASES:JSON.stringify([databases[1],{...databases[1],id:databases[1].id.toUpperCase()}])},fetcher)(date));
  assert.deepEqual(calls,[databases[1].id]);
  assert.equal(rows.length,1);
  assert.equal(rows[0].name,'Cloudflare D1 · '+databases[1].name);
});

test('malformed D1 lists and conflicting mappings fail closed without a legacy or account-wide fallback',async()=>{
  const invalid=[
    '', 'not-json', 'null', '{}', '[]',
    JSON.stringify([{name:'fixture',id:'*'}]),
    JSON.stringify([{name:'fixture'}]),
    JSON.stringify([{...databases[0],account:'different-account'}]),
    JSON.stringify([{...databases[0],name:'<script>'}]),
    JSON.stringify([databases[0],{...databases[0],name:'conflicting-name'}]),
    JSON.stringify([databases[0],{...databases[1],name:databases[0].name}]),
    JSON.stringify([...databases,...databases]),
  ];
  for(const list of invalid){
    let calls=0;
    const rows=databaseResults(await cloudflareSource({...env,CLOUDFLARE_D1_DATABASE_ID:databases[0].id,CLOUDFLARE_D1_DATABASES:list},
      async()=>{calls++;return databaseResponse(0,0);})(date));
    assert.equal(calls,0);
    assert.equal(rows.length,1);
    assert.match(rows[0].state,/D1 清單設定無效/);
    assert.deepEqual(rows[0].values,[]);
    assert.doesNotMatch(JSON.stringify(rows),/conflicting-name|different-account|<script>/);
  }
});

test('one denied D1 database leaves other databases and workers intact with their original timezones',async()=>{
  const source=cloudflareSource({...env,CLOUDFLARE_WORKER_NAME:'fixture-worker',CLOUDFLARE_D1_DATABASES:JSON.stringify(databases)},async(_url,options)=>{
    const body=JSON.parse(options.body);
    if(body.query.includes('WorkerDay'))return response(7,123);
    if(body.variables.databaseId===databases[1].id)return {status:403,json:async()=>({errors:[{message:'DO_NOT_DISCLOSE_PRIVATE_RESPONSE'}]})};
    return databaseResponse(0,5);
  });
  const result=await source(date),workers=workerResults(result),d1=databaseResults(result);
  assert.equal(workers[0].state,'已取得');
  assert.match(workers[0].period,/臺灣完整日/);
  assert.deepEqual(d1.map(row=>row.state),['已取得','授權失敗','已取得']);
  assert.ok(d1.every(row=>row.period.includes('UTC 日桶')));
  assert.equal(d1[0].values[0][1],0);
  assert.equal(d1[2].values[4][1],5);
  assert.doesNotMatch(JSON.stringify(result),/DO_NOT_DISCLOSE|fixture-only/);
});
