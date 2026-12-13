import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
// Optional browser QA. Set PLAYWRIGHT_MODULE and CHROMIUM_PATH for an external runtime.
// All network responses are fixtures; this does not send synthetic measurements to production.
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const script = readFileSync(new URL('../public/analytics/track.js', import.meta.url), 'utf8');
const endpoint = 'https://rinan-first-party-analytics.example.workers.dev/events';
const browser = await chromium.launch({ ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}), headless: true, args: ['--no-sandbox'] });
const results = [];
async function fixture(init) {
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
    if (url.pathname === '/analytics/config.json') return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ enabled: true, endpoint }) });
    if (url.pathname.endsWith('.css')) return route.fulfill({ contentType: 'text/css', body: '' });
    return route.fulfill({ contentType: 'text/html', body: `<!doctype html><html><head><meta name="viewport" content="width=device-width"><script defer src="/analytics/track.js"></script></head><body><button id="public" data-rinan-control="visit_map" data-rinan-action="book_borrow_open" data-rinan-item="book_01">Book</button><div data-rinan-private><button id="private" data-rinan-action="map_view">Private</button></div><a id="visit" href="/visit/">Visit</a><section id="website-privacy"><h2>Privacy</h2></section></body></html>` });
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
  console.log(JSON.stringify({ browser: await browser.version(), results }, null, 2));
} finally { await browser.close(); }
