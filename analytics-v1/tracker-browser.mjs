import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
// Optional browser QA. Set PLAYWRIGHT_MODULE and CHROMIUM_PATH for an external runtime.
// All network responses are fixtures; this does not send synthetic measurements to production.
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const script = readFileSync(new URL('../public/analytics/track.js', import.meta.url), 'utf8');
const endpoint = 'https://rinan-first-party-analytics.example.workers.dev/events';
const browser = await chromium.launch({ ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}), headless: true, args: ['--no-sandbox'] });
const results = [];
async function fixture(init, options = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  if (init) await context.addInitScript(init);
  const events = [], errors = [];
  const page = await context.newPage(); page.on('pageerror', error => errors.push(error.message));
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.href === endpoint) {
      if (route.request().method() === 'POST') events.push(route.request().postDataJSON());
      return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': 'https://www.rinancommons.com', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'content-type' } });
    }
    if (url.pathname === '/analytics/track.js') return route.fulfill({ contentType: 'text/javascript', body: script });
    if (url.pathname === '/analytics/config.json') {
      if (options.configWait) await options.configWait;
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ enabled: true, endpoint }) });
    }
    if (url.pathname.endsWith('.css')) return route.fulfill({ contentType: 'text/css', body: '' });
    return route.fulfill({ contentType: 'text/html', body: `<!doctype html><html><head><meta name="viewport" content="width=device-width"><script defer src="/analytics/track.js"></script></head><body><button id="public" data-rinan-control="visit_map" data-rinan-action="book_borrow_open" data-rinan-item="book_01">Book</button><div data-rinan-private><button id="private" data-rinan-action="map_view">Private</button></div><a id="visit" href="/visit/">Visit</a><section id="website-privacy"><h2>Privacy</h2></section>
      <button id="stopped" data-rinan-control="stopped_click">Stopped propagation</button>
      <select id="selector" data-rinan-control="public_select"><option value="private@example.com">Private option text</option><option value="private-second">Second</option></select>
      <input id="check" type="checkbox" data-rinan-control="public_check" value="private@example.com">
      <input id="range" type="range" data-rinan-control="public_range" min="100" max="1100" value="567">
      <form id="excluded"><button type="button" id="form-button" data-rinan-control="private_form_button">Form</button><input type="checkbox" id="form-check"></form>
      <input id="associated" type="checkbox" form="excluded" data-rinan-control="associated_form_check">
      <div id="shadow"></div><div id="private-shadow" data-rinan-private></div>
      ${url.pathname === '/explore/' ? '<iframe id="map-frame" src="/maps/"></iframe>' : ''}
      <script>
      document.getElementById('stopped').addEventListener('click', event => event.stopPropagation());
      const shadow = document.getElementById('shadow').attachShadow({mode:'open'});
      shadow.innerHTML = '<button id="shadow-click" data-rinan-control="shadow_click">Shadow button</button><input id="shadow-check" type="checkbox" data-rinan-control="shadow_check" value="private@example.com"><select id="shadow-select" data-rinan-control="shadow_select"><option value="private">Private</option><option value="another-private">Another</option></select><input id="shadow-text" type="text"><div data-rinan-private><button id="shadow-private-control" data-rinan-control="shadow_private">Private</button></div>';
      shadow.querySelector('button').addEventListener('click', event => event.stopPropagation());
      document.getElementById('private-shadow').attachShadow({mode:'open'}).innerHTML = '<button id="private-host-button" data-rinan-control="private_host">Private host</button>';
      </script></body></html>` });
  });
  return { context, page, events, errors, async settle() { await page.waitForTimeout(180); } };
}
try {
  const a = await fixture(); await a.page.goto('https://www.rinancommons.com/'); await a.settle();
  assert.equal(a.events.filter(x => x.event === 'page_view').length, 1); const first = a.events[0].session;
  await a.page.click('#public'); await a.settle(); assert.ok(a.events.some(x => x.event === 'click_heat')); assert.ok(a.events.some(x => x.properties.action === 'book_borrow_open'));
  const before = a.events.length; await a.page.click('#private'); await a.settle(); assert.equal(a.events.length, before);
  await a.page.click('#visit'); await a.settle(); assert.equal(a.events.filter(x => x.event === 'page_view').at(-1).session, first);
  await a.page.goto('https://www.rinancommons.com/copyright/'); await a.settle();
  await a.page.locator('summary').click(); assert.equal(await a.page.locator('input[name=firstParty]').isChecked(), true);
  assert.equal(await a.page.locator('input[name=analytics]').isChecked(), false);
  await a.page.locator('input[name=firstParty]').uncheck(); await a.page.locator('button[type=submit]').click(); await a.settle();
  const after = a.events.length; await a.page.click('#public'); await a.page.reload(); await a.settle(); assert.equal(a.events.length, after);
  assert.deepEqual(a.errors, []); results.push('Chromium mobile: entry, controls, grid, private element, same-tab page navigation and settings withdrawal passed'); await a.context.close();
  const b = await fixture(() => localStorage.setItem('rinan-analytics-consent-v1', JSON.stringify({ analytics: false, marketing: false })));
  await b.page.goto('https://www.rinancommons.com/copyright/'); await b.settle(); assert.equal(b.events.length, 0);
  await b.page.locator('summary').click(); await b.page.locator('input[name=firstParty]').check(); await b.page.locator('button[type=submit]').click(); await b.settle();
  assert.equal(b.events.filter(x => x.event === 'page_view').length, 1);
  assert.equal(await b.page.evaluate(() => typeof window.gtag), 'undefined'); assert.deepEqual(b.errors, []);
  results.push('Chromium: explicit first-party enable remains independent of declined GA'); await b.context.close();
  const c = await fixture(() => Object.defineProperty(navigator, 'globalPrivacyControl', { value: true }));
  await c.page.goto('https://www.rinancommons.com/copyright/'); await c.settle(); assert.equal(c.events.length, 0);
  await c.page.locator('summary').click(); assert.equal(await c.page.locator('input[name=firstParty]').isDisabled(), true); assert.deepEqual(c.errors, []);
  results.push('Chromium: GPC prevents collection and disables measurement control'); await c.context.close();
  const d = await fixture(); await d.page.goto('https://www.rinancommons.com/'); await d.settle();
  await d.page.click('#stopped'); await d.page.click('#shadow-click'); await d.settle();
  const clicks = d.events.filter(x => x.event === 'button_click');
  assert.equal(clicks.filter(x => x.properties.target === 'stopped_click').length, 1);
  assert.equal(clicks.filter(x => x.properties.target === 'shadow_click').length, 1);
  await d.page.selectOption('#selector', 'private-second'); await d.page.check('#check');
  await d.page.locator('#range').evaluate(node => { node.value = '567'; node.dispatchEvent(new Event('change', { bubbles: true })); });
  await d.page.check('#shadow-check'); await d.page.selectOption('#shadow-select', 'another-private'); await d.settle();
  const changes = d.events.filter(x => x.event === 'control_change');
  assert.deepEqual(changes.map(x => [x.properties.target, x.properties.control_type, x.properties.checked, x.properties.position]), [
    ['public_select', 'select', undefined, undefined], ['public_check', 'checkbox', true, undefined], ['public_range', 'range', undefined, 4],
    ['shadow_check', 'checkbox', true, undefined], ['shadow_select', 'select', undefined, undefined],
  ]);
  const safeCount = d.events.length;
  await d.page.click('#form-button'); await d.page.check('#form-check'); await d.page.check('#associated');
  await d.page.click('#shadow-private-control'); await d.page.click('#private-host-button'); await d.page.fill('#shadow-text', 'private@example.com'); await d.settle();
  assert.equal(d.events.length, safeCount); assert.doesNotMatch(JSON.stringify(d.events), /private@example|another-private|private-second|selectedIndex/); assert.deepEqual(d.errors, []);
  results.push('Chromium: stopped propagation, native open Shadow DOM controls, safe changes and private/form exclusions passed'); await d.context.close();

  const e = await fixture(); await e.page.goto('https://www.rinancommons.com/explore/'); await e.settle();
  const map = e.page.frameLocator('#map-frame'); await map.locator('#stopped').click(); await map.locator('#selector').selectOption('private-second');
  await map.locator('body').evaluate(() => window.RinanAnalytics.track('map_view', 'overview')); await e.settle();
  const embedded = e.events.filter(x => x.properties.surface === '/maps/'); assert.equal(embedded.length, 3);
  assert.ok(embedded.every(x => x.page === '/explore/')); assert.equal(e.events.filter(x => x.event === 'page_view').length, 1); assert.deepEqual(e.errors, []);
  results.push('Chromium: embedded map click/change/features retain host page and expose map surface without phantom views'); await e.context.close();

  let enable; const configWait = new Promise(resolve => { enable = resolve; });
  const f = await fixture(undefined, { configWait }); await f.page.goto('https://www.rinancommons.com/');
  await f.page.click('#stopped'); await f.page.selectOption('#selector', 'private-second'); assert.equal(f.events.length, 0);
  enable(); await f.settle();
  assert.equal(f.events[0].event, 'page_view');
  assert.ok(f.events.some(x => x.event === 'button_click' && x.properties.target === 'stopped_click'));
  assert.ok(f.events.some(x => x.event === 'control_change' && x.properties.target === 'public_select'));
  assert.ok(f.events.every((x, index) => x.properties.sequence === index + 1)); assert.deepEqual(f.errors, []);
  results.push('Chromium: configuration-delay interactions remain memory-only and replay after page view in sequence'); await f.context.close();
  console.log(JSON.stringify({ browser: await browser.version(), results }, null, 2));
} finally { await browser.close(); }
