// Optional local integration QA: the real browser SDK sends to the real Worker
// implementation and SQLite, then the production report SQL reads those writes.
// Every browser URL is intercepted; no synthetic events reach production.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createWorker } from './worker.mjs';
import { report } from './reports.mjs';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const script = readFileSync(new URL('../public/analytics/track.js', import.meta.url), 'utf8');
const sqlite = new DatabaseSync(':memory:');
sqlite.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
const statement = (sql, args = []) => ({
  bind(...values) { return statement(sql, values); },
  async run() { const result = sqlite.prepare(sql).run(...args); return { success: true, meta: { changes: Number(result.changes) } }; },
  async all() { return { success: true, results: sqlite.prepare(sql).all(...args).map(row => ({ ...row })) }; },
  async first() { return sqlite.prepare(sql).get(...args) || null; },
});
const db = { prepare: statement, async batch(statements) {
  sqlite.exec('BEGIN');
  try { const result = []; for (const item of statements) result.push(await item.all()); sqlite.exec('COMMIT'); return result; }
  catch (error) { sqlite.exec('ROLLBACK'); throw error; }
} };
const now = new Date('2026-12-13T03:00:00.000Z');
const worker = createWorker({ now: () => now });
const limiter = { async limit() { return { success: true }; } };
const env = { DB: db, ALLOWED_ORIGINS: 'https://www.rinancommons.com', EVENT_LIMITER: limiter, SITE_LIMITER: limiter, REPORT_LIMITER: limiter };
const endpoint = 'https://rinan-first-party-analytics.fixture.workers.dev/events';
const saved = () => sqlite.prepare('SELECT event,page,properties FROM events ORDER BY received_at,id').all().map(row => ({ ...row, properties: JSON.parse(row.properties) }));
async function until(check) {
  const end = Date.now() + 5000;
  while (!check()) { if (Date.now() > end) throw Error('Timed out waiting for real collector write'); await new Promise(resolve => setTimeout(resolve, 20)); }
}
const browser = await chromium.launch({ ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}), headless: true, args: ['--no-sandbox'] });
const observed = [], errors = [];
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.href === endpoint) {
      const response = await worker.fetch(new Request(url, { method: request.method(), headers: await request.allHeaders(), body: request.method() === 'POST' ? request.postData() : undefined }), env);
      if (request.method() === 'POST') observed.push(response.status);
      return route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers) });
    }
    if (url.pathname === '/analytics/track.js') return route.fulfill({ contentType: 'text/javascript', body: script });
    if (url.pathname === '/analytics/config.json') return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ enabled: true, endpoint }) });
    if (url.pathname.endsWith('.css')) return route.fulfill({ contentType: 'text/css', body: '' });
    const content = url.pathname === '/maps/' ? `
      <button data-rinan-control="embedded_map" onclick="window.RinanAnalytics.track('map_toggle','wheel_on')">Map setting</button>
      <input id="embedded-change" type="checkbox" data-rinan-control="embedded_checkbox">
    ` : `
      <button id="stopped" data-rinan-control="stopped" onclick="event.stopPropagation()">Stopped click</button>
      <div id="shadow-host"></div>
      <select id="public-select" data-rinan-control="public_select"><option value="private_a">First</option><option value="private_b">Second</option></select>
      <input id="public-checkbox" type="checkbox" data-rinan-control="public_checkbox">
      <input id="public-range" type="range" min="0" max="100" value="50" data-rinan-control="public_range">
      <form><select id="private-select" data-rinan-control="form_select"><option value="a">A</option><option value="private@example.com">B</option></select></form>
      <div data-rinan-private><button id="private-button" data-rinan-control="private_button">Private</button></div>
      <a id="destination" href="/visit/?email=private@example.com" onclick="event.preventDefault()">Visit</a>
      <iframe title="map" src="/maps/"></iframe>
      <script>
        const shadow = document.querySelector('#shadow-host').attachShadow({mode:'open'});
        shadow.innerHTML = '<button id="shadow-button" data-rinan-control="shadow_button">Shadow</button><input id="shadow-checkbox" type="checkbox" data-rinan-control="shadow_checkbox">';
      </script>
    `;
    return route.fulfill({ contentType: 'text/html', body: '<!doctype html><html><head><meta name="viewport" content="width=device-width"><script defer src="/analytics/track.js"></script></head><body>' + content + '</body></html>' });
  });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('https://www.rinancommons.com/explore/');
  await until(() => saved().some(row => row.event === 'page_view'));
  await page.locator('#stopped').click();
  await page.locator('#shadow-button').click();
  await page.locator('#shadow-checkbox').check();
  await page.locator('#public-select').selectOption('private_b');
  await page.locator('#public-checkbox').check();
  await page.locator('#public-range').focus();
  await page.keyboard.press('ArrowRight');
  await page.locator('#private-select').selectOption('private@example.com');
  await page.locator('#private-button').click();
  await page.locator('#destination').click();
  await page.frameLocator('iframe').locator('button').click();
  await page.frameLocator('iframe').locator('#embedded-change').check();
  await until(() => saved().some(row => row.event === 'control_change' && row.properties.target === 'embedded_checkbox'));
  const events = saved();
  assert.equal(observed.every(status => status === 204), true, JSON.stringify(observed));
  for (const target of ['stopped', 'shadow_button', 'embedded_map']) assert.ok(events.some(row => row.event === 'button_click' && row.properties.target === target), target);
  for (const target of ['shadow_checkbox', 'public_select', 'public_checkbox', 'public_range', 'embedded_checkbox']) assert.ok(events.some(row => row.event === 'control_change' && row.properties.target === target), target);
  assert.ok(events.some(row => row.event === 'navigation_click' && row.properties.destination === '/visit/'));
  for (const event of events.filter(row => row.properties.target?.startsWith('embedded_') || row.properties.action === 'map_toggle')) {
    assert.equal(event.page, '/explore/'); assert.equal(event.properties.surface, '/maps/');
  }
  assert.equal(events.filter(row => row.event === 'page_view').length, 1);
  assert.doesNotMatch(JSON.stringify(events), /private@example|private_[ab]|form_select|private_button/);
  const result = await report(db, '2026-12-13', '2026-12-13', 'features');
  assert.equal(result.coverage.last_event_at, now.toISOString());
  for (const type of ['select', 'checkbox', 'range']) assert.ok(result.rows.some(row => row.action === 'control_change_' + type), type);
  assert.ok(result.rows.some(row => row.action === 'map_toggle' && row.target === 'wheel_on'));
  assert.equal(sqlite.prepare('SELECT count(*) AS n FROM rollup_days').get().n, 0);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ browser: await browser.version(), scope: 'Local intercepted browser + production collector implementation + SQLite + production aggregate SQL; no production traffic', accepted_requests: observed.length, checks: ['capture_stopped_click', 'open_shadow_click_and_change', 'safe_control_changes', 'private_form_excluded', 'safe_destination', 'embedded_surface', 'current_day_read_after_ack'] }, null, 2));
  await context.close();
} finally { await browser.close(); sqlite.close(); }
