import test from 'node:test';
import assert from 'node:assert/strict';
import { renderBehaviorChart, comparisonRows, exportCsv, behaviorMetadata } from './behavior-view.js';

test('empty results do not fabricate charts', () => assert.equal(renderBehaviorChart('pages', []), ''));
test('page totals and escaped labels keep missing values and truncation visible', () => {
  const html = renderBehaviorChart('pages', [{ page: '<script>', views: 4, clicks: 2, visible_ms: null }], true);
  assert.match(html, /&lt;script&gt;/);
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /部分結果/);
  assert.match(html, /<strong>—<\/strong>/);
});
test('heat map has 100 cells and separates viewport groups', () => {
  const html = renderBehaviorChart('heat', [{ page: '/', viewport: 'small', grid_x: 1, grid_y: 2, clicks: 5 }, { page: '/', viewport: 'large', grid_x: 1, grid_y: 2, clicks: 7 }]);
  assert.equal((html.match(/<rect /g) || []).length, 200);
});
test('trend does not connect across a missing date or fabricate its zero', () => {
  const html = renderBehaviorChart('trend', [{ day: '2026-12-01', views: 3, clicks: 2, sessions: 1, visible_ms: 0 }, { day: '2026-12-03', views: 5, clicks: 4, sessions: 3, visible_ms: 1000 }], false, { from: '2026-12-01', to: '2026-12-03' });
  assert.equal((html.match(/class="fp-trend-line"/g) || []).length, 0);
  assert.equal((html.match(/class="fp-missing"/g) || []).length, 2);
  assert.match(html, /工作階段日合計/);
});
test('funnels keep order, avoid division by zero and identify observed actions', () => {
  const html = renderBehaviorChart('funnels', [{ funnel: 'books', step: 'book_share', step_order: 3, sessions: 1 }, { funnel: 'books', step: 'page_view', step_order: 1, sessions: 10 }, { funnel: 'books', step: 'book_open', step_order: 2, sessions: 4 }]);
  assert.ok(html.indexOf('進入頁面') < html.indexOf('開啟書籍'));
  assert.ok(html.indexOf('開啟書籍') < html.indexOf('分享書籍'));
  assert.match(html, /較上一步減少 6/);
  assert.match(html, /占起點 10%/);
  const empty = renderBehaviorChart('funnels', [{ funnel: 'maps', step: 'page_view', step_order: 1, sessions: 0 }]);
  assert.match(empty, /起點不足/);
  assert.doesNotMatch(empty, /NaN|Infinity/);
});
test('period percentages require comparable ranges after first collection and positive denominator', () => {
  const filter = { from: '2026-12-08', to: '2026-12-10', section: 'pages' };
  const result = { state: '已取得', rows: [{ views: 10, clicks: 4, visible_ms: 2000 }], coverage: { first_event_at: '2026-12-01T00:00:00Z' } };
  const prior = { from: '2026-12-05', to: '2026-12-07', result: { ...result, rows: [{ views: 5, clicks: 0, visible_ms: 1000 }] } };
  assert.equal(comparisonRows(filter, result, prior, '2026-12-13')[0][3], '+100%');
  assert.equal(comparisonRows(filter, result, prior, '2026-12-13')[1][3], '資料不足，未計算');
  assert.equal(comparisonRows(filter, { ...result, truncated: true }, prior, '2026-12-13')[0][3], '資料不足，未計算');
  assert.equal(comparisonRows(filter, result, prior, '2026-12-10')[0][3], '資料不足，未計算');
  assert.deepEqual(comparisonRows(filter, result, { ...prior, result: { state: '授權失敗', rows: [] } }), []);
});
test('CSV quotes cells, preserves zero, blocks spreadsheet formulas and exports scope', () => {
  const csv = exportCsv(['欄位', '值'], [['=HYPERLINK("bad")', 0], ['note', '+secret'], ['x', 'a,b\nc']]);
  assert.match(csv, /"'=HYPERLINK/);
  assert.match(csv, /"'\+secret"/);
  assert.match(csv, /,"0"/);
  assert.match(csv, /"a,b\nc"/);
  const metadata = behaviorMetadata({ from: '2026-12-01', to: '2026-12-10', section: 'funnels' }, { state: '已取得', rows: [], coverage: {}, truncated: true });
  assert.ok(metadata.some(row => row[0] === '截斷' && row[1] === '前500組'));
  assert.ok(metadata.some(row => row[1].includes?.('不代表實際到訪')));
});
