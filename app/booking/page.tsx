import type { Metadata } from 'next';
import { SiteFooter, SiteHeader } from '../site-shell';
import { BookingApp } from './booking-app';
import './booking.css';

export const metadata: Metadata = {
  title: '借場地｜五個步驟借稻站',
  description: '選地方、選日子、選時間、說說要做什麼、留下聯絡方式，五個步驟就能向日南稻站借場地。稻站確認後會寄 Email 給你。',
  alternates: { canonical: 'https://www.rinancommons.com/booking/' },
  openGraph: { title: '借場地｜日南稻站', description: '五個步驟，線上向日南稻站借場地。先看場地行事曆，挑一個空的時間。', url: 'https://www.rinancommons.com/booking/' },
};

export default function BookingPage() {
  return <main className="commons-page bk-page bk-easy-page" id="top">
    <SiteHeader active="booking" />
    <header className="page-intro bk-intro bk-easy-intro" id="content">
      <p className="kicker">BOOKING <span>借場地</span></p>
      <h1>借稻站的場地</h1>
      <p>跟著五個步驟，點一點就好。稻站確認後，會寄 Email 告訴你。</p>
    </header>
    <BookingApp />
    <SiteFooter note="在往返之間，認識日南。" />
  </main>;
}
