import { randomBytes } from 'node:crypto';
import express from 'express';
import helmet from 'helmet';
import { OAuth2Client } from 'google-auth-library';
import { SignJWT, jwtVerify } from 'jose';
import writeExcelFile from 'write-excel-file/node';
import { columns, dataSource, exportFilename, exportMetadataSource, filters, presentExportRows, rowKeys } from './data.js';
import { cloudflareSource } from './cloudflare.js';
import { integrationFailureInfo, integrationSource, metricColumns, statusColumns, statusForFailure } from './integration.js';
import { overviewFilter, renderOverview, selectOverviewRows } from './overview.js';
import { withDeadline } from './source-timeout.js';
import { monitorNav, monitorReportSheets } from './monitor.js';
import { siteNames, firstPartySource, firstPartyReadiness, firstPartyReportSource, behaviorFilter, sectionDefinitions, labels as firstPartyLabels, sourceAvailable, shiftDate, taipeiDate } from './first-party.js';
import { renderBehaviorChart, behaviorTableRows, behaviorMetadata, renderCoverage, sectionNotes, comparisonRows, exportCsv } from './behavior-view.js';
import { renderVisualOverview, overviewSections } from './behavior-overview.js';

const env = process.env;
const origin = 'https://analytics.rinancommons.com';
const allowed = new Set((env.ANALYTICS_ALLOWED_EMAILS || '').split(',').map(email => email.trim().toLowerCase()).filter(Boolean));
const hostCookie = '__Host-rinan_session';
const flowCookie = '__Host-rinan_oauth';
const cookieOptions = { secure: true, httpOnly: true, sameSite: 'lax', path: '/' };
// Google posts the credential from its own site. Only the temporary nonce cookie is cross-site.
const flowOptions = { ...cookieOptions, sameSite: 'none' };
const authReady = env.GOOGLE_OAUTH_CLIENT_ID
  && (env.ANALYTICS_AUTH_SECRET || '').length >= 32 && allowed.size;
const oauth = new OAuth2Client(env.GOOGLE_OAUTH_CLIENT_ID);
const secret = new TextEncoder().encode(env.ANALYTICS_AUTH_SECRET || '');
const readData = dataSource(env);
const readIntegrations = integrationSource(env, fetch, undefined, {includeReports:true});
const readExportMetadata = exportMetadataSource(env);
const readCloudflare = cloudflareSource(env);
const app = express();

app.disable('x-powered-by');
app.use(helmet());
app.use((req, res, next) => {
  res.set({ 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' });
  next();
});
app.use(express.static(new URL('./public', import.meta.url).pathname, { index: false }));

function token(type, payload, age) {
  return new SignJWT(payload).setProtectedHeader({ alg: 'HS256' }).setIssuer(origin)
    .setAudience(type).setIssuedAt().setExpirationTime(age).sign(secret);
}

function readCookie(req, cookie) {
  const value = (req.headers.cookie || '').split(';').map(part => part.trim()).find(part => part.startsWith(cookie + '='));
  return value?.slice(cookie.length + 1);
}

async function verify(req, cookie, type) {
  const value = readCookie(req, cookie);
  if (!authReady || !value) return null;
  try {
    return (await jwtVerify(value, secret, {
      issuer: origin, audience: type, algorithms: ['HS256'],
    })).payload;
  } catch { return null; }
}

function escape(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
}

function layout(title, body, overview = false) {
  return `<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(title)}｜日南稻站</title>
<meta name="theme-color" content="#173e35"><link rel="icon" href="/rinan-logo.png">
<link rel="stylesheet" href="/${overview ? 'overview' : 'dashboard'}.css"></head><body class="${overview ? 'overview-body' : 'detail-body'}">${overview ? body : `<main>${body}</main>`}</body></html>`;
}

function table(headers, rows) {
  return `<div class="table" tabindex="0" role="region" aria-label="${escape(headers.join('、'))}"><table>
<thead><tr>${headers.map(item => `<th scope="col">${escape(item)}</th>`).join('')}</tr></thead>
<tbody>${rows.map(row => '<tr>' + row.map(item => `<td>${escape(item)}</td>`).join('') + '</tr>').join('')}</tbody></table></div>`;
}

const googleSignInPolicy = helmet.contentSecurityPolicy({ directives: {
  scriptSrc: ["'self'", 'https://accounts.google.com/gsi/client'],
  frameSrc: ['https://accounts.google.com/gsi/'],
  connectSrc: ["'self'", 'https://accounts.google.com/gsi/'],
  styleSrc: ["'self'", "'unsafe-inline'", 'https://accounts.google.com/gsi/style'],
  formAction: ["'self'", 'https://accounts.google.com'],
} });

app.get('/login', googleSignInPolicy, async (req, res) => {
  let signIn = '<p>登入服務尚未設定。</p>';
  if (authReady) {
    const nonce = randomBytes(32).toString('base64url');
    res.cookie(flowCookie, await token('oauth', { nonce }, '10m'), { ...flowOptions, maxAge: 600000 });
    res.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    signIn = `<div id="g_id_onload" data-client_id="${escape(env.GOOGLE_OAUTH_CLIENT_ID)}"
      data-login_uri="${origin}/oauth/callback" data-ux_mode="redirect" data-auto_prompt="false"
      data-nonce="${nonce}"></div><div class="g_id_signin" data-type="standard" data-locale="zh_TW"></div>
      <noscript>請啟用 JavaScript 以使用 Google 帳號登入。</noscript>
      <script src="https://accounts.google.com/gsi/client" async></script>`;
  }
  res.status(authReady ? 200 : 503).send(layout('登入', `<section class="login"><div class="brand-logo"><img src="/rinan-logo.png" alt="日南稻站 Rinan Commons" width="72" height="72"></div><p class="eyebrow">Rinan Digital Intelligence</p>
<h1>數位營運儀表板</h1><p>在往返之間，認識日南。</p><p class="muted">登入後查看網站流量、版本更新、營運資料與各平台同步狀態。</p><div class="google-signin">${signIn}</div><p class="muted login-note">限已授權的 Google 帳號。</p></section>`));
});

app.get('/oauth/start', (req, res) => res.redirect('/login'));

app.post('/oauth/callback', express.urlencoded({ extended: false, limit: '16kb', parameterLimit: 12 }), async (req, res) => {
  const flow = await verify(req, flowCookie, 'oauth');
  const csrf = readCookie(req, 'g_csrf_token');
  const credential = req.body?.credential;
  res.clearCookie(flowCookie, flowOptions);
  if (!flow?.nonce || !csrf || csrf !== req.body?.g_csrf_token || typeof credential !== 'string' || !credential) {
    return res.status(400).send(layout('登入逾時', '<p>請重新<a href="/login">登入</a>。</p>'));
  }
  let user;
  try {
    const ticket = await oauth.verifyIdToken({ idToken: credential, audience: env.GOOGLE_OAUTH_CLIENT_ID });
    user = ticket.getPayload();
  } catch {
    return res.status(401).send(layout('登入失敗', '<p>Google 登入未完成。請重新<a href="/login">登入</a>。</p>'));
  }
  const email = user?.email?.toLowerCase();
  if (!user?.sub || user.email_verified !== true || user.nonce !== flow.nonce || !allowed.has(email)) {
    return res.status(403).send(layout('無存取權限', '<p>這個帳號沒有儀表板存取權限。</p>'));
  }
  console.info('analytics_login', { subject: user.sub });
  res.cookie(hostCookie, await token('session', { sub: user.sub, email }, '4h'), { ...cookieOptions, maxAge: 14400000 });
  res.redirect(303, '/');
});

app.post('/logout', (req, res) => {
  if (req.get('Origin') !== origin) return res.sendStatus(403);
  res.clearCookie(hostCookie, cookieOptions).redirect(303, '/login');
});

const readFirstParty = firstPartySource(env);
const checkFirstPartyReadiness = firstPartyReadiness(readFirstParty);
const readFirstPartyReport = firstPartyReportSource(readFirstParty);
app.get('/health/first-party', async (req, res) => {
  const status = await checkFirstPartyReadiness();
  res.status(status.ok ? 200 : 503).json(status);
});

app.use(async (req, res, next) => {
  const user = await verify(req, hostCookie, 'session');
  if (!user || !allowed.has(user.email)) {
    if (['/behavior/refresh','/behavior/overview/refresh'].includes(req.path)) return res.status(401).json({ ok: false, state: '需要重新登入' });
    return ['/export.xlsx', '/integrations/export.xlsx', '/reports/export.xlsx', '/behavior/export.xlsx', '/behavior/export.csv'].includes(req.path) ? res.sendStatus(401) : res.redirect('/login');
  }
  res.locals.user = user;
  next();
});

function detailLayout(title,body,active){return layout(title,monitorNav(active)+body);}

const fpHeaders = section => sectionDefinitions[section].keys.map(key => firstPartyLabels[key]);

export function createBehaviorWorkbook(result, filter, prior = null) {
  const make = (sheet, headers, rows) => ({ sheet, data: [
    headers.map(value => ({ value, fontWeight: 'bold' })),
    ...rows.map(row => row.map(value => value == null ? null : { value, type: typeof value === 'number' ? Number : String })),
  ] });
  const sheets = [
    make('自主統計', fpHeaders(filter.section), behaviorTableRows(filter.section, result)),
    make('匯出條件', ['欄位', '值'], behaviorMetadata(filter, result, prior)),
  ];
  if (prior) {
    sheets.push(make('前期明細', fpHeaders(filter.section), behaviorTableRows(filter.section, prior.result)));
    sheets.push(make('前期比較', ['指標', '本期已記錄', '前期已記錄', '變動率'], comparisonRows(filter, result, prior)));
  }
  return writeExcelFile(sheets).toBuffer();
}

const siteQuery = filter => filter.site ? {site:filter.site} : {};
function siteNav(filter, detail=false) {
  const active = filter.site || 'www';
  const links = Object.entries(siteNames).map(([site,label]) => {
    const query = new URLSearchParams({from:filter.from,to:filter.to,site,...(detail ? {section:filter.section,compare:filter.compare?'1':'0'} : {})});
    return site === active ? '<strong aria-current="page">'+label+'</strong>' : '<a href="/behavior?'+escape(query)+'">'+label+'</a>';
  });
  return '<nav class="fp-shortcuts" aria-label="選擇網站">'+links.join('')+'</nav>';
}
function renderFirstPartyReport(result, filter, prior, today = taipeiDate()) {
  const { from, to, section } = filter;
  const available = sourceAvailable(result), yesterday = shiftDate(today, -1);
  const query = new URLSearchParams({ ...siteQuery(filter), from, to, section, compare: filter.compare ? '1' : '0' });
  const compare = prior ? '<section><h2>前期比較</h2><p class="muted">本期 ' + escape(from) + '–' + escape(to) + '；前期 ' + escape(prior.from) + '–' + escape(prior.to) + ' · ' + escape(prior.result.state) + '</p>'
    + (comparisonRows(filter, result, prior).length ? table(['指標', '本期已記錄', '前期已記錄', '變動率'], comparisonRows(filter, result, prior)) : '<p>這個項目依各組明細判讀；前期明細可從匯出檔查看。</p>')
    + '<p class="muted">比較已收到的事件量。含今日、截斷、早於首次收集或前期為零時，不計算變動率；未收到的操作不會補估。歷史比較每分鐘更新。</p></section>' : '';
  return '<div class="fp-status"><span class="fp-status-mark" aria-hidden="true">' + (available ? '●' : '○') + '</span><strong>' + escape(result.state) + '</strong><span>臺灣日期 · ' + siteNames[filter.site || 'www'] + (to === today ? ' · 今日尚未結束' : '') + '</span></div>'
    + '<section><div class="fp-section-heading"><h2>' + sectionDefinitions[section].label + '</h2><div class="nav-actions"><a class="button" href="/behavior/export.xlsx?' + escape(query) + '">Excel</a><a class="button fp-secondary" href="/behavior/export.csv?' + escape(query) + '">CSV</a></div></div>'
    + '<p class="muted">' + sectionNotes[section] + '</p>'
    + (available ? renderBehaviorChart(section, result.rows, result.truncated, filter) : '<p>目前無法取得自主分析資料。請到<a href="/sources?date=' + yesterday + '">來源健康檢查</a>查看接線狀態；這不代表零流量。</p>')
    + (result.rows.length ? '<details class="fp-details" data-refresh-key="statistics"><summary>查看' + result.rows.length + '組統計明細</summary>' + table(fpHeaders(section), behaviorTableRows(section, result)) + '</details>' : available ? '<p>這段期間沒有收到符合條件的事件。首次收集前的歷史操作無法回溯產生。</p>' : '')
    + (result.truncated ? '<p class="fp-warning">回傳前500組；圖表、合計及匯出均為部分結果。請縮小日期範圍。</p>' : '') + '</section>'
    + compare + renderCoverage(result);
}

// The default behavior entry is an integrated visual overview. Detailed sections remain
// at /behavior?section=trend|pages|features|funnels|... and use the same protected reader.
app.get(['/behavior','/behavior/overview/refresh'],async(req,res,next)=>{
  const isRefresh=req.path==='/behavior/overview/refresh';
  if(!isRefresh&&req.query.section!==undefined)return next();
  const filter=behaviorFilter({...req.query,section:'trend'});
  if(!filter)return isRefresh?res.status(400).json({ok:false,state:'篩選條件無效'}):
    res.status(400).send(detailLayout('篩選錯誤','<p>請選擇31日以內的有效日期。</p><a href="/behavior">回視覺總覽</a>','behavior'));
  const results=await Promise.all(overviewSections.map(section=>
    Promise.resolve().then(()=>readFirstParty(filter.from,filter.to,section,filter.site)).catch(()=>({state:'查詢逾時或失敗',rows:[],coverage:{}}))));
  const reports=Object.fromEntries(overviewSections.map((section,i)=>[section,results[i]]));
  const complete=results.every(sourceAvailable),some=results.some(sourceAvailable);
  const today=taipeiDate();
  const lastEventAt=reports.trend?.coverage?.last_event_at || results.find(r=>r.coverage?.last_event_at)?.coverage.last_event_at || null;
  const html=renderVisualOverview(reports,filter);
  const readAt=complete?new Date().toISOString():null;
  if(isRefresh){
    if(!complete)return res.status(503).json({ok:false,state:'總覽部分資料暫不可用'});
    return res.json({ok:true,html,read_at:readAt,last_event_at:lastEventAt,live_enabled:filter.to===today});
  }
  const params=new URLSearchParams({...siteQuery(filter),from:filter.from,to:filter.to});
  const dateTime=value=>value?new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',dateStyle:'short',timeStyle:'medium'}).format(new Date(value)):'尚未取得';
  const shortcuts=[['今天',today,today],['近7日',shiftDate(today,-6),today],['近14日',shiftDate(today,-13),today]]
    .map(([label,from,to])=>'<a href="/behavior?'+new URLSearchParams({...siteQuery(filter),from,to})+'">'+label+'</a>').join('');
  const detailLinks=['trend','pages','heat','features','funnels','scroll','transitions','performance','viewport','quality']
    .map(section=>'<a href="/behavior?'+new URLSearchParams({...Object.fromEntries(params),section})+'">'+escape(sectionDefinitions[section].label)+'</a>').join('');
  const body='<header class="fp-v-header"><div><p class="eyebrow">Rinan Digital Intelligence</p><h1>行為視覺化總覽</h1><p class="muted">從頁面進入、功能操作到行為流程，顯示真正已收到的事件。</p></div><a class="button" href="/integrations">跨平台總覽</a></header>'
    +siteNav(filter)+'<div class="fp-shortcuts">'+shortcuts+'</div>'
    +'<form class="filters fp-v-filter" action="/behavior" method="get"><input type="hidden" name="site" value="'+(filter.site||'www')+'"><label>起日<input type="date" name="from" required max="'+today+'" value="'+escape(filter.from)+'"></label><label>迄日<input type="date" name="to" required max="'+today+'" value="'+escape(filter.to)+'"></label><button type="submit">更新期間</button></form>'
    +'<nav class="fp-v-subnav" aria-label="各項行為分析">'+detailLinks+'</nav>'
    +'<aside id="fp-refresh" class="fp-refresh" data-refresh-url="/behavior/overview/refresh?'+escape(params)+'" data-live-enabled="'+(filter.to===today?'true':'false')+'" data-refresh-interval="15000"><div class="fp-refresh-actions"><p id="fp-refresh-status" role="status" aria-live="polite">'+(complete?'顯示最近一次查詢結果':'部分來源暫不可用；請查看下方狀態')+'</p><div class="nav-actions"><button id="fp-refresh-now" type="button" hidden>立即更新</button><button id="fp-refresh-toggle" class="fp-secondary" type="button" hidden>暫停自動更新</button><a id="fp-refresh-login" class="button" href="/login" hidden>重新登入</a></div></div><dl class="fp-refresh-times"><div><dt>完整報表查詢時間</dt><dd><time id="fp-read-at" datetime="'+escape(readAt||'')+'">'+escape(dateTime(readAt))+'</time></dd></div><div><dt>全站最後收到事件</dt><dd><time id="fp-event-at" datetime="'+escape(lastEventAt||'')+'">'+escape(dateTime(lastEventAt))+'</time></dd></div></dl><p class="muted">含今天時每15秒嘗試更新總覽；詳細單一分析為每5秒。網路或事件收集可能延遲。</p></aside>'
    +'<div id="fp-live-report">'+html+'</div>'
    +'<footer class="fp-footer"><p>這是自主收集的事件與同日工作階段統計，並非真人訪客數；任何空值都不能填入模擬數據。</p></footer><script type="module" src="/behavior-refresh.js"></script>';
  res.status(some?200:503).send(detailLayout('行為視覺化總覽',body,'behavior'));
});

app.get(['/behavior', '/behavior/refresh', '/behavior/export.xlsx', '/behavior/export.csv'], async (req, res) => {
  const filter = behaviorFilter(req.query);
  const refresh = req.path === '/behavior/refresh';
  if (!filter) return refresh ? res.status(400).json({ ok: false, state: '篩選條件無效' })
    : res.status(400).send(detailLayout('篩選錯誤', '<h1>請重新選擇日期</h1><p>選擇最多31日的有效日期及分析項目。</p><a href="/behavior">返回自主分析</a>', 'behavior'));
  const { from, to, section } = filter;
  const today = taipeiDate(), yesterday = shiftDate(today, -1);
  const { result, prior } = await readFirstPartyReport(filter);
  const available = sourceAvailable(result);
  const fullyAvailable = available && (!prior || sourceAvailable(prior.result));
  const readAt = fullyAvailable ? new Date().toISOString() : null;
  const lastEventAt = result.coverage?.last_event_at || null;
  const query = new URLSearchParams({ ...siteQuery(filter), from, to, section, compare: filter.compare ? '1' : '0' });
  if (refresh) {
    if (!fullyAvailable) return res.status(503).json({ ok: false, state: available ? '前期資料暫不可用' : result.state });
    return res.json({ ok: true, html: renderFirstPartyReport(result, filter, prior, today), read_at: readAt, last_event_at: lastEventAt, live_enabled: to === today });
  }
  if (req.path !== '/behavior') {
    if (!fullyAvailable) return res.status(503).send('自主資料來源尚不可用，無法匯出。請回到自主分析查看來源狀態。');
    if (req.path.endsWith('.csv')) {
      const records = [ ...behaviorMetadata(filter, result, prior), [], ['統計資料'], fpHeaders(section), ...behaviorTableRows(section, result) ];
      if (prior) records.push([], ['前期明細'], fpHeaders(section), ...behaviorTableRows(section, prior.result), [], ['前期比較'], ['指標', '本期已記錄', '前期已記錄', '變動率'], ...comparisonRows(filter, result, prior));
      return res.type('text/csv; charset=utf-8').attachment('rinan-behavior-' + (filter.site ? filter.site+'-' : '') + section + '-' + from + '-' + to + '.csv').send(exportCsv(['欄位', '值'], records));
    }
    try {
      const buffer = await createBehaviorWorkbook(result, filter, prior);
      return res.attachment('rinan-behavior-' + (filter.site ? filter.site+'-' : '') + section + '-' + from + '-' + to + '.xlsx').send(Buffer.from(buffer));
    } catch { return res.status(503).send('試算表暫時無法產生，請稍後重試。'); }
  }
  const link = overrides => '/behavior?' + new URLSearchParams({ ...siteQuery(filter), from, to, section, compare: filter.compare ? '1' : '0', ...overrides });
  const timestamp = value => value ? new Intl.DateTimeFormat('zh-TW', { timeZone: 'Asia/Taipei', dateStyle: 'short', timeStyle: 'medium' }).format(new Date(value)) : '尚未取得';
  res.status(available ? 200 : 503).send(detailLayout('自主行為分析',
    '<header><div><p class="eyebrow">Rinan Digital Intelligence · First-party</p><h1>自主行為分析</h1><p class="muted">從進站、操作到離開，看見所選網站實際收到的互動。</p></div><a class="button" href="/integrations">跨平台總覽</a></header>'
    + siteNav(filter,true) + '<div class="fp-shortcuts" aria-label="快速日期"><a href="/behavior?' + escape(new URLSearchParams({...siteQuery(filter),from,to})) + '">視覺總覽</a><a href="' + escape(link({ from: today, to: today })) + '">今天</a>'
    + [7, 14, 30].map(days => '<a href="' + escape(link({ from: shiftDate(yesterday, 1 - days), to: yesterday })) + '">近' + days + '個完整日</a>').join('') + '</div>'
    + '<form class="filters fp-filters"><input type="hidden" name="site" value="'+(filter.site||'www')+'"><label>起日<input type="date" name="from" required max="' + today + '" value="' + escape(from) + '"></label><label>迄日<input type="date" name="to" required max="' + today + '" value="' + escape(to) + '"></label>'
    + '<label>分析項目<select name="section">' + Object.entries(sectionDefinitions).map(([key, definition]) => '<option value="' + key + '"' + (key === section ? ' selected' : '') + '>' + definition.label + '</option>').join('') + '</select></label>'
    + '<label class="fp-check"><input type="checkbox" name="compare" value="1"' + (filter.compare ? ' checked' : '') + '>比較前一期</label><button type="submit">套用</button></form>'
    + '<aside id="fp-refresh" class="fp-refresh" data-refresh-url="/behavior/refresh?' + escape(query) + '" data-live-enabled="' + (to === today ? 'true' : 'false') + '"><div class="fp-refresh-actions"><p id="fp-refresh-status" role="status" aria-live="polite">' + (fullyAvailable ? '已顯示最近一次查詢結果。' : '目前資料暫不可用，可重新查詢。') + '</p><div class="nav-actions"><button id="fp-refresh-now" type="button" hidden>立即更新</button><button id="fp-refresh-toggle" class="fp-secondary" type="button" hidden>暫停自動更新</button><a id="fp-refresh-login" class="button" href="/login" hidden>重新登入</a></div></div>'
    + '<dl class="fp-refresh-times"><div><dt>報表查詢成功時間</dt><dd><time id="fp-read-at" datetime="' + escape(readAt || '') + '">' + escape(timestamp(readAt)) + '</time></dd></div><div><dt>全站最後收到事件</dt><dd><time id="fp-event-at" datetime="' + escape(lastEventAt || '') + '">' + escape(timestamp(lastEventAt)) + '</time></dd></div></dl>'
    + '<p class="muted">' + (to === today ? '包含今天時，每5秒重新查詢已接收的資料；傳送與處理仍可能有延遲。切到背景會暫停。' : '這是已結束的日期，可按「立即更新」重新查詢。') + '</p><noscript><p>請重新載入頁面以更新資料。</p></noscript></aside>'
    + '<div id="fp-live-report">' + renderFirstPartyReport(result, filter, prior, today) + '</div>'
    + '<footer class="fp-footer"><p>自主事件、同日工作階段與GA4使用者採不同計量方式。短期工作階段只在同一分頁、同一網站內串接；未連結個人身分。</p></footer><script type="module" src="/behavior-refresh.js"></script>', 'behavior'));
});


const stages = [['home', '瀏覽首頁'], ['visit', '瀏覽到訪頁'], ['directions', '點擊地圖導航']];
const rankColumns = ['頁面', '元件代碼', '點擊次數'];
const rankRows = data => data.ranking.map(row => [row.page, row.item, Number(row.clicks)]);
const eventRows = data => data.events.map(row => rowKeys.map(key => row[key]));
const funnelRows = data => stages.map(([key, label]) => [label, Number(data.funnel[key])]);

async function read(req, res, next) {
  const filter = filters(req.query);
  if (!filter) return res.status(400).send(detailLayout('篩選條件錯誤', '<p>日期範圍最多 31 天。請回到<a href="/events">逐筆事件</a>重新選擇。</p>','events'));
  try {
    res.locals.filter = filter;
    res.locals.data = await withDeadline(readData(filter), 20000, 'analytics_timeout');
    next();
  } catch (error) {
    const status = Number(error?.code);
    const code = Number.isInteger(status) && status >= 400 && status <= 599 ? status
      : error?.code === 'analytics_timeout' ? 'analytics_timeout' : 'unavailable';
    console.error('analytics_query_failed', { code });
    const missing = code === 404;
    const title = missing ? '指定匯出資源尚未找到' : '逐筆事件暫不可用';
    const description = missing
      ? 'BigQuery 回報 404，這次查詢指定的資源尚未找到。請核對資料集、表名稱、日期與存取設定；此狀態不能判定為零事件，也不能確認匯出尚未完成。'
      : 'BigQuery 目前未能完成這次讀取；其他來源仍可獨立查看。';
    const yesterday = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', dateStyle: 'short' }).format(new Date(Date.now()-864e5));
    const checkDate = filter.to > yesterday ? yesterday : filter.to;
    res.status(503).send(detailLayout(title, '<h1>'+title+'</h1><p>'+description+'</p><div class="nav-actions"><a class="button" href="/sources?date='+escape(checkDate)+'">檢查匯出資源</a><a class="button" href="/#official-traffic">查看已取得官網彙總</a><a class="button" href="/integrations">跨平台總覽</a></div>','events'));
  }
}

app.get('/events', read, (req, res) => {
  const { filter, data } = res.locals;
  const query = new URLSearchParams(filter);
  const filtered = filter.page ? '<p class="muted">到訪漏斗需檢視全站。清除頁面篩選即可顯示。</p>' :
    `<div class="funnel">${funnelRows(data).map(([name, count]) => `<div><span>${escape(name)}</span><strong>${count.toLocaleString('zh-TW')}</strong></div>`).join('')}</div>`;
  res.send(detailLayout('逐筆事件', `<header><div><p class="eyebrow">日南稻站</p><h1>網站分析</h1></div>
<div class="nav-actions"><a class="button" href="/integrations">跨平台總覽</a><form action="/logout" method="post"><button type="submit">登出</button></form></div></header>
<form class="filters"><label>起日<input type="date" name="from" value="${escape(filter.from)}" required></label>
<label>迄日<input type="date" name="to" value="${escape(filter.to)}" required></label>
<label>公開頁面路徑<input name="page" placeholder="所有頁面" value="${escape(filter.page)}"></label>
<button type="submit">套用</button><a class="button" href="/export.xlsx?${escape(query)}">匯出 Excel</a></form>
<section><h2>到訪漏斗</h2>${filtered}</section>
<section><h2>點擊排行</h2>${data.ranking.length ? table(rankColumns, rankRows(data)) : '<p>這段期間沒有點擊資料。</p>'}</section>
<section><h2>逐筆操作</h2><p class="muted">臺灣時間，最新事件在前。${data.truncated ? ' 這段期間僅顯示與匯出最新 5,000 筆。' : ''}</p>
${data.events.length ? table(columns, eventRows(data)) : '<p>這段期間沒有事件。</p>'}</section>`,'events'));
});


// Dashboard and downloads share server-side filters and the verified Google session.
app.get(['/', '/integrations'], async (req, res) => {
  const filter = overviewFilter(req.query);
  if (!filter) return res.status(400).send(layout('篩選條件錯誤', '<h1>請重新選擇日期</h1><p>可選擇最多 31 個已結束的臺灣日期。</p><a class="button" href="/integrations">回跨平台總覽</a>'));
  const [integrations, cloudflare] = await Promise.allSettled([
    readIntegrations(),
    withDeadline(readCloudflare(filter.to), 12000, 'cloudflare_timeout'),
  ]);
  const feed = integrations.status === 'fulfilled' ? integrations.value : null;
  if (feed && filter.source && !feed.rows.some(row => row[2] === filter.source)) {
    return res.status(400).send(layout('資料來源錯誤', '<p>這個來源不在目前整合資料中。</p><a class="button" href="/integrations">回跨平台總覽</a>'));
  }
  if (!feed) console.error('integration_feed_failed', safeIntegrationLog(integrations.reason));
  const cf = cloudflare.status === 'fulfilled' ? cloudflare.value
    : [{ name: 'Cloudflare', state: '查詢逾時或暫不可用', period: filter.to, values: [] }];
  res.status(feed ? 200 : 503).send(layout('跨平台總覽', renderOverview({
    feed, filter, cloudflare: cf,
    error: feed ? null : '整合資料暫時無法讀取，請稍後重試或開啟來源健康檢查。此狀態不代表零流量。',
  }), true));
});

function safeIntegrationLog(error) {
  const { code, httpStatus } = integrationFailureInfo(error);
  return { code, status: statusForFailure(code), ...(httpStatus ? { httpStatus } : {}) };
}

export function createIntegrationWorkbook(feed, filter) {
  const rows = selectOverviewRows(feed, filter);
  const makeSheet = (sheet, headers, values) => ({
    sheet,
    data: [
      headers.map(value => ({ value, fontWeight: 'bold' })),
      ...values.map(row => row.map(value => value == null ? null : {
        value, type: typeof value === 'number' ? Number : String,
      })),
    ],
  });
  return writeExcelFile([
    makeSheet('跨平台指標', metricColumns, rows),
    makeSheet('最近同步狀態', statusColumns, feed.state.filter(row => !filter.source || row[0] === filter.source)),
    makeSheet('匯出條件', ['欄位', '值'], [
      ['起日', filter.from], ['迄日', filter.to], ['時區', 'Asia/Taipei'],
      ['來源', filter.source || '全部來源'], ['明細筆數', rows.length],
      ['範圍', '與網頁指標明細使用相同日期及來源篩選；獨立的最新快照及即時 Cloudflare 檢查不另加入。'],
      ['空值', '未取得，不代表零；數字 0 保留為零。'],
      ['統計口徑', '完整日、當下快照、版本事件、連線狀態各自保留，不合併加總。'],
    ]),
  ]).toBuffer();
}

app.get('/integrations/export.xlsx', async (req, res) => {
  const filter = overviewFilter(req.query);
  if (!filter) return res.status(400).send('日期或來源篩選無效，請返回跨平台總覽重新選擇。');
  try {
    const feed = await readIntegrations();
    if (filter.source && !feed.rows.some(row => row[2] === filter.source)) return res.status(400).send('未知資料來源。');
    const buffer = await createIntegrationWorkbook(feed, filter);
    res.attachment('rinan-cross-platform-' + filter.from + '-' + filter.to + '.xlsx').send(Buffer.from(buffer));
  } catch (error) {
    console.error('integration_export_failed', safeIntegrationLog(error));
    res.status(503).send('資料暫時無法匯出，請稍後重試。');
  }
});

// The fixed-period archive download is separate from date-filtered daily exports.
app.get('/reports/export.xlsx',async(req,res)=>{
  try{
    const feed=await readIntegrations();
    const sheets=monitorReportSheets(feed,metricColumns).map(({sheet,headers,rows})=>({
      sheet,data:[headers.map(value=>({value,fontWeight:'bold'})),...rows.map(row=>row.map(value=>value==null?null:{value,type:typeof value==='number'?Number:String}))]
    }));
    const buffer=await writeExcelFile(sheets).toBuffer();
    res.attachment(exportFilename('rinan-source-reports', new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Taipei',dateStyle:'short'}).format(new Date()))).send(Buffer.from(buffer));
  }catch(error){
    console.error('monitor_export_failed',safeIntegrationLog(error));
    res.status(503).send('原始報表暫時無法匯出，請稍後重試。');
  }
});

// Only accessible after the same verified Google session. No data, IDs or secrets on public endpoints.
app.get('/sources', async (req,res)=>{
  const yesterday=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Taipei',dateStyle:'short'}).format(new Date(Date.now()-864e5));
  const date=req.query.date??yesterday;
  const filter=filters({from:date,to:date});
  if(!filter||date>yesterday)return res.status(400).send(layout('日期錯誤','<p>請選擇已結束的一日。<a href="/sources">返回來源檢查</a>。</p>'));
  const jobs=await Promise.allSettled([
    withDeadline(readExportMetadata(date), 15000, 'bigquery_metadata_timeout'),
    withDeadline(readCloudflare(date), 12000, 'cloudflare_timeout'),
    readIntegrations(),
    readFirstParty(date, date, 'quality'),
  ]);
  const bq=presentExportRows(jobs[0].status==='fulfilled'?jobs[0].value:[['BigQuery','查詢失敗','未核實資料']]);
  const cf=jobs[1].status==='fulfilled'?jobs[1].value:[{name:'Cloudflare',state:'查詢失敗',period:date,values:[]}];
  const feed=jobs[2].status==='fulfilled'?jobs[2].value:null;
  const sheetFailure=feed?null:integrationFailureInfo(jobs[2].reason);
  const own=jobs[3].status==='fulfilled'?jobs[3].value:{state:'查詢失敗',rows:[],coverage:{}};
  const render=(item)=>'<section><h2>'+escape(item.name)+'</h2><p class="muted">'+escape(item.period)+' · '+escape(item.state)+'</p>'+
    (item.values.length?table(['指標','數值','單位'],item.values.map(row=>[row[0],row[1]??'—',row[2]])):'<p>沒有可核實的數值；不是零。</p>')+'</section>';
  res.send(detailLayout('來源健康檢查','<header><div><p class="eyebrow">Rinan Digital Intelligence</p><h1>來源健康檢查</h1></div><a class="button" href="/integrations">回跨平台總覽</a></header>'+
    '<form class="filters"><label>完整日期<input name="date" type="date" required max="'+escape(yesterday)+'" value="'+escape(date)+'"></label><button type="submit">唯讀檢查</button></form>'+
    '<section><h2>Google Sheets</h2><p>'+ (feed?'讀取成功：'+feed.rows.length+' 筆整合紀錄。':escape(sheetFailure.description))+'</p>'+
      (sheetFailure?'<p class="muted">安全診斷代碼：<code>'+escape(sheetFailure.code)+'</code>'+(sheetFailure.httpStatus?' · HTTP '+sheetFailure.httpStatus:'')+'</p>':'')+'</section>'+
    '<section><h2>BigQuery 匯出表</h2><p class="muted">GA4 資源日期；僅讀表 metadata，不掃描資料，也不能證明官網事件已匯出。404 僅表示指定資源尚未找到，不代表整個服務停止，也不能判定事件為零。</p>'+table(['表／來源','狀態','證據'],bq)+'</section>'+
    '<section><h2>官網自主分析</h2><p>'+escape(own.state)+'</p><p class="muted">專用收集服務的固定彙總報表，與GA4分開計量。</p>'+(sourceAvailable(own)?renderBehaviorChart('quality',own.rows)+renderCoverage(own):'<p>目前無法核實資料；不視為零。請核對正式環境收集服務與工作負載身分設定。</p>')+'<a href="/behavior">開啟自主行為分析</a></section>'+
    cf.map(render).join('')+'<p class="muted">Cloudflare 使用限定資源的唯讀聚合。Zone 含設定區域內經 Cloudflare 的請求，可能經取樣；與 GA4 人次不同。D1 以 UTC 日桶呈現；SQL 延遲不含網路與 Worker 前置錯誤。</p>','sources'));
});

export function createWorkbook(data, filter) {
  const sheets = [];
  const add = (sheet, headers, rows) => {
    sheets.push({ sheet, data: [
      headers.map(value => ({ value, fontWeight: 'bold' })),
      ...rows.map(row => row.map(value => value == null ? null : { value, type: typeof value === 'number' ? Number : String })),
    ] });
  };
  add('逐筆操作', columns, eventRows(data));
  add('點擊排行', rankColumns, rankRows(data));
  if (!filter.page) add('到訪漏斗', ['步驟', '工作階段'], funnelRows(data));
  add('匯出條件', ['欄位', '值'], [['起日', filter.from], ['迄日', filter.to], ['頁面', filter.page || '全站'],
    ['逐筆資料', data.truncated ? '最新 5,000 筆' : '全部結果']]);
  return writeExcelFile(sheets).toBuffer();
}

app.get('/export.xlsx', read, async (req, res) => {
  const { data, filter, user } = res.locals;
  const buffer = await createWorkbook(data, filter);
  console.info('analytics_export', { subject: user.sub, count: data.events.length });
  res.attachment(exportFilename('rinan-analytics', filter.from, filter.to)).send(Buffer.from(buffer));
});

export default app;
if (!env.VERCEL) app.listen(Number(env.PORT || 3000));

