'use client';
import {useEffect, useRef} from 'react';
import {sitePath} from './site-path';
import {winterEvents, eventPath, eventEnd, pausedDate, type WinterEvent} from './activities/events';
import {activateSchedule} from './arrival-ui';
import './arrival.css';

export function Arrival() {
  return <section data-edition="paper" className="rn rn-arrival" id="content" aria-labelledby="hero-title">
    <figure className="rn-card" id="hero-visual">
      <div className="rn-print">
        <div className="rn-paper" aria-hidden="true" />
        <picture>
          <img src={sitePath('/images/commons-exterior-1200.webp')}
            srcSet={[480,800,1200].map(size=>sitePath('/images/commons-exterior-'+size+'.webp')+' '+size+'w').join(', ')}
            sizes="(max-width: 870px) min(92vw, 580px), (max-width: 1320px) 48vw, 625px"
            alt="日南稻站外側的木平台、樹蔭與舊守橋營房" width={1200} height={900} fetchPriority="high" decoding="async" />
        </picture>
        <div className="rn-stub" aria-hidden="true">
          <div><span>海線・日南</span><strong>下一站，日南。</strong><small>從這裡出發，也從這裡回來。</small></div>
          <span className="rn-perf">RINAN<br/>COMMONS</span>
        </div>
      </div>
      <figcaption><span>日南稻站外側｜舊守橋營房與休息平台</span><i aria-hidden="true">日南</i></figcaption>
    </figure>
    <div className="rn-letter">
      <h1 id="hero-title"><span>在往返之間，</span><br/><span>認識日南</span></h1>
      <p className="rn-lead">日南稻站是臺中大甲日南車站旁的地方文化據點。舊守橋營房裡，現在可以看展、借書，也可以來坐坐、聊聊天。</p>
      <div className="rn-links">
        <a className="rn-primary" data-rinan-control="home-hero-about" href={sitePath('/about/')}>走進日南稻站</a>
        <a className="rn-link" data-rinan-control="home-hero-exhibition" href="#home-exhibition">看《往・返》策展</a>
      </div>
      <div className="rn-opening">
        <div className="rn-status"><i aria-hidden="true" id="open-dot"/><strong id="open-label">固定開放｜週一、週三</strong></div>
        <p>週一、週三 14:00–22:00<span>・其他時段採預約制</span></p>
        <a className="rn-link" data-rinan-control="home-hero-visit" href="#visit">查詢到訪資訊 <span aria-hidden="true">→</span></a>
        <small>依固定時段推估，臨時異動以公告為準。</small>
      </div>
    </div>
  </section>;
}

function Session({event}: {event:WinterEvent}) {
  return <details className="rn-event" id={'winter-'+event.slug}
    data-day={event.date} data-start={event.start} data-end={eventEnd}>
    <summary data-rinan-control={'winter-row-'+event.slug}>
      <time dateTime={event.date+'T'+event.start+':00+08:00'}>{event.date.slice(5).replace('-','/')}</time>
      <span className="rn-subject"><strong>{event.name}</strong><small data-state-label=""/></span>
      <span className="rn-clock">{event.start}</span><i aria-hidden="true"/>
    </summary>
    <div className="rn-fold">
      <a href={sitePath(eventPath(event))} className="rn-mini" data-rinan-control={'winter-art-'+event.slug}>
        <img alt={event.name+'活動海報'} src={sitePath('/events/winter-2026/'+event.image)} width={1080} height={1350} loading="lazy"/>
      </a>
      <div><p>{event.date.slice(0,4)} 年 {Number(event.date.slice(5,7))} 月 {Number(event.date.slice(8))} 日（三）<br/>{event.start}–{eventEnd} ・ 免費參加</p>
        <p>{event.description}</p><a className="rn-link" data-rinan-control={'winter-detail-'+event.slug} href={sitePath(eventPath(event))}>看這場的詳情 <span aria-hidden="true">→</span></a>
      </div>
    </div>
  </details>;
}

export function WinterBoard({compact=false}: {compact?:boolean}) {
  const root=useRef<HTMLElement>(null);
  useEffect(()=>{
    if (!root.current) return;
    return activateSchedule(root.current);
  },[]);
  return <section ref={root} data-edition="rail" className={'rn rn-winter'+(compact?' rn-compact':'')} id={compact?'events':'schedule'} aria-labelledby="winter-heading">
    <div className="rn-season">
      <div><p className="rn-dateline">2026.12 — 2027.02</p>
        {compact?<h2 id="winter-heading">冬季週三活動</h2>:<h1 id="winter-heading">挑個晚上，<br/>來稻站坐一下。</h1>}
        <p className="rn-summary">日南車站旁，七個週三晚上。來聊工作、聽故事，或一起煮火鍋。<strong>全場免費。</strong></p>
      </div>
      <div className="rn-season-links">{compact?<a className="rn-link" data-rinan-control="home-winter-list" href={sitePath('/activities/')}>完整行事曆與場次 <span aria-hidden="true">→</span></a>:<>
        <a className="rn-link" data-rinan-control="winter-month" href="#calendar">看月曆 <span aria-hidden="true">↓</span></a>
        <a className="rn-link" data-rinan-control="winter-ics" href={sitePath('/events/winter-2026/calendar.ics')} download>下載行事曆 (.ics) <span aria-hidden="true">↓</span></a></>}</div>
    </div>
    <div className="rn-program">
      <div className="rn-feature" aria-live="polite" aria-atomic="true">
        <div className="rn-announcement">
          <p data-when="">冬季週三活動</p>
          <div className="rn-split" aria-hidden="true" hidden>{['0','1','月','0','6','日','1','9',':','0','0'].map((d,i)=><span key={i} className={i===2||i===5||i===8?'rn-unit':'rn-digit'}></span>)}</div>
          <h2 data-headline="">日南稻站</h2>
          <p data-info="">一般場次 19:00–21:30，聖誕同樂會與火鍋聚會從 18:00 開始。</p>
          <p data-description="">報名方式依各場公告，火鍋聚會請自備食材。</p>
          <a className="rn-primary" data-next="" data-rinan-control="winter-list" href={compact?sitePath('/activities/'):'#winter-list'}>看全部場次</a>
        </div>
      </div>
      <div className="rn-table" id="winter-list">
        <h2>週三時刻表</h2>
        <Session event={winterEvents[0]}/>
        <p className="rn-pause"><time dateTime={pausedDate}>12/30</time><span>跨年籌備，暫停一次</span></p>
        {winterEvents.slice(1).map(event=><Session key={event.slug} event={event}/>)}
        <p className="rn-hint">各場 21:30 結束。2/17 提早至 18:00，請自備火鍋食材。</p>
      </div>
    </div>
    {compact&&<div className="rn-archive"><a data-rinan-control="winter-archive" className="rn-link" href={sitePath('/motion2026/')}>年度活動紀錄 <span aria-hidden="true">→</span></a></div>}
  </section>;
}
