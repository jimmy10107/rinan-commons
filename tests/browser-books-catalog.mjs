// Local, read-only browser integration. No real catalogue or borrower API is called.
// PLAYWRIGHT_MODULE and CHROMIUM_PATH can point to the shared test runtime.
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import { catalogFixture, report } from './books-catalog-fixture.mjs';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const serverless = process.env.SPARTICUZ_MODULE ? (await import(process.env.SPARTICUZ_MODULE)).default : null;
const root = path.resolve('public');
const qa = process.env.RINAN_BOOKS_QA_DIR || path.join(os.tmpdir(), 'rinan-books-catalog-qa');
mkdirSync(qa, { recursive: true });
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = createServer((request, response) => {
  const pathname = new URL(request.url, 'http://localhost').pathname.replace(/^\/rinan-commons(?=\/)/, '');
  const target = path.resolve(root, '.' + pathname);
  if (!target.startsWith(root + path.sep) || !existsSync(target) || !statSync(target).isFile()) {
    response.writeHead(404); response.end(); return;
  }
  response.writeHead(200, { 'Content-Type': mime[path.extname(target)] || 'application/octet-stream' });
  response.end(readFileSync(target));
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({
  executablePath: serverless ? await serverless.executablePath() : process.env.CHROMIUM_PATH || undefined,
  args: serverless?.args || ['--no-sandbox'],
});
const results = { checks: [], screenshots: [], errors: [], externalRequests: [] };

try {
  const context = await browser.newContext({ viewport: { width: 1360, height: 960 }, permissions: ['clipboard-read', 'clipboard-write'], reducedMotion: 'reduce' });
  let payload = catalogFixture(), fail = false, requests = 0;
  await context.route('**/*', async route => {
    const url = route.request().url();
    if (url === 'https://rinan-library.jimmy10107-tw.workers.dev/api/catalog') {
      requests++;
      await route.fulfill({ status: fail ? 503 : 200, contentType: 'application/json', body: JSON.stringify(fail ? { error: 'test-only unavailable' } : payload) });
    } else if (url.startsWith(origin + '/')) await route.continue();
    else { results.externalRequests.push(url); await route.fulfill({ status: 200, body: '' }); }
  });
  const page = await context.newPage();
  await page.clock.install();
  page.on('pageerror', error => results.errors.push(error.message));
  const ready = () => page.waitForFunction(() => document.getElementById('catalog-state')?.dataset.state === 'ready');
  const loaded = n => page.waitForFunction(count => document.querySelectorAll('#books .book').length === count, n);
  await page.goto(origin + '/rinan-commons/books/index.html', { waitUntil: 'domcontentloaded' });
  await ready(); await loaded(12);
  assert.equal(await page.locator('#status-filter').inputValue(), 'available');
  assert.equal(await page.locator('#books [data-status-kind]:not([data-status-kind="available"])').count(), 0);
  assert.equal(await page.locator('[data-catalog-total="titles"]').textContent(), String(payload.summary.titles));
  assert.equal(await page.locator('[data-catalog-total="availableCopies"]').textContent(), String(payload.summary.availableCopies));
  assert.equal(await page.locator('[data-catalog-total="borrowedCopies"]').textContent(), String(payload.summary.borrowedCopies));
  assert.match(await page.locator('[data-card="book-001"]').textContent(), /刻意練習・後端同步[\s\S]*後端作者[\s\S]*現在可借 2 本/);
  assert.equal(await page.locator('[data-borrow="book-001"]').evaluate(element => new URL(element.href).pathname), '/rinan-commons/library/');
  results.checks.push('default availability and summary share the same D1 response');

  await page.locator('#more-books').click(); await loaded(24);
  await page.locator('#topics [data-topic="心理成長"]').click();
  assert.ok(await page.locator('#books .book').count() <= 12);
  assert.ok((await page.locator('#books .book-category').allTextContents()).every(text => text === '心理成長'));
  await page.locator('#search').fill('NO_MATCH_TEST_ONLY'); await loaded(0);
  await page.locator('#empty-reset').click();
  assert.equal(await page.locator('#status-filter').inputValue(), 'all');
  await loaded(12);
  results.checks.push('load-more, category filtering, search and clear-to-all empty state');

  for (const [filter, id, label] of [['borrowed', 'book-002', '借閱中'], ['room-only', 'book-003', '限館內閱讀'], ['paused', 'book-004', '暫停借閱'], ['unsynced', 'book-133', '未同步']]) {
    await page.locator('#status-filter').selectOption(filter); await loaded(1);
    assert.equal(await page.locator('#books .book').getAttribute('data-card'), id);
    assert.equal(await page.locator('#books .book-status').textContent(), label);
    assert.equal(await page.locator('#books a[data-borrow]').count(), 0);
  }
  results.checks.push('borrowed, room-only, paused and unsynced are distinct, unavailable states');

  await page.locator('#reset').click();
  await page.locator('#search').fill('9780000000001'); await loaded(1);
  await page.locator('.section-heading .random').click();
  assert.equal(await page.locator('#detail').evaluate(element => element.open), true);
  assert.equal(new URL(page.url()).hash, '#book-001');
  assert.equal(await page.locator('#detail [data-borrow="book-001"]').getAttribute('href'), '../library/?book=book-001');
  await page.locator('#detail [data-share]').click();
  await page.waitForFunction(() => document.querySelector('#share-status')?.textContent.includes('已複製'));
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), page.url());
  results.checks.push('random stays in filtered results; detail borrow link and hash sharing coexist');

  fail = true;
  await page.evaluate(() => window.dispatchEvent(new Event('library:circulation-updated')));
  await page.waitForFunction(() => document.getElementById('catalog-state').dataset.state === 'error');
  assert.equal(await page.locator('#detail .book-status').textContent(), '狀態待更新');
  assert.equal(await page.locator('a[data-borrow]').count(), 0);
  assert.ok((await page.locator('[data-catalog-total]').allTextContents()).every(text => text === '—'));
  assert.match(await page.locator('#detail h2').textContent(), /刻意練習/);
  results.checks.push('refresh failure retains descriptions, disables borrow and does not invent zero stock');

  fail = false;
  const changed = structuredClone(payload.books);
  Object.assign(changed.find(book => book.id === 'book-001'), { borrowed: 3, available: 0, status: '已出借' });
  payload = report(changed);
  await page.evaluate(() => window.dispatchEvent(new Event('library:circulation-updated'))); await ready();
  assert.equal(await page.locator('#detail .book-status').textContent(), '借閱中');
  assert.equal(await page.locator('#detail a[data-borrow]').count(), 0);
  assert.equal(await page.locator('[data-catalog-total="borrowedCopies"]').textContent(), '4');
  assert.equal(new URL(page.url()).hash, '#book-001');
  await page.locator('#detail .close').click();
  results.checks.push('open detail and summary update together after a circulation change');

  const peer = await context.newPage(); await peer.goto(origin + '/rinan-commons/books/index.html');
  await peer.waitForFunction(() => document.getElementById('catalog-state').dataset.state === 'ready');
  const beforeStorage = requests;
  await peer.evaluate(() => localStorage.setItem('library:circulation-updated', String(Date.now())));
  await page.waitForFunction(() => document.getElementById('catalog-state').dataset.state === 'ready');
  await page.waitForTimeout(100);
  assert.ok(requests > beforeStorage);
  await peer.close();
  await page.bringToFront();
  const beforeFocus = requests;
  await page.evaluate(() => window.dispatchEvent(new Event('focus'))); await ready();
  assert.ok(requests > beforeFocus);
  const beforeInterval = requests;
  await page.clock.fastForward(30010); await ready();
  assert.ok(requests > beforeInterval);
  results.checks.push('cross-tab storage, window focus and 30-second refresh read new snapshots');

  payload = catalogFixture();
  payload.publicBorrowingEnabled = false;
  await page.evaluate(() => window.dispatchEvent(new Event('library:circulation-updated'))); await ready();
  await page.locator('#reset').click();
  assert.equal(await page.locator('#books a[data-borrow]').count(), 0);
  assert.equal(await page.locator('#books .book-status').first().textContent(), '可借閱');
  assert.match(await page.locator('#catalog-status-title').textContent(), /尚未開放/);
  results.checks.push('global borrowing gate disables CTA without changing true availability');

  payload = catalogFixture();
  await page.evaluate(() => window.dispatchEvent(new Event('library:circulation-updated'))); await ready();
  for (const width of [320, 390, 768, 1360]) {
    await page.setViewportSize({ width, height: 900 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `overflow at ${width}`);
    if (width < 560) {
      const cards = await page.locator('#books .book').evaluateAll(elements => elements.slice(0, 2).map(element => { const r = element.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width }; }));
      assert.equal(cards[0].x, cards[1].x);
      assert.ok(cards[1].y > cards[0].y);
      assert.equal(await page.locator('#topic-select').isVisible(), true);
      assert.ok((await page.locator('#status-filter').boundingBox()).height >= 48);
    }
    await page.locator('#collection').scrollIntoViewIfNeeded();
    const screenshot = path.join(qa, `catalog-${width}.png`);
    await page.screenshot({ path: screenshot }); results.screenshots.push(screenshot);
    if (width < 560) {
      const cardScreenshot = path.join(qa, `card-${width}.png`);
      await page.locator('#books .book').first().screenshot({ path: cardScreenshot });
      results.screenshots.push(cardScreenshot);
    }
  }
  await page.setViewportSize({ width: 390, height: 900 });
  await page.locator('#topic-select').selectOption('心理成長');
  assert.ok((await page.locator('#books .book-category').allTextContents()).every(text => text === '心理成長'));
  results.checks.push('320/390 vertical cards and large native filters; tablet/desktop do not overflow');
  await page.evaluate(() => scrollTo(0, 0));
  const headerScreenshot = path.join(qa, 'header-390.png');
  await page.screenshot({ path: headerScreenshot }); results.screenshots.push(headerScreenshot);
  await page.goto(origin + '/books/index.html#book-001'); await ready();
  assert.equal(await page.locator('#detail [data-borrow="book-001"]').evaluate(element => new URL(element.href).pathname), '/library/');
  results.checks.push('custom-domain root and GitHub Pages base paths both resolve correctly');

  assert.deepEqual(results.errors, []);
  results.passed = true;
  writeFileSync(path.join(qa, 'results.json'), JSON.stringify(results, null, 2));
  console.log(JSON.stringify({ passed: true, checks: results.checks, screenshots: results.screenshots, pageErrors: results.errors }));
} finally {
  await browser.close(); await new Promise(resolve => server.close(resolve));
}
