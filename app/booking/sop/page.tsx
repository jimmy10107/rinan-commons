import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter, SiteHeader } from '../../site-shell';
import { SopFlow, SopLive, SopRules } from './sop-live';
import { StatusBadge } from '../ui';
import '../booking.css';

export const metadata: Metadata = {
  title: '場地預約 SOP｜流程、規則與審核',
  description: '日南稻站場地預約的完整流程：申請人如何用一句話預約、稻站如何在 Gmail 審核、管理者如何把活動直接排進行事曆，以及預約規則與個資說明。',
  alternates: { canonical: 'https://www.rinancommons.com/booking/sop/' },
};

const FAQ = [
  ['一定要用一句話預約嗎？', '不用。一句話只是幫你快速帶入日期與時段，也可以直接在月曆上點選。解析在你的瀏覽器裡完成，沒按送出前不會上傳。'],
  ['送出後就算預約成功了嗎？', '還不算。送出後時段會先保留為「審核中」，稻站確認人力與場地後才會核准，並以 Email 通知你。'],
  ['為什麼有些時段是灰色的？', '可能是已過截止時間（需在活動 48 小時前送出）、超過開放預約的天數，或當天不開放線上預約。急件請直接來信。'],
  ['可以只借一小時嗎？', '可以。最小單位是一小時，可以連續選，也可以在同一天選兩段不相連的時間。'],
  ['公開行事曆會顯示我的名字嗎？', '不會。公開行事曆只顯示哪段時間被預約；活動名稱要你勾選同意、而且核准後才會顯示，聯絡資料一律不公開。'],
  ['要怎麼取消或改時間？', '到預約頁最下方「查詢或取消預約」，輸入預約編號和申請時的 Email 或電話即可取消，時段會立刻釋出。改時間請取消後重新申請，或回覆通知信和我們討論。'],
  ['稻站自己的活動也要走審核嗎？', '不用。管理者登入後台在「新增活動」建立，送出就直接上行事曆並佔用時段。'],
] as const;

export default function BookingSopPage() {
  return <main className="commons-page bk-page" id="top">
    <SiteHeader active="booking" />
    <header className="page-intro bk-intro" id="content">
      <p className="kicker">SOP <span>場地預約流程</span></p>
      <h1>一段時間，從一句話開始。</h1>
      <p>這一頁整理日南稻站場地預約的完整流程：申請人怎麼預約、稻站怎麼審核、資料放在哪裡、信件怎麼寄。上方數字即時讀取預約資料庫，下方流程可以點選查看每一步。</p>
    </header>
    <nav className="bk-jump" aria-label="SOP 頁內導覽">
      <a href="#live"><b>01</b>即時狀態</a>
      <a href="#flow"><b>02</b>流程</a>
      <a href="#rules"><b>03</b>規則</a>
      <a href="#system"><b>04</b>系統</a>
      <a href="#setup"><b>05</b>管理設定</a>
      <Link href="/booking/"><b>→</b>立即預約</Link>
    </nav>

    <section className="bk-section" id="live" aria-labelledby="live-h"><div className="bk-wrap">
      <div className="bk-sec-head"><span className="bk-no">01</span><div><h2 id="live-h">現在的預約狀態</h2><p>從預約資料庫即時讀取未來 30 天的時段，只計算公開資訊，不含任何個資。</p></div></div>
      <SopLive />
    </div></section>

    <section className="bk-section" id="flow" aria-labelledby="flow-h"><div className="bk-wrap">
      <div className="bk-sec-head"><span className="bk-no">02</span><div><h2 id="flow-h">預約流程</h2><p>切換「申請人」與「稻站管理者」，點選步驟看細節。</p></div></div>
      <SopFlow />
      <div className="bk-card" style={{ marginTop: 16 }}>
        <h3 style={{ margin: 0, font: '600 18px var(--serif)', color: 'var(--ink)' }}>預約狀態怎麼變化</h3>
        <div className="bk-states">
          <StatusBadge status="pending" /><span className="arrow" aria-hidden="true">→</span><StatusBadge status="approved" /><span className="bk-muted">或</span><StatusBadge status="rejected" />
          <span className="bk-muted">｜審核中或已核准的預約，活動開始前都可</span><StatusBadge status="cancelled" />
        </div>
        <p className="bk-muted" style={{ margin: '10px 0 0' }}>審核中與已核准都會佔住時段；婉拒或取消後立即釋出。管理者建立的活動直接是「已核准」。</p>
      </div>
    </div></section>

    <section className="bk-section" id="rules" aria-labelledby="rules-h"><div className="bk-wrap">
      <div className="bk-sec-head"><span className="bk-no">03</span><div><h2 id="rules-h">預約規則</h2><p>以下數字會跟著資料庫裡的設定更新。</p></div></div>
      <SopRules />
    </div></section>

    <section className="bk-section" id="system" aria-labelledby="system-h"><div className="bk-wrap">
      <div className="bk-sec-head"><span className="bk-no">04</span><div><h2 id="system-h">系統怎麼運作</h2><p>靜態頁面負責說明與表單，動態資料都經過資料庫的權限檢查；同一個空間的時段在資料庫層就不允許重疊。</p></div></div>
      <ol className="bk-arch">
        <li><small className="static">靜態</small><b>網站頁面</b>預約頁、SOP 與後台都在 www.rinancommons.com，隨網站一起部署。</li>
        <li><small className="dynamic">瀏覽器</small><b>一句話解析</b>在你的裝置上把中文句子轉成日期、時段、人數與類型。</li>
        <li><small className="db">資料庫</small><b>預約資料庫</b>Supabase Postgres。資料表不對外公開，只能透過有權限檢查的函式讀寫；重疊時段直接被擋下。</li>
        <li><small className="dynamic">自動</small><b>Gmail 通知</b>新預約、取消與審核結果由雲端函式透過 rinancommons@gmail.com 寄出，失敗可在後台重寄。</li>
        <li><small className="static">審核</small><b>行事曆</b>Gmail 一鍵審核或後台處理；核准後出現在公開行事曆，也能訂閱到 Google 日曆。</li>
      </ol>
    </div></section>

    <section className="bk-section" id="setup" aria-labelledby="setup-h"><div className="bk-wrap">
      <div className="bk-sec-head"><span className="bk-no">05</span><div><h2 id="setup-h">管理設定（給稻站夥伴）</h2><p>平常不需要動；換人或調整規則時照這裡做。</p></div></div>
      <div className="bk-rules">
        <div className="bk-card"><h3>啟用 Gmail 寄信</h3><ul>
          <li>登入 rinancommons@gmail.com，開啟兩步驟驗證。</li>
          <li>到 Google 帳戶「安全性」→「應用程式密碼」，建立一組名為「稻站預約」的密碼。</li>
          <li>在 Supabase 專案 → Edge Functions → Secrets 新增 <code>GMAIL_APP_PASSWORD</code>，貼上那組 16 碼密碼。</li>
          <li>回到後台「通知與訂閱」，把寄送失敗的信按「重寄」。</li>
        </ul></div>
        <div className="bk-card"><h3>新增或移除管理者</h3><ul>
          <li>管理者用 Supabase 帳號登入（與叫號系統相同）。</li>
          <li>在 Supabase SQL Editor 執行 <code>insert into rinan_booking.admins (email) values (&apos;新夥伴@example.com&apos;);</code></li>
          <li>移除：<code>delete from rinan_booking.admins where email = &apos;…&apos;;</code></li>
        </ul></div>
        <div className="bk-card"><h3>調整空間、時間與規則</h3><ul>
          <li>空間與容量：<code>rinan_booking.spaces</code></li>
          <li>每週可預約時間：<code>rinan_booking.hours</code>（刪掉某一天＝那天不開放線上預約）</li>
          <li>提前時數、開放天數、活動類型、通知信箱：<code>rinan_booking.config</code></li>
          <li>修改後網站會自動使用新設定，不需要重新部署。</li>
        </ul></div>
      </div>
    </div></section>

    <section className="bk-section" id="faq" aria-labelledby="faq-h"><div className="bk-wrap">
      <div className="bk-sec-head"><span className="bk-no">?</span><div><h2 id="faq-h">常見問題</h2></div></div>
      <div className="bk-card bk-faq">{FAQ.map(([q, a], i) => <details key={q} open={i === 0}><summary>{q}<i aria-hidden="true" /></summary><p>{a}</p></details>)}</div>
      <p className="bk-more"><Link href="/booking/">回到預約頁 →</Link>　有其他問題請來信 <a href="mailto:rinancommons@gmail.com">rinancommons@gmail.com</a></p>
    </div></section>

    <SiteFooter note="在往返之間，認識日南。" />
  </main>;
}
