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
      <p>審核線上申請、查看行事曆，或直接把稻站自己的活動排進去。操作說明在本頁最下方；給申請人看的說明是 <Link href="/booking/test/sop/">借場地說明</Link>。</p>
    </header>
    <AdminApp />
    <section className="bk-section bk-staff" aria-labelledby="staff-h"><div className="bk-wrap">
      <div className="bk-sec-head"><span className="bk-no">?</span><div><h2 id="staff-h">操作說明（給稻站夥伴）</h2><p>點開需要的項目就好。</p></div></div>
      <div className="bk-card bk-faq">
        <details open><summary>審核一筆預約<i aria-hidden="true" /></summary><ul>
          <li>rinancommons@gmail.com 會收到主旨為【新預約待審核】的信，內含時段、聯絡資料與申請人的備註；直接回覆這封信會寄給申請人。</li>
          <li>按信裡的「審核這筆預約」，不用登入就能核准或婉拒（連結 21 天內有效）；也可以在上方「待審核」一次處理多筆。</li>
          <li>核准前確認當天有人值班、設備與動線可行；室內使用需有稻站夥伴在場。</li>
          <li>核准時可寫提醒（提早 15 分鐘到、場地復原方式、費用）；婉拒時說明原因或建議其他時段。按下後系統自動寄信給申請人。</li>
          <li>建議在 Gmail 設定篩選器：主旨含「新預約待審核」→ 加上標籤並標為重要。</li>
        </ul></details>
        <details><summary>稻站自己的活動<i aria-hidden="true" /></summary><ul>
          <li>在上方「新增活動」用一句話或表單建立，送出就直接上行事曆並佔用時段，不需審核、不寄信。</li>
          <li>休館、整理或保留時段也用這裡排。</li>
        </ul></details>
        <details><summary>同步到 Google 日曆<i aria-hidden="true" /></summary><ul>
          <li>在上方「通知與訂閱」取得私密網址，貼到 Google 日曆「透過網址新增」。</li>
          <li>已核准的預約會自動出現（Google 約每幾小時更新）。網址含聯絡資料，只給內部夥伴。</li>
        </ul></details>
        <details><summary>活動前後<i aria-hidden="true" /></summary><ul>
          <li>活動前一天：打電話或回信提醒時間、交通與注意事項。</li>
          <li>活動當天：開門、確認人數與設備。活動後：檢查場地復原。</li>
          <li>每月看一次「通知與訂閱」裡寄送失敗的信。</li>
        </ul></details>
        <details><summary>啟用 Gmail 寄信<i aria-hidden="true" /></summary><ul>
          <li>登入 rinancommons@gmail.com，開啟兩步驟驗證。</li>
          <li>到 Google 帳戶「安全性」→「應用程式密碼」，建立一組名為「稻站預約」的密碼。</li>
          <li>在 Supabase 專案 → Edge Functions → Secrets 新增 <code>GMAIL_APP_PASSWORD</code>，貼上那組 16 碼密碼。</li>
          <li>回到上方「通知與訂閱」，把寄送失敗的信按「重寄」。</li>
        </ul></details>
        <details><summary>新增或移除管理者<i aria-hidden="true" /></summary><ul>
          <li>管理者用 Supabase 帳號登入（與叫號系統相同）。</li>
          <li>在 Supabase SQL Editor 執行 <code>insert into rinan_booking.admins (email) values (&apos;新夥伴@example.com&apos;);</code></li>
          <li>移除：<code>delete from rinan_booking.admins where email = &apos;…&apos;;</code></li>
        </ul></details>
        <details><summary>調整空間、時間與規則<i aria-hidden="true" /></summary><ul>
          <li>空間與容量：<code>rinan_booking.spaces</code>；每週可預約時間：<code>rinan_booking.hours</code>（刪掉某一天＝那天不開放線上預約）。</li>
          <li>提前時數、開放天數、活動類型、通知信箱：<code>rinan_booking.config</code>。</li>
          <li>修改後網站與「借場地說明」頁會自動使用新設定，不需要重新部署。</li>
        </ul></details>
      </div>
    </div></section>
    <SiteFooter note="在往返之間，認識日南。" />
  </main>;
}
