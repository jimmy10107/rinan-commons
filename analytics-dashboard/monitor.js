// Authorized aggregate report views, not raw events. No embedded private data.
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
const txt=v=>typeof v==='string'?v.slice(0,500):'';
const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const fmt=v=>num(v)?new Intl.NumberFormat('zh-TW',{maximumFractionDigits:2}).format(v):'—';
const defs=[
 ['daily',"'流量日報'!A5:E",['臺灣日期','頁面瀏覽','工作階段','互動工作階段','互動秒數'],[1,2,3,4],r=>date(r[0])],
 ['pages',"'頁面排行'!A5:D",['頁面路徑','頁面瀏覽','互動秒數','互動秒／瀏覽'],[1,2,3],r=>typeof r[0]==='string'&&/^\/[^?#\r\n]*$/.test(r[0])],
 ['events',"'互動事件'!A5:C",['主機','GA4 事件','事件次數'],[2],r=>['www.rinancommons.com','rinancommons.com','links.rinancommons.com'].includes(r[0])&&typeof r[1]==='string'&&/^[a-zA-Z0-9_]{1,100}$/.test(r[1])],
 ['devices',"'來源裝置'!A5:D",['工作階段管道','裝置','工作階段','互動工作階段'],[2,3],r=>typeof r[0]==='string'&&typeof r[1]==='string'],
 ['meta',"'Meta 日報'!A5:E",['臺灣日期 YYYY-MM-DD','Meta 事件','次數','來源','備註'],[2],r=>date(r[0])&&typeof r[1]==='string'&&r[3]==='事件管理工具'],
];
export const monitorReportRanges=[...defs.map(d=>d[1]),"'更新狀態'!A4:B16"];
export function parseMonitorReports(payload){
 const ranges=payload?.valueRanges;
 if(!Array.isArray(ranges)||ranges.length!==monitorReportRanges.length)return null;
 const reports={};
 for(let i=0;i<defs.length;i++){
  const [key,,headers,numeric,check]=defs[i],values=ranges[i]?.values;
  if(!Array.isArray(values)||!headers.every((h,j)=>values[0]?.[j]===h)){reports[key]=null;continue;}
  const rows=values.slice(1).filter(Array.isArray).filter(check).filter(r=>numeric.every(j=>r[j]==null||r[j]===''||num(r[j]))).map(r=>headers.map((_,j)=>numeric.includes(j)?(num(r[j])?r[j]:null):txt(r[j])));
  reports[key]={headers,rows};
 }
 const status=ranges.at(-1)?.values;
 const period=Array.isArray(status)?status.find(r=>Array.isArray(r)&&r[0]==='GA4 期間')?.[1]:null;
 const m=typeof period==='string'?period.match(/^(\d{4}-\d{2}-\d{2})\s*至\s*(\d{4}-\d{2}-\d{2})$/):null;
 reports.period=m&&date(m[1])&&date(m[2])&&m[1]<=m[2]?m[1]+' 至 '+m[2]:null;
 return reports;
}
export function latestArchive(feed,source){
 const groups=new Map();
 for(const r of feed?.rows||[]){
  if(r[1]!=='區間彙總'||r[2]!==source||!date(r[0]))continue;
  const parts=String(r[3]??'').split('｜');
  const period=source==='連結後台'&&parts.length>=2?parts.at(-1):source==='Cloudflare'&&parts[0]==='Zone rinancommons.com'&&parts.length===3?parts[1]:null;
  if(!period)continue;
  const key=r[0]+'｜'+period;
  if(!groups.has(key))groups.set(key,{anchor:r[0],period,rows:[]});
  groups.get(key).rows.push(r);
 }
 return [...groups.entries()].sort((a,b)=>b[0].localeCompare(a[0]))[0]?.[1]??null;
}
export function linkDaily(feed,dates){
 const lookup=new Map();
 for(const r of feed?.rows||[])if(r[1]==='完整日'&&r[2]==='連結後台'&&r[3]==='links.rinancommons.com'&&num(r[5]))lookup.set(r[0]+'|'+r[4],r[5]);
 return [['link-visits','連結頁到訪','green'],['link-clicks','按鈕點擊','teal']].map(([id,label,color])=>{
  const series=dates.map(d=>({date:d,value:lookup.get(d+'|'+label)??null})),observed=series.filter(p=>num(p.value));
  return {id,label,color,source:'連結後台',unit:'次',series,value:observed.length?observed.reduce((s,p)=>s+p.value,0):null,observed:observed.length,expected:series.length};
 });
}
function stats(archive,source,metrics){
 return '<div class="rd-stat-grid">'+metrics.map(([label,metric,unit])=>{
  const r=archive?.rows.find(r=>r[4]===metric&&(source==='Cloudflare'?String(r[3]).endsWith('｜總覽'):String(r[3]).startsWith('links.rinancommons.com｜')));
  return '<div class="rd-stat"><span>'+esc(label)+'</span><strong>'+(String(r?.[7]).includes('約數')&&num(r?.[5])?'約 ':'')+fmt(r?.[5])+' <small>'+esc(r?.[6]||unit)+'</small></strong></div>';
 }).join('')+'</div>';
}
const panel=(title,body,id='')=>'<section class="ov-panel rd-panel"'+(id?' id="'+esc(id)+'"':'')+'><h2>'+esc(title)+'</h2>'+body+'</section>';
const details=(title,html)=>'<details class="ov-inline-details"><summary>'+esc(title)+'</summary>'+html+'</details>';
const empty='<p class="ov-empty-message">尚未取得可核實資料；不代表零。</p>';
const failed='<p class="ov-empty-message">本次讀取失敗，目前不能確認資料狀態。</p>';
export function renderMonitorSections({feed,dates,renderChart,table,metricColumns,unavailable=false}){
 const reports=feed?.reports,link=latestArchive(feed,'連結後台'),cf=latestArchive(feed,'Cloudflare');
 const report=(key,caption)=>{const r=reports?.[key];return !r?failed:r.rows.length?table(r.headers,r.rows,caption):empty;};
 const ranking=reports?.pages?.rows?.slice().sort((a,b)=>(b[1]??-1)-(a[1]??-1))??[];
 const pageView=ranking.length?table(reports.pages.headers,ranking.slice(0,8),'頁面排行前 8')+(ranking.length>8?details('全部頁面排行',report('pages','完整排行')):''):report('pages','頁面排行');
 const ga=panel('官網｜內容與互動','<p class="ov-panel-description">GA4 Data API 試算表報表 · '+esc(reports?.period??'報表期間未回傳')+'。固定報表區間，與上方完整日篩選分開；不是 BigQuery 逐筆事件。</p><div class="rd-columns"><div><h3>熱門頁面</h3>'+pageView+'</div><div><h3>互動事件</h3>'+report('events','GA4 互動事件')+'</div></div>'+details('官網日報與來源裝置',report('daily','官網逐日流量')+report('devices','流量來源與裝置'))+'<p class="ov-fineprint">工作階段不是唯一人數；瀏覽不等於完成借閱或實體到訪。</p><a class="ov-text-link" href="/events">逐筆事件與漏斗</a>','official-traffic');
 const linkBody='<p class="ov-panel-description">所選完整日的到訪與點擊；缺值不補零，當日未結算不入趨勢。</p>'+linkDaily(feed,dates).map(m=>renderChart(m,{unavailable})).join('')+'<h3>最近匯入的歷史報表</h3><p class="ov-panel-description">'+(link?esc(link.period)+' · 匯入日期 '+esc(link.anchor):'目前無可核實的歷史報表')+'。固定區間快照，不受上方日期篩選；非即時 API。</p>'+
 (link?stats(link,'連結後台',[['連結頁到訪','連結頁到訪','次'],['不重複訪客','不重複訪客','人'],['按鈕總點擊','按鈕總點擊','次'],['到站點擊率','到站點擊率','%'],['已濾掉的機器人','已濾掉的機器人','次']]):unavailable?failed:empty)+
 (link?details('各連結排行與流量維度',table(metricColumns,link.rows,'連結後台固定區間原始指標',{sources:true})):'')+
 '<p class="ov-fineprint">不同連結的不重複點擊不能加總為唯一訪客；與 GA4、Cloudflare 也不得直接相加。</p>';
 const cfBody='<p class="ov-panel-description">'+(cf?esc(cf.period)+' · 匯入日期 '+esc(cf.anchor):'尚無區間報表')+'。固定歷史快照，與下方 Cloudflare 即時聚合檢查分開。</p>'+
 (cf?stats(cf,'Cloudflare',[['HTTP 請求','Total requests','次'],['Visits','Total visits','次'],['傳輸','Total data transfer','MB'],['快取命中率','Cache hit rate','%'],['5xx 錯誤率','5xx error rate','%']]):unavailable?failed:empty)+
 (cf?details('HTTP 狀態、主機、快取與網路維度',table(metricColumns,cf.rows,'Cloudflare PDF 區間快照',{sources:true})):'')+
 '<p class="ov-fineprint">PDF 的 k 為約數；HTTP 請求不是網站訪客。各分類重疊，不能相加。</p>';
 const meta=panel('Meta｜事件管理工具','<p class="ov-panel-description">僅納入原工作簿明確標記事件管理工具的紀錄；不替代授權 API。</p>'+report('meta','Meta 日報'));
 return '<section class="rd-monitor" id="traffic" aria-label="訪客與導流"><div class="ov-section-heading"><div><p class="ov-section-kicker">行銷與使用者行為</p><h2>訪客、互動與導流</h2><p>官網、連結頁與原始報表在同一處，保留各自口徑。</p></div><a class="ov-text-link" href="/reports/export.xlsx">匯出原始區間報表</a></div>'+ga+panel('連結後台｜流量與導流',linkBody,'links')+meta+panel('Cloudflare｜歷史網域報表',cfBody,'network-history')+'</section>';
}
export function monitorReportSheets(feed,metricColumns){
 const make=(sheet,headers,rows)=>({sheet,headers,rows}),result=[];
 for(const [source,name] of [['連結後台','連結區間快照'],['Cloudflare','Cloudflare 區間快照']]){const a=latestArchive(feed,source);if(a)result.push(make(name,metricColumns,a.rows));}
 const daily=(feed?.rows||[]).filter(r=>r[2]==='連結後台'&&['完整日','未完整日'].includes(r[1])&&r[3]==='links.rinancommons.com');
 if(daily.length)result.push(make('連結歷史日別',metricColumns,daily));
 for(const [key,label] of Object.entries({daily:'GA4 日報',pages:'GA4 頁面排行',events:'GA4 互動事件',devices:'GA4 來源裝置',meta:'Meta 日報'})){const r=feed?.reports?.[key];if(r)result.push(make(label,r.headers,r.rows));}
 return [make('報表口徑',['資料','期間／狀態'],[['GA4 固定報表期間',feed?.reports?.period??'未取得'],['連結後台區間',latestArchive(feed,'連結後台')?.period??'未取得'],['Cloudflare PDF 區間',latestArchive(feed,'Cloudflare')?.period??'未取得'],['說明','原始區間報表獨立於首頁完整日與來源篩選；空白不代表零；平台與維度不可直接加總。']]),...result];
}
export function monitorNav(active=''){
 const items=[['overview','/','監控總覽'],['traffic','/#traffic','訪客與導流'],['events','/events','逐筆事件'],['behavior','/behavior','自主行為分析'],['network','/#network-history','網路監控'],['operations','/#operations','系統與資料庫'],['sources','/sources','來源健康'],['metrics','/#metrics','指標與匯出']];
 return '<nav class="rd-nav" aria-label="監控中心導覽">'+items.map(([id,href,label])=>'<a href="'+href+'"'+(active===id?' aria-current="page"':'')+'>'+label+'</a>').join('')+'</nav>';
}
