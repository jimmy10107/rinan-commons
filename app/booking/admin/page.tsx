import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter, SiteHeader } from '../../site-shell';
import { AdminApp } from './admin-app';
import '../booking.css';

export const metadata: Metadata = {
  referrer: 'no-referrer',
  title: '預約管理後台',
  description: '日南稻站場地預約的審核、行事曆與活動建立。',
  robots: { index: false, follow: false },
};

export default function BookingAdminPage() {
  return <main className="commons-page bk-page bk-easy-page" id="top">
    <SiteHeader active="booking" />
    <header className="page-intro bk-intro bk-easy-intro" id="content">
      <p className="kicker">ADMIN <span>預約管理</span></p>
      <h1>預約管理後台</h1>
      <p>給稻站夥伴用：確認申請、看行事曆、排稻站自己的活動。</p>
    </header>
    <AdminApp />
    <section className="bk-easy bk-adm-guide" aria-labelledby="staff-h">
      <h2 id="staff-h">操作說明</h2>
      <p className="bk-easy-lead">點開需要的項目就好。給申請人看的說明在 <Link href="/booking/sop/">借場地說明</Link>。</p>
      <div className="bk-sop-faq">
        <details id="staff-review"><summary>確認一筆申請</summary><ul>
          <li>有新申請時，rinancommons@gmail.com 會收到主旨是【新預約待審核】的信。直接回覆這封信，就會寄給申請人。</li>
          <li>按信裡的「審核這筆預約」，新寄出的連結 24 小時內有效；之前已寄出的連結依原期限有效。綁定雙因素驗證後，開啟審核連結須同時登入管理後台並完成驗證，連結請勿轉寄；也可以在上面「📬 等你確認」一筆一筆處理。</li>
          <li>核准前先確認：當天有人值班、設備和動線可以；用室內空間時要有稻站夥伴在場。</li>
          <li>「想跟申請人說的話」會寫在通知信裡：核准時可以提醒提早到、怎麼復原場地、費用；婉拒時寫原因或其他可以的時間。</li>
          <li>建議在 Gmail 設定篩選器：主旨含「新預約待審核」→ 加上標籤並標為重要。</li>
        </ul></details>
        <details id="staff-own"><summary>排稻站自己的活動</summary><ul>
          <li>在上面「➕ 排活動」填好就送出，馬上放上行事曆，不用審核、也不寄信。</li>
          <li>休館、整理、保留時間也用這裡排，類型選「休館、保留」。</li>
          <li>在「📅 行事曆」點某一天，再按「在這天排一個活動」，日期會自動帶好。</li>
        </ul></details>
        <details id="staff-change"><summary>取消或改成核准</summary><ul>
          <li>到「🗂️ 全部紀錄」找到那一筆（可以搜尋號碼、名稱、電話），點開後按「取消這個活動」或「改成核准」。</li>
          <li>取消後那段時間會空出來，別人就可以借；勾選「寄信告訴申請人結果」會通知對方。</li>
          <li>要改時間：先取消原本的，再請對方重新申請，或由你用「排活動」排一個新的。</li>
        </ul></details>
        <details id="staff-gcal"><summary>放進 Google 日曆</summary><ul>
          <li>在「📅 行事曆」最下面按「顯示訂閱網址」，複製後貼到 Google 日曆的「其他日曆 → ＋ → 透過網址新增」。</li>
          <li>核准的活動會自動出現（Google 大約每幾個小時更新）。訂閱網址不包含聯絡人、電話與 Email，但仍屬私人網址，只給稻站夥伴。</li>
        </ul></details>
        <details id="staff-day"><summary>活動前後</summary><ul>
          <li>活動前一天：打電話或回信提醒時間、交通與注意事項。</li>
          <li>活動當天：開門、確認人數和設備。結束後：檢查場地有沒有復原。</li>
          <li>上面如果出現「⚠️ 有通知信沒寄出去」，按「重寄」就好。</li>
        </ul></details>
        <details id="staff-mail"><summary>啟用 Gmail 寄信</summary><ul>
          <li>登入 rinancommons@gmail.com，開啟兩步驟驗證。</li>
          <li>到 Google 帳戶「安全性」→「應用程式密碼」，建立一組名為「稻站預約」的密碼。</li>
          <li>在 Supabase 專案 → Edge Functions → Secrets 新增 <code>GMAIL_APP_PASSWORD</code>，貼上那組 16 碼密碼。</li>
          <li>回到這裡，把沒寄出去的信按「重寄」。</li>
        </ul></details>
        <details id="staff-admins"><summary>新增管理者、忘記密碼</summary><ul>
          <li>先以原本的帳號登入，透過上方「管理員雙因素驗證」綁定自己的驗證器；確認能重新登入後再綁定備援裝置。不要傳送 QR Code 或設定金鑰。</li>
          <li>建立登入帳號：Supabase 專案 → Authentication → Users → Add user → Create new user，填 Email 和密碼，勾選 Auto Confirm User。</li>
          <li>加進管理名單：在 Supabase SQL Editor 執行 <code>insert into rinan_booking.admins (email) values (&apos;新夥伴@example.com&apos;);</code></li>
          <li>移除：<code>delete from rinan_booking.admins where email = &apos;…&apos;;</code></li>
          <li>忘記密碼：在 Authentication → Users 找到那個帳號，按「⋯」→ Send password recovery。注意：叫號系統用同一組帳號，密碼會一起改。</li>
        </ul></details>
        <details id="staff-rules"><summary>調整空間、時間與規則</summary><ul>
          <li>空間、人數、設備、照片：<code>rinan_booking.spaces</code>（照片在 <code>details</code> 的 <code>photos</code>）。</li>
          <li>每週可以借的時間：<code>rinan_booking.hours</code>（刪掉某一天＝那天不開放線上預約）。</li>
          <li>要提前多久、最遠可以借多久以後、活動類型、通知信箱：<code>rinan_booking.config</code>。</li>
          <li>改完後，借場地頁和說明頁會自動用新的設定，不用重新部署。</li>
        </ul></details>
      </div>
    </section>
    <SiteFooter note="在往返之間，認識日南。" />
  </main>;
}
