import { IdentityPoolClient } from 'google-auth-library';
import { getVercelOidcToken } from '@vercel/oidc';
import { withDeadline } from './source-timeout.js';

const provider = '//iam.googleapis.com/projects/64508055806/locations/global/workloadIdentityPools/website-dashboard/providers/vercel-production';
const serviceAccount = 'website-analytics-reader@rinan-commons-web-analytics.iam.gserviceaccount.com';
export const metricColumns = ['資料日期（台灣）','資料型態','來源','專案／範圍','指標','數值','單位','狀態','原始來源','口徑／備註'];
export const statusColumns = ['資料來源','狀態','本次完成','下一步／驗收條件','來源'];
const validDate = v => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) &&
  Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0,10) === v;
const cell = value => typeof value === 'string' ? value.slice(0,1500) : typeof value === 'number' && Number.isFinite(value) ? value : null;
export function parseIntegrationFeed(payload) {
  const [metrics, statuses] = payload?.valueRanges ?? [];
  if (!Array.isArray(metrics?.values) || !Array.isArray(statuses?.values)) throw new Error('integration_feed_schema');
  if (metricColumns.some((h,i)=>metrics.values[0]?.[i]!==h) || statusColumns.some((h,i)=>statuses.values[0]?.[i]!==h)) throw new Error('integration_feed_schema');
  const rows = new Map();
  for (const raw of metrics.values.slice(1)) {
    const row = metricColumns.map((_,i)=>cell(raw[i]));
    if (typeof row[0]==='number' && row[0]>0 && row[0]<100000) row[0]=new Date(Date.UTC(1899,11,30)+Math.floor(row[0])*864e5).toISOString().slice(0,10);
    if (!validDate(row[0]) || !row[1] || !row[2] || !row[3] || !row[4]) continue;
    row[5] = typeof row[5]==='number' && Number.isFinite(row[5]) ? row[5] : null;
    const key=JSON.stringify(row.slice(0,5));
    // Do not overwrite an observed number with a missing measurement.
    if (rows.has(key) && row[5]===null && rows.get(key)[5]!==null) continue;
    rows.set(key,row);
  }
  const state = statuses.values.slice(1).filter(row=>row[0]).map(row=>statusColumns.map((_,i)=>cell(row[i])));
  return { rows:[...rows.values()].sort((a,b)=>String(b[0]).localeCompare(String(a[0]))),state };
}
const metricKeys = [
  ['GA4','www.rinancommons.com','頁面瀏覽'],
  ['GA4','www.rinancommons.com','工作階段'],
  ['GitHub','rinan-commons/main','Commit（含合併）'],
  ['Vercel','官網','正式部署建立數'],
  ['Vercel','官網','READY 部署數'],
];
export function dailyMatrix(rows, filter) {
  const byDate=new Map();
  for (const row of rows) {
    if (row[1]!=='完整日'||row[0]<filter.from||row[0]>filter.to) continue;
    const idx=metricKeys.findIndex(key=>key.every((value,i)=>value===row[i+2]));
    if(idx<0) continue;
    if(!byDate.has(row[0])) byDate.set(row[0],Array(metricKeys.length).fill(null));
    byDate.get(row[0])[idx]=row[5];
  }
  return [...byDate.entries()].sort(([a],[b])=>b.localeCompare(a)).map(([date,vals])=>[date,...vals]);
}
export function integrationSource(env, fetcher=fetch, clientFactory=options=>new IdentityPoolClient(options), {timeoutMs=20000}={}) {
  const id=env.INTEGRATION_SHEET_ID;
  if (!/^[a-zA-Z0-9_-]{20,120}$/.test(id||'') || env.VERCEL_ENV!=='production') return async()=>{throw new Error('integration_not_configured');};
  // Use the existing production identity. No provider token or private spreadsheet identifier is exposed to the browser.
  const makeClient=()=>clientFactory({
    type:'external_account', audience:provider, subject_token_type:'urn:ietf:params:oauth:token-type:jwt',
    token_url:'https://sts.googleapis.com/v1/token',
    service_account_impersonation_url:'https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/'+serviceAccount+':generateAccessToken',
    scopes:['https://www.googleapis.com/auth/spreadsheets.readonly'],
    subject_token_supplier:{getSubjectToken:()=>getVercelOidcToken({audience:'https:'+provider})},
  });
  let client, cache, cacheAt=0, pending;
  return async()=>{
    if(cache&&Date.now()-cacheAt<120000)return cache;
    if(pending)return pending;
    const operationClient=client??=makeClient();
    const controller=new AbortController();
    const expiresAt=performance.now()+timeoutMs;
    let expired=false;
    const ensureActive=()=>{
      if(expired||performance.now()>=expiresAt)throw Object.assign(new Error('integration_timeout'),{code:'integration_timeout'});
    };
    const operation=(async()=>{
      const {token}=await operationClient.getAccessToken();
      // A late auth result must not start a Sheets request after its caller timed out.
      ensureActive();
      if(!token)throw new Error('integration_auth');
      const url=new URL('https://sheets.googleapis.com/v4/spreadsheets/'+id+'/values:batchGet');
      url.searchParams.append('ranges',"'跨平台指標'!A:J");
      url.searchParams.append('ranges',"'來源與驗收'!A:E");
      url.searchParams.set('valueRenderOption','UNFORMATTED_VALUE');
      const response=await fetcher(url,{headers:{Authorization:'Bearer '+token},signal:AbortSignal.any([controller.signal,AbortSignal.timeout(12000)]),cache:'no-store'});
      ensureActive();
      if(!response.ok)throw new Error('integration_http_'+response.status);
      const payload=await response.json();
      ensureActive();
      return parseIntegrationFeed(payload);
    })();
    const current=withDeadline(operation,timeoutMs,'integration_timeout').then(data=>{
      // Only the operation that completed within its deadline may publish a cache entry.
      ensureActive();
      cache=data;cacheAt=Date.now();
      return data;
    }).catch(error=>{
      expired=true;
      if(error?.code==='integration_timeout' || error?.name==='TimeoutError') {
        // The auth library also deduplicates pending tokens. Replace a timed-out
        // client so an unresolved token exchange cannot block the next retry.
        if(client===operationClient)client=undefined;
      }
      throw error;
    }).finally(()=>{
      expired=true;
      controller.abort();
      if(pending===current)pending=null;
    });
    pending=current;
    return current;
  };
}

