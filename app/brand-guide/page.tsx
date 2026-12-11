import type { Metadata } from 'next';
import { SiteFooter } from '../site-shell';
import { sitePath } from '../site-path';
import data from './course.json';
import './guide.css';

export const metadata: Metadata = {title:'從零開始做品牌官網｜日南稻站建站教室', description:'從走傱日南活動站到日南稻站品牌官網。透過七個實作練習，學會規劃、發布與優化自己的品牌網站。', alternates:{canonical:'https://www.rinancommons.com/brand-guide/'}};
const lessons = [
 ['選一個訪客任務','想像一位第一次聽到品牌的人。他拿出手機，是想找到店、報名活動，還是預約服務？','稻站的第一個網址服務活動參加者。後來，日南車站下車的旅客需要一個全年可用的入口。','寫下一句「我要幫＿＿，在＿＿情境下完成＿＿」。請一位朋友用自己的話重述。'],
 ['排出第一頁','準備一句品牌定位、一張自己的現場照、正確的時間與地址，以及一個主要按鈕。','稻站換上舊守橋營房的實景照，讓初訪者能辨認目的地。','把素材排成手機可讀的一頁。找人指出照片裡的目的地，並說出下一步要點哪裡。'],
 ['發布第一個網址','在 Sites 建立網站，交代品牌、受眾、內容與主要按鈕，檢查預覽後發布。確認分享對象能開啟。','2026 年 8 月 16 日，走傱日南活動指南已有成功發布紀錄。','把網址貼進通訊軟體，請朋友用自己的手機開啟，記下第一個卡住的地方。'],
 ['接上版本與網域','把網站原始碼存進 GitHub。在 Vercel 匯入專案、選擇框架與正式分支，完成預覽部署。加入自己的網域，依平台提供的紀錄設定 DNS，再驗證 HTTPS。','稻站用 GitHub 保留變更歷史，Vercel 發布 www 正式站，GitHub Actions 另建置 Pages 靜態版。','留下正式網址、預覽網址與提交編號。改一行標題，確認能在預覽檢查，再到正式站回讀。'],
 ['讓手機訪客找到路','用訪客的問題命名導覽。先測觸控，再用 Tab、Enter 和 Escape 試一次。','「怎麼去」和「附近有什麼」分別帶往交通資訊與九里地圖。','請一位初訪者找地址，再找服務。記錄第一次點的位置、點擊次數及是否返回。'],
 ['把服務接到現場','畫出申請人和工作人員各自的操作，寫下資料何時新增、何時改變、誰能看見。','借書後庫存改變，還書則在工作人員逐本點收後完成；公開場地行事曆只顯示可公開資訊。','為你的服務列出申請、處理、完成與取消四種情形，各寫一個成功判準。'],
 ['用一項證據改版','選一個問題，記錄基線，改一項設計，再用相同任務重測。需要數據時先設定量測偏好與事件。','植物頁先顯示生長影格，再準備輕量 3D；團隊分別量測看到首張畫面與模型就緒的時間。','保留改版前後畫面、測試裝置與結果。寫出「我改了什麼、觀察到什麼、下一輪要驗證什麼」。']
];
export default function Guide(){return <div className="fieldguide" id="top">
<a className="skip-link" href="#content">跳至主要內容</a>
<header className="fg-bar"><a className="fg-brand" href={sitePath('/')}><img src={sitePath('/images/rinan-commons-circle-logo.png')} alt=""/>日南稻站</a><nav aria-label="教學章節">{[['history','建站歷程'],['practice','跟著實作'],['tools','工具與講義']].map(([id,title])=><a key={id} href={'#'+id}>{title}</a>)}</nav></header>
<main id="content"><section className="fg-hero"><div className="fg-intro"><p className="fg-tag">日南稻站・建站教室</p><h1>從零開始，<br/>做品牌官網<span>。</span></h1><p>從一場活動的網址，到可以借書、預約場地的地方文化據點。跟著日南稻站的改版紀錄，做出自己品牌的第一版。</p><a className="fg-button" href="#practice">開始七個實作練習</a></div><figure><img src={sitePath('/images/commons-exterior-1200.webp')} alt="日南稻站舊守橋營房外的木平台與植栽"/><figcaption>臺中大甲 · 日南車站旁的舊守橋營房</figcaption></figure></section>
<section id="history" className="fg-section"><div className="fg-aside"><p className="fg-tag">2026.08 — 12</p><h2>一個網址，<br/>四個月的改版</h2><p>從第一場活動開始，看每個新需求怎麼改變網站。</p></div><div className="fg-history">{data.history.map(([date,what,why])=><article key={date}><p className="fg-date">{date}</p><h3>{what}</h3><p>{why}</p></article>)}</div></section>
<section id="practice" className="fg-section fg-practice"><div className="fg-aside"><p className="fg-tag">品牌網站實作</p><h2>把案例變成<br/>你的第一版</h2><p>依序打開練習。每完成一課，就留下一項可檢查的成果。</p></div><div>{lessons.map(([title,action,example,task],i)=><details key={title} open={i===0}><summary><small>第 {i+1} 課</small>{title}</summary><div className="fg-body"><p>{action}</p><h4>稻站怎麼做</h4><p>{example}</p><div className="fg-task"><strong>換你試試</strong><p>{task}</p></div></div></details>)}</div></section>
<section className="fg-section"><div className="fg-aside"><p className="fg-tag">現場與架構</p><h2>技術用在哪裡？</h2><p>從訪客操作往回看，找出介面、資料與營運規則的關係。</p></div><div>{data.skills.map(([name,decision,check])=><article className="fg-skill" key={name}><h3>{name}</h3><p>{decision}</p><p><strong>驗收方式　</strong>{check}</p></article>)}</div></section>
<section id="tools" className="fg-section fg-tools"><div className="fg-aside"><p className="fg-tag">課程資源</p><h2>工具與講義</h2><p>按用途查函式庫與平台，或下載完整紀錄備課。</p></div><div>{data.tools.map(([name,tools,purpose])=><details key={name}><summary>{name}</summary><div className="fg-body"><h4>{tools}</h4><p>{purpose.replace('見上文','依專案紀錄為待專用像素啟用')}</p></div></details>)}<div className="fg-download"><a href={sitePath('/brand-guide-files/guide.docx')} download>下載教學講義 · Word</a><a href={sitePath('/brand-guide-files/versions.xlsx')} download>下載版本與工具清單 · Excel</a></div><p className="fg-source">案例整理至 2026 年 12 月 11 日。<a href="https://rinan-walk.jimmy10107.chatgpt.site">活動站</a> · <a href="https://github.com/jimmy10107/rinan-commons/tree/3c675f5">案例版本紀錄</a></p></div></section></main>
<SiteFooter note="在往返之間，認識日南。"/></div>}
