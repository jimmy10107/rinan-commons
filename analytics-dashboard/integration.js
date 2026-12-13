import { IdentityPoolClient } from 'google-auth-library';
import { getVercelOidcToken } from '@vercel/oidc';
import { withDeadline } from './source-timeout.js';
import { monitorReportRanges, parseMonitorReports } from './monitor.js';

const provider = '//iam.googleapis.com/projects/64508055806/locations/global/workloadIdentityPools/website-dashboard/providers/vercel-production';
const serviceAccount = 'website-analytics-reader@rinan-commons-web-analytics.iam.gserviceaccount.com';
export const metricColumns = ['資料日期（台灣）','資料型態','來源','專案／範圍','指標','數值','單位','狀態','原始來源','口徑／備註'];
export const statusColumns = ['資料來源','狀態','本次完成','下一步／驗收條件','來源'];
// Only these structured Google reasons may become diagnostic codes. Never retain
// the API message, metadata, headers, request URL or response body on an Error.
const googleReasonGroups = [
  ['service_disabled', new Set(['SERVICE_DISABLED', 'accessNotConfigured'])],
  ['scope_insufficient', new Set(['ACCESS_TOKEN_SCOPE_INSUFFICIENT'])],
  ['quota', new Set(['RATE_LIMIT_EXCEEDED', 'QUOTA_EXCEEDED', 'rateLimitExceeded', 'userRateLimitExceeded', 'dailyLimitExceeded', 'quotaExceeded'])],
  ['not_found', new Set(['NOT_FOUND', 'notFound'])],
  ['permission_denied', new Set(['PERMISSION_DENIED', 'IAM_PERMISSION_DENIED', 'forbidden', 'insufficientPermissions', 'accessDenied'])],
];
const failureMessages = {
  integration_service_disabled: 'Google 回報這項 API 服務尚未啟用或未設定存取；請核對 Google Sheets API 的服務啟用狀態。',
  integration_scope_insufficient: 'Google 回報存取權杖的授權範圍不足；請核對整合來源所使用的唯讀授權範圍。',
  integration_permission_denied: 'Google 回報讀取權限不足；請核對服務帳戶的工作簿存取權及相關服務政策。',
  integration_not_found: 'Google 回報指定的整合資源尚未找到；請核對目標資源與存取設定。',
  integration_quota: 'Google 回報配額或查詢頻率限制；請稍後重試並核對來源配額。',
  integration_not_configured: '目前部署尚未設定可用的整合來源；請核對正式環境設定。',
  integration_auth: '目前尚未取得 Google 存取授權；請核對既有身分連線。',
  integration_feed_schema: '整合工作簿的欄位與預期格式不一致；請核對欄位設定。',
  integration_timeout: '整合資料讀取逾時；請稍後重試。',
};

function integrationHttpError(status, payload) {
  const httpStatus = Number.isInteger(status) && status >= 400 && status <= 599 ? status : undefined;
  const apiError = payload?.error;
  const reasons = new Set();
  const add = reason => { if (typeof reason === 'string') reasons.add(reason); };
  add(apiError?.reason);
  if (Array.isArray(apiError?.errors)) apiError.errors.slice(0, 20).forEach(item => add(item?.reason));
  if (Array.isArray(apiError?.details)) apiError.details.slice(0, 20).forEach(item => {
    if (item?.['@type'] === 'type.googleapis.com/google.rpc.ErrorInfo') add(item.reason);
  });
  const category = googleReasonGroups.find(([, known]) => [...reasons].some(reason => known.has(reason)))?.[0];
  const code = category ? 'integration_' + category : httpStatus ? 'integration_http_' + httpStatus : 'unavailable';
  return Object.assign(new Error(code), { code, ...(httpStatus ? { httpStatus } : {}) });
}

export function integrationFailureInfo(error) {
  const candidate = typeof error?.code === 'string' ? error.code : error?.message;
  const safe = typeof candidate === 'string' && (Object.hasOwn(failureMessages, candidate) || /^integration_http_[45]\d{2}$/.test(candidate));
  const code = safe ? candidate : error?.name === 'TimeoutError' ? 'integration_timeout' : 'unavailable';
  const httpMatch = code.match(/^integration_http_([45]\d{2})$/);
  const httpStatus = Number.isInteger(error?.httpStatus) && error.httpStatus >= 400 && error.httpStatus <= 599
    ? error.httpStatus : httpMatch ? Number(httpMatch[1]) : undefined;
  let description = failureMessages[code];
  if (!description) {
    description = httpStatus === 403
      ? 'Google Sheets 拒絕這次讀取（HTTP 403），但尚未取得可分類的原因；目前不能判定是服務啟用、授權範圍或工作簿權限問題。'
      : httpStatus === 404
        ? 'Google Sheets 回報指定資源尚未找到（HTTP 404）；請核對目標資源與存取設定。'
        : httpStatus === 429
          ? 'Google Sheets 暫時限制這次讀取（HTTP 429）；請稍後重試。'
          : httpStatus ? 'Google Sheets 讀取失敗（HTTP ' + httpStatus + '）；目前尚未取得可分類的原因。'
            : '整合資料尚未成功讀取；目前原因尚未分類，請稍後重試或核對來源設定。';
  }
  return { code, ...(httpStatus ? { httpStatus } : {}), description };
}
// Six-state contract shared by every source. Only unambiguous Google failures
// claim an authorization problem; unclassified HTTP 403 stays API_ERROR.
export const DATA_STATUSES = Object.freeze(['LIVE', 'CACHED', 'ZERO_VERIFIED', 'API_ERROR', 'AUTH_EXPIRED', 'NOT_CONFIGURED']);
const authFailureCodes = new Set(['integration_auth', 'integration_scope_insufficient', 'integration_permission_denied', 'integration_http_401']);
export function statusForFailure(code) {
  if (code === 'integration_not_configured') return 'NOT_CONFIGURED';
  return authFailureCodes.has(code) ? 'AUTH_EXPIRED' : 'API_ERROR';
}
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
export function integrationSource(env, fetcher=fetch, clientFactory=options=>new IdentityPoolClient(options), {timeoutMs=20000,includeReports=false}={}) {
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
      // Optional aggregate report failure does not invalidate the existing feed.
      const extra=includeReports?withDeadline((async()=>{
        const reportUrl=new URL(url);reportUrl.searchParams.delete('ranges');
        for(const range of monitorReportRanges)reportUrl.searchParams.append('ranges',range);
        const result=await fetcher(reportUrl,{headers:{Authorization:'Bearer '+token},signal:AbortSignal.any([controller.signal,AbortSignal.timeout(4500)]),cache:'no-store'});
        return result.ok?parseMonitorReports(await result.json()):null;
      })(),5000,'monitor_reports_timeout').catch(()=>null):null;
      const response=await fetcher(url,{headers:{Authorization:'Bearer '+token},signal:AbortSignal.any([controller.signal,AbortSignal.timeout(12000)]),cache:'no-store'});
      ensureActive();
      if(!response.ok){
        let failure;
        try{failure=await response.json();}catch{}
        ensureActive();
        throw integrationHttpError(response.status,failure);
      }
      const payload=await response.json();
      ensureActive();
      const feed=parseIntegrationFeed(payload);
      if(includeReports){feed.reports=await extra;ensureActive();}
      return feed;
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

