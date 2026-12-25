import { BigQuery } from '@google-cloud/bigquery';
import { IdentityPoolClient } from 'google-auth-library';
import { getVercelOidcToken } from '@vercel/oidc';

const timezone = 'Asia/Taipei';
const paths = '^/(?:brand-guide/(?:lesson/(?:0[1-9]|1[0-9]|2[0-4])/)?|about/|visit/|explore/|maps/|stories/(?:[a-z0-9-]+/)?|plants/|books/|passport/|copyright/|motion2026/(?:market/)?|walk/2026/|exhibition/to-and-from/|library/|rinan-game/|rinan-talk/)?$';
export const columns = ['臺灣時間', '頁面', '事件', '元件代碼', '元件所在頁面', '工作階段代碼', '裝置'];
export const rowKeys = ['occurred', 'path', 'event', 'item', 'surface', 'session', 'device'];

function isoDate(date) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: timezone, dateStyle: 'short' }).format(date);
}

export function filters(query, now = new Date()) {
  const today = isoDate(now);
  const from = query.from ?? isoDate(new Date(now.getTime() - 6 * 864e5));
  const to = query.to ?? today;
  const isDate = value => typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value)
    && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
  if (!isDate(from) || !isDate(to) || from > to || to > today || Date.parse(to) - Date.parse(from) > 30 * 864e5) return null;
  const page = query.page ?? '';
  if (typeof page !== 'string' || (page && !(new RegExp(paths).test(page)))) return null;
  return { from, to, page };
}

function bigQueryClient(env, requireSalt = true) {
  const projectId = env.BQ_PROJECT;
  const property = env.GA4_PROPERTY_ID;
  if (!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(projectId || '') || !env.BQ_LOCATION
      || !/^[1-9][0-9]+$/.test(property || '') || property === '568563472'
      || (requireSalt && (!env.SESSION_HASH_SALT || env.SESSION_HASH_SALT.length < 32))) {
    return null;
  }
  const options = { projectId };
  if (env.GOOGLE_SERVICE_ACCOUNT_JSON) {
    options.credentials = JSON.parse(env.GOOGLE_SERVICE_ACCOUNT_JSON);
  } else if (env.VERCEL_ENV === 'production') {
    const provider = '//iam.googleapis.com/projects/64508055806/locations/global/workloadIdentityPools/website-dashboard/providers/vercel-production';
    const serviceAccount = 'website-analytics-reader@rinan-commons-web-analytics.iam.gserviceaccount.com';
    options.authClient = new IdentityPoolClient({
      type: 'external_account',
      audience: provider,
      subject_token_type: 'urn:ietf:params:oauth:token-type:jwt',
      token_url: 'https://sts.googleapis.com/v1/token',
      service_account_impersonation_url: 'https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/' + serviceAccount + ':generateAccessToken',
      scopes: ['https://www.googleapis.com/auth/cloud-platform.read-only'],
      subject_token_supplier: {
        getSubjectToken: () => getVercelOidcToken({ audience: 'https:' + provider }),
      },
    });
  }
  return { bigquery:new BigQuery(options), projectId, property };
}

export function exportMetadataSource(env, makeClient=bigQueryClient) {
  return async date=>{
    if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date) throw new Error('invalid_date');
    if(env.VERCEL_ENV!=='production'&&!env.GOOGLE_SERVICE_ACCOUNT_JSON)return [['BigQuery','未設定','只在已授權正式環境查詢']];
    const client=makeClient(env,false);
    if(!client)return [['BigQuery','未設定','缺少資料集設定']];
    const dataset=client.bigquery.dataset('analytics_'+client.property);
    const day=date.replaceAll('-','');
    return Promise.all(['events_'+day,'events_intraday_'+day].map(async name=>{
      try{
        const [meta]=await dataset.table(name).getMetadata();
        return [name,'表存在',meta.numRows==null?'資料列數未回傳':String(meta.numRows)+' 筆（整張匯出表，尚未篩官網 stream）'];
      }catch(error){
        const code=Number(error.code);
        return [name,code===404?'找不到表或資源':code===401||code===403?'授權失敗':'查詢失敗','未核實資料列數；不視為零'];
      }
    }));
  };
}

// Dated download names, so repeated exports do not overwrite each other on the user's computer.
export function exportFilename(base, from, to = from) {
  const day = /^\d{4}-\d\d-\d\d$/;
  if (!day.test(from) || !day.test(to)) throw new Error('invalid_export_dates');
  return `${base}-${from}${to === from ? '' : '-' + to}.xlsx`;
}

// A missing intraday table is normal once the complete daily table exists; say so instead of
// showing the same alarming "resource not found" wording as a genuinely missing daily table.
export function presentExportRows(rows) {
  return rows.map(row => {
    if (row[1] !== '找不到表或資源') return row;
    const name = String(row[0]);
    const dailyExists = name.startsWith('events_intraday_')
      && rows.some(other => other[0] === name.replace('events_intraday_', 'events_') && other[1] === '表存在');
    return dailyExists
      ? [row[0], '未產生（日表已存在時屬正常）', '當日完整匯出表已存在，不需要即時表']
      : [row[0], '指定匯出資源尚未找到', row[2]];
  });
}

export function dataSource(env) {
  const client=bigQueryClient(env);
  if(!client)return async()=>{throw new Error('BigQuery configuration missing');};
  const {bigquery,projectId,property}=client;
  const cache=new Map(), pending=new Map();
  const tables = '\x60' + projectId + '.analytics_' + property + '.events_*\x60';
  const read = async (filter) => {
    // Daily tables supersede the same day's intraday table when both exist.
    const query = `
      WITH daily AS (
        SELECT DISTINCT _TABLE_SUFFIX AS day FROM ${tables}
        WHERE _TABLE_SUFFIX BETWEEN @start AND @end
      ), extracted AS (
        SELECT event_timestamp AS micros, event_name AS event, user_pseudo_id,
          batch_page_id, batch_ordering_id, batch_event_index, device.category AS device,
          (SELECT value.int_value FROM UNNEST(event_params) WHERE key='ga_session_id' LIMIT 1) AS sid,
          (SELECT value.string_value FROM UNNEST(event_params) WHERE key='page_location' LIMIT 1) AS url,
          (SELECT value.string_value FROM UNNEST(event_params) WHERE key='rinan_item' LIMIT 1) AS item,
          (SELECT value.string_value FROM UNNEST(event_params) WHERE key='rinan_target' LIMIT 1) AS surface
        FROM ${tables}
        WHERE (_TABLE_SUFFIX BETWEEN @start AND @end
          OR (_TABLE_SUFFIX BETWEEN @intraday_start AND @intraday_end
            AND SUBSTR(_TABLE_SUFFIX,10) NOT IN (SELECT day FROM daily)))
          AND stream_id='16515275352'
          AND REGEXP_CONTAINS(event_name,r'^(page_view|session_start|user_engagement|rinan_.*)$')
      ), cleaned AS (
        SELECT *, NET.HOST(url) AS host, REGEXP_REPLACE(REGEXP_REPLACE(
          COALESCE(REGEXP_EXTRACT(url,r'^https?://[^/?#]+(/[^?#]*)'),'/'),
          r'/index[.]html$','/'),r'([^/])$',r'\\1/') AS path
        FROM extracted
      ), safe AS (
        SELECT FORMAT_TIMESTAMP('%F %H:%M:%E6S',TIMESTAMP_MICROS(micros),@timezone) AS occurred,
          micros,batch_page_id,batch_ordering_id,batch_event_index,
          path,event,device,
          IF(REGEXP_CONTAINS(item,r'^[a-zA-Z0-9_-]{1,64}$'),item,NULL) AS item,
          IF(REGEXP_CONTAINS(surface,@paths),surface,NULL) AS surface,
          IF(user_pseudo_id IS NULL OR sid IS NULL,NULL,SUBSTR(TO_HEX(SHA256(
            CONCAT(@salt,':',user_pseudo_id,':',CAST(sid AS STRING)))),1,20)) AS session,
          host
        FROM cleaned
        WHERE host='www.rinancommons.com' AND REGEXP_CONTAINS(path,@paths)
      ), scoped AS (
        SELECT * FROM safe WHERE DATE(TIMESTAMP_MICROS(micros),@timezone) BETWEEN DATE(@from) AND DATE(@to)
          AND (@page='' OR IFNULL(surface,path)=@page)
      ), sequences AS (
        SELECT session, ARRAY_AGG(
          CASE WHEN event='rinan_outbound' THEN 'directions'
               WHEN path='/visit/' THEN 'visit' ELSE 'home' END
          ORDER BY micros,batch_page_id,batch_ordering_id,batch_event_index LIMIT 10000) AS steps
        FROM scoped
        WHERE session IS NOT NULL AND ((event='page_view' AND path IN ('/','/visit/'))
          OR (event='rinan_outbound' AND item='map_navigation'))
        GROUP BY session
      ), entries AS (
        SELECT steps, (SELECT MIN(i) FROM UNNEST(steps) AS step WITH OFFSET i WHERE step='home') AS home
        FROM sequences
      ), visits AS (
        SELECT *, (SELECT MIN(i) FROM UNNEST(steps) AS step WITH OFFSET i WHERE i>home AND step='visit') AS visit
        FROM entries
      )
      SELECT
        ARRAY(SELECT AS STRUCT occurred,path,event,item,surface,session,device FROM scoped
          ORDER BY micros DESC,batch_page_id DESC,batch_ordering_id DESC,batch_event_index DESC LIMIT 5001) AS events,
        ARRAY(SELECT AS STRUCT COALESCE(surface,path) AS page,item,CAST(COUNT(*) AS STRING) AS clicks
          FROM scoped WHERE event='rinan_control_click' AND item IS NOT NULL GROUP BY page,item
          ORDER BY COUNT(*) DESC,page,item LIMIT 1000) AS ranking,
        (SELECT AS STRUCT COUNTIF(home IS NOT NULL) AS home, COUNTIF(visit IS NOT NULL) AS visit,
          COUNTIF(EXISTS(SELECT 1 FROM UNNEST(steps) step WITH OFFSET i WHERE i>visit AND step='directions')) AS directions
          FROM visits) AS funnel
    `;
    const start = new Date(Date.parse(filter.from) - 864e5).toISOString().slice(0, 10).replaceAll('-', '');
    const end = new Date(Date.parse(filter.to) + 864e5).toISOString().slice(0, 10).replaceAll('-', '');
    const [[result]] = await bigquery.query({
      query, location: env.BQ_LOCATION, maximumBytesBilled: env.BQ_MAX_BYTES ?? '1073741824',
      params: { ...filter, start, end, intraday_start: 'intraday_' + start, intraday_end: 'intraday_' + end,
        salt: env.SESSION_HASH_SALT, timezone, paths },
    });
    return { ...result, truncated: result.events.length > 5000, events: result.events.slice(0, 5000) };
  };
  // Identical filters within 2 minutes share one BigQuery job (page loads and Excel exports
  // otherwise each start a fresh query). Failures are never cached; a query still running
  // after a caller's deadline keeps serving later callers instead of starting a duplicate.
  return filter => {
    const key = JSON.stringify([filter.from, filter.to, filter.page]);
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < 120000) return Promise.resolve(hit.value);
    if (pending.has(key)) return pending.get(key);
    const run = read(filter).then(value => {
      cache.set(key, { at: Date.now(), value });
      while (cache.size > 16) cache.delete(cache.keys().next().value);
      return value;
    }).finally(() => pending.delete(key));
    pending.set(key, run);
    return run;
  };
}
