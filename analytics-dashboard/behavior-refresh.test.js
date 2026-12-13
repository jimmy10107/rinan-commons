import test from 'node:test';
import assert from 'node:assert/strict';
import { createRefreshController } from './public/behavior-refresh.js';

const success = { ok: true, status: 200, data: { ok: true, html: '<p>aggregate fixture</p>', read_at: '2026-12-13T05:00:00Z', last_event_at: '2026-12-13T04:59:00Z', live_enabled: true } };
function fixture(load, liveEnabled = true) {
  const states = [], data = [], timers = new Map(); let next = 0, visible = true;
  const controller = createRefreshController({ load, onData: value => data.push(value), onState: value => states.push(value), liveEnabled,
    visible: () => visible, setTimer: (fn, ms) => { timers.set(++next, { fn, ms }); return next; }, clearTimer: id => timers.delete(id) });
  return { controller, states, data, timers, visible: value => { visible = value; controller.visibilityChanged(); }, fire: async () => {
    const [id, timer] = timers.entries().next().value; timers.delete(id); timer.fn(); await Promise.resolve(); await Promise.resolve();
  } };
}
test('today polling waits five seconds, does not overlap and applies one successful response', async () => {
  let calls = 0, resolve;
  const f = fixture(() => { calls++; return new Promise(done => { resolve = done; }); });
  f.controller.start();
  assert.equal(calls, 0);
  assert.equal([...f.timers.values()][0].ms, 5000);
  await f.fire();
  f.controller.refresh();
  assert.equal(calls, 1);
  resolve(success);
  await Promise.resolve(); await Promise.resolve();
  assert.equal(f.data.length, 1);
  assert.equal(f.states.at(-1).phase, 'success');
  assert.equal([...f.timers.values()][0].ms, 5000);
  f.controller.dispose(); assert.equal(f.timers.size, 0);
});
test('hidden and paused views cancel requests and ignore late responses, manual refresh stays possible', async () => {
  const requests = [];
  const f = fixture(signal => new Promise(resolve => requests.push({ signal, resolve })));
  f.controller.start();
  const first = f.controller.refresh();
  f.visible(false);
  assert.equal(requests[0].signal.aborted, true);
  requests[0].resolve(success); await first;
  assert.equal(f.data.length, 0);
  assert.equal(f.timers.size, 0);
  f.visible(true); assert.equal(requests.length, 2);
  f.controller.toggle(); assert.equal(requests[1].signal.aborted, true);
  requests[1].resolve(success); await Promise.resolve();
  assert.equal(f.timers.size, 0);
  const manual = f.controller.refresh(); assert.equal(requests.length, 3);
  requests[2].resolve(success); await manual;
  assert.equal(f.data.length, 1);
  assert.equal(f.states.at(-1).paused, true);
  assert.equal(f.timers.size, 0);
});
test('failures preserve previous results and retry with bounded backoff; success resets it', async () => {
  let failure = false;
  const f = fixture(async () => failure ? { ok: false, status: 503 } : success);
  await f.controller.refresh();
  assert.equal(f.data.length, 1);
  failure = true;
  for (const delay of [10000, 20000, 40000, 60000, 60000]) {
    await f.controller.refresh();
    assert.equal(f.states.at(-1).phase, 'error');
    assert.equal([...f.timers.values()][0].ms, delay);
    assert.equal(f.data.length, 1);
  }
  failure = false; await f.controller.refresh();
  assert.equal([...f.timers.values()][0].ms, 5000);
  assert.equal(f.data.length, 2);
});
test('expired login stops polling without replacing the report', async () => {
  const f = fixture(async () => ({ ok: false, status: 401 }));
  await f.controller.refresh();
  assert.equal(f.states.at(-1).phase, 'login');
  assert.equal(f.timers.size, 0);
  assert.equal(f.data.length, 0);
  f.controller.toggle(); await f.controller.refresh();
  assert.equal(f.data.length, 0);
});
test('historical date ranges and dates completed at midnight require manual refresh', async () => {
  const historical = fixture(async () => success, false);
  historical.controller.start(); assert.equal(historical.timers.size, 0);
  await historical.controller.refresh();
  assert.equal(historical.data.length, 1);
  assert.equal(historical.timers.size, 0);
  const rollover = fixture(async () => ({ ...success, data: { ...success.data, live_enabled: false } }));
  await rollover.controller.refresh();
  assert.equal(rollover.timers.size, 0);
  assert.equal(rollover.states.at(-1).live, false);
});
test('bfcache suspension aborts work and visibility restoration can refresh again', async () => {
  let calls = 0;
  const f = fixture(async () => { calls++; return success; });
  f.controller.start(); f.controller.suspend();
  assert.equal(f.timers.size, 0);
  f.controller.visibilityChanged(); await Promise.resolve();
  assert.equal(calls, 1);
  assert.equal(f.data.length, 1);
});
