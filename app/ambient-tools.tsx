'use client';
import { usePathname } from 'next/navigation';
import { EntryMedia } from './entry-media';
import PlantPreloader from './plants/site-preloader';

export function AmbientTools() {
  const path = usePathname() || '';
  // 借書與借場地頁面不放浮動問答與預載，避免蓋住按鈕
  if (/\/(?:library|booking|stories|brand-guide|admin)(?:\/|$)/.test(path)) return null;
  if (/\/exhibition\/to-and-from\/?$/.test(path)) return <EntryMedia/>;
  return <><EntryMedia autoOpen={!/\/explore\/?$/.test(path)}/><PlantPreloader/></>;
}
