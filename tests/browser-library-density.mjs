// Authenticated density checks against the actual full LibraryReader and site CSS.
// Every API response is synthetic. No production membership or circulation writes.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { catalogFixture } from './books-catalog-fixture.mjs';

const repo = fileURLToPath(new URL('../', import.meta.url));
const source = resolve(process.env.LIBRARY_DENSITY_SOURCE || repo);
const baseline = process.argv.includes('--baseline');
const filter = process.argv.find(arg => arg.startsWith('--filter='))?.slice(9) || '';
const apiOrigin = 'https://library-density-test.invalid';
const output = process.env.LIBRARY_DENSITY_OUTPUT || await mkdtemp(join(tmpdir(), 'rinan-density-qa-'));
const bundle = await mkdtemp(join(tmpdir(), 'rinan-density-build-'));
const result = { baseline, source, checks: [], pageErrors: [], unexpectedRequests: [], mutations: [], screenshots: [] };
let browser, server;

const settling = page => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
const targets = {
  books: page => page.locator('article[data-book-id]').first().getByRole('button', { name: /^我想借《/ }),
  loans: page => page.getByRole('region', { name: '目前借閱的書' }).locator('article').first().getByRole('button', { name: /^打開《/ }),
  passport: page => page.getByRole('button', { name: /，蓋(?:借閱|歸還)紀念章$/ }).first(),
};
const destinations = { books: '', loans: '?view=loans', passport: '?view=passport' };

async function hitTarget(locator, label) {
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.evaluate(node => {
    const r = node.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const hit = document.elementFromPoint(x, y);
    return { width: r.width, height: r.height, x, y, viewport: x >= 0 && x < innerWidth && y >= 0 && y < innerHeight,
      unobstructed: hit === node || node.contains(hit) };
  });
  assert.ok(box.width >= 44 && box.height >= 44 && box.viewport && box.unobstructed, `${label}: ${JSON.stringify(box)}`);
  return box;
}

async function textZoom(page) {
  await page.evaluate(() => {
    const sizes = [...document.querySelectorAll('h1,h2,h3,h4,p,label,small,strong,button,input,summary,a,span,dt,dd,time,code')]
      .filter(node => node instanceof HTMLElement)
      .map(node => ({ node, size: parseFloat(getComputedStyle(node).fontSize) }));
    for (const { node, size } of sizes) node.style.setProperty('font-size', `${size * 2}px`, 'important');
  });
}

async function geometry(page, tab) {
  const action = await targets[tab](page).boundingBox();
  const metrics = await page.evaluate(tab => {
    const visible = node => {
      const style = getComputedStyle(node), rect = node.getBoundingClientRect();
      // Chromium may retain layout rectangles for descendants of closed details.
      // Those controls are not painted; only that details' summary stays visible.
      for (let details = node.closest('details'); details; details = details.parentElement?.closest('details')) {
        const summary = [...details.children].find(child => child.tagName === 'SUMMARY');
        if (!details.open && !summary?.contains(node)) return false;
      }
      for (let ancestor = node; ancestor; ancestor = ancestor.parentElement) {
        const computed = getComputedStyle(ancestor);
        if (computed.display === 'none' || computed.contentVisibility === 'hidden' || Number(computed.opacity) === 0) return false;
      }
      return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden';
    };
    const headings = tab === 'books' ? document.querySelectorAll('article[data-book-id] h3,article[data-book-id] h4')
      : tab === 'loans' ? document.querySelectorAll('section[aria-label="目前借閱的書"] article h3')
        : [...document.querySelectorAll('button[aria-label$="，蓋借閱紀念章"],button[aria-label$="，蓋歸還紀念章"]')]
          .map(node => node.closest('article')?.querySelector('h3,h4') || node.querySelector('h3,h4') || node);
    const inViewport = node => {
      const r = node.getBoundingClientRect();
      return visible(node) && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth;
    };
    const texts = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode, parent = node.parentElement;
      if (!parent || !visible(parent)) continue;
      const range = document.createRange(); range.selectNodeContents(node);
      const rect = range.getBoundingClientRect();
      const text = node.textContent.trim();
      if (rect.width && rect.height && /LINE.*(?:已綁定|已連結|尚未綁定|待確認|正在確認)/.test(text)) texts.push(text);
    }
    const controls = [...document.querySelectorAll('button,summary,a')].filter(visible).filter(inViewport).map(node => {
      const r = node.getBoundingClientRect();
      return { name: node.getAttribute('aria-label') || node.textContent.trim().slice(0, 50), width: r.width, height: r.height };
    });
    return { width: innerWidth, height: innerHeight, scrollWidth: document.documentElement.scrollWidth,
      bindingStatements: texts, visibleBookTitles: [...headings].filter(inViewport).map(node => node.textContent.trim()),
      visibleControls: controls, scrollY, passportTabs: [...document.querySelectorAll('[role="tablist"][aria-label="閱讀護照分頁"] [role="tab"]')].map(node => {
        const computed = getComputedStyle(node); return { name: node.textContent.trim(), radius: computed.borderRadius, background: computed.backgroundColor };
      }) };
  }, tab);
  return { ...metrics, firstAction: action, firstActionVisible: !!action && action.y >= 0 && action.y + action.height <= metrics.height };
}

try {
  await mkdir(output, { recursive: true });
  const [{ chromium }, { build }, serverless] = await Promise.all([
    import(process.env.PLAYWRIGHT_MODULE || 'playwright'),
    import(process.env.ESBUILD_MODULE || 'esbuild'),
    process.env.SPARTICUZ_MODULE ? import(process.env.SPARTICUZ_MODULE).then(module => module.default) : null,
  ]);
  const memoryBundle = await build({ entryPoints: [join(source, 'library/review-memory.ts')], bundle: true, write: false, format: 'esm', platform: 'node' });
  const { createReviewLibrary, reviewSdk } = await import('data:text/javascript;base64,' + Buffer.from(memoryBundle.outputFiles[0].contents).toString('base64'));
  const memory = createReviewLibrary(catalogFixture().books, () => Date.parse('2026-12-10T06:30:00.000Z'));
  const read = (path, options) => memory.readerApi(reviewSdk, path, options);
  await read('/api/borrow', { ids: ['book-001', 'book-005', 'book-006'] });
  const loans = await read('/api/me/loans');
  const complete = loans.find(loan => loan.returned_at);
  await read('/api/me/stamps', { body: { loanId: complete.id, kind: 'borrow', design: 'rice', paper: 3 } });
  await read('/api/me/stamps', { body: { loanId: complete.id, kind: 'return', design: 'rice', recipe: { version: 1, plant: 4, palette: 2, layout: 3, pattern: 5 } } });
  const awaitingColour = loans.find(loan => loan.book_id === 'book-006');
  await read('/api/me/stamps', { body: { loanId: awaitingColour.id, kind: 'borrow', design: 'rice', paper: 2 } });
  await memory.staffApi(reviewSdk, '/api/admin/return', { ids: [awaitingColour.id] });
  const replies = {
    '/api/me/profile': { profile: { name: '測試讀者', phone: '0900000000', email: 'reader@example.invalid' }, linked: true, chat: true },
    '/api/me/contact': { lineReminder: true, phone: '0900000000', email: 'reader@example.invalid', officialAccountId: '@914zikih', pushConfigured: true },
  };
  for (const route of ['/api/catalog', '/api/me/loans', '/api/me/passport']) replies[route] = await read(route);

  await build({
    stdin: { resolveDir: source, sourcefile: 'library-density-harness.tsx', loader: 'tsx', contents: `
      import { createRoot } from 'react-dom/client';
      import { LibraryReader } from './library/reader';
      window.liff = { init: async () => {}, isLoggedIn: () => false, isInClient: () => false,
        logout: () => {}, openWindow: () => {}, getIDToken: () => null,
        login: () => { throw new Error('Density QA must not start external LINE auth'); } };
      createRoot(document.getElementById('root')).render(<LibraryReader />);
    ` },
    bundle: true, outfile: join(bundle, 'app.js'), format: 'esm', jsx: 'automatic', loader: { '.module.css': 'local-css' },
    define: { 'process.env.NEXT_PUBLIC_BASE_PATH': '""', 'process.env.NEXT_PUBLIC_LIBRARY_API': JSON.stringify(apiOrigin), 'process.env.NODE_ENV': '"development"' },
    plugins: [{ name: 'no-external-liff', setup(build) {
      build.onResolve({ filter: /^next\/script$/ }, () => ({ path: 'script', namespace: 'density-test' }));
      build.onLoad({ filter: /.*/, namespace: 'density-test' }, () => ({ contents: 'export default function Script(){return null}', loader: 'js' }));
    } }],
  });
  const globalCss = await Promise.all(['globals.css', 'commons.css', 'refinement.css', 'entry-media.css'].map(file => readFile(join(source, 'app', file), 'utf8')));
  await writeFile(join(bundle, 'site.css'), globalCss.map(css => css.replace(/^@import\s+"tailwindcss";\s*/m, '')).join('\n'));
  const mime = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png' };
  server = createServer(async (request, response) => {
    try {
      const pathname = new URL(request.url, 'http://localhost').pathname;
      if (pathname === '/library/') {
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return response.end('<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/__qa__/site.css"><link rel="stylesheet" href="/__qa__/app.css"><div id="root"></div><script type="module" src="/__qa__/app.js"></script></html>');
      }
      const root = pathname.startsWith('/__qa__/') ? bundle : join(repo, 'public');
      const filename = resolve(root, pathname.startsWith('/__qa__/') ? pathname.slice(8) : '.' + pathname);
      if (!filename.startsWith(root + sep)) return response.writeHead(403).end();
      const bytes = await readFile(filename);
      response.writeHead(200, { 'Content-Type': mime[extname(filename)] || 'application/octet-stream' }); response.end(bytes);
    } catch { response.writeHead(404).end(); }
  });
  await new Promise((ready, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', ready); });
  const origin = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ executablePath: serverless ? await serverless.executablePath() : process.env.CHROMIUM_PATH || undefined,
    args: serverless?.args || ['--no-sandbox'] });

  async function fixture(width, height, tab) {
    const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce' });
    await context.addInitScript(() => sessionStorage.setItem('library-member-session', 'lib.synthetic-density-only'));
    await context.route('**/*', async route => {
      const request = route.request(), url = new URL(request.url());
      if (url.origin === origin) return route.continue();
      if (url.origin !== apiOrigin) { result.unexpectedRequests.push(request.url()); return route.abort(); }
      if (request.method() !== 'GET') {
        result.mutations.push(request.method() + ' ' + url.pathname);
        return route.fulfill({ status: 405, contentType: 'application/json', body: '{"error":"Density QA permits no writes"}' });
      }
      const reply = replies[url.pathname];
      if (!reply) result.unexpectedRequests.push(request.url());
      return route.fulfill({ status: reply ? 200 : 404, contentType: 'application/json', body: JSON.stringify(reply || {}) });
    });
    const page = await context.newPage(); page.setDefaultTimeout(15000);
    page.on('pageerror', error => result.pageErrors.push(error.message));
    await page.goto(origin + '/library/' + destinations[tab], { waitUntil: 'networkidle' });
    await targets[tab](page).waitFor();
    await page.evaluate(() => scrollTo(0, 0)); await settling(page);
    return { context, page };
  }

  const viewports = [[1440, 1000], [390, 844], [402, 874], [320, 667]];
  for (const [width, height] of viewports) for (const tab of ['books', 'loans', 'passport']) {
    const name = `${tab}-${width}x${height}`;
    if (filter && !name.includes(filter)) continue;
    const { context, page } = await fixture(width, height, tab);
    const check = { name, passed: baseline };
    try {
      check.geometry = await geometry(page, tab);
      await page.screenshot({ path: join(output, name + '.png'), fullPage: false }); result.screenshots.push(name + '.png');
      if (!baseline) {
        assert.equal(check.geometry.scrollWidth, width, `${name}: no horizontal page overflow`);
        assert.equal(check.geometry.bindingStatements.length, 1, `${name}: one visible LINE binding status: ${JSON.stringify(check.geometry.bindingStatements)}`);
        assert.ok(check.geometry.firstActionVisible, `${name}: first book action must be inside the initial viewport: ${JSON.stringify(check.geometry.firstAction)}`);
        assert.ok(check.geometry.visibleBookTitles.length > 0, `${name}: a real book title is visible before scrolling`);
        for (const control of check.geometry.visibleControls) assert.ok(control.width >= 44 && control.height >= 44, `${name}: touch target ${JSON.stringify(control)}`);
        for (const item of check.geometry.passportTabs) {
          assert.equal(item.radius, '0px', `${name}: passport tabs stay flat inside the full reader`);
          assert.equal(item.background, 'rgba(0, 0, 0, 0)', `${name}: parent button styles cannot restore filled pill tabs`);
        }
        await hitTarget(targets[tab](page), name + ' first book action');
        check.passed = true;
      }
    } catch (error) { check.error = error.message; }
    finally { result.checks.push(check); await context.close(); }
  }

  if (!baseline) for (const [width, height] of [[320, 667], [390, 844], [402, 874]]) for (const tab of ['books', 'loans', 'passport']) {
    const name = `${tab}-text200-${width}x${height}`;
    if (filter && !name.includes(filter)) continue;
    const { context, page } = await fixture(width, height, tab);
    const check = { name, passed: false };
    try {
      await textZoom(page); await settling(page);
      check.geometry = await geometry(page, tab);
      assert.equal(check.geometry.scrollWidth, width, `${name}: 200% text reflows without horizontal page scrolling`);
      await targets[tab](page).focus(); await settling(page);
      assert.ok(await targets[tab](page).evaluate(node => node === document.activeElement), `${name}: first book action accepts keyboard focus`);
      await hitTarget(targets[tab](page), name);
      await page.screenshot({ path: join(output, name + '.png'), fullPage: false }); result.screenshots.push(name + '.png');
      check.passed = true;
    } catch (error) { check.error = error.message; await page.screenshot({ path: join(output, name + '-failure.png'), fullPage: true }); }
    finally { result.checks.push(check); await context.close(); }
  }

  if (!baseline && (!filter || 'details-keyboard-navigation'.includes(filter))) {
    const { context, page } = await fixture(390, 844, 'passport');
    const check = { name: 'details-keyboard-navigation', passed: false };
    try {
      const settings = page.locator('details').filter({ has: page.locator('summary').filter({ hasText: '會員設定' }) }).first();
      assert.equal(await settings.getAttribute('open'), null, 'member settings stay optional on arrival');
      const summary = settings.locator(':scope > summary');
      await summary.focus(); await page.keyboard.press('Enter');
      assert.equal(await settings.evaluate(node => node.open), true, 'native details opens using the keyboard');
      await settings.getByText('0900000000', { exact: true }).waitFor();
      await settings.getByText('reader@example.invalid', { exact: true }).waitFor();
      assert.equal(await page.getByTestId('member-binding-status').count(), 1, 'opening settings does not duplicate the binding status');
      await hitTarget(settings.getByRole('button', { name: '關閉還書提醒', exact: true }), 'expanded reminder preference');
      await hitTarget(settings.getByRole('button', { name: '登出會員', exact: true }), 'expanded logout action');
      const mobile = settings.getByRole('link', { name: '手機直接開啟 LINE', exact: true });
      await hitTarget(mobile, 'mobile LINE link'); assert.match(await mobile.getAttribute('href'), /914zikih/);
      const desktop = settings.getByRole('button', { name: '電腦版操作說明', exact: true });
      await desktop.click(); await page.getByRole('dialog').waitFor();
      assert.equal(await page.getByRole('dialog').getByRole('textbox', { name: '官方帳號 ID' }).inputValue(), '@914zikih');
      await page.keyboard.press('Escape'); await page.getByRole('dialog').waitFor({ state: 'detached' });
      assert.ok(await desktop.evaluate(node => node === document.activeElement), 'closing desktop instructions restores the opening control');
      await summary.focus(); await page.keyboard.press('Enter');
      assert.equal(await settings.evaluate(node => node.open), false);
      const ready = page.getByRole('tab', { name: /可以蓋章/ });
      await ready.focus(); await page.keyboard.press('ArrowRight');
      const collection = page.getByRole('tab', { name: /閱讀作品/ });
      assert.equal(await collection.getAttribute('aria-selected'), 'true');
      assert.ok(await collection.evaluate(node => node === document.activeElement));
      assert.equal(await page.getByTestId('reading-artwork-card').count(), 2, 'two borrowing records produce two artwork cards');
      await page.keyboard.press('ArrowRight');
      assert.equal(await page.getByRole('tab', { name: /閱讀旅程/ }).getAttribute('aria-selected'), 'true');
      await page.keyboard.press('Home');
      assert.equal(await ready.getAttribute('aria-selected'), 'true');
      const first = targets.passport(page);
      await first.click(); await page.getByRole('dialog').waitFor();
      await page.keyboard.press('Escape');
      await page.getByRole('dialog').waitFor({ state: 'detached' });
      assert.ok(await first.evaluate(node => node === document.activeElement), 'closing artwork returns focus to the book row');
      for (const label of ['找書借書', '我的借閱', '閱讀護照']) {
        const nav = page.getByRole('button', { name: label, exact: true });
        await nav.focus(); await page.keyboard.press('Enter');
        assert.equal(await nav.getAttribute('aria-pressed'), 'true');
      }
      check.passed = true;
    } catch (error) { check.error = error.message; await page.screenshot({ path: join(output, 'details-keyboard-failure.png'), fullPage: true }); }
    finally { result.checks.push(check); await context.close(); }
  }

  assert.ok(result.checks.length > 0, 'filter must match an actual density check');
  assert.deepEqual(result.pageErrors, []);
  assert.deepEqual(result.unexpectedRequests, [], 'all services stay inside synthetic fixtures');
  assert.deepEqual(result.mutations, [], 'layout/navigation checks do not send borrower, stamp or auth writes');
  assert.ok(result.checks.every(check => check.passed), result.checks.filter(check => !check.passed).map(check => `${check.name}: ${check.error}`).join('\n'));
  console.log(JSON.stringify({ output, checks: result.checks.map(({ name, passed }) => ({ name, passed })) }, null, 2));
} finally {
  await writeFile(join(output, 'results.json'), JSON.stringify(result, null, 2));
  await browser?.close();
  if (server?.listening) await new Promise(resolve => server.close(resolve));
  await rm(bundle, { recursive: true, force: true });
}
