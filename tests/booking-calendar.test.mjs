// 公開「場地行事曆」整理邏輯測試：node --test tests/booking-calendar.test.mjs（Node 22.18+ 可直接載入 .ts）
import assert from 'node:assert/strict';
import test from 'node:test';
import { agenda, markDays } from '../app/booking/test/lib/agenda.ts';

const order = ['indoor', 'outdoor'];
// 臺灣時間 = UTC+8
const ev = (space_id, day, from, to, state, title = null) => ({
  space_id, state, title,
  starts_at: new Date(`${day}T${from}:00+08:00`).toISOString(),
  ends_at: new Date(`${day}T${to}:00+08:00`).toISOString(),
});

test('依日期、時間排序，包場（同時段兩個空間）併成一列', () => {
  const list = agenda([
    ev('outdoor', '2026-12-20', '14:00', '16:00', 'booked', '市集'),
    ev('indoor', '2026-12-20', '14:00', '16:00', 'booked', '市集'),
    ev('indoor', '2026-12-20', '09:00', '11:00', 'booked', '讀書會'),
    ev('indoor', '2026-12-19', '18:00', '20:00', 'pending'),
  ], { order });
  assert.deepEqual(list.map(x => [x.date, x.from, x.to, x.spaceIds.join('+'), x.state, x.title]), [
    ['2026-12-19', 1080, 1200, 'indoor', 'pending', null],
    ['2026-12-20', 540, 660, 'indoor', 'booked', '讀書會'],
    ['2026-12-20', 840, 960, 'indoor+outdoor', 'booked', '市集'],
  ]);
});

test('審核中的時段絕不帶活動名稱；核准但沒公開的也沒有名稱', () => {
  const [a, b] = agenda([
    ev('indoor', '2026-12-21', '10:00', '12:00', 'pending', '不該出現'),
    ev('outdoor', '2026-12-21', '13:00', '15:00', 'booked', null),
  ], { order });
  assert.equal(a.title, null);
  assert.equal(b.title, null);
  assert.equal(b.state, 'booked');
});

test('只看某一天、某些空間', () => {
  const events = [
    ev('indoor', '2026-12-22', '10:00', '12:00', 'booked', 'A'),
    ev('outdoor', '2026-12-22', '10:00', '12:00', 'booked', 'B'),
    ev('indoor', '2026-12-23', '10:00', '12:00', 'booked', 'C'),
  ];
  assert.deepEqual(agenda(events, { order, date: '2026-12-22', spaceIds: ['indoor'] }).map(x => x.title), ['A']);
  assert.deepEqual(agenda(events, { order, date: '2026-12-22' }).map(x => x.title), ['A', 'B']);
});

test('借到午夜：結束時間算當天 24:00', () => {
  const [x] = agenda([ev('indoor', '2026-12-24', '20:00', '23:00', 'booked', '平安夜')].map(e => ({ ...e, ends_at: new Date('2026-12-25T00:00:00+08:00').toISOString() })), { order });
  assert.equal(x.date, '2026-12-24');
  assert.equal(x.to, 24 * 60);
});

test('公開資料只用到時間、空間、狀態與名稱', () => {
  const [x] = agenda([{ ...ev('indoor', '2026-12-26', '10:00', '11:00', 'booked', '講座'), phone: '0912345678', email: 'a@b.c', contact_name: '王小明' }], { order });
  assert.deepEqual(Object.keys(x).sort(), ['date', 'from', 'key', 'spaceIds', 'state', 'title', 'to']);
  assert.doesNotMatch(JSON.stringify(x), /0912345678|a@b\.c|王小明/);
});

test('月曆小圓點：已借出排在審核中前面', () => {
  const marks = markDays(agenda([
    ev('indoor', '2026-12-27', '10:00', '11:00', 'pending'),
    ev('outdoor', '2026-12-27', '13:00', '14:00', 'booked', 'X'),
    ev('indoor', '2026-12-28', '10:00', '11:00', 'booked', 'Y'),
  ], { order }));
  assert.deepEqual(marks.get('2026-12-27'), ['booked', 'pending']);
  assert.deepEqual(marks.get('2026-12-28'), ['booked']);
  assert.equal(marks.has('2026-12-29'), false);
});
