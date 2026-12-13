import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { SignJWT } from 'jose';

test('private behavior reports, filters, failures and downloads share the same signed session and source', async t => {
  const collector = 'https://rinan-first-party-analytics.fixture.workers.dev';
  const secret = 'behavior-test-secret-'.repeat(3);
  Object.assign(process.env, {
    VERCEL: '1', VERCEL_ENV: 'production', FIRST_PARTY_API_URL: collector,
    GOOGLE_OAUTH_CLIENT_ID: 'fixture', ANALYTICS_ALLOWED_EMAILS: 'allowed@example.com',
    ANALYTICS_AUTH_SECRET: secret,
    VERCEL_OIDC_TOKEN: [Buffer.from(JSON.stringify({ alg: 'RS256' })).toString('base64url'), Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url'), 'fixture'].join('.'),
  });
  const originalFetch = globalThis.fetch;
  let remoteStatus = 200;
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (input, options) => {
    if (!String(input).startsWith(collector)) return originalFetch(input, options);
    const url = new URL(input);
    calls.push({ section: url.searchParams.get('section'), from: url.searchParams.get('from'), to: url.searchParams.get('to') });
    assert.match(options.headers.Authorization, /^Bearer /);
    if (remoteStatus !== 200) return new Response('SECRET_ERROR', { status: remoteStatus });
    const section = url.searchParams.get('section');
    const rows = section === 'pages' ? [{ page: '/visit/', views: 7, clicks: 3, visible_ms: 12000, session: 'PRIVATE_SESSION_SHOULD_DROP' }]
      : section === 'quality' ? [{ metric: 'raw_events', value: 10, unit: '筆' }]
      : section === 'features' ? [{ page: '/maps/', action: 'map_place', target: 'station', interactions: 5 }]
      : section === 'funnels' ? [{ funnel: 'books', step: '進入書架', step_order: 1, sessions: 6 }, { funnel: 'books', step: '點擊借閱入口', step_order: 2, sessions: 2 }]
      : [{ day: '2026-12-12', views: 7, clicks: 3, visible_ms: 12000, sessions: 2 }];
    return new Response(JSON.stringify({ state: '已取得', rows, coverage: { first_event_at: '2026-11-01T00:00:00.000Z', last_event_at: '2026-12-12T12:00:00.000Z', retention_days: 90, aggregate_retention_days: 730 } }));
  });
  const { default: app } = await import('./server.js');
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const base = 'http://127.0.0.1:' + server.address().port;
  const jwt = await new SignJWT({ sub: 'fixture', email: 'allowed@example.com' }).setProtectedHeader({ alg: 'HS256' })
    .setIssuer('https://analytics.rinancommons.com').setAudience('session').setIssuedAt().setExpirationTime('1h').sign(new TextEncoder().encode(secret));
  const visit = (path, signed = true) => originalFetch(base + path, { redirect: 'manual', headers: signed ? { Cookie: '__Host-rinan_session=' + jwt } : {} });
  assert.equal((await visit('/behavior', false)).status, 302);
  assert.equal((await visit('/behavior/export.xlsx', false)).status, 401);
  assert.equal((await visit('/behavior/export.csv', false)).status, 401);
  const anonymousRefresh=await visit('/behavior/refresh',false);
  assert.equal(anonymousRefresh.status,401);
  assert.deepEqual(await anonymousRefresh.json(),{ok:false,state:'需要重新登入'});
  const anonymousOverview = await visit('/behavior/overview/refresh', false);
  assert.equal(anonymousOverview.status, 401);
  assert.deepEqual(await anonymousOverview.json(), { ok: false, state: '需要重新登入' });
  assert.equal(anonymousRefresh.headers.get('cache-control'),'private, no-store');
  assert.equal(calls.length, 0);
  const readiness = await visit('/health/first-party', false);
  assert.equal(readiness.status, 200);
  assert.deepEqual(await readiness.json(), { ok: true, service: 'first-party-analytics' });
  const firstCalls = calls.length;
  assert.equal((await visit('/health/first-party', false)).status, 200);
  assert.equal(calls.length, firstCalls);
  calls.length = 0;
  const visual = await visit('/behavior?from=2026-12-10&to=2026-12-12');
  assert.equal(visual.status, 200);
  const visualHtml = await visual.text();
  assert.match(visualHtml, /Rinan Behavioral Analytics/);
  assert.match(visualHtml, /fp-v-kpi-grid/);
  assert.match(visualHtml, /熱門頁面/);
  assert.match(visualHtml, /功能使用分布/);
  assert.match(visualHtml, /使用流程漏斗/);
  assert.doesNotMatch(visualHtml, /PRIVATE_SESSION_SHOULD_DROP|1,284|8,492|68\.4%/);
  assert.deepEqual(calls.map(call=>call.section), ['trend','pages','features','funnels']);
  calls.length = 0;
  const visualRefresh = await visit('/behavior/overview/refresh?from=2026-12-10&to=2026-12-12');
  assert.equal(visualRefresh.status, 200);
  const summary = await visualRefresh.json();
  assert.equal(summary.ok, true);
  assert.match(summary.html, /fp-v-overview/);
  assert.equal(summary.live_enabled, false);
  assert.doesNotMatch(JSON.stringify(summary),/PRIVATE_SESSION_SHOULD_DROP|Bearer|<script/);
  calls.length = 0;
  const query = '?from=2026-12-10&to=2026-12-12&section=pages&compare=1';
  const page = await visit('/behavior' + query);
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.match(html, /自主行為分析/);
  assert.match(html, /前期比較/);
  assert.match(html, /12000/);
  assert.doesNotMatch(html, /PRIVATE_SESSION_SHOULD_DROP/);
  assert.deepEqual(calls.slice(0, 2), [{ section: 'pages', from: '2026-12-10', to: '2026-12-12' }, { section: 'pages', from: '2026-12-07', to: '2026-12-09' }]);
  const refreshed=await visit('/behavior/refresh'+query);
  assert.equal(refreshed.status,200);
  assert.equal(refreshed.headers.get('cache-control'),'private, no-store');
  const refreshedBody=await refreshed.json();
  assert.equal(refreshedBody.ok,true);
  assert.equal(refreshedBody.last_event_at,'2026-12-12T12:00:00.000Z');
  assert.ok(Number.isFinite(Date.parse(refreshedBody.read_at)));
  assert.match(refreshedBody.html,/data-refresh-key="statistics"/);
  assert.doesNotMatch(JSON.stringify(refreshedBody),/PRIVATE_SESSION_SHOULD_DROP|Bearer|SECRET_ERROR|<script/);
  assert.equal(calls.filter(call=>call.from==='2026-12-07').length,1);
  const badRefresh=await visit('/behavior/refresh?section=constructor');
  assert.equal(badRefresh.status,400);
  assert.deepEqual(await badRefresh.json(),{ok:false,state:'篩選條件無效'});
  const workbook = await visit('/behavior/export.xlsx' + query);
  assert.equal(workbook.status, 200);
  assert.match(workbook.headers.get('content-disposition'), /attachment/);
  assert.equal(workbook.headers.get('cache-control'), 'private, no-store');
  const buffer = Buffer.from(await workbook.arrayBuffer());
  assert.equal(buffer.subarray(0, 4).toString('hex'), '504b0304');
  assert.ok(buffer.includes(Buffer.from('xl/worksheets/sheet4.xml')));
  const csv = await visit('/behavior/export.csv' + query);
  assert.equal(csv.status, 200);
  const csvText = await csv.text();
  assert.match(csvText, /Asia\/Taipei/);
  assert.match(csvText, /前期明細/);
  assert.doesNotMatch(csvText, /PRIVATE_SESSION_SHOULD_DROP/);
  assert.equal((await visit('/behavior?section=constructor')).status, 400);
  assert.equal((await visit('/behavior?from=2026-02-30')).status, 400);
  remoteStatus = 403;
  const fail = await visit('/behavior' + query);
  assert.equal(fail.status, 503);
  const failText = await fail.text();
  assert.match(failText, /授權失敗/);
  assert.match(failText, /不代表零流量/);
  assert.doesNotMatch(failText, /SECRET_ERROR|Bearer|PRIVATE_SESSION/);
  const failedRefresh=await visit('/behavior/refresh'+query);
  assert.equal(failedRefresh.status,503);
  const failedBody=await failedRefresh.json();
  assert.deepEqual(failedBody,{ok:false,state:'授權失敗'});
  assert.equal((await visit('/behavior/export.xlsx' + query)).status, 503);
  assert.equal((await visit('/behavior/export.csv' + query)).status, 503);
});
