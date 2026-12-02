// 一句話預約解析器測試：node --test tests/booking-nl.test.mjs（Node 22.18+ 可直接載入 .ts）
import assert from 'node:assert/strict';
import test from 'node:test';
import { parseBookingText, normalize, cnToInt } from '../app/booking/test/lib/nl-parse.ts';

const spaces = [
  { id: 'indoor', name: '室內空間', short_name: '室內' },
  { id: 'outdoor', name: '戶外休憩區', short_name: '戶外' },
];
const categories = ['講座／分享會', '工作坊／課程', '放映／讀書會', '會議／共同工作', '團體參訪／導覽', '拍攝／採訪', '市集／展演', '聚會／其他'];
// 2026-12-02 是星期三
const opts = { today: '2026-12-02', spaces, categories, slotMinutes: 60, opens: '09:00', closes: '22:00' };
const parse = text => parseBookingText(text, opts);

test('中文數字與全形字', () => {
  assert.equal(cnToInt('二十五'), 25);
  assert.equal(cnToInt('十二'), 12);
  assert.equal(cnToInt('兩'), 2);
  assert.equal(cnToInt('一百二十'), 120);
  assert.equal(normalize('星期六下午兩點'), '週6下午2點');
  assert.equal(normalize('１２／２０　１４：００'), '12/20 14:00');
});

test('下週六下午兩點到五點，借室內辦讀書會，大約15人', () => {
  const r = parse('下週六下午兩點到五點，借室內辦讀書會，大約15人');
  assert.equal(r.date, '2026-12-12');
  assert.equal(r.start, '14:00');
  assert.equal(r.end, '17:00');
  assert.equal(r.attendees, 15);
  assert.deepEqual(r.spaceIds, ['indoor']);
  assert.equal(r.category, '放映／讀書會');
  assert.equal(r.title, '讀書會');
});

test('12/20 早上十點導覽，大約 25 位：沒寫結束時間時抓 2 小時', () => {
  const r = parse('12/20 早上十點導覽，大約 25 位');
  assert.equal(r.date, '2026-12-20');
  assert.equal(r.start, '10:00');
  assert.equal(r.end, '12:00');
  assert.equal(r.attendees, 25);
  assert.equal(r.category, '團體參訪／導覽');
  assert.ok(r.hints.some(h => h.includes('2 小時')));
});

test('這週日晚上 7 點放映兩小時', () => {
  const r = parse('這週日晚上 7 點放映兩小時');
  assert.equal(r.date, '2026-12-06');
  assert.equal(r.start, '19:00');
  assert.equal(r.end, '21:00');
  assert.equal(r.category, '放映／讀書會');
});

test('24 小時制、跨年日期、包場', () => {
  const r = parse('1月10日 13:00-18:00 包場辦市集 40人');
  assert.equal(r.date, '2027-01-10');
  assert.equal(r.start, '13:00');
  assert.equal(r.end, '18:00');
  assert.deepEqual(r.spaceIds, ['indoor', 'outdoor']);
  assert.equal(r.category, '市集／展演');
  assert.equal(r.attendees, 40);
});

test('上午十點到兩點會推到下午兩點；半點會對齊整點', () => {
  const a = parse('明天上午十點到兩點開會');
  assert.equal(a.date, '2026-12-03');
  assert.equal(a.start, '10:00');
  assert.equal(a.end, '14:00');
  const b = parse('後天 2點半到4點 戶外拍照');
  assert.equal(b.date, '2026-12-04');
  assert.equal(b.start, '14:00');
  assert.equal(b.end, '16:00');
  assert.deepEqual(b.spaceIds, ['outdoor']);
  assert.ok(b.hints.some(h => h.includes('下午')));
});

test('只寫時段與號數', () => {
  const r = parse('15號下午想借場地拍攝');
  assert.equal(r.date, '2026-12-15');
  assert.equal(r.start, '14:00');
  assert.equal(r.end, '17:00');
  assert.equal(r.category, '拍攝／採訪');
  const n = parse('下個月5號晚上同學會');
  assert.equal(n.date, '2027-01-05');
  assert.equal(n.start, '18:00');
  assert.equal(n.category, '聚會／其他');
});

test('人數範圍不會被誤判成時間', () => {
  const r = parse('12月24日 下午3點到5點 工作坊 20-30人');
  assert.equal(r.start, '15:00');
  assert.equal(r.end, '17:00');
  assert.equal(r.attendees, 30);
});

test('空白輸入', () => {
  assert.equal(parse('   ').found, 0);
});
