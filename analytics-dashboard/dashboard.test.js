import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { OAuth2Client } from 'google-auth-library';
import { filters,exportMetadataSource } from './data.js';
import { cloudflareSource,taiwanDay,classifyGraphql } from './cloudflare.js';
import { parseIntegrationFeed,dailyMatrix,metricColumns,statusColumns } from './integration.js';

test('filters use Taiwan dates and reject invalid or excessive query ranges', () => {
  const now = new Date('2026-12-09T17:00:00Z');
  assert.deepEqual(filters({}, now), { from: '2026-12-04', to: '2026-12-10', page: '' });
  assert.equal(filters({ from: '2026-11-31' }, now), null);
  assert.equal(filters({ from: '2026-11-08' }, now), null);
  assert.equal(filters({ page: '/private/' }, now), null);
  assert.equal(filters({ page: '/brand-guide/' }, now).page, '/brand-guide/');
  assert.equal(filters({page:'/brand-guide/lesson/24/'},now).page,'/brand-guide/lesson/24/');
  assert.equal(filters({page:'/brand-guide/lesson/25/'},now),null);
});

test('dashboard and Excel require a signed session even when OAuth is configured', async t => {
  process.env.VERCEL = '1';
  process.env.GOOGLE_OAUTH_CLIENT_ID = 'test-client';
  process.env.ANALYTICS_ALLOWED_EMAILS = 'allowed@example.com';
  process.env.ANALYTICS_AUTH_SECRET = 'a'.repeat(32);
  const { default: app, createWorkbook, createIntegrationWorkbook } = await import('./server.js');
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const base = 'http://127.0.0.1:' + server.address().port;
  const visit = (path, options) => fetch(base + path, { redirect: 'manual', ...options });

  const sourcePage=await visit('/sources');
  assert.equal(sourcePage.status,302);
  assert.equal(sourcePage.headers.get('location'),'/login');
  const integration = await visit('/integrations');
  assert.equal(integration.status,302);
  assert.equal(integration.headers.get('location'),'/login');
  const dashboard = await visit('/');
  assert.equal(dashboard.status, 302);
  assert.equal(dashboard.headers.get('location'), '/login');
  assert.equal(dashboard.headers.get('cache-control'), 'private, no-store');
  assert.equal((await visit('/export.xlsx')).status, 401);
  assert.equal((await visit('/events')).status, 302);
  assert.equal((await visit('/integrations/export.xlsx')).status, 401);
  assert.equal((await visit('/integrations/export.xlsx', { headers: { Cookie: '__Host-rinan_session=fake' } })).status, 401);
  assert.equal((await visit('/export.xlsx', { headers: { Cookie: '__Host-rinan_session=fake' } })).status, 401);

  const login = await visit('/login');
  assert.equal(login.status, 200);
  const html = await login.text();
  const nonce = html.match(/data-nonce="([A-Za-z0-9_-]+)"/)[1];
  assert.match(html, /data-login_uri="https:\/\/analytics\.rinancommons\.com\/oauth\/callback"/);
  const cookie = login.headers.get('set-cookie');
  assert.match(cookie, /HttpOnly; Secure; SameSite=None/);
  const cookieHeader = cookie.split(';')[0] + '; g_csrf_token=csrf-test';
  const submit = (csrf = 'csrf-test') => visit('/oauth/callback', {
    method: 'POST', headers: { Cookie: cookieHeader },
    body: new URLSearchParams({ g_csrf_token: csrf, credential: 'test-credential' }),
  });
  const user = { sub: 'test-user', email: 'allowed@example.com', email_verified: true, nonce };
  const verifier = t.mock.method(OAuth2Client.prototype, 'verifyIdToken', async ({ idToken, audience }) => {
    assert.equal(audience, 'test-client');
    assert.equal(idToken, 'test-credential');
    return { getPayload: () => user };
  });
  assert.equal((await submit('wrong')).status, 400);
  assert.equal(verifier.mock.callCount(), 0);
  const success = await submit();
  assert.equal(success.status, 303);
  assert.equal(success.headers.get('location'), '/');
  assert.match(success.headers.getSetCookie().find(value => value.startsWith('__Host-rinan_session=')), /HttpOnly; Secure; SameSite=Lax/);
  const sessionCookie = success.headers.getSetCookie().find(value => value.startsWith('__Host-rinan_session=')).split(';')[0];
  const invalidRange = await visit('/integrations?from=invalid&to=2026-12-10', { headers: { Cookie: sessionCookie } });
  assert.equal(invalidRange.status, 400);
  const invalidExport = await visit('/integrations/export.xlsx?from=2026-02-30', { headers: { Cookie: sessionCookie } });
  assert.equal(invalidExport.status, 400);
  const unavailable = await visit('/integrations', { headers: { Cookie: sessionCookie } });
  assert.equal(unavailable.status, 503);
  assert.match(await unavailable.text(), /整合資料目前無法讀取/);
  user.email = 'outside@example.com';
  assert.equal((await submit()).status, 403);
  user.email = 'allowed@example.com';
  user.email_verified = false;
  assert.equal((await submit()).status, 403);
  user.email_verified = true;
  user.nonce = 'unrelated';
  assert.equal((await submit()).status, 403);
  verifier.mock.mockImplementation(async () => { throw new Error('test token verification failed'); });
  assert.equal((await submit()).status, 401);
  assert.equal((await visit('/logout', { method: 'POST' })).status, 403);

  const workbook = Buffer.from(await createWorkbook({
    events: [{ occurred: '2026-12-10 02:16:00', path: '/', event: 'rinan_control_click', item: 'home-plan-visit' }],
    ranking: [{ page: '/', item: 'home-plan-visit', clicks: '1' }],
    funnel: { home: 1, visit: 1, directions: 0 },
  }, { from: '2026-12-10', to: '2026-12-10', page: '' }));
  assert.equal(workbook.subarray(0, 4).toString('hex'), '504b0304');
  assert.ok(workbook.includes(Buffer.from('xl/worksheets/sheet4.xml')));

  const integrationWorkbook = Buffer.from(await createIntegrationWorkbook({
    rows: [
      ['2026-12-10', '完整日', 'GA4', 'www.rinancommons.com', '頁面瀏覽', 0, '次', '已核實', 'https://example.com', '=UNTRUSTED()'],
      ['2026-12-10', '完整日', 'Vercel', '官網', 'HTTP 請求量', null, '次', '未取得', 'https://example.com', ''],
    ], state: [['GA4', '部分已通', '', '', '']],
  }, { from: '2026-12-10', to: '2026-12-10', source: 'GA4' }));
  assert.equal(integrationWorkbook.subarray(0, 4).toString('hex'), '504b0304');
  assert.ok(integrationWorkbook.includes(Buffer.from('xl/worksheets/sheet3.xml')));

});

test('cross-platform feed preserves unknown versus zero and separates snapshots',()=>{
 const make=(date,kind,source,scope,metric,value)=>[date,kind,source,scope,metric,value,'次','測試','測試來源','測試口徑'];
 const feed=parseIntegrationFeed({valueRanges:[{values:[metricColumns,
  make('2026-12-10','完整日','GA4','www.rinancommons.com','頁面瀏覽',139),
  make('2026-12-10','完整日','GA4','www.rinancommons.com','頁面瀏覽',null),
  make('2026-12-10','完整日','GitHub','rinan-commons/main','Commit（含合併）',42),
  make('2026-12-10','完整日','Vercel','官網','正式部署建立數',0),
  make('2026-12-11','當下快照','Supabase','rinan-commons-os','營運紀錄',56),
 ]},{values:[statusColumns,['Cloudflare','待授權']]}]});
 assert.equal(feed.rows.length,4);
 assert.deepEqual(dailyMatrix(feed.rows,{from:'2026-12-10',to:'2026-12-11'}),[['2026-12-10',139,null,42,0,null]]);
 assert.equal(feed.state[0][1],'待授權');
 assert.throws(()=>parseIntegrationFeed({valueRanges:[{values:[['wrong']]},{values:[statusColumns]}]}));
});

test('Cloudflare limits scope and distinguishes unavailable, empty, and actual zero',async()=>{
 assert.deepEqual(taiwanDay('2026-12-10'),{start:'2026-12-09T16:00:00.000Z',end:'2026-12-10T16:00:00.000Z'});
 assert.throws(()=>taiwanDay('2026-02-30'));
 assert.equal(classifyGraphql({errors:[{message:'does not have access to the path'}]},200),'方案或資料集不可用');
 assert.equal(classifyGraphql({},403),'授權失敗');
 const env={VERCEL_ENV:'production',CLOUDFLARE_ANALYTICS_TOKEN:'fixture',CLOUDFLARE_ACCOUNT_ID:'a'.repeat(32),CLOUDFLARE_ZONE_ID:'b'.repeat(32),CLOUDFLARE_WORKER_NAME:'fixture-worker',CLOUDFLARE_D1_DATABASE_ID:'00000000-0000-0000-0000-000000000001'};
 const missing=await cloudflareSource({},()=>{throw Error('must not call')})('2026-12-10');
 assert.ok(missing.every(x=>x.state==='未設定唯讀授權或資源'));
 const calls=[];
 const source=cloudflareSource(env,async(url,options)=>{
   assert.equal(url,'https://api.cloudflare.com/client/v4/graphql');
   const body=JSON.parse(options.body);calls.push(body);
   const data=body.query.includes('ZoneDay')?{zones:[{httpRequestsAdaptiveGroups:[{count:0,sum:{edgeResponseBytes:10},avg:{sampleInterval:1}}]}]}:body.query.includes('WorkerDay')?{accounts:[{workersInvocationsAdaptive:[]}]}:{accounts:[{d1AnalyticsAdaptiveGroups:[{sum:{readQueries:3,writeQueries:0}}]}]};
   return {status:200,json:async()=>({data:{viewer:data}})};
 });
 const result=await source('2026-12-10');
 assert.equal(calls.length,3);
 assert.equal(result[0].values[0][1],0);
 assert.equal(result[0].values[2][1],null);
 assert.equal(result[1].state,'期間無回傳');
 assert.match(result[2].period,/UTC/);
 assert.equal(result[2].values[1][1],0);
 assert.equal(result[2].values[2][1],null);
});
test('export metadata does not run BigQuery scans and distinguishes errors',async()=>{
 const fake={property:'123',bigquery:{dataset:()=>({table:name=>({getMetadata:async()=>{if(name.includes('intraday'))throw Object.assign(new Error('fixture'),{code:404});return [{numRows:'9'}];}})})}};
 const rows=await exportMetadataSource({VERCEL_ENV:'production'},()=>fake)('2026-12-10');
 assert.equal(rows[0][1],'表存在');
 assert.match(rows[0][2],/9 筆/);
 assert.equal(rows[1][1],'找不到表或資源');
});

