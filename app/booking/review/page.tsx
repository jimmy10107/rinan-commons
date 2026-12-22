import type { Metadata } from 'next';
import { SiteFooter, SiteHeader } from '../../site-shell';
import { ReviewApp } from './review-app';
import '../booking.css';

export const metadata: Metadata = {
  referrer: 'no-referrer',
  title: '審核預約',
  description: '從 Gmail 通知信開啟的預約審核頁。',
  robots: { index: false, follow: false },
};

export default function BookingReviewPage() {
  return <main className="commons-page bk-page" id="top">
    <SiteHeader active="booking" />
    <header className="page-intro bk-intro" id="content">
      <p className="kicker">REVIEW <span>審核預約</span></p>
      <h1>審核這筆預約</h1>
      <p>確認時段與聯絡資料後，按下核准或婉拒，系統會更新行事曆並寄信通知申請人。</p>
    </header>
    <ReviewApp />
    <SiteFooter note="在往返之間，認識日南。" />
  </main>;
}
