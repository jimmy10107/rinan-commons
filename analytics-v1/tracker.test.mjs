import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { randomUUID } from 'node:crypto';

const script = readFileSync(new URL('../public/analytics/track.js', import.meta.url), 'utf8');
const origin = 'https://www.rinancommons.com';
const endpoint = 'https://rinan-first-party-analytics.example.workers.dev/events';
const consentKey = 'rinan-first-party-consent-v1';
const sessionKey = 'rinan-first-party-session-v1';

function setup(options = {}) {
  const post = [], ga = [], requests = [], timers = new Map(), intervals = [];
  const globalListeners = new Map(), documentListeners = new Map(), listenerOptions = new Map();
  const local = options.local || new Map(), session = options.session || new Map();
  let now = options.now ?? Date.parse('2026-12-13T02:00:00Z'), nextTimer = 0;
  const storage = map => ({ getItem: key => map.get(key) ?? null, setItem: (key, value) => map.set(key, value), removeItem: key => map.delete(key) });
  const location = { origin, hostname: 'www.rinancommons.com', pathname: options.path || '/', search: options.search || '', hash: '', reload() {} };
  class Element {
    constructor(tag = 'div', attrs = {}, parent = null) {
      this.localName = tag; this.attrs = attrs; this.parentElement = parent;
      this.dataset = {}; this.className = ''; this.children = []; this.style = {};
      this.type = attrs.type || ''; this.checked = false; this.min = ''; this.max = ''; this.valueAsNumber = NaN;
      for (const [k, value] of Object.entries(attrs)) if (k.startsWith('data-')) this.dataset[k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = value;
      this.classList = { toggle() {} };
    }
    matches(selector) {
      if (selector.startsWith('.')) return this.className.split(' ').includes(selector.slice(1));
      const m = selector.match(/^(\w+)?(?:\[([\w-]+)(?:="([^"]+)")?\])?$/);
      return Boolean(m) && (!m[1] || m[1] === this.localName) && (!m[2] || this.hasAttribute(m[2]) && (m[3] === undefined || this.attrs[m[2]] === m[3]));
    }
    closest(selector) {
      for (let p = this; p; p = p.parentElement) if (selector.split(',').some(s => p.matches(s))) return p;
      return null;
    }
    hasAttribute(key) { return Object.hasOwn(this.attrs, key); }
    setAttribute(key, value) { this.attrs[key] = value; }
    append(...nodes) { for (const node of nodes) if (typeof node === 'object') { this.children.push(node); node.parentElement = this; } }
    querySelector() { return null; }
  }
  class HTMLVideoElement extends Element { constructor(parent) { super('video', {}, parent); this.duration = 100; this.currentTime = 0; } }
  const on = map => (type, fn, flags) => { map.set(type, [...(map.get(type) || []), fn]); listenerOptions.set(type, [...(listenerOptions.get(type) || []), flags]); };
  const document = {
    currentScript: { src: origin + '/analytics/track.js' }, body: new Element('body'), head: new Element('head'),
    referrer: options.referrer || '', hidden: false, readyState: 'complete', hasFocus: () => true,
    createElement: tag => new Element(tag), querySelector: () => null, getElementById: () => null,
    addEventListener: on(documentListeners), documentElement: { scrollHeight: 2000 },
  };
  const window = { gtag: (...args) => ga.push(args) }; window.parent = window;
  const fetcher = async (url, init = {}) => {
    requests.push([String(url), init]);
    if (String(url) === origin + '/analytics/config.json') {
      if (options.configWait) await options.configWait;
      return { ok: true, json: async () => options.config || { enabled: true, endpoint } };
    }
    if (init.method === 'POST') {
      const payload = JSON.parse(init.body); post.push(payload);
      if (options.onPost) return options.onPost(payload, init, post.length);
      return { status: 204, headers: { get: () => null } };
    }
    throw Error('unexpected URL');
  };
  class FakeDate extends Date { constructor(...args) { super(...(args.length ? args : [now])); } static now() { return now; } }
  const context = {
    window, parent: window, Element, HTMLVideoElement, URL, URLSearchParams, AbortController,
    crypto: { randomUUID }, location, navigator: options.navigator || {}, document,
    localStorage: storage(local), sessionStorage: storage(session), Date: FakeDate,
    performance: { now: () => now - Date.parse('2026-12-13T02:00:00Z'), getEntriesByType: () => [{ duration: 1000 }] },
    addEventListener: on(globalListeners), fetch: fetcher,
    setTimeout(fn, delay) { const id = ++nextTimer; timers.set(id, { fn, delay }); return id; },
    clearTimeout(id) { timers.delete(id); }, setInterval: fn => intervals.push(fn),
    innerWidth: 390, innerHeight: 844, scrollY: 1000, requestAnimationFrame: fn => fn(),
  };
  runInNewContext(script, context);
  const emit = (map, type, event = {}) => {
    for (const listener of map.get(type) || []) listener({ isTrusted: true, detail: 1, clientX: 150, clientY: 220, ...event });
  };
  return {
    post, ga, requests, local, session, location, document, Element, HTMLVideoElement, context, listenerOptions,
    track: (action, id, surface) => window.RinanAnalytics.track(action, id, surface),
    control: (id, surface) => window.RinanAnalytics.recordControl(id, surface),
    change: (...args) => window.RinanAnalytics.recordControlChange(...args),
    page: () => window.RinanAnalytics.page(),
    doc: (type, event) => emit(documentListeners, type, event),
    win: (type, event) => emit(globalListeners, type, event),
    advance(ms) { now += ms; }, heartbeat() { for (const fn of intervals) fn(); },
    async settle() { for (let i = 0; i < 100; i++) await Promise.resolve(); },
    async retry() {
      const entry = [...timers].find(([, t]) => t.delay !== 10000 && t.delay !== 0);
      if (entry) { timers.delete(entry[0]); entry[1].fn(); }
      for (let i = 0; i < 100; i++) await Promise.resolve();
    },
  };
}

test('fresh public entry records page, viewport and performance without GA consent', async () => {
  const app = setup(); await app.settle();
  assert.deepEqual(app.post.map(x => x.event), ['page_view', 'device_class', 'performance']);
  assert.equal(app.post[0].page, '/');
  assert.equal(app.post[0].properties.source, 'direct');
  assert.equal(app.ga.length, 0);
  assert.equal(app.post[1].properties.viewport, 'small');
  assert.equal(app.post[2].properties.load_band, 'fast');
  assert.equal(app.requests[1][1].credentials, 'omit');
  assert.equal(app.requests[1][1].referrerPolicy, 'no-referrer');
});

test('explicit first-party refusal, earlier analytics refusal, GPC and DNT stop collection', async () => {
  for (const options of [
    { local: new Map([[consentKey, 'denied']]) },
    { local: new Map([['rinan-analytics-consent-v1', '{"analytics":false,"marketing":false}']]) },
    { navigator: { globalPrivacyControl: true } }, { navigator: { doNotTrack: '1' } },
  ]) {
    const app = setup(options); await app.settle(); app.track('map_view', 'overview'); await app.settle();
    assert.equal(app.post.length, 0); assert.equal(app.requests.length, 0);
  }
});

test('explicit own grant remains independent of GA refusal', async () => {
  const app = setup({ local: new Map([[consentKey, 'granted'], ['rinan-analytics-consent-v1', '{"analytics":false,"marketing":false}']]) });
  await app.settle(); assert.equal(app.post[0].event, 'page_view'); assert.equal(app.ga.length, 0);
});

test('private and unknown routes send no configuration or events', async () => {
  for (const path of ['/library/', '/admin/', '/auth/callback/', '/account/jimmy/', '/stories/private@email.com/']) {
    const app = setup({ path }); await app.settle(); assert.equal(app.requests.length, 0, path);
  }
});

test('configuration rejects untrusted endpoint and disabled rollout', async () => {
  for (const config of [{ enabled: false, endpoint }, { enabled: true, endpoint: 'https://evil.example/events' }, { enabled: true, endpoint: endpoint + '?token=secret' }]) {
    const app = setup({ config }); await app.settle(); assert.equal(app.post.length, 0);
  }
});

test('SPA navigation has one page view and sequences continue across document reload', async () => {
  const app = setup(); await app.settle(); const first = app.post[0];
  app.page(); app.page(); await app.settle(); assert.equal(app.post.filter(x => x.event === 'page_view').length, 1);
  app.location.pathname = '/visit/'; app.page(); await app.settle();
  const views = app.post.filter(x => x.event === 'page_view'); assert.equal(views.length, 2); assert.equal(views[1].session, first.session);
  const reload = setup({ path: '/maps/', session: app.session }); await reload.settle();
  assert.equal(reload.post[0].session, first.session);
  assert.ok(reload.post[0].properties.sequence > views[1].properties.sequence);
});

test('heartbeat does not extend a visit and new interaction after 30 minutes starts another', async () => {
  const app = setup(); await app.settle(); const first = app.post[0].session;
  app.advance(20 * 60 * 1000); app.heartbeat(); await app.settle();
  app.advance(11 * 60 * 1000); app.heartbeat(); await app.settle();
  const before = app.post.length;
  app.track('map_filter', 'water'); await app.settle();
  const fresh = app.post.slice(before);
  assert.equal(fresh[0].event, 'page_view'); assert.notEqual(fresh[0].session, first);
  assert.equal(fresh.at(-1).event, 'feature_interaction');
});

test('storage opt-out clears queued measurements and the short visit', async () => {
  const app = setup(); await app.settle();
  app.local.set(consentKey, 'denied'); app.win('storage', { key: consentKey });
  const count = app.post.length; app.track('map_view', 'overview'); app.heartbeat(); await app.settle();
  assert.equal(app.post.length, count); assert.equal(app.session.has(sessionKey), false);
});

test('BFCache restoration records a new view in the same short visit without double-counting normal pageshow', async () => {
  const app = setup(); await app.settle();
  app.win('pageshow', { persisted: false }); await app.settle();
  assert.equal(app.post.filter(x => x.event === 'page_view').length, 1);
  app.win('pagehide'); app.win('pageshow', { persisted: true }); await app.settle();
  const views = app.post.filter(x => x.event === 'page_view'); assert.equal(views.length, 2); assert.equal(views[0].session, views[1].session);
});

test('public click emits safe ID and coarse grid, private controls emit no event', async () => {
  const app = setup(); await app.settle();
  const button = new app.Element('button', { 'data-rinan-control': 'visit_map' }, app.document.body);
  app.doc('click', { target: button }); await app.settle();
  assert.equal(app.post.find(x => x.event === 'button_click').properties.target, 'visit_map');
  assert.deepEqual(Object.fromEntries(Object.entries(app.post.find(x => x.event === 'click_heat').properties).filter(([k]) => k !== 'sequence')), { grid_x: 3, grid_y: 2, viewport: 'small' });
  const parent = new app.Element('div', { 'data-rinan-private': '' }, app.document.body);
  const privateButton = new app.Element('button', { 'data-rinan-action': 'map_view', 'data-rinan-item': 'private' }, parent);
  const count = app.post.length; app.doc('click', { target: privateButton }); await app.settle(); assert.equal(app.post.length, count);
});

test('video completion is collected independently of GA and private videos stay excluded', async () => {
  const app = setup(); await app.settle(); const video = new app.HTMLVideoElement(app.document.body);
  app.doc('play', { target: video }); video.currentTime = 80; app.doc('timeupdate', { target: video }); app.doc('ended', { target: video }); await app.settle();
  const progress = app.post.filter(x => x.event === 'video_progress');
  assert.deepEqual(progress.map(x => x.properties.target), ['start', 'progress', 'progress', 'progress', 'complete']);
  const privateVideo = new app.HTMLVideoElement(new app.Element('div', { 'data-rinan-private': '' }, app.document.body));
  const count = app.post.length; app.doc('play', { target: privateVideo }); app.doc('ended', { target: privateVideo }); await app.settle(); assert.equal(app.post.length, count);
});

test('network retry keeps the same event ID and aborts retries after opt-out', async () => {
  const app = setup({ onPost: async (_, __, count) => ({ status: count === 1 ? 503 : 204 }) }); await app.settle();
  assert.equal(app.post.length, 1); await app.retry();
  assert.equal(app.post[0].id, app.post[1].id); assert.ok(app.post.length >= 4);
  const failing = setup({ onPost: async () => { throw Error('offline'); } }); await failing.settle();
  failing.local.set(consentKey, 'denied'); failing.win('storage', { key: consentKey }); await failing.retry();
  assert.equal(failing.post.length, 1);
});

test('query strings and raw referrer paths never reach first-party payloads', async () => {
  const app = setup({ search: '?email=secret@example.com&utm_campaign=private', referrer: 'https://www.google.com/search?q=private' }); await app.settle();
  assert.equal(app.post[0].properties.source, 'search');
  assert.doesNotMatch(JSON.stringify(app.post), /secret|private|google\.com|email|utm_/);
  app.track('book_search', 'someone@example.com'); await app.settle();
  assert.equal(app.post.at(-1).event, 'feature_interaction'); assert.equal(app.post.at(-1).properties.target, undefined);
});


test('legacy refusal from another tab takes effect before the unload flush', async () => {
  const local = new Map([['rinan-analytics-consent-v1', '{"analytics":true,"marketing":false}']]);
  const app = setup({ local }); await app.settle(); app.advance(5000);
  local.set('rinan-analytics-consent-v1', '{"analytics":false,"marketing":false}');
  app.win('storage', { key: 'rinan-analytics-consent-v1' });
  const count = app.post.length; app.win('pagehide'); await app.settle();
  assert.equal(app.post.length, count); assert.equal(app.session.has(sessionKey), false);
});


test('generic click and change listeners run in capture phase', async () => {
  const app = setup(); await app.settle();
  assert.ok(app.listenerOptions.get('click').every(option => option === true));
  assert.ok(app.listenerOptions.get('change').every(option => option === true));
});

test('open-shadow composed path identifies inner control and respects private/form hosts', async () => {
  const app = setup(); await app.settle();
  const host = new app.Element('custom-card', {}, app.document.body);
  const inner = new app.Element('button', { 'data-rinan-control': 'shadow_button' });
  inner.getRootNode = () => ({ host });
  app.doc('click', { target: host, composedPath: () => [inner, host, app.document.body] }); await app.settle();
  assert.equal(app.post.find(x => x.event === 'button_click').properties.target, 'shadow_button');
  for (const parent of [new app.Element('div', { 'data-rinan-private': '' }, app.document.body), new app.Element('form', {}, app.document.body)]) {
    host.parentElement = parent;
    const count = app.post.length;
    app.doc('click', { target: host, composedPath: () => [inner, host, parent, app.document.body] }); await app.settle();
    assert.equal(app.post.length, count);
  }
});

test('generic changes store only safe control metadata and exclude forms, text and private inputs', async () => {
  const app = setup(); await app.settle();
  const checkbox = new app.Element('input', { type: 'checkbox', 'data-rinan-control': 'map_water' }, app.document.body);
  checkbox.checked = true; checkbox.value = 'private@example.com';
  const select = new app.Element('select', { 'data-rinan-control': 'map_layer' }, app.document.body); select.value = 'private-category'; select.selectedIndex = 3;
  const range = new app.Element('input', { type: 'range', 'data-rinan-control': 'map_zoom' }, app.document.body); range.min = '100'; range.max = '1100'; range.valueAsNumber = 567;
  for (const target of [checkbox, select, range]) app.doc('change', { target });
  await app.settle();
  const changes = app.post.filter(x => x.event === 'control_change');
  assert.deepEqual(changes.map(x => [x.properties.target, x.properties.control_type, x.properties.checked, x.properties.position]), [
    ['map_water', 'checkbox', true, undefined], ['map_layer', 'select', undefined, undefined], ['map_zoom', 'range', undefined, 4],
  ]);
  // Assert the complete safe property contract. Random UUIDs can legitimately
  // contain digits from an input, so substring checks over the envelope are flaky.
  assert.deepEqual(changes.map(({ properties }) => properties), [
    { target: 'map_water', surface: '/', control_type: 'checkbox', checked: true, sequence: 4 },
    { target: 'map_layer', surface: '/', control_type: 'select', sequence: 5 },
    { target: 'map_zoom', surface: '/', control_type: 'range', position: 4, sequence: 6 },
  ]);
  const count = app.post.length;
  for (const target of [
    new app.Element('input', { type: 'password' }, app.document.body), new app.Element('input', { type: 'text' }, app.document.body),
    new app.Element('select', {}, new app.Element('form', {}, app.document.body)),
    new app.Element('input', { type: 'checkbox' }, new app.Element('div', { 'data-rinan-private': '' }, app.document.body)),
  ]) app.doc('change', { target });
  checkbox.form = new app.Element('form'); app.doc('change', { target: checkbox });
  await app.settle(); assert.equal(app.post.length, count);
});

test('shadow input fallback deduplicates its paired change and never captures text input', async () => {
  const app = setup(); await app.settle();
  const host = new app.Element('custom-filter', {}, app.document.body);
  const checkbox = new app.Element('input', { type: 'checkbox' }); checkbox.getRootNode = () => ({ host }); checkbox.checked = true;
  const event = { target: host, composedPath: () => [checkbox, host, app.document.body] };
  app.doc('input', event); app.doc('change', event); await app.settle();
  assert.equal(app.post.filter(x => x.event === 'control_change').length, 1);
  const text = new app.Element('input', { type: 'text' }); text.getRootNode = () => ({ host }); text.value = 'private';
  const count = app.post.length; app.doc('input', { target: host, composedPath: () => [text, host, app.document.body] }); await app.settle(); assert.equal(app.post.length, count);
});

test('navigation destination and embedded surface are safe and keep host page context', async () => {
  const app = setup(); await app.settle();
  const anchor = new app.Element('a', { href: '/visit/?email=private@example.com' }, app.document.body); anchor.href = origin + '/visit/?email=private@example.com';
  app.doc('click', { target: anchor });
  app.control('map_zoom', '/maps/'); app.change('map_layer', 'select', {}, '/maps/'); app.track('map_view', 'overview', '/maps/'); await app.settle();
  const navigation = app.post.find(x => x.event === 'navigation_click'); assert.equal(navigation.properties.destination, '/visit/');
  const embedded = app.post.filter(x => x.properties.surface === '/maps/'); assert.equal(embedded.length, 3); assert.ok(embedded.every(x => x.page === '/'));
  assert.equal(app.post.filter(x => x.event === 'page_view').length, 1);
  app.track('map_view', 'overview', '/library/'); await app.settle(); assert.equal(app.post.at(-1).properties.surface, undefined);
  assert.doesNotMatch(JSON.stringify(app.post), /email|private@example/);
});

test('allowed early interactions buffer at most 32 sanitized events, then follow page_view in order', async () => {
  let ready; const configWait = new Promise(resolve => { ready = resolve; });
  const app = setup({ configWait }); await app.settle();
  for (let i = 0; i < 40; i++) app.track('map_view', i === 0 ? 'private@example.com' : 'view_' + i);
  assert.equal(app.post.length, 0); assert.equal(app.session.has(sessionKey), false);
  ready(); await app.settle(); await app.settle(); await app.settle();
  const features = app.post.filter(x => x.event === 'feature_interaction'); assert.equal(features.length, 32);
  assert.equal(app.post[0].event, 'page_view'); assert.equal(features[0].properties.target, undefined);
  assert.deepEqual(features.slice(1).map(x => x.properties.target), Array.from({ length: 31 }, (_, i) => 'view_' + (i + 1)));
  assert.ok(features.every(x => x.page === '/')); assert.doesNotMatch(JSON.stringify(app.post), /private@example/);
  assert.ok(app.post.every((x, index) => x.properties.sequence === index + 1));
});

test('early buffer is discarded on opt-out, expiry, disabled config and departed private route', async () => {
  for (const scenario of ['opt-out', 'expiry', 'disabled', 'private-route']) {
    let ready; const configWait = new Promise(resolve => { ready = resolve; });
    const app = setup({ configWait, ...(scenario === 'disabled' ? { config: { enabled: false, endpoint } } : {}) });
    app.track('map_view', 'early');
    if (scenario === 'opt-out') { app.local.set(consentKey, 'denied'); app.win('storage', { key: consentKey }); }
    if (scenario === 'expiry') app.advance(31000);
    if (scenario === 'private-route') { app.location.pathname = '/library/'; app.page(); }
    ready(); await app.settle();
    assert.equal(app.post.filter(x => x.event === 'feature_interaction').length, 0, scenario);
    if (scenario !== 'expiry') assert.equal(app.post.length, 0, scenario);
  }
});
