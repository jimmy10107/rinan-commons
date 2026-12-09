import { BigQuery } from '@google-cloud/bigquery';

const timezone = 'Asia/Taipei';
const property = '568563472';
const paths = '^/(?:about/|visit/|explore/|maps/|stories/(?:[a-z0-9-]+/)?|plants/|books/|passport/|copyright/|motion2026/(?:market/)?|walk/2026/|exhibition/to-and-from/|library/|rinan-game/|rinan-talk/)?$';
const funnel = ['play_view', 'line_ready', 'plant_select', 'plant_submit', 'plant_success'];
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

export function dataSource(env) {
  const projectId = env.BQ_PROJECT;
  if (!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(projectId || '') || !env.BQ_LOCATION
      || !env.SESSION_HASH_SALT || env.SESSION_HASH_SALT.length < 32) {
    return async () => { throw new Error('BigQuery configuration missing'); };
  }
  const credentials = env.GOOGLE_SERVICE_ACCOUNT_JSON ? JSON.parse(env.GOOGLE_SERVICE_ACCOUNT_JSON) : undefined;
  const bigquery = new BigQuery({ projectId, credentials });
  const tables = '\x60' + projectId + '.analytics_' + property + '.events_*\x60';
  return async (filter) => {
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
          (SELECT value.string_value FROM UNNEST(event_params) WHERE key='rinan_target' LIMIT 1) AS surface,
          (SELECT value.string_value FROM UNNEST(event_params) WHERE key='surface' LIMIT 1) AS plant_surface
        FROM ${tables}
        WHERE (_TABLE_SUFFIX BETWEEN @start AND @end
          OR (_TABLE_SUFFIX BETWEEN @intraday_start AND @intraday_end
            AND SUBSTR(_TABLE_SUFFIX,10) NOT IN (SELECT day FROM daily)))
          AND REGEXP_CONTAINS(event_name,r'^(page_view|session_start|user_engagement|rinan_.*|play_view|line_ready|plant_select|plant_submit|plant_success)$')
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
        WHERE (host='www.rinancommons.com' AND REGEXP_CONTAINS(path,@paths))
          OR (host IN ('rinancommons.com','my-app-eight-kappa-72.vercel.app') AND path='/' AND plant_surface='grounded_play')
      ), scoped AS (
        SELECT * FROM safe WHERE DATE(TIMESTAMP_MICROS(micros),@timezone) BETWEEN DATE(@from) AND DATE(@to)
          AND (@page='' OR IFNULL(surface,path)=@page)
      ), sequences AS (
        SELECT session, ARRAY_AGG(event ORDER BY micros,batch_page_id,batch_ordering_id,batch_event_index LIMIT 10000) AS steps
        FROM scoped
        WHERE session IS NOT NULL AND event IN UNNEST(@funnel)
        GROUP BY session
      ), positions AS (
        SELECT session, steps, (SELECT MIN(i) FROM UNNEST(steps) AS step WITH OFFSET i WHERE step='play_view') AS viewed
        FROM sequences
      ), ready AS (
        SELECT *, (SELECT MIN(i) FROM UNNEST(steps) AS step WITH OFFSET i WHERE i>viewed AND step='line_ready') AS authenticated
        FROM positions
      ), chosen AS (
        SELECT *, (SELECT MIN(i) FROM UNNEST(steps) AS step WITH OFFSET i WHERE i>authenticated AND step='plant_select') AS selected
        FROM ready
      ), sent AS (
        SELECT *, (SELECT MIN(i) FROM UNNEST(steps) AS step WITH OFFSET i WHERE i>selected AND step='plant_submit') AS submitted
        FROM chosen
      )
      SELECT
        ARRAY(SELECT AS STRUCT occurred,path,event,item,surface,session,device FROM scoped
          ORDER BY micros DESC,batch_page_id DESC,batch_ordering_id DESC,batch_event_index DESC LIMIT 5001) AS events,
        ARRAY(SELECT AS STRUCT COALESCE(surface,path) AS page,item,CAST(COUNT(*) AS STRING) AS clicks
          FROM scoped WHERE event='rinan_control_click' AND item IS NOT NULL GROUP BY page,item
          ORDER BY COUNT(*) DESC,page,item LIMIT 1000) AS ranking,
        (SELECT AS STRUCT COUNTIF(viewed IS NOT NULL) AS viewed,COUNTIF(authenticated IS NOT NULL) AS ready,
          COUNTIF(selected IS NOT NULL) AS selected,COUNTIF(submitted IS NOT NULL) AS submitted,
          COUNTIF(EXISTS(SELECT 1 FROM UNNEST(steps) step WITH OFFSET i WHERE i>submitted AND step='plant_success')) AS completed
          FROM sent) AS funnel
    `;
    const start = new Date(Date.parse(filter.from) - 864e5).toISOString().slice(0, 10).replaceAll('-', '');
    const end = new Date(Date.parse(filter.to) + 864e5).toISOString().slice(0, 10).replaceAll('-', '');
    const [[result]] = await bigquery.query({
      query, location: env.BQ_LOCATION, maximumBytesBilled: env.BQ_MAX_BYTES ?? '1073741824',
      params: { ...filter, start, end, intraday_start: 'intraday_' + start, intraday_end: 'intraday_' + end,
        salt: env.SESSION_HASH_SALT, timezone, paths, funnel },
    });
    return { ...result, truncated: result.events.length > 5000, events: result.events.slice(0, 5000) };
  };
}
