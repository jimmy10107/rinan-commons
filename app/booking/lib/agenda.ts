// 公開「場地行事曆」的整理邏輯：把 booking_calendar 回傳的時段，整理成給人看的一列一列。
// 只用到時間、空間、狀態和活動名稱；這個檔案不 import 其他執行期模組，方便 node --test 直接測試。
import type { CalendarEvent } from './api';

export type AgendaState = 'booked' | 'pending';
export type AgendaItem = {
  key: string;
  date: string;
  from: number;
  to: number;
  spaceIds: string[];
  state: AgendaState;
  /** 核准且公開的活動才有名稱；審核中一律不給名稱 */
  title: string | null;
};

const TAIPEI_MS = 8 * 3600_000; // 臺灣沒有日光節約時間，和 time.ts 的 TZ_OFFSET_MS 相同
const pad2 = (n: number) => String(n).padStart(2, '0');

/** ISO 時間 → 臺灣日期與分鐘數；結束時間剛好是午夜時算前一天的 24:00 */
function local(iso: string, isEnd = false) {
  let ms = new Date(iso).getTime() + TAIPEI_MS;
  const t = new Date(ms);
  const midnight = t.getUTCHours() === 0 && t.getUTCMinutes() === 0;
  if (isEnd && midnight) ms -= 60_000;
  const d = new Date(ms);
  const date = `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
  return { date, minutes: isEnd && midnight ? 24 * 60 : d.getUTCHours() * 60 + d.getUTCMinutes() };
}

/**
 * 依日期與時間排好的行事曆列。同一段時間、同一個狀態與名稱的多個空間（包場）併成一列。
 * spaceIds 有給時只留和這些空間有關的列；order 是空間的顯示順序。
 */
export function agenda(events: CalendarEvent[], opts: { order: string[]; spaceIds?: string[]; date?: string }): AgendaItem[] {
  const rank = (id: string) => { const i = opts.order.indexOf(id); return i < 0 ? 99 : i; };
  const map = new Map<string, AgendaItem>();
  for (const e of events) {
    if (!e || (opts.spaceIds && !opts.spaceIds.includes(e.space_id))) continue;
    const a = local(e.starts_at), b = local(e.ends_at, true);
    if (opts.date && a.date !== opts.date) continue;
    const to = b.date === a.date ? b.minutes : 24 * 60;
    const title = e.state === 'booked' && e.title ? e.title.trim() || null : null;
    const key = `${a.date}|${a.minutes}|${to}|${e.state}|${title ?? ''}`;
    const hit = map.get(key);
    if (hit) { if (!hit.spaceIds.includes(e.space_id)) hit.spaceIds.push(e.space_id); }
    else map.set(key, { key, date: a.date, from: a.minutes, to, spaceIds: [e.space_id], state: e.state, title });
  }
  return [...map.values()]
    .map(x => ({ ...x, spaceIds: [...x.spaceIds].sort((p, q) => rank(p) - rank(q)) }))
    .sort((x, y) => x.date.localeCompare(y.date) || x.from - y.from || rank(x.spaceIds[0]) - rank(y.spaceIds[0]) || x.state.localeCompare(y.state));
}

/** 每一天有哪些狀態（給月曆畫小圓點）：已借出排前面 */
export function markDays(items: AgendaItem[]) {
  const out = new Map<string, AgendaState[]>();
  for (const x of items) {
    const list = out.get(x.date) ?? [];
    if (!list.includes(x.state)) list.push(x.state);
    out.set(x.date, list.sort((p, q) => (p === q ? 0 : p === 'booked' ? -1 : 1)));
  }
  return out;
}
