'use client';
import { useEffect, useRef } from 'react';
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
    return <Link key={id} className={sub || grouped ? 'mobile-sub' : undefined} href={path}
      aria-current={active===id?'page':undefined} onClick={()=>{if(ref.current)ref.current.open=false;}}
    >{label}<span aria-hidden="true">↗</span></Link>;
  }

  return <details ref={ref} className="mobile-menu">
    <summary>選單 <span aria-hidden="true">＋</span></summary>
    <nav aria-label="手機網站導覽">{items.map(item => item[2] === null
      ? <div key={item[0]} className="mobile-nav-group" role="group" aria-label={item[1]}>
          <p className="mobile-nav-label">{item[1]}</p>
          {item[3].map(link => renderLink(link, true))}
        </div>
      : renderLink(item))}
    </nav>
  </details>;
}
