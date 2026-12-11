import { MobileMenu } from './mobile-menu';
import Link from 'next/link';
import { sitePath } from './site-path';
import { site } from './content';
import './site-nav.css';
export type SiteSection = 'home' | 'passport' | 'about' | 'stories' | 'walk' | 'market' | 'exhibition' | 'visit' | 'explore' | 'plants' | 'books' | 'booking' | 'rental' | 'copyright';
const desktopNavigation = [
  ['passport','走傱護照','/passport/'], ['about','關於稻站','/about/'], ['stories','地方筆記','/stories/'],
  ['exhibition','往返策展','/exhibition/to-and-from/'], ['explore','九里互動地圖','/explore/'], ['plants','日南植物形態室','/plants/'],
  ['visit','交通資訊','/visit/'], ['rental','租借服務','/rental/'], ['home','首頁','/'],
] as const;
// 租借服務：借書（稻站書架）與借場地（場地預約）兩個系統首頁
export const rentalServices = [
  ['books','借書','稻站書架・找書、借書','/books/index.html'],
  ['booking','借場地','室內、戶外場地預約','/booking/'],
] as const;
const rentalSections: readonly SiteSection[] = ['rental','books','booking'];
const mobileNavigation = [
  ['passport','走傱護照','/passport/'], ['about','關於稻站','/about/'], ['visit','交通資訊','/visit/'], ['stories','地方筆記','/stories/'],
  ['exhibition','往返策展','/exhibition/to-and-from/'], ['explore','九里互動地圖','/explore/'], ['plants','日南植物形態室','/plants/'],
  ['rental','租借服務','/rental/'], ['books','借書｜稻站書架','/books/index.html','sub'], ['booking','借場地｜場地預約','/booking/','sub'], ['home','首頁','/'],
] as const;
export function SiteHeader({ active }: { active: SiteSection }) {
  const links = desktopNavigation.map(([id,label,path])=>id==='rental'
    ? <div key={id} className="nav-group"><Link className={rentalSections.includes(active)?'active':''} href={path} aria-current={active===id?'page':undefined}>{label}<span className="nav-caret" aria-hidden="true">▾</span></Link><div className="nav-sub">{rentalServices.map(([sid,slabel,note,spath])=><Link key={sid} href={spath} aria-current={active===sid?'page':undefined}><strong>{slabel}</strong><small>{note}</small></Link>)}</div></div>
    : <Link key={id} className={active===id?'active':''} href={path} aria-current={active===id?'page':undefined}>{label}</Link>);
  return <><a className="skip-link" href="#content">跳至主要內容</a><header className="site-header">
    <a className="site-brand site-brand-mark" href="https://www.rinancommons.com/" aria-label="返回日南稻站首頁"><span className="site-brand-logo site-brand-logo-primary"><img src={sitePath('/images/rinan-commons-primary-logo.png')} alt="" width="1200" height="1200" /></span></a>
    <nav className="site-navigation" aria-label="網站主要導覽">{links}</nav>
    <MobileMenu items={mobileNavigation} active={active} />
  </header></>;
}
export function SiteFooter({ note }: { note: string }) {
  return <footer className="commons-footer"><div className="footer-top"><a href={sitePath('/')}><strong>日南稻站</strong><span>RINAN COMMONS</span></a><p>{note}</p><a href="#top" className="to-top">回到頁首 ↑</a></div><div className="footer-bottom"><p>{site.address}<br />{site.opening}</p><nav aria-label="頁尾導覽"><a href={sitePath('/passport/')}>走傱護照</a><a href={sitePath('/about/')}>關於稻站</a><a href={sitePath('/explore/')}>九里互動地圖</a><a href={sitePath('/plants/')}>日南植物形態室</a><a href={sitePath('/visit/')}>到訪交通</a><a href={sitePath('/rental/')}>租借服務</a><a href={sitePath('/exhibition/to-and-from/')}>往返策展</a></nav></div><CopyrightLine /></footer>;
}
export function CopyrightLine() {
  return <small className="copyright-line"><span>© 2026 <Link href="/">日南稻站 Rinan Commons</Link><span aria-hidden="true">｜</span><Link href="/copyright/">版權聲明</Link><span aria-hidden="true">｜</span>保留所有權利</span><br /><span>好土文化製造所有限公司｜統一編號 60520613</span></small>;
}
