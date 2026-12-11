// Cloudflare aggregate analytics. Configuration is server-only; no tokens in source or logs.
const endpoint='https://api.cloudflare.com/client/v4/graphql';
const idPattern=/^[a-f0-9]{32}$/i;
const dbPattern=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const workerPattern=/^[a-zA-Z0-9_-]{1,64}$/;
const datePattern=/^\d{4}-\d{2}-\d{2}$/;
function validDate(v){return typeof v==='string'&&datePattern.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;}
export function taiwanDay(date){
  if(!validDate(date))throw new Error('invalid_date');
  const start=Date.parse(date+'T00:00:00+08:00');
  return {start:new Date(start).toISOString(),end:new Date(start+864e5).toISOString()};
}
export function classifyGraphql(body,status){
  if(status===401||status===403)return '授權失敗';
  if(status===429)return '查詢頻率受限';
  if(status!==200)return '查詢失敗';
  if(Array.isArray(body?.errors)&&body.errors.length){
    const messages=body.errors.map(x=>String(x?.message??'')).join(' ');
    if(/does not have access to the path|not enabled|not available/i.test(messages))return '方案或資料集不可用';
    if(/unauthorized|not authorized|permission|forbidden/i.test(messages))return '授權失敗';
    if(/rate limit/i.test(messages))return '查詢頻率受限';
    return '查詢失敗';
  }
  return body?.data?.viewer?'已回傳':'查詢失敗';
}
const queries={
  http:'query ZoneDay($zoneTag:string!,$start:Time!,$end:Time!){viewer{zones(filter:{zoneTag:$zoneTag}){httpRequestsAdaptiveGroups(limit:1,filter:{datetime_geq:$start,datetime_lt:$end,requestSource:"eyeball"}){count sum{edgeResponseBytes visits} avg{sampleInterval}}}}}',
  workers:'query WorkerDay($accountTag:string!,$scriptName:string!,$start:Time!,$end:Time!){viewer{accounts(filter:{accountTag:$accountTag}){workersInvocationsAdaptive(limit:1,filter:{scriptName:$scriptName,datetime_geq:$start,datetime_lt:$end}){sum{requests errors} quantiles{cpuTimeP50 cpuTimeP99}}}}}',
  // Date buckets are UTC. They must not be joined to a Taiwan complete-day total.
  d1:'query D1Day($accountTag:string!,$databaseId:string!,$date:Date!){viewer{accounts(filter:{accountTag:$accountTag}){d1AnalyticsAdaptiveGroups(limit:1,filter:{databaseId:$databaseId,date_geq:$date,date_leq:$date}){sum{readQueries writeQueries rowsRead rowsWritten} quantiles{queryBatchTimeMsP90}}}}}'
};
const number=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:null;
const describe=(name,state,period,values=[])=>({name,state,period,values});
export function cloudflareSource(env,fetcher=fetch){
  let cache=new Map();
  async function one(name,kind,vars,scope,node,period,fields){
    const key=JSON.stringify([kind,vars]);const hit=cache.get(key);if(hit&&Date.now()-hit.at<120000)return hit.value;
    try{
      const r=await fetcher(endpoint,{method:'POST',headers:{Authorization:'Bearer '+env.CLOUDFLARE_ANALYTICS_TOKEN,'Content-Type':'application/json'},body:JSON.stringify({query:queries[kind],variables:vars}),signal:AbortSignal.timeout(8000),cache:'no-store'});
      let body;try{body=await r.json();}catch{}
      const state=classifyGraphql(body,r.status);
      if(state!=='已回傳')return describe(name,state,period);
      const group=body.data.viewer[scope];
      const series=Array.isArray(group)&&group.length===1?group[0]?.[node]:null;
      if(!Array.isArray(series))return describe(name,'未核實資源',period);
      if(!series.length)return describe(name,'期間無回傳',period);
      if(series.length!==1)return describe(name,'回傳範圍異常',period);
      const values=fields.map(([label,unit,get])=>[label,number(get(series[0])),unit]);
      const value=describe(name,values.some(r=>r[1]!==null)?'已取得':'期間無數值',period,values);
      if(cache.size>=48)cache.clear();
      cache.set(key,{at:Date.now(),value});return value;
    }catch{return describe(name,'查詢失敗',period);}
  }
  return async date=>{
    const {start,end}=taiwanDay(date);
    const tz=date+'（臺灣完整日）',utc=date+'（UTC 日桶，不與臺灣完整日混算）';
    const account=env.CLOUDFLARE_ACCOUNT_ID,zone=env.CLOUDFLARE_ZONE_ID;
    const script=env.CLOUDFLARE_WORKER_NAME,db=env.CLOUDFLARE_D1_DATABASE_ID;
    const enabled=env.VERCEL_ENV==='production'&&Boolean(env.CLOUDFLARE_ANALYTICS_TOKEN);
    const pending=(name,period)=>describe(name,'未設定唯讀授權或資源',period);
    return Promise.all([
      enabled&&idPattern.test(zone||'')?one('Cloudflare Zone','http',{zoneTag:zone,start,end},'zones','httpRequestsAdaptiveGroups',tz,[['邊緣請求','次',x=>x.count],['傳輸量','bytes',x=>x.sum?.edgeResponseBytes],['Visits（非 GA4 工作階段）','次',x=>x.sum?.visits],['平均取樣間隔','倍',x=>x.avg?.sampleInterval]]):pending('Cloudflare Zone',tz),
      enabled&&idPattern.test(account||'')&&workerPattern.test(script||'')?one('Cloudflare Workers','workers',{accountTag:account,scriptName:script,start,end},'accounts','workersInvocationsAdaptive',tz,[['請求','次',x=>x.sum?.requests],['錯誤','次',x=>x.sum?.errors],['CPU P50（API 原值）','API 原單位',x=>x.quantiles?.cpuTimeP50],['CPU P99（API 原值）','API 原單位',x=>x.quantiles?.cpuTimeP99]]):pending('Cloudflare Workers',tz),
      enabled&&idPattern.test(account||'')&&dbPattern.test(db||'')?one('Cloudflare D1','d1',{accountTag:account,databaseId:db,date},'accounts','d1AnalyticsAdaptiveGroups',utc,[['讀取查詢','次',x=>x.sum?.readQueries],['寫入查詢','次',x=>x.sum?.writeQueries],['掃描資料列','列',x=>x.sum?.rowsRead],['寫入資料列','列',x=>x.sum?.rowsWritten],['SQL 查詢 P90','ms',x=>x.quantiles?.queryBatchTimeMsP90]]):pending('Cloudflare D1',utc)
    ]);
  };
}
