import { PublicGraph } from '../seo';
import type {Metadata} from 'next';
import {SiteHeader,SiteFooter} from '../site-shell';
import {sitePath} from '../site-path';
import PlantExplorer from './plant-explorer';
import './plants.css';

export const metadata:Metadata={title:'日南植物形態室',description:'從芋葉的細脈到稻穗的低垂，近看木麻黃、水稻、芋頭、臺灣欒樹、甜根子草與構樹的三維模型，探索生長與季節變化。',alternates:{canonical:'https://www.rinancommons.com/plants'},openGraph:{title:'日南植物形態室｜日南稻站',description:'從日南的田、海風與河床，靠近一株植物。',images:[{url:'https://www.rinancommons.com/plants/previews/taro-960.webp',width:960,height:960,alt:'芋頭三維模型的葉面特寫'}]}};
export default function PlantsPage(){return <div className="commons-site plants-page" id="top">
  <SiteHeader active="plants"/><PublicGraph path="/plants" name="日南植物形態室" description={metadata.description as string} type="WebPage"/>
  <main id="content">
    <div className="plant-intro"><h1>日南植物形態室</h1><p>選一株植物，旋轉、放大，近看日南的植物。</p></div>
    <PlantExplorer/>
    <section className="plant-reading" aria-label="相關展覽"><a className="underlined-link" href={sitePath('/exhibition/to-and-from/')}>走進《往・返》展覽 ↗</a></section>
  </main><SiteFooter note="在葉與穗之間，慢慢認識日南。"/>
</div>}
