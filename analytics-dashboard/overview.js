import { metricColumns } from './integration.js';
import { renderMonitorSections } from './monitor.js';

const DAY = 86400000;
const dateFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', dateStyle: 'short' });
const numberFormat = new Intl.NumberFormat('zh-TW', { maximumFractionDigits: 2 });
const safeDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const shift = (date, days) => new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);
const numeric = value => typeof value === 'number' && Number.isFinite(value);
const e = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const fmt = value => numeric(value) ? numberFormat.format(value) : '—';
const shortDate = date => date.slice(5).replace('-', '/');

/** One complete Taiwan day is the smallest comparable period. */
export function overviewFilter(query = {}, now = new Date()) {
  const yesterday = shift(dateFormat.format(now), -1);
  const to = query.to ?? yesterday;
  const from = query.from ?? (safeDate(to) ? shift(to, -6) : '');
  const source = query.source ?? '';
  if (!safeDate(from) || !safeDate(to) || from > to || to > yesterday ||
      (Date.parse(to) - Date.parse(from)) / DAY > 30 ||
      typeof source !== 'string' || source.length > 80 || /[\x00-\x1f\x7f]/.test(source)) return null;
  return { from, to, source, page: '' };
}

export function selectOverviewRows(feed, filter) {
  return (feed?.rows || []).filter(row => row[0] >= filter.from && row[0] <= filter.to &&
    (!filter.source || row[2] === filter.source));
}

const METRICS = [
  { id: 'views', label: '頁面瀏覽', source: 'GA4', scope: 'www.rinancommons.com', metric: '頁面瀏覽', unit: '次', color: 'green', note: '官網瀏覽次數' },
  { id: 'sessions', label: '工作階段', source: 'GA4', scope: 'www.rinancommons.com', metric: '工作階段', unit: '個', color: 'teal', note: '工作階段不等於人數' },
  { id: 'commits', label: '主線提交', source: 'GitHub', scope: 'rinan-commons/main', metric: 'Commit（含合併）', unit: '筆', color: 'blue', note: 'main，包含合併提交' },
  { id: 'deploys', label: '官網部署', source: 'Vercel', scope: '官網', metric: '正式部署建立數', unit: '筆', color: 'orange', note: '建立正式部署的次數' },
];

function daysBetween(from, to) {
  const days = [];
  for (let date = from; date <= to && days.length < 31; date = shift(date, 1)) days.push(date);
  return days;
}

function metricSeries(rows, dates, definition) {
  const found = new Map();
  for (const row of rows) {
    if (row[1] !== '完整日' || row[2] !== definition.source || row[3] !== definition.scope || row[4] !== definition.metric) continue;
    if (numeric(row[5]) && row[5] >= 0) found.set(row[0], row[5]);
  }
  return dates.map(date => ({ date, value: found.get(date) ?? null }));
}

function summarize(series) {
  const observed = series.filter(point => numeric(point.value));
  return { value: observed.length ? observed.reduce((total, point) => total + point.value, 0) : null, observed: observed.length, expected: series.length };
}

const SOURCE_DEFINITIONS = [
  ['GA4', '訪客與網站互動', /^GA4(?:\b|[（(\s])|Google Analytics/i, 'ga'],
  ['連結後台', '短連結與實體導流', /^連結後台$/, 'trend'],
  ['GitHub', '版本與開發變動', /GitHub/i, 'git'],
  ['Vercel', '部署與執行狀態', /Vercel/i, 'vercel'],
  ['Supabase', '營運資料與資料庫', /Supabase/i, 'db'],
  ['Cloudflare', '請求、Worker 與 D1', /Cloudflare|\bD1\b/i, 'cloud'],
  ['BigQuery', '官網逐筆事件', /BigQuery/i, 'bq'],
  ['Search Console', '搜尋曝光與點擊', /Search Console|\bGSC\b/i, 'search'],
  ['Meta', '社群與行銷事件', /Meta|Pixel/i, 'meta'],
];

function sourceCards(feed) {
  return SOURCE_DEFINITIONS.map(([name, purpose, pattern, icon]) => {
    const records = feed.rows.filter(row => pattern.test(String(row[2])));
    const observed = records.filter(row => numeric(row[5]));
    const status = feed.state.filter(row => pattern.test(String(row[0])));
    const latest = observed.map(row => row[0]).sort().at(-1) || null;
    return { name, purpose, icon, latest, observed: observed.length, status,
      label: observed.length ? '已有彙總' : '待取得資料', tone: observed.length ? 'available' : 'pending' };
  });
}

function deploymentTime(row) {
  // The feed explicitly identifies these timestamps as Taiwan time.
  const stamp = String(row[9] || '').match(/READY\s+(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2}:\d{2})/);
  return stamp && /臺灣時間|台灣時間/.test(row[9]) ? `${stamp[1]}T${stamp[2]}+08:00` : null;
}

export function overviewModel(feed, filter) {
  feed = { rows: Array.isArray(feed?.rows) ? feed.rows : [], state: Array.isArray(feed?.state) ? feed.state : [] };
  const dates = daysBetween(filter.from, filter.to);
  const previousTo = shift(filter.from, -1);
  const previousFrom = shift(filter.from, -dates.length);
  const previousDates = daysBetween(previousFrom, previousTo);
  const metrics = METRICS.map(definition => {
    const series = metricSeries(feed.rows, dates, definition);
    const previous = summarize(metricSeries(feed.rows, previousDates, definition));
    const summary = summarize(series);
    const comparable = summary.observed === summary.expected && previous.observed === previous.expected && summary.expected > 0;
    const change = comparable && previous.value > 0 ? (summary.value - previous.value) / previous.value * 100 : null;
    return { ...definition, ...summary, series, previous, comparable, change };
  });
  const fullDays = dates.filter(date => metrics.every(metric => numeric(metric.series.find(point => point.date === date)?.value))).length;
  const latestDate = feed.rows.filter(row => numeric(row[5])).map(row => row[0]).sort().at(-1) || null;
  const snapshots = feed.rows.filter(row => row[1] === '當下快照' && /Supabase/i.test(row[2]));
  const latestSnapshots = new Map();
  for (const row of snapshots) {
    const key = JSON.stringify([row[3], row[4]]);
    const prior = latestSnapshots.get(key);
    if (!prior || row[0] > prior[0] || row[0] === prior[0] && numeric(row[5])) latestSnapshots.set(key, row);
  }
  const deployments = feed.rows.filter(row => row[0] >= filter.from && row[0] <= filter.to && row[1] === '版本事件' && row[2] === 'Vercel')
    .sort((a, b) => String(deploymentTime(b) || b[0]).localeCompare(String(deploymentTime(a) || a[0])));
  return { dates, previousFrom, previousTo, metrics, fullDays, latestDate, sources: sourceCards(feed),
    snapshots: [...latestSnapshots.values()], deployments, detailRows: selectOverviewRows(feed, filter),
    sourceOptions: [...new Set(feed.rows.map(row => String(row[2])))].sort(), feed };
}

function icon(name, size = 20) {
  const paths = {
    dashboard: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    trend: '<path d="M3 17l6-6 4 4 8-10M15 5h6v6"/>',
    sources: '<circle cx="12" cy="5" r="2"/><circle cx="5" cy="18" r="2"/><circle cx="19" cy="18" r="2"/><path d="M12 7v5M5 16v-4h14v4"/>',
    download: '<path d="M12 3v12m-4-4 4 4 4-4M4 16v5h16v-5"/>',
    arrow: '<path d="M5 12h14m-5-5 5 5-5 5"/>',
    lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    file: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM14 3v6h6M8 13h8m-8 4h6"/>',
    ga: '<path d="M5 20v-5m7 5V9m7 11V3"/>',
    git: '<circle cx="7" cy="5" r="2"/><circle cx="17" cy="6" r="2"/><circle cx="7" cy="19" r="2"/><path d="M7 7v10m10-9c0 5-10 2-10 7"/>',
    vercel: '<path d="m12 4 9 16H3z"/>',
    db: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 4 16 4 16 0V5M4 12c0 4 16 4 16 0"/>',
    cloud: '<path d="M6 19a5 5 0 1 1 0-10 6 6 0 0 1 11-3 6 6 0 0 1 1 13z"/>',
    bq: '<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6M7 12V9m3 3V6m3 6V8"/>',
    search: '<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>',
    meta: '<path d="M3 17C3 8 5 5 7 5c4 0 7 14 11 14 6 0 3-14-1-14-4 0-7 14-11 14-2 0-3-1-3-2z"/>',
  };
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.file}</svg>`;
}

function url(filter, extras = {}, path = '/integrations') {
  const params = new URLSearchParams({ from: filter.from, to: filter.to });
  if (filter.source) params.set('source', filter.source);
  for (const [key, value] of Object.entries(extras)) value ? params.set(key, value) : params.delete(key);
  return e(path + '?' + params.toString());
}

function sourceLink(value, label = '原始來源') {
  try {
    const parsed = new URL(String(value));
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return e(value);
    return `<a href="${e(parsed.href)}" target="_blank" rel="noopener noreferrer">${e(label)} <span aria-hidden="true">↗</span></a>`;
  } catch { return e(value); }
}

function dataTable(headers, rows, caption, { sources = false } = {}) {
  return `<div class="ov-table-scroll" tabindex="0" role="region" aria-label="${e(caption)}"><table><caption>${e(caption)}</caption><thead><tr>${headers.map(header => `<th scope="col">${e(header)}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr>${row.map((value, index) => `<td${numeric(value) ? ' class="ov-number"' : ''}>${sources && index === 8 ? sourceLink(value) : numeric(value) ? fmt(value) : e(value ?? '—')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

function niceScale(maximum) {
  const target = Math.max(1, maximum / 3);
  const power = 10 ** Math.floor(Math.log10(target));
  const step = [1, 2, 5, 10].find(value => value * power >= target) * power;
  return { step, max: step * 3 };
}

/** A null creates a break in the line. A measured zero stays at the baseline. */
export function renderSeriesChart(metric, { bars = false, id = metric.id, unavailable = false } = {}) {
  if (unavailable) return `<div class="ov-chart-item ov-${e(metric.color)}"><div class="ov-chart-heading"><h3><span class="ov-legend-dot"></span>${e(metric.label)}</h3></div><p class="ov-empty-message">整合資料讀取失敗，目前無法顯示趨勢。</p></div>`;
  const points = metric.series;
  const measured = points.filter(point => numeric(point.value));
  const width = 620, height = 160, left = 44, right = 18, top = 18, bottom = 34;
  const plotWidth = width - left - right, plotHeight = height - top - bottom;
  const scale = niceScale(Math.max(0, ...measured.map(point => point.value)));
  const x = index => left + (points.length === 1 ? plotWidth / 2 : index * plotWidth / (points.length - 1));
  const y = value => top + plotHeight - value / scale.max * plotHeight;
  const grid = [0, 1, 2, 3].map(index => `<g><line x1="${left}" x2="${width - right}" y1="${y(index * scale.step)}" y2="${y(index * scale.step)}" class="ov-gridline"/><text x="${left - 10}" y="${y(index * scale.step) + 4}" text-anchor="end" class="ov-axis">${fmt(index * scale.step)}</text></g>`).join('');
  const labels = [...new Set([0, Math.floor((points.length - 1) / 2), points.length - 1])].map(index => points[index] ? `<text x="${x(index)}" y="${height - 8}" text-anchor="middle" class="ov-axis">${shortDate(points[index].date)}</text>` : '').join('');
  let path = '', previous = false;
  for (let index = 0; index < points.length; index++) {
    const point = points[index];
    if (!numeric(point.value)) { previous = false; continue; }
    path += `${previous ? ' L' : ' M'}${x(index)},${y(point.value)}`;
    previous = true;
  }
  const marks = points.map((point, index) => {
    if (!numeric(point.value)) return `<path d="M${x(index) - 2},${y(0) + 7}l4,4m-4,0 4,-4" class="ov-missing"><title>${e(point.date)}：未取得</title></path>`;
    const title = `<title>${e(point.date)} · ${e(metric.label)} ${fmt(point.value)} ${e(metric.unit)}</title>`;
    const mark = bars && point.value !== 0 ? `<rect x="${x(index) - Math.min(12, plotWidth / Math.max(points.length, 1) / 3)}" y="${y(point.value)}" width="${Math.min(24, plotWidth / Math.max(points.length, 1) * 2 / 3)}" height="${y(0) - y(point.value)}" rx="3" class="ov-chart-bar">${title}</rect>` : `<circle cx="${x(index)}" cy="${y(point.value)}" r="4" class="ov-chart-dot">${title}</circle>`;
    return mark + (measured.length === 1 ? `<text x="${x(index)}" y="${y(point.value) - 11}" text-anchor="middle" class="ov-point-label">${fmt(point.value)}</text>` : '');
  }).join('');
  return `<div class="ov-chart-item ov-${e(metric.color)}"><div class="ov-chart-heading"><h3><span class="ov-legend-dot"></span>${e(metric.label)}</h3><p>${fmt(metric.value)} <span>${e(metric.unit)} · 已取得 ${metric.observed}/${metric.expected} 日</span></p></div><svg class="ov-chart" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="${e(id)}-title ${e(id)}-desc"><title id="${e(id)}-title">${e(metric.label)}每日趨勢</title><desc id="${e(id)}-desc">${points.length ? `${e(points[0].date)} 至 ${e(points.at(-1).date)}。` : ''}已取得 ${measured.length} 天；未取得日期留空，不補零。精確數值見下方每日資料表。</desc>${grid}${labels}${!bars && path ? `<path d="${path}" class="ov-chart-line"/>` : ''}${marks}${!measured.length ? `<text x="${width / 2}" y="${height / 2}" text-anchor="middle" class="ov-chart-empty">這段期間尚無數值</text>` : ''}</svg></div>`;
}

function metricCard(metric, model, unavailable = false) {
  let comparison = unavailable ? '讀取恢復後再比較前期' : '資料不足，尚不比較前期';
  if (metric.change !== null) comparison = `${metric.change > 0 ? '+' : ''}${fmt(metric.change)}% 對比前 ${metric.expected} 日`;
  else if (metric.comparable && metric.previous.value === 0) comparison = metric.value === 0 ? '與前期相同，均為 0' : '前期為 0，不計算變動率';
  return `<article class="ov-kpi ov-${e(metric.color)}"><div class="ov-kpi-top"><p>${e(metric.label)}</p><span>${e(metric.source)}</span></div><div class="ov-kpi-value">${fmt(metric.value)}<span>${e(metric.unit)}</span></div><p class="ov-kpi-coverage">${unavailable ? '整合資料讀取失敗' : metric.observed ? `已取得 ${metric.observed} / ${metric.expected} 日合計` : '尚無完整日數值'}</p><div class="ov-kpi-bottom"><span title="前期：${e(model.previousFrom)} 至 ${e(model.previousTo)}">${e(comparison)}</span><small>${e(metric.note)}</small></div></article>`;
}

function sourceCard(source, unavailable = false) {
  if (unavailable) return `<article class="ov-source"><div class="ov-source-top"><span class="ov-source-icon">${icon(source.icon)}</span><span class="ov-status ov-status-pending">讀取失敗</span></div><h3>${e(source.name)}</h3><p class="ov-source-purpose">${e(source.purpose)}</p><p class="ov-source-date">整合資料讀取失敗<br>目前無法確認來源狀態</p><details class="ov-source-detail"><summary>最近同步狀態 ${icon('arrow', 16)}</summary><p>目前無法讀取共用整合資料中的數值與同步進度。個別平台的串接狀態需待讀取恢復後確認。</p><p class="ov-fineprint">可前往<a href="/sources">來源健康檢查</a>查看本次讀取結果。</p></details></article>`;
  const summary = source.status[0];
  return `<article class="ov-source"><div class="ov-source-top"><span class="ov-source-icon">${icon(source.icon)}</span><span class="ov-status ov-status-${source.tone}">${e(source.label)}</span></div><h3>${e(source.name)}</h3><p class="ov-source-purpose">${e(source.purpose)}</p><p class="ov-source-date">${source.latest ? `<span>最近數值日期</span><time datetime="${e(source.latest)}">${e(source.latest)}</time>` : '尚無已核實數值'}</p><details class="ov-source-detail"><summary>最近同步狀態 ${icon('arrow', 16)}</summary>${summary ? source.status.map(row => `<dl><dt>目前紀錄</dt><dd>${e(row[1] || '待確認')}</dd><dt>已完成</dt><dd>${e(row[2] || '尚無紀錄')}</dd><dt>下一步</dt><dd>${e(row[3] || '待確認')}</dd></dl>`).join('') : '<p>尚未收到這個來源的整合進度。</p>'}<p class="ov-fineprint">「已有彙總」代表已取得數值；即時連線狀態請至來源檢查。</p></details></article>`;
}

function renderCloudflare(items, filter) {
  const results = Array.isArray(items) && items.length ? items : [
    { name: 'Cloudflare HTTP', state: '待檢查唯讀授權', period: `${filter.to} · 臺灣完整日`, values: [] },
    { name: 'Cloudflare Workers', state: '待檢查唯讀授權', period: `${filter.to} · 臺灣完整日`, values: [] },
    { name: 'Cloudflare D1', state: '待檢查唯讀授權', period: `${filter.to} · UTC 日桶`, values: [] },
  ];
  return `<section class="ov-cloudflare-section" aria-labelledby="cloudflare-title"><div class="ov-section-heading"><div><p class="ov-section-kicker">服務運行</p><h2 id="cloudflare-title">Cloudflare 聚合分析</h2><p>以所選迄日 ${e(filter.to)} 查詢；下列期間保留各資料集的時區。</p></div><a class="ov-text-link" href="/sources?date=${e(filter.to)}">詳細檢查 ${icon('arrow', 18)}</a></div><div class="ov-cloudflare-grid">${results.map(item => {
    const values = Array.isArray(item.values) ? item.values : [];
    return `<article class="ov-panel ov-cloudflare-card"><div class="ov-cf-heading"><span class="ov-source-icon">${icon('cloud')}</span><h3>${e(item.name)}</h3></div><p class="ov-cf-state">${e(item.state || '待確認')}</p><p class="ov-cf-period">${e(item.period)}</p>${values.length ? `<dl class="ov-cf-values">${values.map(([name, value, unit]) => `<div><dt>${e(name)}</dt><dd>${fmt(value)} <span>${e(unit)}</span></dd></div>`).join('')}</dl>` : '<p class="ov-cf-empty">目前沒有可核實數值，請查看狀態或詳細檢查。</p>'}</article>`;
  }).join('')}</div><p class="ov-fineprint">請求數含通過 Cloudflare 的流量，與 GA4 工作階段不同。D1 的 UTC 日桶獨立呈現；未回傳不代表零。</p></section>`;
}

function renderSnapshots(model, unavailable = false) {
  if (unavailable) return '<section class="ov-panel ov-snapshot" aria-labelledby="snapshot-title"><div class="ov-panel-title"><div><p class="ov-section-kicker">營運資料</p><h2 id="snapshot-title">資料庫最新快照</h2></div><span class="ov-subtle-tag">Supabase</span></div><p class="ov-empty-message">整合資料讀取失敗，目前無法確認最新快照與連線數。</p></section>';
  const rows = model.snapshots;
  const scope = 'rinan-commons-os';
  const relevant = rows.filter(row => row[3] === scope);
  const latest = relevant.map(row => row[0]).sort().at(-1);
  const find = expression => relevant.find(row => expression.test(String(row[4])) && numeric(row[5]));
  const records = find(/^(?:營運紀錄|os_records|營運紀錄數|records)$/i);
  const sources = find(/^(?:來源紀錄|來源數|資料來源|os_sources|sources)$/i);
  const reports = find(/^(?:報告|報告數|週報|os_reports|reports)$/i);
  const bytes = find(/(?:資料庫.*(?:大小|容量)|db_bytes|database_size)/i);
  const connections = find(/^(?:目前連線|目前連線數|連線數|資料庫連線|numbackends|active_connections|connections)$/i);
  const maximum = find(/^(?:最大連線設定|最大連線數|max_connections|連線上限)$/i);
  const validRatio = connections && maximum && connections[0] === maximum[0] && maximum[5] > 0 && connections[5] >= 0 && connections[5] <= maximum[5];
  const cells = [
    ['營運紀錄', records ? fmt(records[5]) : '—', '筆'],
    ['資料來源', sources ? fmt(sources[5]) : '—', '筆'],
    ['報告', reports ? fmt(reports[5]) : '—', '份'],
    ['資料庫大小', bytes && /^(?:bytes?|B)$/i.test(bytes[6]) ? fmt(bytes[5] / 1000000) : '—', 'MB'],
  ];
  return `<section class="ov-panel ov-snapshot" aria-labelledby="snapshot-title"><div class="ov-panel-title"><div><p class="ov-section-kicker">營運資料</p><h2 id="snapshot-title">資料庫最新快照</h2></div><span class="ov-subtle-tag">Supabase</span></div><p class="ov-panel-description">${e(scope)}${latest ? ` · ${e(latest)}` : ' · 等待快照'}<br>各指標保留最新紀錄，不隨完整日期篩選加總。</p><div class="ov-snapshot-stats">${cells.map(([label, value, unit]) => `<div><p>${e(label)}</p><strong>${value}<small>${unit}</small></strong></div>`).join('')}</div><div class="ov-capacity"><div><span>資料庫連線</span><strong>${connections ? fmt(connections[5]) : '—'} / ${maximum ? fmt(maximum[5]) : '—'}</strong></div>${validRatio ? `<meter min="0" max="${maximum[5]}" value="${connections[5]}">${fmt(connections[5] / maximum[5] * 100)}%</meter><p>${fmt(connections[5] / maximum[5] * 100)}% · 同日快照</p>` : '<p>待取得同一日期的連線數與上限。</p>'}</div><details class="ov-inline-details"><summary>查看所有資料庫快照</summary>${rows.length ? dataTable(metricColumns, rows, 'Supabase 最新快照，逐指標保留最新觀察', { sources: true }) : '<p>尚未取得可核實的快照。</p>'}</details></section>`;
}

function renderTimeline(model, unavailable = false) {
  if (unavailable) return '<section class="ov-panel ov-releases" aria-labelledby="release-title"><div class="ov-panel-title"><div><p class="ov-section-kicker">版本與營運</p><h2 id="release-title">部署紀錄</h2></div><span class="ov-subtle-tag">讀取失敗</span></div><p class="ov-empty-message">整合資料讀取失敗，目前無法確認這段期間的部署紀錄。</p></section>';
  const rows = model.deployments;
  const latest = rows.slice(0, 6);
  return `<section class="ov-panel ov-releases" aria-labelledby="release-title"><div class="ov-panel-title"><div><p class="ov-section-kicker">版本與營運</p><h2 id="release-title">部署紀錄</h2></div><span class="ov-subtle-tag">${rows.length} 筆版本事件</span></div><p class="ov-panel-description">對照同日流量；建置秒數與網頁載入速度分開看。</p>${latest.length ? `<ol class="ov-timeline">${latest.map(row => {
    const text = [row[3], row[4], row[9]].join(' ');
    const sha = text.match(/\b[a-f\d]{40}\b/i)?.[0];
    const ready = deploymentTime(row);
    return `<li><span class="ov-timeline-dot" aria-hidden="true"></span><div class="ov-timeline-main"><div><time datetime="${e(ready || row[0])}">${e(row[0])}${ready ? ` · ${e(ready.slice(11, 16))} READY` : ''}</time><span class="ov-release-status">${e(row[7] || '版本事件')}</span></div><h3>${sha ? `<code>${e(sha.slice(0, 8))}</code>` : e(row[3] || '官網部署')}</h3><p>${e(row[4])} <strong>${fmt(row[5])} ${e(row[6])}</strong></p>${row[8] ? `<p class="ov-release-link">${sourceLink(row[8], '查看部署來源')}</p>` : ''}</div></li>`;
  }).join('')}</ol>${rows.length > 6 ? '<p class="ov-fineprint">顯示最近 6 筆，其餘可至指標明細查看。</p>' : ''}` : '<div class="ov-empty-inline">'+icon('clock', 28)+'<h3>這段期間尚無部署紀錄</h3><p>有版本事件後，會在這裡顯示來源、版本與建置時間。</p></div>'}</section>`;
}

function renderDetails(model, filter, unavailable = false) {
  if (unavailable) return `<section class="ov-panel ov-detail-panel" id="metrics" aria-labelledby="metrics-title"><div class="ov-panel-title"><div><p class="ov-section-kicker">資料依據</p><h2 id="metrics-title">跨平台指標明細</h2></div><span class="ov-subtle-tag">讀取失敗</span></div><p class="ov-empty-message">整合資料讀取失敗，目前無法顯示或匯出指標明細。</p><a class="ov-text-link" href="${url(filter)}">重新讀取 ${icon('arrow', 18)}</a></section>`;
  const choices = [...new Set([...model.sourceOptions, ...(filter.source ? [filter.source] : [])])];
  return `<section class="ov-panel ov-detail-panel" id="metrics" aria-labelledby="metrics-title"><div class="ov-panel-title"><div><p class="ov-section-kicker">資料依據</p><h2 id="metrics-title">跨平台指標明細</h2></div><span class="ov-subtle-tag">${model.detailRows.length} 筆</span></div><div class="ov-detail-toolbar"><form method="get" action="/integrations#metrics"><input type="hidden" name="from" value="${e(filter.from)}"><input type="hidden" name="to" value="${e(filter.to)}"><label for="source-filter">明細來源</label><select id="source-filter" name="source"><option value="">全部來源</option>${choices.map(source => `<option value="${e(source)}"${source === filter.source ? ' selected' : ''}>${e(source)}</option>`).join('')}</select><button type="submit" class="ov-button ov-button-quiet">套用</button></form><a class="ov-text-link" href="${url(filter, {}, '/integrations/export.xlsx')}">${icon('download', 17)}匯出目前明細</a></div><p class="ov-fineprint">明細與匯出套用 ${e(filter.from)} — ${e(filter.to)}${filter.source ? `、${e(filter.source)}` : '、全部來源'}。來源篩選只影響這份明細；上方圖表保留跨平台對照。</p><details class="ov-inline-details"><summary>展開數值、單位與原始來源</summary>${model.detailRows.length ? dataTable(metricColumns, model.detailRows.slice(0, 1000), '依日期與來源篩選的跨平台指標', { sources: true }) : '<p class="ov-empty-message">這個日期與來源範圍尚無紀錄。調整條件後再試一次。</p>'}${model.detailRows.length > 1000 ? '<p class="ov-fineprint">畫面顯示前 1,000 筆；匯出保留所選範圍全部資料。</p>' : ''}</details></section>`;
}

export function renderOverview({ feed, filter, error = false, now = new Date(), cloudflare }) {
  const safeFilter = overviewFilter(filter, now) || overviewFilter({}, now);
  const unavailable = Boolean(error) || feed == null;
  const model = overviewModel(unavailable ? { rows: [], state: [] } : feed, safeFilter);
  const observedSources = model.sources.filter(source => source.observed).length;
  const yesterday = shift(dateFormat.format(now), -1);
  const comparisonRows = model.dates.map((date, index) => [date, ...model.metrics.map(metric => metric.series[index].value)]);
  const description = unavailable ? '共用整合資料讀取失敗，目前無法比較流量、提交與部署。' : model.fullDays < 2 ? '共同日期仍在累積，先查看已有觀察。資料補齊後，同一個畫面即可比較趨勢。' : `已有 ${model.fullDays} 個共同完整日，可沿同一日期對照流量、提交與部署。`;
  const sourcesSummary = unavailable
    ? '<div class="ov-source-summary" role="status"><strong>目前無法確認來源狀態</strong><span>共用整合資料讀取失敗</span></div>'
    : `<div class="ov-source-summary"><span class="ov-status-dot"></span><strong>${observedSources} / ${model.sources.length}</strong> 個來源已有數值<span class="ov-source-summary-note">所有日期的彙總紀錄</span></div>`;
  return `<a class="ov-skip-link" href="#overview-main">跳到儀表板</a><div class="ov-app"><aside class="ov-sidebar"><a class="ov-brand" href="/integrations" aria-label="日南稻站，跨平台總覽"><span class="ov-logo"><img src="/rinan-logo.png" width="48" height="48" alt=""></span><span><strong>日南稻站</strong><small>Digital Intelligence</small></span></a><div class="ov-sidebar-section">營運工作台</div><nav aria-label="主要導覽"><a href="/integrations" class="is-active" aria-current="page">${icon('dashboard')}<span>跨平台總覽</span></a><a href="#traffic">${icon('trend')}<span>訪客與導流</span></a><a href="/events?from=${e(safeFilter.from)}&amp;to=${e(safeFilter.to)}">${icon('file')}<span>GA4 逐筆事件</span></a><a href="/behavior">${icon('trend')}<span>自主行為分析</span></a><a href="#network-history">${icon('cloud')}<span>網路監控</span></a><a href="#operations">${icon('db')}<span>系統與資料庫</span></a><a href="/sources?date=${e(safeFilter.to)}">${icon('sources')}<span>來源健康檢查</span></a><a href="#metrics">${icon('file')}<span>指標與匯出</span></a></nav><div class="ov-sidebar-bottom"><p>在往返之間，<br>認識日南。</p><span>${icon('lock', 15)}私人營運資料</span></div></aside><div class="ov-workspace"><div class="ov-topbar"><p>Rinan Digital Intelligence <span>/</span> <strong>營運總覽</strong></p><div><span class="ov-private">${icon('lock', 14)}限定帳號</span><form action="/logout" method="post"><button type="submit" class="ov-logout">登出</button></form></div></div><main id="overview-main" class="ov-main"><header class="ov-page-heading"><div><p class="ov-eyebrow">日南稻站 · 數位營運</p><h1>數位監控中心</h1><p class="ov-intro"><span>從網站互動、版本變動，</span><span>到每天的營運紀錄。</span></p></div><a class="ov-button ov-button-primary" href="/sources">${icon('sources', 18)}檢查資料來源</a></header><section class="ov-filter-bar" aria-label="日期篩選"><div class="ov-range-shortcuts"><span>完整日期</span>${[7, 14, 30].map(days => `<a href="${url(safeFilter, { from: shift(yesterday, 1 - days), to: yesterday })}"${safeFilter.from === shift(yesterday, 1 - days) && safeFilter.to === yesterday ? ' class="is-selected" aria-current="true"' : ''}>近 ${days} 日</a>`).join('')}</div><form action="/integrations" method="get" class="ov-date-form"><label><span>起日</span><input type="date" name="from" value="${e(safeFilter.from)}" max="${e(yesterday)}" required></label><span class="ov-date-separator" aria-hidden="true">—</span><label><span>迄日</span><input type="date" name="to" value="${e(safeFilter.to)}" max="${e(yesterday)}" required></label>${safeFilter.source ? `<input type="hidden" name="source" value="${e(safeFilter.source)}">` : ''}<button type="submit" class="ov-button ov-button-dark">套用</button></form></section><div class="ov-meta-row"><p>${icon('clock', 15)}臺灣時間 · ${e(safeFilter.from)} — ${e(safeFilter.to)} · ${model.dates.length} 個完整日</p><p>最近數值日期 <strong>${unavailable ? '目前無法讀取' : model.latestDate ? e(model.latestDate) : '尚無資料'}</strong></p></div>${unavailable ? `<section class="ov-error" role="status"><div><h2>整合資料目前無法讀取</h2><p>目前無法讀取共用整合資料，各平台的數值與同步進度暫時無法確認。請重新讀取，或開啟來源健康檢查。</p></div><a class="ov-button ov-button-quiet" href="${url(safeFilter)}">重新讀取</a></section>` : ''}<section class="ov-kpis" aria-label="完整日核心指標">${model.metrics.map(metric => metricCard(metric, model, unavailable)).join('')}</section><section class="ov-insight" aria-labelledby="comparison-title"><div class="ov-insight-mark">${icon('trend', 22)}</div><div><h2 id="comparison-title">把流量與版本放在同一個時間軸</h2><p>${e(description)}各指標分開計量；同日變化不代表因果。</p></div><span class="ov-coverage-count">${unavailable ? '<strong>—</strong><small>目前無法確認</small>' : `<strong>${model.fullDays}</strong> / ${model.dates.length}<small>共同完整日</small>`}</span></section><div class="ov-chart-grid"><section class="ov-panel" aria-labelledby="traffic-title"><div class="ov-panel-title"><div><p class="ov-section-kicker">訪客與互動</p><h2 id="traffic-title">網站流量</h2></div><span class="ov-subtle-tag">GA4 · 官網</span></div><p class="ov-panel-description">相同日期，分開查看瀏覽次數與工作階段。</p>${model.metrics.slice(0, 2).map(metric => renderSeriesChart(metric, { unavailable })).join('')}<p class="ov-chart-note">× 未取得 · 圓點為觀測值 · 只有相鄰日期都有資料才連線</p></section><section class="ov-panel" aria-labelledby="change-title"><div class="ov-panel-title"><div><p class="ov-section-kicker">開發與發布</p><h2 id="change-title">版本變動</h2></div><span class="ov-subtle-tag">GitHub + Vercel</span></div><p class="ov-panel-description">提交包含合併；部署依建立日期計算。</p>${model.metrics.slice(2).map(metric => renderSeriesChart(metric, { bars: true, unavailable })).join('')}<p class="ov-chart-note">各圖採獨立刻度，不能直接以柱高比較不同指標。</p></section></div><details class="ov-aligned-data"><summary>查看圖表的每日數值 ${icon('file', 16)}</summary>${unavailable ? '<p class="ov-empty-message">整合資料讀取失敗，目前無法顯示每日數值。</p>' : dataTable(['臺灣日期', 'GA4 瀏覽（次）', '工作階段（個）', 'GitHub 提交（筆）', '官網部署（筆）'], comparisonRows, '圖表的完整日期與每日數值')}</details>${renderMonitorSections({feed:unavailable?null:feed,dates:model.dates,renderChart:renderSeriesChart,table:dataTable,metricColumns,unavailable})}<section class="ov-source-section" id="connections" aria-labelledby="sources-title"><div class="ov-section-heading"><div><p class="ov-section-kicker">資料連接</p><h2 id="sources-title">每個來源，進度看得見</h2><p>${unavailable ? '共用整合資料暫時無法讀取；各平台的數值與同步進度目前無法確認。' : '來源紀錄持續更新；已有彙總與即時連線驗證分開呈現。'}</p></div><a class="ov-text-link" href="/sources">來源檢查 ${icon('arrow', 18)}</a></div>${sourcesSummary}<div class="ov-sources-grid">${model.sources.map(source => sourceCard(source, unavailable)).join('')}</div></section>${renderCloudflare(cloudflare, safeFilter)}<div class="ov-operations-grid" id="operations">${renderSnapshots(model, unavailable)}${renderTimeline(model, unavailable)}</div>${renderDetails(model, safeFilter, unavailable)}<footer class="ov-footer"><p>Rinan Digital Intelligence <span>在往返之間，認識日南。</span></p><details><summary>統計口徑</summary><ul><li>核心圖表只使用「完整日」指標，時區為 Asia/Taipei；缺值保留空白。</li><li>有資料的日數與所選日數一起顯示。前後兩段期間都完整時，才計算變動率。</li><li>GA4 工作階段不是不重複人數；GitHub 提交不是工時，部署次數不是功能成果。</li><li>資料庫快照逐指標保留最新紀錄；累計計數器不能當作當日增量。</li><li>Cloudflare D1 的 UTC 日桶保留原口徑，不與臺灣完整日直接加總。</li></ul></details></footer></main></div></div>`;
}
