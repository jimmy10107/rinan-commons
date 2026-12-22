// 數據牆後台的資料存取：登入沿用場地預約後台的 Supabase Auth（同一組帳號、同一個登入狀態），
// 資料與權限全部經過 Edge Function rinan-admin。
import { SUPABASE_KEY, SUPABASE_URL } from '../booking/lib/api';

export const ADMIN_FUNCTION_URL = `${SUPABASE_URL}/functions/v1/rinan-admin`;

export type Role = 'admin' | 'editor' | 'viewer';
export type Row = Record<string, string | number | boolean | null>;
export type DatasetMeta = { title: string; wall: number; updated_at: string; updated_by: string | null };
export type Payload = {
  me: { email: string; display_name: string; role: Role; walls: number[] };
  datasets: Record<string, Row[]>;
  meta: Record<string, DatasetMeta>;
  live: Record<string, Row[] | null>;
  live_error: string | null;
  live_at: string | null;
  fetched_at: string;
};
export type Member = {
  email: string; display_name: string; role: Role; walls: number[] | null; active: boolean;
  updated_at: string; updated_by: string | null; has_login: boolean; has_mfa: boolean; last_sign_in_at: string | null;
};
export type AuditRow = { at: string; actor: string; action: string; target: string | null };
export type MembersPayload = { members: Member[]; audit: AuditRow[]; settings: { sheets_url: string } };

export class AdminError extends Error {
  status: number;
  code: string;
  constructor(message: string, status = 0, code = '') { super(message); this.status = status; this.code = code; }
}

export async function adminCall<T>(token: string, action: string, body: Record<string, unknown> = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(ADMIN_FUNCTION_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY, Authorization: `Bearer ${token}` },
      body: JSON.stringify({ ...body, action }),
    });
  } catch {
    throw new AdminError('連線失敗，請確認網路後再試一次。');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.ok === false) throw new AdminError(String(data.error ?? `伺服器回應 ${res.status}`), res.status, String(data.code ?? ''));
  return data as T;
}

export async function changePassword(token: string, password: string) {
  let res: Response;
  try {
    res = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY, Authorization: `Bearer ${token}` },
      body: JSON.stringify({ password }),
    });
  } catch {
    throw new AdminError('連線失敗，請確認網路後再試一次。');
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    const msg = String(data.msg ?? data.message ?? data.error_description ?? '');
    if (/different from the old/i.test(msg)) throw new AdminError('新密碼不能和舊密碼一樣。', res.status);
    if (/weak|short|at least/i.test(msg)) throw new AdminError('密碼太簡單，請換一組更長的。', res.status);
    throw new AdminError(msg || '改密碼失敗。', res.status);
  }
}

/** 密碼規則：至少 12 個字，同時有英文字母和數字（後端也會檢查） */
export function passwordProblem(p: string) {
  if (p.length < 12) return '密碼至少 12 個字。';
  if (!/[A-Za-z]/.test(p) || !/[0-9]/.test(p)) return '密碼要同時有英文字母和數字。';
  return '';
}

export const WALLS: [number, string][] = [
  [1, '累積人次'], [2, '開放與活動日曆'], [3, '徽章領取與特別居民'], [4, '植生牆與聲音'],
  [5, '日南怎麼來'], [6, '日南周邊與九里'], [7, '田與溪'], [8, '日南的來歷'],
  [9, '護照與合作節點'], [10, '青年與人才'], [11, '收入與經費'], [12, '資料健康'],
];
export const ROLE_LABEL: Record<Role, string> = { admin: '管理者', editor: '編輯者', viewer: '檢視者' };
export const ROLE_NOTE: Record<Role, string> = {
  admin: '看得到的牆都能看、能改資料，也能加人、改權限和設定',
  editor: '可以看，也可以改自己看得到的牆的資料',
  viewer: '只能看數據牆',
};

// ── 兩步驟驗證（TOTP，用 Google Authenticator、Microsoft Authenticator 等 App）────────────
type Factor = { id: string; factor_type: string; status: string; friendly_name?: string };
async function authFetch(token: string, path: string, init: RequestInit = {}) {
  let res: Response;
  try {
    res = await fetch(`${SUPABASE_URL}/auth/v1${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY, Authorization: `Bearer ${token}`, ...(init.headers ?? {}) },
    });
  } catch {
    throw new AdminError('連線失敗，請確認網路後再試一次。');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = String(data.msg ?? data.message ?? data.error_description ?? '');
    if (/invalid totp|invalid code|expired/i.test(msg)) throw new AdminError('驗證碼不對或已過期，請輸入 App 上最新的 6 位數。', res.status);
    if (/too many|rate limit/i.test(msg)) throw new AdminError('嘗試太多次，請稍等幾分鐘再試。', res.status);
    throw new AdminError(msg || `驗證失敗（${res.status}）`, res.status);
  }
  return data;
}

export async function mfaFactors(token: string): Promise<Factor[]> {
  const user = await authFetch(token, '/user');
  return Array.isArray(user.factors) ? user.factors : [];
}

/** 開始綁定驗證器：先清掉沒完成的綁定，再產生新的 QR code */
export async function mfaEnroll(token: string) {
  for (const f of await mfaFactors(token)) {
    if (f.status !== 'verified') await authFetch(token, `/factors/${f.id}`, { method: 'DELETE' });
  }
  const name = `數據牆後台 ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`;
  const data = await authFetch(token, '/factors', { method: 'POST', body: JSON.stringify({ factor_type: 'totp', friendly_name: name, issuer: '日南稻站' }) });
  return { id: String(data.id), qr: String(data.totp?.qr_code ?? ''), secret: String(data.totp?.secret ?? '') };
}

/** 用驗證碼完成驗證，回傳升級成兩步驟（aal2）的新登入權杖 */
export async function mfaVerify(token: string, factorId: string, code: string, email: string) {
  const ch = await authFetch(token, `/factors/${factorId}/challenge`, { method: 'POST', body: '{}' });
  const data = await authFetch(token, `/factors/${factorId}/verify`, { method: 'POST', body: JSON.stringify({ challenge_id: ch.id, code }) });
  if (!data.access_token) throw new AdminError('驗證沒有完成，請再試一次。');
  return {
    access_token: String(data.access_token),
    refresh_token: String(data.refresh_token),
    expires_at: Date.now() + Number(data.expires_in ?? 3600) * 1000,
    email: String(data.user?.email ?? email),
  };
}

/** 只在官網網域使用，GitHub Pages 備份站與被嵌入 iframe 時都不開放登入 */
export function allowedHost() {
  if (typeof window === 'undefined') return false;
  if (window.top !== window.self) return false;
  const h = window.location.hostname;
  return h === 'www.rinancommons.com' || h === 'rinancommons.com' || h === 'localhost' || h === '127.0.0.1'
    || /^rinan-commons(-[a-z0-9-]+)?\.vercel\.app$/.test(h);
}
