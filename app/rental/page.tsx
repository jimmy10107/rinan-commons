import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter, SiteHeader } from '../site-shell';
import { PublicGraph, publicMetadata } from '../seo';
import { publicFacts } from '../public-facts';
import { sitePath } from '../site-path';
import './rental.css';

const summary = '日南稻站的書和空間都可以借：一般借期 14 天；也可線上申請室內、戶外場地，辦講座、工作坊與聚會。場地費用依活動個案確認。';
export const metadata: Metadata = publicMetadata('/rental','租借服務｜借書、借場地',summary);

export default function RentalPage() {
  return <main className="commons-page rental-page" id="top">
    <PublicGraph path="/rental" name="稻站租借服務" description={summary} service/>
    <SiteHeader active="rental" />
    <header className="page-intro" id="content">
      <p className="kicker">RENTAL / 租借服務</p>
      <h1>借一本書，<br />借一個地方。</h1>
      <p>稻站的書和空間都可以借。想做什麼，就從下面挑一個開始。</p>
    </header>
    <section className="editorial-section rental-services" aria-label="租借服務項目">
      <article className="rental-card" aria-labelledby="rental-books-title">
        <p className="rental-icon" aria-hidden="true">📚</p>
        <p className="rental-kicker">BOOKS / 稻站書架</p>
        <h2 id="rental-books-title">借書</h2>
        <p className="rental-lead">{publicFacts.books}</p>
        <ol className="rental-steps">
          <li>在稻站書架找一本想讀的書，看看現在能不能借。</li>
          <li>登入稻站會員，確認借期，完成借閱。</li>
          <li>讀完把書帶回稻站，交給工作人員點收。</li>
        </ol>
        <div className="rental-actions">
          <a className="rental-primary" data-rinan-control="rental-shelf" href={sitePath('/books/index.html')}>逛稻站書架 <span aria-hidden="true">→</span></a>
          <a className="rental-secondary" data-rinan-control="rental-library" href={sitePath('/library/')}>借書・我的借閱</a>
        </div>
      </article>
      <article className="rental-card" aria-labelledby="rental-booking-title">
        <p className="rental-icon" aria-hidden="true">🏠</p>
        <p className="rental-kicker">SPACES / 場地預約</p>
        <h2 id="rental-booking-title">借場地</h2>
        <p className="rental-lead">室內、戶外的空間，可以借來辦講座、上課、讀書會或聚會。{publicFacts.costs}</p><p><strong>室內平常 30–45 人</strong>；加租椅子最多約 100 人，戶外約 60 人。每天 9:00–22:00 可申請，最少 1 小時，使用日前 2–120 天線上申請。金額依活動內容個別確認；未公告固定價格區間。</p>
        <ol className="rental-steps">
          <li>先看場地行事曆，挑一段還沒有人借的時間。</li>
          <li>跟著五個步驟線上申請，寫下活動名稱和聯絡方式。</li>
          <li>稻站確認後寄 Email 給你，收到確認信才算借到。</li>
        </ol>
        <div className="rental-actions">
          <Link className="rental-primary" data-rinan-control="rental-booking" href="/booking/">開始借場地 <span aria-hidden="true">→</span></Link>
          <Link className="rental-secondary" data-rinan-control="rental-calendar" href="/booking/#calendar">看場地行事曆</Link>
          <Link className="rental-secondary" data-rinan-control="rental-sop" href="/booking/sop/">借場地說明</Link>
        </div>
      </article>
    </section>
    <p className="rental-contact">有問題可以寫信到 <a href="mailto:rinancommons@gmail.com">rinancommons@gmail.com</a>，或到<a href={sitePath('/visit/')}>交通資訊</a>看看怎麼來稻站。</p>
    <SiteFooter note="在往返之間，認識日南。" />
  </main>;
}
