import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter, SiteHeader } from '../../../site-shell';
import { AdminApp } from './admin-app';
import '../booking.css';

export const metadata: Metadata = {
  title: '預約管理後台',
  description: '日南稻站場地預約的審核、行事曆與活動建立。',
  robots: { index: false, follow: false },
};

export default function BookingAdminPage() {
  return <main className="commons-page bk-page" id="top">
    <SiteHeader active="booking" />
    <header className="page-intro bk-intro" id="content">
      <p className="kicker">ADMIN <span>預約管理</span></p>
      <h1>預約管理後台</h1>
      <p>審核線上申請、查看行事曆，或直接把稻站自己的活動排進去。流程與設定說明請見 <Link href="/booking/test/sop/">預約 SOP</Link>。</p>
    </header>
    <AdminApp />
    <SiteFooter note="在往返之間，認識日南。" />
  </main>;
}
