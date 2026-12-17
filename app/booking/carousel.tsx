'use client';
// 照片輪播：手機左右滑（下一張露出一點邊，看得出可以滑）、左右箭頭、張數、圓點（目前那張拉長成膠囊）。
// 圖片路徑若是 xxx-1280.webp，會自動搭配 xxx-640.webp 給手機用。
import { useCallback, useEffect, useRef, useState } from 'react';
import { sitePath } from '../site-path';

export type Photo = { src: string; alt: string };

const srcSetOf = (src: string) => (/-1280\.webp$/.test(src)
  ? `${sitePath(src.replace(/-1280\.webp$/, '-640.webp'))} 640w, ${sitePath(src)} 1280w`
  : undefined);

export function Carousel({ photos, label }: { photos: Photo[]; label: string }) {
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const [largeIndex, setLargeIndex] = useState(0);
  const count = photos.length;

  const step = () => {
    const el = track.current;
    const slides = el ? (Array.from(el.children) as HTMLElement[]) : [];
    return slides.length > 1 ? slides[1].offsetLeft - slides[0].offsetLeft : el?.clientWidth ?? 1;
  };

  const go = useCallback((k: number) => {
    const el = track.current;
    if (!el) return;
    const target = Math.max(0, Math.min(count - 1, k));
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({ left: target * step(), behavior: reduce ? 'auto' : 'smooth' });
  }, [count]);

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setIndex(Math.max(0, Math.min(count - 1, Math.round(el.scrollLeft / step())))));
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => { el.removeEventListener('scroll', onScroll); cancelAnimationFrame(raf); };
  }, [count]);

  const showPhoto = (k: number, trigger: HTMLButtonElement) => {
    opener.current = trigger;
    setLargeIndex(k);
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  };
  const closePhoto = () => dialog.current?.close();
  const movePhoto = (delta: number) => setLargeIndex(k => Math.max(0, Math.min(count - 1, k + delta)));

  if (!count) return null;
  return <div className="bk-car" role="region" aria-roledescription="carousel" aria-label={label}>
    <div className="bk-car-view">
      <div className={`bk-car-track ${count > 1 ? 'multi' : ''}`} ref={track} tabIndex={count > 1 ? 0 : -1}
        onKeyDown={e => {
          if (e.key === 'ArrowRight') { e.preventDefault(); go(index + 1); }
          if (e.key === 'ArrowLeft') { e.preventDefault(); go(index - 1); }
        }}>
        {photos.map((p, k) => <figure key={p.src} className="bk-car-slide" role="group" aria-roledescription="slide" aria-label={`第 ${k + 1} 張，共 ${count} 張`}>
          <button type="button" className="bk-car-zoom" aria-label={`放大第 ${k + 1} 張照片：${p.alt}`} aria-haspopup="dialog" onClick={e => showPhoto(k, e.currentTarget)}>
            <img src={sitePath(p.src)} srcSet={srcSetOf(p.src)} sizes="(min-width: 760px) 640px, 86vw" alt={p.alt}
              width={1280} height={960} loading={k === 0 ? 'eager' : 'lazy'} decoding="async" draggable={false} />
            <span className="bk-car-zoom-hint" aria-hidden="true"><span className="bk-car-zoom-icon" />放大</span>
          </button>
        </figure>)}
      </div>
      {count > 1 && <>
        <span className="bk-car-count" aria-hidden="true">{index + 1} / {count}</span>
        <button type="button" className="bk-car-nav prev" onClick={() => go(index - 1)} disabled={index === 0} aria-label="上一張照片">‹</button>
        <button type="button" className="bk-car-nav next" onClick={() => go(index + 1)} disabled={index === count - 1} aria-label="下一張照片">›</button>
      </>}
    </div>
    {count > 1 && <div className="bk-car-dots">
      {photos.map((p, k) => <button type="button" key={p.src} className={k === index ? 'on' : ''} aria-label={`看第 ${k + 1} 張照片`} aria-current={k === index ? 'true' : undefined} onClick={() => go(k)} />)}
    </div>}
    <dialog ref={dialog} className="bk-photo-dialog" aria-label={`${label}放大檢視`}
      onClose={() => opener.current?.focus({ preventScroll: true })}
      onClick={e => { if (e.target === e.currentTarget) closePhoto(); }}
      onKeyDown={e => {
        if (e.key === 'ArrowRight') { e.preventDefault(); movePhoto(1); }
        if (e.key === 'ArrowLeft') { e.preventDefault(); movePhoto(-1); }
      }}>
      <div className="bk-photo-panel">
        <div className="bk-photo-head">
          <span aria-live="polite">{largeIndex + 1} / {count}</span>
          <button type="button" className="bk-photo-close" onClick={closePhoto} autoFocus aria-label="關閉放大照片">關閉 ×</button>
        </div>
        <figure className="bk-photo-figure">
          <img src={sitePath(photos[largeIndex]?.src ?? photos[0].src)} alt={photos[largeIndex]?.alt ?? photos[0].alt} loading="lazy" decoding="async" />
          <figcaption>{photos[largeIndex]?.alt ?? photos[0].alt}</figcaption>
        </figure>
        {count > 1 && <div className="bk-photo-nav">
          <button type="button" onClick={() => movePhoto(-1)} disabled={largeIndex === 0} aria-label="放大檢視上一張">‹ 上一張</button>
          <button type="button" onClick={() => movePhoto(1)} disabled={largeIndex === count - 1} aria-label="放大檢視下一張">下一張 ›</button>
        </div>}
      </div>
    </dialog>
  </div>;
}

