import { PublicGraph } from '../../seo';
import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter, SiteHeader } from '../../site-shell';
import { EasyRules } from './sop-live';
import '../booking.css';

export const metadata: Metadata = {
  title: '借場地說明｜跟著做就好',
  description: '五個步驟借日南稻站的場地：選地方、選日子、選時間、說說要做什麼、留下聯絡方式。還有要記得的事和常見問題。',
  alternates: { canonical: 'https://www.rinancommons.com/booking/sop' },
};

const STEPS = [
  { icon: '🏠', title: '選地方', text: '室內、戶外，或兩個都要。' },
  { icon: '📅', title: '選日子', text: '點一個可以借的日子。' },
  { icon: '⏰', title: '選時間', text: '幾點開始，要用多久。' },
  { icon: '🎉', title: '說說要做什麼', text: '寫活動名稱，點一個圖示，選大概幾個人。' },
  { icon: '✉️', title: '留下聯絡方式', text: '名字、電話、Email，看一下再按送出。' },
] as const;

const FAQ = [
  ['送出就借到了嗎？', '還沒喔。收到稻站寄來的確認信，才算借到。'],
  ['要錢嗎？', '稻站會看你們要做什麼，在回信裡告訴你。'],
  ['怎麼查我的預約？', '到借場地頁右上角「已經預約過？查詢或取消」。有預約號碼，填號碼及原本的 Email 或電話；忘記號碼，用手機和 Email 找。系統會寄六位數驗證碼到預約時留下的 Email，完成驗證後才能查看。'],
  ['想取消怎麼辦？', '查到預約後按「我要取消這個預約」。先完成 Email 驗證，查詢與取消權限保留 15 分鐘。活動開始前都可以取消。'],
  ['想換時間怎麼辦？', '先取消，再重新借一次；或直接回信告訴我們。'],
  ['別人看得到我的名字嗎？', '場地行事曆只顯示時間及地方；只有你選擇公開且核准後，才顯示活動名稱。聯絡資料不會出現在公開行事曆。'],
  ['兩天內就要用，怎麼辦？', '線上來不及，請寫信到 rinancommons@gmail.com。'],
] as const;

export default function BookingGuidePage() {
  return <main className="commons-page bk-page bk-easy-page" id="top">
    <SiteHeader active="booking" /><PublicGraph path="/booking/sop" name="借場地說明" description={metadata.description as string} type="WebPage"/>
    <header className="page-intro bk-intro bk-easy-intro" id="content">
      <p className="kicker">HOW TO <span>借場地說明</span></p>
      <h1>借場地，跟著做就好</h1>
      <p>看完這一頁，你就知道怎麼借稻站的場地。</p>
    </header>

    <div className="bk-sop">
      <section aria-labelledby="sop-steps-h">
        <h2 id="sop-steps-h">五個步驟</h2>
        <ol className="bk-sop-steps">
          {STEPS.map((s, i) => <li key={s.title}>
            <span className="no" aria-hidden="true">{i + 1}</span>
            <span className="ic" aria-hidden="true">{s.icon}</span>
            <div><b>{s.title}</b><p>{s.text}</p></div>
          </li>)}
        </ol>
        <div className="bk-sop-then">
          <span aria-hidden="true">📩</span>
          <div><b>然後呢？</b><p>稻站確認後，會寄 Email 給你。<strong>收到確認信，才算借到！</strong></p></div>
        </div>
        <Link className="bk-easy-btn" href="/booking/">開始借場地 →</Link>
      </section>

      <section aria-labelledby="sop-rules-h">
        <h2 id="sop-rules-h">要記得的事</h2>
        <p>室內平常 30–45 人，加租椅子最多約 100 人，戶外約 60 人。每日 9:00–22:00 可借，最少 1 小時；使用日前 2–120 天申請，收到確認信才算借到。費用依活動內容個別回覆。</p><EasyRules />
      </section>

      <section aria-labelledby="sop-faq-h">
        <h2 id="sop-faq-h">常見問題</h2>
        <div className="bk-sop-faq">{FAQ.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>
      </section>

      <p className="bk-easy-foot">還有問題？寫信到 <a href="mailto:rinancommons@gmail.com">rinancommons@gmail.com</a></p>
      <p className="bk-sop-staff"><Link href="/booking/admin/">稻站夥伴：管理後台與操作說明</Link></p>
    </div>

    <SiteFooter note="在往返之間，認識日南。" />
  </main>;
}

