import { authorizeReport } from './auth.mjs';
import { report, validRange, sections, rollupAndRetain } from './reports.mjs';

export const VERSION = '2.0.1';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const code = /^[a-z0-9_-]{1,64}$/i;
const routes = new Set(["/lesson/TB-W1/", "/lesson/TB-W2/", "/lesson/TB-W3/", "/lesson/TB-W4/", "/lesson/TB-W5/", "/lesson/TB-W6/", "/lesson/LC01/", "/lesson/LC02/", "/lesson/LC03/", "/lesson/LC04/", "/lesson/LC05/", "/lesson/LC06/", "/lesson/LC07/", "/lesson/LC08/", "/lesson/LC09/", "/lesson/CAREER-01/", "/lesson/CAREER-02/", "/lesson/CAREER-03/", "/lesson/EXT-01/", "/lesson/EXT-02/", "/lesson/EXT-03/", "/lesson/CN-01/", "/lesson/CN-02/", "/lesson/CN-03/", "/lesson/CN-04/", "/lesson/CN-05/", "/lesson/CN-06/", "/lesson/CN-07/", "/lesson/CN-08/", "/lesson/CN-09/", "/lesson/CN-10/", "/lesson/CN-11/", "/lesson/CN-12/", "/lesson/CN-13/", "/lesson/CN-14/", "/lesson/CN-15/", "/lesson/CN-16/", "/lesson/PS-01/", "/lesson/PS-02/", "/lesson/PS-03/", "/lesson/PS-04/", "/lesson/PS-05/", "/lesson/HR-01/", "/lesson/HR-02/", "/lesson/HR-03/", "/lesson/NT-01/", "/lesson/NT-02/", "/lesson/NT-03/", "/lesson/NT-04/", "/lesson/NT-05/", "/lesson/NT-06/", "/lesson/DL-01/", "/lesson/DL-02/", "/lesson/DL-03/", "/lesson/DL-04/", "/lesson/LD-01/", "/lesson/LD-02/", "/lesson/LD-03/", "/lesson/LD-04/", "/lesson/LD-05/", "/lesson/LD-06/", "/lesson/LD-07/", "/lesson/LD-08/", "/lesson/CV-01/", "/lesson/CV-02/", "/lesson/CV-03/", "/lesson/CV-04/", "/lesson/SE-01/", "/lesson/PY-01/", "/lesson/PY-02/", "/lesson/PY-03/", "/lesson/PY-04/", "/lesson/PY-05/", "/lesson/DA-01/", "/lesson/DA-02/", "/lesson/DA-03/", "/lesson/DA-04/", "/lesson/RB-01/", "/lesson/PL-01/", "/lesson/PL-02/", "/lesson/PH-01/", "/lesson/PH-02/", "/lesson/PH-03/", "/lesson/PH-04/", "/lesson/AI-01/", "/case/rinan/", "/case/career/", "/case/song/", "/case/books/", "/case/salary/", "/case/data/",'/', '/brand-guide/', '/about/', '/visit/', '/explore/', '/maps/', '/stories/', '/plants/', '/books/', '/passport/', '/copyright/', '/motion2026/', '/motion2026/market/', '/walk/2026/', '/exhibition/to-and-from/', '/rinan-game/', '/rinan-talk/']);
const events = new Set(['page_view', 'engagement', 'scroll_depth', 'button_click', 'control_change', 'navigation_click', 'layer_toggle', 'village_select', 'map_interaction', 'search_submit', 'book_view', 'borrow_start', 'borrow_success', 'return_success', 'plant_stage', 'plant_success', 'stamp_success', 'registration_start', 'registration_success', 'download_click', 'video_progress', 'form_start', 'form_success', 'ui_error', 'outbound_click', 'section_view', 'feature_interaction', 'click_heat', 'performance', 'device_class']);
const actions = new Set(['book_open', 'book_borrow_open', 'book_filter', 'book_search', 'book_share', 'map_view', 'map_place', 'map_route', 'map_filter', 'map_search', 'map_toggle', 'plant_model', 'plant_stage', 'plant_mode', 'plant_controls', 'plant_model_ready', 'plant_download', 'event_tab', 'quiz_open', 'quiz_answer', 'quiz_complete', 'quiz_line_open', 'wall_mode', 'game_action', 'talk_navigation']);
const baseHeaders = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...baseHeaders, 'Content-Type': 'application/json; charset=utf-8' } });

export function normalizePage(page) {
  if (typeof page !== 'string' || page.length > 180 || !/^\/[a-z0-9_/-]*$/i.test(page)) return null;
  const path = page.endsWith('/') ? page : page + '/';
  return routes.has(path) || /^\/stories\/[a-z0-9-]{1,80}\/$/.test(path) || /^\/brand-guide\/lesson\/(0[1-9]|1[0-9]|2[0-4])\/$/.test(path) ? path : null;
}

export function sanitizeEvent(x) {
  if (!x || Array.isArray(x) || !uuid.test(x.id) || !uuid.test(x.session) || !events.has(x.event)) return null;
  const page = normalizePage(x.page), input = x.properties;
  if (!page || !input || Array.isArray(input) || !Number.isSafeInteger(input.sequence) || input.sequence < 1 || input.sequence > 100000) return null;
  const properties = { sequence: input.sequence };
  for (const k of ['target', 'layer', 'village', 'category', 'stage', 'result']) if (typeof input[k] === 'string' && code.test(input[k])) properties[k] = input[k];
  for (const k of ['surface', 'destination']) {
    const route = normalizePage(input[k]);
    if (route) properties[k] = route;
  }
  if (x.event === 'control_change') {
    if (['select', 'checkbox', 'radio', 'range'].includes(input.control_type)) properties.control_type = input.control_type;
    if (['checkbox', 'radio'].includes(properties.control_type) && typeof input.checked === 'boolean') properties.checked = input.checked;
    if (properties.control_type === 'range' && Number.isInteger(input.position) && input.position >= 0 && input.position <= 10) properties.position = input.position;
    if (!properties.control_type || !properties.target) return null;
  }
  if (actions.has(input.action)) properties.action = input.action;
  for (const k of ['grid_x', 'grid_y']) if (Number.isInteger(input[k]) && input[k] >= 0 && input[k] < 10) properties[k] = input[k];
  if (['small', 'medium', 'large'].includes(input.viewport)) properties.viewport = input.viewport;
  if (['fast', 'moderate', 'slow'].includes(input.load_band)) properties.load_band = input.load_band;
  if (['direct', 'search', 'social', 'referral', 'internal'].includes(input.source)) properties.source = input.source;
  if ([25, 50, 75, 90, 100].includes(input.depth)) properties.depth = input.depth;
  if (Number.isInteger(input.duration_ms) && input.duration_ms >= 0 && input.duration_ms <= 120000) properties.duration_ms = input.duration_ms;
  if (x.event === 'engagement' && properties.duration_ms === undefined) return null;
  if (x.event === 'scroll_depth' && properties.depth === undefined) return null;
  if (x.event === 'feature_interaction' && !properties.action) return null;
  if (x.event === 'device_class' && !properties.viewport) return null;
  if (x.event === 'performance' && !properties.load_band) return null;
  if (x.event === 'click_heat' && (properties.grid_x === undefined || properties.grid_y === undefined || !properties.viewport)) return null;
  return { id: x.id, session: x.session, event: x.event, page, properties };
}

async function readSmallJson(req) {
  if (Number(req.headers.get('Content-Length')) > 4096) throw Object.assign(new Error('too_large'), { status: 413 });
  const reader = req.body?.getReader();
  if (!reader) throw Object.assign(new Error('empty_body'), { status: 400 });
  const chunks = [];
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > 4096) { await reader.cancel(); throw Object.assign(new Error('too_large'), { status: 413 }); }
    chunks.push(value);
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const c of chunks) { bytes.set(c, offset); offset += c.length; }
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
}

export function createWorker({ authorize = authorizeReport, now = () => new Date() } = {}) {
  return {
    async fetch(req, env) {
      const url = new URL(req.url);
      if (url.pathname === '/health' && req.method === 'GET') {
        try {
          const result = await env.DB.prepare("SELECT count(*) AS ready FROM sqlite_master WHERE type='table' AND name IN ('events','daily_rollups','rollup_days','analytics_state')").first();
          if (result?.ready !== 4 || !env.EVENT_LIMITER || !env.SITE_LIMITER || !env.REPORT_LIMITER) throw new Error('not_ready');
          return json({ ok: true, version: VERSION, release: /^[a-f0-9]{40}$/.test(env.RELEASE || '') ? env.RELEASE : null });
        } catch { return json({ ok: false, version: VERSION }, 503); }
      }
      if (url.pathname === '/report') {
        if (req.method !== 'GET') return json({ error: 'method_not_allowed' }, 405);
        if (!await authorize(req, env)) return json({ error: 'unauthorized' }, 401);
        try {
          if (!(await env.REPORT_LIMITER.limit({ key: 'dashboard-production' })).success) return json({ error: 'rate_limited' }, 429);
          const from = url.searchParams.get('from'), to = url.searchParams.get('to'), section = url.searchParams.get('section');
          const today = new Date(now().getTime() + 8 * 3600000).toISOString().slice(0, 10);
          if (!validRange(from, to) || to > today || !sections.includes(section)) return json({ error: 'invalid_filter' }, 400);
          const site = url.searchParams.get('site') ?? 'www';
          if (url.searchParams.getAll('site').length > 1 || !['www','train','speaker'].includes(site)) return json({ error: 'invalid_site' }, 400);
          return json(await report(env.DB, from, to, section, site + '.rinancommons.com'));
        } catch { return json({ error: 'source_unavailable' }, 503); }
      }
      if (url.pathname !== '/events') return json({ error: 'not_found' }, 404);
      const origin = req.headers.get('Origin') || '';
      const allowed = (env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim());
      if (!origin || !allowed.includes(origin)) return json({ error: 'origin_not_allowed' }, 403);
      const headers = { ...baseHeaders, 'Access-Control-Allow-Origin': origin, Vary: 'Origin', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '600' };
      const reply = status => new Response(null, { status, headers: status === 429 ? { ...headers, 'Retry-After': '60' } : headers });
      if (req.method === 'OPTIONS') return reply(204);
      if (req.method !== 'POST') return reply(405);
      if (req.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json') return reply(415);
      if (req.headers.get('Sec-GPC') === '1' || req.headers.get('DNT') === '1') return reply(204);
      try {
        if (!(await env.SITE_LIMITER.limit({ key: origin })).success) return reply(429);
        const event = sanitizeEvent(await readSmallJson(req));
        if (!event) return reply(400);
        if (!(await env.EVENT_LIMITER.limit({ key: origin + ':' + event.session })).success) return reply(429);
        const result = await env.DB.prepare('INSERT OR IGNORE INTO events (id,session,event,site,page,properties,received_at) VALUES (?,?,?,?,?,?,?)')
          .bind(event.id, event.session, event.event, new URL(origin).hostname, event.page, JSON.stringify(event.properties), now().toISOString()).run();
        if (result?.success === false) return reply(503);
        return reply(204);
      } catch (error) {
        return reply(error.status === 413 ? 413 : error instanceof SyntaxError || error instanceof TypeError && /encoded data/.test(error.message) ? 400 : 503);
      }
    },
    async scheduled(controller, env, ctx) { ctx.waitUntil(rollupAndRetain(env.DB, now())); },
  };
}
export default createWorker();
