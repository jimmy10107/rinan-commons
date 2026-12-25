import { SiteHeader,SiteFooter } from '../site-shell';
import { PublicGraph,publicMetadata } from '../seo';
import { sitePath } from '../site-path';
import { publicFacts } from '../public-facts';
import { winterEvents, pausedDate, eventEnd, eventPath, winterAddress, dateLabel } from './events';
import '../discovery.css';
const summary='日南稻站冬季週三活動（2026 年 12 月至 2027 年 2 月）：職涯分享、AI 講座、真人圖書館、職涯探索卡牌與火鍋聚會，全部免費參加，依各場公告報名。';
export const metadata=publicMetadata('/activities','近期活動與行事曆｜臺中大甲週三晚上',summary);
const months=[[2026,12],[2027,1],[2027,2]];
function Calendar({year,month}:{year:number;month:number}) {
  const first=new Date(Date.UTC(year,month-1,1)).getUTCDay();
  const offset=(first+6)%7;
  const count=new Date(Date.UTC(year,month,0)).getUTCDate();
  return <section className="rc-month"><h3>{year} 年 {month} 月</h3><div className="rc-cal" aria-label={year+'年'+month+'月行事曆'}>
    {['一','二','三','四','五','六','日'].map(day=><span className="rc-weekday" key={day}>{day}</span>)}
    {Array.from({length:offset},(_,i)=><span key={'blank'+i} aria-hidden="true"/>)}
    {Array.from({length:count},(_,i)=>{const day=i+1;const date=year+'-'+String(month).padStart(2,'0')+'-'+String(day).padStart(2,'0');const event=winterEvents.find(e=>e.date===date);return event?<a className="rc-cal-event" style={{borderColor:event.color}} key={date} href={sitePath(eventPath(event))} aria-label={date+' '+event.name}><strong>{day}</strong><span>{event.name}</span></a>:date===pausedDate?<span className="rc-cal-pause" key={date}><strong>{day}</strong><span>暫停</span></span>:<span className="rc-day" key={date}>{day}</span>})}
  </div></section>
}
export default function ActivitiesPage(){return <main className="commons-page" id="top"><SiteHeader active="activities"/><PublicGraph path="/activities" name="冬季週三活動與行事曆" description={summary} type="CollectionPage"/><div className="rc-wrap" id="content">
  <header className="rc-hero rc-event-hero"><div><p className="kicker">2026.12 — 2027.02</p><h1>挑個晚上，<br/>來稻站坐一下。</h1><p>冬季週三活動｜日南車站旁</p><p>七場免費交流、分享與聚會。一般場次 19:00–21:30，聖誕同樂會與火鍋聚會 18:00 開始。報名方式陸續公告。</p><div className="rc-actions"><a className="solid-link" href="#schedule">看場次與報名資訊</a><a href={sitePath('/events/winter-2026/calendar.ics')} download>下載活動行事曆 (.ics) ↗</a></div></div><img width={1080} height={1350} src={sitePath('/events/winter-2026/cover.webp')} alt="Winter Nights 日南稻站冬季活動海報" fetchPriority="high"/></header>
  <section className="rc-section" id="calendar"><h2>活動行事曆</h2><p>點選有色日期查看場次；12/30 跨年籌備，週三活動暫停一次。沒有標示的日期不代表有安排活動。</p><div className="rc-calendars">{months.map(([year,month])=><Calendar key={month} year={year} month={month}/>)}</div></section>
  <section className="rc-section" id="schedule"><div className="rc-heading"><h2>冬季場次總覽</h2><p>全場免費｜報名方式依官方公告</p></div><div className="rc-event-list">{winterEvents.map(event=><article key={event.slug} className="rc-event-card"><a className="rc-event-art" href={sitePath(eventPath(event))}><img width={1080} height={1350} loading="lazy" src={sitePath('/events/winter-2026/'+event.image)} alt={dateLabel(event.date)+' '+event.name+'活動海報'}/></a><div className="rc-event-text"><time dateTime={event.date} style={{color:event.color}}>{dateLabel(event.date)}（三）</time><h3><a href={sitePath(eventPath(event))}>{event.name}</a></h3><p className="rc-time">{event.start}–{eventEnd} ・ 免費參加{event.date==='2026-12-23'?' ・ 日期已過':''}</p><p>{event.description}</p>{event.slug==='hotpot'&&<p><strong>請各自帶火鍋食材。</strong></p>}<a className="rc-more" href={sitePath(eventPath(event))}>場次詳情 →</a></div></article>)}</div><p className="rc-notice"><strong>12/30（三）</strong>　跨年籌備，冬季活動暫停一次。</p></section>
  <section className="rc-section rc-panel"><h2>怎麼參加？</h2><p>地點：日南稻站（日南車站旁），{winterAddress}。本系列免費，報名辦法依 Facebook、Instagram 最新公告，不代表一般參觀或其他活動一律免費。</p><div className="rc-actions"><a className="solid-link" href={sitePath('/visit/')}>交通與地址</a><a href={publicFacts.facebook}>Facebook</a><a href={publicFacts.instagram}>Instagram</a><a href={'mailto:'+publicFacts.email}>聯絡稻站</a></div><details className="rc-poster-details"><summary>查看原始活動總表海報</summary><img loading="lazy" width={1080} height={1350} src={sitePath('/events/winter-2026/timetable.webp')} alt="冬季週三活動總表海報，全部七場日期及時間與上方文字一致"/></details></section>
</div><SiteFooter note="在往返之間，認識日南。"/></main>}
