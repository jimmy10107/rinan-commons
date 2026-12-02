'use client';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { STATUS_LABEL, type BookingStatus } from './lib/api';

const Check = () => <svg className="bk-ck" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>;

/** 步驟清單（元件牆 #18） */
export function Steps({ items, current }: { items: string[]; current: number }) {
  return <ol className="bk-steps" aria-label="預約進度">
    {items.map((label, i) => <li key={label} className={i < current ? 'done' : i === current ? 'cur' : ''} aria-current={i === current ? 'step' : undefined}>
      <b>{i < current ? <Check /> : i + 1}</b><span>{label}</span>
    </li>)}
  </ol>;
}

/** 數字加減（元件牆 #03） */
export function Stepper({ value, onChange, min = 1, max = 500, label, id }: { value: number; onChange: (n: number) => void; min?: number; max?: number; label: string; id: string }) {
  const clamp = (n: number) => Math.max(min, Math.min(max, Number.isFinite(n) ? Math.round(n) : min));
  return <div className="bk-stepper">
    <button type="button" aria-label={`${label}減一`} onClick={() => onChange(clamp(value - 1))} disabled={value <= min}>−</button>
    <input id={id} inputMode="numeric" value={value} aria-label={label} onChange={e => onChange(clamp(Number(e.target.value.replace(/\D/g, '')) || min))} />
    <button type="button" aria-label={`${label}加一`} onClick={() => onChange(clamp(value + 1))} disabled={value >= max}>＋</button>
  </div>;
}

/** 單選標籤（元件牆 #08） */
export function ChipGroup({ options, value, onChange, label }: { options: string[]; value: string; onChange: (v: string) => void; label: string }) {
  return <div className="bk-chips" role="radiogroup" aria-label={label}>
    {options.map(o => <button key={o} type="button" role="radio" aria-checked={value === o} className={value === o ? 'on' : ''} onClick={() => onChange(o)}>
      <Check />{o}
    </button>)}
  </div>;
}

/** 分頁切換（元件牆 #02），底色膠囊用彈簧滑動 */
export function Segmented<T extends string>({ options, value, onChange, label }: { options: { value: T; label: ReactNode }[]; value: T; onChange: (v: T) => void; label: string }) {
  const idx = Math.max(0, options.findIndex(o => o.value === value));
  return <div className="bk-seg" role="tablist" aria-label={label} style={{ ['--n' as string]: options.length, ['--i' as string]: idx }}>
    <i aria-hidden="true" />
    {options.map(o => <button key={o.value} type="button" role="tab" aria-selected={o.value === value} className={o.value === value ? 'on' : ''} onClick={() => onChange(o.value)}>{o.label}</button>)}
  </div>;
}

export function StatusBadge({ status }: { status: BookingStatus }) {
  return <span className={`bk-badge ${status}`}>{STATUS_LABEL[status]}</span>;
}

/** 送出按鈕（元件牆 #20）：idle → 轉圈 → 打勾 */
export function SubmitButton({ state, children, onClick, type = 'submit', className = '' }: { state: 'idle' | 'loading' | 'done'; children: ReactNode; onClick?: () => void; type?: 'submit' | 'button'; className?: string }) {
  return <button type={type} onClick={onClick} className={`bk-submit ${state} ${className}`} disabled={state !== 'idle'} aria-busy={state === 'loading'}>
    <span className="bt">{children}</span><i className="spin" aria-hidden="true" /><Check />
  </button>;
}

/** 通知（元件牆 #22） */
export type ToastItem = { id: number; text: string; tone: 'ok' | 'warn' | 'error' };
export function useToast() {
  const [items, setItems] = useState<ToastItem[]>([]);
  const seq = useRef(0);
  const push = useCallback((text: string, tone: ToastItem['tone'] = 'ok') => {
    const id = ++seq.current;
    setItems(list => [...list.slice(-2), { id, text, tone }]);
    window.setTimeout(() => setItems(list => list.filter(t => t.id !== id)), tone === 'error' ? 6500 : 4200);
  }, []);
  return { items, push };
}
export function Toasts({ items }: { items: ToastItem[] }) {
  return <div className="bk-toasts" role="status" aria-live="polite">
    {items.map(t => <div key={t.id} className={`bk-toast ${t.tone}`}><u aria-hidden="true">{t.tone === 'ok' ? <Check /> : '!'}</u><span>{t.text}</span><s aria-hidden="true" /></div>)}
  </div>;
}

/** 進場時淡入：伺服器輸出與一開始就在畫面內的內容都直接顯示；只有在畫面下方的卡片才等捲到時淡入。 */
export function Reveal({ children, className = '' }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<'' | 'pre' | 'in'>('');
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    if (el.getBoundingClientRect().top < window.innerHeight) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setPhase('in'); io.disconnect(); } }, { rootMargin: '0px 0px -8% 0px' });
    setPhase('pre');
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <div ref={ref} className={`bk-reveal ${phase} ${className}`}>{children}</div>;
}
