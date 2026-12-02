import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter, SiteHeader } from '../site-shell';
import { BookingApp } from './booking-app';
import './booking.css';

export const metadata: Metadata = {
  title: '場地預約｜用一句話預約稻站時段',
  description: '日南稻站固定開放週一、週三 14:00–22:00，其他時段採預約制。用一句話描述需求或在月曆上選時段，填寫基本資料後送出，由稻站審核並以 Email 回覆。',
  alternates: { canonical: 'https://www.rinancommons.com/booking/' },
};

export default function BookingPage() {
  return <main className="commons-page bk-page" id="top">
    <SiteHeader active="booking" />
    <header className="page-intro bk-intro" id="content">
      <p className="kicker">BOOKING <span>場地預約</span></p>
      <h1>在稻站，<br className="bk-br" />留一段時間給大家。</h1>
      <p>日南稻站固定開放週一、週三 14:00–22:00，其他時段採預約制。用一句話說出需求，或直接在月曆上選時段；送出後時段先保留為「審核中」，稻站確認後以 Email 回覆。</p>
    </header>
    <nav className="bk-jump" aria-label="預約頁內導覽">
      <a href="#nl"><b>01</b>一句話預約</a>
      <a href="#slots"><b>02</b>看空檔</a>
      <a href="#form"><b>03</b>填資料</a>
      <a href="#lookup"><b>04</b>查詢／取消</a>
      <Link href="/booking/sop/"><b>SOP</b>預約流程</Link>
    </nav>
    <BookingApp />
    <SiteFooter note="在往返之間，認識日南。" />
  </main>;
}
