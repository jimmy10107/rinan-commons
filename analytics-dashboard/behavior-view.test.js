import test from 'node:test';
import assert from 'node:assert/strict';
import {renderBehaviorChart} from './behavior-view.js';
test('empty results do not fabricate charts',()=>assert.equal(renderBehaviorChart('pages',[]),''));
test('page totals and escaped labels',()=>{const html=renderBehaviorChart('pages',[{page:'<script>',views:4,clicks:2,visible_ms:1000}],true);assert.ok(html.includes('&lt;script&gt;'));assert.ok(!html.includes('<script>'));assert.ok(html.includes('部分結果'));});
test('heat map has 100 cells and separates viewport groups',()=>{const html=renderBehaviorChart('heat',[{page:'/',viewport:'small',grid_x:1,grid_y:2,clicks:5},{page:'/',viewport:'large',grid_x:1,grid_y:2,clicks:7}]);assert.equal((html.match(/<rect /g)||[]).length,200);});
