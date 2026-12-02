'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { rpc, BookingError, type Booking, type BookingConfig, type CalendarEvent } from './lib/api';
import { addDays, dateLabel, fromMinutes, longDateLabel, parseYmd, rangeLabel, shiftMonth, todayYmd, toMinutes, weekday, ymd } from './lib/time';
import { parseBookingText, type NlResult } from './lib/nl-parse';
import { cellKey, cellState, cellsFor, dayInfo, eventsOn, groupBlocks, indexEvents, isRegular, mergeBlocks, spaceNames, splitKey, type CellState } from './lib/availability';
import { MonthCalendar } from './calendar';
import { ChipGroup, Reveal, Segmented, StatusBadge, Stepper, Steps, SubmitButton, Toasts, useToast } from './ui';

const EXAMPLES = ['下週六下午兩點到五點，室內讀書會，大約 15 人', '12/20 早上十點導覽，25 位', '這週日晚上七點放映兩小時'];
const STATE_LABEL: Record<CellState | 'picked', string> = { free: '可預約', pending: '審核中', booked: '已預約', past: '已截止', closed: '未開放', picked: '已選' };

type Form = { title: string; category: string; attendees: number; contact_name: string; phone: string; email: string; organization: string; notes: string; public_title: boolean; consent: boolean; website: string };
const EMPTY_FORM: Form = { title: '', category: '', attendees: 10, contact_name: '', phone: '', email: '', organization: '', notes: '', public_title: false, consent: false, website: '' };

export function BookingApp() {
  const [config, setConfig] = useState<BookingConfig | null>(null);
  const [loadError, setLoadError] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const today = todayYmd(now);
  const [month, setMonth] = useState(() => { const { y, m } = parseYmd(todayYmd()); return { y, m }; });
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [eventsFor, setEventsFor] = useState('');
  const [selected, setSelected] = useState<string>();
  const [mode, setMode] = useState<string>('indoor');
  const [picked, setPicked] = useState<string[]>([]);
  const [nlText, setNlText] = useState('');
  const [nlUsed, setNlUsed] = useState('');
  const [pendingNl, setPendingNl] = useState<NlResult | null>(null);
  const [form, setForm] = useState<Form>(EMPTY_FORM);
  const [errors, setErrors] = useState<Partial<Record<keyof Form | 'slots', string>>>({});
  const [serverError, setServerError] = useState('');
  const [stage, setStage] = useState<'idle' | 'loading' | 'done'>('idle');
  const [result, setResult] = useState<Booking | null>(null);
  const [lookupPrefill, setLookupPrefill] = useState<{ code: string; contact: string } | null>(null);
  const toast = useToast();
  const startedAt = useRef(Date.now());
  const nlUsedTitle = useRef('');

  const loadConfig = useCallback(async () => {
    setLoadError('');
    try {
      const c = await rpc<BookingConfig>('booking_config');
      setConfig(c);
      setMode(m => (c.spaces.some(s => s.id === m) ? m : c.spaces[0]?.id ?? 'indoor'));
      setForm(f => ({ ...f, category: f.category || '' }));
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : '無法載入預約資料');
    }
  }, []);

  useEffect(() => { loadConfig(); }, [loadConfig]);
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 60_000); return () => window.clearInterval(t); }, []);

  const range = useMemo(() => {
    const first = ymd(month.y, month.m, 1);
    const last = addDays(ymd(shiftMonth(month.y, month.m, 1).y, shiftMonth(month.y, month.m, 1).m, 1), -1);
    return { from: addDays(first, -7), to: addDays(last, 7) };
  }, [month]);

  const loadEvents = useCallback(async () => {
    const key = `${range.from}|${range.to}`;
    try {
      const list = await rpc<CalendarEvent[]>('booking_calendar', { p_from: range.from, p_to: range.to });
      setEvents(list ?? []);
      setEventsFor(key);
    } catch (e) {
      toast.push(e instanceof Error ? e.message : '行事曆載入失敗', 'error');
    }
  }, [range, toast]);

  useEffect(() => { if (config) loadEvents(); }, [config, loadEvents]);
  useEffect(() => {
    const onFocus = () => { if (config) loadEvents(); };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [config, loadEvents]);

  const index = useMemo(() => indexEvents(events), [events]);

  // 預設選第一個還有空檔的日期
  useEffect(() => {
    if (!config || selected || eventsFor === '') return;
    for (let i = 0; i < 21; i++) {
      const d = addDays(today, i);
      if (dayInfo(config, index, d, now).free > 0) {
        setSelected(d);
        const { y, m } = parseYmd(d);
        if (y !== month.y || m !== month.m) setMonth({ y, m });
        return;
      }
    }
    setSelected(addDays(today, 2));
  }, [config, eventsFor, index, now, selected, today, month]);

  const spacesFor = useCallback((m: string) => (config ? (m === 'all' ? config.spaces.map(s => s.id) : [m]) : []), [config]);

  const stateOf = useCallback((m: string, date: string, start: number): CellState | 'picked' => {
    if (!config) return 'closed';
    const ids = spacesFor(m);
    if (ids.length && ids.every(id => picked.includes(cellKey(id, date, start)))) return 'picked';
    const states = ids.map(id => cellState(config, index, id, date, start, now));
    for (const s of ['closed', 'past', 'booked', 'pending'] as CellState[]) if (states.includes(s)) return s;
    return 'free';
  }, [config, index, now, picked, spacesFor]);

  const blocks = useMemo(() => (config ? mergeBlocks(picked, config.slot_minutes) : []), [picked, config]);
  const grouped = useMemo(() => (config ? groupBlocks(blocks, config.spaces) : []), [blocks, config]);

  const toggleCell = (date: string, start: number) => {
    if (!config) return;
    const ids = spacesFor(mode);
    const keys = ids.map(id => cellKey(id, date, start));
    const st = stateOf(mode, date, start);
    if (st === 'picked') { setPicked(p => p.filter(k => !keys.includes(k))); return; }
    if (st !== 'free') {
      toast.push(mode === 'all' && (st === 'booked' || st === 'pending') ? '這個時段有空間已被預約，無法包場。' : `這個時段${STATE_LABEL[st]}，請選其他時間。`, 'warn');
      return;
    }
    const next = [...new Set([...picked, ...keys])];
    if (mergeBlocks(next, config.slot_minutes).length > config.max_slots_per_request * config.spaces.length) {
      toast.push(`一次最多申請 ${config.max_slots_per_request} 個時段，請分次送出。`, 'warn');
      return;
    }
    setPicked(next);
    setErrors(e => ({ ...e, slots: undefined }));
  };

  // ── 一句話預約 ──
  const nl = useMemo(() => (config && nlText.trim() ? parseBookingText(nlText, {
    today, spaces: config.spaces, categories: config.categories, slotMinutes: config.slot_minutes,
    opens: config.hours[0]?.opens, closes: config.hours[0]?.closes,
  }) : null), [config, nlText, today]);

  const applyNl = () => {
    if (!config || !nl || nl.found === 0) { toast.push('還看不出日期或時間，可以再多寫一點，例如「12/20 下午 2 點到 5 點」。', 'warn'); return; }
    if (nl.spaceIds?.length) setMode(nl.spaceIds.length > 1 ? 'all' : nl.spaceIds[0]);
    if (nl.date) {
      setSelected(nl.date);
      const { y, m } = parseYmd(nl.date);
      setMonth({ y, m });
    }
    setForm(f => ({
      ...f,
      title: nl.title && (!f.title || f.title === nlUsedTitle.current) ? nl.title : f.title,
      category: nl.category ?? f.category,
      attendees: nl.attendees ?? f.attendees,
    }));
    if (nl.title) nlUsedTitle.current = nl.title;
    setNlUsed(nlText.trim());
    if (nl.date && nl.start && nl.end) setPendingNl(nl);
    else toast.push(nl.date ? '已跳到這一天，請在下方點選想要的時段。' : '已帶入活動資訊，請在月曆上選日期。', 'ok');
    document.getElementById('slots')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // 等該月份的行事曆載入後，再幫忙選取時段
  useEffect(() => {
    if (!config || !pendingNl?.date || !pendingNl.start || !pendingNl.end) return;
    const { y, m } = parseYmd(pendingNl.date);
    if (y !== month.y || m !== month.m || eventsFor !== `${range.from}|${range.to}`) return;
    const ids = pendingNl.spaceIds?.length ? pendingNl.spaceIds : spacesFor(mode);
    const starts = cellsFor(config, pendingNl.date).filter(s => s >= toMinutes(pendingNl.start!) && s < toMinutes(pendingNl.end!));
    const ok: string[] = [];
    let blocked = 0;
    for (const s of starts) {
      const states = ids.map(id => cellState(config, index, id, pendingNl.date!, s, now));
      if (states.every(x => x === 'free')) ids.forEach(id => ok.push(cellKey(id, pendingNl.date!, s)));
      else blocked++;
    }
    const wanted = (toMinutes(pendingNl.end) - toMinutes(pendingNl.start)) / config.slot_minutes;
    if (ok.length) setPicked(p => [...new Set([...p, ...ok])]);
    if (!starts.length || wanted > starts.length) toast.push(`${dateLabel(pendingNl.date)} 可預約時間為 ${cellsFor(config, pendingNl.date).length ? `${fromMinutes(cellsFor(config, pendingNl.date)[0])}–${fromMinutes(cellsFor(config, pendingNl.date).at(-1)! + config.slot_minutes)}` : '不開放'}，超出的部分沒有選進去。`, 'warn');
    else if (blocked && ok.length) toast.push(`有 ${blocked} 個時段已被預約或已截止，已幫你選好其餘可用的時段。`, 'warn');
    else if (blocked) toast.push('這段時間已被預約或已截止，請在月曆上換個時間。', 'warn');
    else toast.push(`已幫你選好 ${dateLabel(pendingNl.date)} ${pendingNl.start}–${pendingNl.end}。`, 'ok');
    setPendingNl(null);
  }, [config, pendingNl, month, eventsFor, range, index, now, mode, spacesFor, toast]);

  // ── 表單 ──
  const set = <K extends keyof Form>(k: K, v: Form[K]) => { setForm(f => ({ ...f, [k]: v })); setErrors(e => ({ ...e, [k]: undefined })); };
  const capacity = config ? config.spaces.filter(s => blocks.some(b => b.space_id === s.id)).reduce((n, s) => n + s.capacity, 0) : 0;

  const validate = () => {
    const e: typeof errors = {};
    if (!picked.length) e.slots = '請先在月曆上選擇至少一個時段。';
    if (form.title.trim().length < 2) e.title = '請用一句話寫下活動名稱或用途。';
    if (!form.category) e.category = '請選擇活動類型。';
    if (capacity && form.attendees > capacity) e.attendees = `所選空間建議容量約 ${capacity} 人，可改選包場或在備註說明。`;
    if (!form.contact_name.trim()) e.contact_name = '請填寫聯絡人姓名。';
    if (form.phone.replace(/\D/g, '').length < 8) e.phone = '請填寫可以聯絡到你的電話。';
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email.trim())) e.email = '請確認 Email 格式，審核結果會寄到這裡。';
    if (!form.consent) e.consent = '請閱讀並勾選同意個人資料使用說明。';
    setErrors(e);
    return e;
  };

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!config || stage !== 'idle') return;
    setServerError('');
    const e = validate();
    const firstKey = Object.keys(e)[0];
    if (firstKey) {
      document.getElementById(firstKey === 'slots' ? 'slots' : `bk-${firstKey}`)?.focus({ preventScroll: false });
      if (firstKey === 'slots') document.getElementById('slots')?.scrollIntoView({ behavior: 'smooth' });
      toast.push(Object.values(e)[0] as string, 'warn');
      return;
    }
    if (Date.now() - startedAt.current < 2500) { toast.push('請再確認一次資料後送出。', 'warn'); return; }
    setStage('loading');
    try {
      const booking = await rpc<Booking>('booking_submit', {
        p: {
          ...form, title: form.title.trim(), contact_name: form.contact_name.trim(), phone: form.phone.trim(), email: form.email.trim(),
          nl_input: nlUsed, slots: blocks,
        },
      });
      setStage('done');
      await new Promise(r => setTimeout(r, 700));
      setResult(booking);
      setLookupPrefill({ code: booking.code, contact: form.email.trim() });
      setPicked([]);
      loadEvents();
      requestAnimationFrame(() => document.getElementById('form')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    } catch (err) {
      setStage('idle');
      const msg = err instanceof BookingError || err instanceof Error ? err.message : '送出失敗，請稍後再試。';
      setServerError(msg);
      toast.push(msg, 'error');
      if (/佔用|截止|小時前/.test(msg)) loadEvents();
    }
  };

  const restart = () => {
    setResult(null);
    setStage('idle');
    setForm(f => ({ ...EMPTY_FORM, contact_name: f.contact_name, phone: f.phone, email: f.email, organization: f.organization }));
    setNlText('');
    setNlUsed('');
    startedAt.current = Date.now();
    document.getElementById('nl')?.scrollIntoView({ behavior: 'smooth' });
  };

  const formReady = form.title.trim().length >= 2 && !!form.category && !!form.contact_name.trim() && form.phone.replace(/\D/g, '').length >= 8 && /@/.test(form.email) && form.consent;
  const step = result ? 3 : !picked.length ? 0 : formReady ? 2 : 1;

  // ── 月曆 ──
  const maxDate = config ? addDays(today, config.max_days_ahead) : addDays(today, 120);
  const meta = (d: string) => {
    if (!config) return { disabled: true };
    if (d < today || d > maxDate) return { disabled: true };
    const info = dayInfo(config, index, d, now);
    const marks: ('booked' | 'pending' | 'picked')[] = [];
    if (picked.some(k => splitKey(k).date === d)) marks.push('picked');
    if (info.booked) marks.push('booked');
    if (info.pending) marks.push('pending');
    const note = info.disabled ? '' : info.free ? `${info.free} 個空檔` : '已滿';
    return { disabled: info.disabled, marks, note };
  };
  const { y: ty, m: tm } = parseYmd(today);
  const { y: my, m: mm } = parseYmd(maxDate);
  const canPrev = month.y > ty || (month.y === ty && month.m > tm);
  const canNext = month.y < my || (month.y === my && month.m < mm);

  const dayEvents = selected ? eventsOn(events, selected) : [];
  const cells = config && selected ? cellsFor(config, selected) : [];
  const regularToday = config && selected ? config.regular_hours.find(h => h.weekday === weekday(selected)) : undefined;

  return <div className="bk-app">
    <Toasts items={toast.items} />

    {loadError && <div className="bk-wrap"><div className="bk-alert" role="alert">
      <p><b>預約系統暫時連不上。</b>{loadError}</p>
      <p>可以稍後再試，或直接來信 <a href="mailto:rinancommons@gmail.com">rinancommons@gmail.com</a>。</p>
      <button type="button" className="bk-btn ghost" onClick={loadConfig}>重新載入</button>
    </div></div>}

    {/* 1. 一句話預約 */}
    <section className="bk-section" id="nl" aria-labelledby="nl-h">
      <div className="bk-wrap">
        <Reveal className="bk-card bk-nl">
          <div className="bk-sec-head"><span className="bk-no">01</span><div><h2 id="nl-h">用一句話告訴我們</h2><p>寫下日期、時間、人數和想做的事，系統會先幫你整理好；也可以略過，直接在月曆上選。</p></div></div>
          <label className="bk-visually-hidden" htmlFor="bk-nl-input">一句話描述你的預約</label>
          <div className="bk-nl-box">
            <textarea id="bk-nl-input" rows={2} maxLength={300} value={nlText} onChange={e => setNlText(e.target.value)}
              placeholder="例如：下週六下午兩點到五點，室內讀書會，大約 15 人"
              onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) applyNl(); }} />
            <button type="button" className="bk-btn" onClick={applyNl} disabled={!config || !nlText.trim()}>帶入預約 →</button>
          </div>
          <div className="bk-examples" aria-label="範例">
            {EXAMPLES.map(x => <button key={x} type="button" onClick={() => setNlText(x)}>{x}</button>)}
          </div>
          <div className={`bk-parse ${nl && nl.found ? 'show' : ''}`} aria-live="polite">
            {nl && nl.found > 0 && config && <>
              <ul>
                <li className={nl.date ? 'ok' : ''}><small>日期</small>{nl.date ? dateLabel(nl.date, true) : '—'}</li>
                <li className={nl.start ? 'ok' : ''}><small>時間</small>{nl.start ? `${nl.start}–${nl.end}` : '—'}</li>
                <li className={nl.spaceIds ? 'ok' : ''}><small>空間</small>{nl.spaceIds ? spaceNames(nl.spaceIds, config.spaces, true) : '—'}</li>
                <li className={nl.attendees ? 'ok' : ''}><small>人數</small>{nl.attendees ? `${nl.attendees} 人` : '—'}</li>
                <li className={nl.category ? 'ok' : ''}><small>類型</small>{nl.category ?? '—'}</li>
                <li className={nl.title ? 'ok' : ''}><small>名稱</small>{nl.title ?? '—'}</li>
              </ul>
              {nl.hints.length > 0 && <p className="bk-hint">{nl.hints.join('；')}</p>}
            </>}
          </div>
        </Reveal>
      </div>
    </section>

    {/* 2. 月曆與時段 */}
    <section className="bk-section" id="slots" tabIndex={-1} aria-labelledby="slots-h">
      <div className="bk-wrap">
        <div className="bk-sec-head"><span className="bk-no">02</span><div><h2 id="slots-h">選日期與時段</h2><p>點選一格是一小時，可以連續選，也可以分開選不同天。橘點代表已預約、金點代表有人在審核中。</p></div></div>
        <div className="bk-split">
          <Reveal className="bk-card">
            <MonthCalendar month={month} onMonthChange={setMonth} selected={selected} onSelect={setSelected} today={today} meta={meta}
              canPrev={canPrev} canNext={canNext} caption={config ? `開放 ${config.max_days_ahead} 天內預約` : '載入中…'} />
            <ul className="bk-legend" aria-label="圖例">
              <li><i className="picked" />你選的</li><li><i className="booked" />已預約</li><li><i className="pending" />審核中</li>
            </ul>
          </Reveal>

          <Reveal className="bk-card bk-day">
            <div className="bk-day-head">
              <div><small>選擇的日期</small><h3>{selected ? longDateLabel(selected) : '請先選日期'}</h3></div>
              {config && <Segmented label="選擇空間" value={mode} onChange={setMode}
                options={[...config.spaces.map(s => ({ value: s.id, label: s.short_name })), ...(config.spaces.length > 1 ? [{ value: 'all', label: '包場' }] : [])]} />}
            </div>
            {config && <p className="bk-space-note">
              {mode === 'all' ? `同時預約${config.spaces.map(s => s.name).join('與')}，建議容量約 ${config.spaces.reduce((n, s) => n + s.capacity, 0)} 人。` :
                (() => { const s = config.spaces.find(x => x.id === mode); return s ? `${s.description}建議容量約 ${s.capacity} 人。` : ''; })()}
            </p>}
            {regularToday && <p className="bk-regular"><i aria-hidden="true" />這天 {regularToday.opens}–{regularToday.closes} 是固定開放時段，空間同時對一般訪客開放。</p>}
            {!config && !loadError && <div className="bk-skeleton" aria-hidden="true">{Array.from({ length: 8 }, (_, i) => <i key={i} />)}</div>}
            {config && selected && (cells.length ? <div className="bk-slots" role="group" aria-label={`${dateLabel(selected)} 的時段`}>
              {cells.map(start => {
                const st = stateOf(mode, selected, start);
                return <button type="button" key={start} className={`bk-slot ${st}`} aria-pressed={st === 'picked'}
                  aria-label={`${fromMinutes(start)} 到 ${fromMinutes(start + config.slot_minutes)}，${STATE_LABEL[st]}`}
                  aria-disabled={st !== 'free' && st !== 'picked'} onClick={() => toggleCell(selected, start)}>
                  <b>{fromMinutes(start)}</b><span>{STATE_LABEL[st]}</span>
                  {isRegular(config, selected, start) && <em aria-hidden="true" title="固定開放時段" />}
                </button>;
              })}
            </div> : <p className="bk-empty">這一天不開放線上預約，請選其他日期。</p>)}
            {dayEvents.length > 0 && config && <div className="bk-day-events">
              <small>這天已排定</small>
              <ul>{dayEvents.map((e, i) => <li key={i} className={e.state}>
                <span className="mono">{rangeLabel(e.starts_at, e.ends_at).split(' ')[1]}</span>
                <span>{config.spaces.find(s => s.id === e.space_id)?.short_name}</span>
                <b>{e.title ?? (e.state === 'booked' ? '已預約' : '審核中')}</b>
              </li>)}</ul>
            </div>}
          </Reveal>
        </div>
      </div>
    </section>

    {/* 3. 預約籃與基本資料 */}
    <section className="bk-section" id="form" tabIndex={-1} aria-labelledby="form-h">
      <div className="bk-wrap">
        <div className="bk-sec-head"><span className="bk-no">03</span><div><h2 id="form-h">填寫基本資料</h2><p>只收聯絡與審核需要的資料。送出後時段會先保留為「審核中」，稻站確認後以 Email 回覆。</p></div></div>
        <Steps items={['選時段', '填資料', '送出審核', 'Email 回覆']} current={step} />

        {result ? <Reveal className="bk-card bk-success">
          <div className="bk-success-mark" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></div>
          <h3>已送出，等待稻站審核</h3>
          <p>預約編號</p>
          <p className="bk-code">{result.code}</p>
          <ul className="bk-cart">{config && groupBlocks(result.slots.map(s => ({ space_id: s.space_id, date: '', start: s.starts_at, end: s.ends_at })), config.spaces)
            .map(g => <li key={g.start + g.end}><span>{rangeLabel(g.start, g.end)}</span><b>{spaceNames(g.spaceIds, config.spaces)}</b></li>)}</ul>
          <p className="bk-muted">已通知稻站管理者。審核結果會寄到 <b>{lookupPrefill?.contact}</b>。請保留預約編號，之後可以查詢或取消。</p>
          <div className="bk-actions">
            <button type="button" className="bk-btn" onClick={restart}>再預約一筆</button>
            <a className="bk-btn ghost" href="#lookup">查詢這筆預約</a>
          </div>
        </Reveal> : <form className="bk-form" onSubmit={submit} noValidate>
          <div className="bk-card bk-cart-card">
            <div className="bk-cart-head"><h3>預約時段</h3><span className="mono">{picked.length && config ? `共 ${new Set(picked.map(k => { const x = splitKey(k); return `${x.date}|${x.start}`; })).size * config.slot_minutes / 60} 小時` : ''}</span></div>
            {grouped.length ? <ul className="bk-cart">{grouped.map(g => <li key={`${g.date}${g.start}${g.spaceIds.join()}`}>
              <span>{dateLabel(g.date)} <b className="mono">{g.start}–{g.end}</b></span>
              <b>{config ? spaceNames(g.spaceIds, config.spaces) : ''}</b>
              <button type="button" aria-label={`移除 ${dateLabel(g.date)} ${g.start}–${g.end}`} onClick={() => {
                const from = toMinutes(g.start), to = toMinutes(g.end);
                setPicked(p => p.filter(k => { const s = splitKey(k); return !(s.date === g.date && g.spaceIds.includes(s.space_id) && s.start >= from && s.start < to); }));
              }}>×</button>
            </li>)}</ul> : <p className={`bk-empty ${errors.slots ? 'err' : ''}`}>還沒選時段。請在上方月曆點選，或用一句話帶入。</p>}
          </div>

          <div className="bk-card bk-fields">
            <div className="bk-field wide">
              <label htmlFor="bk-title">活動名稱或用途 <em>必填</em></label>
              <input id="bk-title" value={form.title} maxLength={80} onChange={e => set('title', e.target.value)} placeholder="例如：日南讀書會第 3 次聚會" aria-invalid={!!errors.title} aria-describedby={errors.title ? 'bk-title-err' : undefined} />
              {errors.title && <p className="bk-err" id="bk-title-err">{errors.title}</p>}
            </div>
            <div className="bk-field wide">
              <span className="bk-label" id="bk-category-label">活動類型 <em>必填</em></span>
              <div id="bk-category" tabIndex={-1}>{config && <ChipGroup label="活動類型" options={config.categories} value={form.category} onChange={v => set('category', v)} />}</div>
              {errors.category && <p className="bk-err">{errors.category}</p>}
            </div>
            <div className="bk-field">
              <label htmlFor="bk-attendees">預估人數 <em>必填</em></label>
              <Stepper id="bk-attendees" label="預估人數" value={form.attendees} onChange={n => set('attendees', n)} />
              {capacity > 0 && !errors.attendees && <p className="bk-help">所選空間建議容量約 {capacity} 人</p>}
              {errors.attendees && <p className="bk-err">{errors.attendees}</p>}
            </div>
            <div className="bk-field">
              <label htmlFor="bk-organization">單位／團體</label>
              <input id="bk-organization" value={form.organization} maxLength={80} onChange={e => set('organization', e.target.value)} placeholder="個人可不填" autoComplete="organization" />
            </div>
            <div className="bk-field">
              <label htmlFor="bk-contact_name">聯絡人姓名 <em>必填</em></label>
              <input id="bk-contact_name" value={form.contact_name} maxLength={40} onChange={e => set('contact_name', e.target.value)} autoComplete="name" aria-invalid={!!errors.contact_name} />
              {errors.contact_name && <p className="bk-err">{errors.contact_name}</p>}
            </div>
            <div className="bk-field">
              <label htmlFor="bk-phone">手機或電話 <em>必填</em></label>
              <input id="bk-phone" type="tel" inputMode="tel" value={form.phone} maxLength={30} onChange={e => set('phone', e.target.value)} placeholder="0912-345-678" autoComplete="tel" aria-invalid={!!errors.phone} />
              {errors.phone && <p className="bk-err">{errors.phone}</p>}
            </div>
            <div className="bk-field wide">
              <label htmlFor="bk-email">Email <em>必填・審核結果會寄到這裡</em></label>
              <input id="bk-email" type="email" inputMode="email" value={form.email} maxLength={120} onChange={e => set('email', e.target.value)} placeholder="name@example.com" autoComplete="email" aria-invalid={!!errors.email} />
              {errors.email && <p className="bk-err">{errors.email}</p>}
            </div>
            <div className="bk-field wide">
              <label htmlFor="bk-notes">備註</label>
              <textarea id="bk-notes" rows={3} maxLength={1000} value={form.notes} onChange={e => set('notes', e.target.value)} placeholder="需要的設備（投影、桌椅、延長線）、布置與復原時間、是否收費或對外公開等" />
            </div>
            <div className="bk-hp" aria-hidden="true"><label>網站<input tabIndex={-1} autoComplete="off" value={form.website} onChange={e => set('website', e.target.value)} /></label></div>
            <label className="bk-check wide">
              <input type="checkbox" checked={form.public_title} onChange={e => set('public_title', e.target.checked)} />
              <span>核准後，願意把活動名稱顯示在公開行事曆上（不顯示聯絡資料）</span>
            </label>
            <label className={`bk-check wide ${errors.consent ? 'err' : ''}`}>
              <input id="bk-consent" type="checkbox" checked={form.consent} onChange={e => set('consent', e.target.checked)} />
              <span><b>我同意個人資料使用說明</b>：日南稻站（好土文化製造所有限公司）僅以上述資料聯繫與審核本次場地預約，不作其他用途、不提供第三方。你可以隨時來信要求查詢、更正或刪除。</span>
            </label>
            {errors.consent && <p className="bk-err wide">{errors.consent}</p>}
          </div>

          {serverError && <div className="bk-alert" role="alert"><p>{serverError}</p></div>}
          <div className="bk-submit-row">
            <p className="bk-muted">送出不代表預約成功；稻站審核後才會確認。{config && `線上預約需在活動 ${config.min_notice_hours} 小時前送出。`}</p>
            <SubmitButton state={stage}>送出預約申請</SubmitButton>
          </div>
        </form>}
      </div>
    </section>

    {/* 4. 查詢與取消 */}
    <section className="bk-section" id="lookup" aria-labelledby="lookup-h">
      <div className="bk-wrap">
        <div className="bk-sec-head"><span className="bk-no">04</span><div><h2 id="lookup-h">查詢或取消預約</h2><p>輸入預約編號，以及申請時留的 Email 或電話。想改時間，請取消後重新申請，或直接回信給我們。</p></div></div>
        <Lookup prefill={lookupPrefill} onChanged={loadEvents} />
        <p className="bk-more"><Link href="/booking/test/sop/">看完整的預約流程與規則（SOP）→</Link></p>
      </div>
    </section>
  </div>;
}

function Lookup({ prefill, onChanged }: { prefill: { code: string; contact: string } | null; onChanged: () => void }) {
  const [code, setCode] = useState('');
  const [contact, setContact] = useState('');
  const [booking, setBooking] = useState<Booking | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [reason, setReason] = useState('');
  useEffect(() => { if (prefill) { setCode(prefill.code); setContact(prefill.contact); } }, [prefill]);

  const find = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError(''); setBusy(true); setConfirm(false);
    try { setBooking(await rpc<Booking>('booking_lookup', { p_code: code.trim(), p_contact: contact.trim() })); }
    catch (err) { setBooking(null); setError(err instanceof Error ? err.message : '查詢失敗'); }
    finally { setBusy(false); }
  };
  const cancel = async () => {
    if (!confirm) { setConfirm(true); return; }
    setBusy(true); setError('');
    try { setBooking(await rpc<Booking>('booking_cancel', { p_code: code.trim(), p_contact: contact.trim(), p_reason: reason })); setConfirm(false); onChanged(); }
    catch (err) { setError(err instanceof Error ? err.message : '取消失敗'); }
    finally { setBusy(false); }
  };
  const upcoming = booking && booking.slots.length > 0 && new Date(booking.slots[0].starts_at).getTime() > Date.now();

  return <div className="bk-card bk-lookup">
    <form onSubmit={find} className="bk-lookup-form">
      <div className="bk-field"><label htmlFor="bk-lookup-code">預約編號</label>
        <input id="bk-lookup-code" value={code} onChange={e => setCode(e.target.value.toUpperCase())} placeholder="RN1220-AB12" className="mono" autoComplete="off" /></div>
      <div className="bk-field"><label htmlFor="bk-lookup-contact">Email 或電話</label>
        <input id="bk-lookup-contact" value={contact} onChange={e => setContact(e.target.value)} autoComplete="email" /></div>
      <button type="submit" className="bk-btn" disabled={busy || !code.trim() || !contact.trim()}>{busy && !confirm ? '查詢中…' : '查詢'}</button>
    </form>
    {error && <p className="bk-err" role="alert">{error}</p>}
    {booking && <div className="bk-lookup-result">
      <div className="bk-row"><StatusBadge status={booking.status} /><b>{booking.title}</b><span className="bk-muted">{booking.category}・{booking.attendees} 人</span></div>
      <ul className="bk-cart">{booking.slots.map((s, i) => <li key={i}><span>{rangeLabel(s.starts_at, s.ends_at)}</span><b>{s.space}</b></li>)}</ul>
      {booking.decision_note && <p className="bk-note">稻站留言：{booking.decision_note}</p>}
      {(booking.status === 'pending' || booking.status === 'approved') && upcoming && <div className="bk-cancel">
        {confirm && <input value={reason} onChange={e => setReason(e.target.value)} maxLength={300} placeholder="取消原因（選填）" aria-label="取消原因" />}
        <button type="button" className={`bk-btn ${confirm ? 'danger' : 'ghost'}`} onClick={cancel} disabled={busy}>{confirm ? '確定取消這筆預約' : '取消預約'}</button>
        {confirm && <button type="button" className="bk-btn ghost" onClick={() => setConfirm(false)}>先不要</button>}
      </div>}
    </div>}
  </div>;
}

