import { MobileMenu } from './mobile-menu';
import { DesktopNavDisclosure } from './desktop-nav-disclosure';
import Link from 'next/link';
import { sitePath } from './site-path';
import { publicFacts } from './public-facts';
import { site } from './content';
import './site-nav.css';
export type SiteSection = 'activities' | 'faq' | 'guide' | 'research' | 'bike' | 'cityBike' | 'home' | 'passport' | 'about' | 'stories' | 'walk' | 'market' | 'exhibition' | 'visit' | 'explore' | 'plants' | 'books' | 'booking' | 'rental' | 'copyright';
const discoveryLabel = '關於稻站';
const discoveryLinks = [
  ['about','認識稻站','舊營房的故事與空間','/about/'],
  ['stories','地方筆記','日南的人物與地方故事','/stories/'],
  ['bike','騎進日南','10 條日南路線、看風雨與約人','/bike/'],
  ['cityBike','騎進臺中','104 條全市路線、地圖與騎乘規劃','/bike/taichung/'],
  ['visit','交通資訊','到站路線與開放時間','/visit/'],
  ['guide','日南小旅行','半日走讀、單車與親子資訊','/guide/'],
  ['research','日南九里研究','Rinan GeoLab 研究導讀','/research/'],
  ['faq','常見問題','參觀、交通、場租、展覽','/faq/'],
] as const;
const rentalServices = [
  ['books','借書','稻站書架・找書、借書','/books/index.html'],
  ['booking','借場地','室內、戶外場地預約','/booking/'],
] as const;
const navigation = [
  ['exhibition','往返策展','/exhibition/to-and-from/'], ['explore','九里互動地圖','/explore/'], ['plants','日南植物形態室','/plants/'],
] as const;
const activitiesLink = ['activities','活動行事曆','/activities/'] as const;
const rentalLink = ['rental','租借服務','/rental/'] as const;
const homeLink = ['home','首頁','/'] as const;
const mobileNavigation = [
  activitiesLink,
  ['discovery',discoveryLabel,null,discoveryLinks.map(([id,label,,path]) => [id,label,path] as const)],
  ...navigation,
  ['services', '租借服務', null, [rentalLink, ['books','借書｜稻站書架','/books/index.html'], ['booking','借場地｜場地預約','/booking/']]],
  homeLink,
] as const;

export function SiteHeader({ active }: { active: SiteSection }) {
  const renderLink = ([id,label,path]: readonly [SiteSection,string,string]) =>
    id === 'passport'
      ? <a key={id} href={sitePath(path)} aria-current={active===id?'page':undefined}>{label}</a>
      : <Link key={id} className={active===id?'active':''} href={path} aria-current={active===id?'page':undefined}>{label}</Link>;
  const renderSubLink = ([id,label,note,path]: readonly [SiteSection,string,string,string]) =>
    id === 'bike' || id === 'cityBike' || id === 'books'
      ? <a key={id} href={sitePath(path)}><strong>{label}</strong><small>{note}</small></a>
      : <Link key={id} href={path} aria-current={active===id?'page':undefined}><strong>{label}</strong><small>{note}</small></Link>;
  return <><a className="skip-link" href="#content">跳至主要內容</a><header className="site-header">
    <a className="site-brand site-brand-mark" href="https://www.rinancommons.com/" aria-label="返回日南稻站首頁"><span className="site-brand-logo site-brand-logo-primary"><img src={sitePath('/images/rinan-commons-primary-logo.png')} alt="" width="1200" height="1200" /></span><span className={active === "home" ? "site-brand-name" : "site-brand-name site-brand-name-mobile"}>日南稻站 <small>RINAN COMMONS</small></span></a>
    <nav className="site-navigation" aria-label="網站主要導覽">
      {renderLink(activitiesLink)}
      <DesktopNavDisclosure label={discoveryLabel} active={discoveryLinks.some(([id]) => id === active)}>
        {discoveryLinks.map(renderSubLink)}
      </DesktopNavDisclosure>
      {navigation.map(renderLink)}
      <div className="nav-group">
        <Link className={active===rentalLink[0] || rentalServices.some(([id]) => id === active) ? 'active' : ''}
          href={rentalLink[2]} aria-current={active===rentalLink[0]?'page':undefined}
        >{rentalLink[1]}<span className="nav-caret" aria-hidden="true">▾</span></Link>
        <div className="nav-sub">{rentalServices.map(renderSubLink)}</div>
      </div>
      {renderLink(homeLink)}
    </nav>
    <MobileMenu items={mobileNavigation} active={active} />
  </header></>;
}
export function SiteFooter({ note }: { note: string }) {
  return <footer className="commons-footer"><div className="footer-top"><a href={sitePath('/')}><strong>日南稻站</strong><span>RINAN COMMONS</span></a><p>{note}</p><a href="#top" className="to-top">回到頁首 ↑</a></div><div className="footer-bottom"><p>{site.address}<br />{site.opening}<br /><a href={"mailto:"+publicFacts.email}>{publicFacts.email}</a></p><nav aria-label="頁尾導覽"><a href={sitePath('/activities/')}>活動行事曆</a><a href={sitePath('/faq/')}>常見問題</a><a href={sitePath('/guide/')}>日南小旅行</a><a href={sitePath('/research/')}>地方研究</a><a href={sitePath('/about/')}>關於稻站</a><a href={sitePath('/explore/')}>九里互動地圖</a><a href={sitePath('/plants/')}>日南植物形態室</a><a href={sitePath('/visit/')}>到訪交通</a><a href={sitePath('/rental/')}>租借服務</a><a href={sitePath('/exhibition/to-and-from/')}>往返策展</a></nav></div><CopyrightLine /></footer>;
}
export function CopyrightLine() {
  return <small className="copyright-line"><span>© 2026 <Link href="/">日南稻站 Rinan Commons</Link><span aria-hidden="true">｜</span><Link href="/copyright/">版權聲明</Link><span aria-hidden="true">｜</span><span className="copyright-rights">保留所有權利</span></span><br /><span>好土文化製造所有限公司｜統一編號 60520613</span></small>;
}

