'use client';
// 數據牆後台：登入 → 數據牆（只畫有權限的牆）→ 編輯資料（編輯者、管理者）→ 成員與權限（管理者）→ 我的帳號。
// 權限檢查都在 Edge Function rinan-admin；這裡只決定要顯示哪些分頁。
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { loadSession, refreshSession, saveSession, signIn, signOut, type Session } from '../booking/lib/api';
import {
  adminCall, AdminError, allowedHost, changePassword, mfaEnroll, mfaFactors, mfaVerify, passwordProblem, ROLE_LABEL, ROLE_NOTE, WALLS,
  type MembersPayload, type Payload, type Role, type Row,
} from './api';
import { mountWall } from './wall/render';

type Tab = 'wall' | 'edit' | 'members' | 'account';
type Token = () => Promise<string>;
const errText = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);
const when = (iso: string | null | undefined) => {
  if (!iso) return '—';
  const d = new Date(iso);
  return isNaN(+d) ? '—' : d.toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
};

export function AdminApp() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [payload, setPayload] = useState<Payload | null>(null);
  const [denied, setDenied] = useState('');
  const [error, setError] = useState('');
  const [tab, setTab] = useState<Tab>('wall');
  const [mfa, setMfa] = useState<'' | 'mfa_enroll' | 'mfa_verify'>('');
  const [hostOk, setHostOk] = useState(true);

  useEffect(() => { setHostOk(allowedHost()); setSession(loadSession()); setReady(true); }, []);

  const token = useCallback<Token>(async () => {
    let s = session;
    if (!s) throw new AdminError('請先登入。', 401);
    if (s.expires_at - Date.now() < 60_000) {
      try { s = await refreshSession(s); setSession(s); saveSession(s); }
      catch { setSession(null); saveSession(null); throw new AdminError('登入已過期，請重新登入。', 401); }
    }
    return s.access_token;
  }, [session]);

  const load = useCallback(async () => {
    try {
      const p = await adminCall<Payload>(await token(), 'data');
      setPayload(p); setDenied(''); setError(''); setMfa('');
    } catch (e) {
      if (e instanceof AdminError && e.status === 401) { setSession(null); saveSession(null); }
      else if (e instanceof AdminError && (e.code === 'mfa_enroll' || e.code === 'mfa_verify')) { setPayload(null); setMfa(e.code); }
      else if (e instanceof AdminError && e.status === 403) setDenied(e.message);
      else setError(errText(e, '載入失敗'));
    }
  }, [token]);

  useEffect(() => {
    if (!session) { setPayload(null); return; }
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.access_token]);

  // 頁面開著、看得見時，每分鐘重讀一次
  useEffect(() => {
    if (!session) return;
    const id = window.setInterval(() => { if (!document.hidden) load(); }, 60_000);
    const vis = () => { if (!document.hidden) load(); };
    document.addEventListener('visibilitychange', vis);
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', vis); };
  }, [session, load]);

  const logout = useCallback(async () => {
    await signOut(session); setSession(null); saveSession(null); setPayload(null); setDenied(''); setMfa(''); setTab('wall');
  }, [session]);

  // 30 分鐘沒有操作就自動登出（共用的場地預約後台也會一起登出）
  useEffect(() => {
    if (!session) return;
    let last = Date.now();
    const touch = () => { last = Date.now(); };
    const events = ['pointerdown', 'keydown', 'scroll', 'touchstart'];
    events.forEach(ev => window.addEventListener(ev, touch, { passive: true }));
    const id = window.setInterval(() => { if (Date.now() - last > 30 * 60_000) logout(); }, 30_000);
    return () => { events.forEach(ev => window.removeEventListener(ev, touch)); window.clearInterval(id); };
  }, [session, logout]);

  if (!ready) return <div className="adm-shell"><p className="adm-muted">載入中…</p></div>;
  if (!hostOk) return <div className="adm-shell"><div className="adm-card adm-login">
    <h1>請到官網登入</h1>
    <p className="adm-muted">數據牆後台只在 www.rinancommons.com/admin 開放登入。</p>
  </div></div>;
  if (!session) return <div className="adm-shell"><Login onDone={s => { setSession(s); saveSession(s); }} /></div>;
  if (mfa) return <div className="adm-shell">
    <MfaStep mode={mfa} token={token} email={session.email} onDone={s => { setSession(s); saveSession(s); setMfa(''); }} onCancel={logout} />
  </div>;

  const role = payload?.me.role;
  const tabs: [Tab, string][] = [['wall', '數據牆']];
  if (role === 'admin' || role === 'editor') tabs.push(['edit', '編輯資料']);
  if (role === 'admin') tabs.push(['members', '成員與權限']);
  tabs.push(['account', '我的帳號']);

  return <div className="adm-shell">
    <div className="adm-top">
      <span className="adm-me">{session.email}{role && <b className={`adm-role ${role}`}>{ROLE_LABEL[role]}</b>}</span>
      <button type="button" className="adm-link" onClick={logout}>登出</button>
    </div>
    {denied && <div className="adm-alert" role="alert">
      <p>{denied}</p>
      <p className="adm-muted">登入帳號和場地預約後台共用；要看數據牆，請管理者在「成員與權限」把你加進名單。</p>
    </div>}
    {error && <div className="adm-alert" role="alert"><p>{error}</p><button type="button" className="adm-btn ghost" onClick={load}>再試一次</button></div>}
    {!denied && !payload && !error && <p className="adm-muted">正在讀取數據牆…</p>}
    {payload && <>
      <nav className="adm-tabs" role="tablist" aria-label="後台功能">
        {tabs.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={tab === id} aria-controls="adm-panel" id={`adm-tab-${id}`} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>{label}</button>)}
      </nav>
      <div id="adm-panel" role="tabpanel" aria-labelledby={`adm-tab-${tab}`}>
        {tab === 'wall' && <WallView payload={payload} />}
        {tab === 'edit' && <EditView payload={payload} token={token} onSaved={load} />}
        {tab === 'members' && role === 'admin' && <MembersView token={token} me={payload.me.email} onChanged={load} />}
        {tab === 'account' && <AccountView payload={payload} token={token} />}
      </div>
    </>}
  </div>;
}

function Login({ onDone }: { onDone: (s: Session) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    try { onDone(await signIn(email.trim(), password)); }
    catch (err) { setError(errText(err, '登入失敗')); }
    finally { setBusy(false); }
  };
  return <form className="adm-card adm-login" onSubmit={submit}>
    <h1>登入數據牆後台</h1>
    <p className="adm-muted">只給稻站夥伴使用。帳號由管理者建立，和場地預約後台是同一組帳號密碼。</p>
    <label className="adm-field"><span>Email</span>
      <input type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} required /></label>
    <label className="adm-field"><span>密碼</span>
      <input type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required /></label>
    {error && <p className="adm-err" role="alert">{error}</p>}
    <button type="submit" className="adm-btn" disabled={busy}>{busy ? '登入中…' : '登入'}</button>
    <p className="adm-muted small">忘記密碼請找管理者重設。登入後還要輸入手機驗證器 App 的 6 位數。</p>
  </form>;
}

function MfaStep({ mode, token, email, onDone, onCancel }: {
  mode: 'mfa_enroll' | 'mfa_verify'; token: Token; email: string; onDone: (s: Session) => void; onCancel: () => void;
}) {
  const [factor, setFactor] = useState<{ id: string; qr: string; secret: string } | null>(null);
  const [verifyId, setVerifyId] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showSecret, setShowSecret] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const t = await token();
        if (mode === 'mfa_enroll') { const f = await mfaEnroll(t); if (alive) setFactor(f); }
        else {
          const f = (await mfaFactors(t)).find(x => x.factor_type === 'totp' && x.status === 'verified');
          if (alive) { if (f) setVerifyId(f.id); else setError('找不到已設定的驗證器，請找管理者重設兩步驟驗證。'); }
        }
      } catch (e) { if (alive) setError(errText(e, '準備兩步驟驗證失敗')); }
    })();
    return () => { alive = false; };
  }, [mode, token]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = factor?.id ?? verifyId;
    if (!id) return;
    setBusy(true); setError('');
    try { onDone(await mfaVerify(await token(), id, code.replace(/\s/g, ''), email)); }
    catch (err) { setError(errText(err, '驗證失敗')); setCode(''); }
    finally { setBusy(false); }
  };

  return <form className="adm-card adm-login" onSubmit={submit}>
    <h1>{mode === 'mfa_enroll' ? '設定兩步驟驗證' : '兩步驟驗證'}</h1>
    {mode === 'mfa_enroll' ? <>
      <p className="adm-muted">數據牆後台一定要用兩步驟驗證。請在手機裝 Google Authenticator 或 Microsoft Authenticator，掃描下面的 QR code，再輸入 App 顯示的 6 位數。只要設定一次。</p>
      {factor?.qr ? <img className="adm-qr" src={factor.qr} alt="兩步驟驗證的 QR code，用驗證器 App 掃描" width={200} height={200} /> : !error && <p className="adm-muted">產生 QR code 中…</p>}
      {factor?.secret && <p className="adm-muted small">
        無法掃描？<button type="button" className="adm-link" onClick={() => setShowSecret(v => !v)}>{showSecret ? '收起金鑰' : '改用手動輸入金鑰'}</button>
        {showSecret && <code className="adm-secret">{factor.secret}</code>}
      </p>}
    </> : <p className="adm-muted">請打開手機上的驗證器 App，輸入「日南稻站」顯示的 6 位數。</p>}
    <label className="adm-field"><span>6 位數驗證碼</span>
      <input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} value={code} onChange={e => setCode(e.target.value)} required autoFocus /></label>
    {error && <p className="adm-err" role="alert">{error}</p>}
    <button type="submit" className="adm-btn" disabled={busy || (!factor && !verifyId)}>{busy ? '驗證中…' : '驗證'}</button>
    <p className="adm-muted small">手機換了或驗證器不見了，請找另一位管理者在「成員與權限」幫你重設。<button type="button" className="adm-link" onClick={onCancel}>登出</button></p>
  </form>;
}

function WallView({ payload }: { payload: Payload }) {
  const host = useRef<HTMLDivElement>(null);
  const handle = useRef<{ update: (p: Payload) => void } | null>(null);
  const wallsKey = payload.me.walls.join(',');
  useEffect(() => {
    if (!host.current) return;
    handle.current = mountWall(host.current, payload);
    return () => { handle.current = null; };
    // 權限改變才整頁重畫；一般更新只換數字
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wallsKey]);
  useEffect(() => { handle.current?.update(payload); }, [payload]);
  return <>
    <p className="adm-muted adm-status">
      你看得到 {payload.me.walls.length === 12 ? '全部 12 面牆' : `牆 ${payload.me.walls.join('、')}`}；
      更新於 {when(payload.fetched_at)}
      {payload.live_error ? <span className="adm-warn">　即時資料：{payload.live_error}</span> : payload.live_at ? `，即時資料讀於 ${when(payload.live_at)}` : ''}
    </p>
    <div className="dn adm-wall" ref={host} />
  </>;
}

// ── 編輯資料 ─────────────────────────────────────────────────────────────
const COL_LABEL: Record<string, string> = {
  wall: '牆', metric_key: '代碼', label: '名稱', value: '數值', unit: '單位', cmp: '比較', date: '日期', actual: '實際值',
  status: '狀態', source: '出處', note: '備註', kind: '類別', title: '標題', time: '時間', place: '地點', category: '項目',
  amount: '金額', year: '年份', event: '事件', no: '編號', affects: '影響', tier_no: '層級', tier_name: '層級名稱', count: '店家數',
  name: '名稱', included: '納入', reason: '原因', type: '類型', detail: '說明', visits: '人次', zone: '分區',
  source_status: '資料狀態', shown: '本版顯示',
};
const STATUS_HINT = '狀態可填：已有、部分已有、待確認、待考、尚未建立';

function columnsOf(rows: Row[]) {
  const cols: string[] = [];
  rows.forEach(r => Object.keys(r).forEach(k => { if (!cols.includes(k)) cols.push(k); }));
  return cols;
}
const isNumCol = (rows: Row[], col: string) => {
  const vals = rows.map(r => r[col]).filter(v => v !== null && v !== '' && v !== undefined);
  return vals.length > 0 && vals.every(v => typeof v === 'number');
};

function EditView({ payload, token, onSaved }: { payload: Payload; token: Token; onSaved: () => Promise<void> }) {
  const ids = useMemo(() => Object.keys(payload.meta).sort((a, b) => (payload.meta[a].wall || 99) - (payload.meta[b].wall || 99)), [payload.meta]);
  const [id, setId] = useState(ids[0] ?? '');
  const meta = payload.meta[id];
  const [rows, setRows] = useState<Row[]>([]);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => { setRows(JSON.parse(JSON.stringify(payload.datasets[id] ?? []))); setDirty(false); setMsg(null); }, [id, payload.datasets]);

  if (!ids.length) return <p className="adm-muted">你看得到的牆沒有可以手動修改的資料。</p>;
  const base = payload.datasets[id] ?? [];
  const cols = columnsOf(base.length ? base : rows);
  const numeric = new Set(cols.filter(c => isNumCol(base, c) || ['wall', 'value', 'amount', 'count', 'visits', 'no', 'tier_no', 'actual'].includes(c)));
  const perRow = id === 'walls' || meta?.wall === 0;

  const set = (i: number, col: string, raw: string) => {
    setRows(rs => rs.map((r, j) => {
      if (j !== i) return r;
      let v: string | number | null = raw;
      if (numeric.has(col)) { const t = raw.trim(); v = t === '' ? null : Number(t); if (typeof v === 'number' && isNaN(v)) v = raw; }
      else if (raw === '' && base[i] && base[i][col] === null) v = null;
      return { ...r, [col]: v };
    }));
    setDirty(true); setMsg(null);
  };
  const add = () => {
    const blank: Row = {};
    cols.forEach(c => { blank[c] = numeric.has(c) ? null : ''; });
    if (perRow) blank.wall = payload.me.walls[0];
    setRows(rs => [...rs, blank]); setDirty(true);
  };
  const remove = (i: number) => { if (window.confirm('確定刪除這一列？儲存後才會生效。')) { setRows(rs => rs.filter((_, j) => j !== i)); setDirty(true); } };
  const save = async () => {
    const bad = rows.find(r => cols.some(c => numeric.has(c) && typeof r[c] === 'string' && r[c] !== ''));
    if (bad) { setMsg({ ok: false, text: '有數字欄位填了不是數字的內容，請修正。' }); return; }
    setBusy(true); setMsg(null);
    try {
      await adminCall(await token(), 'dataset_save', { id, rows, base_updated_at: meta?.updated_at ? new Date(meta.updated_at).toISOString() : undefined });
      await onSaved();
      setMsg({ ok: true, text: '已儲存，數據牆已更新。' });
    } catch (e) { setMsg({ ok: false, text: errText(e, '儲存失敗') }); }
    finally { setBusy(false); }
  };

  return <div className="adm-edit">
    <div className="adm-card">
      <label className="adm-field"><span>要改哪一份資料</span>
        <select value={id} onChange={e => { if (!dirty || window.confirm('還沒儲存的修改會不見，要換嗎？')) setId(e.target.value); }}>
          {ids.map(k => <option key={k} value={k}>{payload.meta[k].wall ? `牆 ${payload.meta[k].wall}｜` : '多面牆｜'}{payload.meta[k].title}</option>)}
        </select></label>
      <p className="adm-muted small">上次修改：{when(meta?.updated_at)}{meta?.updated_by ? `，${meta.updated_by}` : ''}。{cols.includes('status') || cols.includes('source_status') ? STATUS_HINT + '。' : ''}{perRow && payload.me.walls.length < 12 ? '只會顯示和儲存你有權限的牆的列。' : ''}數字欄位留空代表「尚未建立」。</p>
    </div>
    <div className="adm-table-wrap">
      <table className="adm-table">
        <thead><tr><th scope="col">#</th>{cols.map(c => <th key={c} scope="col">{COL_LABEL[c] ?? c}</th>)}<th scope="col"><span className="adm-vh">刪除</span></th></tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>
          <td className="num">{i + 1}</td>
          {cols.map(c => <td key={c}>
            {perRow && c === 'wall'
              ? <select aria-label={`第 ${i + 1} 列 ${COL_LABEL[c] ?? c}`} value={String(r[c] ?? '')} onChange={e => set(i, c, e.target.value)}>
                  {payload.me.walls.map(w => <option key={w} value={w}>{w}</option>)}</select>
              : <input aria-label={`第 ${i + 1} 列 ${COL_LABEL[c] ?? c}`} inputMode={numeric.has(c) ? 'decimal' : undefined}
                  className={numeric.has(c) ? 'num' : ''} value={r[c] === null || r[c] === undefined ? '' : String(r[c])} onChange={e => set(i, c, e.target.value)} />}
          </td>)}
          <td><button type="button" className="adm-x" aria-label={`刪除第 ${i + 1} 列`} onClick={() => remove(i)}>×</button></td>
        </tr>)}</tbody>
      </table>
    </div>
    <div className="adm-actions">
      <button type="button" className="adm-btn ghost" onClick={add} disabled={id === 'walls'}>加一列</button>
      <button type="button" className="adm-btn" onClick={save} disabled={!dirty || busy}>{busy ? '儲存中…' : '儲存'}</button>
      {dirty && <button type="button" className="adm-link" onClick={() => { setRows(JSON.parse(JSON.stringify(base))); setDirty(false); }}>放棄修改</button>}
    </div>
    {msg && <p className={msg.ok ? 'adm-ok' : 'adm-err'} role="status">{msg.text}</p>}
  </div>;
}

// ── 成員與權限（管理者）─────────────────────────────────────────────────
type Draft = { email: string; display_name: string; role: Role; all: boolean; walls: number[]; active: boolean; password: string; isNew: boolean };
const emptyDraft = (): Draft => ({ email: '', display_name: '', role: 'viewer', all: true, walls: [], active: true, password: '', isNew: true });
const AUDIT_LABEL: Record<string, string> = {
  dataset_save: '修改資料', member_create: '新增成員', member_update: '修改成員', member_remove: '移除成員', settings_save: '修改設定', member_reset_mfa: '重設兩步驟驗證',
};

function MembersView({ token, me, onChanged }: { token: Token; me: string; onChanged: () => Promise<void> }) {
  const [data, setData] = useState<MembersPayload | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [url, setUrl] = useState('');

  const reload = useCallback(async () => {
    try { const d = await adminCall<MembersPayload>(await token(), 'members'); setData(d); setUrl(d.settings.sheets_url); }
    catch (e) { setMsg({ ok: false, text: errText(e, '讀取成員失敗') }); }
  }, [token]);
  useEffect(() => { reload(); }, [reload]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    const bad = draft.password ? passwordProblem(draft.password) : '';
    if (bad) { setMsg({ ok: false, text: bad }); return; }
    setBusy(true); setMsg(null);
    try {
      const r = await adminCall<{ created_login: boolean; password_set: boolean }>(await token(), 'member_save', {
        email: draft.email, display_name: draft.display_name, role: draft.role,
        walls: draft.all ? null : draft.walls, active: draft.active, password: draft.password || undefined,
      });
      setMsg({ ok: true, text: r.created_login ? `已建立 ${draft.email} 的帳號；請用安全的方式把初始密碼交給對方，並請對方登入後到「我的帳號」改密碼。` : r.password_set ? `已更新 ${draft.email}，密碼已重設。` : `已更新 ${draft.email}。` });
      setDraft(null);
      await reload();
      if (draft.email === me) await onChanged();
    } catch (err) { setMsg({ ok: false, text: errText(err, '儲存失敗') }); }
    finally { setBusy(false); }
  };
  const remove = async (email: string) => {
    if (!window.confirm(`把 ${email} 移出數據牆名單？登入帳號會保留（場地預約後台可能還在用）。`)) return;
    setBusy(true); setMsg(null);
    try { await adminCall(await token(), 'member_remove', { email }); setMsg({ ok: true, text: `已移除 ${email}。` }); await reload(); }
    catch (e) { setMsg({ ok: false, text: errText(e, '移除失敗') }); }
    finally { setBusy(false); }
  };
  const resetMfa = async (email: string) => {
    if (!window.confirm(`重設 ${email} 的兩步驟驗證？對方所有裝置會被登出，下次登入要重新掃 QR code。`)) return;
    setBusy(true); setMsg(null);
    try { await adminCall(await token(), 'member_reset_mfa', { email }); setMsg({ ok: true, text: `已重設 ${email} 的兩步驟驗證。` }); await reload(); }
    catch (e) { setMsg({ ok: false, text: errText(e, '重設失敗') }); }
    finally { setBusy(false); }
  };
  const saveUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try {
      const r = await adminCall<{ ok_live: boolean; error: string | null }>(await token(), 'settings_save', { sheets_url: url });
      setMsg(r.ok_live ? { ok: true, text: '資料接口接通了，數據牆的即時資料會開始更新。' } : { ok: false, text: `已儲存，但測試沒有通過：${r.error}` });
      await onChanged();
    } catch (err) { setMsg({ ok: false, text: errText(err, '儲存失敗') }); }
    finally { setBusy(false); }
  };

  if (!data) return <p className="adm-muted">{msg?.text ?? '讀取成員中…'}</p>;
  const wallText = (w: number[] | null) => (!w || w.length === 12 ? '全部的牆' : w.map(n => `牆 ${n}`).join('、'));

  return <div className="adm-members">
    {msg && <p className={msg.ok ? 'adm-ok' : 'adm-err'} role="status">{msg.text}</p>}
    <div className="adm-card">
      <div className="adm-head"><h2>成員</h2>
        <button type="button" className="adm-btn small" onClick={() => { setDraft(emptyDraft()); setMsg(null); }}>新增成員</button></div>
      <ul className="adm-list">
        {data.members.map(m => <li key={m.email} className={m.active ? '' : 'off'}>
          <div>
            <b>{m.display_name || m.email}</b>{m.display_name && <span className="adm-muted"> {m.email}</span>}
            <p className="adm-muted small">
              <span className={`adm-role ${m.role}`}>{ROLE_LABEL[m.role]}</span>　{wallText(m.walls)}
              {!m.active && '　已停用'}{!m.has_login && '　還沒有登入帳號'}{m.has_login && (m.has_mfa ? '　已設定兩步驟驗證' : '　尚未設定兩步驟驗證')}　最後登入 {when(m.last_sign_in_at)}
            </p>
          </div>
          <div className="adm-row-btns">
            <button type="button" className="adm-link" onClick={() => { setMsg(null); setDraft({ email: m.email, display_name: m.display_name, role: m.role, all: !m.walls, walls: m.walls ?? [], active: m.active, password: '', isNew: false }); }}>修改</button>
            {m.email !== me && m.has_mfa && <button type="button" className="adm-link" onClick={() => resetMfa(m.email)} disabled={busy}>重設驗證</button>}
            {m.email !== me && <button type="button" className="adm-link danger" onClick={() => remove(m.email)} disabled={busy}>移除</button>}
          </div>
        </li>)}
      </ul>
    </div>

    {draft && <form className="adm-card" onSubmit={save}>
      <h2>{draft.isNew ? '新增成員' : `修改 ${draft.email}`}</h2>
      {draft.isNew && <label className="adm-field"><span>Email</span>
        <input type="email" value={draft.email} onChange={e => setDraft({ ...draft, email: e.target.value })} required /></label>}
      <label className="adm-field"><span>稱呼 <em>選填</em></span>
        <input value={draft.display_name} maxLength={40} onChange={e => setDraft({ ...draft, display_name: e.target.value })} /></label>
      <fieldset className="adm-field"><legend>角色</legend>
        {(['viewer', 'editor', 'admin'] as Role[]).map(r => <label key={r} className="adm-check">
          <input type="radio" name="role" checked={draft.role === r} onChange={() => setDraft({ ...draft, role: r })} disabled={draft.email === me} />
          <span><b>{ROLE_LABEL[r]}</b>　{ROLE_NOTE[r]}</span></label>)}
      </fieldset>
      <fieldset className="adm-field"><legend>看得到哪些牆</legend>
        <label className="adm-check"><input type="checkbox" checked={draft.all} onChange={e => setDraft({ ...draft, all: e.target.checked })} /><span><b>全部的牆</b>（以後新增的牆也看得到）</span></label>
        {!draft.all && <div className="adm-walls">{WALLS.map(([n, t]) => <label key={n} className="adm-check">
          <input type="checkbox" checked={draft.walls.includes(n)} onChange={e => setDraft({ ...draft, walls: e.target.checked ? [...draft.walls, n].sort((a, b) => a - b) : draft.walls.filter(x => x !== n) })} />
          <span>牆 {n}　{t}</span></label>)}</div>}
        {!draft.all && (draft.walls.includes(12)) && <p className="adm-muted small">牆 12 會列出所有看得到的牆的資料狀態。</p>}
      </fieldset>
      <label className="adm-check"><input type="checkbox" checked={draft.active} disabled={draft.email === me} onChange={e => setDraft({ ...draft, active: e.target.checked })} /><span>啟用（取消勾選＝暫時停權，名單保留）</span></label>
      <label className="adm-field"><span>{draft.isNew ? '初始密碼' : '重設密碼'} <em>{draft.isNew ? '新成員必填：至少 12 個字，要有英文字母和數字' : '留空就不改'}</em></span>
        <input type="text" autoComplete="new-password" spellCheck={false} value={draft.password} onChange={e => setDraft({ ...draft, password: e.target.value })} /></label>
      <p className="adm-muted small">登入帳號和場地預約後台、叫號系統共用；重設密碼會一起改。已經有帳號的人第一次加入時也要設新密碼，舊密碼和已登入的裝置會失效。請當面或用私訊把密碼交給對方，不要貼在群組或文件裡。</p>
      <div className="adm-actions">
        <button type="submit" className="adm-btn" disabled={busy}>{busy ? '儲存中…' : '儲存'}</button>
        <button type="button" className="adm-link" onClick={() => setDraft(null)}>取消</button>
      </div>
    </form>}

    <form className="adm-card" onSubmit={saveUrl}>
      <h2>試算表資料接口</h2>
      <p className="adm-muted small">牆 3、7、11 的即時數字從 Google 試算表的 Apps Script 網頁應用程式讀取。部署後把結尾是 /exec 的網址貼在這裡，按儲存會馬上測試一次。</p>
      <label className="adm-field"><span>Apps Script 網址</span>
        <input type="url" value={url} placeholder="https://script.google.com/macros/s/…/exec" onChange={e => setUrl(e.target.value)} /></label>
      <div className="adm-actions"><button type="submit" className="adm-btn" disabled={busy}>儲存並測試</button></div>
    </form>

    <div className="adm-card">
      <h2>最近的操作</h2>
      {data.audit.length ? <ul className="adm-audit">{data.audit.map((a, i) => <li key={i}>
        <span className="mono">{when(a.at)}</span> {a.actor} {AUDIT_LABEL[a.action] ?? a.action}{a.target ? `：${a.target}` : ''}</li>)}</ul>
        : <p className="adm-muted">還沒有紀錄。</p>}
    </div>
  </div>;
}

// ── 我的帳號 ─────────────────────────────────────────────────────────────
function AccountView({ payload, token }: { payload: Payload; token: Token }) {
  const [p1, setP1] = useState('');
  const [p2, setP2] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const bad = passwordProblem(p1);
    if (bad) { setMsg({ ok: false, text: bad }); return; }
    if (p1 !== p2) { setMsg({ ok: false, text: '兩次輸入的密碼不一樣。' }); return; }
    setBusy(true); setMsg(null);
    try { await changePassword(await token(), p1); setP1(''); setP2(''); setMsg({ ok: true, text: '密碼已更新；場地預約後台也要用新密碼登入。' }); }
    catch (err) { setMsg({ ok: false, text: errText(err, '改密碼失敗') }); }
    finally { setBusy(false); }
  };
  const me = payload.me;
  return <div className="adm-account">
    <div className="adm-card">
      <h2>我的權限</h2>
      <p><b>{me.display_name || me.email}</b>　<span className={`adm-role ${me.role}`}>{ROLE_LABEL[me.role]}</span></p>
      <p className="adm-muted">{ROLE_NOTE[me.role]}。看得到：{me.walls.length === 12 ? '全部 12 面牆' : me.walls.map(n => `牆 ${n}`).join('、')}。</p>
    </div>
    <form className="adm-card" onSubmit={submit}>
      <h2>改密碼</h2>
      <label className="adm-field"><span>新密碼 <em>至少 12 個字，要有英文字母和數字</em></span>
        <input type="password" autoComplete="new-password" value={p1} onChange={e => setP1(e.target.value)} required /></label>
      <label className="adm-field"><span>再輸入一次</span>
        <input type="password" autoComplete="new-password" value={p2} onChange={e => setP2(e.target.value)} required /></label>
      {msg && <p className={msg.ok ? 'adm-ok' : 'adm-err'} role="status">{msg.text}</p>}
      <div className="adm-actions"><button type="submit" className="adm-btn" disabled={busy}>{busy ? '更新中…' : '更新密碼'}</button></div>
    </form>
  </div>;
}
