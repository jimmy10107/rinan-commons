'use client';
// 借場地（簡易版）：一個畫面只問一件事，大按鈕、白話字，國小學生也能自己完成。
// 流程：1 借哪裡 → 2 哪一天 → 3 幾點、多久 → 4 做什麼、幾個人 → 5 怎麼聯絡你 → 確認 → 送出完成。
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { rpc, callFunction, BookingError, type Booking, type BookingConfig, type BookingStatus, type CalendarEvent, type SlotOut, type Space } from './lib/api';
import { addDays, fromMinutes, parseYmd, rangeLabel, sayDate, sayTime, todayYmd, weekday, WEEK } from './lib/time';
import { cellState, cellsFor, indexEvents, type CellState } from './lib/availability';
import { agenda } from './lib/agenda';
import { look, peopleOf, seatsLine, SPACE_ICON } from './lib/space';
import { Carousel } from './carousel';
import { MonthCalendar } from './calendar';
import { AgendaList, SharedCalendar } from './shared-calendar';
import { StatusBadge, Stepper, SubmitButton } from './ui';

type Step = 'space' | 'day' | 'time' | 'what' | 'contact' | 'review' | 'done';
const STEPS: Step[] = ['space', 'day', 'time', 'what', 'contact'];
const STEP_TITLE: Record<Step, string> = {
  space: '你想借哪個地方？',
  day: '哪一天要用？',
  time: '幾點開始？要用多久？',
  what: '你們要做什麼？大概幾個人？',
  contact: '怎麼聯絡你？',
  review: '最後確認一下',
  done: '送出成功！',
};


type Form = { category: string; attendees: number; title: string; contact_name: string; phone: string; email: string; notes: string; consent: boolean; public_title: boolean; website: string };
const EMPTY_FORM: Form = { category: '', attendees: 10, title: '', contact_name: '', phone: '', email: '', notes: '', consent: false, public_title: false, website: '' };

const hours = (n: number) => (n % 60 === 0 ? `${n / 60} 小時` : `${(n / 60).toFixed(1)} 小時`);

export function BookingApp() {
  const [config, setConfig] = useState<BookingConfig | null>(null);
  const [loadError, setLoadError] = useState('');
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const today = todayYmd(now);
  const [mode, setMode] = useState<'book' | 'lookup'>('book');
  const [step, setStep] = useState<Step>('space');
  const [space, setSpace] = useState('');
  const [date, setDate] = useState('');
  const [month, setMonth] = useState(() => { const { y, m } = parseYmd(todayYmd()); return { y, m }; });
  const [start, setStart] = useState<number | null>(null);
  const [length, setLength] = useState(0);
  const [form, setForm] = useState<Form>(EMPTY_FORM);
  const [errors, setErrors] = useState<Partial<Record<keyof Form, string>>>({});
  const [stage, setStage] = useState<'idle' | 'loading' | 'done'>('idle');
  const [serverError, setServerError] = useState('');
  const [result, setResult] = useState<Booking | null>(null);
  const [lookupPrefill, setLookupPrefill] = useState<{ code: string; contact: string } | null>(null);
  const startedAt = useRef(Date.now());
  const headRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  // ── 載入設定與已被借走的時間 ──
  const loadEvents = useCallback(async (c: BookingConfig) => {
    const t = todayYmd();
    const last = addDays(t, c.max_days_ahead + 1);
    const ranges: [string, string][] = [];
    for (let from = t; from <= last; from = addDays(from, 100)) ranges.push([from, addDays(from, 99) < last ? addDays(from, 99) : last]);
    const lists = await Promise.all(ranges.map(([a, b]) => rpc<CalendarEvent[]>('booking_calendar', { p_from: a, p_to: b })));
    setEvents(lists.flat().filter(Boolean));
  }, []);

  const load = useCallback(async () => {
    setLoadError('');
    try {
      const c = await rpc<BookingConfig>('booking_config');
      setConfig(c);
      await loadEvents(c);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : '暫時連不上');
    }
  }, [loadEvents]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 60_000); return () => window.clearInterval(t); }, []);
  useEffect(() => { if (window.location.hash === '#lookup') setMode('lookup'); }, []);
  // 用 #calendar 直接打開時，等行事曆載入後再捲過去
  useEffect(() => {
    if (!config || window.location.hash !== '#calendar') return;
    requestAnimationFrame(() => document.getElementById('calendar')?.scrollIntoView({ block: 'start' }));
  }, [config]);
  useEffect(() => {
    const onFocus = () => { if (config) loadEvents(config).catch(() => undefined); };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [config, loadEvents]);

  // 換畫面時，把畫面捲到標題並讓讀屏軟體念出來
  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return; }
    const el = headRef.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    const top = el.getBoundingClientRect().top + window.scrollY - 110;
    if (Math.abs(window.scrollY - top) > 40) window.scrollTo({ top, behavior: 'smooth' });
  }, [step, mode]);

  // ── 空檔計算 ──
  const index = useMemo(() => indexEvents(events), [events]);
  const ids = useMemo(() => (!config ? [] : space === 'all' ? config.spaces.map(s => s.id) : space ? [space] : []), [config, space]);
  const isFree = useCallback((d: string, t: number) => !!config && ids.length > 0 && ids.every(id => cellState(config, index, id, d, t, now) === 'free'), [config, ids, index, now]);
  /** 這個時段為什麼不能選：已借出（核准，鎖住）＞審核中＞太近來不及＞太遠還不能借 */
  const slotState = useCallback((d: string, t: number): CellState => {
    if (!config || !ids.length) return 'closed';
    const states = ids.map(id => cellState(config, index, id, d, t, now));
    return (['booked', 'pending', 'past', 'closed'] as const).find(x => states.includes(x)) ?? 'free';
  }, [config, ids, index, now]);
  const freeStarts = useCallback((d: string) => (config ? cellsFor(config, d).filter(t => isFree(d, t)) : []), [config, isFree]);
  const maxLength = useCallback((d: string, t: number) => {
    if (!config) return 0;
    let n = 0;
    for (let x = t; cellsFor(config, d).includes(x) && isFree(d, x); x += config.slot_minutes) n += config.slot_minutes;
    return n;
  }, [config, isFree]);
  const lastDay = config ? addDays(today, config.max_days_ahead) : today;
  const soonDays = useMemo(() => {
    if (!config || !ids.length) return [];
    const out: string[] = [];
    for (let i = 0; i <= config.max_days_ahead && out.length < 6; i++) {
      const d = addDays(today, i);
      if (freeStarts(d).length) out.push(d);
    }
    return out;
  }, [config, ids, today, freeStarts]);
  const people = peopleOf(config ? config.spaces.filter(s => ids.includes(s.id)) : []);
  const capacity = people.max;
  const spaceLabel = (sp: string) => (!config ? '' : sp === 'all' ? `${config.spaces.map(s => s.name).join('＋')}（包場）` : config.spaces.find(s => s.id === sp)?.name ?? sp);

  // ── 前進後退 ──
  const go = (s: Step) => { setServerError(''); setStep(s); };
  const back = () => { const i = STEPS.indexOf(step); if (step === 'review') go('contact'); else if (i > 0) go(STEPS[i - 1]); };

  const chooseSpace = (sp: string) => {
    setSpace(sp);
    if (date && config) {
      // 換了地方，原本選的時間可能不能用，重新檢查
      const okIds = sp === 'all' ? config.spaces.map(s => s.id) : [sp];
      const stillOk = start !== null && length > 0 && Array.from({ length: length / config.slot_minutes }, (_, k) => start + k * config.slot_minutes)
        .every(t => okIds.every(id => cellState(config, index, id, date, t, now) === 'free'));
      if (!stillOk) { setStart(null); setLength(0); }
    }
    go('day');
  };
  const chooseDay = (d: string) => {
    if (d !== date) { setStart(null); setLength(0); }
    setDate(d);
    const { y, m } = parseYmd(d);
    setMonth({ y, m });
    go('time');
  };
  const chooseStart = (t: number) => {
    setStart(t);
    const max = maxLength(date, t);
    setLength(Math.min(max, config ? Math.max(config.slot_minutes, 120) : 120));
  };

  const set = <K extends keyof Form>(k: K, v: Form[K]) => { setForm(f => ({ ...f, [k]: v })); setErrors(e => ({ ...e, [k]: undefined })); };

  const checkWhat = () => {
    const e: typeof errors = {};
    if (!form.title.trim()) e.title = '請寫活動名稱，例如：五年二班讀書會。';
    else if (form.title.trim().length < 2) e.title = '活動名稱至少要 2 個字。';
    if (!form.category) e.category = '請點一個最接近的活動。';
    if (capacity && form.attendees > capacity) e.attendees = `這裡最多約 ${capacity} 人。人比較多，可以回第 1 步選「兩個都要」。`;
    setErrors(e);
    if (e.title) focusField('bk-title');
    else if (e.category) focusField('bk-category');
    if (!Object.keys(e).length) go('contact');
  };
  const checkContact = () => {
    const e: typeof errors = {};
    if (!form.contact_name.trim()) e.contact_name = '請寫你的名字。';
    if (form.phone.replace(/\D/g, '').length < 8) e.phone = '請寫可以打給你的電話，例如 0912345678。';
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email.trim())) e.email = 'Email 好像少了什麼，請再看一下（要有 @）。';
    if (!form.consent) e.consent = '請勾選同意，我們才能聯絡你。';
    setErrors(e);
    const first = Object.keys(e)[0];
    if (first) focusField(`bk-${first}`);
    else go('review');
  };

  const submit = async () => {
    if (!config || !date || start === null || !length || stage !== 'idle') return;
    if (Date.now() - startedAt.current < 2500) { setServerError('請再按一次「送出」。'); return; }
    setServerError('');
    setStage('loading');
    const slot = { date, start: fromMinutes(start), end: fromMinutes(start + length) };
    try {
      const booking = await rpc<Booking>('booking_submit', {
        p: {
          title: form.title.trim(),
          category: form.category, attendees: form.attendees,
          contact_name: form.contact_name.trim(), phone: form.phone.trim(), email: form.email.trim(),
          organization: '', notes: form.notes.trim(), nl_input: '', public_title: form.public_title, public_title_consent: form.public_title,
          consent: form.consent, website: form.website,
          slots: ids.map(id => ({ space_id: id, ...slot })),
        },
      });
      setStage('done');
      await new Promise(r => setTimeout(r, 600));
      setResult(booking);
      setLookupPrefill({ code: booking.code, contact: form.email.trim() });
      go('done');
      loadEvents(config).catch(() => undefined);
    } catch (err) {
      setStage('idle');
      const msg = err instanceof BookingError || err instanceof Error ? err.message : '送出失敗，請稍後再試。';
      setServerError(msg);
      if (/佔用|截止|小時前|時段/.test(msg)) loadEvents(config).catch(() => undefined);
    }
  };

  const again = () => {
    setResult(null); setStage('idle'); setStart(null); setLength(0); setDate('');
    setForm(f => ({ ...EMPTY_FORM, contact_name: f.contact_name, phone: f.phone, email: f.email, consent: f.consent }));
    startedAt.current = Date.now();
    go('space');
  };

  // ── 畫面 ──
  if (mode === 'lookup') {
    return <div className="bk-easy">
      <div className="bk-easy-top">
        <button type="button" className="bk-easy-back" onClick={() => { setMode('book'); history.replaceState(null, '', window.location.pathname); }}>← 回去借場地</button>
      </div>
      <section className="bk-easy-card" aria-labelledby="bk-step-h">
        <h2 id="bk-step-h" ref={headRef} tabIndex={-1}>查詢或取消預約</h2>
        <p className="bk-easy-lead">有預約號碼，填號碼和原本的聯絡方式；忘記號碼，用手機和 Email 找。收取 Email 驗證碼後即可查詢。</p>
        <Lookup prefill={lookupPrefill} onChanged={() => config && loadEvents(config).catch(() => undefined)} />
      </section>
    </div>;
  }

  const stepNo = STEPS.indexOf(step);
  const dayAgenda = config && date ? agenda(events, { order: config.spaces.map(s => s.id), spaceIds: ids, date }) : [];
  const slotText = date && start !== null && length ? `${sayTime(start)} 到 ${sayTime(start + length)}（${hours(length)}）` : '';

  return <div className="bk-easy">
    <div className="bk-easy-top">
      {stepNo > 0 || step === 'review' ? <button type="button" className="bk-easy-back" onClick={back}>← 上一步</button>
        : step === 'space' ? <a className="bk-easy-link" href="#calendar">📅 看場地行事曆</a> : <span />}
      {step !== 'done' && <button type="button" className="bk-easy-link" onClick={() => setMode('lookup')}>已經預約過？查詢或取消</button>}
    </div>

    {stepNo >= 0 && <div className="bk-easy-progress" aria-label={`第 ${stepNo + 1} 步，共 ${STEPS.length} 步`}>
      <span>第 <b>{stepNo + 1}</b> 步／共 {STEPS.length} 步</span>
      <ol aria-hidden="true">{STEPS.map((s, i) => <li key={s} className={i < stepNo ? 'done' : i === stepNo ? 'cur' : ''} />)}</ol>
    </div>}

    <section className="bk-easy-card" aria-labelledby="bk-step-h">
      <h2 id="bk-step-h" ref={headRef} tabIndex={-1}>{STEP_TITLE[step]}</h2>

      {loadError && <div className="bk-easy-alert" role="alert">
        <p><b>現在連不上預約系統。</b>請等一下再試，或寫信到 <a href="mailto:rinancommons@gmail.com">rinancommons@gmail.com</a>。</p>
        <button type="button" className="bk-easy-btn ghost" onClick={load}>再試一次</button>
      </div>}
      {!config && !loadError && <p className="bk-easy-lead" aria-live="polite">載入中，請稍等…</p>}

      {/* 1. 借哪裡 */}
      {config && step === 'space' && <>
        <p className="bk-easy-lead">點一下你想借的地方。</p>
        <div className="bk-easy-choices">
          {config.spaces.map(s => <SpaceCard key={s.id} s={s} on={space === s.id} onClick={() => chooseSpace(s.id)} />)}
          {config.spaces.length > 1 && <button type="button" className={`bk-easy-choice ${space === 'all' ? 'on' : ''}`} onClick={() => chooseSpace('all')}>
            <span className="ic" aria-hidden="true">✨</span>
            <span className="tx"><b>兩個都要（包場）</b><small>{config.spaces.map(s => s.short_name).join('＋')}一起用，最多約 {config.spaces.reduce((n, s) => n + s.capacity, 0)} 人</small></span>
          </button>}
        </div>
      </>}

      {/* 2. 哪一天 */}
      {config && step === 'day' && <>
        <p className="bk-easy-lead">要在 {Math.ceil(config.min_notice_hours / 24)} 天前預約。點一個日期就好。</p>
        {soonDays.length > 0 ? <>
          <h3 className="bk-easy-sub">最快可以借的日子</h3>
          <div className="bk-easy-days">
            {soonDays.map(d => <button type="button" key={d} className={`bk-easy-day ${date === d ? 'on' : ''}`} onClick={() => chooseDay(d)}>
              <b>{parseYmd(d).m}/{parseYmd(d).d}</b><span>星期{WEEK[weekday(d)]}</span>
            </button>)}
          </div>
        </> : <p className="bk-easy-note">最近都借滿了，可以在下面的月曆找找看，或寫信給我們。</p>}
        <details className="bk-easy-more" open={!!date && !soonDays.includes(date)}>
          <summary>想要其他日子？打開月曆</summary>
          <div className="bk-easy-cal">
            <MonthCalendar month={month} onMonthChange={setMonth} selected={date || undefined} onSelect={chooseDay} today={today}
              meta={d => ({ disabled: d < today || d > lastDay || freeStarts(d).length === 0, note: freeStarts(d).length ? '可以借' : '' })}
              canPrev={month.y > parseYmd(today).y || (month.y === parseYmd(today).y && month.m > parseYmd(today).m)}
              canNext={month.y < parseYmd(lastDay).y || (month.y === parseYmd(lastDay).y && month.m < parseYmd(lastDay).m)}
              caption="深色的日子可以借" />
          </div>
        </details>
      </>}

      {/* 3. 幾點、多久 */}
      {config && step === 'time' && date && <>
        <p className="bk-easy-lead"><b>{sayDate(date, today)}</b>，{spaceLabel(space)}。先點「幾點開始」。</p>
        <TimeGrid starts={cellsFor(config, date)} stateOf={t => slotState(date, t)} value={start} onPick={chooseStart} />
        {start !== null && <div className="bk-easy-length" aria-live="polite">
          <h3 className="bk-easy-sub">要用多久？</h3>
          <div className="bk-easy-chips">
            {Array.from({ length: maxLength(date, start) / config.slot_minutes }, (_, k) => (k + 1) * config.slot_minutes).map(n =>
              <button type="button" key={n} className={length === n ? 'on' : ''} aria-pressed={length === n} onClick={() => setLength(n)}>
                <b>{hours(n)}</b><small>到{sayTime(start + n)}</small>
              </button>)}
          </div>
          <p className="bk-easy-pick">你選的是：<b>{slotText}</b></p>
          <button type="button" className="bk-easy-btn" onClick={() => go('what')}>好，下一步 →</button>
        </div>}
        {dayAgenda.length > 0 && <div className="bk-easy-taken">
          <h3 className="bk-easy-sub">這一天已經有人借的時間</h3>
          <AgendaList items={dayAgenda} spaces={config.spaces} />
          <p className="bk-easy-hint">已借出的時間鎖住了，不能選。</p>
        </div>}
      </>}

      {/* 4. 做什麼、幾個人 */}
      {config && step === 'what' && <>
        <label className="bk-easy-field first" htmlFor="bk-title"><span>活動名稱 <em className="must">一定要填</em></span>
          <input id="bk-title" value={form.title} maxLength={80} onChange={e => set('title', e.target.value)} placeholder="例如：五年二班讀書會" aria-invalid={!!errors.title} aria-describedby={errors.title ? 'bk-title-err bk-title-public' : 'bk-title-public'} />
        </label>
        {errors.title && <p className="bk-easy-err" id="bk-title-err">{errors.title}</p>}
        <p className="bk-easy-hint" id="bk-title-public">📅 場地行事曆預設只顯示已預約，不會公開活動名稱。請不要在活動名稱內填寫姓名、電話或 Email。</p>
        <label className="bk-easy-consent">
          <input id="bk-public-title" type="checkbox" checked={form.public_title} onChange={e => set('public_title', e.target.checked)} />
          <span>我願意在核准後公開活動名稱（選填）</span>
        </label>

        <h3 className="bk-easy-sub">比較像哪一種？</h3>
        <div className="bk-easy-cats" role="radiogroup" aria-label="活動類型" id="bk-category" tabIndex={-1}>
          {config.categories.map(c => <button type="button" role="radio" aria-checked={form.category === c} key={c}
            className={form.category === c ? 'on' : ''} onClick={() => set('category', c)}>
            <span className="ic" aria-hidden="true">{look(c).icon}</span>
            <span className="lb">{look(c).label.split('、').map((part, i, all) => <span key={i}>{part}{i < all.length - 1 ? '、' : ''}</span>)}</span>
          </button>)}
        </div>
        {errors.category && <p className="bk-easy-err">{errors.category}</p>}

        <h3 className="bk-easy-sub">大概幾個人？</h3>
        <div className="bk-easy-people">
          <Stepper id="bk-attendees" label="人數" value={form.attendees} onChange={n => set('attendees', n)} />
          <div className="bk-easy-chips small">{[5, 10, 20, 30, 50, 80].filter(n => n <= Math.max(capacity, 5)).map(n =>
            <button type="button" key={n} className={form.attendees === n ? 'on' : ''} onClick={() => set('attendees', n)}>{n} 人</button>)}</div>
        </div>
        <p className="bk-easy-hint">{capacity ? people.text : ''}不確定就寫大概的數字。</p>
        {people.seats < capacity && form.attendees > people.seats && form.attendees <= capacity &&
          <p className="bk-easy-note">🪑 超過 {people.seats} 人，要額外租借椅子。稻站會在回信裡跟你確認。</p>}
        {errors.attendees && <p className="bk-easy-err">{errors.attendees}</p>}
        <button type="button" className="bk-easy-btn" onClick={checkWhat}>好，下一步 →</button>
      </>}

      {/* 5. 聯絡方式 */}
      {config && step === 'contact' && <>
        <p className="bk-easy-lead">我們會用這些資料告訴你能不能借。</p>
        <label className="bk-easy-field" htmlFor="bk-contact_name"><span>你的名字</span>
          <input id="bk-contact_name" value={form.contact_name} maxLength={40} onChange={e => set('contact_name', e.target.value)} autoComplete="name" aria-invalid={!!errors.contact_name} />
        </label>
        {errors.contact_name && <p className="bk-easy-err">{errors.contact_name}</p>}
        <label className="bk-easy-field" htmlFor="bk-phone"><span>手機或電話</span>
          <input id="bk-phone" type="tel" inputMode="tel" value={form.phone} maxLength={30} onChange={e => set('phone', e.target.value)} placeholder="0912345678" autoComplete="tel" aria-invalid={!!errors.phone} />
        </label>
        {errors.phone && <p className="bk-easy-err">{errors.phone}</p>}
        <label className="bk-easy-field" htmlFor="bk-email"><span>Email <em>確認信會寄到這裡</em></span>
          <input id="bk-email" type="email" inputMode="email" value={form.email} maxLength={120} onChange={e => set('email', e.target.value)} placeholder="name@example.com" autoComplete="email" aria-invalid={!!errors.email} />
        </label>
        {errors.email && <p className="bk-easy-err">{errors.email}</p>}
        <details className="bk-easy-more" open={!!form.notes}>
          <summary>還有想說的嗎？（可以不填）</summary>
          <label className="bk-easy-field" htmlFor="bk-notes"><span className="bk-visually-hidden">想說的話</span>
            <textarea id="bk-notes" rows={3} maxLength={1000} value={form.notes} onChange={e => set('notes', e.target.value)} placeholder="例如：需要投影機、桌子 6 張、會帶食物" />
          </label>
        </details>
        <div className="bk-hp" aria-hidden="true"><label>網站<input tabIndex={-1} autoComplete="off" value={form.website} onChange={e => set('website', e.target.value)} /></label></div>
        <label className={`bk-easy-consent ${errors.consent ? 'err' : ''}`}>
          <input id="bk-consent" type="checkbox" checked={form.consent} onChange={e => set('consent', e.target.checked)} />
          <span>我同意日南稻站用這些資料聯絡我（只用在這次借場地）。</span>
        </label>
        <details className="bk-easy-fine"><summary>看完整說明</summary>
          <p>日南稻站（好土文化製造所有限公司）蒐集姓名、電話、Email 及預約內容，用於場地安排、通知與必要的營運紀錄；必要時由受控的資料庫及郵件服務協助處理。公開行事曆不顯示聯絡資料，活動名稱預設不公開。你可以透過 rinancommons@gmail.com 申請查詢、更正、停止利用或刪除；必要資料未提供時，可能無法完成預約。</p>
        </details>
        {errors.consent && <p className="bk-easy-err">{errors.consent}</p>}
        <button type="button" className="bk-easy-btn" onClick={checkContact}>好，看一下確認 →</button>
      </>}

      {/* 確認 */}
      {config && step === 'review' && <>
        <p className="bk-easy-lead">看看對不對，不對可以按「改」。</p>
        <dl className="bk-easy-summary">
          <Row k="地方" v={spaceLabel(space)} onEdit={() => go('space')} />
          <Row k="日期" v={sayDate(date, today)} onEdit={() => go('day')} />
          <Row k="時間" v={slotText} onEdit={() => go('time')} />
          <Row k="做什麼" v={`${look(form.category).icon} ${form.title.trim()}（${look(form.category).label}）`} onEdit={() => go('what')} />
          <Row k="人數" v={`約 ${form.attendees} 人`} onEdit={() => go('what')} />
          <Row k="公開活動名稱" v={form.public_title ? "同意公開" : "不公開"} onEdit={() => go('what')} />
          <Row k="聯絡人" v={`${form.contact_name.trim()}・${form.phone.trim()}`} onEdit={() => go('contact')} />
          <Row k="Email" v={form.email.trim()} onEdit={() => go('contact')} />
          {form.notes.trim() && <Row k="想說的話" v={form.notes.trim()} onEdit={() => go('contact')} />}
        </dl>
        <p className="bk-easy-note">按下送出後，稻站會確認有沒有人可以幫忙開門。<b>收到確認的 Email，才算借到喔！</b></p>
        {serverError && <div className="bk-easy-alert" role="alert"><p>{friendly(serverError)}</p>
          {/佔用|截止|小時前|時段/.test(serverError) && <button type="button" className="bk-easy-btn ghost" onClick={() => go('time')}>重新選時間</button>}
        </div>}
        <SubmitButton type="button" state={stage} onClick={submit} className="bk-easy-submit">送出</SubmitButton>
      </>}

      {/* 完成 */}
      {step === 'done' && result && <div className="bk-easy-done">
        <div className="bk-success-mark" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></div>
        <p className="bk-easy-lead">稻站確認後，會寄 Email 到<br /><b>{lookupPrefill?.contact}</b></p>
        <div className="bk-easy-code">
          <small>你的預約號碼</small>
          <b className="mono">{result.code}</b>
          <CopyButton text={result.code} />
        </div>
        <ul className="bk-easy-recap">{result.slots.filter((s, i, a) => a.findIndex(x => x.starts_at === s.starts_at) === i).map((s, i) =>
          <li key={i}>{rangeLabel(s.starts_at, s.ends_at)}・{spaceLabel(space)}</li>)}</ul>
        <p className="bk-easy-note">請記下預約號碼（可以拍照）。<b>收到確認信，才算借到喔！</b></p>
        <div className="bk-easy-actions">
          <button type="button" className="bk-easy-btn ghost" onClick={() => setMode('lookup')}>查詢或取消這筆預約</button>
          <button type="button" className="bk-easy-btn ghost" onClick={again}>再借一次</button>
        </div>
      </div>}
    </section>

    {/* 錨點 #calendar 在靜態 HTML 就要存在（上方連結與 #calendar 網址用），行事曆載入後再放進來 */}
    {step === 'space' && <div id="calendar" className="bk-shared-anchor">{config && <SharedCalendar config={config} events={events} today={today} />}</div>}

    <p className="bk-easy-foot">有問題可以寫信到 <a href="mailto:rinancommons@gmail.com">rinancommons@gmail.com</a>・<Link href="/booking/sop/">看借場地規則</Link></p>
  </div>;
}

/** 有錯誤時把該欄捲到畫面中間再聚焦，手機上才看得到錯誤訊息 */
function focusField(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  el.focus({ preventScroll: true });
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function friendly(msg: string) {
  if (/佔用/.test(msg)) return '哎呀，這個時間剛剛被別人借走了。請重新選一個時間。';
  if (/小時前/.test(msg)) return '這個時間太近了，來不及準備。請選晚一點的日子。';
  if (/24 小時內最多 3 筆/.test(msg)) return '你今天已經送出 3 筆了，請先等稻站回信，或寫信給我們。';
  if (/容量/.test(msg)) return '人數太多了，這個地方坐不下。可以回第 1 步選「兩個都要」。';
  return msg;
}

function SpaceCard({ s, on, onClick }: { s: Space; on: boolean; onClick: () => void }) {
  const d = s.details ?? {};
  const photos = d.photos ?? [];
  return <div className={`bk-easy-space ${on ? 'on' : ''}`}>
    {photos.length > 0 && <Carousel photos={photos} label={`${s.name}的照片`} />}
    <div className="tx">
      <h3><span aria-hidden="true">{SPACE_ICON[s.id] ?? '📍'}</span> {s.name}</h3>
      <ul className="facts">
        <li><span aria-hidden="true">👥</span>{seatsLine(s)}</li>
        {d.extra_text && <li><span aria-hidden="true">🪑</span>{d.extra_text}</li>}
        {d.gear && d.gear.length > 0 && <li><span aria-hidden="true">📽️</span>可以用：{d.gear.join('、')}等</li>}
      </ul>
      {s.description && <p className="desc">{s.description}</p>}
    </div>
    <button type="button" className="bk-easy-btn pick" onClick={onClick} aria-pressed={on}>選{s.name} →</button>
  </div>;
}

const TAKEN: Record<Exclude<CellState, 'free'>, { short: string; say: string }> = {
  booked: { short: '已借出', say: '已經借出，時間鎖住了' },
  pending: { short: '審核中', say: '有人申請了，等稻站確認' },
  past: { short: '來不及', say: '太近了，來不及準備' },
  closed: { short: '還不能借', say: '還不能預約這麼遠' },
};

function TimeGrid({ starts, stateOf, value, onPick }: { starts: number[]; stateOf: (t: number) => CellState; value: number | null; onPick: (t: number) => void }) {
  if (!starts.length) return <p className="bk-easy-note">這一天不能借，請按「上一步」換一天。</p>;
  const groups: [string, number[]][] = [['上午', starts.filter(t => t < 720)], ['下午', starts.filter(t => t >= 720 && t < 1080)], ['晚上', starts.filter(t => t >= 1080)]];
  return <div className="bk-easy-times">
    {groups.filter(([, list]) => list.length).map(([name, list]) => <div key={name} className="bk-easy-tgroup" role="group" aria-label={name}>
      <h3>{name}</h3>
      <div>{list.map(t => {
        const st = stateOf(t);
        const taken = st === 'free' ? null : TAKEN[st];
        return <button type="button" key={t} disabled={!!taken} aria-pressed={value === t} className={`${value === t ? 'on' : ''} ${st}`} onClick={() => onPick(t)}
          aria-label={`${sayTime(t)}${taken ? `，${taken.say}` : ''}`}>
          <b>{sayTime(t).replace(/^(上午|中午|下午|晚上) /, '')}</b><small>{taken ? taken.short : fromMinutes(t)}</small>
        </button>;
      })}</div>
    </div>)}
  </div>;
}

function Row({ k, v, onEdit }: { k: string; v: string; onEdit: () => void }) {
  return <div className="bk-easy-row"><dt>{k}</dt><dd>{v}</dd><button type="button" onClick={onEdit} aria-label={`修改${k}`}>改</button></div>;
}

function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return <button type="button" className="bk-easy-copy" onClick={() => {
    navigator.clipboard?.writeText(text).then(() => { setDone(true); window.setTimeout(() => setDone(false), 2000); }).catch(() => undefined);
  }}>{done ? '已複製 ✓' : '複製號碼'}</button>;
}

// 查詢結果：只用號碼查時沒有活動名稱與留言（不公開個資）；用手機＋Email 找到的才有
type Found = { code: string; status: BookingStatus; category: string; title?: string; decision_note?: string; slots: SlotOut[] };
const STATUS_WORDS: Record<BookingStatus, string> = {
  pending: '還在等稻站確認，確認後會寄 Email 給你。',
  approved: '借到了！記得準時來喔。',
  rejected: '這次沒辦法借，稻站的信裡有說明。',
  cancelled: '這個預約已經取消了。',
};
const errText = (err: unknown, fallback: string) => (err instanceof Error && err.message ? err.message : fallback);

function Lookup({ prefill, onChanged }: { prefill: { code: string; contact: string } | null; onChanged: () => void }) {
  const [tab, setTab] = useState<'code' | 'find'>('code');
  const [code, setCode] = useState(prefill?.code ?? '');
  const [contact, setContact] = useState(prefill?.contact ?? '');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [results, setResults] = useState<Found[] | null>(null);
  const [challenge, setChallenge] = useState('');
  const [otp, setOtp] = useState('');
  const [capability, setCapability] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const reset = () => { setChallenge(''); setOtp(''); setCapability(''); setResults(null); setError(''); };
  const requestCode = async () => {
    if (tab === 'code' && (!code.trim() || !contact.trim())) { setError('請填預約號碼和預約時留下的 Email 或電話。'); return; }
    if (tab === 'find' && (phone.replace(/\D/g, '').length < 8 || !/@/.test(email))) { setError('請填預約時留的手機和 Email。'); return; }
    setError(''); setBusy(true); setResults(null); setCapability('');
    try {
      const data = await callFunction<{challenge_id:string}>({type:'otp_issue',mode:tab,code,contact,phone,email});
      setChallenge(data.challenge_id); setOtp('');
    } catch (err) { setError(errText(err,'無法寄送驗證碼，請稍後再試。')); }
    finally { setBusy(false); }
  };
  const verify = async () => {
    if (!/^\d{6}$/.test(otp.trim())) { setError('請輸入信中的六位數驗證碼。'); return; }
    setError(''); setBusy(true);
    try {
      const data=await callFunction<{bookings:Found[];capability:string}>({type:'otp_verify',challenge_id:challenge,otp:otp.trim()});
      setResults(data.bookings); setCapability(data.capability); setChallenge(''); setOtp('');
    } catch(err) { setError(errText(err,'驗證失敗，請重新試一次。')); }
    finally { setBusy(false); }
  };
  const switchTab = (t:'code'|'find') => { setTab(t); reset(); };
  const update = (b: Found) => { setResults(list => list?.map(x => x.code===b.code ? {...x,...b}:x)??null); onChanged(); };

  return <div className="bk-easy-lookup">
    <div className="bk-easy-tabs" role="tablist" aria-label="查詢方式">
      <button type="button" role="tab" aria-selected={tab==='code'} className={tab==='code'?'on':''} disabled={busy} onClick={()=>switchTab('code')}>🔢 我有預約號碼</button>
      <button type="button" role="tab" aria-selected={tab==='find'} className={tab==='find'?'on':''} disabled={busy} onClick={()=>switchTab('find')}>📱 我沒有號碼</button>
    </div>
    {!challenge && !results && <form onSubmit={e=>{e.preventDefault();requestCode();}}>
      <p className="bk-easy-hint">為了保護預約資料，查詢與取消前需用原本留的 Email 收取驗證碼。</p>
      {tab==='code' ? <>
        <label className="bk-easy-field" htmlFor="bk-lookup-code"><span>預約號碼</span><input id="bk-lookup-code" className="mono bk-easy-codeinput" value={code} onChange={e=>setCode(e.target.value)} placeholder="例如：1024" autoComplete="off" required maxLength={80}/></label>
        <label className="bk-easy-field" htmlFor="bk-lookup-contact"><span>預約時留的 Email 或電話</span><input id="bk-lookup-contact" value={contact} onChange={e=>setContact(e.target.value)} required maxLength={254}/></label>
      </> : <>
        <label className="bk-easy-field" htmlFor="bk-find-phone"><span>手機</span><input id="bk-find-phone" type="tel" inputMode="tel" value={phone} onChange={e=>setPhone(e.target.value)} placeholder="0912345678" autoComplete="tel" required maxLength={32}/></label>
        <label className="bk-easy-field" htmlFor="bk-find-email"><span>Email</span><input id="bk-find-email" type="email" inputMode="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="name@example.com" autoComplete="email" required maxLength={254}/></label>
      </>}
      <button type="submit" className="bk-easy-btn" disabled={busy}>{busy?'處理中…':'寄送 Email 驗證碼'}</button>
    </form>}
    {challenge && <form onSubmit={e=>{e.preventDefault();verify();}}>
      <p className="bk-easy-hint" aria-live="polite">若資料吻合，驗證碼會寄到預約時留下的 Email。請查看收件匣或垃圾郵件，10 分鐘內有效。</p>
      <label className="bk-easy-field" htmlFor="bk-lookup-otp"><span>六位數驗證碼</span><input id="bk-lookup-otp" className="mono bk-easy-codeinput" inputMode="numeric" autoComplete="one-time-code" value={otp} onChange={e=>setOtp(e.target.value.replace(/\D/g,'').slice(0,6))} maxLength={6} required/></label>
      <button type="submit" className="bk-easy-btn" disabled={busy}>{busy?'驗證中…':'驗證並查詢'}</button>
      <button type="button" className="bk-easy-btn ghost" disabled={busy} onClick={requestCode}>重新寄送（請間隔至少 1 分鐘）</button>
      <button type="button" className="bk-easy-link" disabled={busy} onClick={reset}>修改聯絡資料</button>
    </form>}
    {error && <p className="bk-easy-err" role="alert">{error}</p>}
    {results && <div aria-live="polite">
      <p className="bk-easy-hint">已驗證 Email。查詢及取消權限 15 分鐘內有效。</p>
      {results.length===0 && <p>目前沒有符合的預約。</p>}
      {results.length>1 && <p className="bk-easy-hint">找到 {results.length} 筆預約。</p>}
      {results.map(b=><FoundCard key={b.code} b={b} capability={capability} onChanged={update}/>)}
      <button type="button" className="bk-easy-link" onClick={reset}>結束查詢／重新驗證</button>
    </div>}
    <p className="bk-easy-hint">收不到驗證碼或已無法使用原本的 Email？請 <a href="mailto:rinancommons@gmail.com">聯繫稻站</a>，由工作人員協助確認，不必重新預約。</p>
  </div>;
}

function FoundCard({ b, capability, onChanged }: { b: Found; capability: string; onChanged: (b: Found) => void }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const upcoming = b.slots.length > 0 && new Date(b.slots[0].starts_at).getTime() > Date.now();
  const canCancel = (b.status === 'pending' || b.status === 'approved') && upcoming;
  // 包場時同一段時間有兩個空間，合成一行
  const lines = b.slots.reduce<{ key: string; when: string; spaces: string[] }[]>((acc, s) => {
    const key = `${s.starts_at}|${s.ends_at}`;
    const hit = acc.find(x => x.key === key);
    if (hit) hit.spaces.push(s.space); else acc.push({ key, when: rangeLabel(s.starts_at, s.ends_at), spaces: [s.space] });
    return acc;
  }, []);
  const cancel = async () => {
    if (!capability) { setError('請先驗證 Email。'); return; }
    setBusy(true); setError('');
    try {
      const res = await callFunction<{booking:Booking}>({type:'otp_cancel',code:b.code,capability,reason});
      onChanged({ ...b, status: res.booking.status });
      setOpen(false);
    } catch (err) { setError(errText(err, '取消失敗，請再試一次。')); }
    finally { setBusy(false); }
  };

  return <div className="bk-easy-result">
    <div className="bk-easy-status"><span className="bk-easy-no">預約號碼 <b className="mono">{b.code}</b></span><StatusBadge status={b.status} /></div>
    {b.title && <p className="bk-easy-title">{b.title}</p>}
    <ul className="bk-easy-recap">{lines.map(l => <li key={l.key}>{l.when}・{l.spaces.join('＋')}</li>)}</ul>
    <p className="bk-easy-note">{STATUS_WORDS[b.status]}</p>
    {b.decision_note && <p className="bk-easy-note">稻站留言：{b.decision_note}</p>}
    {canCancel && !open && <button type="button" className="bk-easy-btn ghost" onClick={() => setOpen(true)}>我要取消這個預約</button>}
    {canCancel && open && <div className="bk-easy-cancel">
      <label className="bk-easy-field" htmlFor={`bk-reason-${b.code}`}><span>為什麼要取消？<em>可以不填</em></span>
        <input id={`bk-reason-${b.code}`} value={reason} onChange={e => setReason(e.target.value)} maxLength={300} /></label>
      <button type="button" className="bk-easy-btn danger" onClick={cancel} disabled={busy}>{busy ? '取消中…' : '確定要取消'}</button>
      <button type="button" className="bk-easy-btn ghost" onClick={() => { setOpen(false); setError(''); }}>不要取消</button>
    </div>}
    {error && <p className="bk-easy-err" role="alert">{error}</p>}
  </div>;
}
