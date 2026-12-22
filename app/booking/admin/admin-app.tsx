'use client';
// 預約管理後台（簡易版，2026-12-09）：和借場地頁同一套樣子——大字、大按鈕、單欄，手機上一隻手就能審核。
// 四個分頁：等你確認、行事曆（含放進 Google 日曆）、排活動、全部紀錄；有通知信沒寄出去時，最上方會提醒並可重寄。
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookingError, loadSession, refreshSession, rpc, saveSession, signIn, signOut, STATUS_LABEL, mfaFactors, mfaEnroll, mfaVerify, mfaAbandon,
  type Booking, type BookingConfig, type BookingStatus, type Session, type MfaState, type MfaFactor, type MfaEnrollment,
} from '../lib/api';
import { addDays, dateLabel, fromMinutes, localOf, parseYmd, sayDate, sayTime, timestampLabel, todayYmd, toMinutes } from '../lib/time';
import { parseBookingText } from '../lib/nl-parse';
import { indexEvents, spaceNames } from '../lib/availability';
import { look, peopleOf, SPACE_ICON } from '../lib/space';
import { MonthCalendar } from '../calendar';
import { StatusBadge, Stepper, SubmitButton, Toasts, useToast } from '../ui';

type Tab = 'pending' | 'calendar' | 'create' | 'all';
type Call = <T>(name: string, args?: Record<string, unknown>) => Promise<T>;
type Action = 'approve' | 'reject' | 'cancel';
type DecideFn = (b: Booking, action: Action, note: string, notify: boolean) => Promise<boolean>;
type Notif = NonNullable<Booking['notifications']>[number];
type Shared = { config: BookingConfig; today: string; onDecide: DecideFn; onRetry: (id: number) => void; onPublic: (b: Booking, value: boolean) => Promise<boolean> };

const TABS: { id: Tab; icon: string; label: string }[] = [
  { id: 'pending', icon: '📬', label: '等你確認' },
  { id: 'calendar', icon: '📅', label: '行事曆' },
  { id: 'create', icon: '➕', label: '排活動' },
  { id: 'all', icon: '🗂️', label: '全部紀錄' },
];
const KIND_LABEL: Record<string, string> = { admin_new: '新申請通知（寄給稻站）', admin_cancel: '取消通知（寄給稻站）', applicant_decision: '結果通知（寄給申請人）' };
const NOTIF_LABEL: Record<string, string> = { queued: '排隊中', sending: '寄送中', sent: '已寄出', failed: '沒寄出去' };
const DONE_WORD: Record<Action, string> = { approve: '核准', reject: '婉拒', cancel: '取消' };
const errText = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);
const isUpcoming = (b: Booking, now = Date.now()) => b.slots.some(s => new Date(s.ends_at).getTime() > now);
const firstStart = (b: Booking) => b.slots.reduce((m, s) => (s.starts_at < m ? s.starts_at : m), b.slots[0]?.starts_at ?? '');

/** 打開本頁最下方的某一段操作說明並捲過去 */
function openGuide(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  el.setAttribute('open', '');
  el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

export function AdminApp() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [mfa, setMfa] = useState<MfaState | null>(null);
  const [config, setConfig] = useState<BookingConfig | null>(null);
  const [list, setList] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<Tab>('pending');
  const [calDate, setCalDate] = useState(() => todayYmd());
  const [createDate, setCreateDate] = useState<string | null>(null);
  const toast = useToast();
  const today = todayYmd();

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
    catch (e) { toast.push(errText(e, '載入失敗'), 'error'); }
    finally { setLoading(false); }
  }, [call, toast]);

  useEffect(() => {
    if (!session) { setIsAdmin(null); setMfa(null); return; }
    let alive = true;
    (async () => {
      try {
        const [me, cfg] = await Promise.all([call<MfaState>('booking_admin_mfa_state'), rpc<BookingConfig>('booking_config')]);
        if (!alive) return;
        setIsAdmin(me.is_admin); setMfa(me);
        setConfig(cfg);
        if (me.is_admin && (!me.enrolled || me.aal==='aal2')) reload();
        else setList([]);
      } catch (e) {
        if (alive) toast.push(errText(e, '登入檢查失敗'), 'error');
      }
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.access_token]);

  const logout = async () => { await signOut(session); setSession(null); saveSession(null); setList([]); setTab('pending'); };

  const decide: DecideFn = async (b, action, note, notify) => {
    try {
      const updated = await call<Booking>('booking_admin_decide', { p_code: b.code, p_action: action, p_note: note, p_notify: notify });
      setList(l => l.map(x => (x.code === b.code ? updated : x)));
      const mail = notify && b.source === 'public' && b.email ? '，會寄信告訴申請人' : '';
      toast.push(`No. ${b.code}「${b.title}」已${DONE_WORD[action]}${mail}。`);
      return true;
    } catch (e) { toast.push(errText(e, '沒有成功，請再試一次'), 'error'); return false; }
  };
  // 公開行事曆上要不要顯示這筆的活動名稱（名字、電話、Email 本來就不會公開）
  const setPublic = async (b: Booking, value: boolean) => {
    try {
      const updated = await call<Booking>('booking_admin_set_public_title', { p_code: b.code, p_public: value });
      setList(l => l.map(x => (x.code === b.code ? updated : x)));
      toast.push(`No. ${b.code} ${value ? '的活動名稱會顯示在場地行事曆上' : '在場地行事曆上只顯示「已借出」'}。`);
      return true;
    } catch (e) { toast.push(errText(e, '沒有成功，請再試一次'), 'error'); return false; }
  };
  const retry = async (id: number) => {
    try { await call('booking_admin_retry', { p_notification: id }); toast.push('已經重新寄出，過一下按「重新整理」看結果。'); window.setTimeout(reload, 4000); }
    catch (e) { toast.push(errText(e, '重寄失敗'), 'error'); }
  };

  const pending = useMemo(() => list.filter(b => b.status === 'pending').sort((a, b) => a.created_at.localeCompare(b.created_at)), [list]);
  const failed = useMemo(() => list.flatMap(b => (b.notifications ?? []).filter(n => n.status === 'failed').map(n => ({ n, b }))), [list]);

  if (!ready) return <div className="bk-easy bk-adm"><div className="bk-easy-card"><p className="bk-easy-lead">載入中，請稍等…</p></div></div>;
  if (!session) return <div className="bk-easy bk-adm"><Toasts items={toast.items} /><Login onDone={s => { setSession(s); saveSession(s); }} /></div>;

  const mfaBlocked=!!mfa?.enrolled && mfa.aal!=='aal2';
  const shared = config ? { config, today, onDecide: decide, onRetry: retry, onPublic: setPublic } : null;
  const goCreate = (date: string | null) => { setCreateDate(date); setTab('create'); };

  return <div className="bk-easy bk-adm">
    <Toasts items={toast.items} />
    <div className="bk-adm-top">
      <span className="me"><span aria-hidden="true">👤 </span>{session.email}</span>
      <span className="links">
        <button type="button" className="bk-easy-link" onClick={reload} disabled={loading || !isAdmin || mfaBlocked}>{loading ? '更新中…' : '↻ 重新整理'}</button>
        <button type="button" className="bk-easy-link" onClick={logout}>登出</button>
      </span>
    </div>

    {isAdmin === null && <div className="bk-easy-card"><p className="bk-easy-lead" aria-live="polite">正在確認你的帳號…</p></div>}
    {isAdmin === false && <div className="bk-easy-alert" role="alert">
      <p><b>這個帳號還不是管理者。</b></p>
      <p>請改用稻站的管理帳號登入，或請已經是管理者的夥伴把你加進名單（本頁最下方「新增管理者」）。</p>
    </div>}

    {isAdmin && mfa && <MfaPanel key={session.access_token} session={session} state={mfa} onSession={s=>{setList([]);setSession(s);saveSession(s);}}/>}
    {isAdmin && !mfaBlocked && shared && <>
      {failed.length > 0 && <MailAlert failed={failed} onRetry={retry} />}
      <nav className="bk-adm-tabs" role="tablist" aria-label="管理功能">
        {TABS.map(t => <button key={t.id} type="button" role="tab" id={`adm-tab-${t.id}`} aria-controls="adm-panel" aria-selected={tab === t.id}
          className={tab === t.id ? 'on' : ''} onClick={() => { if (t.id === 'create') setCreateDate(null); setTab(t.id); }}>
          <span className="ic" aria-hidden="true">{t.icon}</span>
          <span className="lb">{t.label}</span>
          {t.id === 'pending' && pending.length > 0 && <b className="ct">{pending.length}</b>}
        </button>)}
      </nav>
      <div id="adm-panel" role="tabpanel" aria-labelledby={`adm-tab-${tab}`}>
        {tab === 'pending' && <PendingTab pending={pending} list={list} loading={loading} {...shared} />}
        {tab === 'calendar' && <CalendarTab list={list} selected={calDate} onSelect={setCalDate} onCreate={goCreate} call={call} onError={m => toast.push(m, 'error')} {...shared} />}
        {tab === 'create' && <CreateTab key={createDate ?? 'new'} initialDate={createDate} config={shared.config} today={today} list={list} call={call}
          onCreated={b => { setList(l => [b, ...l]); toast.push(`已放上行事曆：${b.title}（No. ${b.code}）`); setCalDate(localOf(firstStart(b)).date); setTab('calendar'); }}
          onError={m => toast.push(m, 'error')} />}
        {tab === 'all' && <AllTab list={list} {...shared} />}
      </div>
    </>}
  </div>;
}

function MfaPanel({session,state,onSession}:{session:Session;state:MfaState;onSession:(s:Session)=>void}) {
  const [factors,setFactors]=useState<MfaFactor[]>([]);
  const [enrollment,setEnrollment]=useState<MfaEnrollment|null>(null);
  const [factorId,setFactorId]=useState('');
  const [code,setCode]=useState('');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [factorLoadFailed,setFactorLoadFailed]=useState(false);
  const required=state.enrolled && state.aal!=='aal2';
  const verified=factors.filter(f=>f.status==='verified'&&f.factor_type==='totp');
  const load=async()=>{
    try {const data=await mfaFactors(session);setFactors(data);setFactorId(data.find(f=>f.status==='verified'&&f.factor_type==='totp')?.id??'');setFactorLoadFailed(false);}
    catch(e){setFactorLoadFailed(true);setError(errText(e,'無法確認驗證器，請重新登入。'));}
  };
  useEffect(()=>{load();},[]);
  const enroll=async()=>{
    setBusy(true);setError('');
    try{const f=await mfaEnroll(session);setEnrollment(f);setFactorId(f.id);setCode('');}
    catch(e){setError(errText(e,'無法開始綁定。'));}
    finally{setBusy(false);}
  };
  const abandon=async()=>{
    if (!enrollment) return;
    setBusy(true);setError('');
    try{await mfaAbandon(session,enrollment.id);setEnrollment(null);setCode('');await load();}
    catch(e){setError(errText(e,'無法取消未完成的設定。'));}
    finally{setBusy(false);}
  };
  const verify=async()=>{
    if (!factorId||!/^\d{6}$/.test(code)){setError('請填驗證器的六位數代碼。');return;}
    setBusy(true);setError('');
    try{const s=await mfaVerify(session,factorId,code);setEnrollment(null);setCode('');onSession(s);}
    catch(e){setError(errText(e,'驗證碼不正確，請再試。'));}
    finally{setBusy(false);}
  };
  const qr=enrollment?.totp.qr_code??'';
  const qrSrc=qr.startsWith('data:image/svg+xml')?qr:qr.startsWith('<svg')?'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(qr):'';
  return <section className="bk-easy-card" aria-label="管理員雙因素驗證">
    <h2>管理員雙因素驗證</h2>
    {required ? <p className="bk-easy-lead">請輸入已綁定的驗證器代碼，完成登入後再管理預約。</p>
      : <p className="bk-easy-hint">{state.enrolled?'雙因素驗證已啟用。建議使用另一台裝置綁定備援驗證器。':'尚未綁定。成功驗證後，下次登入管理後台會要求六位數驗證碼。設定前不會鎖定帳號。'}</p>}
    {!enrollment&&!required&&<button type="button" className="bk-easy-btn ghost" onClick={enroll} disabled={busy}>{state.enrolled?'新增備援驗證器':'綁定驗證器'}</button>}
    {factorLoadFailed&&<button type="button" className="bk-easy-link" onClick={load} disabled={busy}>重新確認驗證器</button>}
    {enrollment&&<>
      <p className="bk-easy-hint">使用自己的驗證器 App 掃描 QR Code。請勿分享、截圖或傳送金鑰；同一支手機可手動輸入。</p>
      {qrSrc&&<img src={qrSrc} alt="驗證器設定 QR Code" width={200} height={200}/>}
      <details><summary>手動設定金鑰</summary><code style={{overflowWrap:'anywhere',userSelect:'all'}}>{enrollment.totp.secret}</code></details>
    </>}
    {required&&!enrollment&&verified.length>1&&<label className="bk-easy-field"><span>選擇驗證器</span><select value={factorId} onChange={e=>setFactorId(e.target.value)}>{verified.map((f,i)=><option key={f.id} value={f.id}>{f.friendly_name||'驗證器 '+(i+1)}</option>)}</select></label>}
    {(required||enrollment)&&<form onSubmit={e=>{e.preventDefault();verify();}}>
      <label className="bk-easy-field"><span>驗證器六位數代碼</span><input autoComplete="one-time-code" inputMode="numeric" value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,'').slice(0,6))} required maxLength={6}/></label>
      <button className="bk-easy-btn" type="submit" disabled={busy||!factorId}>{busy?'驗證中…':'確認驗證'}</button>
      {enrollment&&<button type="button" className="bk-easy-btn ghost" onClick={abandon} disabled={busy}>取消這次設定</button>}
    </form>}
    {error&&<p role="alert" className="bk-easy-err">{error}</p>}
  </section>;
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
    catch (err) { setState('idle'); setError(errText(err, '登入失敗')); }
  };
  return <form className="bk-easy-card bk-adm-login" onSubmit={submit}>
    <h2>稻站夥伴登入</h2>
    <p className="bk-easy-lead">登入後可以確認申請、看行事曆、排稻站自己的活動。</p>
    <label className="bk-easy-field"><span>Email</span>
      <input type="email" autoComplete="username" inputMode="email" value={email} onChange={e => setEmail(e.target.value)} required /></label>
    <label className="bk-easy-field"><span>密碼</span>
      <input type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required /></label>
    {error && <p className="bk-easy-err" role="alert">{error}</p>}
    <SubmitButton state={state} className="bk-easy-submit">登入</SubmitButton>
    <p className="bk-easy-hint">還沒有帳號、忘記密碼？看本頁最下方的<button type="button" className="bk-adm-inline" onClick={() => openGuide('staff-admins')}>「新增管理者」</button>。</p>
  </form>;
}

/** 有通知信沒寄出去：放在最上方，每封都可以重寄 */
function MailAlert({ failed, onRetry }: { failed: { n: Notif; b: Booking }[]; onRetry: (id: number) => void }) {
  return <div className="bk-easy-alert bk-adm-mail" role="alert">
    <p><b>⚠️ 有 {failed.length} 封通知信沒寄出去</b></p>
    <ul>{failed.map(({ n, b }) => <li key={n.id}>
      <span><b>No. {b.code}「{b.title}」</b>的{KIND_LABEL[n.kind] ?? n.kind}{n.last_error && <small>{n.last_error}</small>}</span>
      <button type="button" onClick={() => onRetry(n.id)}>重寄</button>
    </li>)}</ul>
    <p className="small">如果原因寫著 GMAIL_APP_PASSWORD，先照<button type="button" className="bk-adm-inline" onClick={() => openGuide('staff-mail')}>「啟用 Gmail 寄信」</button>設定好，再按重寄。</p>
  </div>;
}

function PendingTab({ pending, list, loading, ...shared }: { pending: Booking[]; list: Booking[]; loading: boolean } & Shared) {
  const next = useMemo(() => list.filter(b => b.status === 'approved' && isUpcoming(b)).sort((a, b) => firstStart(a).localeCompare(firstStart(b))).slice(0, 5), [list]);
  if (!pending.length) return <div className="bk-easy-card bk-adm-empty">
    <p className="big" aria-hidden="true">{loading ? '⏳' : '🎉'}</p>
    <h2>{loading ? '正在讀取…' : '都處理完了'}</h2>
    <p className="bk-easy-lead">新的申請會寄到 Gmail，也會出現在這裡。</p>
    {next.length > 0 && <>
      <h3 className="bk-easy-sub">接下來的活動</h3>
      <div className="bk-adm-rows">{next.map(b => <BookingRow key={b.code} b={b} {...shared} />)}</div>
    </>}
  </div>;
  return <>
    <p className="bk-adm-lead">有 <b>{pending.length}</b> 筆申請等你確認，最早送出的排在最上面。</p>
    <div className="bk-adm-list">{pending.map(b => <BookingCard key={b.code} b={b} {...shared} />)}</div>
  </>;
}

/** 把時段整理成給人看的幾行：同一段時間的空間合在一起（包場），同一天、同樣地方、前後接著的時段接成一段 */
function whenLines(b: Booking, config: BookingConfig) {
  const groups = new Map<string, { date: string; start: number; end: number; ids: string[] }>();
  for (const s of b.slots) {
    const a = localOf(s.starts_at), z = localOf(s.ends_at, true);
    const key = `${a.date}|${a.minutes}|${z.minutes}`;
    const g = groups.get(key) ?? { date: a.date, start: a.minutes, end: z.minutes, ids: [] };
    if (!g.ids.includes(s.space_id)) g.ids.push(s.space_id);
    groups.set(key, g);
  }
  const out: { date: string; start: number; end: number; ids: string[] }[] = [];
  for (const g of [...groups.values()].map(g => ({ ...g, ids: [...g.ids].sort() })).sort((x, y) => x.date.localeCompare(y.date) || x.start - y.start)) {
    const last = out.at(-1);
    if (last && last.date === g.date && last.ids.join() === g.ids.join() && last.end === g.start) last.end = g.end;
    else out.push(g);
  }
  return out.map(g => ({ ...g, key: `${g.date}-${g.start}-${g.ids.join()}`, where: spaceNames(g.ids, config.spaces) }));
}

/** 一筆預約的完整卡片：時間、地點、人、聯絡方式，下面是核准／婉拒／取消 */
function BookingCard({ b, config, today, onDecide, onRetry, onPublic }: { b: Booking } & Shared) {
  const [note, setNote] = useState('');
  const [notify, setNotify] = useState(true);
  const [busy, setBusy] = useState(false);
  const [busyPublic, setBusyPublic] = useState(false);
  const [confirm, setConfirm] = useState<'' | 'reject' | 'cancel'>('');
  const lines = whenLines(b, config);
  const upcoming = isUpcoming(b);
  const canNotify = b.source === 'public' && !!b.email;
  const people = peopleOf(config.spaces.filter(s => b.slots.some(x => x.space_id === s.id)));
  const extraChairs = people.seats < people.max && b.attendees > people.seats;
  const tel = (b.phone ?? '').replace(/[^\d+]/g, '');
  const canAct = b.status === 'pending' || (upcoming && (b.status === 'approved' || b.status === 'rejected'));
  const noteId = `adm-note-${b.code}`;

  const act = async (action: Action) => {
    if ((action === 'reject' || action === 'cancel') && confirm !== action) { setConfirm(action); return; }
    setBusy(true);
    const ok = await onDecide(b, action, note.trim(), notify);
    setBusy(false);
    if (ok) { setNote(''); setConfirm(''); }
  };

  return <article className={`bk-adm-card ${b.status}`} aria-label={`No. ${b.code} ${b.title}`}>
    <div className="bk-adm-head">
      <StatusBadge status={b.status} />
      <span className="no">No. <b>{b.code}</b></span>
      <span className="src">{b.source === 'admin' ? '稻站自己排的' : `線上申請・${timestampLabel(b.created_at)} 送出`}</span>
    </div>
    <h3><span aria-hidden="true">{look(b.category).icon} </span>{b.title}</h3>
    <ul className="bk-adm-facts">
      {lines.map(l => <li key={l.key}><span aria-hidden="true">📅</span><span><b>{sayDate(l.date, today)}</b><br />{sayTime(l.start)} 到 {sayTime(l.end)}</span></li>)}
      <li><span aria-hidden="true">{lines.length === 1 && lines[0].ids.length === 1 ? (SPACE_ICON[lines[0].ids[0]] ?? '📍') : '📍'}</span><span>{[...new Set(lines.map(l => l.where))].join('、')}</span></li>
      <li><span aria-hidden="true">👥</span><span>{b.attendees} 人・{look(b.category).label}{extraChairs && <em className="warn">（超過平常座位 {people.seats} 人，要加椅子）</em>}</span></li>
      <li><span aria-hidden="true">🙋</span><span>{b.contact_name}{b.organization ? `（${b.organization}）` : ''}</span></li>
      {b.notes && <li className="quote"><span aria-hidden="true">💬</span><span>{b.notes}</span></li>}
      {b.nl_input && <li className="quote"><span aria-hidden="true">📝</span><span>一句話描述：「{b.nl_input}」</span></li>}
      {b.decision_note && <li><span aria-hidden="true">✉️</span><span>給申請人的話：{b.decision_note}</span></li>}
      {b.cancel_reason && <li><span aria-hidden="true">↩️</span><span>取消原因：{b.cancel_reason}</span></li>}
    </ul>
    {(tel || b.email) && <div className="bk-adm-contact">
      {tel && <a className="bk-easy-btn ghost" href={`tel:${tel}`}><span aria-hidden="true">📞</span>{b.phone}</a>}
      {b.email && <a className="bk-easy-btn ghost" href={`mailto:${b.email}?subject=${encodeURIComponent(`日南稻站借場地 No. ${b.code}`)}`}><span aria-hidden="true">✉️</span>寫信</a>}
    </div>}
    {(b.status === 'pending' || b.status === 'approved') && <p className="bk-adm-small bk-adm-public">
      <span>{b.public_title
        ? `🔓 ${b.status === 'pending' ? '核准後，' : ''}公開的場地行事曆會顯示活動名稱`
        : '🔒 公開的場地行事曆只顯示「已借出」，不顯示活動名稱'}</span>
      <button type="button" className="bk-adm-inline" disabled={busyPublic}
        onClick={async () => { setBusyPublic(true); await onPublic(b, !b.public_title); setBusyPublic(false); }}>
        {b.public_title ? '改成不公開' : '改成公開'}
      </button>
    </p>}
    <Mails list={b.notifications ?? []} onRetry={onRetry} />

    {canAct && <div className="bk-adm-act">
      <label className="bk-easy-field" htmlFor={noteId}>
        <span>{canNotify ? '想跟申請人說的話' : '備註'} <em>可以不填</em></span>
        <textarea id={noteId} value={note} onChange={e => setNote(e.target.value)} maxLength={1000}
          placeholder={canNotify ? '會寫在通知信裡，例如：請提早 15 分鐘到、用完把椅子排回去' : '稻站自己排的活動不會寄信'} />
      </label>
      {canNotify && <label className="bk-adm-check"><input type="checkbox" checked={notify} onChange={e => setNotify(e.target.checked)} />寄信告訴申請人結果</label>}

      {confirm ? <div className="bk-easy-alert">
        <p><b>{confirm === 'reject' ? '確定要婉拒嗎？' : '確定要取消這個活動嗎？'}</b></p>
        <p>{confirm === 'reject' ? '建議在上面寫一下原因，或其他可以借的時間。' : '取消後這段時間會空出來，別人就可以借。'}</p>
        <div className="bk-adm-two">
          <button type="button" className="bk-easy-btn danger" disabled={busy} onClick={() => act(confirm)}>{confirm === 'reject' ? '確定婉拒' : '確定取消'}</button>
          <button type="button" className="bk-easy-btn ghost" disabled={busy} onClick={() => setConfirm('')}>先不要</button>
        </div>
      </div> : <div className="bk-adm-two">
        {b.status === 'pending' && <>
          <button type="button" className="bk-easy-btn" disabled={busy} onClick={() => act('approve')}>✅ 核准</button>
          <button type="button" className="bk-easy-btn ghost" disabled={busy} onClick={() => act('reject')}>婉拒</button>
        </>}
        {b.status === 'rejected' && <button type="button" className="bk-easy-btn ghost" disabled={busy} onClick={() => act('approve')}>改成核准</button>}
        {b.status === 'approved' && <button type="button" className="bk-easy-btn ghost" disabled={busy} onClick={() => act('cancel')}>取消這個活動</button>}
      </div>}
    </div>}
  </article>;
}

function Mails({ list, onRetry }: { list: Notif[]; onRetry: (id: number) => void }) {
  if (!list.length) return null;
  return <ul className="bk-adm-mails">{list.map(n => <li key={n.id} className={n.status}>
    <span>✉️ {KIND_LABEL[n.kind] ?? n.kind}：<b>{NOTIF_LABEL[n.status] ?? n.status}</b>{n.status === 'failed' && n.last_error && <small>{n.last_error}</small>}</span>
    {n.status !== 'sending' && <button type="button" onClick={() => onRetry(n.id)}>{n.status === 'sent' ? '再寄一次' : '重寄'}</button>}
  </li>)}</ul>;
}

/** 清單裡的一行：點一下展開成完整卡片 */
function BookingRow({ b, showDate = true, ...shared }: { b: Booking; showDate?: boolean } & Shared) {
  const [open, setOpen] = useState(false);
  const l = whenLines(b, shared.config)[0];
  return <div className={`bk-adm-row ${open ? 'open' : ''}`}>
    <button type="button" className={b.status} aria-expanded={open} onClick={() => setOpen(o => !o)}>
      <span className="when">{l ? <>{showDate && <b>{dateLabel(l.date)}</b>}{fromMinutes(l.start)}–{fromMinutes(l.end)}</> : '—'}</span>
      <span className="what"><b>{b.title}</b><small>{l?.where ?? ''}・{b.contact_name}</small></span>
      <StatusBadge status={b.status} />
    </button>
    {open && <BookingCard b={b} {...shared} />}
  </div>;
}

function CalendarTab({ list, selected, onSelect, onCreate, call, onError, ...shared }: {
  list: Booking[]; selected: string; onSelect: (d: string) => void; onCreate: (d: string) => void; call: Call; onError: (m: string) => void;
} & Shared) {
  const [month, setMonth] = useState(() => { const { y, m } = parseYmd(selected); return { y, m }; });
  const active = useMemo(() => list.filter(b => b.status === 'approved' || b.status === 'pending'), [list]);
  const index = useMemo(() => indexEvents(active.flatMap(b => b.slots.map(s => ({ ...s, state: (b.status === 'approved' ? 'booked' : 'pending') as 'booked' | 'pending', code: b.code })))), [active]);
  const dayItems = useMemo(() => {
    const codes = new Set((index.get(selected) ?? []).map(e => e.code));
    return active.filter(b => codes.has(b.code)).sort((a, b) => firstStart(a).localeCompare(firstStart(b)));
  }, [active, index, selected]);
  return <>
    <div className="bk-easy-card bk-adm-cal">
      <MonthCalendar month={month} onMonthChange={setMonth} selected={selected} onSelect={onSelect} today={shared.today}
        meta={d => { const ev = index.get(d) ?? []; return { marks: [...(ev.some(e => e.state === 'booked') ? ['booked' as const] : []), ...(ev.some(e => e.state === 'pending') ? ['pending' as const] : [])], note: ev.length ? `${new Set(ev.map(e => e.code)).size} 筆活動` : '' }; }}
        caption="點日期，看那天的安排" />
      <ul className="bk-legend"><li><i className="booked" />已核准</li><li><i className="pending" />等你確認</li></ul>
    </div>
    <section className="bk-easy-card bk-adm-day" aria-live="polite">
      <h2>{sayDate(selected, shared.today)}</h2>
      {dayItems.length ? <div className="bk-adm-rows">{dayItems.map(b => <BookingRow key={b.code} b={b} showDate={false} {...shared} />)}</div>
        : <p className="bk-easy-lead">這天還沒有活動。</p>}
      <button type="button" className="bk-easy-btn ghost" onClick={() => onCreate(selected)}>➕ 在這天排一個活動</button>
    </section>
    <Subscribe call={call} onError={onError} />
  </>;
}

/** 放進 Google 日曆：私密的 iCal 網址 */
function Subscribe({ call, onError }: { call: Call; onError: (m: string) => void }) {
  const [url, setUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const getUrl = async () => { try { setUrl((await call<{ url: string }>('booking_admin_feed')).url); } catch (e) { onError(errText(e, '拿不到網址，請再試一次')); } };
  const copy = async () => { try { await navigator.clipboard.writeText(url); setCopied(true); window.setTimeout(() => setCopied(false), 1800); } catch { /* 有些瀏覽器不允許，可以手動長按複製 */ } };
  return <section className="bk-easy-card bk-adm-sub">
    <h2><span aria-hidden="true">📆 </span>放進 Google 日曆</h2>
    <p className="bk-easy-lead">核准的活動會自動出現在你的 Google 日曆，大約每幾個小時更新一次。</p>
    {url ? <>
      <div className="bk-copy"><input readOnly value={url} aria-label="行事曆訂閱網址" onFocus={e => e.currentTarget.select()} />
        <button type="button" className="bk-easy-copy" onClick={copy}>{copied ? '已複製' : '複製'}</button></div>
      <ol className="bk-adm-how">
        <li>用電腦打開 Google 日曆。</li>
        <li>左邊「其他日曆」按 ＋，選「透過網址新增」。</li>
        <li>貼上這個網址，按「新增日曆」。</li>
      </ol>
      <p className="bk-easy-hint">⚠️ 網址裡看得到聯絡資料，只給稻站夥伴，不要公開。</p>
    </> : <button type="button" className="bk-easy-btn ghost" onClick={getUrl}>顯示訂閱網址</button>}
  </section>;
}

function AllTab({ list, ...shared }: { list: Booking[] } & Shared) {
  const [q, setQ] = useState('');
  const [when, setWhen] = useState<'upcoming' | 'past' | 'any'>('upcoming');
  const [status, setStatus] = useState<'all' | BookingStatus>('all');
  const rows = useMemo(() => {
    const now = Date.now(), k = q.trim().toLowerCase();
    return list.filter(b => (status === 'all' || b.status === status)
      && (when === 'any' || (when === 'upcoming' ? isUpcoming(b, now) : !isUpcoming(b, now)))
      && (!k || [b.code, b.title, b.contact_name, b.email, b.phone, b.organization].some(v => (v ?? '').toLowerCase().includes(k))))
      .sort((a, b) => (when === 'upcoming' ? 1 : -1) * firstStart(a).localeCompare(firstStart(b)));
  }, [list, q, when, status]);
  return <>
    <div className="bk-easy-card bk-adm-filter">
      <label className="bk-easy-field first"><span>🔍 找預約</span>
        <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="號碼、活動名稱、聯絡人、電話" /></label>
      <div className="bk-easy-tabs three" role="radiogroup" aria-label="時間">
        {([['upcoming', '還沒到的'], ['past', '已經過了'], ['any', '全部時間']] as const).map(([v, t]) =>
          <button key={v} type="button" role="radio" aria-checked={when === v} className={when === v ? 'on' : ''} onClick={() => setWhen(v)}>{t}</button>)}
      </div>
      <div className="bk-easy-chips small" role="radiogroup" aria-label="狀態">
        {(['all', ...Object.keys(STATUS_LABEL)] as ('all' | BookingStatus)[]).map(s =>
          <button key={s} type="button" role="radio" aria-checked={status === s} className={status === s ? 'on' : ''} onClick={() => setStatus(s)}>{s === 'all' ? '全部狀態' : STATUS_LABEL[s]}</button>)}
      </div>
    </div>
    <p className="bk-adm-lead">共 <b>{rows.length}</b> 筆{when === 'upcoming' ? '，日期近的在上面' : when === 'past' ? '，最近的在上面' : ''}</p>
    {rows.length ? <div className="bk-adm-rows">{rows.map(b => <BookingRow key={b.code} b={b} {...shared} />)}</div>
      : <div className="bk-easy-card"><p className="bk-easy-lead">沒有符合的預約。</p></div>}
  </>;
}

/** 排活動：稻站自己的活動不用審核，送出就上行事曆 */
function CreateTab({ config, today, list, call, onCreated, onError, initialDate }: {
  config: BookingConfig; today: string; list: Booking[]; call: Call; initialDate: string | null;
  onCreated: (b: Booking) => void; onError: (m: string) => void;
}) {
  const [nl, setNl] = useState('');
  const [date, setDate] = useState(initialDate ?? addDays(today, 1));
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
  const [isPublic, setIsPublic] = useState(false);
  const [state, setState] = useState<'idle' | 'loading' | 'done'>('idle');
  const [filled, setFilled] = useState('');
  const [titleErr, setTitleErr] = useState(false);
  const times = Array.from({ length: (24 * 60) / config.slot_minutes + 1 }, (_, i) => fromMinutes(i * config.slot_minutes)).filter(t => t >= '06:00');
  const categories = [...config.categories, '休館／保留'];
  const places = [...config.spaces.map(s => ({ id: s.id, icon: SPACE_ICON[s.id] ?? '📍', name: s.name })), ...(config.spaces.length > 1 ? [{ id: 'all', icon: '✨', name: '兩個都要（包場）' }] : [])];

  const applyNl = () => {
    const r = parseBookingText(nl, { today, spaces: config.spaces, categories, slotMinutes: config.slot_minutes });
    const got: string[] = [];
    if (r.date) { setDate(r.date); got.push('日期'); }
    if (r.start) { setStart(r.start); got.push('開始時間'); }
    if (r.end) { setEnd(r.end); got.push('結束時間'); }
    if (r.spaceIds) { setSpace(r.spaceIds.length > 1 ? 'all' : r.spaceIds[0]); got.push('地方'); }
    if (r.title) { setTitle(r.title); setTitleErr(false); got.push('名稱'); }
    if (r.category) { setCategory(r.category); got.push('類型'); }
    if (r.attendees) { setAttendees(r.attendees); got.push('人數'); }
    setFilled(got.length ? `已經幫你填好：${got.join('、')}。請看一下下面對不對。` : '看不太懂這句話，請直接在下面填。');
  };

  const ids = space === 'all' ? config.spaces.map(s => s.id) : [space];
  const badTime = toMinutes(end) <= toMinutes(start);
  const conflicts = list.filter(b => (b.status === 'approved' || b.status === 'pending') && b.slots.some(s => {
    const a = localOf(s.starts_at), z = localOf(s.ends_at, true);
    return ids.includes(s.space_id) && a.date === date && a.minutes < toMinutes(end) && z.minutes > toMinutes(start);
  }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) { setTitleErr(true); onError('請填活動名稱。'); document.getElementById('c-title')?.focus(); return; }
    if (badTime) { onError('結束時間要比開始時間晚。'); return; }
    setState('loading');
    try {
      const b = await call<Booking>('booking_admin_create', { p: {
        title: title.trim(), category, attendees, contact_name: contact, phone, email, notes, nl_input: nl, public_title: isPublic,
        slots: ids.map(id => ({ space_id: id, date, start, end: end === '00:00' ? '24:00' : end })),
      } });
      setState('done');
      window.setTimeout(() => onCreated(b), 600);
    } catch (err) { setState('idle'); onError(errText(err, '沒有成功，請再試一次')); }
  };

  return <form className="bk-easy-card bk-adm-create" onSubmit={submit} noValidate>
    <h2>排稻站自己的活動</h2>
    <p className="bk-easy-lead">不用審核，送出就直接放上行事曆。休館、整理、保留時間也在這裡排。</p>

    <div className="bk-adm-nl">
      <label className="bk-easy-field first" htmlFor="c-nl"><span>✨ 用一句話幫我填 <em>可以不用</em></span>
        <input id="c-nl" value={nl} onChange={e => setNl(e.target.value)} placeholder="例如：12/27 晚上七點到九點 電影之夜 室內 20 人" /></label>
      <button type="button" className="bk-easy-btn ghost" onClick={applyNl} disabled={!nl.trim()}>幫我填好下面</button>
      {filled && <p className="bk-easy-hint" role="status">{filled}</p>}
    </div>

    <label className="bk-easy-field" htmlFor="c-title"><span>📛 活動名稱 <em className="must">一定要填</em></span>
      <input id="c-title" value={title} onChange={e => { setTitle(e.target.value); if (e.target.value.trim()) setTitleErr(false); }} maxLength={80}
        aria-invalid={titleErr} placeholder="例如：電影之夜、休館整理" /></label>

    <label className="bk-easy-field" htmlFor="c-date"><span>📅 哪一天</span>
      <input id="c-date" type="date" value={date} onChange={e => e.target.value && setDate(e.target.value)} /></label>
    <p className="bk-easy-hint">{sayDate(date, today)}</p>

    <fieldset className="bk-adm-set">
      <legend>📍 哪裡</legend>
      <div className="bk-easy-chips" role="radiogroup" aria-label="地方">{places.map(p => <button key={p.id} type="button" role="radio" aria-checked={space === p.id} className={space === p.id ? 'on' : ''} onClick={() => setSpace(p.id)}>
        <b><span aria-hidden="true">{p.icon} </span>{p.name}</b></button>)}</div>
    </fieldset>

    <fieldset className="bk-adm-set">
      <legend>⏰ 幾點到幾點</legend>
      <div className="bk-adm-time">
        <select value={start} onChange={e => setStart(e.target.value)} aria-label="開始時間">{times.slice(0, -1).map(t => <option key={t} value={t}>{sayTime(toMinutes(t))}</option>)}</select>
        <span aria-hidden="true">到</span>
        <select value={end} onChange={e => setEnd(e.target.value)} aria-label="結束時間">{times.slice(1).map(t => <option key={t} value={t}>{sayTime(toMinutes(t))}</option>)}</select>
      </div>
      {badTime && <p className="bk-easy-err" role="alert">結束時間要比開始時間晚。</p>}
    </fieldset>

    <fieldset className="bk-adm-set">
      <legend>🏷️ 做什麼</legend>
      <div className="bk-easy-cats" role="radiogroup" aria-label="活動類型">{categories.map(c => <button key={c} type="button" role="radio" aria-checked={category === c} className={category === c ? 'on' : ''} onClick={() => setCategory(c)}>
        <span className="ic" aria-hidden="true">{look(c).icon}</span><span className="lb">{look(c).label}</span></button>)}</div>
    </fieldset>

    <div className="bk-easy-field"><span>👥 大概幾個人</span><div className="bk-easy-people"><Stepper id="c-att" label="人數" value={attendees} onChange={setAttendees} /></div></div>

    <label className="bk-easy-consent"><input type="checkbox" checked={isPublic} onChange={e => setIsPublic(e.target.checked)} />
      <span>在公開的行事曆上顯示活動名稱<br /><small className="bk-easy-hint">不勾的話，別人只會看到「已預約」。</small></span></label>

    <details className="bk-easy-more">
      <summary>更多資料（聯絡人、電話、Email、備註）</summary>
      <label className="bk-easy-field" htmlFor="c-contact"><span>聯絡人 <em>沒填就是「日南稻站」</em></span><input id="c-contact" value={contact} onChange={e => setContact(e.target.value)} maxLength={40} /></label>
      <label className="bk-easy-field" htmlFor="c-phone"><span>電話</span><input id="c-phone" type="tel" inputMode="tel" value={phone} onChange={e => setPhone(e.target.value)} maxLength={30} /></label>
      <label className="bk-easy-field" htmlFor="c-email"><span>Email</span><input id="c-email" type="email" inputMode="email" value={email} onChange={e => setEmail(e.target.value)} maxLength={120} /></label>
      <label className="bk-easy-field" htmlFor="c-notes"><span>內部備註 <em>只有夥伴看得到</em></span><textarea id="c-notes" value={notes} onChange={e => setNotes(e.target.value)} maxLength={1000} /></label>
    </details>

    {conflicts.length > 0 && <div className="bk-easy-alert" role="alert">
      <p><b>這段時間已經有活動了：</b></p>
      <p>{conflicts.map(c => `${c.title}（${STATUS_LABEL[c.status]}・No. ${c.code}）`).join('、')}</p>
      <p>請換個時間，或先到「全部紀錄」把原本的活動取消。</p>
    </div>}

    <p className="bk-easy-pick">會排在：<b>{sayDate(date, today)}，{sayTime(toMinutes(start))} 到 {sayTime(toMinutes(end))}</b>，{spaceNames(ids, config.spaces)}</p>
    <SubmitButton state={state} className="bk-easy-submit">放上行事曆</SubmitButton>
  </form>;
}
