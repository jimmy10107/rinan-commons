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
  updated_at: string; updated_by: string | null; has_login: boolean; last_sign_in_at: string | null;
};
export type AuditRow = { at: string; actor: string; action: string; target: string | null };
export type MembersPayload = { members: Member[]; audit: AuditRow[]; settings: { sheets_url: string } };

export class AdminError extends Error {
  status: number;
  constructor(message: string, status = 0) { super(message); this.status = status; }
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
  if (!res.ok || data.ok === false) throw new AdminError(String(data.error ?? `伺服器回應 ${res.status}`), res.status);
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
