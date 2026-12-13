import test from 'node:test';
import assert from 'node:assert/strict';
import {firstPartySource,validRange} from './first-party.js';
const env={VERCEL_ENV:'production',CLOUDFLARE_ACCOUNT_ID:'a'.repeat(32),FIRST_PARTY_D1_ID:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',FIRST_PARTY_D1_READ_TOKEN:'test'};
test('range and section validation',async()=>{assert.equal(validRange('2026-02-30','2026-03-01'),false);assert.equal(validRange('2026-01-01','2026-02-01'),false);await assert.rejects(firstPartySource(env)('2026-12-01','2026-12-13','bad'));});
test('no credentials means no request',async()=>{const out=await firstPartySource({},()=>{throw Error('unexpected request')})('2026-12-01','2026-12-13','pages');assert.equal(out.state,'未設定唯讀來源');});
test('fixed aggregate query with bound parameters',async()=>{const out=await firstPartySource(env,async(url,options)=>{const b=JSON.parse(options.body);assert.match(b.sql,/FROM analytics_page_daily WHERE day BETWEEN \? AND \?/);assert.deepEqual(b.params,['2026-12-01','2026-12-13','www.rinancommons.com']);return new Response(JSON.stringify({success:true,result:[{success:true,results:[{page:'/',views:5}]}]}));})('2026-12-01','2026-12-13','pages');assert.equal(out.state,'已取得');});
test('authorization failure is not zero',async()=>{const out=await firstPartySource(env,async()=>new Response('',{status:403}))('2026-12-01','2026-12-13','heat');assert.equal(out.state,'授權失敗');assert.deepEqual(out.rows,[]);});
