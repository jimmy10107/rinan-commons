'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  BookingError, loadSession, refreshSession, rpc, saveSession, signIn, signOut, STATUS_LABEL,
  type Booking, type BookingConfig, type BookingStatus, type Session,
} from '../lib/api';
import { addDays, dateLabel, fromMinutes, localOf, longDateLabel, parseYmd, rangeLabel, timestampLabel, todayYmd, toMinutes } from '../lib/time';
import { parseBookingText } from '../lib/nl-parse';
import { indexEvents, spaceNames } from '../lib/availability';
import { MonthCalendar } from '../calendar';
import { Segmented, StatusBadge, Stepper, SubmitButton, Toasts, useToast } from '../ui';

type Tab = 'pending' | 'calendar' | 'create' | 'all' | 'settings';
const KIND_LABEL: Record<string, string> = { admin_new: '新預約通知', admin_cancel: '取消通知', applicant_decision: '寄給申請人' };
const NOTIF_LABEL: Record<string, string> = { queued: '排隊中', sending: '寄送中', sent: '已寄出', failed: '寄送失敗' };

export function AdminApp() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [config, setConfig] = useState<BookingConfig | null>(null);
  const [list, setList] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<Tab>('pending');
  const toast = useToast();

  useEffect(() => { setSession(loadSession()); setReady(true); }, []);

  /** 取得有效 token，快過期就先更新 */
  const token = useCallback(async () => {
    let s = session;
    if (!s) throw new BookingError('請先登入。', 401);
    if (s.expires_at - Date.now() < 60_000) {
      try { s = await refreshSession(s); setSession(s); saveSession(s); }
      catch { setSession(null); saveSession(null); throw new BookingError('登入已過期，請重新登入。', 401); }
    }
    return s.access_token;
  }, [session]);

  const call = useCallback(async <T,>(name: string, args: Record<string, unknown> = {}) => {
    try { return await rpc<T>(name, args, await token()); }
    catch (e) {
      if (e instanceof BookingError && (e.status === 401 || /登入/.test(e.message))) { setSession(null); saveSession(null); }
      throw e;
    }
  }, [token]);

  const reload = useCallback(async () => {
    setLoading(true);
    try { setList(await call<Booking[]>('booking_admin_list')); }
    catch (e) { toast.push(e instanceof Error ? e.message : '載入失敗', 'error'); }
    finally { setLoading(false); }
  }, [call, toast]);

  useEffect(() => {
    if (!session) { setIsAdmin(null); return; }
    let alive = true;
    (async () => {
      try {
        const [me, cfg] = await Promise.all([call<{ email: string; is_admin: boolean }>('booking_admin_me'), rpc<BookingConfig>('booking_config')]);
        if (!alive) return;
        setIsAdmin(me.is_admin);
        setConfig(cfg);
        if (me.is_admin) reload();
      } catch (e) {
        if (alive) toast.push(e instanceof Error ? e.message : '登入檢查失敗', 'error');
      }
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.access_token]);

  const logout = async () => { await signOut(session); setSession(null); saveSession(null); setList([]); };

  const decide = async (b: Booking, action: 'approve' | 'reject' | 'cancel', note: string, notify: boolean) => {
    try {
      const updated = await call<Booking>('booking_admin_decide', { p_code: b.code, p_action: action, p_note: note, p_notify: notify });
      setList(l => l.map(x => (x.code === b.code ? updated : x)));
      toast.push(`${b.code} 已${STATUS_LABEL[updated.status]}${notify && b.source === 'public' && b.email ? '，系統會寄信通知申請人' : ''}。`);
      return true;
    } catch (e) { toast.push(e instanceof Error ? e.message : '操作失敗', 'error'); return false; }
  };
  const retry = async (id: number) => {
    try { await call('booking_admin_retry', { p_notification: id }); toast.push('已重新排入寄送，稍後重新整理看看結果。'); window.setTimeout(reload, 4000); }
    catch (e) { toast.push(e instanceof Error ? e.message : '重寄失敗', 'error'); }
  };

  const pending = useMemo(() => list.filter(b => b.status === 'pending').sort((a, b) => a.created_at.localeCompare(b.created_at)), [list]);
  const failed = useMemo(() => list.flatMap(b => (b.notifications ?? []).filter(n => n.status === 'failed').map(n => ({ n, b }))), [list]);

  if (!ready) return <div className="bk-wrap bk-section"><div className="bk-card bk-skeleton" aria-hidden="true"><i /><i /><i /></div></div>;
  if (!session) return <div className="bk-wrap bk-section"><Toasts items={toast.items} /><Login onDone={s => { setSession(s); saveSession(s); }} /></div>;

  return <div className="bk-app">
    <Toasts items={toast.items} />
    <section className="bk-section">
      <div className="bk-wrap">
        <div className="bk-admin-bar">
          <p>已登入：<b>{session.email}</b>{loading && '・更新中…'}</p>
          <div className="bk-admin-actions">
            <button type="button" className="bk-btn ghost small" onClick={reload}>重新整理</button>
            <button type="button" className="bk-btn ghost small" onClick={logout}>登出</button>
          </div>
        </div>
        {isAdmin === false && <div className="bk-alert" role="alert"><p>這個帳號沒有預約管理權限。請用稻站管理帳號登入，或請管理者把你的 Email 加入名單。</p></div>}
        {isAdmin && config && <>
          <div className="bk-admin-tabs">
            <Segmented<Tab> label="管理功能" value={tab} onChange={setTab} options={[
              { value: 'pending', label: <>待審核{pending.length > 0 && <span className="bk-count">{pending.length}</span>}</> },
              { value: 'calendar', label: '行事曆' },
              { value: 'create', label: '新增活動' },
              { value: 'all', label: '全部紀錄' },
              { value: 'settings', label: <>通知與訂閱{failed.length > 0 && <span className="bk-count">{failed.length}</span>}</> },
            ]} />
          </div>
          {tab === 'pending' && (pending.length ? <div className="bk-req-list">{pending.map(b => <RequestCard key={b.code} b={b} config={config} onDecide={decide} onRetry={retry} />)}</div>
            : <div className="bk-card"><p className="bk-empty">目前沒有待審核的預約。新的申請會寄到 Gmail，也會出現在這裡。</p></div>)}
          {tab === 'calendar' && <AdminCalendar list={list} config={config} onDecide={decide} onRetry={retry} />}
          {tab === 'create' && <CreateForm config={config} list={list} call={call} onCreated={b => { setList(l => [b, ...l]); toast.push(`已直接加入行事曆：${b.title}（${b.code}）`); setTab('calendar'); }} onError={m => toast.push(m, 'error')} />}
          {tab === 'all' && <AllRecords list={list} config={config} onDecide={decide} onRetry={retry} />}
          {tab === 'settings' && <Settings call={call} failed={failed} onRetry={retry} />}
        </>}
      </div>
    </section>
  </div>;
}

function Login({ onDone }: { onDone: (s: Session) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [state, setState] = useState<'idle' | 'loading' | 'done'>('idle');
  const [error, setError] = useState('');
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(''); setState('loading');
    try { const s = await signIn(email.trim(), password); setState('done'); window.setTimeout(() => onDone(s), 500); }
    catch (err) { setState('idle'); setError(err instanceof Error ? err.message : '登入失敗'); }
  };
  return <form className="bk-card bk-login" onSubmit={submit}>
    <h2>管理者登入</h2>
    <p className="bk-muted">使用稻站的管理帳號（與叫號系統相同）登入，就能審核預約、直接把活動排進行事曆。</p>
    <div className="bk-field"><label htmlFor="bk-admin-email">Email</label><input id="bk-admin-email" type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} required /></div>
    <div className="bk-field"><label htmlFor="bk-admin-pass">密碼</label><input id="bk-admin-pass" type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required /></div>
    {error && <p className="bk-err" role="alert">{error}</p>}
    <SubmitButton state={state}>登入</SubmitButton>
  </form>;
}

type DecideFn = (b: Booking, action: 'approve' | 'reject' | 'cancel', note: string, notify: boolean) => Promise<boolean>;

function RequestCard({ b, config, onDecide, onRetry, compact = false }: { b: Booking; config: BookingConfig; onDecide: DecideFn; onRetry: (id: number) => void; compact?: boolean }) {
  const [note, setNote] = useState('');
  const [notify, setNotify] = useState(true);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<'' | 'reject' | 'cancel'>('');
  const act = async (action: 'approve' | 'reject' | 'cancel') => {
    if ((action === 'reject' || action === 'cancel') && confirm !== action) { setConfirm(action); return; }
    setBusy(true);
    const ok = await onDecide(b, action, note, notify);
    setBusy(false);
    if (ok) { setNote(''); setConfirm(''); }
  };
  const canNotify = b.source === 'public' && !!b.email;
  const upcoming = b.slots.some(s => new Date(s.ends_at).getTime() > Date.now());
  const slotLines = groupSlots(b, config);
  return <article className="bk-card bk-req">
    <div className="bk-req-top">
      <StatusBadge status={b.status} />
      <h3>{b.title}</h3>
      <span className="code">{b.code}</span>
      <span className="src">{b.source === 'admin' ? '管理者建立' : '線上申請'}</span>
    </div>
    <ul className="bk-cart">{slotLines.map(l => <li key={l.key}><span>{l.when}</span><b>{l.where}</b></li>)}</ul>
    <dl className="bk-req-meta">
      <div><dt>類型・人數</dt><dd>{b.category}・{b.attendees} 人</dd></div>
      <div><dt>聯絡人</dt><dd>{b.contact_name}{b.organization ? `（${b.organization}）` : ''}</dd></div>
      {b.phone && <div><dt>電話</dt><dd><a href={`tel:${b.phone.replace(/[^\d+]/g, '')}`}>{b.phone}</a></dd></div>}
      {b.email && <div><dt>Email</dt><dd><a href={`mailto:${b.email}?subject=${encodeURIComponent(`日南稻站預約 ${b.code}`)}`}>{b.email}</a></dd></div>}
      <div><dt>送出時間</dt><dd>{timestampLabel(b.created_at)}</dd></div>
      <div><dt>行事曆</dt><dd>{b.public_title ? '公開活動名稱' : '只顯示已預約'}</dd></div>
      {!compact && b.notes && <div style={{ gridColumn: '1 / -1' }}><dt>備註</dt><dd>{b.notes}</dd></div>}
      {!compact && b.nl_input && <div style={{ gridColumn: '1 / -1' }}><dt>一句話描述</dt><dd>「{b.nl_input}」</dd></div>}
      {b.decision_note && <div style={{ gridColumn: '1 / -1' }}><dt>給申請人的留言</dt><dd>{b.decision_note}</dd></div>}
      {b.cancel_reason && <div style={{ gridColumn: '1 / -1' }}><dt>取消原因</dt><dd>{b.cancel_reason}</dd></div>}
    </dl>
    {(b.notifications?.length ?? 0) > 0 && <div className="bk-notif">{b.notifications!.map(n => <span key={n.id} className={n.status} title={n.last_error ?? ''}>
      {KIND_LABEL[n.kind] ?? n.kind}：{NOTIF_LABEL[n.status] ?? n.status}
      {n.status !== 'sending' && <button type="button" onClick={() => onRetry(n.id)}>{n.status === 'sent' ? '再寄一次' : '重寄'}</button>}
    </span>)}</div>}
    {b.notifications?.some(n => n.status === 'failed') && <p className="bk-err">{b.notifications.find(n => n.status === 'failed')?.last_error}</p>}
    {(b.status === 'pending' || (b.status === 'approved' && upcoming) || b.status === 'rejected') && <div className="bk-admin-note">
      <textarea value={note} onChange={e => setNote(e.target.value)} maxLength={1000} aria-label="給申請人的留言"
        placeholder={canNotify ? '給申請人的留言（會寫在通知信裡，例如提早 15 分鐘到、場地復原方式）' : '備註（管理者建立的活動不會寄信）'} />
      <div className="bk-admin-actions">
        {canNotify && <label><input type="checkbox" checked={notify} onChange={e => setNotify(e.target.checked)} />寄信通知申請人</label>}
        {b.status === 'pending' && <>
          <button type="button" className="bk-btn small" disabled={busy} onClick={() => act('approve')}>核准</button>
          <button type="button" className={`bk-btn small ${confirm === 'reject' ? 'danger' : 'ghost'}`} disabled={busy} onClick={() => act('reject')}>{confirm === 'reject' ? '確定婉拒' : '婉拒'}</button>
        </>}
        {b.status === 'rejected' && <button type="button" className="bk-btn small ghost" disabled={busy} onClick={() => act('approve')}>改為核准</button>}
        {b.status === 'approved' && upcoming && <button type="button" className={`bk-btn small ${confirm === 'cancel' ? 'danger' : 'ghost'}`} disabled={busy} onClick={() => act('cancel')}>{confirm === 'cancel' ? '確定取消並釋出時段' : '取消預約'}</button>}
      </div>
    </div>}
  </article>;
}

function groupSlots(b: Booking, config: BookingConfig) {
  const map = new Map<string, { key: string; when: string; ids: string[] }>();
  for (const s of b.slots) {
    const key = `${s.starts_at}|${s.ends_at}`;
    const cur = map.get(key) ?? { key, when: rangeLabel(s.starts_at, s.ends_at), ids: [] };
    cur.ids.push(s.space_id);
    map.set(key, cur);
  }
  return [...map.values()].map(g => ({ ...g, where: spaceNames(g.ids, config.spaces) }));
}

function AdminCalendar({ list, config, onDecide, onRetry }: { list: Booking[]; config: BookingConfig; onDecide: DecideFn; onRetry: (id: number) => void }) {
  const today = todayYmd();
  const [month, setMonth] = useState(() => { const { y, m } = parseYmd(today); return { y, m }; });
  const [selected, setSelected] = useState(today);
  const [open, setOpen] = useState<string | null>(null);
  const active = useMemo(() => list.filter(b => b.status === 'approved' || b.status === 'pending'), [list]);
  const events = useMemo(() => active.flatMap(b => b.slots.map(s => ({ ...s, state: (b.status === 'approved' ? 'booked' : 'pending') as 'booked' | 'pending', code: b.code }))), [active]);
  const index = useMemo(() => indexEvents(events), [events]);
  const dayItems = useMemo(() => {
    const codes = new Set((index.get(selected) ?? []).map(e => e.code));
    return active.filter(b => codes.has(b.code)).sort((a, b) => a.slots[0].starts_at.localeCompare(b.slots[0].starts_at));
  }, [active, index, selected]);
  return <div className="bk-split">
    <div className="bk-card">
      <MonthCalendar month={month} onMonthChange={setMonth} selected={selected} onSelect={d => { setSelected(d); setOpen(null); }} today={today}
        meta={d => { const ev = index.get(d) ?? []; return { marks: [...(ev.some(e => e.state === 'booked') ? ['booked' as const] : []), ...(ev.some(e => e.state === 'pending') ? ['pending' as const] : [])], note: ev.length ? `${new Set(ev.map(e => e.code)).size} 筆活動` : '' }; }}
        caption="點日期看當天安排" />
      <ul className="bk-legend"><li><i className="booked" />已核准</li><li><i className="pending" />審核中</li></ul>
    </div>
    <div className="bk-card">
      <div className="bk-day-head"><div><small>當天安排</small><h3>{longDateLabel(selected)}</h3></div></div>
      {dayItems.length ? <div className="bk-timeline">{dayItems.map(b => {
        const slots = b.slots.filter(s => localOf(s.starts_at).date === selected);
        const first = slots[0] ?? b.slots[0];
        return <div key={b.code}>
          <button type="button" className={b.status} aria-expanded={open === b.code} onClick={() => setOpen(open === b.code ? null : b.code)}>
            <span className="mono">{rangeLabel(first.starts_at, slots.at(-1)?.ends_at ?? first.ends_at).split(' ')[1]}</span>
            <span><b>{b.title}</b>　<span className="bk-muted">{spaceNames([...new Set(slots.map(s => s.space_id))], config.spaces, true)}・{b.contact_name}</span></span>
            <StatusBadge status={b.status} />
          </button>
          {open === b.code && <div style={{ marginTop: 8 }}><RequestCard b={b} config={config} onDecide={onDecide} onRetry={onRetry} compact /></div>}
        </div>;
      })}</div> : <p className="bk-empty">這天沒有活動。可以到「新增活動」直接排進行事曆。</p>}
    </div>
  </div>;
}

function AllRecords({ list, config, onDecide, onRetry }: { list: Booking[]; config: BookingConfig; onDecide: DecideFn; onRetry: (id: number) => void }) {
  const [status, setStatus] = useState<'all' | BookingStatus>('all');
  const [q, setQ] = useState('');
  const [when, setWhen] = useState<'upcoming' | 'past' | 'any'>('upcoming');
  const now = Date.now();
  const rows = list.filter(b => (status === 'all' || b.status === status)
    && (when === 'any' || (when === 'upcoming' ? b.slots.some(s => new Date(s.ends_at).getTime() > now) : b.slots.every(s => new Date(s.ends_at).getTime() <= now)))
    && (!q.trim() || [b.code, b.title, b.contact_name, b.email, b.phone, b.organization].some(v => (v ?? '').toLowerCase().includes(q.trim().toLowerCase()))))
    .sort((a, b) => (when === 'past' ? -1 : 1) * (a.slots[0]?.starts_at ?? '').localeCompare(b.slots[0]?.starts_at ?? ''));
  return <>
    <div className="bk-card bk-filters">
      <div className="bk-field"><label htmlFor="bk-q">搜尋</label><input id="bk-q" value={q} onChange={e => setQ(e.target.value)} placeholder="編號、名稱、聯絡人、電話" /></div>
      <div className="bk-field"><label htmlFor="bk-s">狀態</label><select id="bk-s" value={status} onChange={e => setStatus(e.target.value as typeof status)}>
        <option value="all">全部</option>{(Object.keys(STATUS_LABEL) as BookingStatus[]).map(s => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</select></div>
      <div className="bk-field"><label htmlFor="bk-w">時間</label><select id="bk-w" value={when} onChange={e => setWhen(e.target.value as typeof when)}>
        <option value="upcoming">尚未結束</option><option value="past">已結束</option><option value="any">全部</option></select></div>
    </div>
    <p className="bk-muted">共 {rows.length} 筆</p>
    <div className="bk-req-list">{rows.map(b => <RequestCard key={b.code} b={b} config={config} onDecide={onDecide} onRetry={onRetry} compact />)}</div>
  </>;
}

function CreateForm({ config, list, call, onCreated, onError }: {
  config: BookingConfig; list: Booking[];
  call: <T>(name: string, args?: Record<string, unknown>) => Promise<T>;
  onCreated: (b: Booking) => void; onError: (m: string) => void;
}) {
  const today = todayYmd();
  const [nl, setNl] = useState('');
  const [date, setDate] = useState(addDays(today, 1));
  const [space, setSpace] = useState(config.spaces[0]?.id ?? 'indoor');
  const [start, setStart] = useState('14:00');
  const [end, setEnd] = useState('17:00');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(config.categories[0] ?? '');
  const [attendees, setAttendees] = useState(10);
  const [contact, setContact] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [state, setState] = useState<'idle' | 'loading' | 'done'>('idle');
  const times = Array.from({ length: (24 * 60) / config.slot_minutes + 1 }, (_, i) => fromMinutes(i * config.slot_minutes)).filter(t => t >= '06:00');
  const categories = [...config.categories, '休館／保留'];

  const applyNl = () => {
    const r = parseBookingText(nl, { today, spaces: config.spaces, categories, slotMinutes: config.slot_minutes });
    if (r.date) setDate(r.date);
    if (r.start) setStart(r.start);
    if (r.end) setEnd(r.end);
    if (r.spaceIds) setSpace(r.spaceIds.length > 1 ? 'all' : r.spaceIds[0]);
    if (r.title) setTitle(r.title);
    if (r.category) setCategory(r.category);
    if (r.attendees) setAttendees(r.attendees);
  };

  const ids = space === 'all' ? config.spaces.map(s => s.id) : [space];
  const conflicts = list.filter(b => (b.status === 'approved' || b.status === 'pending') && b.slots.some(s => {
    const a = localOf(s.starts_at), z = localOf(s.ends_at, true);
    return ids.includes(s.space_id) && a.date === date && a.minutes < toMinutes(end) && z.minutes > toMinutes(start);
  }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) { onError('請填寫活動名稱。'); return; }
    if (toMinutes(end) <= toMinutes(start)) { onError('結束時間需晚於開始時間。'); return; }
    setState('loading');
    try {
      const b = await call<Booking>('booking_admin_create', { p: {
        title: title.trim(), category, attendees, contact_name: contact, phone, email, notes, nl_input: nl, public_title: isPublic,
        slots: ids.map(id => ({ space_id: id, date, start, end: end === '00:00' ? '24:00' : end })),
      } });
      setState('done');
      window.setTimeout(() => { setState('idle'); setTitle(''); setNl(''); onCreated(b); }, 600);
    } catch (err) { setState('idle'); onError(err instanceof Error ? err.message : '建立失敗'); }
  };

  return <form className="bk-card" onSubmit={submit}>
    <div className="bk-sec-head"><span className="bk-no">＋</span><div><h2>新增活動（直接上行事曆）</h2><p>管理者建立的活動不需審核，送出後立即佔用時段並顯示在行事曆；不受線上預約的開放時間與提前天數限制。</p></div></div>
    <div className="bk-nl-box" style={{ marginBottom: 16 }}>
      <textarea rows={1} value={nl} onChange={e => setNl(e.target.value)} placeholder="一句話帶入，例如：12/27 晚上七點到九點 電影之夜 室內 20 人" aria-label="一句話帶入" />
      <button type="button" className="bk-btn" onClick={applyNl} disabled={!nl.trim()}>帶入</button>
    </div>
    <div className="bk-create-grid">
      <div className="bk-field"><label htmlFor="c-date">日期</label><input id="c-date" type="date" value={date} onChange={e => setDate(e.target.value)} required /></div>
      <div className="bk-field"><label htmlFor="c-space">空間</label><select id="c-space" value={space} onChange={e => setSpace(e.target.value)}>
        {config.spaces.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}{config.spaces.length > 1 && <option value="all">包場（全部空間）</option>}</select></div>
      <div className="bk-field"><label htmlFor="c-start">開始</label><select id="c-start" value={start} onChange={e => setStart(e.target.value)}>{times.slice(0, -1).map(t => <option key={t}>{t}</option>)}</select></div>
      <div className="bk-field"><label htmlFor="c-end">結束</label><select id="c-end" value={end} onChange={e => setEnd(e.target.value)}>{times.slice(1).map(t => <option key={t}>{t === '24:00' ? '24:00' : t}</option>)}</select></div>
      <div className="bk-field wide2"><label htmlFor="c-title">活動名稱</label><input id="c-title" value={title} onChange={e => setTitle(e.target.value)} maxLength={80} required placeholder="例如：電影之夜、休館整理" /></div>
      <div className="bk-field"><label htmlFor="c-cat">類型</label><select id="c-cat" value={category} onChange={e => setCategory(e.target.value)}>{categories.map(c => <option key={c}>{c}</option>)}</select></div>
      <div className="bk-field"><label htmlFor="c-att">人數</label><Stepper id="c-att" label="人數" value={attendees} onChange={setAttendees} /></div>
      <div className="bk-field"><label htmlFor="c-contact">聯絡人（選填）</label><input id="c-contact" value={contact} onChange={e => setContact(e.target.value)} maxLength={40} placeholder="預設：日南稻站" /></div>
      <div className="bk-field"><label htmlFor="c-phone">電話（選填）</label><input id="c-phone" value={phone} onChange={e => setPhone(e.target.value)} maxLength={30} /></div>
      <div className="bk-field wide2"><label htmlFor="c-email">Email（選填）</label><input id="c-email" type="email" value={email} onChange={e => setEmail(e.target.value)} maxLength={120} /></div>
      <div className="bk-field wide2" style={{ gridColumn: '1 / -1' }}><label htmlFor="c-notes">內部備註</label><textarea id="c-notes" rows={2} value={notes} onChange={e => setNotes(e.target.value)} maxLength={1000} /></div>
    </div>
    <label className="bk-check" style={{ marginTop: 14 }}><input type="checkbox" checked={isPublic} onChange={e => setIsPublic(e.target.checked)} /><span>在公開行事曆顯示活動名稱（例如對外活動）；取消勾選則只顯示「已預約」。</span></label>
    {conflicts.length > 0 && <div className="bk-alert" style={{ marginTop: 14 }}><p>這段時間已有：{conflicts.map(c => `${c.title}（${STATUS_LABEL[c.status]}・${c.code}）`).join('、')}。請先調整或取消原本的預約。</p></div>}
    <div className="bk-submit-row" style={{ marginTop: 14 }}>
      <p className="bk-muted">{dateLabel(date)} {start}–{end}｜{spaceNames(ids, config.spaces)}</p>
      <SubmitButton state={state}>加入行事曆</SubmitButton>
    </div>
  </form>;
}

function Settings({ call, failed, onRetry }: { call: <T>(name: string, args?: Record<string, unknown>) => Promise<T>; failed: { n: NonNullable<Booking['notifications']>[number]; b: Booking }[]; onRetry: (id: number) => void }) {
  const [url, setUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const getUrl = async () => { try { setUrl((await call<{ url: string }>('booking_admin_feed')).url); } catch { /* 錯誤已由 call 顯示 */ } };
  const copy = async () => { try { await navigator.clipboard.writeText(url); setCopied(true); window.setTimeout(() => setCopied(false), 1800); } catch { /* 部分瀏覽器不允許，使用者可手動複製 */ } };
  return <div className="bk-rules">
    <div className="bk-card" style={{ gridColumn: 'span 2' }}>
      <h3>訂閱到 Google 日曆</h3>
      <p>已核准的預約會同步成一個私密的行事曆網址。在 Google 日曆左側「其他日曆」按＋ →「透過網址新增」，貼上這個網址即可（Google 約每幾小時更新一次）。這個網址含聯絡資料，請勿公開分享。</p>
      {url ? <div className="bk-copy" style={{ marginTop: 12 }}><input readOnly value={url} aria-label="行事曆訂閱網址" onFocus={e => e.currentTarget.select()} /><button type="button" className="bk-btn small" onClick={copy}>{copied ? '已複製' : '複製'}</button></div>
        : <button type="button" className="bk-btn small" style={{ marginTop: 12 }} onClick={getUrl}>顯示訂閱網址</button>}
    </div>
    <div className="bk-card">
      <h3>Gmail 通知</h3>
      <p>新預約與取消會寄到 rinancommons@gmail.com；核准或婉拒時會寄信給申請人。{failed.length ? `目前有 ${failed.length} 封寄送失敗。` : '目前沒有寄送失敗的信件。'}</p>
    </div>
    {failed.length > 0 && <div className="bk-card" style={{ gridColumn: '1 / -1' }}>
      <h3>寄送失敗的通知</h3>
      <ul className="bk-cart">{failed.map(({ n, b }) => <li key={n.id}><span>{b.code}・{KIND_LABEL[n.kind] ?? n.kind}</span><b className="bk-err">{n.last_error}</b><button type="button" aria-label="重寄" onClick={() => onRetry(n.id)}>↻</button></li>)}</ul>
      <p className="bk-muted">若顯示「尚未設定 GMAIL_APP_PASSWORD」，請依 <Link href="/booking/test/sop/#setup">SOP 的設定步驟</Link> 建立 Gmail 應用程式密碼後再按重寄。</p>
    </div>}
  </div>;
}
