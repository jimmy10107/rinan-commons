import { labels, sectionDefinitions, shiftDate, sourceAvailable, taipeiDate } from './first-party.js';

export const escapeBehavior = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const esc = escapeBehavior;
const number = value => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
const fmt = value => value == null ? '—' : new Intl.NumberFormat('zh-TW', { maximumFractionDigits: 1 }).format(value);
const metric = { pages: 'views', features: 'interactions', performance: 'observations', viewport: 'observations', scroll: 'observations', transitions: 'transitions' };
const bands = { fast: '快速（小於1.5秒）', moderate: '一般（1.5–4秒）', slow: '緩慢（4秒以上）', small: '小視窗（小於640px）', medium: '中視窗（640–1023px）', large: '大視窗（1024px起）' };
const actionLabels = { map_view: '查看地圖', map_place: '選擇地點', map_route: '開啟路線', map_filter: '篩選地圖', map_search: '搜尋地圖', map_toggle: '切換圖層', book_open: '開啟書籍', book_share: '分享書籍', book_borrow_open: '點擊借閱入口', book_filter: '篩選書籍', book_search: '搜尋書籍', plant_model: '切換植物', plant_stage: '選擇植物階段', plant_download: '下載植物圖像', plant_model_ready: '模型載入完成' };
const qualityLabels = { received_events: '已收到事件', session_days: '工作階段日合計', recorded_days: '有事件的日期', events_without_sequence: '缺少順序代碼事件', events: '已保存事件', raw_events: '原始事件', page_views: '頁面瀏覽', sessions: '同日工作階段', events_with_sequence: '有順序代碼事件', without_sequence: '缺少順序代碼', unique_sessions: '工作階段代碼', duplicate_ids: '重複事件代碼', days_with_events: '有事件的日期', latest_event_age_seconds: '最後事件距今', age_seconds: '最後事件距今', raw_retention_days: '原始事件保存期', aggregate_retention_days: '每日彙總保存期' };
const unitLabels = { events: '次', 'session-days': '個', days: '日', seconds: '秒' };
const funnelLabels = { map: '地圖探索', maps: '地圖探索', books: '書籍探索', plants: '植物互動', page: '進入頁面', page_view: '進入頁面', map_place: '選擇地點', map_route: '開啟路線', book_open: '開啟書籍', book_share: '分享書籍', book_borrow_open: '點擊借閱入口', plant_stage: '選擇植物階段', plant_download: '下載植物圖像' };
export const sectionNotes = {
  trend: '依臺灣日期顯示已記錄事件。空白日不補零；同日工作階段以短期代碼計數，跨日相加稱為工作階段日合計。',
  pages: '瀏覽包含重新載入；可見停留只計算頁面可見且具有焦點的時間，不能視為專注閱讀時間。',
  heat: '視窗10×10網格，依頁面及尺寸分開。不是整頁座標或畫面重播，不能直接套在整頁截圖上。',
  features: '以固定功能及目標代碼統計，不儲存搜尋文字、表單內容或按鈕顯示文字。',
  scroll: '同一頁面到達各深度時記錄。短頁、重新進入與內容高度變化會影響觀察；不是讀完人數。',
  transitions: '同一瀏覽器分頁的短期工作階段內，依頁面事件順序彙整轉移。新分頁與不同網域不串成同一人。',
  funnels: '同日工作階段內依順序完成的行為流程；地圖、書籍與植物互動分開計算。操作完成不代表實際到訪、借閱或成交。',
  performance: '採瀏覽器頁面導覽的載入時間分級；單頁內部切頁不產生新的完整載入。這不是 Core Web Vitals 評分。',
  viewport: '視窗寬度分級的頁面觀察次數；不等同手機數量、裝置數或不重複訪客。',
  quality: '只呈現已接受事件的彙總及資料保存狀態。未收到事件可能是尚無操作、退出追蹤、阻擋或傳送失敗，不能單獨判定網站故障。',
};
function label(section, row) {
  switch (section) {
    case 'pages': return row.page;
    case 'features': return [row.page, actionLabels[row.action] || row.action, row.target].filter(Boolean).join(' · ');
    case 'performance': return row.page + ' · ' + (bands[row.load_band] || row.load_band);
    case 'viewport': return bands[row.viewport] || row.viewport;
    case 'scroll': return row.page + ' · ' + row.depth + '%';
    case 'transitions': return row.previous_page + ' → ' + row.page;
    default: return '';
  }
}
const sum = (rows, key) => rows.every(row => number(row[key]) !== null) ? rows.reduce((total, row) => total + row[key], 0) : null;
function metricCards(items, description = '') {
  return '<div class="fp-metrics">' + items.map(([name, value, unit = '']) => '<article><p>' + esc(name) + '</p><strong>' + fmt(value) + '</strong><small>' + esc(unit) + '</small></article>').join('') + '</div>' + (description ? '<p class="muted">' + esc(description) + '</p>' : '');
}
function trendCharts(rows, filter) {
  if (!filter) return '';
  const dates = [];
  for (let day = filter.from; day <= filter.to; day = shiftDate(day, 1)) dates.push(day);
  const byDay = new Map(rows.map(row => [row.day, row]));
  const charts = [['views', '每日瀏覽'], ['clicks', '每日控制元件點擊']].map(([key, title]) => {
    const values = dates.map(day => number(byDay.get(day)?.[key]));
    const max = Math.max(1, ...values.filter(value => value !== null));
    const x = index => 48 + (dates.length === 1 ? 330 : index * 660 / (dates.length - 1));
    const y = value => 150 - value / max * 112;
    const paths = values.map((value, index) => index > 0 && value !== null && values[index - 1] !== null ? '<line x1="' + x(index - 1) + '" y1="' + y(values[index - 1]) + '" x2="' + x(index) + '" y2="' + y(value) + '" class="fp-trend-line"/>' : '').join('');
    const points = values.map((value, index) => value === null ? '<text x="' + x(index) + '" y="154" text-anchor="middle" class="fp-missing">×</text>' : '<circle cx="' + x(index) + '" cy="' + y(value) + '" r="4" class="fp-trend-point"><title>' + dates[index] + '：' + fmt(value) + ' 次</title></circle>').join('');
    const ticks = [...new Set([0, Math.floor((dates.length - 1) / 2), dates.length - 1])].map(index => '<text x="' + x(index) + '" y="182" text-anchor="middle">' + dates[index].slice(5) + '</text>').join('');
    return '<figure class="fp-trend"><figcaption>' + title + '</figcaption><svg viewBox="0 0 760 198" role="img" aria-label="' + title + '；缺值不連線，完整數值見明細"><line x1="48" y1="150" x2="708" y2="150" class="fp-axis"/><text x="8" y="42">' + fmt(max) + '</text><text x="20" y="154">0</text>' + paths + points + ticks + '</svg></figure>';
  }).join('');
  return metricCards([['已記錄瀏覽', sum(rows, 'views'), '次'], ['控制元件點擊', sum(rows, 'clicks'), '次'], ['工作階段日合計', sum(rows, 'sessions'), '個'], ['可見停留', sum(rows, 'visible_ms') == null ? null : sum(rows, 'visible_ms') / 1000, '秒']], '合計僅使用回傳日期；工作階段日合計不等同整段期間的不重複訪客。')
    + charts + '<p class="muted">× 無回傳日期；相鄰日期都有觀測值才連線。各圖使用獨立刻度。</p>';
}
function renderFunnels(rows) {
  const groups = new Map();
  for (const row of rows) { if (!groups.has(row.funnel)) groups.set(row.funnel, []); groups.get(row.funnel).push(row); }
  return '<div class="fp-funnels">' + [...groups].map(([name, steps]) => {
    steps.sort((a, b) => a.step_order - b.step_order);
    const base = number(steps[0]?.sessions);
    return '<article><h3>' + esc(funnelLabels[name] || name) + '</h3><ol>' + steps.map((row, index) => {
      const count = number(row.sessions), previous = index ? number(steps[index - 1].sessions) : null;
      const rate = base > 0 && count !== null && count <= base ? (count / base * 100) : null;
      const loss = previous !== null && count !== null && previous >= count ? previous - count : null;
      return '<li><div><span>' + esc(funnelLabels[row.step] || row.step) + '</span><strong>' + fmt(count) + '</strong></div>' + (count !== null && base !== null ? '<meter min="0" max="' + Math.max(1, base) + '" value="' + Math.min(count, Math.max(1, base)) + '">' + fmt(count) + '</meter>' : '') + '<small>' + (rate !== null ? '占起點 ' + fmt(rate) + '%' : '起點不足，未計算比率') + (loss !== null ? ' · 較上一步減少 ' + fmt(loss) : '') + '</small></li>';
    }).join('') + '</ol></article>';
  }).join('') + '</div>';
}
export function renderBehaviorChart(section, rows, truncated = false, filter = null) {
  if (!rows.length) return '';
  if (section === 'trend') return trendCharts(rows, filter);
  if (section === 'funnels') return renderFunnels(rows);
  if (section === 'quality') return metricCards(rows.map(row => [qualityLabels[row.metric] || row.metric, number(row.value), unitLabels[row.unit] || row.unit]));
  if (section === 'heat') {
    const groups = new Map();
    for (const row of rows) {
      if (!Number.isInteger(row.grid_x) || !Number.isInteger(row.grid_y) || row.grid_x < 0 || row.grid_x > 9 || row.grid_y < 0 || row.grid_y > 9 || number(row.clicks) === null) continue;
      const key = JSON.stringify([row.page, row.viewport]);
      if (!groups.has(key)) groups.set(key, Array(100).fill(0));
      groups.get(key)[row.grid_y * 10 + row.grid_x] += row.clicks;
    }
    const charts = [...groups.entries()].slice(0, 6).map(([key, cells]) => {
      const [page, viewport] = JSON.parse(key), max = Math.max(1, ...cells);
      return '<figure class="fp-heat"><figcaption>' + esc(page) + ' · ' + esc(bands[viewport] || viewport) + '</figcaption><svg viewBox="0 0 200 200" role="img" aria-label="點擊熱區10乘10網格">' + cells.map((n, index) => '<rect x="' + (index % 10 * 20) + '" y="' + (Math.floor(index / 10) * 20) + '" width="19" height="19" rx="2" fill="#b44d31" fill-opacity="' + (n ? (.15 + .85 * n / max).toFixed(3) : '.04') + '"><title>' + fmt(n) + ' 次</title></rect>').join('') + '</svg><small>最高格 ' + fmt(max === 1 && !cells.some(Boolean) ? 0 : max) + ' 次；各圖獨立色階。</small></figure>';
    });
    return '<div class="fp-heat-grid">' + charts.join('') + '</div><p class="muted">最多顯示6組頁面／尺寸；空格表示此次回傳無該格事件。' + (truncated ? '結果已截斷，熱區可能不完整。' : '') + '</p>';
  }
  const key = metric[section];
  if (!key) return '';
  const top = [...rows].sort((a, b) => (number(b[key]) ?? -1) - (number(a[key]) ?? -1)).slice(0, 12);
  const max = Math.max(1, ...top.map(row => number(row[key]) ?? 0));
  const bars = top.map(row => '<div class="fp-bar"><div><span>' + esc(label(section, row)) + '</span><strong>' + fmt(number(row[key])) + '</strong></div>' + (number(row[key]) === null ? '' : '<meter min="0" max="' + max + '" value="' + row[key] + '">' + fmt(row[key]) + '</meter>') + '</div>').join('');
  const totals = section === 'pages' ? metricCards([['瀏覽次數', sum(rows, 'views')], ['控制元件點擊', sum(rows, 'clicks')], ['可見停留秒數', sum(rows, 'visible_ms') == null ? null : sum(rows, 'visible_ms') / 1000]], '回傳頁面合計' + (truncated ? '（部分結果）' : '') + '；不是訪客人數。') : '';
  return totals + '<div class="fp-bars">' + bars + '</div><p class="muted">最多顯示12組；完整回傳明細見下方。</p>';
}
export function behaviorTableRows(section, result) {
  return result.rows.map(row => sectionDefinitions[section].keys.map(key => row[key] ?? '—'));
}
export function behaviorMetadata(filter, result, prior = null) {
  const coverage = result.coverage || {};
  return [
    ['起日', filter.from], ['迄日', filter.to], ['時區', 'Asia/Taipei'], ['分析項目', sectionDefinitions[filter.section].label],
    ['網站', (filter.site || 'www') + '.rinancommons.com'], ['資料來源', '自主事件 / Cloudflare D1'], ['資料狀態', result.state], ['截斷', result.truncated ? '前500組' : '否'],
    ['全站首次收到事件', coverage.first_event_at ?? '未回傳'], ['全站最後收到事件', coverage.last_event_at ?? '未回傳'],
    ['最近彙總', coverage.last_rollup_at ?? '未回傳'], ['原始事件保存天數', coverage.retention_days ?? '未回傳'],
    ['每日彙總保存天數', coverage.aggregate_retention_days ?? '未回傳'], ['口徑', sectionNotes[filter.section]],
    ['完整性', '此匯出為已收集事件；不代表所有訪客或操作。尚未設定、退出追蹤、阻擋與傳送失敗不會補零。'],
    ...(prior ? [['比較前期起日', prior.from], ['比較前期迄日', prior.to], ['比較前期狀態', prior.result.state], ['比較前期截斷', prior.result.truncated ? '前500組' : '否']] : []),
  ];
}
export function renderCoverage(result) {
  const coverage = result.coverage || {}, date = value => value ? new Intl.DateTimeFormat('zh-TW', { timeZone: 'Asia/Taipei', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) : '尚未回傳';
  return '<details class="fp-coverage" data-refresh-key="coverage"><summary>收集範圍與保存狀態</summary><dl>' + [
    ['全站首次收到', date(coverage.first_event_at)], ['全站最近收到', date(coverage.last_event_at)], ['最近彙總', date(coverage.last_rollup_at)],
    ['原始事件', coverage.retention_days ? coverage.retention_days + ' 日' : '尚未回傳'], ['每日彙總', coverage.aggregate_retention_days ? coverage.aggregate_retention_days + ' 日' : '尚未回傳'],
  ].map(([key, value]) => '<div><dt>' + esc(key) + '</dt><dd>' + esc(value) + '</dd></div>').join('') + '</dl><p class="muted">首次與最近收到事件是收集紀錄，不代表期間內持續有人瀏覽，也不證明沒有傳送中斷。</p></details>';
}
export function comparisonRows(filter, result, previous, today = taipeiDate()) {
  if (!previous || !sourceAvailable(result) || !sourceAvailable(previous.result)) return [];
  const keys = filter.section === 'trend' || filter.section === 'pages' ? ['views', 'clicks', 'visible_ms']
    : filter.section === 'heat' ? ['clicks'] : metric[filter.section] ? [metric[filter.section]] : [];
  const firstAt = Date.parse(result.coverage?.first_event_at || previous.result.coverage?.first_event_at || '');
  const complete = !result.truncated && !previous.result.truncated && filter.to < today
    && Number.isFinite(firstAt) && firstAt <= Date.parse(previous.from + 'T00:00:00+08:00');
  return keys.map(key => {
    const current = sum(result.rows, key), before = sum(previous.result.rows, key);
    const change = complete && current !== null && before > 0 ? ((current - before) / before * 100) : null;
    return [labels[key], current, before, change === null ? '資料不足，未計算' : (change > 0 ? '+' : '') + fmt(change) + '%'];
  });
}
export function exportCsv(headers, rows) {
  // Excel-compatible text. An untrusted string can never become a formula.
  const cell = value => {
    let text = value == null ? '' : String(value);
    if (typeof value !== 'number' && /^[\s]*[=+@\-]/.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"', '""') + '"';
  };
  return '\uFEFF' + [headers, ...rows].map(row => row.map(cell).join(',')).join('\r\n') + '\r\n';
}
