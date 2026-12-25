import type { Metadata } from 'next';
import { SiteFooter, SiteHeader } from '../site-shell';
import { PublicGraph, publicMetadata } from '../seo';
import { publicFacts } from '../public-facts';
import { BookingApp } from './booking-app';
import './booking.css';

const summary = '臺中大甲日南稻站室內、戶外場地預約。先查看行事曆，填寫活動、時段與聯絡資料，費用依活動內容由稻站回信確認。';
export const metadata: Metadata = publicMetadata('/booking','臺中大甲場地預約｜室內與戶外空間',summary);

export default function BookingPage() {
  return <main className="commons-page bk-page bk-easy-page" id="top">
    <PublicGraph path="/booking" name="日南稻站場地預約" description={summary} service/>
    <SiteHeader active="booking" />
    <header className="page-intro bk-intro bk-easy-intro" id="content">
      <p className="kicker">BOOKING <span>借場地</span></p>
      <h1>借稻站的場地</h1>
      <p>跟著五個步驟申請講座、課程、讀書會或聚會。{publicFacts.costs}稻站確認後會寄 Email 給你。</p>
    </header>
    <BookingApp />
    <SiteFooter note="在往返之間，認識日南。" />
  </main>;
}
