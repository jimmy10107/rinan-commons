import { SiteHeader,SiteFooter } from '../site-shell';
import { PublicGraph,publicMetadata } from '../seo';
import { sitePath } from '../site-path';
import { publicFacts } from '../public-facts';
import { winterEvents, pausedDate, eventPath, winterAddress } from './events';
import '../discovery.css';
import { WinterBoard } from '../arrival';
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
    {Array.from({length:count},(_,i)=>{const day=i+1;const date=year+'-'+String(month).padStart(2,'0')+'-'+String(day).padStart(2,'0');const event=winterEvents.find(e=>e.date===date);return event?<a className="rc-cal-event" data-rinan-control={'winter-date-'+event.slug} style={{borderColor:event.color}} key={date} href={sitePath(eventPath(event))} aria-label={date+' '+event.name}><strong>{day}</strong><span>{event.name}</span></a>:date===pausedDate?<span className="rc-cal-pause" key={date}><strong>{day}</strong><span>暫停</span></span>:<span className="rc-day" key={date}>{day}</span>})}
  </div></section>
}
export default function ActivitiesPage(){return <main className="commons-page rn-activity-page" id="top"><SiteHeader active="activities"/><PublicGraph path="/activities" name="冬季週三活動與行事曆" description={summary} type="CollectionPage"/><div className="rc-wrap" id="content">
  <WinterBoard/>
  <section className="rc-section" id="calendar"><h2>活動行事曆</h2><p>點選有色日期查看場次；12/30 跨年籌備，週三活動暫停一次。沒有標示的日期不代表有安排活動。</p><div className="rc-calendars">{months.map(([year,month])=><Calendar key={month} year={year} month={month}/>)}</div></section>
  <section className="rc-section rc-panel"><h2>怎麼來、怎麼參加？</h2><p>地點：日南稻站（日南車站旁），{winterAddress}。稻站和車站是不同棟建築。每場 21:30 結束，出門前先查回程火車。冬季週三活動免費，報名方式請看 Facebook 或 Instagram 最新公告。</p><div className="rc-actions"><a className="solid-link" data-rinan-control="winter-visit" href={sitePath('/visit/')}>交通與地址</a><a data-rinan-control="winter-facebook" href={publicFacts.facebook}>Facebook</a><a data-rinan-control="winter-instagram" href={publicFacts.instagram}>Instagram</a><a href={'mailto:'+publicFacts.email}>聯絡稻站</a></div><details className="rc-poster-details"><summary>查看原始活動總表海報</summary><img loading="lazy" width={1080} height={1350} src={sitePath('/events/winter-2026/timetable.webp')} alt="冬季週三活動總表海報，全部七場日期及時間與上方文字一致"/></details></section>
</div><SiteFooter note="在往返之間，認識日南。"/></main>}
