'use client';
import { useEffect, useRef } from 'react';
import { sitePath } from './site-path';
import Link from 'next/link';
type LinkItem = readonly [string, string, string, 'sub'?];
type LinkGroup = readonly [string, string, null, readonly LinkItem[]];
type Item = LinkItem | LinkGroup;
export function MobileMenu({items,active}:{items:readonly Item[];active:string}) {
  const ref=useRef<HTMLDetailsElement>(null);
  useEffect(()=>{
    const close=(event:PointerEvent)=>{if(ref.current&&!ref.current.contains(event.target as Node)) ref.current.open=false;};
    const escape=(event:KeyboardEvent)=>{if(event.key==='Escape'&&ref.current?.open){ref.current.open=false;ref.current.querySelector('summary')?.focus();}};
    document.addEventListener('pointerdown',close);document.addEventListener('keydown',escape);
    return()=>{document.removeEventListener('pointerdown',close);document.removeEventListener('keydown',escape);};
  },[]);
  function renderLink([id, label, path, sub]: LinkItem, grouped = false) {
    if (['bike', 'cityBike', 'passport', 'books'].includes(id)) {
      return <a key={id} className={sub || grouped ? 'mobile-sub' : undefined} href={sitePath(path)} aria-current={active===id?'page':undefined} onClick={()=>{if(ref.current)ref.current.open=false;}}>
        <span className="mobile-link-label">{label}</span><span className="mobile-link-arrow" aria-hidden="true">→</span>
      </a>;
    }
    return <Link key={id} className={sub || grouped ? 'mobile-sub' : undefined} href={path}
      aria-current={active===id?'page':undefined} onClick={()=>{if(ref.current)ref.current.open=false;}}
    ><span className="mobile-link-label">{label}</span><span className="mobile-link-arrow" aria-hidden="true">→</span></Link>;
  }

  return <details ref={ref} className="mobile-menu">
    <summary><span className="menu-label-closed">選單</span><span className="menu-label-open">關閉</span><span className="menu-toggle-icon" aria-hidden="true">＋</span></summary>
    <nav aria-label="手機網站導覽">{items.map(item => item[2] === null
      ? <details key={item[0]} className="mobile-nav-group" name="mobile-navigation-group">
          <summary className={item[3].some(link => link[0] === active) ? 'mobile-group-current' : undefined}><span>{item[1]}</span><span className="mobile-group-chevron" aria-hidden="true">⌄</span></summary>
          <div className="mobile-group-links">{item[3].map(link => renderLink(link, true))}</div>
        </details>
      : renderLink(item))}
    </nav>
  </details>;
}
