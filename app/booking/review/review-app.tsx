'use client';
// Gmail 信件中的「審核這筆預約」連結會開到這裡：用伺服器簽發的 token；MFA 啟用後亦需已驗證管理員 session。
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { callFunction, loadSession, refreshSession, saveSession, STATUS_LABEL, type Booking } from '../lib/api';
import { rangeLabel, timestampLabel } from '../lib/time';
import { StatusBadge, SubmitButton } from '../ui';

async function reviewCall<T>(body:Record<string,unknown>):Promise<T> {
  let s=loadSession();
  if (s && s.expires_at-Date.now()<60000) {
    try {s=await refreshSession(s);saveSession(s);} catch {s=null;saveSession(null);}
  }
  return callFunction<T>(body,s?.access_token);
}

export function ReviewApp() {
  const [token, setToken] = useState('');
  const [booking, setBooking] = useState<Booking | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [note, setNote] = useState('');
  const [state, setState] = useState<'idle' | 'loading' | 'done'>('idle');
  const [confirmReject, setConfirmReject] = useState(false);

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get('t') ?? '';
    setToken(t);
    if (!t) { setError('這個網址缺少審核金鑰，請從 Gmail 通知信重新開啟，或改用管理後台。'); setLoading(false); return; }
    reviewCall<{ booking: Booking }>({ type: 'review_get', token: t })
      .then(r => setBooking(r.booking))
      .catch(e => setError(e instanceof Error ? e.message : '讀取失敗'))
      .finally(() => setLoading(false));
  }, []);

  const decide = async (action: 'approve' | 'reject') => {
    if (action === 'reject' && !confirmReject) { setConfirmReject(true); return; }
    setState('loading'); setError('');
    try {
      const r = await reviewCall<{ booking: Booking }>({ type: 'review_decide', token, action, note });
      setState('done');
      window.setTimeout(() => { setBooking(r.booking); setState('idle'); }, 650);
    } catch (e) { setState('idle'); setError(e instanceof Error ? e.message : '操作失敗'); }
  };

  return <section className="bk-section"><div className="bk-wrap bk-review">
    {loading && <div className="bk-card"><div className="bk-skeleton" aria-hidden="true"><i /><i /><i /></div><p className="bk-muted">讀取預約資料中…</p></div>}
    {!loading && error && !booking && <div className="bk-card">
      <div className="bk-alert" role="alert"><p>{error}</p></div>
      <p className="bk-actions"><Link className="bk-btn" href="/booking/admin/">前往管理後台</Link></p>
    </div>}
    {booking && <article className="bk-card bk-req">
      <div className="bk-req-top"><StatusBadge status={booking.status} /><h2 style={{ margin: 0, font: '600 22px/1.4 var(--serif)', color: 'var(--ink)' }}>{booking.title}</h2><span className="code">{booking.code}</span></div>
      <ul className="bk-cart">{booking.slots.map((s, i) => <li key={i}><span>{rangeLabel(s.starts_at, s.ends_at)}</span><b>{s.space}</b></li>)}</ul>
      <dl className="bk-req-meta">
        <div><dt>類型・人數</dt><dd>{booking.category}・{booking.attendees} 人</dd></div>
        <div><dt>聯絡人</dt><dd>{booking.contact_name}{booking.organization ? `（${booking.organization}）` : ''}</dd></div>
        {booking.phone && <div><dt>電話</dt><dd><a href={`tel:${booking.phone.replace(/[^\d+]/g, '')}`}>{booking.phone}</a></dd></div>}
        {booking.email && <div><dt>Email</dt><dd><a href={`mailto:${booking.email}`}>{booking.email}</a></dd></div>}
        <div><dt>送出時間</dt><dd>{timestampLabel(booking.created_at)}</dd></div>
        <div><dt>行事曆</dt><dd>{booking.public_title ? '同意公開活動名稱' : '只顯示已預約'}</dd></div>
        {booking.notes && <div style={{ gridColumn: '1 / -1' }}><dt>備註</dt><dd>{booking.notes}</dd></div>}
        {booking.nl_input && <div style={{ gridColumn: '1 / -1' }}><dt>一句話描述</dt><dd>「{booking.nl_input}」</dd></div>}
        {booking.decision_note && <div style={{ gridColumn: '1 / -1' }}><dt>給申請人的留言</dt><dd>{booking.decision_note}</dd></div>}
      </dl>
      {booking.status === 'pending' ? <div className="bk-admin-note">
        <textarea value={note} onChange={e => setNote(e.target.value)} maxLength={1000} aria-label="給申請人的留言"
          placeholder="給申請人的留言（會寫在通知信裡，例如提早 15 分鐘到、場地復原方式；婉拒時可說明原因或建議其他時段）" />
        {error && <p className="bk-err" role="alert">{error}</p>}
        <div className="bk-admin-actions">
          <span className="bk-muted" style={{ marginRight: 'auto' }}>按下後會自動寄信通知申請人。</span>
          <button type="button" className={`bk-btn ${confirmReject ? 'danger' : 'ghost'}`} disabled={state !== 'idle'} onClick={() => decide('reject')}>{confirmReject ? '確定婉拒' : '婉拒'}</button>
          <SubmitButton type="button" state={state} onClick={() => decide('approve')}>核准預約</SubmitButton>
        </div>
      </div> : <div className="bk-note">這筆預約目前為「{STATUS_LABEL[booking.status]}」。需要調整請到 <Link href="/booking/admin/">管理後台</Link>。</div>}
    </article>}
  </div></section>;
}

