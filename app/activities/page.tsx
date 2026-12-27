import { SiteHeader,SiteFooter } from '../site-shell';
import { PublicGraph,publicMetadata } from '../seo';
import { sitePath } from '../site-path';
import { winterEvents } from './events';
import '../discovery.css';
import '../arrival.css';
import { WinterProgram } from './winter-program';
const summary='日南稻站冬季週三活動（2026 年 12 月至 2027 年 2 月）：職涯分享、AI 講座、真人圖書館、職涯探索卡牌與火鍋聚會，全部免費參加，依各場公告報名。';
export const metadata=publicMetadata('/activities','近期活動與行事曆｜臺中大甲週三晚上',summary);
export default function ActivitiesPage(){return <main className="commons-page rn-activity-page" id="top"><SiteHeader active="activities"/><PublicGraph path="/activities" name="冬季週三活動與行事曆" description={summary} type="CollectionPage"/><div className="wp-strip" aria-hidden="true">{winterEvents.map(e=><i key={e.slug} style={{background:e.color}}/>)}</div><div id="content">
  <WinterProgram/>
</div><SiteFooter note="在往返之間，認識日南。"/></main>}
