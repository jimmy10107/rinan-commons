'use client';

import { useEffect, useState } from 'react';

const stops = [['practice', '建站步驟'], ['films', '看短片'], ['history', '稻站案例'], ['tools', '教材下載']] as const;

export function CourseNav() {
  const [active, setActive] = useState('');
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const update = () => {
      const current = [...stops].reverse().find(([id]) => {
        const section = document.getElementById(id);
        return section && section.getBoundingClientRect().top <= window.innerHeight * 0.4;
      });
      setActive(current?.[0] ?? '');
    };
    const network = () => setOffline(!navigator.onLine);
    update(); network();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    window.addEventListener('online', network);
    window.addEventListener('offline', network);
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      window.removeEventListener('online', network);
      window.removeEventListener('offline', network);
    };
  }, []);
  return <><nav className="guide-nav" aria-label="教室章節">{stops.map(([id, label]) =>
    <a key={id} href={'#'+id} aria-current={active===id?'location':undefined}>{label}</a>)}</nav>
    <div className="guide-network" role="status">{offline && '目前離線。已開啟的步驟和首頁範本仍可使用，恢復連線後再發布或下載講義。'}</div></>;
}
