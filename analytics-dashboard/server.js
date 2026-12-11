import { randomBytes } from 'node:crypto';
import express from 'express';
import helmet from 'helmet';
import { OAuth2Client } from 'google-auth-library';
import { SignJWT, jwtVerify } from 'jose';
import writeExcelFile from 'write-excel-file/node';
import { columns, dataSource, exportMetadataSource, filters, rowKeys } from './data.js';
import { cloudflareSource } from './cloudflare.js';
import { dailyMatrix, integrationSource, metricColumns, statusColumns } from './integration.js';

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
const readIntegrations = integrationSource(env);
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

function layout(title, body) {
  return `<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(title)}｜日南稻站</title>
<link rel="stylesheet" href="/dashboard.css"></head><body><main>${body}</main></body></html>`;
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
  res.status(authReady ? 200 : 503).send(layout('登入', `<section class="login"><p class="eyebrow">日南稻站</p>
<h1>網站分析</h1>${signIn}</section>`));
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

app.use(async (req, res, next) => {
  const user = await verify(req, hostCookie, 'session');
  if (!user || !allowed.has(user.email)) {
    return req.path === '/export.xlsx' ? res.sendStatus(401) : res.redirect('/login');
  }
  res.locals.user = user;
  next();
});

const stages = [['home', '瀏覽首頁'], ['visit', '瀏覽到訪頁'], ['directions', '點擊地圖導航']];
const rankColumns = ['頁面', '元件代碼', '點擊次數'];
const rankRows = data => data.ranking.map(row => [row.page, row.item, Number(row.clicks)]);
const eventRows = data => data.events.map(row => rowKeys.map(key => row[key]));
const funnelRows = data => stages.map(([key, label]) => [label, Number(data.funnel[key])]);

async function read(req, res, next) {
  const filter = filters(req.query);
  if (!filter) return res.status(400).send(layout('篩選條件錯誤', '<p>日期範圍最多 31 天。請回到<a href="/">儀表板</a>重新選擇。</p>'));
  try {
    res.locals.filter = filter;
    res.locals.data = await readData(filter);
    next();
  } catch (error) {
    console.error('analytics_query_failed', { code: error.code || 'unavailable' });
    res.status(503).send(layout('資料暫不可用', '<h1>逐筆事件暫不可用</h1><p>BigQuery 目前無法讀取；其他來源仍可獨立查看。</p><a class="button" href="/integrations">跨平台總覽</a>'));
  }
}

app.get('/', read, (req, res) => {
  const { filter, data } = res.locals;
  const query = new URLSearchParams(filter);
  const filtered = filter.page ? '<p class="muted">到訪漏斗需檢視全站。清除頁面篩選即可顯示。</p>' :
    `<div class="funnel">${funnelRows(data).map(([name, count]) => `<div><span>${escape(name)}</span><strong>${count.toLocaleString('zh-TW')}</strong></div>`).join('')}</div>`;
  res.send(layout('網站分析', `<header><div><p class="eyebrow">日南稻站</p><h1>網站分析</h1></div>
<div class="nav-actions"><a class="button" href="/integrations">跨平台總覽</a><form action="/logout" method="post"><button type="submit">登出</button></form></div></header>
<form class="filters"><label>起日<input type="date" name="from" value="${escape(filter.from)}" required></label>
<label>迄日<input type="date" name="to" value="${escape(filter.to)}" required></label>
<label>公開頁面路徑<input name="page" placeholder="所有頁面" value="${escape(filter.page)}"></label>
<button type="submit">套用</button><a class="button" href="/export.xlsx?${escape(query)}">匯出 Excel</a></form>
<section><h2>到訪漏斗</h2>${filtered}</section>
<section><h2>點擊排行</h2>${data.ranking.length ? table(rankColumns, rankRows(data)) : '<p>這段期間沒有點擊資料。</p>'}</section>
<section><h2>逐筆操作</h2><p class="muted">臺灣時間，最新事件在前。${data.truncated ? ' 這段期間僅顯示與匯出最新 5,000 筆。' : ''}</p>
${data.events.length ? table(columns, eventRows(data)) : '<p>這段期間沒有事件。</p>'}</section>`));
});


// Behind the same verified Google session as the existing event and export routes.
app.get('/integrations', async (req,res)=>{
  const filter=filters({from:req.query.from,to:req.query.to});
  if(!filter)return res.status(400).send(layout('篩選條件錯誤','<p>日期最多31天，<a href="/integrations">重新選擇</a>。</p>'));
  const heading='<header><div><p class="eyebrow">Rinan Digital Intelligence</p><h1>數位營運決策中心</h1></div><div class="nav-actions"><a class="button" href="/sources">來源健康檢查</a><a class="button" href="/">GA4 逐筆事件</a><form action="/logout" method="post"><button type="submit">登出</button></form></div></header>';
  const form='<form class="filters"><label>起日<input type="date" name="from" value="'+escape(filter.from)+'" required></label><label>迄日<input type="date" name="to" value="'+escape(filter.to)+'" required></label><button type="submit">套用</button></form>';
  try{
    const feed=await readIntegrations();
    const daily=dailyMatrix(feed.rows,filter);
    const last=daily[0];
    const display=v=>v===null||v===undefined?'—':v;
    const kpis=last?'<div class="funnel">'+[['頁面瀏覽',last[1]],['工作階段',last[2]],['主線 Commit',last[3]],['官網正式部署',last[4]]].map(([name,val])=>'<div><span>'+escape(name)+'</span><strong>'+escape(display(val))+'</strong></div>').join('')+'</div>':'<p>所選期間尚無對齊的完整日資料。</p>';
    const snapshot=feed.rows.filter(row=>row[1]==='當下快照'&&row[0]>=filter.from&&row[0]<=filter.to);
    const scoped=feed.rows.filter(row=>row[0]>=filter.from&&row[0]<=filter.to);
    res.send(layout('跨平台分析',heading+form+
      '<section><h2>同日交叉分析</h2><p class="muted">'+(last?'最近有完整日指標：'+escape(last[0])+'。':'')+'空白代表未取得，不是零。不同單位不可相加，部署與流量變化不等於因果。</p>'+kpis+
      (daily.length?table(['台灣日期','GA4 瀏覽','工作階段','GitHub Commit','官網正式部署','READY 部署'],daily.map(row=>row.map(display))):'')+'</section>'+
      '<section><h2>資料來源與驗收</h2><p class="muted">來源狀態由每日整合工作更新；未接通的來源不產生假數值。</p>'+table(statusColumns,feed.state)+'</section>'+
      '<section><h2>資料庫與系統快照</h2><p class="muted">查詢當下的累計狀態，與完整日流量分開。</p>'+(snapshot.length?table(metricColumns,snapshot):'<p>所選期間尚無快照。</p>')+'</section>'+
      '<section><h2>跨平台指標明細</h2><p class="muted">保留日期、單位、來源和口徑。以下最多顯示1,000筆；原始整合工作簿保留全部紀錄。</p>'+(scoped.length?table(metricColumns,scoped.slice(0,1000)):'<p>所選期間尚無資料。</p>')+'</section>'));
  }catch(error){
    console.error('integration_feed_failed',{code:/^integration_(?:not_configured|auth|feed_schema|http_\d+)$/.test(error.message)?error.message:'unavailable'});
    res.status(503).send(layout('跨平台來源暫不可用',heading+form+'<section><h2>整合資料暫時無法讀取</h2><p>請確認服務帳戶的唯讀授權與 Google Sheets API。此狀態不代表零流量或零成果；既有 GA4 逐筆事件功能不受影響。</p></section>'));
  }
});

// Only accessible after the same verified Google session. No data, IDs or secrets on public endpoints.
app.get('/sources', async (req,res)=>{
  const yesterday=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Taipei',dateStyle:'short'}).format(new Date(Date.now()-864e5));
  const date=req.query.date??yesterday;
  const filter=filters({from:date,to:date});
  if(!filter||date>yesterday)return res.status(400).send(layout('日期錯誤','<p>請選擇已結束的一日。<a href="/sources">返回來源檢查</a>。</p>'));
  const jobs=await Promise.allSettled([readExportMetadata(date),readCloudflare(date),readIntegrations()]);
  const bq=jobs[0].status==='fulfilled'?jobs[0].value:[['BigQuery','查詢失敗','未核實資料']];
  const cf=jobs[1].status==='fulfilled'?jobs[1].value:[{name:'Cloudflare',state:'查詢失敗',period:date,values:[]}];
  const feed=jobs[2].status==='fulfilled'?jobs[2].value:null;
  const render=(item)=>'<section><h2>'+escape(item.name)+'</h2><p class="muted">'+escape(item.period)+' · '+escape(item.state)+'</p>'+
    (item.values.length?table(['指標','數值','單位'],item.values.map(row=>[row[0],row[1]??'—',row[2]])):'<p>沒有可核實的數值；不是零。</p>')+'</section>';
  res.send(layout('來源健康檢查','<header><div><p class="eyebrow">Rinan Digital Intelligence</p><h1>來源健康檢查</h1></div><a class="button" href="/integrations">回跨平台總覽</a></header>'+
    '<form class="filters"><label>完整日期<input name="date" type="date" required max="'+escape(yesterday)+'" value="'+escape(date)+'"></label><button type="submit">唯讀檢查</button></form>'+
    '<section><h2>Google Sheets</h2><p>'+ (feed?'讀取成功：'+feed.rows.length+' 筆整合紀錄。':'尚未成功讀取；請核對 OIDC、API 及授權。')+'</p></section>'+
    '<section><h2>BigQuery 匯出表</h2><p class="muted">GA4 資源日期；僅讀表 metadata，不掃描資料，也不能證明官網事件已匯出。</p>'+table(['表／來源','狀態','證據'],bq)+'</section>'+
    cf.map(render).join('')+'<p class="muted">Cloudflare 使用限定資源的唯讀聚合。Zone 含設定區域內經 Cloudflare 的請求，可能經取樣；與 GA4 人次不同。D1 以 UTC 日桶呈現；SQL 延遲不含網路與 Worker 前置錯誤。</p>'));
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
  res.attachment('rinan-analytics.xlsx').send(Buffer.from(buffer));
});

export default app;
if (!env.VERCEL) app.listen(Number(env.PORT || 3000));
