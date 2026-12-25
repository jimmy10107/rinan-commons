// Visual decision dashboard: aggregate-only, no simulated values or raw visitor IDs.
import { renderBehaviorChart, escapeBehavior } from './behavior-view.js';
import { sourceAvailable } from './first-party.js';

const esc=escapeBehavior;
const nf=new Intl.NumberFormat('zh-TW',{maximumFractionDigits:1});
const numeric=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:null;
const fmt=v=>v===null?'—':nf.format(v);
const complete=report=>sourceAvailable(report)&&!report.truncated;
const sum=(report,key)=>{
 if(!complete(report)||!report.rows?.length||report.rows.some(row=>numeric(row[key])===null))return null;
 return report.rows.reduce((s,row)=>s+row[key],0);
};
const pageTitles={
 '/':'稻站首頁','/maps/':'九里互動地圖','/explore/':'探索日南','/visit/':'交通與到訪',
 '/books/':'線上書架','/plants/':'植物形態室','/stories/':'地方文史','/passport/':'走傱護照',
 '/motion2026/':'走傱日南活動','/motion2026/market/':'走傱市集','/about/':'關於稻站',
 '/walk/2026/':'走讀日南','/exhibition/to-and-from/':'線上展覽','/rinan-game/':'互動遊戲',
 '/rinan-talk/':'地方簡報',
};
export function readablePage(path){
 if(typeof path!=='string')return '未知頁面';
 if(pageTitles[path])return pageTitles[path];
 if(/^\/stories\/[a-z0-9-]{1,80}\/$/.test(path))return '人物與地方故事 · '+path.split('/')[2];
 return path;
}
const groups={
 map:'互動地圖與 GIS',book:'書籍與閱讀',plant:'植物形態室',quiz:'走傱互動',
 game:'互動遊戲',event:'活動資訊',talk:'地方簡報',wall:'數位互動牆'
};
function describe(report){
 if(!report)return '尚未取得';
 return report.truncated?'部分結果（超過查詢上限）':report.state;
}
function empty(report,name){
 return '<p class="fp-v-empty" role="status">'+esc(name)+'：'+
   (report?.truncated?'本次結果超過查詢上限，請縮短期間查看完整圖表。':sourceAvailable(report)?'目前沒有符合期間的事件。':'資料來源暫不可用（'+describe(report)+'）。')+'</p>';
}
function barItems(items,{unit='次',maxItems=6}={}){
 const list=items.filter(x=>numeric(x.count)!==null).sort((a,b)=>b.count-a.count).slice(0,maxItems);
 if(!list.length)return '';
 const max=Math.max(1,...list.map(x=>x.count));
 return '<ol class="fp-v-bars">'+list.map(x=>{
  const pct=Math.min(100,x.count/max*100);
  return '<li><div class="fp-v-bar-head"><span>'+esc(x.label)+'</span><strong>'+fmt(x.count)+' <small>'+esc(unit)+'</small></strong></div>'+
    '<div class="fp-v-track" role="meter" aria-valuemin="0" aria-valuemax="'+max+'" aria-valuenow="'+x.count+'" aria-label="'+esc(x.label)+'"><span style="width:'+pct.toFixed(2)+'%"></span></div></li>';
 }).join('')+'</ol>';
}
function panel(title,description,body,href){
 return '<section class="fp-v-panel"><div class="fp-v-panel-head"><div><h2>'+esc(title)+'</h2><p>'+esc(description)+'</p></div>'+
 (href?'<a class="fp-v-details" href="'+esc(href)+'">詳細分析</a>':'')+'</div>'+body+'</section>';
}
function timeline(report,filter){
 if(!complete(report)||!report.rows.length)return empty(report,'瀏覽趨勢');
 const values=new Map(report.rows.map(r=>[r.day,numeric(r.views)]));
 const dates=[];
 for(let date=filter.from;date<=filter.to&&dates.length<31;){
  dates.push(date);date=new Date(Date.parse(date)+86400000).toISOString().slice(0,10);
 }
 const max=Math.max(1,...[...values.values()].filter(v=>v!==null));
 const bars=dates.map((day,index)=>{
  const value=values.get(day);
  const pct=value==null?0:Math.round(value/max*100);
  const tick=dates.length<=10||index===0||index===dates.length-1||index%Math.ceil(dates.length/6)===0?day.slice(5):'';
  return '<div class="fp-v-tick" title="'+esc(day)+'：'+(value==null?'未收到資料':fmt(value)+' 次')+'">'+
   '<div class="fp-v-column"><span class="'+(value==null?'fp-v-missing':'')+'" style="height:'+(value==null?'4':Math.max(4,pct))+'%"></span></div>'+
   '<small>'+esc(tick)+'</small></div>';
 });
 return '<div class="fp-v-timeline" role="img" aria-label="每日頁面瀏覽柱狀趨勢；缺值以淡色表示">'+bars.join('')+'</div>'+
  '<p class="fp-v-foot">依臺灣日期；缺值不是零。完整數值請查看每日趨勢。</p>';
}
function funnels(report){
 if(!sourceAvailable(report)||!report.rows.length)return empty(report,'行為流程');
 const names={map:'九里地圖',books:'線上書架',plants:'植物形態室'};
 const stepsMap=new Map();
 for(const row of report.rows){
  if(!stepsMap.has(row.funnel))stepsMap.set(row.funnel,[]);
  stepsMap.get(row.funnel).push(row);
 }
 return '<div class="fp-v-funnels">'+[...stepsMap].map(([id,rows])=>{
  rows.sort((a,b)=>a.step_order-b.step_order);
  const first=numeric(rows[0]?.sessions);
  return '<article><h3>'+esc(names[id]||id)+'</h3><div class="fp-v-funnel-steps">'+rows.map((row,i)=>{
   const value=numeric(row.sessions),rate=first>0&&value!==null?Math.min(100,value/first*100):null;
   return '<div class="fp-v-funnel-step"><div class="fp-v-bar-head"><span>'+esc(row.step)+'</span>'+
    '<strong>'+(value===null?'—':fmt(value)+' <small>工作階段</small>')+(rate===null?'':' · '+fmt(rate)+'%')+'</strong></div>'+
    (rate===null?'<div class="fp-v-track fp-v-track-empty"></div>':'<div class="fp-v-track"><span style="width:'+Math.max(0,rate).toFixed(2)+'%"></span></div>')+
    (i===0?'<small>基準步驟</small>':'')+'</div>';
  }).join('')+'</div></article>';
 }).join('')+'</div><p class="fp-v-foot">同一日、同一短期工作階段依序計算。點擊借閱入口不代表借閱成功；工作階段不等於人數。</p>';
}
export const overviewSections=['trend','pages','features','funnels'];
export function renderVisualOverview(reports,filter){
 const trend=reports.trend,pages=reports.pages,features=reports.features,funnel=reports.funnels;
 const href=section=>'/behavior?'+new URLSearchParams({...(filter.site?{site:filter.site}:{}),from:filter.from,to:filter.to,section,compare:filter.compare?'1':'0'}).toString();
 const incomplete=overviewSections.filter(section=>!complete(reports[section]));
 const views=sum(trend,'views'),clicks=sum(trend,'clicks'),sessions=sum(trend,'sessions');
 const featureInteractions=sum(features,'interactions'),visible=sum(trend,'visible_ms');
 const perView=views>0&&visible!==null?Math.round(visible/1000/views):null;
 const kpis=[
  ['頁面瀏覽',views,'次','已接收的 page_view'],
  ['功能互動',featureInteractions,'次','固定功能事件及公開控制項變更'],
  ['短期工作階段（日合計）',sessions,'個','不是不重複使用者人數'],
  ['平均可見時間／瀏覽',perView,'秒','可見停留毫秒 ÷ 已接收頁面瀏覽'],
 ];
 let warning='';
 if(incomplete.length)warning='<p class="fp-v-caution" role="status">部分來源沒有完整結果：'+incomplete.map(s=>esc(s)).join('、')+'。缺值不以零補入，也不使用模擬數據。</p>';
 const cards='<div class="fp-v-kpi-grid">'+kpis.map(([name,value,unit,note])=>'<article class="fp-v-kpi"><p>'+esc(name)+'</p><strong>'+fmt(value)+(value===null?'':'<span> '+unit+'</span>')+'</strong><small>'+esc(note)+'</small></article>').join('')+'</div>';
 const pagesList=complete(pages)?barItems(pages.rows.map(r=>({label:readablePage(r.page),count:r.views})),{maxItems:7}):'';
 const groupCounts=new Map();
 if(complete(features))for(const row of features.rows){
  const name=String(row.action||'').split('_')[0],label=groups[name]||(row.action?.startsWith('control_change_')?'公開操作控制項':'其他功能');
  if(numeric(row.interactions)!==null)groupCounts.set(label,(groupCounts.get(label)||0)+row.interactions);
 }
 const featuresList=complete(features)?barItems([...groupCounts].map(([label,count])=>({label,count})),{maxItems:7}):'';
 const subpanels='<div class="fp-v-columns">'+
  panel('熱門頁面','以已收到的頁面瀏覽次數排序',pagesList||empty(pages,'頁面熱度'),href('pages'))+
  panel('功能使用分布','僅統計實際有埋點的功能事件',featuresList||empty(features,'功能互動'),href('features'))+
  '</div>';
 return '<div class="fp-v-overview" data-overview="true">'+
  '<div class="fp-v-title"><div><p class="fp-v-eyebrow">RINAN DIGITAL INTELLIGENCE</p><h2>Rinan Behavioral Analytics</h2><p>日南稻站｜使用者行為分析總覽</p></div><span class="fp-v-source">真實事件彙總</span></div>'+
  warning+cards+
  panel('網站瀏覽趨勢','追蹤日期 '+filter.from+' 至 '+filter.to,timeline(trend,filter),href('trend'))+
  subpanels+panel('使用流程漏斗','地圖、書架、植物互動的實際操作步驟',funnels(funnel),href('funnels'))+
  '<p class="fp-v-foot">「真實事件」表示由正式收集服務回傳的事件，不等於涵蓋所有訪客。頁面與功能屬不同口徑，請勿直接相加。</p></div>';
}
