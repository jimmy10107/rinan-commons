import bikeServices from '../../scripts/bike/services.json';
import { TrainArrival } from '../train-arrival';
import type { Metadata } from 'next';
import { SiteHeader, SiteFooter } from '../site-shell';
import { site, railwayStation, placeMapUrl, places } from '../content';
import { PublicGraph, publicMetadata } from '../seo';
import { publicFacts } from '../public-facts';
import { sitePath } from '../site-path';
import { mapPlaceForName, mapPlaceHref } from '../map-links';
import '../map-links.css';
const summary = '日南稻站位於臺中市大甲區日南車站旁。查固定開放時間、地址、導航、乘車方式及服務狀態；其他時段採預約制。';
export const metadata:Metadata=publicMetadata('/visit','日南稻站開放時間、地址與交通',summary);
export default function VisitPage(){return <main className="commons-page" id="top"><PublicGraph path="/visit" name="開放時間與交通" description={summary}/><SiteHeader active="visit"/><header className="page-intro" id="content"><p className="kicker">VISIT / 來到日南</p><h1>下一站，日南。</h1><p>日南稻站是地方文化據點，位在臺鐵日南車站旁。<br />兩處地址不同，請依目的地選擇導航。</p><TrainArrival /></header><section className="editorial-section visit-layout"><aside className="address-panel"><span className="kicker">RINAN COMMONS</span><h2>日南稻站</h2><address>{site.address}</address><p>固定開放：{bikeServices.opening}</p><a className="solid-link light" data-rinan-control="visit-directions" href={site.mapUrl} target="_blank" rel="noreferrer">導航至日南稻站 ↗</a><hr/><p>冬季週三系列活動免費參加，報名依各場公告。</p><a className="underlined-link" href={sitePath("/activities/")}>活動行事曆與場次 ↗</a><p>一般參觀、展覽費用尚無統一公告，請事先確認。</p></aside><div className="transport-list"><p className="kicker">火車 → 公車 → 機車 → 汽車</p><article><span>01 / 推薦</span><h2>{railwayStation.name}｜搭乘火車</h2><p>車站地址：{railwayStation.address}。</p><p>車站景點資訊所列時段不是日南稻站的開放時間；列車班次請查臺鐵。</p><p>搭乘臺鐵海線至日南站，以區間車為主。搭自強號、莒光號的旅客，可依班次於大甲、苑裡或竹南轉乘。</p><p>稻站位於車站旁；兩處地址不同。實地步行時間尚未確認，先用<a href={sitePath("/guide/#station")}>車站到稻站的照片與導航</a>確認目的地。</p><p>海線班距較長，出發前請先查好去程與回程末班車。</p><a className="underlined-link" data-rinan-control="visit-train" href={railwayStation.officialUrl} target="_blank" rel="noreferrer">臺鐵日南車站資訊與時刻 ↗</a></article><article><span>02</span><h2>公車轉乘</h2><p>以日南車站周邊站點安排轉乘，路線及到站時間請依當日官方資訊確認。</p><a className="underlined-link" href="https://citybus.taichung.gov.tw/" target="_blank" rel="noreferrer">臺中公車即時動態 ↗</a></article><article><span>03</span><h2>騎車或開車前來</h2><p>車站周邊巷道較窄、停車位有限。請依現場標誌與活動公告停放，保留出入口及居民通行空間。</p></article></div></section><section className="editorial-section public-info" id="services" aria-labelledby="visit-services-title">
  <h2 id="visit-services-title">稻站服務與開放狀態</h2><p>歡迎親子與長者。無障礙動線、輪椅與嬰兒車通行、各場適合年齡仍需確認；請於到訪前聯繫。<a href={sitePath("/faq/")}>查看常見問題與費用說明</a>。</p>
  <dl className="public-info-grid">
    <div><dt>已開放</dt><dd>到站參觀與休息。{bikeServices.opening}。</dd><dd><a href={sitePath('/library/')}>查看稻站書架與借閱方式</a></dd></div>
    <div><dt>須預約</dt><dd>固定開放時段以外的到訪。風土米食依活動公告或預約合作安排。</dd><dd><a href={sitePath('/booking/')}>線上借場地</a></dd></div>
    <div><dt>開放狀態待確認</dt><dd>{bikeServices.facilities}請在到訪前透過<a href="https://www.instagram.com/rinan.commons/">稻站官方 Instagram</a>確認，也可寫信至 <a href={"mailto:"+publicFacts.email}>{publicFacts.email}</a>。</dd></div>
  </dl>
</section>
<section className="editorial-section nearby-section"><div className="section-mast"><p className="kicker">AROUND RINAN / 往地方裡走</p><span>周邊地點</span></div><p><a href={sitePath("/guide/#half-day")}>日南車站周邊半日走讀建議</a> ・ <a href={sitePath("/guide/#cycling")}>十條日南單車路線</a></p><div className="nearby-list">{places.map((place,index)=>{const mapped=mapPlaceForName(place.name);return <div className="nearby-place" key={place.id}><a href={placeMapUrl(place)} target="_blank" rel="noreferrer"><span>0{index+1}</span><strong>{place.name}</strong><span>導航 ↗</span></a>{mapped&&<a className="map-place-link" href={mapPlaceHref(mapped.id)}>在九里地圖看地點與故事 →</a>}</div>;})}</div></section><SiteFooter note="集合地點以各活動報名確認信為準。"/></main>}
