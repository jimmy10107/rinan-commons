// Optional component/browser regression suite. See passport-ui/README.md.
// All adapters are in memory; a loopback server and browser share this process.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, isAbsolute, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const repo = fileURLToPath(new URL('../', import.meta.url));
const args = process.argv.slice(2);
if (args.includes('--help')) {
  console.log(`Usage: node tests/browser-reading-passport.mjs [--filter=case-name] [--build-only]

Environment:
  PLAYWRIGHT_MODULE    Module name or path (default: playwright)
  SPARTICUZ_MODULE     Optional @sparticuz/chromium module name or path
  CHROMIUM_PATH        Optional browser executable, overrides Sparticuz
  ESBUILD_MODULE       Module name or path (default: esbuild)
  PASSPORT_QA_OUTPUT   Screenshots/results directory (default: OS temporary directory)

Nine default cases cover real WebGL at 320/390/1440px, persisted success,
memory preview, failure/retry, reduced-motion timeout reconciliation,
native modal keyboard/focus, and direct-open without a write.
No real API, email, LINE, borrowing, or returning is performed.`);
  process.exit(0);
}
const filter = args.find(arg => arg.startsWith('--filter='))?.slice('--filter='.length) ?? '';
const moduleSpecifier = value => isAbsolute(value) || value.startsWith('.') ? pathToFileURL(resolve(value)).href : value;
const importConfigured = (key, fallback) => import(moduleSpecifier(process.env[key] || fallback));
const html = `<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Reading passport component QA</title>
<link rel="stylesheet" href="/dist/harness.css"><style>html,body{margin:0;background:#eeeee7}button{font-family:inherit}body{font-family:system-ui,sans-serif}</style>
</head><body><div id="root"></div><script type="module" src="/dist/harness.js"></script></body></html>`;
const types = { '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg' };

async function startServer(bundle) {
  const server = createServer(async (request, response) => {
    try {
      if (!['GET', 'HEAD'].includes(request.method)) { response.writeHead(405).end(); return; }
      const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
      let body, contentType;
      if (pathname === '/' || pathname === '/index.html') {
        body = html; contentType = 'text/html; charset=utf-8';
      } else {
        const root = pathname.startsWith('/dist/') ? bundle : join(repo, 'public');
        if (root !== bundle && !pathname.startsWith('/images/') && !pathname.startsWith('/books/assets/covers/')) {
          response.writeHead(404).end(); return;
        }
        const relative = root === bundle ? pathname.slice('/dist/'.length) : pathname.slice(1);
        const target = resolve(root, relative);
        if (!target.startsWith(root + sep)) { response.writeHead(403).end(); return; }
        body = await readFile(target); contentType = types[extname(target)] || 'application/octet-stream';
      }
      response.writeHead(200, { 'Content-Type': contentType, 'Cache-Control': 'no-store' });
      response.end(request.method === 'HEAD' ? undefined : body);
    } catch { response.writeHead(404).end(); }
  });
  await new Promise((resolveReady, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolveReady);
  });
  return { server, origin: `http://127.0.0.1:${server.address().port}` };
}

function instrument() {
  window.__activeRafs = new Set(); window.__deletedBuffers = 0;
  const nativeRaf = window.requestAnimationFrame.bind(window);
  const nativeCancel = window.cancelAnimationFrame.bind(window);
  window.requestAnimationFrame = callback => {
    const id = nativeRaf(time => { window.__activeRafs.delete(id); callback(time); });
    window.__activeRafs.add(id); return id;
  };
  window.cancelAnimationFrame = id => { window.__activeRafs.delete(id); nativeCancel(id); };
  for (const Type of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
    if (!Type) continue;
    const original = Type.prototype.deleteBuffer;
    Type.prototype.deleteBuffer = function (...values) { window.__deletedBuffers++; return original.apply(this, values); };
  }
}

async function until(predicate, message, timeout = 8000) {
  const deadline = Date.now() + timeout;
  do {
    if (await predicate()) return;
    await new Promise(resolveWait => setTimeout(resolveWait, 40));
  } while (Date.now() < deadline);
  assert.fail(message);
}
const visible = locator => locator.waitFor({ state: 'visible' });
const focused = locator => until(() => locator.evaluate(node => node === document.activeElement), 'Expected focus to return to the invoking control or passport heading');
const noDialog = page => until(async () => (await page.getByRole('dialog').count()) === 0, 'Dialog did not close');
const firstClaim = page => page.getByRole('button', { name: '綠色生活的第一步，蓋借閱紀念章' });
async function openFirst(page) { await firstClaim(page).click(); await visible(page.getByRole('dialog')); }
const measurements = page => page.evaluate(() => ({
  viewport: innerWidth, document: document.documentElement.scrollWidth, body: document.body.scrollWidth,
  dialogs: [...document.querySelectorAll('dialog')].map(node => ({ client: node.clientWidth, scroll: node.scrollWidth })),
}));
function assertNoOverflow(metrics, width) {
  assert.equal(metrics.document, width); assert.equal(metrics.body, width);
  assert.ok(metrics.dialogs.every(dialog => dialog.scroll <= dialog.client + 1), JSON.stringify(metrics));
}

async function main() {
  const bundle = await mkdtemp(join(tmpdir(), 'rinan-passport-ui-bundle-'));
  const output = process.env.PASSPORT_QA_OUTPUT
    ? resolve(process.env.PASSPORT_QA_OUTPUT)
    : await mkdtemp(join(tmpdir(), 'rinan-passport-ui-results-'));
  let browser, server;
  const results = [], jsErrors = [], externalRequests = [];
  try {
    await mkdir(output, { recursive: true });
    const { build } = await importConfigured('ESBUILD_MODULE', 'esbuild');
    await build({
      absWorkingDir: repo, entryPoints: [join(repo, 'tests/passport-ui/harness.tsx')], outdir: bundle,
      bundle: true, format: 'esm', splitting: true, chunkNames: '[name]-[hash]', jsx: 'automatic',
      loader: { '.module.css': 'local-css' },
      define: { 'process.env.NEXT_PUBLIC_BASE_PATH': '""', 'process.env.NODE_ENV': '"development"' },
    });
    if (args.includes('--build-only')) { console.log('Reading passport browser fixture: bundle PASS'); return; }
    const { chromium } = await importConfigured('PLAYWRIGHT_MODULE', 'playwright');
    const serverless = process.env.SPARTICUZ_MODULE ? (await importConfigured('SPARTICUZ_MODULE')).default : null;
    const launchArgs = [...new Set([
      ...(serverless?.args ?? []), '--no-sandbox', '--ignore-gpu-blocklist',
      '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
    ])];
    const started = await startServer(bundle); server = started.server;
    const { origin } = started;
    browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_PATH || (serverless ? await serverless.executablePath() : undefined),
      args: launchArgs, headless: true,
    });

    async function withPage(options, run) {
      const { width = 390, reduce = false, blockGl = false, query = '' } = options;
      const context = await browser.newContext({
        viewport: { width, height: 900 }, deviceScaleFactor: 1,
        reducedMotion: reduce ? 'reduce' : 'no-preference',
      });
      context.setDefaultTimeout(8000);
      try {
        await context.addInitScript(instrument);
        if (blockGl) await context.addInitScript(() => {
          const original = HTMLCanvasElement.prototype.getContext;
          HTMLCanvasElement.prototype.getContext = function (type, ...values) {
            return type.includes('webgl') ? null : original.call(this, type, ...values);
          };
        });
        const page = await context.newPage();
        page.on('pageerror', error => jsErrors.push(error.message));
        await page.route('**/*', route => {
          const url = new URL(route.request().url());
          if (url.origin === origin) return route.continue();
          externalRequests.push(url.origin + url.pathname);
          return route.abort();
        });
        await page.goto(origin + '/' + query);
        await visible(page.getByRole('tab', { name: '可以蓋章 3' }));
        return await run(page);
      } finally { await context.close(); }
    }
    const screenshot = (page, name, fullPage = true) => page.screenshot({ path: join(output, name + '.png'), fullPage });

    async function layout(width) {
      return withPage({ width }, async page => {
        const layoutMetrics = await measurements(page); assertNoOverflow(layoutMetrics, width);
        await screenshot(page, `passport-ready-${width}`);
        await openFirst(page);
        await until(async () => await page.locator('dialog canvas').count() === 1, 'Real WebGL canvas was replaced by a fallback');
        assert.ok(await page.locator('dialog canvas').evaluate(canvas => !!canvas.getContext('webgl2')), 'Expected an actual WebGL2 context');
        await until(() => page.evaluate(() => window.__activeRafs.size === 0), 'Scene retained an idle animation frame loop');
        const dialogMetrics = await measurements(page); assertNoOverflow(dialogMetrics, width);
        const controls = await page.locator('dialog button').evaluateAll(buttons => buttons
          .filter(button => !button.matches(':disabled') && button.offsetParent !== null)
          .map(button => ({ name: button.textContent, width: button.getBoundingClientRect().width, height: button.getBoundingClientRect().height })));
        assert.ok(controls.every(control => control.width >= 44 && control.height >= 44), JSON.stringify(controls));
        await screenshot(page, `ritual-webgl-${width}`);
        await page.keyboard.press('Escape'); await noDialog(page); await focused(firstClaim(page));
        await until(() => page.evaluate(() => window.__activeRafs.size === 0 && window.__deletedBuffers > 0), 'Scene did not cancel RAF / dispose GPU buffers');
        return { layout: layoutMetrics, dialog: dialogMetrics, gpuDisposed: true };
      });
    }
    async function success(preview = false) {
      return withPage({ query: preview ? '?preview=1' : '' }, async page => {
        await page.evaluate(() => { window.__passportQa.mode = 'slow'; });
        await openFirst(page);
        const river = page.getByRole('button', { name: /^溪流 / });
        await river.click(); assert.equal(await river.getAttribute('aria-pressed'), 'true');
        const reads = await page.evaluate(() => window.__passportQa.calls.length);
        await page.evaluate(() => window.__passportQa.bump());
        await until(() => page.evaluate(count => window.__passportQa.calls.length > count, reads), 'Background refresh did not run');
        assert.equal(await river.getAttribute('aria-pressed'), 'true'); await focused(river);
        const press = page.getByRole('button', { name: preview ? '按下，蓋一枚練習章' : '按下，蓋好這枚章' });
        await press.click(); await visible(page.getByText('正在把這枚章收進護照…'));
        assert.ok(await press.isDisabled());
        assert.equal(await page.evaluate(() => window.__passportQa.calls.filter(call => call.method === 'POST').length), 1);
        assert.equal(await page.evaluate(() => window.__passportQa.data.stamps.length), 1);
        assert.equal(await page.getByRole('heading', { name: '這枚章，收好了。', exact: true }).count(), 0);
        await screenshot(page, preview ? 'ritual-pressing-preview' : 'ritual-pressing', false);
        await page.evaluate(() => window.__passportQa.release());
        await visible(page.getByRole('heading', { name: preview ? '練習章，蓋好了。' : '這枚章，收好了。', exact: true }));
        await until(() => page.evaluate(() => window.__activeRafs.size === 0), 'Press animation did not settle');
        await screenshot(page, preview ? 'ritual-success-preview' : 'ritual-success', false);
        assert.equal(await page.evaluate(() => window.__passportQa.data.stamps.find(stamp => stamp.loanId === 'loan-1').design), 'river');
        assert.deepEqual(await page.evaluate(() => window.__passportQa.calls.filter(call => call.method === 'POST').map(call => call.path)), ['/api/me/stamps']);
        await page.getByRole('button', { name: '收好，回到我的護照' }).click();
        await focused(page.getByRole('heading', { name: '我的閱讀護照' }));
        await page.getByRole('tab', { name: '收藏章 2' }).click();
        await screenshot(page, preview ? 'collection-preview-390' : 'collection-390');
        assert.equal(await page.getByRole('article').count(), 2);
        return { postOnlyOnce: true, noOptimisticCollection: true, refreshKeepsDesignFocus: true };
      });
    }
    async function retry() {
      return withPage({ blockGl: true }, async page => {
        await page.evaluate(() => { window.__passportQa.mode = 'fail'; }); await openFirst(page);
        await page.getByRole('button', { name: '按下，蓋好這枚章' }).click();
        await visible(page.getByRole('button', { name: '確認是否已收好' }));
        assert.equal(await page.evaluate(() => window.__passportQa.data.stamps.length), 1);
        await page.getByRole('button', { name: '確認是否已收好' }).click();
        await visible(page.getByText('護照裡還沒有這枚章，可以再按一次。'));
        await page.evaluate(() => { window.__passportQa.mode = 'ok'; });
        await page.getByRole('button', { name: '再按一次，蓋章' }).click();
        await visible(page.getByRole('heading', { name: '這枚章，收好了。', exact: true }));
        assert.equal(await page.locator('dialog canvas').count(), 0);
        return { fallbackFullyOperable: true, failedPostNoStamp: true };
      });
    }
    async function reconcile() {
      return withPage({ reduce: true }, async page => {
        await page.evaluate(() => { window.__passportQa.mode = 'commit-fail'; }); await openFirst(page);
        await page.getByRole('button', { name: '按下，蓋好這枚章' }).click();
        await visible(page.getByRole('button', { name: '確認是否已收好' }));
        await page.getByRole('button', { name: '確認是否已收好' }).click();
        await visible(page.getByRole('heading', { name: '這枚章，收好了。', exact: true }));
        assert.equal(await page.evaluate(() => window.__passportQa.calls.filter(call => call.method === 'POST').length), 1);
        assert.equal(await page.locator('canvas').count(), 0);
        return { reducedMotion: true, timeoutReconciledWithoutSecondPost: true };
      });
    }
    async function modal() {
      return withPage({ reduce: true }, async page => {
        await openFirst(page);
        assert.ok(await page.locator('dialog').evaluate(dialog => dialog.matches(':modal')));
        for (const [key, count] of [['Tab', 18], ['Shift+Tab', 12]]) {
          for (let i = 0; i < count; i++) {
            await page.keyboard.press(key);
            assert.ok(await page.evaluate(() => !!document.activeElement.closest('dialog')), 'Focus escaped the modal');
          }
        }
        await page.mouse.click(1, 1); await noDialog(page); await focused(firstClaim(page));
        assert.equal(await page.evaluate(() => window.__passportQa.outside), 0);
        return { strictModeNativeModal: true, focusTrap: true, backdropReturnFocus: true };
      });
    }
    async function initial() {
      return withPage({ reduce: true, query: '?initial=loan-1' }, async page => {
        await visible(page.getByRole('dialog'));
        assert.equal(await page.evaluate(() => window.__passportQa.calls.filter(call => call.method === 'POST').length), 0);
        assert.ok(await page.evaluate(() => window.__passportQa.handled));
        await page.getByRole('button', { name: '下次再蓋也可以' }).click(); await noDialog(page);
        const reads = await page.evaluate(() => window.__passportQa.calls.length);
        await page.evaluate(() => window.__passportQa.bump());
        await until(() => page.evaluate(count => window.__passportQa.calls.length > count, reads), 'Background refresh did not run');
        await noDialog(page);
        return { deepLinkNoPost: true, oneOpenOnly: true };
      });
    }

    const cases = [
      ...[320, 390, 1440].map(width => [`real-webgl-layout-cleanup-${width}`, () => layout(width)]),
      ['confirmed-stamp-and-background-refresh', () => success()],
      ['memory-preview-complete-ritual', () => success(true)],
      ['webgl-fallback-retry', retry],
      ['reduced-motion-commit-timeout-reconcile', reconcile],
      ['modal-keyboard-and-backdrop', modal],
      ['initial-loan-direct-open-no-post', initial],
    ].filter(([name]) => name.includes(filter));
    assert.ok(cases.length, `No case matched --filter=${filter}`);
    for (const [name, run] of cases) {
      try { results.push({ case: name, passed: true, ...(await run()) }); console.log(`${name} PASS`); }
      catch (error) { results.push({ case: name, passed: false, error: error.stack || String(error) }); console.error(`${name} FAIL: ${error.message}`); }
    }
    const report = { passed: results.filter(result => result.passed).length, total: results.length, results, jsErrors, externalRequests };
    await writeFile(join(output, 'results.json'), JSON.stringify(report, null, 2) + '\n');
    console.log(JSON.stringify({ passed: report.passed, total: report.total, jsErrors, externalRequests, output }, null, 2));
    if (report.passed !== report.total || jsErrors.length || externalRequests.length) process.exitCode = 1;
  } finally {
    if (browser) await browser.close();
    if (server) {
      const closed = new Promise(resolveClosed => server.close(resolveClosed));
      server.closeAllConnections(); await closed;
    }
    await rm(bundle, { recursive: true, force: true });
  }
}

await main();
