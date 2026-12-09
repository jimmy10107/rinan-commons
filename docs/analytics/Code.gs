const PROPERTY_ID = '568563472';
const TZ = 'Asia/Taipei';
const DETAIL_DAYS = 7;
const DETAIL_LIMIT = 25000;
const SITE_HOSTS = ['www.rinancommons.com'];
const PLANT_HOSTS = ['rinancommons.com','my-app-eight-kappa-72.vercel.app'];
const EVENT_PATTERN = '^(rinan_.*|Rinan.*|play_view|line_login_click|line_ready|plant_select|plant_story_view|plant_submit|plant_success|plant_error|share_intent|share_sheet_complete|wall_open|plant_again)$';
const PUBLIC_PATH = /^\/(?:about\/|visit\/|explore\/|maps\/|stories\/(?:[a-z0-9-]+\/)?|plants\/|books\/|passport\/|copyright\/|motion2026\/(?:market\/)?|walk\/2026\/|exhibition\/to-and-from\/|library\/|rinan-game\/|rinan-talk\/)?$/;

function onOpen() {
  SpreadsheetApp.getUi().createMenu('稻站網站分析')
    .addItem('更新報表', 'refreshAnalytics')
    .addItem('啟用每日更新', 'installDailyAnalytics')
    .addToUi();
}

function installDailyAnalytics() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  refreshAnalytics();
  PropertiesService.getScriptProperties().setProperty('SPREADSHEET_ID', book.getId());
  const existing = ScriptApp.getProjectTriggers().filter(trigger => trigger.getHandlerFunction() === 'refreshAnalytics');
  if (!existing.length) ScriptApp.newTrigger('refreshAnalytics').timeBased().everyDays(1).atHour(7).inTimezone(TZ).create();
}

function refreshAnalytics() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    const properties = PropertiesService.getScriptProperties();
    const id = properties.getProperty('SPREADSHEET_ID');
    const book = id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
    const status = book.getSheetByName('更新狀態');
    const from = daysAgo(30);
    const until = daysAgo(1);
    const host = {filter:{fieldName:'hostName', inListFilter:{values:SITE_HOSTS, caseSensitive:false}}};
    const allHosts = {filter:{fieldName:'hostName', inListFilter:{values:[...SITE_HOSTS, ...PLANT_HOSTS], caseSensitive:false}}};
    const events = {filter:{fieldName:'eventName',stringFilter:{matchType:'FULL_REGEXP',value:EVENT_PATTERN}}};
    const range = {startDate:from, endDate:until};
    try {
      const days = report(range, ['date'], ['screenPageViews','sessions','engagedSessions','userEngagementDuration'], host, 100);
      const paths = report(range, ['pagePath'], ['screenPageViews','userEngagementDuration'], host, 10000, 'screenPageViews');
      const interactions = report(range, ['hostName','eventName'], ['eventCount'], {andGroup:{expressions:[allHosts,events]}}, 5000, 'eventCount');
      const acquisition = report(range, ['sessionDefaultChannelGroup','deviceCategory'], ['sessions','engagedSessions'], host, 500, 'sessions');
      // The four queries finish before any source tab is rewritten.
      writeRows(book,'流量日報',5,days.map(([date,views,sessions,engaged,seconds])=>[
        date.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3'),+views,+sessions,+engaged,+seconds,
      ]).sort((a,b)=>a[0].localeCompare(b[0])));
      writeRows(book,'頁面排行',4,summarizePages(paths));
      writeRows(book,'互動事件',3,interactions.map(([hostname,event,count])=>[hostname,event,+count]));
      writeRows(book,'來源裝置',4,acquisition.map(([channel,device,sessions,engaged])=>[channel,device,+sessions,+engaged]));
      status.getRange('B4:B6').setValues([[days.length?'已同步':'已同步 · 期間無回傳'],[timestamp()],[from+' 至 '+until]]);
    } catch (error) {
      status.getRange('B4').setValue('同步失敗 · 參閱 Apps Script 執行記錄');
      console.error('GA4 refresh failed', error.message);
    }
    if (!properties.getProperty('BQ_PROJECT')) {
      status.getRange('B7').setValue('等待 BigQuery 連結與授權');
    } else {
      try {
        const detail = readDetails(properties);
        book.getSheetByName('逐筆事件').getRange('L5').setValue('元件所在頁面');
        writeRows(book, '逐筆事件', 12, detail.rows);
        status.getRange('B7:B8').setValues([[detail.truncated ? '已同步 · 試算表僅顯示最新 25,000 筆' : detail.rows.length ? '已同步' : '已同步 · 期間無回傳'],[timestamp()]]);
      } catch (error) {
        status.getRange('B7').setValue('同步失敗 · 參閱 Apps Script 執行記錄');
        console.error('BigQuery refresh failed', error.message);
      }
    }
    SpreadsheetApp.flush();
    if (status.getRange('B4').getDisplayValue().startsWith('同步失敗') ||
        status.getRange('B7').getDisplayValue().startsWith('同步失敗')) {
      throw new Error('一個或多個來源更新失敗。先前成功匯入的資料仍保留。');
    }
  } finally { lock.releaseLock(); }
}

function normalizePath(path) {
  const value = path.replace(/^\/rinan-commons(?=\/|$)/, '').replace(/\/index\.html$/, '/');
  return value.endsWith('/') ? value : value+'/';
}

function summarizePages(paths) {
  const pages = new Map();
  for (const [url,views,seconds] of paths) {
    const path = normalizePath(url);
    if (!PUBLIC_PATH.test(path)) continue;
    const totals = pages.get(path) || [0,0];
    pages.set(path,[totals[0]+Number(views),totals[1]+Number(seconds)]);
  }
  return [...pages].map(([path,[views,seconds]])=>[path,views,seconds,views?seconds/views:''])
    .sort((a,b)=>b[1]-a[1] || a[0].localeCompare(b[0]));
}

function report(dateRange, dimensions, metrics, dimensionFilter, limit, order) {
  const response = AnalyticsData.Properties.runReport({
    dateRanges:[dateRange],
    dimensions:dimensions.map(name=>({name})),
    metrics:metrics.map(name=>({name})),
    dimensionFilter, limit,
    ...(order ? {orderBys:[{metric:{metricName:order},desc:true}]} : {}),
  },'properties/'+PROPERTY_ID);
  if (Number(response.rowCount) > limit) throw new Error('GA4 report exceeded configured limit');
  return (response.rows || []).map(row=>[...row.dimensionValues,...row.metricValues].map(cell=>cell.value));
}

function readDetails(properties) {
  const project = properties.getProperty('BQ_PROJECT');
  const region = properties.getProperty('BQ_LOCATION') || 'US';
  if (!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(project) || !/^[a-z0-9-]+$/i.test(region)) {
    throw new Error('Invalid BigQuery project or location');
  }
  let salt = properties.getProperty('DETAIL_SALT');
  if (!salt) {
    salt = Utilities.getUuid();
    properties.setProperty('DETAIL_SALT', salt);
  }
  const request = {
    query: detailSql(project), useLegacySql:false, location:region, timeoutMs:10000,
    maximumBytesBilled: properties.getProperty('BQ_MAX_BYTES') || '1073741824',
    parameterMode:'NAMED',
    queryParameters:[{name:'salt',parameterType:{type:'STRING'},parameterValue:{value:salt}}],
  };
  let result = BigQuery.Jobs.query(request, project);
  const job = result.jobReference.jobId;
  for (let retry=0; !result.jobComplete && retry<18; retry++) {
    Utilities.sleep(1000);
    result = BigQuery.Jobs.getQueryResults(project,job,{location:region,maxResults:5000});
  }
  if (!result.jobComplete) throw new Error('BigQuery query is still processing');
  const detail = [];
  while (true) {
    for (const row of result.rows || []) detail.push(row.f.map((cell,index)=>cell.v == null ? '' :
      [7,8,9,10].includes(index) ? Number(cell.v) : cell.v));
    if (!result.pageToken) break;
    result = BigQuery.Jobs.getQueryResults(project,job,{location:region,pageToken:result.pageToken,maxResults:5000});
  }
  return {rows:detail.slice(0,DETAIL_LIMIT),truncated:detail.length>DETAIL_LIMIT};
}

function detailSql(project) {
  const sources = '\x60'+project+'.analytics_'+PROPERTY_ID+'.events_*\x60';
  return `
    WITH raw AS (
      SELECT event_name, event_timestamp, user_pseudo_id, batch_event_index,
        batch_ordering_id, batch_page_id, device.category AS device_type,
        (SELECT value.int_value FROM UNNEST(event_params) WHERE key='ga_session_id') AS sid,
        (SELECT value.int_value FROM UNNEST(event_params) WHERE key='rinan_event_ms') AS client_ms,
        (SELECT value.int_value FROM UNNEST(event_params) WHERE key='rinan_gap_ms') AS client_gap,
        (SELECT value.int_value FROM UNNEST(event_params) WHERE key='rinan_active_ms') AS active_ms,
        (SELECT value.int_value FROM UNNEST(event_params) WHERE key='rinan_depth') AS depth,
        COALESCE(
          (SELECT value.string_value FROM UNNEST(event_params) WHERE key='rinan_item'),
          (SELECT value.string_value FROM UNNEST(event_params) WHERE key='plant_type')
        ) AS item,
        (SELECT value.string_value FROM UNNEST(event_params) WHERE key='surface') AS surface,
        (SELECT value.string_value FROM UNNEST(event_params) WHERE key='rinan_target') AS target,
        (SELECT value.string_value FROM UNNEST(event_params) WHERE key='page_location') AS url
      FROM ${sources}
      WHERE _TABLE_SUFFIX BETWEEN
        FORMAT_DATE('%Y%m%d',DATE_SUB(CURRENT_DATE('${TZ}'),INTERVAL ${DETAIL_DAYS+1} DAY))
        AND FORMAT_DATE('%Y%m%d',DATE_SUB(CURRENT_DATE('${TZ}'),INTERVAL 1 DAY))
        AND (event_name IN ('page_view','user_engagement','session_start')
          OR REGEXP_CONTAINS(event_name,r'${EVENT_PATTERN}'))
    ), cleaned AS (
      SELECT *,NET.HOST(url) AS host,
        REGEXP_REPLACE(REGEXP_REPLACE(
          COALESCE(REGEXP_EXTRACT(url,r'^https?://[^/?#]+(/[^?#]*)'),'/'),
          r'^/rinan-commons(/|$)','/'),r'/index[.]html$','/') AS path,
        IF(ABS(client_ms-DIV(event_timestamp,1000)) <= 86400000,client_ms,DIV(event_timestamp,1000)) AS occurred_ms
      FROM raw
    ), selected AS (
      SELECT * EXCEPT(path),IF(ENDS_WITH(path,'/'),path,CONCAT(path,'/')) AS page_path
      FROM cleaned WHERE host IN ('www.rinancommons.com','${PLANT_HOSTS.join("','")}')
    ), sequenced AS (
      SELECT *,
        LAG(occurred_ms) OVER(
          PARTITION BY user_pseudo_id,sid
          ORDER BY occurred_ms,event_timestamp,batch_page_id,batch_ordering_id,batch_event_index,event_name
        ) AS previous_ms
      FROM selected
      WHERE (host IN ('${PLANT_HOSTS.join("','")}') AND page_path='/' AND surface='grounded_play')
        OR (host='www.rinancommons.com' AND REGEXP_CONTAINS(page_path,r'${PUBLIC_PATH.source}'))
    )
    SELECT FORMAT_TIMESTAMP('%F %H:%M:%E3S',TIMESTAMP_MILLIS(occurred_ms),'${TZ}') AS happened_at,
      host,page_path,event_name,device_type,
      IF(user_pseudo_id IS NOT NULL AND sid IS NOT NULL,
        SUBSTR(TO_HEX(SHA256(CONCAT(@salt,':',user_pseudo_id,':',CAST(sid AS STRING)))),1,16),NULL) AS session_key,
      IF(REGEXP_CONTAINS(item,r'^[a-zA-Z0-9_-]{1,64}$'),item,NULL) AS item,
      IF(user_pseudo_id IS NOT NULL AND sid IS NOT NULL
        AND occurred_ms-previous_ms BETWEEN 0 AND 1800000,occurred_ms-previous_ms,NULL) AS sequence_gap_ms,
      active_ms,depth,client_gap,
      IF(event_name='rinan_control_click' AND REGEXP_CONTAINS(target,r'${PUBLIC_PATH.source}'),target,NULL) AS control_path
    FROM sequenced
    WHERE DATE(TIMESTAMP_MILLIS(occurred_ms),'${TZ}')
      BETWEEN DATE_SUB(CURRENT_DATE('${TZ}'),INTERVAL ${DETAIL_DAYS} DAY)
        AND DATE_SUB(CURRENT_DATE('${TZ}'),INTERVAL 1 DAY)
    ORDER BY occurred_ms DESC,event_timestamp DESC,batch_page_id DESC,batch_ordering_id DESC,batch_event_index DESC,event_name
    LIMIT ${DETAIL_LIMIT+1}
  `;
}

function writeRows(book, name, width, rows) {
  const sheet = book.getSheetByName(name);
  const start = 6;
  const previousEnd = sheet.getLastRow();
  const ending = start + rows.length - 1;
  if (ending > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(),ending-sheet.getMaxRows());
  if (rows.length) sheet.getRange(start,1,rows.length,width).setValues(rows);
  if (previousEnd > ending) sheet.getRange(ending+1,1,previousEnd-ending,width).clearContent();
}

function daysAgo(days) {
  return Utilities.formatDate(new Date(Date.now()-days*86400000),TZ,'yyyy-MM-dd');
}
function timestamp() { return Utilities.formatDate(new Date(),TZ,'yyyy-MM-dd HH:mm:ss'); }
