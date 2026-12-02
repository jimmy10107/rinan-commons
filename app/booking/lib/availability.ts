import type { BookingConfig, CalendarEvent, SlotIn, Space } from './api';
import { daysBetween, fromMinutes, localOf, toInstant, weekday } from './time';

export type CellState = 'free' | 'pending' | 'booked' | 'past' | 'closed';
export type EventLike = { space_id: string; starts_at: string; ends_at: string; state: 'booked' | 'pending' };

export function hoursOn(config: BookingConfig, date: string) {
  return config.hours.find(h => h.weekday === weekday(date)) ?? null;
}

/** 這一天每個時段的開始分鐘數 */
export function cellsFor(config: BookingConfig, date: string) {
  const h = hoursOn(config, date);
  if (!h) return [];
  const out: number[] = [];
  for (let t = toMinutesSafe(h.opens); t + config.slot_minutes <= toMinutesSafe(h.closes); t += config.slot_minutes) out.push(t);
  return out;
}
function toMinutesSafe(s: string) {
  const [a, b] = s.split(':').map(Number);
  return a * 60 + (b || 0);
}

export function isRegular(config: BookingConfig, date: string, start: number) {
  const r = config.regular_hours.find(h => h.weekday === weekday(date));
  return !!r && start >= toMinutesSafe(r.opens) && start < toMinutesSafe(r.closes);
}

/** 依日期整理事件，加速查詢 */
export function indexEvents<T extends EventLike>(events: T[]) {
  const map = new Map<string, (T & { date: string; from: number; to: number })[]>();
  for (const e of events) {
    const a = localOf(e.starts_at), b = localOf(e.ends_at, true);
    const item = { ...e, date: a.date, from: a.minutes, to: b.date === a.date ? b.minutes : 24 * 60 };
    map.set(a.date, [...(map.get(a.date) ?? []), item]);
  }
  return map;
}

export function cellState(
  config: BookingConfig,
  index: Map<string, (EventLike & { from: number; to: number })[]>,
  spaceId: string,
  date: string,
  start: number,
  now: number,
): CellState {
  const today = localOf(new Date(now).toISOString()).date;
  if (daysBetween(today, date) > config.max_days_ahead) return 'closed';
  if (toInstant(date, fromMinutes(start)) < now + config.min_notice_hours * 3600_000) return 'past';
  const end = start + config.slot_minutes;
  let state: CellState = 'free';
  for (const e of index.get(date) ?? []) {
    if (e.space_id !== spaceId || e.from >= end || e.to <= start) continue;
    if (e.state === 'booked') return 'booked';
    state = 'pending';
  }
  return state;
}

export function dayInfo(config: BookingConfig, index: Map<string, (EventLike & { from: number; to: number })[]>, date: string, now: number) {
  const cells = cellsFor(config, date);
  let free = 0, booked = 0, pending = 0, open = 0;
  for (const start of cells) {
    for (const s of config.spaces) {
      const st = cellState(config, index, s.id, date, start, now);
      if (st === 'free') free++;
      if (st === 'booked') booked++;
      if (st === 'pending') pending++;
      if (st !== 'past' && st !== 'closed') open++;
    }
  }
  return { free, booked, pending, open, disabled: open === 0 };
}

export const cellKey = (spaceId: string, date: string, start: number) => `${spaceId}|${date}|${start}`;
export function splitKey(key: string) {
  const [space_id, date, start] = key.split('|');
  return { space_id, date, start: Number(start) };
}

/** 把逐格選取合併成連續區段（每個空間、每天各自合併） */
export function mergeBlocks(keys: string[], slotMinutes: number): SlotIn[] {
  const groups = new Map<string, number[]>();
  for (const k of keys) {
    const { space_id, date, start } = splitKey(k);
    const g = `${space_id}|${date}`;
    groups.set(g, [...(groups.get(g) ?? []), start]);
  }
  const out: SlotIn[] = [];
  for (const [g, starts] of groups) {
    const [space_id, date] = g.split('|');
    starts.sort((a, b) => a - b);
    let from = starts[0], to = starts[0] + slotMinutes;
    for (const s of starts.slice(1)) {
      if (s === to) to += slotMinutes;
      else { out.push({ space_id, date, start: fromMinutes(from), end: fromMinutes(to) }); from = s; to = s + slotMinutes; }
    }
    out.push({ space_id, date, start: fromMinutes(from), end: fromMinutes(to) });
  }
  return out.sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
}

/** 同一天同一時間的多個空間併成一列，方便顯示「室內＋戶外」 */
export function groupBlocks(blocks: SlotIn[], spaces: Space[]) {
  const map = new Map<string, { date: string; start: string; end: string; spaceIds: string[] }>();
  for (const b of blocks) {
    const k = `${b.date}|${b.start}|${b.end}`;
    const cur = map.get(k) ?? { date: b.date, start: b.start, end: b.end, spaceIds: [] };
    cur.spaceIds.push(b.space_id);
    map.set(k, cur);
  }
  const order = (id: string) => spaces.findIndex(s => s.id === id);
  return [...map.values()].map(g => ({ ...g, spaceIds: g.spaceIds.sort((a, b) => order(a) - order(b)) }));
}

export function spaceNames(ids: string[], spaces: Space[], short = false) {
  if (ids.length > 1 && ids.length === spaces.length) return '包場（全部空間）';
  return ids.map(id => {
    const s = spaces.find(x => x.id === id);
    return s ? (short ? s.short_name : s.name) : id;
  }).join('＋');
}

export function eventsOn(events: CalendarEvent[], date: string) {
  return events.filter(e => localOf(e.starts_at).date === date).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
}
