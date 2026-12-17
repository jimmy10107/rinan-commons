'use client';
import { useEffect, useRef, type ReactNode } from 'react';
import { sitePath } from './site-path';
import { setupHomeExperience } from './home-v2-effects';
import './home-v2.css';

export function HomeExperience({stories}: {stories: ReactNode}) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!root.current) return;
    return setupHomeExperience(root.current, sitePath);
  }, []);
  return <div ref={root} className="home-experience">
<aside className="redemption-banner" aria-label="走傱護照兌換公告" id="content">
  <div className="banner-inner"><strong id="notice-title" aria-live="polite">現場換章與徽章兌換 <time dateTime="2026-12-24">12/24（四）截止</time></strong><div className="banner-sub"><span id="notice-subtitle">請依稻站服務時段攜帶護照辦理。</span><a href={sitePath("/passport/#reward")}>查看兌換規則</a></div></div>
 </aside>
 <section className="hero wrapper" aria-labelledby="hero-title">
  <div className="hero-copy">
   <p className="eyebrow">臺中・海線・日南 <span>RINAN COMMONS</span></p>
   <h1 id="hero-title">在往返之間，<br /><em>認識日南。</em></h1>
   <p className="hero-deck">車站旁，一個可以停下來休息的地方。</p>
   <div className="hero-actions"><a href={sitePath("/about/")} className="btn primary">走進日南稻站</a><a href="#home-exhibition" className="text-link">看《往・返》策展</a></div>
   <div className="opening"><div className="opening-head"><span id="open-dot" className="status-dot"></span><strong id="open-label">固定開放｜週一、週三</strong></div><p>週一、週三 14:00–22:00・其他時段採預約制</p><a href="#visit" className="text-link small" data-rinan-control="home-quick-visit">查詢到訪資訊</a><small>開放狀態依固定時段推估，臨時異動以公告為準。</small></div>
  </div>
  <figure className="hero-visual" id="hero-visual">
   <div className="photo-back" aria-hidden="true"></div>
   <div className="hero-photo"><picture><source media="(max-width:620px)" srcSet={sitePath("/images/commons-exterior-480.webp")} /><img src={sitePath("/images/commons-exterior-1200.webp")} alt="日南稻站外側的舊守橋營房、休息平台與植栽" width={1200} height={900} fetchPriority="high" decoding="async" /></picture></div>
   <div className="ticket" aria-hidden="true"><div><span>海線・日南</span><strong>下一站，日南。</strong><small>從這裡出發，也從這裡回來。</small></div><span className="ticket-edge">RINAN<br />COMMONS</span></div>
   <figcaption>日南稻站外側｜舊守橋營房與休息平台</figcaption>
  <button id="home-motion-toggle" className="motion-toggle" type="button" aria-pressed="false"><span className="toggle-icon" aria-hidden="true"></span><span id="home-motion-label">減少動態</span></button></figure>
 </section>
 <section className="explore-section wrapper" aria-labelledby="explore-title">
   <div className="section-heading"><h2 id="explore-title">今天，想去哪裡？</h2><p>找到你想認識的日南</p></div>
   <div className="explore-grid">
    <a className="explore-card" href="#nine-map"><div className="explore-photo"><img src={sitePath("/images/stories/rinan-aerial-640.webp")} alt="日南田野與聚落的空拍紀錄" width={640} height={800} loading="lazy" /></div><div className="card-copy"><span>地方探索</span><h3>從九里，看日南</h3><p>地圖、聚落與風土故事</p><span className="card-arrow" aria-hidden="true">›</span></div></a>
    <a className="explore-card" href="#events"><div className="explore-photo"><img src={sitePath("/images/commons-interior-800.webp")} alt="日南稻站的室內文化空間" width={800} height={600} loading="lazy" /></div><div className="card-copy"><span>活動與交流</span><h3>近期稻站活動</h3><p>看看接下來的活動與公告</p><span className="card-arrow" aria-hidden="true">›</span></div></a>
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
  <div className="section-heading"><h2 id="events-title">活動與回顧</h2><p>在稻站相遇</p></div>
  <div className="events-grid ticket-grid">
   <article className="event-ticket current-ticket"><div className="ticket-date"><span>2026・12 月</span><strong>24</strong><span>週四・截止</span></div><div className="ticket-content"><span className="event-type">近期公告</span><h3 id="event-title">走傱護照兌換截止</h3><p>現場換章、徽章兌換及線上活動章資訊，請依官網最新規則辦理。</p><a className="text-link ticket-action" href={sitePath("/passport/#reward")}>查看兌換資訊</a></div></article>
   <article className="event-ticket past-ticket"><div className="ticket-date" aria-label="2026/11/21–23"><span>2026・11 月</span><strong>21–23</strong><span>活動回顧</span></div><div className="ticket-content"><span className="event-type">活動紀錄</span><h3>走傱系到交流</h3><p>從紀錄片、人生走傱到地方活動實戰，回看三場交流。</p><button className="text-link ticket-action" id="event-expand" type="button" aria-expanded="false" aria-controls="event-details">查看活動內容</button><a className="text-link home-event-recap" href={sitePath("/passport/#events")}>查看三場活動回顧</a></div></article>
   <div className="event-details" id="event-details" hidden><img src={sitePath("/passport-preview/assets/rinan-exchange-series-2026-11.jpg")} alt="2026 年 11 月 21 至 23 日走傱系到交流三場活動海報" width={1080} height={1350} loading="lazy" /><div><h3>走傱系到交流｜活動回顧</h3><ul><li>11/21　《走傱的日南人》紀錄片交流會</li><li>11/22　從台東到日南人生走傱分享</li><li>11/23　從 AI 應用到走傱日南地方活動實戰</li></ul><a className="text-link" href={sitePath("/passport/#events")}>前往完整活動紀錄</a></div></div>
  </div>
  <div className="event-official"><span>最新場次與報名請見官方公告</span><a href="https://www.facebook.com/rinan.commons/" target="_blank" rel="noopener noreferrer">Facebook</a><a href="https://www.instagram.com/rinan.commons/" target="_blank" rel="noopener noreferrer">Instagram</a><a href={sitePath("/motion2026/")}>2026 年度活動紀錄</a></div>
 </section>
 <section className="map-section wrapper" id="nine-map" aria-labelledby="map-title">
  <div className="section-heading"><h2 id="map-title">從九里，看日南</h2><a className="text-link" href={sitePath("/explore/")}>完整九里地圖</a></div>
  <div className="map-intro"><p>點選地圖上的里別或據點，找到與日南有關的地方故事。</p></div>
  <div className="map-workspace" id="map-workspace">
   <div className="map-sheet"><div className="map-toolbar"><label htmlFor="village-filter">選擇里別</label><select id="village-filter"><option value="">全部九里</option></select><button id="map-reset" type="button" className="subtle-button">重設</button></div><div className="map-viewport" id="map-viewport" role="region" aria-label="日南九里邊界與據點互動圖"><p className="map-loading" id="map-status" role="status">載入九里地圖資料…</p></div><div className="map-legend" aria-label="地圖圖例"><span><i className="legend-dot place"></i>據點</span><span><i className="legend-dot food"></i>美食</span><span><i className="legend-dot select"></i>選物</span></div><p className="map-source">官網九里地圖資料・2026/11/20 據點版本。簡化示意，不作導航。</p></div>
   <div className="map-details"><div className="map-details-head"><h3 id="map-selection-title">日南九里</h3><p id="map-selection-count">選擇里別或類別，瀏覽據點。</p></div><div className="map-filters" role="group" aria-label="據點類別"><button type="button" data-category="" aria-pressed="true">全部</button><button type="button" data-category="place" aria-pressed="false">據點</button><button type="button" data-category="food" aria-pressed="false">美食</button><button type="button" data-category="select" aria-pressed="false">選物</button></div><div className="selected-place" id="selected-place" aria-live="polite"></div><ul className="place-list" id="place-list"></ul></div>
  </div>
 </section>
 <section className="about wrapper" aria-labelledby="about-title"><div className="about-text"><p className="eyebrow">一個地方的入口</p><h2 id="about-title">下了火車，<br />還有好多日南。</h2></div><div className="about-copy"><p>木造車站、田野與聚落，海邊的風、工業區裡的日常，還有廟口延續的信仰。每天為生活走傱的人，讓熟悉的日南，也有你還沒遇見的樣子。</p><p>這裡原本是關著的舊軍營，現在，我們把門慢慢打開，讓地方故事、展覽與交流走進來。</p><a href={sitePath("/about/#place")} className="text-link">空間的故事與願景</a></div></section>
 <section id="stories" className="stories wrapper" aria-labelledby="stories-title">
  <div className="section-heading"><h2 id="stories-title">慢慢讀日南</h2><a className="text-link" href={sitePath("/stories/")}>所有地方筆記</a></div>
  <div className="story-filter" role="group" aria-label="地方筆記分類"><button type="button" data-story="all" aria-pressed="true">全部</button><button type="button" data-story="person" aria-pressed="false">人物故事</button><button type="button" data-story="local" aria-pressed="false">地方日常</button></div><div className="story-grid" id="story-grid">{stories}</div>
 </section>
 <section className="passport-section" id="passport" aria-labelledby="passport-title">
  <div className="wrapper passport-inner">
   <div className="passport-copy"><p className="eyebrow">帶著護照，走進日南</p><h2 id="passport-title">走傱護照</h2><p>四類印章，15 格。每一枚章，都是一次與日南相遇的方式。</p><div className="passport-detail"><span>美食 3 格</span><span>選物 3 格</span><span>據點 6 格</span><span>活動 3 格</span></div><div className="passport-actions"><button className="btn primary" id="passport-open" type="button" aria-expanded="false" aria-controls="passport-interaction">翻開護照</button><a className="text-link" href={sitePath("/passport/")}>查找正式集章處</a></div></div>
   <div className="passport-visual" id="passport-visual"><button id="passport-cover-button" type="button" className="passport-cover-button" aria-expanded="false" aria-controls="passport-interaction" aria-label="翻開走傱護照示意"><span className="passport-book"><img src={sitePath("/passport-preview/assets/passport-cover.webp")} alt="走傱護照原始封面" width={700} height={1000} loading="lazy" /></span><span className="cover-hint">點一下翻開</span></button></div>
   <div className="passport-interaction" id="passport-interaction" hidden><div className="passport-page-heading"><div><h3>身體的走傱｜試蓋章格</h3><p>點選章格即可試蓋或取消。這是試蓋示意，不是集章紀錄、電子活動章或兌換資格。</p></div><button className="subtle-button" id="passport-close" type="button">合上護照</button></div><div className="passport-pages"><div className="stamp-page"><div id="stamp-count" className="stamp-progress-label" aria-live="polite"><strong>0 / 15</strong><span>試蓋章格</span></div><progress id="stamp-progress" max={15} value={0} aria-label="試蓋章格進度"></progress><div className="stamp-groups" id="stamp-groups"></div><div className="stamp-controls"><button className="subtle-button" id="stamp-reset" type="button">清除試蓋</button><p id="stamp-result" role="status">尚未試蓋章格。</p></div></div><aside className="reward-preview"><img src={sitePath("/passport-preview/assets/resident-badge.webp")} alt="日南特別居民識別徽章官方圖樣" width={900} height={900} loading="lazy" /><strong>日南特別居民識別徽章</strong><p>正式兌換以紙本護照 15 格集滿及現場核對為準；限量 200 枚，送完為止。</p><a className="text-link" href={sitePath("/passport/#reward")}>查看正式兌換規則</a></aside></div></div>
  </div>
 </section>
 <section className="visit" id="visit" aria-labelledby="visit-title"><div className="wrapper visit-inner"><div><p className="eyebrow">下一站，日南。</p><h2 id="visit-title">來坐一下。</h2><p>日南稻站｜地方文化據點</p></div><div><p><strong>固定開放</strong><br />週一、週三 14:00–22:00<br />其他時段採預約制</p><p><strong>地址</strong><br />437 臺中市大甲區孟春里中山路二段 6 號</p><a className="btn light" href={sitePath("/visit/")} data-rinan-control="home-plan-visit">安排到訪與交通</a><p className="station-note">臺鐵日南車站為相鄰的另一處場所。</p></div></div></section>
</div>;
}
