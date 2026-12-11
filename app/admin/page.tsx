import type { Metadata } from 'next';
import { AdminApp } from './admin-app';
import './admin.css';
import './wall/wall.css';

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

export const metadata: Metadata = {
  title: '數據牆後台',
  description: '日南稻站內部使用的數據牆，需要登入。',
  robots: { index: false, follow: false },
};

// 不放在官網選單，也不進 sitemap；登入與權限由 Supabase Edge Function rinan-admin 檢查。
export default function AdminPage() {
  return <main className="adm-page" id="top">
    <header className="adm-bar">
      <a className="adm-logo" href={`${basePath}/`} aria-label="回日南稻站官網">
        <img src={`${basePath}/images/rinan-commons-circle-logo.png`} alt="" width={1638} height={2048} />
      </a>
      <div className="adm-name">
        <strong>數據牆後台</strong>
        <span>日南稻站 RINAN COMMONS</span>
      </div>
    </header>
    <AdminApp />
  </main>;
}
