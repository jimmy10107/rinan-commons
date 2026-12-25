import type {Metadata} from 'next';
import {SiteHeader,SiteFooter} from '../site-shell';
import {MapExplorer} from '../map-explorer';
import {PublicGraph,publicMetadata} from '../seo';
import {sitePath} from '../site-path';
const summary='把日南稻站的故事、地方據點與活動場域放回九里地圖。看故事、找地點、選路線，從地圖繼續閱讀或開啟導航前往。';
export const metadata:Metadata=publicMetadata('/explore','臺中大甲日南九里互動地圖',summary);
export default function ExplorePage(){return <main className="commons-page map-page" id="top"><PublicGraph path="/explore" name="日南九里互動地圖" description={summary}/><SiteHeader active="explore"/><section className="editorial-section rinan-map-section" id="content"><MapExplorer primary/><p>從日南車站、九張犁聚落、日南冷泉到周邊店家，在地圖查看地方故事與導航。若地圖無法載入，可以先閱讀 <a href={sitePath("/stories/")}>地方筆記</a> 或 <a href={sitePath("/visit/")}>到訪資訊</a>。</p><p><a href={sitePath("/guide/")}>日南半日走讀與十條單車路線</a> ・ <a href={sitePath("/research/")}>Rinan GeoLab 地方研究成果導讀</a></p><p className="source-note">里界與統計沿用提供的 2021 年地圖資料。</p><a className="solid-link" href={sitePath('/visit/')}>到訪導航與交通方式 ↗</a></section><SiteFooter note="從稻站出發，慢慢認識日南。"/></main>;}
