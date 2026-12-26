import { readFileSync } from 'node:fs';
import path from 'node:path';
import { SiteHeader,SiteFooter } from '../site-shell';
import { PublicGraph,publicMetadata } from '../seo';
import { sitePath } from '../site-path';
import { site, railwayStation, photoSource } from '../content';
import { publicFacts } from '../public-facts';
import '../discovery.css';
const routes=[
 ['taibai','太白田園環線',9.4,'田園','含平交道，留意路況'],['xingfu','幸福田野・聚落線',8.3,'田園','田間小路及路寬需現場確認'],
 ['songbo','大安溪到松柏漁港線',19.1,'較長／海岸','工業區車流及海風'],['xiqi','西岐福德海岸環線',8.2,'海岸','雨後海堤可能濕滑'],
 ['huoyan','火炎山西麓文化線',17.3,'較長／山腳','勿騎入保留區或步道'],['tieshan','鐵砧山南麓山腳線',15.3,'山腳','跨橋及台 1 線通行方式先確認'],
 ['climb','鐵砧山選手爬坡線',10.0,'爬坡挑戰','成功路上坡、下坡彎道'],['east','大安溪北堤東路環線',16.4,'較長／河堤','交會處留意車流'],
 ['west','大安溪北堤西路線',11.4,'河堤','先確認堤防入口通行'],['canal','四好橋溝水圳環線',9.9,'田園／水圳','窄橋及農機'],
] as const;
// 與「騎進日南」共用建置時產生的路線草圖（scripts/bike/build.cjs）。
type Sketch=[number,number][][];
const sketches=new Map((JSON.parse(readFileSync(path.join(process.cwd(),'public/bike/catalog.json'),'utf8')) as {slug:string;sketch:Sketch}[]).map(r=>[r.slug,r.sketch]));
function RouteSketch({slug}:{slug:string}){
 const lines=sketches.get(slug);
 if(!lines)throw new Error('Missing route sketch: '+slug);
 const [x,y]=lines[0][0];
 return <svg className="rc-route-sketch" aria-hidden="true" viewBox="-5 -5 110 110">{lines.map((l,i)=><polyline key={i} points={l.map(p=>p.join(',')).join(' ')}/>)}<circle cx={x} cy={y} r="6"/></svg>;
}
const summary='臺中大甲日南車站小旅行：木造車站到日南稻站、半日走讀建議、親子到訪前確認事項、日南十條單車路線的距離與路線型態。';
export const metadata=publicMetadata('/guide','日南車站附近怎麼玩｜半日走讀・單車路線',summary);
export default function GuidePage(){return <main className="commons-page" id="top"><SiteHeader active="guide"/><PublicGraph path="/guide" name="日南車站周邊小旅行指南" description={summary}/><div className="rc-wrap" id="content"><header className="rc-title"><p className="kicker">臺中・大甲・海線</p><h1>日南車站附近怎麼玩？</h1><p>搭海線火車來日南，從木造車站走到舊守橋營房，再往田野與聚落。這是一份可依開放時間、體力與交通調整的地方小旅行建議。</p><div className="rc-actions"><a href="#station">車站到稻站</a><a href="#half-day">半日行程</a><a href="#cycling">十條單車路線</a><a href="#family">親子與設施</a></div></header>
<section className="rc-section" id="station"><h2>從日南木造車站走到稻站</h2><p>日南車站是海線保存的木造站房之一。海線工程於 1919 年開始、1922 年完工（<a href={photoSource}>臺中市文化資產處</a>）；這是鐵路年代，不等於旁邊守橋營房的建造年代。</p><p>搭臺鐵區間車抵達日南站後，先欣賞站房。日南稻站則位在車站旁的舊守橋營房，兩處門牌不同。實際步行時間與轉角動線尚未現地測量，請依當日可通行路徑與導航前往，不穿越鐵道或非開放區域。</p><div className="rc-grid two"><figure><img src={sitePath('/images/rinan-station-front.jpg')} alt="日南車站木造站房正面" width={800} height={533} loading="lazy"/><figcaption>起點｜{railwayStation.address}。<a href={railwayStation.officialUrl}>臺鐵時刻及站務資訊</a></figcaption></figure><figure><img src={sitePath('/images/commons-exterior-800.webp')} alt="日南稻站舊守橋營房外觀及入口" width={800} height={600} loading="lazy"/><figcaption>目的地｜{site.address}。<a data-rinan-control="guide-directions" href={site.mapUrl}>日南稻站導航</a></figcaption></figure></div><div className="rc-actions"><a className="solid-link" href={sitePath('/visit/')}>完整到訪交通</a><a href={sitePath('/stories/a-station-in-daily-life/')}>閱讀木造車站故事</a></div></section>
<section className="rc-section" id="half-day"><h2>日南半日走讀建議</h2><p>建議抓半天彈性時間，不是固定帶團行程或保證開放路線。可優先安排週一、週三 14:00–22:00 稻站有固定開放的時段；其他時間請先預約。</p><div className="rc-grid"><article className="rc-guide-card"><h3>日南車站</h3><p>欣賞木造站房、牛眼窗與海線鐵道的地方日常，注意站務及通行規範。</p><a className="rc-more" href={sitePath('/stories/a-station-in-daily-life/')}>看車站故事 →</a></article><article className="rc-guide-card"><h3>日南稻站</h3><p>閱讀地方故事、認識《往・返》策展，或在稻站休息。展覽現場狀態及費用請先確認。</p><a className="rc-more" href={sitePath('/exhibition/to-and-from/')}>往・返策展 →</a></article><article className="rc-guide-card"><h3>九張犁聚落、九張犁公園與日南冷泉</h3><p>依體力與天候選擇周邊地點，先看地圖及開放狀況，再安排返程。這些地點並非都在車站旁，也不保證全程無障礙。</p><a className="rc-more" href={sitePath('/explore/')}>九里地圖與導航 →</a></article></div></section>
<section className="rc-section" id="cycling"><h2>日南十條自行車路線</h2><p>下列距離整理自「騎進日南」路線資料，取至 0.1 公里。型態按路線特徵描述，不是實測難度、安全認證或道路開放保證。出發前務必查風雨、路況、車輛及通行限制。路線圖北方朝上，黃點是起點，各圖比例不同。</p><ul className="rc-route-list">{routes.map(([slug,name,km,kind,note])=><li key={slug}><div><a href={sitePath('/bike/'+slug)}>{name}</a><br/><strong>{km.toFixed(1)} 公里</strong>・{kind}<small>{note}</small></div><RouteSketch slug={slug}/></li>)}</ul><div className="rc-actions"><a className="solid-link" data-rinan-control="guide-bike" href={sitePath('/bike/')}>開啟騎進日南互動地圖</a></div><p>資料整理：2026-12-25。</p></section>
<section className="rc-section rc-panel" id="family"><h2>親子、長者與無障礙到訪</h2><p>親子可以一起認識車站歷史、地方地圖與圖書。活動適合年齡需依各場公告；廁所、飲水、打氣、充電、淋浴以及輪椅通行、嬰兒車動線目前均請先向稻站確認。尚無逐段無障礙實測，不將路線標示為安全或無障礙。</p><div className="rc-actions"><a href={sitePath('/visit/#services')}>服務狀態</a><a href={sitePath('/activities/')}>近期活動</a><a href={'mailto:'+publicFacts.email}>聯絡稻站</a></div></section>
</div><SiteFooter note="在往返之間，認識日南。"/></main>}
