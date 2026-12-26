import { SiteHeader,SiteFooter } from '../site-shell';
import { PublicGraph,publicMetadata } from '../seo';
import { sitePath } from '../site-path';
import { publicFacts } from '../public-facts';
import './faq.css';
// short 是用分類色呈現的答案，more 補一兩句必要條件；兩者合起來也是給搜尋引擎的答案。
// n 保留改版前的題號，既有的 #question-N 連結不會失效。
const stops=[
 {id:'open',name:'開放',items:[
  {n:2,q:'什麼時候開放？',short:'週一、週三 14:00–22:00',more:'可以直接來，其他時間請先預約。臨時異動看 Facebook 和 Instagram。',url:'/visit/',label:'開放資訊'},
  {n:6,q:'要門票嗎？',short:'冬季週三活動免費',more:'一般參觀和展覽的費用，來之前請先問稻站。',url:'/activities/',label:'看冬季活動'},
 ]},
 {id:'train',name:'交通',items:[
  {n:3,q:'怎麼搭火車來？',short:'搭區間車到日南站',more:'導航請輸入「臺中市大甲區孟春里中山路二段\u00a06\u00a0號」。班次較少，先查好回程末班車。',url:'/visit/',label:'轉乘與導航'},
  {n:8,q:'下車要走多久？',short:'稻站就在車站旁',more:'兩處地址不同，請跟著稻站的導航走。步行時間還沒有實測。',url:'/visit/',label:'開啟交通頁'},
 ]},
 {id:'see',name:'看展',items:[
  {n:1,q:'稻站是什麼地方？',short:'舊守橋營房裡的地方文化據點',more:'可以看展、借書、聽故事，也可以借場地。',url:'/about/',label:'認識稻站'},
  {n:5,q:'可以看什麼、做什麼？',short:'看《往・返》，借一本書',more:'展覽開放狀況請先確認。加入會員就能借書，一般借期 14 天。',url:'/exhibition/to-and-from/',label:'看展覽內容'},
 ]},
 {id:'borrow',name:'場地',items:[
  {n:4,q:'場地能坐多少人？',short:'室內 30–45 人，戶外約 60 人',more:'室內加租椅子最多約 100 人。至少 2 天前線上申請，收到確認信才算借到，費用個別回覆。',url:'/booking/sop/',label:'場地規格與申請'},
  {n:7,q:'適合親子或行動不便的人嗎？',short:'歡迎親子一起來',more:'廁所、飲水、充電、淋浴和無障礙動線，來之前請先向稻站確認。',url:'/visit/#services',label:'設施開放狀態'},
 ]},
] as const;
const questions=stops.flatMap(stop=>[...stop.items]).sort((a,b)=>a.n-b.n);
const pictures={
 open:<><path className="t" d="M18 80V34L66 10l48 24v46z"/><path d="M8 80h116M18 80V34L66 10l48 24v46"/><path d="M52 80V48h28v32M66 48v32"/><circle cx="66" cy="31" r="7"/><path d="M66 27v4l3 2M28 50h14v14H28zM90 50h14v14H90z"/></>,
 train:<><rect className="t" x="10" y="18" width="106" height="46" rx="9"/><path d="M10 48h106M22 28h16v12H22zM46 28h16v12H46zM70 28h16v12H70zM96 26h12v38H96z"/><circle cx="32" cy="68" r="6"/><circle cx="50" cy="68" r="6"/><circle cx="80" cy="68" r="6"/><path d="M4 80h124"/></>,
 see:<><path className="t" d="M12 14h64v46H12z"/><path d="M12 14h64v46H12zM12 50l18-18 14 14 10-9 22 20"/><circle className="f" cx="60" cy="27" r="4"/><path className="t" d="M90 32h30v40H90z"/><path d="M90 32h30v40H90zM97 42h16M97 50h16M97 58h9M8 80h116"/></>,
 borrow:<><path className="t" d="M34 40h64v9H34z"/><path d="M34 40h64v9H34zM42 49v31M90 49v31M12 32v48M12 58h16v22M120 32v48M120 58h-16v22M4 80h124"/><path d="M52 40V28h28v12M58 28v-6h16v6"/></>,
} as const;
const summary='日南稻站常見問題：開放時間、預約、日南車站交通、場地容量、費用、展覽、借書、親子與無障礙服務。';
export const metadata=publicMetadata('/faq','常見問題｜交通、開放、場租、展覽及費用',summary);
export default function FAQPage(){const faq={'@context':'https://schema.org','@type':'FAQPage','@id':'https://www.rinancommons.com/faq#faq',mainEntity:questions.map(({q,short,more})=>({'@type':'Question',name:q,acceptedAnswer:{'@type':'Answer',text:short+'。'+more}}))};return <main className="commons-page" id="top"><SiteHeader active="faq"/><PublicGraph path="/faq" name="日南稻站常見問題" description={summary}/><script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(faq).replace(/</g,'\\u003c')}}/><div className="faq-page" id="content"><h1>常見問題</h1>
<ol className="faq-line">{stops.map(({id,name,items})=><li key={id} className={'faq-stop faq-'+id}><div className="faq-sign"><h2>{name}</h2><svg viewBox="0 0 132 88" aria-hidden="true">{pictures[id]}</svg></div><div className="faq-pair">{items.map(({n,q,short,more,url,label})=><article className="faq-item" key={n} id={'question-'+n}><h3>{q}</h3><p className="faq-short">{short}</p><p className="faq-more">{more}</p><a data-rinan-control="faq-next" href={sitePath(url)}>{label}</a></article>)}</div></li>)}</ol>
<section className="faq-ask"><h2>還有問題？</h2><a href={'mailto:'+publicFacts.email}>{publicFacts.email}</a><a href={publicFacts.instagram}>Instagram</a><a href={publicFacts.facebook}>Facebook</a></section></div><SiteFooter note="在往返之間，認識日南。"/></main>}
