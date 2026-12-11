import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { withDeadline } from './source-timeout.js';
import { integrationSource, metricColumns, statusColumns } from './integration.js';

const env={VERCEL_ENV:'production',INTEGRATION_SHEET_ID:'fixture_sheet_identifier_only_123'};
const deferred=()=>{
  let resolve;
  const promise=new Promise(done=>{resolve=done;});
  return {promise,resolve};
};
const payload=value=>({valueRanges:[{values:[metricColumns,
  ['2026-12-10','完整日','GA4','www.rinancommons.com','頁面瀏覽',value,'次','測試','fixture','fixture'],
]},{values:[statusColumns,['GA4','測試']]}]});
const response=value=>({ok:true,status:200,json:async()=>payload(value)});

test('deadline returns normal results and clears its timer on success or failure',async t=>{
  const clear=t.mock.method(globalThis,'clearTimeout');
  assert.equal(await withDeadline(Promise.resolve('ready'),1000),'ready');
  const original=new Error('original_failure');
  await assert.rejects(withDeadline(Promise.reject(original),1000),error=>error===original);
  assert.equal(clear.mock.callCount(),2);
});

test('deadline rejects a stalled operation with a safe code and validates its duration',async()=>{
  await assert.rejects(withDeadline(new Promise(()=>{}),10,'integration_timeout'),
    error=>error.message==='integration_timeout'&&error.code==='integration_timeout');
  for(const milliseconds of [0,-1,Infinity,NaN,2147483648]) {
    await assert.rejects(withDeadline(Promise.resolve(),milliseconds),/invalid_source_timeout/);
  }
});

test('preview cannot construct a credentials client or request the private feed',async()=>{
  const unexpected=()=>{throw new Error('must_not_call');};
  const source=integrationSource({...env,VERCEL_ENV:'preview'},unexpected,unexpected);
  await assert.rejects(source(),/integration_not_configured/);
});

test('stalled auth times out, retries with a new client, and never fetches after expiry',async()=>{
  const lateToken=deferred();
  let clients=0,fetches=0;
  const source=integrationSource(env,async()=>{fetches++;return response(22);},options=>{
    assert.deepEqual(options.scopes,['https://www.googleapis.com/auth/spreadsheets.readonly']);
    assert.equal(typeof options.subject_token_supplier.getSubjectToken,'function');
    const first=++clients===1;
    return {getAccessToken:()=>first?lateToken.promise:Promise.resolve({token:'fixture-token'})};
  },{timeoutMs:20});
  await assert.rejects(source(),/integration_timeout/);
  assert.equal(fetches,0);
  assert.equal((await source()).rows[0][5],22);
  lateToken.resolve({token:'expired-fixture-token'});
  await nextTurn();
  assert.equal(fetches,1);
  assert.equal(clients,2);
  assert.equal((await source()).rows[0][5],22);
  assert.equal(fetches,1);
});

test('late response cannot replace the successful cache from a newer operation',async()=>{
  const latePayload=deferred();
  let fetches=0,firstSignal;
  const source=integrationSource(env,async(_url,options)=>{
    if(++fetches===1){firstSignal=options.signal;return {ok:true,status:200,json:()=>latePayload.promise};}
    return response(222);
  },()=>({getAccessToken:async()=>({token:'fixture-token'})}),{timeoutMs:20});
  await assert.rejects(source(),/integration_timeout/);
  assert.equal(firstSignal.aborted,true);
  assert.equal((await source()).rows[0][5],222);
  latePayload.resolve(payload(111));
  await nextTurn();
  assert.equal((await source()).rows[0][5],222);
  assert.equal(fetches,2);
});

test('failed feeds are not cached and concurrent calls share one successful read',async()=>{
  let fetches=0,clients=0;
  const source=integrationSource(env,async()=>++fetches===1?
    {ok:false,status:503}:response(0),()=>{
    clients++;
    return {getAccessToken:async()=>({token:'fixture-token'})};
  },{timeoutMs:1000});
  await assert.rejects(source(),/integration_http_503/);
  const [first,second]=await Promise.all([source(),source()]);
  assert.equal(first,second);
  assert.equal(first.rows[0][5],0);
  assert.equal((await source()).rows[0][5],0);
  assert.equal(fetches,2);
  assert.equal(clients,1);
});
