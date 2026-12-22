'use client';
// 借場地說明頁的「要記得的事」：先顯示預設值，載入後換成資料庫裡的實際設定。
import { useEffect, useState } from 'react';
import { rpc, type BookingConfig, type Hours } from '../lib/api';
import { sayTime, WEEK } from '../lib/time';
import { seatsOf } from '../lib/space';

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const span = (h: Hours) => `${sayTime(toMin(h.opens))}到${sayTime(toMin(h.closes))}`;

function hoursText(list: Hours[]) {
  if (!list.length) return '';
  const same = list.every(h => h.opens === list[0].opens && h.closes === list[0].closes);
  if (same && list.length === 7) return `每天${span(list[0])}`;
  if (same) return `${list.map(h => `週${WEEK[h.weekday]}`).join('、')}${span(list[0])}`;
  return list.map(h => `週${WEEK[h.weekday]}${span(h)}`).join('；');
}

const DEFAULTS: Pick<BookingConfig, 'min_notice_hours' | 'max_days_ahead' | 'slot_minutes' | 'hours' | 'regular_hours' | 'spaces'> = {
  min_notice_hours: 48,
  max_days_ahead: 120,
  slot_minutes: 60,
  hours: [0, 1, 2, 3, 4, 5, 6].map(weekday => ({ weekday, opens: '09:00', closes: '22:00' })),
  regular_hours: [{ weekday: 1, opens: '14:00', closes: '22:00' }, { weekday: 3, opens: '14:00', closes: '22:00' }],
  spaces: [
    { id: 'indoor', name: '室內空間', short_name: '室內', description: '', capacity: 100, details: { seats: 45, seats_text: '30–45', gear: ['投影機', '轉接頭'] } },
    { id: 'outdoor', name: '戶外休憩區', short_name: '戶外', description: '', capacity: 60 },
  ],
};

export function EasyRules() {
  const [c, setC] = useState(DEFAULTS);
  useEffect(() => { rpc<BookingConfig>('booking_config').then(setC).catch(() => undefined); }, []);
  const days = Math.ceil(c.min_notice_hours / 24);
  const rules = [
    { icon: '⏳', title: `至少 ${days} 天前預約`, text: '太急的話，請寫信給我們。' },
    { icon: '🗓️', title: `最遠可以預約 ${c.max_days_ahead} 天內`, text: '再久以後的日子，之後再來借。' },
    { icon: '🕘', title: `${hoursText(c.hours)}可以借`, text: `一次至少借 ${c.slot_minutes % 60 === 0 ? `${c.slot_minutes / 60} 小時` : `${c.slot_minutes} 分鐘`}。` },
    { icon: '👥', title: '看人數選地方', text: `${c.spaces.map(s => (seatsOf(s) < s.capacity
      ? `${s.name}平常座位約 ${s.details?.seats_text ?? seatsOf(s)} 人，加租椅子最多約 ${s.capacity} 人`
      : `${s.name}約 ${s.capacity} 人`)).join('；')}。` },
    ...c.spaces.filter(s => s.details?.gear?.length).map(s => ({ icon: '📽️', title: `${s.name}有${s.details!.gear!.join('、')}等可以用`, text: '需要什麼設備，在預約時的「還有想說的嗎？」寫下來。' })),
    { icon: '📩', title: '收到確認信，才算借到', text: '要不要付錢、可以用哪些設備，稻站會在信裡告訴你。' },
    { icon: '📅', title: '借到的時間會放上場地行事曆', text: '大家看得到時間、地方，只有你選擇公開且核准後才顯示活動名稱。聯絡資料不公開。已經借出的時間會鎖住，別人不能再借。' },
    ...(c.regular_hours.length ? [{ icon: '🚪', title: `${hoursText(c.regular_hours)}，稻站本來就開著`, text: '這段時間其他人也可能在裡面。' }] : []),
  ];
  return <ul className="bk-sop-rules">
    {rules.map(r => <li key={r.title}><span aria-hidden="true">{r.icon}</span><div><b>{r.title}</b><p>{r.text}</p></div></li>)}
  </ul>;
}

