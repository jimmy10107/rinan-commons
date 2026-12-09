import type { Metadata } from 'next';
import { ResponsivePhoto } from './responsive-photo';
import { SiteFooter, SiteHeader } from './site-shell';
import { sitePath } from './site-path';
import { articles, railwayStation, site } from './content';
import { StoryPhoto } from './stories/story-photo';
import { compareStories } from './stories/story-order';
import { galleryUrl } from './exhibition/to-and-from/exhibit-data';

export const metadata: Metadata = {
  alternates: { canonical: 'https://www.rinancommons.com/' },
};

export default function HomePage() {
  return <main className="commons-page" id="top">
    <SiteHeader active="home" />
    <section className="home-redemption-notice" id="content" aria-labelledby="home-redemption-title">
      <div>
        <h2 id="home-redemption-title">現場換章與徽章兌換，皆於 <time dateTime="2026-12-24">12/24（四）</time>截止</h2>
        <p>請攜帶走傱護照，依日南稻站服務時段到站辦理。</p>
      </div>
      <a href={sitePath('/passport/#reward')}>查看走傱護照與兌換規則</a>
    </section>
    <section className="commons-hero">
      <div className="hero-editorial">
        <p className="kicker">臺中・海線・日南 <span>RINAN COMMONS</span></p>
        <h1>在往返之間，<br /><em>認識日南。</em></h1>
        <p className="hero-deck">車站旁，一個可以停下來休息的地方。</p>
        <div className="home-hero-actions">
          <a className="solid-link" href={sitePath('/about/')}>走進日南稻站 <span aria-hidden="true">↗</span></a>
          <a className="underlined-link" href="#home-exhibition">看《往・返》策展</a>
        </div>
        <div className="hero-footnote"><span>從這裡出發，也從這裡回來。</span><span>海線・日南車站旁</span></div>
      </div>
      <figure className="hero-photo"><ResponsivePhoto src="/images/commons-exterior-1200.webp" alt="日南稻站外側的舊守橋營房、休息平台與植栽" width={1200} height={900} priority /><figcaption>日南稻站外側｜舊守橋營房與休息平台</figcaption></figure>
    </section>
    <section className="home-exhibition" id="home-exhibition" aria-labelledby="home-exhibition-title">
      <div className="home-exhibition-copy">
        <p className="kicker">日南稻站開館展</p>
        <h2 id="home-exhibition-title">往<span>・</span>返</h2>
        <p className="home-exhibition-chapters">往、走傱、返、生根</p>
        <p>從日南車站出發，沿著地方地圖、人物影像與文史展板，看見人們如何離開、回來，在日南落腳。</p>
        <a className="solid-link home-exhibition-cta" href={sitePath('/exhibition/to-and-from/')}>閱讀策展與現場展件</a>
      </div>
      <a className="home-gallery" href={galleryUrl} target="_blank" rel="noopener noreferrer">
        <img
          src={sitePath('/exhibit/gallery-1200.webp')}
          srcSet={`${sitePath('/exhibit/gallery-640.webp')} 640w, ${sitePath('/exhibit/gallery-1200.webp')} 1200w`}
          sizes="(max-width: 760px) 92vw, (max-width: 1450px) 52vw, 740px"
          width={1200}
          height={750}
          loading="lazy"
          decoding="async"
          alt=""
        />
        <span>進入線上互動展廳 <span className="home-gallery-window">（另開分頁）</span></span>
      </a>
    </section>
    <nav className="start-here" aria-label="快速找到想看的內容"><a href={sitePath('/explore/')}><span>01 / 九里地圖</span><strong>從九里，看日南</strong><b aria-hidden="true">↗</b></a><a href={sitePath('/passport/#events')}><span>02 / 活動</span><strong>十一月稻站活動</strong><b aria-hidden="true">↗</b></a><a href={sitePath('/visit/')} data-rinan-control="home-quick-visit"><span>03 / 交通</span><strong>搭火車，來日南</strong><b aria-hidden="true">↗</b></a></nav>
    <section className="editorial-section home-introduction">
      <div className="section-mast"><p className="kicker">01 / 一個地方的入口</p><span>ABOUT THE COMMONS</span></div>
      <div className="introduction-grid"><h2>下了火車，<br />還有好多日南。</h2><div><p>木造車站、田野與聚落，海邊的風、工業區裡的日常，還有廟口延續的信仰。每天為生活走傱的人，讓熟悉的日南，也有你還沒遇見的樣子。</p><p>這裡原本是關著的舊軍營，曾是一般人不能自由踏入的禁區。現在，我們把門慢慢打開，讓地方故事、展覽與交流走進來，也讓離開、回來、留下與初次抵達的人，有一個可以相遇的地方。</p><a className="underlined-link" href={sitePath('/about/#place')}>空間的故事與願景 ↗</a></div></div>
    </section>
    <section className="editorial-section current-section">
      <div className="section-mast"><p className="kicker">02 / 活動與回顧</p><span>WHAT&apos;S ON</span></div>
      <section className="public-info home-event-info" id="upcoming-events" aria-labelledby="upcoming-events-title">
        <h3 id="upcoming-events-title">近期場次與報名</h3>
        <p>新場次的日期、報名方式、費用、訂金與輔助服務，請查看各場官方公告。</p>
        <p className="public-info-links"><a href="https://www.facebook.com/rinan.commons/">日南稻站 Facebook</a><a href="https://www.instagram.com/rinan.commons/">日南稻站 Instagram</a></p>
      </section>
      <a className="home-event-recap" href={sitePath('/passport/#events')}>
        <div>
          <p>2026/11/21–23</p>
          <h3>走傱系到交流</h3>
        </div>
        <span>查看三場活動回顧</span>
      </a>
    </section>
    <section className="editorial-section journal-section">
      <div className="section-mast"><p className="kicker">03 / 慢慢讀日南</p><a href={sitePath('/stories/')} className="underlined-link">地方筆記 ↗</a></div>
      <div className="story-teasers">{[...articles].sort(compareStories).map((article,index)=><a href={sitePath(`/stories/${article.slug}/`)} key={article.id} className="story-teaser">{article.cover ? <StoryPhoto photo={article.cover} sizes="(max-width: 760px) calc(100vw - 46px), 640px" /> : article.image ? <ResponsivePhoto src={article.image} alt={article.imageAlt} width={640} height={420} /> : <div className="type-cover" aria-hidden="true"><span>COMMONS / NOTES</span><strong>坐一下，<br />休息一下。</strong><small>日南稻站</small></div>}<div className="teaser-copy"><p className="kicker">{article.category} <span>約 {article.readingMinutes} 分鐘・0{index+1}</span></p><h3>{article.title}</h3><p>{article.summary}</p><span className="read-story">閱讀筆記 ↗</span></div></a>)}</div>
    </section>
    <section className="visit-invitation"><p className="kicker">下一站，日南。</p><h2>來坐一下。</h2><div><p><strong>日南稻站｜地方文化據點</strong><br />{site.address}<br />固定開放：{site.opening}<br /><small>鄰近的{railwayStation.name}是另一處，地址為{railwayStation.address}。</small></p><a className="solid-link light" href={sitePath('/visit/')} data-rinan-control="home-plan-visit">安排到訪 <span>↗</span></a></div></section>
    <SiteFooter note="在往返之間，認識日南。" />
  </main>;
}
