import assert from 'node:assert/strict';
import { test } from 'node:test';
import { overviewFilter, overviewModel, renderOverview, renderSeriesChart, selectOverviewRows } from './overview.js';

const NOW = new Date('2026-12-11T04:00:00Z');
const row = (date, source, scope, metric, value, kind = '完整日', unit = '次') =>
  [date, kind, source, scope, metric, value, unit, '測試來源', 'https://example.com/metric', '測試資料'];
const view = (date, value, kind) => row(date, 'GA4', 'www.rinancommons.com', '頁面瀏覽', value, kind);
const feed = rows => ({ rows, state: [] });

test('overview defaults to complete Taiwan days and rejects invalid, future or oversized ranges', () => {
  assert.deepEqual(overviewFilter({}, NOW), { from: '2026-12-04', to: '2026-12-10', source: '', page: '' });
  assert.deepEqual(overviewFilter({}, new Date('2026-12-10T16:01:00Z')), overviewFilter({}, NOW));
  assert.equal(overviewFilter({ from: '2026-12-10', to: '2026-12-11' }, NOW), null);
  assert.equal(overviewFilter({ from: '2026-11-31' }, NOW), null);
  assert.equal(overviewFilter({ from: '2026-11-09', to: '2026-12-10' }, NOW), null);
  assert.ok(overviewFilter({ from: '2026-11-10', to: '2026-12-10' }, NOW));
  assert.equal(overviewFilter({ source: ['GA4'] }, NOW), null);
  assert.equal(overviewFilter({ source: 'GA4\nsecret' }, NOW), null);
});

test('KPI counts observed complete days, excludes other properties and does not equate missing with zero', () => {
  const data = feed([
    view('2026-12-09', 12), view('2026-12-10', null), view('2026-12-09', 999, '當下快照'),
    row('2026-12-10', 'GA4', 'another-host.example', '頁面瀏覽', 999),
    row('2026-12-09', 'Vercel', '官網', '正式部署建立數', 0),
    row('2026-12-09', 'Vercel', '其他網站', '正式部署建立數', 50),
  ]);
  const model = overviewModel(data, { from: '2026-12-09', to: '2026-12-10', source: '' });
  assert.equal(model.metrics[0].value, 12);
  assert.equal(model.metrics[0].observed, 1);
  assert.equal(model.metrics[0].expected, 2);
  assert.equal(model.metrics[0].series[1].value, null);
  assert.equal(model.metrics[1].value, null);
  assert.equal(model.metrics[3].value, 0);
  assert.equal(model.metrics[3].observed, 1);
  assert.equal(model.metrics[0].change, null);
  assert.equal(model.fullDays, 0);
});

test('period percentage requires complete matching intervals and a positive baseline', () => {
  const filter = { from: '2026-12-09', to: '2026-12-10', source: '' };
  const previous = [view('2026-12-07', 10), view('2026-12-08', 10)];
  const complete = overviewModel(feed([...previous, view('2026-12-09', 20), view('2026-12-10', 10)]), filter);
  assert.equal(complete.metrics[0].change, 50);
  assert.equal(complete.previousFrom, '2026-12-07');
  assert.equal(complete.previousTo, '2026-12-08');
  const partial = overviewModel(feed([...previous, view('2026-12-09', 20)]), filter);
  assert.equal(partial.metrics[0].comparable, false);
  assert.equal(partial.metrics[0].change, null);
  const zeroBaseline = overviewModel(feed([view('2026-12-07', 0), view('2026-12-08', 0), view('2026-12-09', 20), view('2026-12-10', 10)]), filter);
  assert.equal(zeroBaseline.metrics[0].comparable, true);
  assert.equal(zeroBaseline.metrics[0].change, null);
});

test('SVG breaks its line across a missing day while retaining measured zero', () => {
  const model = overviewModel(feed([view('2026-12-08', 0), view('2026-12-10', 5)]), { from: '2026-12-08', to: '2026-12-10' });
  const svg = renderSeriesChart(model.metrics[0]);
  const path = svg.match(/<path d="([^"]+)" class="ov-chart-line"/)[1];
  assert.equal((path.match(/M/g) || []).length, 2);
  assert.equal(path.includes('L'), false);
  assert.equal((svg.match(/class="ov-chart-dot"/g) || []).length, 2);
  assert.match(svg, /2026-12-09：未取得/);
  assert.match(svg, /2026-12-08 · 頁面瀏覽 0 次/);
});

test('detail selection and exports use exact source and date matches; unknown source stays empty', () => {
  const data = feed([view('2026-12-09', 4), view('2026-12-10', 7), row('2026-12-10', 'GitHub', 'rinan-commons/main', 'Commit（含合併）', 2)]);
  const filter = { from: '2026-12-10', to: '2026-12-10', source: 'GA4' };
  assert.deepEqual(selectOverviewRows(data, filter), [data.rows[1]]);
  assert.deepEqual(selectOverviewRows(data, { ...filter, source: 'Unknown' }), []);
  const html = renderOverview({ feed: data, filter, now: NOW });
  assert.match(html, /\/integrations\/export\.xlsx\?from=2026-12-10&amp;to=2026-12-10&amp;source=GA4/);
});

test('untrusted feed labels and source URLs cannot become active HTML', () => {
  const malicious = row('2026-12-10', 'GA4', 'www.rinancommons.com', '<script>alert(1)</script>', 1);
  malicious[8] = 'javascript:alert(1)';
  malicious[9] = '<img src=x onerror=alert(2)>';
  const data = { rows: [malicious], state: [['GA4', '<img src=x>', 'ok', 'next', 'javascript:alert(3)']] };
  const html = renderOverview({ feed: data, filter: { from: '2026-12-10', to: '2026-12-10' }, now: NOW });
  assert.ok(!html.includes('<script>'));
  assert.ok(!html.includes('<img src=x'));
  assert.ok(!html.includes('href="javascript:'));
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(html, /&lt;img src=x onerror=alert\(2\)&gt;/);
});

test('snapshot capacity requires the same scope and date and uses the observed maximum', () => {
  const snapshot = (date, metric, value) => row(date, 'Supabase', 'rinan-commons-os', metric, value, '當下快照', '個');
  const data = feed([snapshot('2026-12-11', '目前連線', 4), snapshot('2026-12-11', '最大連線設定', 40)]);
  const options = { filter: { from: '2026-12-10', to: '2026-12-10' }, now: NOW };
  const html = renderOverview({ ...options, feed: data });
  assert.match(html, /<meter min="0" max="40" value="4">10%<\/meter>/);
  const mismatch = renderOverview({ ...options, feed: feed([snapshot('2026-12-11', '目前連線', 4), snapshot('2026-12-10', '最大連線設定', 40)]) });
  assert.ok(!mismatch.includes('<meter'));
  const otherScope = snapshot('2026-12-11', '最大連線設定', 500);
  otherScope[3] = 'other-project';
  assert.ok(!renderOverview({ ...options, feed: feed([data.rows[0], otherScope]) }).includes('<meter'));
});

test('Cloudflare keeps its exact period, null and measured zero outside GA4 totals', () => {
  const html = renderOverview({ feed: feed([view('2026-12-10', 7)]), filter: { from: '2026-12-10', to: '2026-12-10' }, now: NOW,
    cloudflare: [{ name: 'Cloudflare D1', state: '已取得', period: '2026-12-10（UTC）', values: [['讀取', 0, '次'], ['延遲', null, 'ms']] }] });
  assert.match(html, /2026-12-10（UTC）/);
  assert.match(html, /<dt>讀取<\/dt><dd>0 <span>次<\/span>/);
  assert.match(html, /<dt>延遲<\/dt><dd>— <span>ms<\/span>/);
  assert.match(html, /ov-kpi-value">7<span>次/);
});

test('deployment timeline follows observed READY timestamps, not SHA ordering', () => {
  const early = row('2026-12-10', 'Vercel', '官網 / aaaaaaa', '建置至 READY 秒數', 6, '版本事件', '秒');
  early[9] = 'READY 2026-12-10 09:00:00（臺灣時間）';
  const late = row('2026-12-10', 'Vercel', '官網 / bbbbbbb', '建置至 READY 秒數', 8, '版本事件', '秒');
  late[9] = 'READY 2026-12-10 15:00:00（臺灣時間）';
  const model = overviewModel(feed([early, late]), { from: '2026-12-10', to: '2026-12-10' });
  assert.deepEqual(model.deployments, [late, early]);
});

test('a failed shared feed does not report eight disconnected sources or zero coverage', () => {
  const options = { filter: { from: '2026-12-10', to: '2026-12-10' }, now: NOW };
  for (const error of [undefined, true, 'integration_http_403']) {
    const html = renderOverview({ ...options, feed: null, error,
      cloudflare: [{ name: 'Cloudflare D1', state: '已取得', period: '2026-12-10（UTC）', values: [['讀取', 0, '次']] }] });
    const cards = [...html.matchAll(/<article class="ov-source">[\s\S]*?<\/article>/g)];
    assert.equal(cards.length, 8);
    for (const [card] of cards) {
      assert.match(card, /整合資料讀取失敗/);
      assert.match(card, /目前無法確認來源狀態/);
      assert.ok(!card.includes('待取得資料'));
      assert.ok(!card.includes('尚未收到這個來源的整合進度'));
      assert.ok(!card.includes('尚無已核實數值'));
    }
    assert.ok(!html.includes('0 / 8'));
    assert.ok(!html.includes('已取得 0/1 日'));
    assert.ok(!html.includes('這段期間尚無部署紀錄'));
    assert.ok(!html.includes('>0 筆<'));
    assert.ok(!html.includes('integration_http_403'));
    assert.match(html, /<dt>讀取<\/dt><dd>0 <span>次<\/span>/);
    assert.match(html, /2026-12-10（UTC）/);
  }
});

test('a successfully read empty feed remains distinct from a read failure', () => {
  const html = renderOverview({ feed: feed([]), filter: { from: '2026-12-10', to: '2026-12-10' }, now: NOW });
  assert.match(html, /<strong>0 \/ 8<\/strong> 個來源已有數值/);
  assert.match(html, /待取得資料/);
  assert.match(html, /尚未收到這個來源的整合進度/);
  assert.ok(!html.includes('整合資料讀取失敗'));
});

test('a successful feed keeps observed source status and values after failure-state changes', () => {
  const data = { rows: [view('2026-12-10', 7)], state: [['GA4', '已有日報', '完成讀取', '持續同步', 'https://example.com/status']] };
  const html = renderOverview({ feed: data, filter: { from: '2026-12-10', to: '2026-12-10' }, now: NOW });
  assert.match(html, /<strong>1 \/ 8<\/strong> 個來源已有數值/);
  assert.match(html, /ov-kpi-value">7<span>次/);
  assert.match(html, /已有日報/);
  assert.match(html, /完成讀取/);
  assert.ok(!html.includes('整合資料讀取失敗'));
});
