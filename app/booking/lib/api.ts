// 預約系統的資料存取：Supabase PostgREST RPC 與 Auth，全部用 fetch，不增加套件依賴。
// publishable key 本來就公開在前端；所有資料表都藏在私有 schema，只能透過有權限檢查的 booking_* 函式存取。
export const SUPABASE_URL = process.env.NEXT_PUBLIC_BOOKING_SUPABASE_URL || 'https://oikecalsogotyqtbivhw.supabase.co';
export const SUPABASE_KEY = process.env.NEXT_PUBLIC_BOOKING_SUPABASE_KEY || 'sb_publishable_XkT2ZydYy0XZlNry4s1h4g_1DxCGdDk';
export const FUNCTION_URL = `${SUPABASE_URL}/functions/v1/rinan-booking`;

/** 空間細節（資料庫 rinan_booking.spaces.details）：平常座位、加椅子的說明、設備、實景照片 */
export type SpaceDetails = { seats?: number; seats_text?: string; extra_text?: string; gear?: string[]; photos?: { src: string; alt: string }[] };
export type Space = { id: string; name: string; short_name: string; description: string; capacity: number; details?: SpaceDetails };
export type Hours = { weekday: number; opens: string; closes: string };
export type BookingConfig = {
  now: string;
  timezone: string;
  slot_minutes: number;
  min_notice_hours: number;
  max_days_ahead: number;
  max_slots_per_request: number;
  categories: string[];
  regular_hours: Hours[];
  contact_email: string;
  location: string;
  spaces: Space[];
  hours: Hours[];
};
export type CalendarEvent = { space_id: string; starts_at: string; ends_at: string; state: 'booked' | 'pending'; title: string | null };
export type SlotOut = { space_id: string; space: string; starts_at: string; ends_at: string; active: boolean };
export type Notification = { id: number; kind: string; status: string; attempts: number; last_error: string | null; recipient: string | null; created_at: string; sent_at: string | null };
export type BookingStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';
export type Booking = {
  code: string;
  status: BookingStatus;
  source: 'public' | 'admin';
  title: string;
  category: string;
  attendees: number;
  contact_name: string;
  public_title: boolean;
  decision_note: string;
  created_at: string;
  decided_at: string | null;
  cancelled_at: string | null;
  slots: SlotOut[];
  id?: string;
  phone?: string;
  email?: string;
  organization?: string;
  notes?: string;
  nl_input?: string;
  cancel_reason?: string;
  decided_by?: string | null;
  updated_at?: string;
  notifications?: Notification[];
};
export type SlotIn = { space_id: string; date: string; start: string; end: string };

export const STATUS_LABEL: Record<BookingStatus, string> = { pending: '審核中', approved: '已核准', rejected: '未核准', cancelled: '已取消' };

export class BookingError extends Error {
  status: number;
  constructor(message: string, status = 0) {
    super(message);
    this.status = status;
  }
}

function friendly(message: string, status: number) {
  if (/JWT expired|invalid JWT|jwt/i.test(message)) return '登入已過期，請重新登入。';
  if (status === 0) return '連線失敗，請確認網路後再試一次。';
  return message;
}

export async function rpc<T>(name: string, args: Record<string, unknown> = {}, token?: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(args),
    });
  } catch {
    throw new BookingError(friendly('', 0), 0);
  }
  const text = await res.text();
  let data: unknown = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) {
    const message = (data as { message?: string } | null)?.message ?? `伺服器回應 ${res.status}`;
    throw new BookingError(friendly(message, res.status), res.status);
  }
  return data as T;
}

export async function callFunction<T>(body: Record<string, unknown>, token?: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(FUNCTION_URL, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY, ...(token ? {Authorization: `Bearer ${token}`} : {}) }, body: JSON.stringify(body) });
  } catch {
    throw new BookingError(friendly('', 0), 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.ok === false) throw new BookingError(data.error ?? `伺服器回應 ${res.status}`, res.status);
  return data as T;
}

// ── 管理者登入 ───────────────────────────────────────────────────────────
export type Session = { access_token: string; refresh_token: string; expires_at: number; email: string };
const SESSION_KEY = 'rinan-booking-admin-session';

async function authRequest(grant: 'password' | 'refresh_token', body: Record<string, string>): Promise<Session> {
  let res: Response;
  try {
    res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=${grant}`, {
      method: 'POST',
      headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new BookingError('連線失敗，請確認網路後再試一次。');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = String(data.error_description ?? data.msg ?? data.message ?? '');
    throw new BookingError(/invalid/i.test(msg) ? '帳號或密碼不正確。' : msg || '登入失敗。', res.status);
  }
  return {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: Date.now() + Number(data.expires_in ?? 3600) * 1000,
    email: data.user?.email ?? body.email ?? '',
  };
}

export const signIn = (email: string, password: string) => authRequest('password', { email, password });
export const refreshSession = (s: Session) => authRequest('refresh_token', { refresh_token: s.refresh_token }).then(n => ({ ...n, email: n.email || s.email }));

export async function signOut(s: Session | null) {
  if (!s) return;
  try {
    await fetch(`${SUPABASE_URL}/auth/v1/logout`, { method: 'POST', headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${s.access_token}` } });
  } catch {
    // 登出失敗不影響本機清除
  }
}

export function loadSession(): Session | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}
export function saveSession(s: Session | null) {
  try {
    if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    // 無痕模式等情況無法儲存，僅影響重新整理後需再登入
  }
}


// TOTP MFA via the same existing GoTrue REST API; no new dependency or auth account.
export type MfaFactor = { id: string; factor_type: string; status: string; friendly_name?: string };
export type MfaEnrollment = { id: string; totp: {qr_code: string; secret: string; uri: string} };
export type MfaState = {is_admin:boolean; enrolled:boolean; aal:string};
async function mfaRequest<T>(s:Session,path:string,method='GET',body?:Record<string,string>):Promise<T> {
  const res=await fetch(`${SUPABASE_URL}/auth/v1/${path}`,{method,headers:{apikey:SUPABASE_KEY,Authorization:`Bearer ${s.access_token}`,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
  const data=await res.json().catch(()=>({}));
  if (!res.ok) throw new BookingError(String(data.msg??data.message??'雙因素驗證失敗，請稍後再試。'),res.status);
  return data as T;
}
export const mfaFactors=async(s:Session)=>(await mfaRequest<{factors?:MfaFactor[]}>(s,'user')).factors??[];
export const mfaEnroll=(s:Session)=>mfaRequest<MfaEnrollment>(s,'factors','POST',{factor_type:'totp',friendly_name:'Rinan booking '+Date.now(),issuer:'日南稻站'});
export const mfaAbandon=(s:Session,id:string)=>mfaRequest(s,'factors/'+encodeURIComponent(id),'DELETE');
export async function mfaVerify(s:Session,factorId:string,code:string):Promise<Session> {
  const path='factors/'+encodeURIComponent(factorId);
  const challenge=await mfaRequest<{id:string}>(s,path+'/challenge','POST',{});
  const data=await mfaRequest<{access_token:string;refresh_token:string;expires_in:number;user?:{email:string}}>(s,path+'/verify','POST',{challenge_id:challenge.id,code});
  if (!data.access_token||!data.refresh_token) throw new BookingError('驗證回應不完整，請重新登入。');
  return {access_token:data.access_token,refresh_token:data.refresh_token,expires_at:Date.now()+Number(data.expires_in??3600)*1000,email:data.user?.email??s.email};
}
