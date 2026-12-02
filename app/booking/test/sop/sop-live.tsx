'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { rpc, type BookingConfig, type CalendarEvent } from '../lib/api';
import { addDays, rangeLabel, todayYmd, WEEK } from '../lib/time';
import { Segmented } from '../ui';

/** 即時數字：從資料庫讀取未來 30 天的時段狀態（只有公開資訊） */
export function SopLive() {
  const [config, setConfig] = useState<BookingConfig | null>(null);
  const [events, setEvents] = useState<CalendarEvent[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const today = todayYmd();
    Promise.all([rpc<BookingConfig>('booking_config'), rpc<CalendarEvent[]>('booking_calendar', { p_from: today, p_to: addDays(today, 30) })])
      .then(([c, e]) => { setConfig(c); setEvents(e ?? []); })
      .catch(e => setError(e instanceof Error ? e.message : '讀取失敗'));
  }, []);
  const stats = useMemo(() => {
    if (!events || !config) return null;
    const hours = (list: CalendarEvent[]) => list.reduce((n, e) => n + (new Date(e.ends_at).getTime() - new Date(e.starts_at).getTime()) / 3600_000, 0);
    const booked = events.filter(e => e.state === 'booked');
    const pending = events.filter(e => e.state === 'pending');
    const total = config.hours.reduce((n, h) => {
      const [a, b] = [h.opens, h.closes].map(t => Number(t.slice(0, 2)) + Number(t.slice(3)) / 60);
      return n + (b - a);
    }, 0) / 7 * 30 * config.spaces.length;
    const upcoming = booked.filter(e => e.title && new Date(e.starts_at).getTime() > Date.now()).slice(0, 4);
    return { booked: hours(booked), pending: hours(pending), free: Math.max(0, total - hours(booked) - hours(pending)), upcoming };
  }, [events, config]);
  const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
  return <>
    <div className="bk-sop-grid" aria-live="polite">
      <div className="bk-card bk-kpi hot"><small>未來 30 天・已預約</small><b>{stats ? fmt(stats.booked) : '—'}</b><span>小時</span></div>
      <div className="bk-card bk-kpi"><small>審核中</small><b>{stats ? fmt(stats.pending) : '—'}</b><span>小時，等待稻站回覆</span></div>
      <div className="bk-card bk-kpi"><small>還可以預約</small><b>{stats ? fmt(Math.round(stats.free)) : '—'}</b><span>小時（{config ? config.spaces.map(s => s.short_name).join('＋') : '全部空間'}）</span></div>
      <div className="bk-card bk-kpi"><small>空間</small><b>{config ? config.spaces.length : '—'}</b><span>{config ? config.spaces.map(s => `${s.short_name} ${s.capacity} 人`).join('・') : '讀取中'}</span></div>
    </div>
    {error && <p className="bk-err">即時資料暫時讀不到：{error}</p>}
    {stats && stats.upcoming.length > 0 && <div className="bk-card" style={{ marginTop: 12 }}>
      <small className="bk-muted">接下來的公開活動</small>
      <ul className="bk-upcoming">{stats.upcoming.map((e, i) => <li key={i}><span className="mono">{rangeLabel(e.starts_at, e.ends_at)}</span><b>{e.title}</b></li>)}</ul>
    </div>}
  </>;
}

/** 規則：預設值寫在頁面上，載入後換成資料庫裡的實際設定 */
export function SopRules() {
  const [c, setC] = useState<Partial<BookingConfig>>({ slot_minutes: 60, min_notice_hours: 48, max_days_ahead: 120, max_slots_per_request: 8 });
  useEffect(() => { rpc<BookingConfig>('booking_config').then(setC).catch(() => undefined); }, []);
  const hoursText = c.hours?.length
    ? (c.hours.every(h => h.opens === c.hours![0].opens && h.closes === c.hours![0].closes) && c.hours.length === 7
      ? `每天 ${c.hours[0].opens}–${c.hours[0].closes}`
      : c.hours.map(h => `週${WEEK[h.weekday]} ${h.opens}–${h.closes}`).join('、'))
    : '每天 09:00–22:00';
  return <div className="bk-rules">
    <div className="bk-card"><h3>可以預約的時間</h3><ul>
      <li>線上可預約：{hoursText}</li>
      <li>以 {c.slot_minutes} 分鐘為一格，可連續或分開選</li>
      <li>週一、週三 14:00–22:00 為固定開放時段，空間同時對一般訪客開放</li>
    </ul></div>
    <div className="bk-card"><h3>提早與最遠</h3><ul>
      <li>最晚在活動 {c.min_notice_hours} 小時前送出</li>
      <li>開放 {c.max_days_ahead} 天內的日期</li>
      <li>一筆申請最多 {c.max_slots_per_request} 個時段；更急或更長期的需求請來信</li>
    </ul></div>
    <div className="bk-card"><h3>空間與人數</h3><ul>
      {(c.spaces ?? [{ id: 'indoor', name: '室內空間', capacity: 30, description: '展覽、講座、小型放映、讀書會與共同工作。' }, { id: 'outdoor', name: '戶外休憩區', capacity: 60, description: '市集、野餐、團體集合與導覽出發。' }])
        .map(s => <li key={s.id}>{s.name}：約 {s.capacity} 人。{s.description}</li>)}
      <li>同時需要兩個空間請選「包場」</li>
    </ul></div>
    <div className="bk-card"><h3>審核與回覆</h3><ul>
      <li>送出後時段先標示「審核中」，其他人無法重複預約</li>
      <li>稻站審核後以 Email 回覆核准或婉拒</li>
      <li>是否收費、押金、設備與布置方式，由稻站依活動性質個別回覆</li>
    </ul></div>
    <div className="bk-card"><h3>取消與改期</h3><ul>
      <li>活動開始前都可以在預約頁用編號＋Email／電話自行取消，時段會立即釋出</li>
      <li>想改時間：取消後重新申請，或直接回覆通知信</li>
    </ul></div>
    <div className="bk-card"><h3>個人資料</h3><ul>
      <li>只用於本次預約的聯繫與審核，不提供第三方</li>
      <li>公開行事曆只顯示「哪段時間被預約」，活動名稱需申請人同意才顯示</li>
      <li>可隨時來信 rinancommons@gmail.com 要求查詢、更正或刪除</li>
    </ul></div>
  </div>;
}

type Step = { title: string; brief: string; who: string; items: string[]; tip?: string; link?: { href: string; label: string } };
const APPLICANT: Step[] = [
  { title: '說出需求', brief: '一句話或直接選時段', who: '申請人・預約頁 01', items: ['在「用一句話告訴我們」寫下日期、時間、人數和想做的事，例如「下週六下午兩點到五點，室內讀書會 15 人」。', '系統會在你的瀏覽器裡拆出日期、時段、空間、人數與活動類型，按「帶入預約」自動選好時段。', '不想打字也可以直接到月曆選。'], tip: '解析只在你的裝置上進行，按下送出前不會上傳任何資料。', link: { href: '/booking/test/#nl', label: '去試試一句話預約' } },
  { title: '確認時段', brief: '月曆＋時段格', who: '申請人・預約頁 02', items: ['月曆上的橘點代表已預約、金點代表有人在審核中，灰色日期不開放。', '點一下時段格就加入預約籃，再點一次取消；可以跨天、分開選。', '選「包場」會同時預約室內與戶外。'] },
  { title: '填基本資料', brief: '聯絡人、電話、Email', who: '申請人・預約頁 03', items: ['必填：活動名稱、類型、人數、聯絡人、電話、Email，並同意個資說明。', '備註可寫設備、布置與復原時間、是否收費或對外公開。', '可勾選「願意公開活動名稱」，核准後會顯示在公開行事曆。'] },
  { title: '送出並取得編號', brief: '時段先保留為審核中', who: '申請人', items: ['送出後會拿到預約編號（例如 RN1220-AB12），請保留。', '你選的時段會立刻標示為「審核中」，別人無法重複預約。', '稻站的 Gmail 同時收到通知。'] },
  { title: '收到 Email 回覆', brief: '核准、婉拒或留言', who: '申請人', items: ['核准信附「加入 Google 日曆」按鈕與稻站留言。', '若這次無法安排，時段會釋出，信裡會說明原因或建議其他時間。', '需要取消時，到預約頁「查詢或取消」輸入編號與 Email／電話。'], link: { href: '/booking/test/#lookup', label: '查詢或取消預約' } },
];
const ADMIN: Step[] = [
  { title: 'Gmail 收到通知', brief: '【新預約待審核】', who: '稻站管理者・Gmail', items: ['rinancommons@gmail.com 會收到標題為【新預約待審核】的信，內含時段、聯絡資料與申請人的原句。', '直接回覆這封信會寄給申請人，方便先問細節。', '信裡的「先放進 Google 日曆」可把這段時間暫時標在自己的日曆。'], tip: '建議在 Gmail 設定篩選器：主旨含「新預約待審核」→ 加上標籤並標為重要。' },
  { title: '一鍵審核', brief: '信中連結或管理後台', who: '稻站管理者', items: ['按信裡的「審核這筆預約」，不用登入就能核准或婉拒（連結 21 天內有效）。', '也可以登入管理後台，在「待審核」一次處理多筆。', '核准前確認當天有人值班、設備與動線可行；室內使用需有稻站夥伴在場。'], link: { href: '/booking/test/admin/', label: '打開管理後台' } },
  { title: '寫一句話給申請人', brief: '自動寄出結果', who: '稻站管理者', items: ['核准時可寫提醒，例如提早 15 分鐘到、場地復原方式、費用。', '婉拒時說明原因或建議其他時段。', '按下後系統自動寄信給申請人，行事曆同步更新。'] },
  { title: '自己的活動直接排', brief: '不需審核', who: '稻站管理者・管理後台', items: ['在「新增活動」用一句話或表單建立，送出就直接上行事曆並佔用時段。', '可選擇是否在公開行事曆顯示活動名稱。', '休館、整理或保留時段，選類型「休館／保留」即可。'] },
  { title: '同步到 Google 日曆', brief: '私密訂閱網址', who: '稻站管理者', items: ['在後台「通知與訂閱」取得私密網址，貼到 Google 日曆「透過網址新增」。', '已核准的預約會自動出現在 Google 日曆（Google 約每幾小時更新）。', '網址含聯絡資料，只給內部夥伴。'] },
  { title: '活動前後', brief: '提醒與檢查', who: '稻站管理者', items: ['活動前一天：打電話或回信提醒時間、交通與注意事項。', '活動當天：開門、確認人數與設備。', '活動後：檢查場地復原；有問題記在後台備註。每月看一次「寄送失敗」清單。'] },
];

export function SopFlow() {
  const [who, setWho] = useState<'applicant' | 'admin'>('applicant');
  const [i, setI] = useState(0);
  const steps = who === 'applicant' ? APPLICANT : ADMIN;
  const s = steps[Math.min(i, steps.length - 1)];
  return <>
    <Segmented label="流程角色" value={who} onChange={v => { setWho(v); setI(0); }} options={[{ value: 'applicant', label: '申請人' }, { value: 'admin', label: '稻站管理者' }]} />
    <div className="bk-flow-wrap" style={{ marginTop: 6 }}>
      <ol className="bk-flow" role="tablist" aria-label={who === 'applicant' ? '申請人流程' : '管理者流程'}>
        {steps.map((x, k) => <li key={x.title}><button type="button" role="tab" aria-selected={k === i} onClick={() => setI(k)}>
          <b>{String(k + 1).padStart(2, '0')}</b><span><strong>{x.title}</strong>{x.brief}</span>
        </button></li>)}
      </ol>
      <div className="bk-card bk-flow-detail" role="tabpanel">
        <div className="bk-flow-detail-in" key={`${who}-${i}`}>
          <span className="who">{s.who}</span>
          <h3>{String(i + 1).padStart(2, '0')}｜{s.title}</h3>
          <ul>{s.items.map(t => <li key={t}>{t}</li>)}</ul>
          {s.tip && <p className="bk-tip">{s.tip}</p>}
          <div className="bk-actions" style={{ justifyContent: 'flex-start' }}>
            {s.link && <Link className="bk-btn small" href={s.link.href}>{s.link.label}</Link>}
            {i < steps.length - 1 && <button type="button" className="bk-btn small ghost" onClick={() => setI(i + 1)}>下一步 →</button>}
          </div>
        </div>
      </div>
    </div>
  </>;
}
