import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter, SiteHeader } from '../site-shell';
import { sitePath } from '../site-path';
import './rental.css';

export const metadata: Metadata = {
  title: '租借服務｜借書、借場地',
  description: '日南稻站的書和空間都可以借：在稻站書架找書、登入會員借回家讀；或線上預約室內、戶外場地，辦講座、工作坊與聚會。',
  alternates: { canonical: 'https://www.rinancommons.com/rental/' },
  openGraph: { title: '租借服務｜日南稻站', description: '借一本書，借一個地方。日南稻站的書和空間都可以借。', url: 'https://www.rinancommons.com/rental/' },
};

export default function RentalPage() {
  return <main className="commons-page rental-page" id="top">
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
        <p className="rental-lead">稻站書架上的書，可以借回家慢慢讀。</p>
        <ol className="rental-steps">
          <li>在稻站書架找一本想讀的書，看看現在能不能借。</li>
          <li>登入稻站會員，確認借期，完成借閱。</li>
          <li>讀完把書帶回稻站，交給工作人員點收。</li>
        </ol>
        <div className="rental-actions">
          <a className="rental-primary" href={sitePath('/books/index.html')}>逛稻站書架 <span aria-hidden="true">→</span></a>
          <a className="rental-secondary" href={sitePath('/library/')}>借書・我的借閱</a>
        </div>
      </article>
      <article className="rental-card" aria-labelledby="rental-booking-title">
        <p className="rental-icon" aria-hidden="true">🏠</p>
        <p className="rental-kicker">SPACES / 場地預約</p>
        <h2 id="rental-booking-title">借場地</h2>
        <p className="rental-lead">室內、戶外的空間，可以借來辦講座、上課、讀書會或聚會。</p>
        <ol className="rental-steps">
          <li>先看場地行事曆，挑一段還沒有人借的時間。</li>
          <li>跟著五個步驟線上申請，寫下活動名稱和聯絡方式。</li>
          <li>稻站確認後寄 Email 給你，收到確認信才算借到。</li>
        </ol>
        <div className="rental-actions">
          <Link className="rental-primary" href="/booking/">開始借場地 <span aria-hidden="true">→</span></Link>
          <Link className="rental-secondary" href="/booking/#calendar">看場地行事曆</Link>
          <Link className="rental-secondary" href="/booking/sop/">借場地說明</Link>
        </div>
      </article>
    </section>
    <p className="rental-contact">有問題可以寫信到 <a href="mailto:rinancommons@gmail.com">rinancommons@gmail.com</a>，或到<a href={sitePath('/visit/')}>交通資訊</a>看看怎麼來稻站。</p>
    <SiteFooter note="在往返之間，認識日南。" />
  </main>;
}
