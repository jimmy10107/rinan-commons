// Aggregate-only D1 reader. Never expose credentials, sessions or individual event rows.
const specs={
 pages:['analytics_page_daily','page, sum(page_views) views, sum(clicks) clicks, sum(visible_ms) visible_ms','page','views DESC'],
 heat:['analytics_heat_daily','page, viewport, grid_x, grid_y, sum(clicks) clicks','page, viewport, grid_x, grid_y','clicks DESC'],
 features:['analytics_feature_daily','page, action, target, sum(interactions) interactions','page, action, target','interactions DESC'],
 performance:['analytics_performance_daily','page, load_band, sum(observations) observations','page, load_band','observations DESC'],
 viewport:['analytics_viewport_daily','viewport, sum(observations) observations','viewport','observations DESC'],
 scroll:['analytics_scroll_daily','page, depth, sum(observations) observations','page, depth','page, depth'],
 transitions:['analytics_transition_daily','previous_page, page, sum(transitions) transitions','previous_page, page','transitions DESC']
};
export const sections=Object.keys(specs);
export function validRange(from,to){
 const valid=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 return valid(from)&&valid(to)&&Date.parse(to)>=Date.parse(from)&&Date.parse(to)-Date.parse(from)<=30*864e5;
}
export function firstPartySource(env,fetcher=fetch){
 const account=env.CLOUDFLARE_ACCOUNT_ID,db=env.FIRST_PARTY_D1_ID,token=env.FIRST_PARTY_D1_READ_TOKEN;
 return async(from,to,section)=>{
  if(!validRange(from,to)||!Object.hasOwn(specs,section))throw Error('invalid_filter');
  if(env.VERCEL_ENV!=='production'||!token||! /^[a-f0-9]{32}$/i.test(account||'')||! /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(db||''))return {state:'未設定唯讀來源',rows:[]};
  const [view,select,group,order]=specs[section];
  const sql='SELECT '+select+' FROM '+view+' WHERE day BETWEEN ? AND ? AND site = ? GROUP BY '+group+' ORDER BY '+order+' LIMIT 501';
  try{
   const r=await fetcher('https://api.cloudflare.com/client/v4/accounts/'+account+'/d1/database/'+db+'/query',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({sql,params:[from,to,'www.rinancommons.com']}),signal:AbortSignal.timeout(8000),cache:'no-store'});
   if(!r.ok)return {state:r.status===401||r.status===403?'授權失敗':'查詢失敗',rows:[]};
   const b=await r.json(),result=b.result?.[0];
   if(!b.success||!result?.success||!Array.isArray(result.results))return {state:'查詢失敗',rows:[]};
   const rows=result.results;
   return {state:rows.length?'已取得':'期間無回傳事件',rows:rows.slice(0,500),truncated:rows.length>500};
  }catch{return {state:'查詢逾時或失敗',rows:[]};}
 };
}
