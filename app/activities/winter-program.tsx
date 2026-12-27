'use client';
import { useEffect, useRef, useState } from 'react';
import { sitePath } from '../site-path';
import { winterEvents, eventPath, eventEnd, pausedDate, winterAddress, type WinterEvent } from './events';
import { publicFacts } from '../public-facts';
import './winter-program.css';

const at = (date: string, time: string) => Date.parse(date + 'T' + time + ':00+08:00');
const short = (date: string) => Number(date.slice(5, 7)) + '/' + Number(date.slice(8));
const poster = (event: WinterEvent) => sitePath('/events/winter-2026/' + event.image);
const filters = [['all', '全部'], ['01', '1 月'], ['02', '2 月'], ['past', '已結束']] as const;
type Filter = typeof filters[number][0];
// 靜態輸出與首次渲染用的固定時間；掛載後改用現在時間。
const builtAt = at('2026-12-27', '00:00');

export function WinterProgram() {
  const [now, setNow] = useState(builtAt);
  const [picked, setPicked] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const card = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let timer: number;
    const tick = () => {
      window.clearTimeout(timer);
      const time = Date.now();
      setNow(time);
      const edges = winterEvents.flatMap(e => [at(e.date, e.start), at(e.date, eventEnd)]).filter(edge => edge > time);
      if (edges.length) timer = window.setTimeout(tick, Math.min(Math.min(...edges) - time, 86400000));
    };
    const fromHash = () => {
      const event = winterEvents.find(e => location.hash === '#winter-' + e.slug);
      if (event) setPicked(event.slug);
    };
    tick();
    fromHash();
    window.addEventListener('hashchange', fromHash);
    window.addEventListener('pageshow', tick);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('hashchange', fromHash);
      window.removeEventListener('pageshow', tick);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);

  const ended = (event: WinterEvent) => now >= at(event.date, eventEnd);
  const next = winterEvents.find(event => !ended(event));
  const current = winterEvents.find(e => e.slug === picked) ?? next ?? winterEvents[winterEvents.length - 1];
  const stateOf = (event: WinterEvent) => ended(event) ? '已結束'
    : event !== next ? '即將舉行' : now >= at(event.date, event.start) ? '正在進行' : '下一場';

  const pick = (slug: string) => {
    setPicked(slug);
    // 手機版海報在時刻表上方，點選後帶回海報卡，才看得到變化。
    if (window.matchMedia('(max-width: 860px)').matches) {
      const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      card.current?.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' });
    }
  };

  const row = (event: WinterEvent) => <li key={event.slug} id={'winter-' + event.slug}>
    <button type="button" className={ended(event) ? 'wp-row is-past' : 'wp-row'} aria-pressed={event === current}
      data-rinan-control={'winter-row-' + event.slug} style={{ '--wp-color': event.color } as React.CSSProperties}
      onClick={() => pick(event.slug)}>
      <time dateTime={event.date + 'T' + event.start + ':00+08:00'}>{short(event.date)}</time>
      <i aria-hidden="true" />
      <strong>{event.name}{(event === next || ended(event)) && <small>{stateOf(event)}</small>}</strong>
      <span>{event.start}</span>
    </button>
  </li>;

  // 即將舉行的依日期排，結束的放最後。
  const ordered = [...winterEvents.filter(e => !ended(e)), ...winterEvents.filter(ended)];
  const shown = ordered.filter(e => filter === 'all' || (filter === 'past' ? ended(e) : e.date.slice(5, 7) === filter));

  return <section className="wp" id="schedule" aria-labelledby="winter-heading">
    <div className="wp-intro">
      <h1 id="winter-heading">週三晚上，<wbr />稻站見。</h1>
      <p>2026.12 — 2027.02，日南車站旁，冬季七場，全部免費。</p>
      <a className="wp-jump" data-rinan-control="winter-list" href="#posters">看全部海報 ↓</a>
    </div>

    <div className="wp-card" ref={card} style={{ '--wp-color': current.color } as React.CSSProperties}>
      <img src={poster(current)} alt={current.name + '活動海報'} width={1080} height={1350} fetchPriority="high" />
      <div className="wp-card-body" aria-live="polite">
        <p className="wp-state">{stateOf(current)}{current.slug === 'hotpot' && !ended(current) ? '・請自備食材' : ''}</p>
        <h2>{current.name}</h2>
        <p>{short(current.date)}（三）{current.start}–{eventEnd}</p>
        <p className="wp-desc">{current.description}</p>
        <div className="wp-actions">
          <a className="wp-primary" href={sitePath(eventPath(current))}
            data-rinan-control={current === next ? 'winter-next' : 'winter-detail-' + current.slug}>看這場詳情</a>
          <a className="wp-secondary" href={sitePath('/events/winter-2026/calendar.ics')} download data-rinan-control="winter-ics">加入行事曆</a>
        </div>
      </div>
    </div>

    <div className="wp-table" id="calendar">
      <h2>時刻表</h2>
      <ul>
        {row(winterEvents[0])}
        <li className="wp-pause"><time dateTime={pausedDate}>{short(pausedDate)}</time><i aria-hidden="true" /><span>跨年籌備，暫停一次</span></li>
        {winterEvents.slice(1).map(row)}
      </ul>
    </div>

    <div className="wp-wall" id="posters">
      <div className="wp-wall-head">
        <h2>全部海報</h2>
        <div className="wp-filters" role="group" aria-label="篩選海報">
          {filters.map(([key, label]) => <button type="button" key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}>{label}</button>)}
        </div>
      </div>
      {shown.length === 0 && <p>目前還沒有結束的場次。</p>}
      <ul className="wp-grid">
        {shown.map(event => <li key={event.slug}>
          <a href={sitePath(eventPath(event))} data-rinan-control={'winter-art-' + event.slug} style={{ '--wp-color': event.color } as React.CSSProperties}>
            <img src={poster(event)} alt={event.name + '活動海報'} width={1080} height={1350} loading="lazy" />
            <span><strong>{event.name}</strong><small>{short(event.date)}（三）{event.start}{ended(event) ? '・已結束' : ''}</small></span>
          </a>
        </li>)}
      </ul>
    </div>

    <div className="wp-info">
      <p>地點：日南稻站（日南車站旁），{winterAddress}。稻站和車站是不同棟建築。</p>
      <p>報名方式請看 Facebook 或 Instagram 最新公告。每場 {eventEnd} 結束，出門前先查回程火車。</p>
      <div className="wp-links">
        <a href={sitePath('/visit/')} data-rinan-control="winter-visit">交通與地址</a>
        <a href={publicFacts.facebook} data-rinan-control="winter-facebook">Facebook</a>
        <a href={publicFacts.instagram} data-rinan-control="winter-instagram">Instagram</a>
        <a href={'mailto:' + publicFacts.email}>聯絡稻站</a>
      </div>
      <details>
        <summary>查看原始活動總表海報</summary>
        <img loading="lazy" width={1080} height={1350} src={sitePath('/events/winter-2026/timetable.webp')} alt="冬季週三活動總表海報，全部七場日期及時間與本頁時刻表一致" />
      </details>
    </div>
  </section>;
}
