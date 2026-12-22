// 日南稻站 數據牆後台（www.rinancommons.com/admin）的唯一後端。
// 登入用 Supabase Auth（Email＋密碼）；權限放在私有 schema rinan_admin，前端讀不到資料表，全部經過這支函式檢查。
// 角色：admin 可加人、改權限與設定；editor 可改自己看得到的牆的資料；viewer 只能看。walls 為 null 表示全部 12 面牆。
// 即時資料（W07 田與溪、徽章領取、周邊銷售、贊助金額）由 Google 試算表的 Apps Script 資料接口提供，接口本身已去除個人資料。
// 資安：一律要求兩步驟驗證（TOTP，登入權杖需為 aal2）、Email 已驗證、名單內且啟用；成員第一次加入時會重設密碼、登出所有裝置並清掉既有的驗證器，
// 避免有人先用別人的 Email 註冊帳號再被加進名單。帳號密碼與金鑰都不放在程式碼或 GitHub 上。
import { createClient } from 'npm:@supabase/supabase-js@2.49.4';
import postgres from 'npm:postgres@3.4.5';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const DB_URL = Deno.env.get('SUPABASE_DB_URL')!;
const ORIGINS = new Set([
  'https://www.rinancommons.com',
  'https://rinancommons.com',
  'https://rinan-commons.vercel.app',
  'http://localhost:3000',
  'http://localhost:5173',
]);

const sql = postgres(DB_URL, { max: 2, prepare: false, idle_timeout: 20 });
const auth = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

type Role = 'admin' | 'editor' | 'viewer';
type Member = { email: string; display_name: string; role: Role; walls: number[] | null; active: boolean };
const ALL_WALLS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const ROLE_LABEL: Record<Role, string> = { admin: '管理者', editor: '編輯者', viewer: '檢視者' };
// 即時資料各屬於哪一面牆
const LIVE_WALL: Record<string, number> = { field_sheet: 7, badge_live: 3, sales_live: 11, sponsor_live: 11 };

// 工作表「數據牆輸出」：每一組資料屬於哪一面牆；0 表示逐列判斷
const SHEET_WALL: Record<string, number> = { metrics: 0, walls: 0, ledger: 0, open_items: 0, events: 2, transit: 5, places: 6, lodging: 6, history: 8, passport: 9, stamps: 9, finance: 11, visit_mix: 1 };
const LEDGER_COOP = new Set(['合作資料庫筆數', '已有合作', '邀約中', '接觸過', '候選與規劃']);

function sheetRowWalls(set: string, r: Record<string, unknown>): number[] {
  if (set === 'ledger') return [LEDGER_COOP.has(String(r.key)) ? 9 : 11];
  if (set === 'open_items') return (String(r.affects ?? '').match(/\d+/g) ?? []).map(Number);
  return [Number(r.wall)];
}

// 資料庫彙總：植生牆互動、植栽株數、兌換看板號碼。只取總數，不讀個人資料
async function stationTotals() {
  return await sql`
    select (coalesce((select sum(visit_count) from public.line_users), 0) + (select count(*) from public.kiosk_sessions))::int as plant_total,
           (select count(*) from public.plantings where status = 'approved')::int as plantings,
           (select count(*) from public.plantings where status = 'approved' and created_at >= date_trunc('month', now() at time zone 'Asia/Taipei') at time zone 'Asia/Taipei')::int as plantings_month,
           (select current_no from public.ticket_counter where id = 1) as ticket_no,
           to_char(now() at time zone 'Asia/Taipei', 'YYYY-MM-DD') as as_of`;
}

class HttpError extends Error {
  status: number;
  code: string;
  constructor(status: number, message: string, code = '') { super(message); this.status = status; this.code = code; }
}

function claims(token: string): Record<string, unknown> {
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(part + '='.repeat((4 - (part.length % 4)) % 4)));
  } catch {
    return {};
  }
}

function cors(req: Request) {
  const origin = req.headers.get('origin') ?? '';
  const ok = ORIGINS.has(origin) || /^https:\/\/rinan-commons-[a-z0-9-]+-jimmy10107s-projects\.vercel\.app$/.test(origin);
  return {
    'Access-Control-Allow-Origin': ok ? origin : 'https://www.rinancommons.com',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Max-Age': '600',
    Vary: 'Origin',
  };
}

function reply(req: Request, status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors(req), 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

const wallsOf = (m: Member) => (m.walls && m.walls.length ? m.walls.map(Number) : ALL_WALLS);
const canSee = (m: Member, wall: number) => wallsOf(m).includes(wall);

async function audit(actor: string, action: string, target: string | null, detail: unknown = null) {
  try {
    await sql`insert into rinan_admin.audit (actor, action, target, detail) values (${actor}, ${action}, ${target}, ${detail === null ? null : sql.json(detail as never)})`;
  } catch (e) {
    console.error('audit failed', e);
  }
}

async function currentMember(req: Request): Promise<Member> {
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token) throw new HttpError(401, '請先登入。');
  // getUser 會向 Auth 伺服器驗證權杖（簽章、期限、是否已登出），通過後才讀權杖內容
  const { data, error } = await auth.auth.getUser(token);
  const user = data?.user;
  const email = user?.email?.toLowerCase();
  if (error || !user || !email) throw new HttpError(401, '登入已過期，請重新登入。');
  if (!user.email_confirmed_at) throw new HttpError(403, '這個帳號的 Email 還沒有驗證。');
  const rows = await sql<Member[]>`select email, display_name, role, walls, active from rinan_admin.members where email = ${email}`;
  const m = rows[0];
  if (!m || !m.active) throw new HttpError(403, `${email} 沒有數據牆的權限，請向管理者申請。`);
  if (claims(token).aal !== 'aal2') {
    const enrolled = (user.factors ?? []).some(f => f.factor_type === 'totp' && f.status === 'verified');
    throw new HttpError(403, enrolled ? '請輸入驗證器 App 上的 6 位數驗證碼。' : '第一次登入請先設定兩步驟驗證。', enrolled ? 'mfa_verify' : 'mfa_enroll');
  }
  return { ...m, walls: m.walls ? m.walls.map(Number) : null };
}

// ── 即時資料：Apps Script 資料接口，60 秒快取 ───────────────────────────
let liveCache: { at: number; body: Record<string, unknown> } | null = null;

async function setting(key: string) {
  const rows = await sql<{ value: string }[]>`select value from rinan_admin.settings where key = ${key}`;
  return rows[0]?.value ?? '';
}

async function readLive(force = false): Promise<Record<string, unknown>> {
  if (!force && liveCache && Date.now() - liveCache.at < 60_000) return liveCache.body;
  const url = await setting('sheets_url');
  const key = await setting('sheets_key');
  if (!url) return { error: '試算表資料接口還沒設定，請管理者在「設定」貼上 Apps Script 網址。' };
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' || !/^script\.google(usercontent)?\.com$/.test(u.hostname)) throw new Error('bad host');
    u.searchParams.set('key', key);
    const res = await fetch(u, { redirect: 'follow', signal: AbortSignal.timeout(25_000) });
    const text = await res.text();
    let body: Record<string, unknown>;
    try { body = JSON.parse(text); } catch { throw new Error(`接口回傳的不是資料（HTTP ${res.status}），請確認部署設定為「任何人」都可存取`); }
    if (!res.ok || body.ok === false) throw new Error(String(body.error ?? `HTTP ${res.status}`));
    liveCache = { at: Date.now(), body };
    return body;
  } catch (e) {
    const msg = e instanceof Error && e.message !== 'bad host' ? e.message : '資料接口網址不是 Apps Script 網址';
    if (liveCache) return { ...liveCache.body, stale: true, error: msg };
    return { error: msg };
  }
}

// ── 動作 ───────────────────────────────────────────────────────────────
async function loadData(m: Member) {
  const sets = await sql<{ id: string; wall: number; title: string; rows: Record<string, unknown>[]; updated_at: string; updated_by: string | null }[]>`
    select id, wall, title, rows, updated_at, updated_by from rinan_admin.datasets order by id`;
  const datasets: Record<string, unknown[]> = {};
  const meta: Record<string, unknown> = {};
  for (const d of sets) {
    let rows = d.rows;
    if (d.id === 'walls') rows = rows.filter(r => canSee(m, Number(r.wall)));
    else if (d.wall === 0) rows = rows.filter(r => canSee(m, Number(r.wall)));
    else if (!canSee(m, d.wall)) continue;
    datasets[d.id] = rows;
    meta[d.id] = { title: d.title, wall: d.wall, updated_at: d.updated_at, updated_by: d.updated_by };
  }
  const needLive = true;
  const live = needLive ? await readLive() : {};
  const liveOut: Record<string, unknown> = {};
  for (const [id, wall] of Object.entries(LIVE_WALL)) {
    if (!canSee(m, wall)) continue;
    const v = (live as Record<string, unknown>)[id];
    liveOut[id] = Array.isArray(v) ? v : null;
  }
  // 牆 2：場地預約的公開行事曆（只有日期、時段、空間、狀態，名稱要借用者同意公開；與 /booking 同一個函式）
  if (canSee(m, 2)) {
    try {
      liveOut.booking_cal = await sql`
        with b as (select (date_trunc('month', now() at time zone 'Asia/Taipei') - interval '2 month')::date as d0),
        x as (select jsonb_array_elements(public.booking_calendar(b.d0, b.d0 + 100) || public.booking_calendar(b.d0 + 101, b.d0 + 200)) as x from b)
        select to_char((x->>'starts_at')::timestamptz at time zone 'Asia/Taipei', 'YYYY-MM-DD') as date,
               to_char((x->>'starts_at')::timestamptz at time zone 'Asia/Taipei', 'HH24:MI') as start_time,
               to_char((x->>'ends_at')::timestamptz at time zone 'Asia/Taipei', 'HH24:MI') as end_time,
               coalesce(s.short_name, x->>'space_id') as space,
               case x->>'state' when 'booked' then '已借出' else '審核中' end as state,
               coalesce(x->>'title', '') as title
        from x left join rinan_booking.spaces s on s.id = x->>'space_id' order by 1, 2, 4`;
    } catch (e) {
      console.error('booking calendar failed', e);
      liveOut.booking_cal = null;
    }
  }
  // 工作表內容依牆別權限過濾；「全部」的待決定事項只有看得到全部牆的人才看得到
  const sheet = (live as Record<string, unknown>).wall_sheet as Record<string, Record<string, unknown>[]> | null | undefined;
  if (sheet && typeof sheet === 'object') {
    for (const [set, wall] of Object.entries(SHEET_WALL)) {
      const rows = sheet[set];
      if (!Array.isArray(rows) || (wall && !canSee(m, wall))) continue;
      const seen = wall ? rows : rows.filter(r => {
        const ws = sheetRowWalls(set, r);
        return ws.length ? ws.some(w => canSee(m, w)) : wallsOf(m).length === ALL_WALLS.length;
      });
      if (seen.length) liveOut[['ledger', 'stamps', 'lodging'].includes(set) ? set : `${set}_now`] = seen;
    }
  }
  if ([1, 3, 4].some(w => canSee(m, w))) {
    try {
      liveOut.station_live = await stationTotals();
    } catch (e) {
      console.error('station totals failed', e);
      liveOut.station_live = null;
    }
  }
  return {
    me: { email: m.email, display_name: m.display_name, role: m.role, walls: wallsOf(m) },
    datasets, meta, live: liveOut,
    live_error: needLive ? (live.error ?? null) : null,
    live_at: needLive ? (live.generated_at ?? null) : null,
    fetched_at: new Date().toISOString(),
  };
}

function cleanRows(rows: unknown): Record<string, string | number | boolean | null>[] {
  if (!Array.isArray(rows) || rows.length > 500) throw new HttpError(400, '資料格式不對（最多 500 列）。');
  return rows.map(r => {
    if (!r || typeof r !== 'object' || Array.isArray(r)) throw new HttpError(400, '每一列都要是一筆資料。');
    const out: Record<string, string | number | boolean | null> = {};
    for (const [k, v] of Object.entries(r as Record<string, unknown>)) {
      if (!/^[a-z_][a-z0-9_]{0,40}$/.test(k)) throw new HttpError(400, `欄位名稱「${k}」不能用。`);
      if (v === null || typeof v === 'number' || typeof v === 'boolean') out[k] = v as never;
      else if (typeof v === 'string') out[k] = v.slice(0, 500);
      else throw new HttpError(400, `欄位「${k}」只能放文字或數字。`);
    }
    return out;
  });
}

async function saveDataset(m: Member, body: Record<string, unknown>) {
  if (m.role === 'viewer') throw new HttpError(403, '檢視者不能改資料。');
  const id = String(body.id ?? '');
  const found = await sql<{ wall: number; rows: Record<string, unknown>[]; updated_at: string }[]>`select wall, rows, updated_at from rinan_admin.datasets where id = ${id}`;
  if (!found[0]) throw new HttpError(404, '找不到這份資料。');
  const d = found[0];
  if (body.base_updated_at && String(body.base_updated_at) !== new Date(d.updated_at).toISOString()) {
    throw new HttpError(409, '這份資料剛被別人改過，請重新整理後再改。');
  }
  const incoming = cleanRows(body.rows);
  let next: Record<string, unknown>[];
  if (id === 'walls' || d.wall === 0) {
    // 依列分牆：只能動自己看得到的牆的列；其他列原樣保留
    for (const r of incoming) {
      const w = Number(r.wall);
      if (!ALL_WALLS.includes(w)) throw new HttpError(400, '每一列的牆號要是 1 到 12。');
      if (!canSee(m, w)) throw new HttpError(403, `你沒有牆 ${w} 的權限。`);
    }
    if (id === 'walls') {
      const seen = new Set(incoming.map(r => Number(r.wall)));
      if (seen.size !== incoming.length) throw new HttpError(400, '牆清單每面牆只能有一列。');
    }
    next = [...d.rows.filter(r => !canSee(m, Number(r.wall))), ...incoming];
    if (id === 'walls') next.sort((a, b) => Number(a.wall) - Number(b.wall));
  } else {
    if (!canSee(m, d.wall)) throw new HttpError(403, `你沒有牆 ${d.wall} 的權限。`);
    next = incoming;
  }
  const saved = await sql<{ updated_at: string }[]>`
    update rinan_admin.datasets set rows = ${sql.json(next as never)}, updated_at = now(), updated_by = ${m.email}
    where id = ${id} returning updated_at`;
  await audit(m.email, 'dataset_save', id, { rows: incoming.length });
  return { id, updated_at: saved[0].updated_at };
}

function requireAdmin(m: Member) {
  if (m.role !== 'admin') throw new HttpError(403, '只有管理者可以做這件事。');
}

async function authUsers() {
  const map = new Map<string, { id: string; last_sign_in_at: string | null; mfa: boolean }>();
  for (let page = 1; page <= 10; page++) {
    const { data, error } = await auth.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new HttpError(500, '讀不到登入帳號清單。');
    for (const u of data.users) if (u.email) map.set(u.email.toLowerCase(), { id: u.id, last_sign_in_at: u.last_sign_in_at ?? null, mfa: (u.factors ?? []).some(f => f.factor_type === 'totp' && f.status === 'verified') });
    if (data.users.length < 200) break;
  }
  return map;
}

async function listMembers(m: Member) {
  requireAdmin(m);
  const rows = await sql<(Member & { updated_at: string; updated_by: string | null })[]>`
    select email, display_name, role, walls, active, updated_at, updated_by from rinan_admin.members order by role, email`;
  const users = await authUsers();
  const audits = await sql`select at, actor, action, target from rinan_admin.audit order by id desc limit 30`;
  const url = await setting('sheets_url');
  return {
    members: rows.map(r => ({ ...r, walls: r.walls ? r.walls.map(Number) : null, has_login: users.has(r.email), has_mfa: users.get(r.email)?.mfa ?? false, last_sign_in_at: users.get(r.email)?.last_sign_in_at ?? null })),
    audit: audits,
    settings: { sheets_url: url },
  };
}

// 登出這個帳號在所有裝置上的登入（含場地預約後台）
async function signOutEverywhere(userId: string) {
  await sql`delete from auth.sessions where user_id = ${userId}::uuid`;
}

async function clearFactors(userId: string) {
  const { data, error } = await auth.auth.admin.mfa.listFactors({ userId });
  if (error) throw new HttpError(500, '讀不到兩步驟驗證的設定。');
  for (const f of data?.factors ?? []) {
    const { error: e } = await auth.auth.admin.mfa.deleteFactor({ id: f.id, userId });
    if (e) throw new HttpError(500, '清除兩步驟驗證失敗。');
  }
}

function checkPassword(p: string) {
  if (p.length < 12) throw new HttpError(400, '密碼至少 12 個字。');
  if (!/[A-Za-z]/.test(p) || !/[0-9]/.test(p)) throw new HttpError(400, '密碼要同時有英文字母和數字。');
  if (p.length > 72) throw new HttpError(400, '密碼最多 72 個字。');
}

async function saveMember(m: Member, body: Record<string, unknown>) {
  requireAdmin(m);
  const email = String(body.email ?? '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'Email 格式不對。');
  const role = String(body.role ?? '') as Role;
  if (!ROLE_LABEL[role]) throw new HttpError(400, '請選擇角色。');
  let walls: number[] | null = null;
  if (Array.isArray(body.walls)) {
    walls = [...new Set(body.walls.map(Number))].filter(w => ALL_WALLS.includes(w)).sort((a, b) => a - b);
    if (!walls.length) throw new HttpError(400, '至少要勾一面牆，或選「全部的牆」。');
    if (walls.length === 12) walls = null;
  }
  const active = body.active !== false;
  const name = String(body.display_name ?? '').trim().slice(0, 40);
  const password = body.password ? String(body.password) : '';

  // 不能讓自己失去管理權，也不能讓系統沒有任何有效的管理者
  if (email === m.email && (role !== 'admin' || !active)) throw new HttpError(400, '不能拿掉自己的管理者權限；請另一位管理者幫你改。');

  const users = await authUsers();
  const existing = users.get(email);
  const already = (await sql`select 1 from rinan_admin.members where email = ${email}`).length > 0;
  // 第一次加入名單的既有帳號：必須重設密碼，並登出所有裝置、清掉別人可能先設好的驗證器
  if (existing && !already && !password) throw new HttpError(400, '這個 Email 已經有登入帳號；第一次加入數據牆時要設定一組新密碼，舊密碼與已登入的裝置都會失效。');
  if (!existing) {
    if (!password) throw new HttpError(400, '這個 Email 還沒有登入帳號，請設定一組初始密碼。');
    checkPassword(password);
    const { error } = await auth.auth.admin.createUser({ email, password, email_confirm: true });
    if (error) throw new HttpError(400, `建立登入帳號失敗：${error.message}`);
  } else if (password) {
    checkPassword(password);
    const { error } = await auth.auth.admin.updateUserById(existing.id, { password });
    if (error) throw new HttpError(400, `重設密碼失敗：${error.message}`);
    if (existing.id && email !== m.email) await signOutEverywhere(existing.id);
    if (!already) await clearFactors(existing.id);
  }
  if (existing && !active && email !== m.email) await signOutEverywhere(existing.id);

  await sql`
    insert into rinan_admin.members (email, display_name, role, walls, active, updated_by)
    values (${email}, ${name}, ${role}, ${walls === null ? null : sql.array(walls)}::smallint[], ${active}, ${m.email})
    on conflict (email) do update set display_name = excluded.display_name, role = excluded.role, walls = excluded.walls,
      active = excluded.active, updated_at = now(), updated_by = excluded.updated_by`;
  await audit(m.email, existing ? 'member_update' : 'member_create', email, { role, walls, active, password_set: !!password });
  return { email, created_login: !existing, password_set: !!password };
}

async function resetMfa(m: Member, body: Record<string, unknown>) {
  requireAdmin(m);
  const email = String(body.email ?? '').trim().toLowerCase();
  if (email === m.email) throw new HttpError(400, '不能重設自己的兩步驟驗證；請另一位管理者幫你重設。');
  if (!(await sql`select 1 from rinan_admin.members where email = ${email}`).length) throw new HttpError(404, '名單裡沒有這個人。');
  const u = (await authUsers()).get(email);
  if (!u) throw new HttpError(404, '這個人還沒有登入帳號。');
  await clearFactors(u.id);
  await signOutEverywhere(u.id);
  await audit(m.email, 'member_reset_mfa', email);
  return { email };
}

async function removeMember(m: Member, body: Record<string, unknown>) {
  requireAdmin(m);
  const email = String(body.email ?? '').trim().toLowerCase();
  if (email === m.email) throw new HttpError(400, '不能移除自己。');
  const del = await sql`delete from rinan_admin.members where email = ${email} returning email`;
  if (!del.length) throw new HttpError(404, '名單裡沒有這個人。');
  // 只移出數據牆名單；登入帳號保留，因為場地預約、借書後台可能共用同一個帳號。已登入的裝置一律登出
  const u = (await authUsers()).get(email);
  if (u) await signOutEverywhere(u.id);
  await audit(m.email, 'member_remove', email);
  return { email };
}

async function saveSettings(m: Member, body: Record<string, unknown>) {
  requireAdmin(m);
  const url = String(body.sheets_url ?? '').trim();
  if (url) {
    let u: URL;
    try { u = new URL(url); } catch { throw new HttpError(400, '網址格式不對。'); }
    if (u.protocol !== 'https:' || u.hostname !== 'script.google.com' || !/\/exec$/.test(u.pathname)) {
      throw new HttpError(400, '請貼 Apps Script「網頁應用程式」的網址，開頭是 https://script.google.com/，結尾是 /exec。');
    }
  }
  await sql`insert into rinan_admin.settings (key, value, updated_by) values ('sheets_url', ${url}, ${m.email})
    on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by`;
  liveCache = null;
  await audit(m.email, 'settings_save', 'sheets_url');
  const test = url ? await readLive(true) : { error: '已清除資料接口網址。' };
  return { ok_live: !test.error, error: test.error ?? null };
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(req) });
  if (req.method !== 'POST') return reply(req, 405, { ok: false, error: '只接受 POST。' });
  try {
    const body = await req.json().catch(() => ({})) as Record<string, unknown>;
    const m = await currentMember(req);
    switch (body.action) {
      case 'data': return reply(req, 200, { ok: true, ...(await loadData(m)) });
      case 'dataset_save': return reply(req, 200, { ok: true, ...(await saveDataset(m, body)) });
      case 'members': return reply(req, 200, { ok: true, ...(await listMembers(m)) });
      case 'member_save': return reply(req, 200, { ok: true, ...(await saveMember(m, body)) });
      case 'member_remove': return reply(req, 200, { ok: true, ...(await removeMember(m, body)) });
      case 'member_reset_mfa': return reply(req, 200, { ok: true, ...(await resetMfa(m, body)) });
      case 'settings_save': return reply(req, 200, { ok: true, ...(await saveSettings(m, body)) });
      default: return reply(req, 400, { ok: false, error: '不認得這個動作。' });
    }
  } catch (e) {
    if (e instanceof HttpError) return reply(req, e.status, { ok: false, error: e.message, code: e.code || undefined });
    console.error(e);
    return reply(req, 500, { ok: false, error: '伺服器出錯了，請稍後再試。' });
  }
});
