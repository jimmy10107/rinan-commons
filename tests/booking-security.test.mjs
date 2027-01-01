import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
const source = readFileSync(new URL('../supabase/functions/rinan-booking/index.ts', import.meta.url), 'utf8');
const file = process.env.BOOKING_EDGE_TEST_FILE;
const raw = file ? readFileSync(file, 'utf8') : source;
const transpiled = stripTypeScriptTypes(raw.replace('import nodemailer from "npm:nodemailer@6.9.16";', 'const nodemailer = { createTransport: () => ({ sendMail: async mail => { globalThis.__bookingTestMail = mail; } }) };'), { mode: 'transform' });
let handler;
const oldDeno = globalThis.Deno, oldFetch = globalThis.fetch;
globalThis.Deno = { env: {get: k => ({ SUPABASE_URL: "https://synthetic.invalid", SUPABASE_SERVICE_ROLE_KEY: "synthetic-test-only", BOOKING_REVIEW_SECRET: "synthetic-test-only", GMAIL_APP_PASSWORD: "synthetic-mock-only" })[k]}, serve: fn => { handler = fn; } };
const code = transpiled + '\nexport { makeToken, readToken, sign, b64url, safeCalendarTitle, googleCalendarLink };';
const edge = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
const now = Date.now();
const id = '00000000-0000-4000-8000-000000000001';
const person = '虛構測試者';
const phone = '0912345678';
const email = 'example@example.invalid';
const slot = {space_id:'indoor',space:'室內',starts_at:'2027-01-22T06:00:00Z',ends_at:'2027-01-22T08:00:00Z',active:true};
const fixture = {id,code:'9999',title:'讀書會',contact_name:person,phone,email,organization:'虛構單位',attendees:4,category:'讀書會',slots:[slot]};
const payload = token => JSON.parse(Buffer.from(token.split('.')[0], 'base64url').toString('utf8'));
const signToken = async expiry => { const p = Buffer.from(JSON.stringify({r:id,e:expiry})).toString('base64url'); return p+'.'+await edge.sign(p); };
test('新審核連結 24 小時，已發行 21 天連結仍能讀取，過期／偽造拒絕', async () => {
 const fresh=await edge.makeToken(id);
 assert.ok(Math.abs(payload(fresh).e-now-86400000)<5000);
 assert.equal(await edge.readToken(fresh),id);
 assert.equal(await edge.readToken(await signToken(now+15*86400000)),id);
 await assert.rejects(edge.readToken(await signToken(now-1000)), /過期/);
 await assert.rejects(edge.readToken(fresh+'.x'), /不完整/);
 await assert.rejects(edge.readToken(fresh.slice(0,-3)+'abc'), /無效/);
});
test('Google 日曆連結不含聯絡個資，保留活動、預約編號及時間', () => {
 const url = new URL(edge.googleCalendarLink(fixture,'日南稻站',true));
 assert.match(url.searchParams.get('text'),/讀書會/);
 assert.match(url.searchParams.get('details'),/9999/);
 assert.ok(url.searchParams.get('dates'));
 assert.doesNotMatch(decodeURIComponent(url.href), /虛構測試者|0912345678|example@example.invalid|虛構單位/);
 assert.equal(edge.safeCalendarTitle(person+'的活動',person),'場地預約');
 assert.equal(edge.safeCalendarTitle('活動 '+email),'場地預約');
 assert.equal(edge.safeCalendarTitle('活動 '+phone),'場地預約');
 assert.equal(edge.safeCalendarTitle('讀書會'),'讀書會');
});
test('iCal 訂閱保留原 UID、日期、場地、名稱，移除聯絡資料', async () => {
 globalThis.fetch=async (_url, init) => {assert.equal(JSON.parse(init.body).p_token,'synthetic-feed');return Response.json({location:'日南稻站',events:[{...fixture,...slot,uid:'synthetic-event'}]})};
 const response=await handler(new Request('https://synthetic.invalid/?feed=synthetic-feed'));
 assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store');
 const result=(await response.text()).replace(/\r\n /g,'');
 assert.match(result,/UID:synthetic-event@rinancommons.com/);assert.match(result,/DTSTART:20270122T060000Z/);
 assert.match(result,/讀書會/);assert.match(result,/9999/);
 assert.doesNotMatch(result,/虛構測試者|0912345678|example@example.invalid|虛構單位/);
});
test('健康檢查持續回傳 200；不快取審核 JSON',async()=>{
 let r=await handler(new Request('https://synthetic.invalid/'));
 assert.equal(r.status,200);assert.equal((await r.json()).ok,true);assert.equal(r.headers.get('cache-control'),'no-store');
});
test('預約五步驟及送出 RPC 保留；公開活動名稱為選填，預設關閉',()=>{
 const ui=readFileSync(new URL('../app/booking/booking-app.tsx',import.meta.url),'utf8');
 for(const step of ['space','day','time','what','contact','review','done']) assert.match(ui,new RegExp("step === '"+step+"'"));
 assert.match(ui,/public_title: false/);assert.match(ui,/public_title: form\.public_title/);assert.match(ui,/public_title_consent: form\.public_title/);
 assert.match(ui,/rpc<Booking>\('booking_submit'/);
 assert.match(ui,/id="bk-public-title" type="checkbox"/);
 assert.doesNotMatch(ui,/public_title: true/);
});

const post=body=>handler(new Request('https://synthetic.invalid/',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}));
test('OTP issue sends only to the server-selected email, never returns email or code',async()=>{
 let issued;
 globalThis.fetch=async (_url,init)=>{issued=JSON.parse(init.body);return Response.json({recipient:email});};
 const r=await post({type:'otp_issue',mode:'code',code:'9999',contact:'synthetic@example.invalid'});
 const data=await r.json();
 assert.equal(r.status,200);assert.equal(data.ok,true);assert.equal(data.expires_in,600);
 assert.match(issued.p_hash,/^[a-f0-9]{64}$/);assert.match(issued.p_identity_key,/^[a-f0-9]{64}$/);
 assert.equal(globalThis.__bookingTestMail.to,email);
 assert.match(globalThis.__bookingTestMail.text,/驗證碼：\d{6}/);
 assert.deepEqual(Object.keys(data).sort(),['challenge_id','expires_in','ok']);
 globalThis.fetch=async()=>Response.json({recipient:null});
 const unknown=await(await post({type:'otp_issue',mode:'code',code:'9998',contact:'no@example.invalid'})).json();
 assert.deepEqual(Object.keys(unknown).sort(),Object.keys(data).sort());
});
test('OTP verify creates opaque capability; failed code exposes nothing',async()=>{
 let hash;
 globalThis.fetch=async(_url,init)=>{hash=JSON.parse(init.body);return Response.json([{code:'9999',status:'approved'}]);};
 const r=await post({type:'otp_verify',challenge_id:id,otp:'123456'});const data=await r.json();
 assert.equal(r.status,200);assert.match(data.capability,/^[A-Za-z0-9_-]{43}$/);assert.equal(data.expires_in,900);
 assert.match(hash.p_hash,/^[a-f0-9]{64}$/);assert.match(hash.p_capability_hash,/^[a-f0-9]{64}$/);assert.notEqual(hash.p_capability_hash,data.capability);
 globalThis.fetch=async()=>Response.json(null);
 assert.equal((await post({type:'otp_verify',challenge_id:id,otp:'123456'})).status,400);
});
test('OTP throttling and malformed cancellation fail closed',async()=>{
 globalThis.fetch=async()=>Response.json({throttled:true});
 assert.equal((await post({type:'otp_issue',mode:'find',email:'fake@example.invalid',phone:'0000000000'})).status,429);
 globalThis.fetch=async()=>{throw Error('must not call database');};
 assert.equal((await post({type:'otp_cancel',code:'9999',capability:'invalid'})).status,400);
});
test('signed review token works without MFA; forged token is rejected before any database call',async()=>{
 const calls=[];
 globalThis.fetch=async(url)=>{calls.push(String(url));return Response.json(fixture);};
 const token=await edge.makeToken(id);
 assert.equal((await post({type:'review_get',token})).status,200);
 assert.equal((await post({type:'review_decide',token,action:'approve'})).status,200);
 assert.match(calls[0],/booking_srv_request$/);assert.match(calls[1],/booking_srv_decide$/);assert.equal(calls.length,2);
 assert.equal((await post({type:'review_get',token:token.slice(0,-3)+'abc'})).status,400);
 assert.equal(calls.length,2);
});
test('lookup UI uses OTP endpoints not legacy contact/status RPCs',()=>{
 const ui=readFileSync(new URL('../app/booking/booking-app.tsx',import.meta.url),'utf8');
 for(const op of ['otp_issue','otp_verify','otp_cancel']) assert.match(ui,new RegExp(op));
 assert.doesNotMatch(ui,/rpc[^;]*['"]booking_(status|find|lookup|cancel)['"]/);
});
test.after(()=>{globalThis.Deno=oldDeno;globalThis.fetch=oldFetch;});
