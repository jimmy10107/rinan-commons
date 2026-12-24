import { PublicGraph } from '../seo';
import type { Metadata } from 'next';
import { sitePath } from '../site-path';
import { FilmLibrary } from './film-library';
import { CourseNav } from './reading-tools';
import { Workbench } from './workbench';
import { starter } from './starter';
import data from './course.json';
import './guide.css';

const courseTitle = '日南稻站・網站小教室｜做出第一個品牌網站';
export const metadata: Metadata = {
  title: { absolute: courseTitle },
  openGraph: { title: courseTitle, type: 'website', locale: 'zh_TW' },
  twitter: { card: 'summary', title: courseTitle },
  description: '從一份可離線打開的首頁開始，跟著三個步驟改文字、發布網址，用手機確認成果。',
  alternates: { canonical: 'https://www.rinancommons.com/brand-guide' },
};
const pagesDocs = 'https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site';

export default function Guide() {
  const photo = (w: number) => sitePath(w === 480 ? '/images/guide-courtyard-480.webp' : '/images/commons-exterior-'+w+'.webp');
  return <div className="fieldguide" id="top"><PublicGraph path="/brand-guide" name="日南稻站網站小教室" description={metadata.description as string} type="WebPage"/>
    <a className="guide-skip" href="#content">跳到主要內容</a>
    <header className="guide-header"><a href={sitePath('/')} className="guide-brand">日南稻站</a><span aria-hidden="true">／</span><a href="#top">網站小教室</a></header>
    <main id="content">
      <section className="guide-hero">
        <div><p className="guide-label">日南稻站・網站小教室</p><h1>做出第一個<br/>品牌網站<span>。</span></h1><p className="guide-deck">帶走一份首頁，換上你的文字，再把網址傳給朋友。</p><a className="guide-primary" data-rinan-control="guide_start" href="#practice">從第一步開始</a><p className="guide-note">手機可在教室改字、預覽與下載，電腦也能編輯原始碼。教材免費，公開發布需 GitHub 帳號。</p></div>
        <figure><img src={photo(800)} srcSet={[480,800,1200].map(w=>photo(w)+' '+w+'w').join(', ')} sizes="(max-width: 700px) 92vw, 49vw" width="1200" height="900" fetchPriority="high" alt="舊營房外的木平台、長椅與植栽"/><figcaption>日南車站旁，守橋營房外的木平台</figcaption></figure>
      </section>
      <CourseNav/>
      <section id="practice" className="guide-section"><header><p className="guide-label">入門教學</p><h2>三步發布首頁</h2></header><div className="guide-lessons">
        <article><p className="guide-number">第一步</p><h3>先打開一個能用的首頁</h3>
          <p>想先動手試？<a href="#edit-home">直接在教室改首頁</a>。也可以下載範本，在「下載」資料夾雙擊 <code>index.html</code>。瀏覽器會打開一間虛構的「溪邊手作社」。</p>
          <a className="guide-action" data-rinan-control="guide_template_download" download="index.html" href={'data:text/html;charset=utf-8,'+encodeURIComponent(starter)}>下載首頁範本 <small>HTML</small></a>
          <p className="guide-check"><strong>看這裡確認</strong>點「看開放時間」，會跳到同頁的開放時段。</p>
        <a className="guide-film-link" href="#films-0">看範本操作 · 6 支短片</a>
        </article>
        <article id="edit-home"><p className="guide-number">第二步</p><h3>換上你的名字與介紹</h3>
          <Workbench/><details><summary>用電腦的文字編輯器改檔案</summary><ol><li>用純文字編輯器開啟剛下載的檔案。Windows 可用記事本；Mac 可用「文字編輯」；在設定的「打開與儲存」勾選以 HTML 原始碼顯示檔案，再開啟範本。</li><li>搜尋「溪邊手作社」，把兩處都換成你的品牌名。再改介紹與開放時間，保留尖括號內的標記。</li><li>存檔，回到瀏覽器重新整理。檢查分頁名稱、頁面標題和開放時間。</li></ol></details>
          <details><summary>存檔後還是舊名字？</summary><p>確認編輯和瀏覽的是同一份檔案。若檔名結尾變成 <code>.html.txt</code>，請改回 <code>index.html</code> 再開啟。</p></details>
        <a className="guide-film-link" href="#films-1">看改字與存檔 · 7 支短片</a>
        </article>
        <article><p className="guide-number">第三步</p><h3>發布，讓別人也打得開</h3>
          <p>使用可公開的品牌資料。GitHub Pages 可以從免費帳號的公開專案發布首頁。</p>
          <ol><li><a data-rinan-control="guide_open_publisher" href="https://github.com/new">建立 GitHub 專案</a>，名稱填 <code>brand-site</code>，選 <b>Public</b>（任何人都能看到），勾選 <b>Add README</b>（加入專案說明），再按 <b>Create repository</b>。</li><li>在專案首頁選 <b>Add file → Upload files</b>，上傳改好的 <code>index.html</code>，按 <b>Commit changes</b>（儲存這一版）。</li><li>進入 <b>Settings → Pages</b>。來源選 <b>Deploy from a branch</b>，分支選 <b>main</b>、資料夾選 <b>/(root)</b>，按 <b>Save</b>。</li></ol>
          <p className="guide-check"><strong>看這裡確認</strong>等 Pages 顯示 <b>Visit site</b>，複製那個網址，用手機的無痕視窗打開。能看到自己的品牌，才是公開版。</p>
          <details><summary>看到 404 或找不到 Pages？</summary><p>先等部署完成。確認檔名為小寫 <code>index.html</code>，放在剛才選的分支最外層。若沒有 Settings，請使用自己有管理權限的專案。</p><a href={pagesDocs}>查看 GitHub 官方發布說明</a></details>
        <a className="guide-film-link" href="#films-2">看上傳與發布 · 8 支短片</a>
        </article>
      </div></section>
      <FilmLibrary/>
      <section id="history" className="guide-section"><header><p className="guide-label">2026 年 8 月至 12 月</p><h2>稻站怎麼改版</h2></header><div>
        {data.history.map(([date,title,text],i)=><article className="guide-event" key={date}><small>{date}</small><div><h3>{title}</h3><p>{text}</p><a href={sitePath(['/motion2026/','/visit/','/exhibition/to-and-from/','/booking/'][i])}>{['看年度活動頁','看交通資訊','走進線上展覽','看場地預約流程'][i]}</a></div></article>)}
        <details><summary>第一版之後，怎麼決定先改哪裡？</summary><p>稻站曾把九里地圖放在交通頁最上方，後來發現找路和探索地方需要不同資訊，於是拆成兩個入口。</p><p>你也可以請五位第一次看網站的人各自找開放時間。記錄找到的人數、花多久、點錯幾次；改一處，再用相同任務比較。這些數字比「看起來比較好」更容易討論。</p></details>
        <a className="guide-film-link" href="#films-3">看驗收與改版 · 3 支短片</a>
      </div></section>
      <section id="tools" className="guide-section"><header><p className="guide-label">延伸閱讀</p><h2>教材與工具</h2></header><div>
        <a className="guide-resource" href={sitePath('/brand-guide-files/guide.docx')} download>下載三步實作講義 <small>Word</small></a>
        <a className="guide-resource" href={sitePath('/brand-guide-files/versions.xlsx')} download>下載課程索引、歷程與工具表 <small>Excel</small></a>
        <details><summary>看稻站使用的技術與服務</summary>{data.tools.map(([name,tools])=><p key={name}><strong>{name}</strong><br/>{tools}</p>)}</details>
        <p className="guide-note">本頁供自由閱讀，無須填寫姓名或交作業。範本在你的裝置上修改，只有你上傳的檔案才會發布到 GitHub。</p>
      </div></section>
    </main>
    <footer className="guide-footer"><a href={sitePath('/')}>日南稻站 Rinan Commons</a><a href="#top">回到頁首</a><a href={sitePath('/copyright/')}>版權聲明</a><small>© 2026 日南稻站・保留所有權利</small></footer>
  </div>;
}
