'use client';
import { useEffect, useRef, type ReactNode } from 'react';
import { publicFacts } from './public-facts';
import { sitePath } from './site-path';
import { setupHomeExperience } from './home-v2-effects';
import './home-v2.css';
import './discovery.css';

export function HomeExperience({stories}: {stories: ReactNode}) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!root.current) return;
    return setupHomeExperience(root.current, sitePath);
  }, []);
  return <div ref={root} className="home-experience">

 <section id="content" className="hero wrapper" aria-labelledby="hero-title">
  <div className="hero-copy">
   <p className="eyebrow">臺中・海線・日南 <span>RINAN COMMONS</span></p>
   <h1 id="hero-title">在往返之間，<br /><em>認識日南。</em></h1>
   <p className="hero-deck">{publicFacts.description}</p>
   <div className="hero-actions"><a href={sitePath("/about/")} className="btn primary">走進日南稻站</a><a href="#home-exhibition" className="text-link">看《往・返》策展</a></div>
   <div className="opening"><div className="opening-head"><span id="open-dot" className="status-dot"></span><strong id="open-label">固定開放｜週一、週三</strong></div><p>週一、週三 14:00–22:00・其他時段採預約制</p><a href="#visit" className="text-link small" data-rinan-control="home-quick-visit">查詢到訪資訊</a><small>開放狀態依固定時段推估，臨時異動以公告為準。</small></div>
  </div>
  <figure className="hero-visual" id="hero-visual">
   <div className="photo-back" aria-hidden="true"></div>
   <div className="hero-photo"><picture><source media="(max-width:620px)" srcSet={sitePath("/images/commons-exterior-480.webp")} /><img src={sitePath("/images/commons-exterior-1200.webp")} alt="日南稻站外側的舊守橋營房、休息平台與植栽" width={1200} height={900} fetchPriority="high" decoding="async" /></picture></div>
   <div className="ticket" aria-hidden="true"><div><span>海線・日南</span><strong>下一站，日南。</strong><small>從這裡出發，也從這裡回來。</small></div><span className="ticket-edge">RINAN<br />COMMONS</span></div>
   <figcaption>日南稻站外側｜舊守橋營房與休息平台</figcaption>
</figure>
 </section>
 <section className="explore-section wrapper" aria-labelledby="explore-title">
   <div className="section-heading"><h2 id="explore-title">今天，想去哪裡？</h2><p>找到你想認識的日南</p></div>
   <div className="explore-grid">
    <a className="explore-card" href="#nine-map"><div className="explore-photo"><img src={sitePath("/images/stories/rinan-aerial-640.webp")} alt="日南田野與聚落的空拍紀錄" width={640} height={800} loading="lazy" /></div><div className="card-copy"><span>地方探索</span><h3>從九里，看日南</h3><p>地圖、聚落與風土故事</p><span className="card-arrow" aria-hidden="true">›</span></div></a>
    <a className="explore-card" href={sitePath("/activities/")}><div className="explore-photo"><img src={sitePath("/images/commons-interior-800.webp")} alt="日南稻站的室內文化空間" width={800} height={600} loading="lazy" /></div><div className="card-copy"><span>活動與交流</span><h3>近期稻站活動</h3><p>看看接下來的活動與公告</p><span className="card-arrow" aria-hidden="true">›</span></div></a>
    <a className="explore-card" href="#visit" data-rinan-control="home-quick-visit"><div className="explore-photo"><img src={sitePath("/images/rinan-station-front.jpg")} alt="日南車站木造站房" width={800} height={533} loading="lazy" /></div><div className="card-copy"><span>海線小旅行</span><h3>搭火車，來日南</h3><p>開放時間、地址與交通</p><span className="card-arrow" aria-hidden="true">›</span></div></a>
   </div>
 </section>
 <section id="home-exhibition" className="exhibit-section">
  <div className="exhibit-inner wrapper">
   <div className="exhibit-copy">
    <p className="eyebrow">日南稻站開館展</p><h2>往<span>・</span>返</h2><p className="chapter-line">往、走傱、返、生根</p><p>從日南車站出發，循著照片、地方地圖與人物故事走進展場，最後把一株植物種在日南。</p>
    <a className="btn primary" href={sitePath("/exhibition/to-and-from/")}>閱讀完整策展</a>
   </div>
   <div className="exhibit-stage">
    <div className="stage-frame" id="stage-frame"><div className="stage-media" id="stage-media"><img src={sitePath("/exhibit/gallery-1200.webp")} alt="《往・返》線上互動展廳" width={1200} height={750} loading="lazy" /></div><div className="stage-caption"><div><strong id="stage-title">走進線上互動展廳</strong><p id="stage-description">地方地圖、時間軸與人物掛幅，線上自主觀展。</p></div><a className="stage-link" id="stage-link" href="https://datzuo.com/work/rinan/exhibition/?enter=1" target="_blank" rel="noopener noreferrer">進入展廳</a></div></div>
    <div className="stage-select" role="group" aria-label="選擇策展內容"><button type="button" data-stage="gallery" aria-pressed="true">線上展廳</button><button type="button" data-stage="passage" aria-pressed="false">地下道</button><button type="button" data-stage="outdoor" aria-pressed="false">戶外地圖</button><button type="button" data-stage="people" aria-pressed="false">人物掛幅</button><button type="button" data-stage="history" aria-pressed="false">文史展板</button></div>
   </div>
  </div>
 </section>
 <section id="events" className="events wrapper" aria-labelledby="events-title">
  <div className="section-heading"><h2 id="events-title">冬季週三活動</h2><a className="text-link" href={sitePath("/activities/")}>完整行事曆與場次 →</a></div>
  <div className="events-grid ticket-grid">
   <article className="event-ticket current-ticket"><div className="ticket-date"><span>2027・1 月</span><strong>06</strong><span>週三 19:00</span></div><div className="ticket-content"><span className="event-type">免費參加</span><h3>職涯分享</h3><p>聽不同工作的人聊工作經驗，對未來有疑問可以直接問。19:00–21:30。</p><a className="text-link ticket-action" href={sitePath("/activities/career-sharing")}>查看場次 →</a></div></article>
   <article className="event-ticket"><div className="ticket-date"><span>2027・1 月</span><strong>13</strong><span>週三 19:00</span></div><div className="ticket-content"><span className="event-type">免費參加</span><h3>AI 講座</h3><p>從實際例子聊起，怎麼把 AI 工具用在工作和生活裡。19:00–21:30。</p><a className="text-link ticket-action" href={sitePath("/activities/ai-talk")}>查看場次 →</a></div></article>
  </div>
  <p>2026 年 12 月至 2027 年 2 月冬季系列全場免費；12/30 跨年籌備暫停一次。報名方式依官網及官方社群公告。</p>
  <div className="event-official"><a href={sitePath("/activities/#schedule")}>1/27 真人圖書館・2/3 職涯探索卡牌・2/17 火鍋聚會・2/24 真人圖書館 2：查看場次</a><a href={sitePath("/motion2026/")}>年度活動紀錄</a></div>
 </section>
 <section className="map-section wrapper" id="nine-map" aria-labelledby="map-title">
  <div className="section-heading"><h2 id="map-title">從九里，看日南</h2></div>
  <div className="map-intro">
   <div className="map-action-panel">
    <a className="btn primary map-explore-cta" href={sitePath("/explore/")}><span>開啟完整九里地圖</span><span aria-hidden="true" className="map-cta-arrow">→</span></a>
    <p>找美食、選物與地方據點，查看主題路線和導航方式。</p>
   </div>
   <p className="map-preview-hint">也可以先點選下方簡易地圖，認識各里與地方故事。</p>
  </div>
  <div className="map-workspace" id="map-workspace">
   <div className="map-sheet"><div className="map-toolbar"><label htmlFor="village-filter">選擇里別</label><select id="village-filter"><option value="">全部九里</option></select><button id="map-reset" type="button" className="subtle-button">重設</button></div><div className="map-viewport" id="map-viewport" role="region" aria-label="日南九里邊界與據點互動圖"><p className="map-loading" id="map-status" role="status">載入九里地圖資料…</p></div><div className="map-legend" aria-label="地圖圖例"><span><i className="legend-dot place"></i>據點</span><span><i className="legend-dot food"></i>美食</span><span><i className="legend-dot select"></i>選物</span></div><p className="map-source">官網九里地圖資料・2026/11/20 據點版本。簡化示意，不作導航。</p></div>
   <div className="map-details"><div className="map-details-head"><h3 id="map-selection-title">日南九里</h3><p id="map-selection-count">選擇里別或類別，瀏覽據點。</p></div><div className="map-filters" role="group" aria-label="據點類別"><button type="button" data-category="" aria-pressed="true">全部</button><button type="button" data-category="place" aria-pressed="false">據點</button><button type="button" data-category="food" aria-pressed="false">美食</button><button type="button" data-category="select" aria-pressed="false">選物</button></div><div className="selected-place" id="selected-place" aria-live="polite"></div><ul className="place-list" id="place-list"></ul></div>
  </div>
 </section>
 <section className="about wrapper" aria-labelledby="about-title"><div className="about-text"><p className="eyebrow">一個地方的入口</p><h2 id="about-title">下了火車，<br />還有好多日南。</h2></div><div className="about-copy"><p>木造車站、田野與聚落，海邊的風、工業區裡的日常，還有廟口延續的信仰。每天為生活走傱的人，讓熟悉的日南，也有你還沒遇見的樣子。</p><p>{publicFacts.audience}</p><p>{publicFacts.area}</p><p>想借書、找活動空間或安排走讀？<a href={sitePath("/about/#practical")}>查看服務、聯絡與費用說明</a>，也可以直接寫信到 <a href={"mailto:"+publicFacts.email}>{publicFacts.email}</a>。</p><a href={sitePath("/about/#place")} className="text-link">空間的故事與願景</a></div></section>
 <section id="stories" className="stories wrapper" aria-labelledby="stories-title">
  <div className="section-heading"><h2 id="stories-title">慢慢讀日南</h2><a className="text-link" href={sitePath("/stories/")}>前往地方筆記</a></div>
  <div className="home-journal-grid">{stories}</div>
 </section>
 <section className="about wrapper" aria-labelledby="plan-title"><div className="about-text"><p className="eyebrow">到訪之前</p><h2 id="plan-title">從車站，<br/>走進日南。</h2></div><div className="about-copy"><p>找交通、附近景點、親子到訪資訊或地方研究？從下面選擇你需要的內容。</p><div className="rc-home-links"><a href={sitePath("/guide/")}>日南半日小旅行與單車路線</a><a href={sitePath("/faq/")}>常見問題：費用、借場地、展覽</a><a href={sitePath("/research/")}>日南九里地方研究</a><a href={sitePath("/rental/")}>借書與借場地</a></div></div></section>
 <section className="visit" id="visit" aria-labelledby="visit-title"><div className="wrapper visit-inner"><div><p className="eyebrow">下一站，日南。</p><h2 id="visit-title">來坐一下。</h2><p>日南稻站｜地方文化據點</p></div><div><p><strong>固定開放</strong><br />週一、週三 14:00–22:00<br />其他時段採預約制</p><p><strong>地址</strong><br />437 臺中市大甲區孟春里中山路二段 6 號</p><a className="btn light" href={sitePath("/visit/")} data-rinan-control="home-plan-visit">安排到訪與交通</a><p className="station-note">臺鐵日南車站為相鄰的另一處場所。</p></div></div></section>
</div>;
}


