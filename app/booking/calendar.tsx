'use client';
// 月曆：沿用「日南稻站 元件展示牆」01 日曆的互動模型——選取膠囊以彈簧曲線滑到新日期、活動以小圓點標示、今天加外圈。
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { monthCells, parseYmd, shiftMonth, WEEK } from './lib/time';

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export type DayMeta = { disabled?: boolean; marks?: ('booked' | 'pending' | 'picked')[]; note?: string };

export function MonthCalendar({ month, onMonthChange, selected, onSelect, today, meta, canPrev = true, canNext = true, caption }: {
  month: { y: number; m: number };
  onMonthChange: (m: { y: number; m: number }) => void;
  selected?: string;
  onSelect: (date: string) => void;
  today: string;
  meta: (date: string) => DayMeta;
  canPrev?: boolean;
  canNext?: boolean;
  caption?: string;
}) {
  const gridRef = useRef<HTMLDivElement>(null);
  const [pill, setPill] = useState<{ x: number; y: number; s: number; show: boolean; instant: boolean }>({ x: 0, y: 0, s: 34, show: false, instant: true });
  const [dir, setDir] = useState<0 | 1 | -1>(0);
  const cells = monthCells(month.y, month.m);

  const place = useCallback((instant: boolean) => {
    const grid = gridRef.current;
    const btn = selected ? grid?.querySelector<HTMLElement>(`[data-date="${selected}"]`) : null;
    if (!grid || !btn) { setPill(p => ({ ...p, show: false, instant: true })); return; }
    const s = Math.min(btn.offsetWidth, btn.offsetHeight) - 6;
    setPill({ x: btn.offsetLeft + (btn.offsetWidth - s) / 2, y: btn.offsetTop + (btn.offsetHeight - s) / 2, s, show: true, instant });
  }, [selected]);

  useIsoLayoutEffect(() => { place(false); }, [place, month.y, month.m]);
  useEffect(() => {
    const onResize = () => place(true);
    window.addEventListener('resize', onResize);
    document.fonts?.ready.then(onResize).catch(() => undefined);
    return () => window.removeEventListener('resize', onResize);
  }, [place]);

  const go = (delta: 1 | -1) => { setDir(delta); onMonthChange(shiftMonth(month.y, month.m, delta)); };

  const onKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const steps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (!(e.key in steps) || !selected) return;
    const { d } = parseYmd(selected);
    const target = cells.find(c => c && parseYmd(c).d === d + steps[e.key]);
    if (target && !meta(target).disabled) {
      e.preventDefault();
      onSelect(target);
      requestAnimationFrame(() => gridRef.current?.querySelector<HTMLElement>(`[data-date="${target}"]`)?.focus());
    }
  };

  return <div className="bk-cal">
    <div className="bk-cal-head">
      <button type="button" className="bk-round" onClick={() => go(-1)} disabled={!canPrev} aria-label="上個月">‹</button>
      <div><b aria-live="polite">{month.y} 年 {month.m} 月</b>{caption && <span>{caption}</span>}</div>
      <button type="button" className="bk-round" onClick={() => go(1)} disabled={!canNext} aria-label="下個月">›</button>
    </div>
    <div className="bk-cal-week" aria-hidden="true">{WEEK.map(w => <span key={w}>{w}</span>)}</div>
    <div className={`bk-cal-grid ${dir === 1 ? 'from-next' : dir === -1 ? 'from-prev' : ''}`} ref={gridRef} key={`${month.y}-${month.m}`} onKeyDown={onKey}>
      <span className={`bk-cal-pill ${pill.show ? 'show' : ''} ${pill.instant ? 'instant' : ''}`} aria-hidden="true"
        style={{ width: pill.s, height: pill.s, transform: `translate(${pill.x}px, ${pill.y}px)` }} />
      {cells.map((c, i) => {
        if (!c) return <span key={`blank-${i}`} className="bk-cal-blank" />;
        const m = meta(c);
        const day = parseYmd(c).d;
        const marks = [...new Set(m.marks ?? [])];
        const label = `${month.m} 月 ${day} 日 星期${WEEK[(i) % 7]}${m.note ? `，${m.note}` : ''}${m.disabled ? '，不開放預約' : ''}`;
        return <button type="button" key={c} data-date={c} disabled={m.disabled} aria-pressed={selected === c} aria-label={label}
          className={`${selected === c ? 'sel' : ''} ${c === today ? 'today' : ''}`} onClick={() => onSelect(c)}>
          <span className="n">{day}</span>
          <span className="dots" aria-hidden="true">{marks.slice(0, 3).map(k => <i key={k} className={k} />)}</span>
        </button>;
      })}
    </div>
  </div>;
}
