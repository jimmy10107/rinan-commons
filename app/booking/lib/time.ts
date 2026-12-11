// 臺灣時間工具。臺灣沒有日光節約時間，固定 UTC+8，所以用簡單位移即可，不依賴瀏覽器時區。
export const TZ_OFFSET_MS = 8 * 3600_000;
export const WEEK = ['日', '一', '二', '三', '四', '五', '六'];

export const pad2 = (n: number) => String(n).padStart(2, '0');

export function ymd(y: number, m: number, d: number) {
  return `${y}-${pad2(m)}-${pad2(d)}`;
}

export function parseYmd(s: string) {
  const [y, m, d] = s.split('-').map(Number);
  return { y, m, d };
}

export function taipeiParts(ms: number) {
  const t = new Date(ms + TZ_OFFSET_MS);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate(), w: t.getUTCDay(), hh: t.getUTCHours(), mi: t.getUTCMinutes() };
}

export function todayYmd(now = Date.now()) {
  const p = taipeiParts(now);
  return ymd(p.y, p.m, p.d);
}

export function addDays(s: string, n: number) {
  const { y, m, d } = parseYmd(s);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return ymd(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}

export function weekday(s: string) {
  const { y, m, d } = parseYmd(s);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function daysBetween(a: string, b: string) {
  const pa = parseYmd(a), pb = parseYmd(b);
  return Math.round((Date.UTC(pb.y, pb.m - 1, pb.d) - Date.UTC(pa.y, pa.m - 1, pa.d)) / 86400_000);
}

export function toMinutes(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export function fromMinutes(n: number) {
  return `${pad2(Math.floor(n / 60))}:${pad2(n % 60)}`;
}

/** 臺灣當地日期＋時間 → UTC 毫秒 */
export function toInstant(date: string, hhmm: string) {
  const { y, m, d } = parseYmd(date);
  return Date.UTC(y, m - 1, d) + toMinutes(hhmm) * 60_000 - TZ_OFFSET_MS;
}

/** ISO 時間 → 臺灣當地日期與分鐘數（午夜結束視為前一天 24:00） */
export function localOf(iso: string, isEnd = false) {
  const ms = new Date(iso).getTime();
  const p = taipeiParts(ms);
  if (isEnd && p.hh === 0 && p.mi === 0) {
    const prev = taipeiParts(ms - 60_000);
    return { date: ymd(prev.y, prev.m, prev.d), minutes: 24 * 60 };
  }
  return { date: ymd(p.y, p.m, p.d), minutes: p.hh * 60 + p.mi };
}

export function dateLabel(s: string, withYear = false) {
  const { y, m, d } = parseYmd(s);
  return `${withYear ? `${y}/` : ''}${m}/${d}（${WEEK[weekday(s)]}）`;
}

export function longDateLabel(s: string) {
  const { y, m, d } = parseYmd(s);
  return `${y} 年 ${m} 月 ${d} 日 星期${WEEK[weekday(s)]}`;
}

export function rangeLabel(startIso: string, endIso: string) {
  const a = localOf(startIso), b = localOf(endIso, true);
  return `${dateLabel(a.date)} ${fromMinutes(a.minutes)}–${fromMinutes(b.minutes)}`;
}

export function timestampLabel(iso: string) {
  const p = taipeiParts(new Date(iso).getTime());
  return `${p.m}/${p.d} ${pad2(p.hh)}:${pad2(p.mi)}`;
}

/** 月曆格：前面補 null 讓第一天落在正確的星期（週日開頭） */
export function monthCells(y: number, m: number) {
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells: (string | null)[] = Array.from({ length: first }, () => null);
  for (let d = 1; d <= days; d++) cells.push(ymd(y, m, d));
  return cells;
}

export function shiftMonth(y: number, m: number, delta: number) {
  const t = new Date(Date.UTC(y, m - 1 + delta, 1));
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1 };
}

/** 14:00 → 「下午 2 點」 */
export function sayTime(min: number) {
  const h = Math.floor(min / 60), m = min % 60;
  const tail = m === 0 ? '點' : m === 30 ? '點半' : `點 ${m} 分`;
  if (h === 0 || h === 24) return `晚上 12 ${tail}`;
  if (h < 12) return `上午 ${h} ${tail}`;
  if (h === 12) return `中午 12 ${tail}`;
  if (h < 18) return `下午 ${h - 12} ${tail}`;
  return `晚上 ${h - 12} ${tail}`;
}
/** 2026-12-12 →「12 月 12 日（星期六）」，今天／明天／後天另外標示 */
export function sayDate(date: string, today?: string) {
  const { m, d } = parseYmd(date);
  const rel = today ? ({ 0: '今天', 1: '明天', 2: '後天' } as Record<number, string>)[Math.round((Date.parse(date) - Date.parse(today)) / 86400_000)] : undefined;
  return `${m} 月 ${d} 日（星期${WEEK[weekday(date)]}）${rel ? `・${rel}` : ''}`;
}
