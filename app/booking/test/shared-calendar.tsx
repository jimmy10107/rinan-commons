'use client';
// 公開的「場地行事曆」：大家都看得到哪些時間已經借出（核准）或有人申請（審核中）。
// 只顯示時間、地方和活動名稱（核准且公開的才有名稱）；名字、電話、Email 不在公開資料裡，也不會顯示。
import { useMemo, useState } from 'react';
import type { BookingConfig, CalendarEvent, Space } from './lib/api';
import { agenda, markDays, type AgendaItem } from './lib/agenda';
import { hoursOn } from './lib/availability';
import { SPACE_ICON } from './lib/space';
import { addDays, fromMinutes, parseYmd, sayDate } from './lib/time';
import { MonthCalendar } from './calendar';

export function placeOf(ids: string[], spaces: Space[]) {
  if (ids.length > 1 && ids.length === spaces.length) return { icon: '✨', text: `${spaces.map(s => s.short_name).join('＋')}（包場）` };
  const names = ids.map(id => spaces.find(s => s.id === id)?.name ?? id);
  return { icon: ids.length === 1 ? (SPACE_ICON[ids[0]] ?? '📍') : '📍', text: names.join('＋') };
}

/** 一天裡已經有人借的時段，一列一筆 */
export function AgendaList({ items, spaces }: { items: AgendaItem[]; spaces: Space[] }) {
  return <ul className="bk-agenda">
    {items.map(x => {
      const place = placeOf(x.spaceIds, spaces);
      const name = x.state === 'pending' ? '有人申請了，等稻站確認' : x.title ?? '已經有人借了';
      return <li key={x.key} className={x.state}>
        <span className="when mono">{fromMinutes(x.from)}<br />{fromMinutes(x.to)}</span>
        <span className="what">
          <b className={x.state === 'booked' && x.title ? '' : 'quiet'}>{name}</b>
          <small><span aria-hidden="true">{place.icon} </span>{place.text}</small>
        </span>
        <span className={`tag ${x.state}`}>{x.state === 'booked' ? '已借出' : '審核中'}</span>
      </li>;
    })}
  </ul>;
}

export function SharedCalendar({ config, events, today }: { config: BookingConfig; events: CalendarEvent[]; today: string }) {
  const lastDay = addDays(today, config.max_days_ahead);
  const order = useMemo(() => config.spaces.map(s => s.id), [config.spaces]);
  const all = useMemo(() => agenda(events, { order }).filter(x => x.date >= today && x.date <= lastDay), [events, order, today, lastDay]);
  const marks = useMemo(() => markDays(all), [all]);
  const [picked, setPicked] = useState<string | null>(null);
  const [month, setMonth] = useState<{ y: number; m: number } | null>(null);
  const date = picked ?? all[0]?.date ?? today;
  const shown = month ?? { y: parseYmd(date).y, m: parseYmd(date).m };
  const list = all.filter(x => x.date === date);
  const first = parseYmd(today), last = parseYmd(lastDay);
  const booked = all.filter(x => x.state === 'booked').length;

  return <section className="bk-easy-card bk-shared" id="calendar" aria-labelledby="bk-shared-h">
    <h2 id="bk-shared-h">📅 場地行事曆</h2>
    <p className="bk-easy-lead">大家都看得到。<b>已經借出的時間會鎖住</b>，借場地時不能再選。</p>
    <div className="bk-easy-cal">
      <MonthCalendar month={shown} onMonthChange={setMonth} selected={date} today={today}
        onSelect={d => { setPicked(d); setMonth({ y: parseYmd(d).y, m: parseYmd(d).m }); }}
        meta={d => ({ disabled: d < today || d > lastDay, marks: marks.get(d), note: marks.get(d)?.includes('booked') ? '有活動' : marks.has(d) ? '有人申請' : '' })}
        canPrev={shown.y > first.y || (shown.y === first.y && shown.m > first.m)}
        canNext={shown.y < last.y || (shown.y === last.y && shown.m < last.m)}
        caption={booked ? `接下來有 ${booked} 段已借出` : '最近還沒有人借'} />
      <ul className="bk-legend" aria-label="圓點的意思">
        <li><i className="booked" />已借出（時間鎖住）</li>
        <li><i className="pending" />審核中（有人申請了）</li>
      </ul>
    </div>
    <h3 className="bk-easy-sub" aria-live="polite">{sayDate(date, today)}</h3>
    {list.length ? <AgendaList items={list} spaces={config.spaces} />
      : <p className="bk-easy-note">{hoursOn(config, date) ? '這一天還沒有人借，整天都可以申請。' : '這一天稻站沒有開放借場地。'}</p>}
    <p className="bk-easy-hint bk-shared-privacy">🔒 行事曆只顯示時間、地方和活動名稱，<b>不會顯示借用人的名字、電話和 Email</b>。</p>
  </section>;
}
