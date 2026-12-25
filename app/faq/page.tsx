import { SiteHeader,SiteFooter } from '../site-shell';
import { PublicGraph,publicMetadata } from '../seo';
import { sitePath } from '../site-path';
import { publicFacts } from '../public-facts';
import '../discovery.css';
const questions=[
 {q:'日南稻站是什麼地方？',a:'日南稻站是臺中大甲日南車站旁的地方文化據點，前身是守護鐵路橋梁的營房。現在可以來看展、讀地方故事、借書、參加交流，也可以借場地。',url:'/about/',label:'認識稻站'},
 {q:'什麼時候開放？需要預約嗎？',a:'每週一、週三 14:00–22:00 可以直接來，其他時間請先預約。臨時異動會公告在 Facebook 和 Instagram。',url:'/visit/',label:'查看開放與交通'},
 {q:'怎麼搭火車來？',a:'搭臺鐵海線區間車到日南站。搭自強號或莒光號的人，可依班次在大甲、苑裡或竹南換車。導航請輸入「臺中市大甲區孟春里中山路二段 6 號」，這和車站的地址不同。海線班次較少，出門前請先查回程末班車。',url:'/visit/',label:'到訪交通與導航'},
 {q:'可以借場地嗎？能坐多少人？',a:'可以。室內平常坐 30–45 人，加租椅子最多約 100 人，戶外約 60 人。每天 9:00–22:00 可借，最少 1 小時，請在 2 天前至 120 天內線上申請。收到確認信才算借到，費用依活動內容個別回覆。',url:'/booking/sop/',label:'場地規格與申請辦法'},
 {q:'到稻站可以看什麼、做什麼？',a:'可認識開館展《往・返》，展覽包含日南地下道攝影、九里地圖、三位在地人物的紀錄片和地方文史展板。也可以加入會員借書，一般借期 14 天。實體展覽開放狀況請先確認。',url:'/exhibition/to-and-from/',label:'閱讀策展內容'},
 {q:'日南稻站要門票嗎？',a:'冬季週三系列活動已公告免費參加。一般參觀及展覽的費用尚無統一公開說明，請於到訪前向稻站確認；場租依活動內容個別回覆。',url:'/activities/',label:'查看免費冬季活動'},
 {q:'適合親子或需要無障礙協助的人到訪嗎？',a:'歡迎親子到訪。廁所、飲水、充電及淋浴開放狀態、無障礙動線與活動適齡資訊請先向值班人員確認。尚未確認的設施不視為已可使用。',url:'/visit/#services',label:'服務與開放狀態'},
 {q:'日南車站下車走多久？',a:'稻站在車站旁，但地址不同。實地步行時間尚未確認；請使用官網交通頁的兩處導航，依當日通行狀況安排時間。',url:'/guide/#station',label:'從車站走到稻站'},
] as const;
const summary='日南稻站常見問題：開放時間、預約、日南車站交通、場地容量、費用、展覽、借書、親子與無障礙服務。';
export const metadata=publicMetadata('/faq','常見問題｜交通、開放、場租、展覽及費用',summary);
export default function FAQPage(){const faq={'@context':'https://schema.org','@type':'FAQPage','@id':'https://www.rinancommons.com/faq#faq',mainEntity:questions.map(({q,a})=>({'@type':'Question',name:q,acceptedAnswer:{'@type':'Answer',text:a}}))};return <main className="commons-page" id="top"><SiteHeader active="faq"/><PublicGraph path="/faq" name="日南稻站常見問題" description={summary}/><script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(faq).replace(/</g,'\\u003c')}}/><div className="rc-wrap" id="content"><header className="rc-title"><h1>常見問題</h1><p>來稻站之前，先找你需要的資訊。</p></header><section className="rc-section rc-faq">{questions.map(({q,a,url,label},i)=><article key={q} id={'question-'+(i+1)}><h2>{q}</h2><p>{a}</p><a className="rc-more" data-rinan-control="faq-next" href={sitePath(url)}>{label} →</a></article>)}</section><section className="rc-panel"><h2>找不到答案？</h2><p>直接寫信給稻站：<a href={'mailto:'+publicFacts.email}>{publicFacts.email}</a>，或看 <a href={publicFacts.instagram}>Instagram</a>、<a href={publicFacts.facebook}>Facebook</a> 公告。</p></section></div><SiteFooter note="在往返之間，認識日南。"/></main>}
