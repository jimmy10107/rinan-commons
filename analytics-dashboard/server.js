import { createHash, randomBytes } from 'node:crypto';
import express from 'express';
import helmet from 'helmet';
import { OAuth2Client } from 'google-auth-library';
import { SignJWT, jwtVerify } from 'jose';
import writeExcelFile from 'write-excel-file/node';
import { columns, dataSource, filters, rowKeys } from './data.js';

const env = process.env;
const origin = 'https://analytics.rinancommons.com';
const allowed = new Set((env.ANALYTICS_ALLOWED_EMAILS || '').split(',').map(email => email.trim().toLowerCase()).filter(Boolean));
const hostCookie = '__Host-rinan_session';
const flowCookie = '__Host-rinan_oauth';
const cookieOptions = { secure: true, httpOnly: true, sameSite: 'lax', path: '/' };
const authReady = env.GOOGLE_OAUTH_CLIENT_ID && env.GOOGLE_OAUTH_CLIENT_SECRET
  && (env.ANALYTICS_AUTH_SECRET || '').length >= 32 && allowed.size;
const oauth = new OAuth2Client(env.GOOGLE_OAUTH_CLIENT_ID, env.GOOGLE_OAUTH_CLIENT_SECRET, origin + '/oauth/callback');
const secret = new TextEncoder().encode(env.ANALYTICS_AUTH_SECRET || '');
const readData = dataSource(env);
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

async function verify(req, cookie, type) {
  if (!authReady) return null;
  const value = (req.headers.cookie || '').split(';').map(part => part.trim()).find(part => part.startsWith(cookie + '='));
  if (!value) return null;
  try {
    return (await jwtVerify(value.slice(cookie.length + 1), secret, {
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

app.get('/login', (req, res) => {
  res.status(authReady ? 200 : 503).send(layout('登入', `<section class="login"><p class="eyebrow">日南稻站</p>
<h1>網站分析</h1>${authReady ? '<a class="button" href="/oauth/start">使用 Google 帳號登入</a>' : '<p>登入服務尚未設定。</p>'}</section>`));
});

app.get('/oauth/start', async (req, res) => {
  if (!authReady) return res.redirect('/login');
  const state = randomBytes(32).toString('base64url');
  const nonce = randomBytes(32).toString('base64url');
  const verifier = randomBytes(48).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  res.cookie(flowCookie, await token('oauth', { state, nonce, verifier }, '10m'), { ...cookieOptions, maxAge: 600000 });
  res.redirect(oauth.generateAuthUrl({
    scope: ['openid', 'email'], state, nonce, code_challenge: challenge, code_challenge_method: 'S256',
  }));
});

app.get('/oauth/callback', async (req, res) => {
  const flow = await verify(req, flowCookie, 'oauth');
  res.clearCookie(flowCookie, cookieOptions);
  if (!flow || req.query.state !== flow.state || typeof req.query.code !== 'string') {
    return res.status(400).send(layout('登入逾時', '<p>請重新<a href="/login">登入</a>。</p>'));
  }
  try {
    const { tokens } = await oauth.getToken({ code: req.query.code, codeVerifier: flow.verifier });
    const ticket = await oauth.verifyIdToken({ idToken: tokens.id_token, audience: env.GOOGLE_OAUTH_CLIENT_ID });
    const user = ticket.getPayload();
    const email = user?.email?.toLowerCase();
    if (!user?.email_verified || user.nonce !== flow.nonce || !allowed.has(email)) {
      return res.status(403).send(layout('無存取權限', '<p>這個帳號沒有儀表板存取權限。</p>'));
    }
    console.info('analytics_login', { subject: user.sub });
    res.cookie(hostCookie, await token('session', { sub: user.sub, email }, '4h'), { ...cookieOptions, maxAge: 14400000 });
    res.redirect('/');
  } catch {
    res.status(502).send(layout('登入失敗', '<p>Google 登入未完成。請重新<a href="/login">登入</a>。</p>'));
  }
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

const stages = [['viewed', '開啟種植'], ['ready', 'LINE 就緒'], ['selected', '選取植物'],
  ['submitted', '送出種植'], ['completed', '種植成功']];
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
    res.status(503).send(layout('資料暫不可用', '<p>BigQuery 目前無法讀取。請稍後重試。</p>'));
  }
}

app.get('/', read, (req, res) => {
  const { filter, data } = res.locals;
  const query = new URLSearchParams(filter);
  const filtered = filter.page ? '<p class="muted">種植漏斗需檢視全站。清除頁面篩選即可顯示。</p>' :
    `<div class="funnel">${funnelRows(data).map(([name, count]) => `<div><span>${escape(name)}</span><strong>${count.toLocaleString('zh-TW')}</strong></div>`).join('')}</div>`;
  res.send(layout('網站分析', `<header><div><p class="eyebrow">日南稻站</p><h1>網站分析</h1></div>
<form action="/logout" method="post"><button type="submit">登出</button></form></header>
<form class="filters"><label>起日<input type="date" name="from" value="${escape(filter.from)}" required></label>
<label>迄日<input type="date" name="to" value="${escape(filter.to)}" required></label>
<label>公開頁面路徑<input name="page" placeholder="所有頁面" value="${escape(filter.page)}"></label>
<button type="submit">套用</button><a class="button" href="/export.xlsx?${escape(query)}">匯出 Excel</a></form>
<section><h2>種植漏斗</h2>${filtered}</section>
<section><h2>點擊排行</h2>${data.ranking.length ? table(rankColumns, rankRows(data)) : '<p>這段期間沒有點擊資料。</p>'}</section>
<section><h2>逐筆操作</h2><p class="muted">臺灣時間，最新事件在前。${data.truncated ? ' 這段期間僅顯示與匯出最新 5,000 筆。' : ''}</p>
${data.events.length ? table(columns, eventRows(data)) : '<p>這段期間沒有事件。</p>'}</section>`));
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
  if (!filter.page) add('種植漏斗', ['步驟', '工作階段'], funnelRows(data));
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
