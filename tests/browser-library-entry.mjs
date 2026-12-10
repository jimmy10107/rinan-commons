// Two regression checks against the actual LibraryReader; no production services.
// Run: node tests/browser-library-entry.mjs
// Optional runtime locations: PLAYWRIGHT_MODULE, ESBUILD_MODULE, CHROMIUM_PATH,
// SPARTICUZ_MODULE. RINAN_LIBRARY_ENTRY_QA_DIR controls the local result directory.
// The HTTP server and browser are owned by this process; Next dev/build is not used.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { catalogFixture, report } from './books-catalog-fixture.mjs';

const repo = fileURLToPath(new URL('..', import.meta.url));
const temporary = mkdtempSync(path.join(os.tmpdir(), 'rinan-library-entry-build-'));
const qa = process.env.RINAN_LIBRARY_ENTRY_QA_DIR || path.join(os.tmpdir(), 'rinan-library-entry-qa');
const apiOrigin = 'https://library-entry-test.invalid';
const result = { passed: false, checks: [], errors: [], unexpectedRequests: [], mutations: [] };
mkdirSync(qa, { recursive: true });
let browser, server;

try {
  const [{ chromium }, esbuild, serverless] = await Promise.all([
    import(process.env.PLAYWRIGHT_MODULE || 'playwright'),
    import(process.env.ESBUILD_MODULE || 'esbuild'),
    process.env.SPARTICUZ_MODULE ? import(process.env.SPARTICUZ_MODULE).then(module => module.default) : null,
  ]);

  await esbuild.build({
    stdin: {
      contents: `
        import { createRoot } from 'react-dom/client';
        import { LibraryReader } from './library/reader';
        window.__entryQa = { lineInitCalls: 0 };
        window.liff = {
          init: async () => { window.__entryQa.lineInitCalls++; },
          isLoggedIn: () => false, isInClient: () => false,
          logout: () => {}, openWindow: () => {}, getIDToken: () => null,
          login: () => { throw new Error('This test must not start LINE login'); },
        };
        createRoot(document.getElementById('root')).render(<LibraryReader />);
      `,
      resolveDir: repo, sourcefile: 'library-entry-test.tsx', loader: 'tsx',
    },
    outfile: path.join(temporary, 'entry.js'), bundle: true, format: 'esm', jsx: 'automatic',
    loader: { '.module.css': 'local-css' },
    define: {
      'process.env.NEXT_PUBLIC_BASE_PATH': '""',
      'process.env.NEXT_PUBLIC_LIBRARY_API': JSON.stringify(apiOrigin),
      'process.env.NODE_ENV': '"development"',
    },
    plugins: [{ name: 'pending-line-sdk', setup(build) {
      build.onResolve({ filter: /^next\/script$/ }, () => ({ path: 'next-script', namespace: 'test-script' }));
      build.onLoad({ filter: /.*/, namespace: 'test-script' }, () => ({
        contents: `import { useEffect } from 'react';
          export default function Script({ onReady }) {
            useEffect(() => { window.__entryQa.releaseLineSdk = onReady; }, [onReady]);
            return null;
          }`,
        loader: 'jsx', resolveDir: repo,
      }));
    } }],
  });

  const mime = { '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
  server = createServer((request, response) => {
    const pathname = new URL(request.url, 'http://localhost').pathname;
    if (pathname === '/library/') {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      response.end('<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/__entry__/entry.css"><div id="root"></div><script type="module" src="/__entry__/entry.js"></script></html>');
      return;
    }
    const directory = pathname.startsWith('/__entry__/') ? temporary : path.join(repo, 'public');
    const relative = pathname.startsWith('/__entry__/') ? pathname.slice('/__entry__'.length) : pathname;
    const file = path.resolve(directory, '.' + relative);
    if (!file.startsWith(directory + path.sep) || !existsSync(file) || !statSync(file).isFile()) {
      response.writeHead(404); response.end(); return;
    }
    response.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' });
    response.end(readFileSync(file));
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  const origin = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({
    executablePath: serverless ? await serverless.executablePath() : process.env.CHROMIUM_PATH || undefined,
    args: serverless?.args || ['--no-sandbox'],
  });

  async function fixture(catalogHandler) {
    const context = await browser.newContext({ viewport: { width: 1360, height: 960 }, reducedMotion: 'reduce' });
    await context.addInitScript(() => sessionStorage.setItem('library-member-session', 'lib.local-test-session-only'));
    await context.route('**/*', async route => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin === origin) return route.continue();
      if (url.origin !== apiOrigin) {
        result.unexpectedRequests.push(request.url());
        return route.abort();
      }
      if (request.method() !== 'GET') {
        result.mutations.push(request.method() + ' ' + url.pathname);
        return route.fulfill({ status: 405, contentType: 'application/json', body: '{"error":"No test writes"}' });
      }
      if (url.pathname === '/api/catalog') return catalogHandler(route);
      const data = url.pathname === '/api/me/profile'
        ? { profile: { name: '測試讀者', phone: '0900000000', email: 'review@example.invalid' }, linked: false, chat: false }
        : url.pathname === '/api/me/contact'
          ? { lineReminder: false, phone: '', email: '', officialAccountId: null, pushConfigured: false } : null;
      if (!data) result.unexpectedRequests.push(request.url());
      return route.fulfill({ status: data ? 200 : 404, contentType: 'application/json', body: JSON.stringify(data || {}) });
    });
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    page.on('pageerror', error => result.errors.push(error.message));
    return { context, page };
  }
  const json = (route, data) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) });
  const settle = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));

  // A saved phone session must consume a direct book link without LINE onReady.
  {
    const { context, page } = await fixture(route => json(route, catalogFixture()));
    try {
      await page.goto(origin + '/library/?book=book-005', { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => typeof window.__entryQa?.releaseLineSdk === 'function');
      const bag = page.getByRole('complementary', { name: '我的書袋', exact: true });
      await bag.waitFor();
      assert.match(await bag.textContent(), /書袋裡有 1 本/);
      assert.equal(await page.evaluate(() => window.__entryQa.lineInitCalls), 0, 'LINE SDK stays unresolved throughout the assertion');
      assert.equal(await bag.getByRole('button', { name: /下一步/ }).isEnabled(), true);
      assert.equal(new URL(page.url()).searchParams.get('book'), 'book-005');
      result.checks.push('phone session keeps the book deep link while LINE SDK remains pending');
    } finally { await context.close(); }
  }

  // Release an older background response only after confirmation sees newer stock.
  {
    const older = catalogFixture();
    const changed = structuredClone(older.books);
    Object.assign(changed.find(book => book.id === 'book-005'), { available: 0, borrowed: 1, status: '已出借' });
    const newer = report(changed);
    newer.generatedAt = '2026-12-10T06:31:00.000Z';
    let requests = 0, heldRoute;
    const { context, page } = await fixture(route => {
      requests++;
      if (requests === 2) { heldRoute = route; return; }
      return json(route, requests === 1 ? older : newer);
    });
    let backgroundAborted = false;
    page.on('requestfailed', request => {
      if (request === heldRoute?.request()) backgroundAborted = true;
    });
    try {
      await page.goto(origin + '/library/', { waitUntil: 'domcontentloaded' });
      await page.locator('article[data-book-id="book-005"]').getByRole('button', { name: /我想借/ }).click();
      const backgroundStarted = page.waitForRequest(request => request.url() === apiOrigin + '/api/catalog');
      await page.getByRole('button', { name: '更新書況', exact: true }).click();
      await backgroundStarted;
      // Let the route callback hold the old response before starting confirmation.
      await settle(page);
      assert.ok(heldRoute, 'the background catalogue response is deliberately held');
      await page.getByRole('button', { name: /下一步/ }).click();
      const confirmation = page.getByRole('region', { name: '是手上的這幾本嗎？' });
      const borrow = page.getByRole('button', { name: /借這 1 本/ });
      await page.getByText('有一本書現在不能借了。請按它旁邊的「先不借」，再借其他本。', { exact: true }).waitFor();
      assert.equal(await borrow.isDisabled(), true);
      assert.match(await confirmation.textContent(), /已出借/);
      await json(heldRoute, older);
      await settle(page);
      assert.equal(await borrow.isDisabled(), true, 'an older background response cannot re-enable borrowing');
      assert.match(await confirmation.textContent(), /已出借/);
      assert.doesNotMatch(await confirmation.textContent(), /褚士瑩 · 可以借/);
      assert.equal(requests, 3, 'one initial, one background and one confirmation read');
      result.backgroundRequestAborted = backgroundAborted;
      result.checks.push('new confirmation stock survives the late background catalogue response');
    } finally { await context.close(); }
  }

  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.unexpectedRequests, [], 'all services are mocked locally');
  assert.deepEqual(result.mutations, [], 'neither regression check sends a loan, member or stamp write');
  result.passed = true;
  console.log(JSON.stringify(result, null, 2));
} finally {
  writeFileSync(path.join(qa, 'results.json'), JSON.stringify(result, null, 2));
  await browser?.close();
  if (server?.listening) await new Promise(resolve => server.close(resolve));
  rmSync(temporary, { recursive: true, force: true });
}
