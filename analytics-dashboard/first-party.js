// Only fixed aggregate reports cross the service boundary. No D1 account token or event rows.
import { withDeadline } from './source-timeout.js';

export const sectionDefinitions = Object.freeze({
  trend: { label: '每日趨勢', keys: ['day', 'views', 'clicks', 'visible_ms', 'sessions'] },
  pages: { label: '頁面熱度', keys: ['page', 'views', 'clicks', 'visible_ms'] },
  heat: { label: '點擊熱區', keys: ['page', 'viewport', 'grid_x', 'grid_y', 'clicks'] },
  features: { label: '功能互動', keys: ['page', 'action', 'target', 'interactions'] },
  scroll: { label: '閱讀深度', keys: ['page', 'depth', 'observations'] },
  transitions: { label: '頁面轉移', keys: ['previous_page', 'page', 'transitions'] },
  funnels: { label: '行為流程', keys: ['funnel', 'step', 'step_order', 'sessions'] },
  performance: { label: '載入速度', keys: ['page', 'load_band', 'observations'] },
  viewport: { label: '視窗尺寸', keys: ['viewport', 'observations'] },
  quality: { label: '資料狀態', keys: ['metric', 'value', 'unit'] },
});
export const sections = Object.keys(sectionDefinitions);
export const labels = Object.freeze({
  day: '臺灣日期', page: '頁面', views: '瀏覽次數', clicks: '控制元件點擊', visible_ms: '可見停留毫秒',
  viewport: '視窗尺寸', grid_x: '橫格（0–9）', grid_y: '縱格（0–9）', action: '功能代碼', target: '目標代碼',
  interactions: '互動次數', load_band: '載入等級', observations: '觀察次數', depth: '閱讀深度%',
  previous_page: '前頁', transitions: '轉移次數', sessions: '同日工作階段', funnel: '流程', step: '步驟',
  step_order: '步驟順序', metric: '指標', value: '數值', unit: '單位',
});
const numbers = new Set(['views', 'clicks', 'visible_ms', 'grid_x', 'grid_y', 'interactions', 'observations', 'depth', 'transitions', 'sessions', 'step_order', 'value']);
const successStates = new Set(['已取得', '期間無回傳事件']);
export const sourceAvailable = result => successStates.has(result?.state);
const validDate = x => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x)
  && Number.isFinite(Date.parse(x)) && new Date(x).toISOString().slice(0, 10) === x;
export function validRange(from, to) {
  return validDate(from) && validDate(to) && to >= from && Date.parse(to) - Date.parse(from) <= 30 * 864e5;
}
export const shiftDate = (date, days) => new Date(Date.parse(date) + days * 864e5).toISOString().slice(0, 10);
export const taipeiDate = (date = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', dateStyle: 'short' }).format(date);
export const siteNames = Object.freeze({ www: '日南稻站官網', train: '教育訓練', speaker: '大澤講師頁' });
export function behaviorFilter(query, now = new Date()) {
  const today = taipeiDate(now), yesterday = shiftDate(today, -1);
  const from = query.from ?? shiftDate(today, -6), to = query.to ?? today;
  const section = query.section ?? 'trend';
  if (!validRange(from, to) || to > today || !sections.includes(section)
      || (query.compare !== undefined && !['0', '1'].includes(query.compare))) return null;
  const site = query.site ?? 'www';
  if (typeof site !== 'string' || !Object.hasOwn(siteNames, site)) return null;
  return { ...(site === 'www' ? {} : {site}), from, to, section, compare: query.compare === '1' };
}
export function previousRange({ from, to }) {
  const days = 1 + Math.round((Date.parse(to) - Date.parse(from)) / 864e5);
  return { from: shiftDate(from, -days), to: shiftDate(from, -1) };
}
function apiBase(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port || url.search || url.hash
        || !(/^rinan-first-party-analytics\.[a-z0-9-]+\.workers\.dev$/.test(url.hostname)
          || url.hostname === 'collect.rinancommons.com') || !['', '/', '/report'].includes(url.pathname)) return null;
    return url.origin;
  } catch { return null; }
}
function cleanCoverage(value) {
  if (!value || typeof value !== 'object') return {};
  const result = {};
  for (const key of ['first_event_at', 'last_event_at', 'last_rollup_at']) {
    if (value[key] === null) result[key] = null;
    else if (typeof value[key] === 'string' && value[key].length <= 40 && Number.isFinite(Date.parse(value[key]))) result[key] = value[key];
  }
  for (const key of ['retention_days', 'aggregate_retention_days']) {
    if (Number.isInteger(value[key]) && value[key] > 0 && value[key] <= 3650) result[key] = value[key];
  }
  if (value.source === 'first_party') result.source = value.source;
  return result;
}
function cleanRows(section, rows) {
  if (!Array.isArray(rows) || rows.length > 501) throw Error('invalid_report');
  return rows.slice(0, 500).map(row => {
    if (!row || typeof row !== 'object' || Array.isArray(row)) throw Error('invalid_report');
    return Object.fromEntries(sectionDefinitions[section].keys.map(key => {
      const value = row[key];
      if (value === null && key !== 'day' && key !== 'page') return [key, null];
      if (numbers.has(key)) {
        if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) throw Error('invalid_report');
      } else if (typeof value !== 'string' || value.length > 180) throw Error('invalid_report');
      if (key === 'day' && !validDate(value)) throw Error('invalid_report');
      if (['grid_x', 'grid_y'].includes(key) && (!Number.isInteger(value) || value > 9)) throw Error('invalid_report');
      return [key, value];
    }));
  });
}
async function productionToken() {
  const { getVercelOidcToken } = await import('@vercel/oidc');
  return getVercelOidcToken();
}
export function firstPartySource(env, fetcher = fetch, tokenProvider = productionToken, { timeoutMs = 8000 } = {}) {
  const base = apiBase(env.FIRST_PARTY_API_URL);
  return async (from, to, section, site = 'www') => {
    if (!Object.hasOwn(siteNames,site)) throw Error('invalid_site');
    if (!validRange(from, to) || !Object.hasOwn(sectionDefinitions, section)) throw Error('invalid_filter');
    if (env.VERCEL_ENV !== 'production' || !base) return { state: '未設定唯讀來源', rows: [], coverage: {} };
    const controller = new AbortController();
    const work = async () => {
      let token;
      try { token = await tokenProvider(); } catch { return { state: '身分驗證未完成', rows: [], coverage: {} }; }
      if (controller.signal.aborted) throw Error('aborted');
      if (typeof token !== 'string' || !token) return { state: '身分驗證未完成', rows: [], coverage: {} };
      const url = base + '/report?' + new URLSearchParams({ from, to, section, ...(site === 'www' ? {} : {site}) });
      const response = await fetcher(url, {
        headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
        signal: controller.signal, cache: 'no-store', redirect: 'error',
      });
      if (!response.ok) return { state: response.status === 401 || response.status === 403 ? '授權失敗' : response.status === 429 ? '查詢頻率超過限制' : '查詢失敗', rows: [], coverage: {} };
      const body = await response.json();
      if ((site !== 'www' || body.site) && body.site !== site + '.rinancommons.com') return {state:'網站來源不符', rows:[], coverage:{}};
      if (!successStates.has(body.state)) return { state: '回傳格式無效', rows: [], coverage: {} };
      try {
        const rows = cleanRows(section, body.rows);
        return { state: rows.length ? '已取得' : '期間無回傳事件', rows, truncated: body.truncated === true || body.rows.length > 500, coverage: cleanCoverage(body.coverage) };
      } catch { return { state: '回傳格式無效', rows: [], coverage: {} }; }
    };
    try { return await withDeadline(work(), timeoutMs, 'first_party_timeout'); }
    catch { return { state: '查詢逾時或失敗', rows: [], coverage: {} }; }
    finally { controller.abort(); }
  };
}

// Public readiness contains no analytics data. Coalesce checks to bound anonymous polling.
export function firstPartyReadiness(read, clock = () => Date.now()) {
  let cached = null, expires = 0, pending = null;
  return () => {
    if (cached && clock() < expires) return Promise.resolve(cached);
    if (pending) return pending;
    pending = (async () => {
      const day = taipeiDate(new Date(clock()));
      let ok = false;
      try { ok = sourceAvailable(await read(day, day, 'quality')); } catch { /* fixed unavailable status */ }
      cached = { ok, service: 'first-party-analytics' };
      expires = clock() + (ok ? 60000 : 5000);
      return cached;
    })().finally(() => { pending = null; });
    return pending;
  };
}

// The current report stays fresh; historical comparison queries share a short server cache.
export function firstPartyReportSource(read, clock = () => Date.now()) {
  const cache = new Map(), inflight = new Map();
  const safeRead = (from, to, section, site) => Promise.resolve().then(() => read(from, to, section, site))
    .catch(() => ({ state: '查詢逾時或失敗', rows: [], coverage: {} }));
  const priorRead = (from, to, section, site) => {
    const key = [from, to, section, site].join(':');
    const entry = cache.get(key);
    if (entry && clock() < entry.expires) return Promise.resolve(entry.result);
    if (inflight.has(key)) return inflight.get(key);
    const promise = safeRead(from, to, section, site).then(result => {
      if (sourceAvailable(result)) {
        cache.delete(key);
        cache.set(key, { result, expires: clock() + 60000 });
        while (cache.size > 32) cache.delete(cache.keys().next().value);
      }
      return result;
    }).finally(() => inflight.delete(key));
    inflight.set(key, promise);
    return promise;
  };
  return async filter => {
    const previous = filter.compare ? previousRange(filter) : null;
    const [result, priorResult] = await Promise.all([
      safeRead(filter.from, filter.to, filter.section, filter.site),
      previous ? priorRead(previous.from, previous.to, filter.section, filter.site) : null,
    ]);
    return { result, prior: previous ? { ...previous, result: priorResult } : null };
  };
}
