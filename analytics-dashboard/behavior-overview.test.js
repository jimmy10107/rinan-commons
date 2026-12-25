import test from 'node:test';
import assert from 'node:assert/strict';
import { renderVisualOverview, readablePage, overviewSections } from './behavior-overview.js';

const filter={from:'2026-12-07',to:'2026-12-13',compare:false};
const good=rows=>({state:rows.length?'已取得':'期間無回傳事件',rows,truncated:false,coverage:{last_event_at:'2026-12-13T05:00:00Z'}});
function source(){
 return {
  trend:good([{day:'2026-12-13',views:35,clicks:28,visible_ms:70000,sessions:20}]),
  pages:good([{page:'/maps/',views:15,clicks:10,visible_ms:30000},{page:'/books/',views:10,clicks:8,visible_ms:25000},{page:'/stories/example-1/',views:10,clicks:10,visible_ms:15000}]),
  features:good([{page:'/maps/',action:'map_place',target:'station',interactions:8},{page:'/plants/',action:'plant_stage',target:'stage',interactions:6},{page:'/books/',action:'book_open',target:'book',interactions:2}]),
  funnels:good([{funnel:'books',step:'進入書架',step_order:1,sessions:10},{funnel:'books',step:'查看書籍',step_order:2,sessions:6},{funnel:'books',step:'點擊借閱入口',step_order:3,sessions:3}]),
 };
}
test('visual overview is compiled only from the four actual report types',()=>{
 assert.deepEqual(overviewSections,['trend','pages','features','funnels']);
 const html=renderVisualOverview(source(),filter);
 for(const title of ['Rinan Behavioral Analytics','頁面瀏覽','功能互動','熱門頁面','九里互動地圖','線上書架','使用流程漏斗','書籍與閱讀'])assert.ok(html.includes(title),title);
 assert.ok(html.includes('35'));
 assert.ok(html.includes('16')); // total feature_interaction
 assert.ok(html.includes('60%'));
 assert.ok(html.includes('30%'));
 assert.ok(!html.includes('1,284')&&!html.includes('8,492')&&!html.includes('68.4%'));
 assert.doesNotMatch(html,/<span>借閱成功<\/span>/);
 assert.match(html,/點擊借閱入口不代表借閱成功/); // only caveat, never a conversion event
});
test('missing reports show dashes, not fabricated zeros',()=>{
 const reports=source();
 reports.trend={state:'授權失敗',rows:[],truncated:false,coverage:{}};
 reports.features={state:'期間無回傳事件',rows:[],truncated:false,coverage:{}};
 const html=renderVisualOverview(reports,filter);
 assert.match(html,/授權失敗/);
 assert.match(html,/—/);
 assert.match(html,/目前沒有符合期間的事件/);
 assert.doesNotMatch(html,/1,284|8,492|68\.4%/);
});
test('truncation never uses partial rows as complete KPI totals',()=>{
 const reports=source();
 reports.trend.truncated=true;
 const html=renderVisualOverview(reports,filter);
 assert.match(html,/部分來源沒有完整結果/);
 assert.match(html,/—/);
 assert.doesNotMatch(html,/>35<span> 次/);
});
test('all external result values are escaped and no scripts are emitted',()=>{
 const reports=source();
 reports.pages.rows=[{page:'<script>alert(1)</script>',views:4,clicks:2,visible_ms:1000}];
 reports.funnels.rows=[{funnel:'books',step:'<svg onload=alert(1)>',step_order:1,sessions:4}];
 const html=renderVisualOverview(reports,filter);
 assert.match(html,/&lt;script&gt;/);
 assert.match(html,/&lt;svg onload=alert\(1\)&gt;/);
 assert.doesNotMatch(html,/<script>|<svg onload/);
});
test('label unknown page deterministically and keep counts as events not people',()=>{
 assert.equal(readablePage('/maps/'),'九里互動地圖');
 assert.equal(readablePage('/stories/tea-farm/'),'人物與地方故事 · tea-farm');
 const html=renderVisualOverview(source(),filter);
 assert.ok(html.includes('短期工作階段（日合計）'));
 assert.ok(!html.includes('500 人')&&!html.includes('瀏覽人數'));
});
test('funnel with zero initial sessions does not claim 100 percent',()=>{
 const reports=source();reports.funnels.rows=[{funnel:'books',step:'進入書架',step_order:1,sessions:0},{funnel:'books',step:'點擊借閱入口',step_order:2,sessions:0}];
 const html=renderVisualOverview(reports,filter);
 assert.doesNotMatch(html,/NaN|Infinity/);
 assert.match(html,/fp-v-track-empty/);
 const funnelPart=html.split('class="fp-v-funnels"')[1]?.split('fp-v-foot')[0]||'';
 assert.doesNotMatch(funnelPart, /100%/);
});
