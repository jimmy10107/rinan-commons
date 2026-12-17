import type { Metadata } from 'next';
import { SiteFooter, SiteHeader } from '../site-shell';
import { PreferencesMount } from './preferences-mount';

export const metadata: Metadata = {
  title: '版權聲明 Copyright Notice｜日南稻站',
  description: '日南稻站 Rinan Commons 網站內容、合作單位素材與引用授權說明。',
  alternates: { canonical: 'https://www.rinancommons.com/copyright/' },
};

export default function CopyrightPage() {
  return <main className="commons-page" id="top">
    <SiteHeader active="copyright" />
    <header className="page-intro" id="content">
      <p className="kicker">COPYRIGHT / 版權聲明</p>
      <h1>版權聲明 <span className="copyright-english">Copyright Notice</span></h1>
    </header>
    <section className="copyright-content editorial-section" aria-label="版權與授權說明">
      <p>本網站所刊載之文字、照片、影像、插圖、地圖、版面設計與標誌，除另有標示外，著作權均屬日南稻站 Rinan Commons 所有，或已取得權利人授權使用。</p>
      <p>合作單位、攤商與演出者所提供之名稱、標誌及照片，權利歸原權利人所有，本站僅於活動介紹範圍內使用。</p>
      <p>未經書面同意，請勿重製、改作、散布、公開傳輸或作商業使用。</p>
      <p>新聞報導、教學、評論等合理範圍內之引用，請註明出處「日南稻站 Rinan Commons」並附上原文網址。</p>
      <p>轉載、授權或媒體合作請洽：<a href="mailto:rinancommons@gmail.com">rinancommons@gmail.com</a></p>
      <p>活動資訊以官方公告為準。</p>
      <section id="website-privacy" aria-labelledby="website-privacy-title">
        <h2 id="website-privacy-title">網站量測與隱私</h2>
        <p>你可選擇是否讓稻站使用 Google Analytics 了解網站使用情況，以及用 Meta Pixel 衡量推廣成效。你可以隨時回到這裡變更偏好。</p>
        <p>稻站自主網站分析在已啟用的公開頁面載入後啟動，記錄頁面瀏覽、按鈕操作、公開控制項的狀態變更、捲動深度、影片進度、可見停留時間、粗略點擊位置、畫面尺寸級距與載入速度級距，用於改善網站與活動資訊。這項量測與 Google Analytics、Meta Pixel 的選擇分開管理。</p>
        <p>為了解同一次瀏覽的路徑，本站在目前分頁的 sessionStorage 暫存隨機工作階段代碼；連續 30 分鐘沒有操作、滿 24 小時或關閉分頁後結束。這個代碼不代表姓名或真實人數，也不串接 LINE 帳號或其他網站的身分。</p>
        <p>量測事件不會帶入私人表單內容、文字輸入、密碼、書架搜尋字詞、網址查詢參數、LINE 帳號或借閱內容；借閱、登入與管理等私人頁面不納入自主分析。公開顯示設定只記固定功能代碼、開關或數值級距。點擊位置僅以 10 × 10 畫面格子記錄，不錄製畫面。</p>
        <p>自主分析原始事件保存 90 天，之後清除；不含個別工作階段代碼的每日統計保存 730 天。網路服務商處理連線時仍會接收正常的網路請求資訊，自主分析事件資料表不保存 IP 位址。你可以在下方停用自主分析；本站也尊重既有拒絕選擇及瀏覽器的 GPC、DNT 隱私訊號。</p>
        <PreferencesMount />
      </section>
      <p className="copyright-updated">最後更新：2026 年 12 月 13 日</p>
    </section>
    <SiteFooter note="在往返之間，認識日南。" />
  </main>;
}

