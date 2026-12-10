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

Four-pass printmaking cases cover 320/390/1440px, real layer accumulation,
no writes for the first three passes, persisted success, preview, retry,
reduced-motion timeout reconciliation, server-preserved design, modal focus,
and direct-open / abandoned artwork without a write.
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
  window.__activeRafs = new Set();
  const nativeRaf = window.requestAnimationFrame.bind(window);
  const nativeCancel = window.cancelAnimationFrame.bind(window);
  window.requestAnimationFrame = callback => {
    const id = nativeRaf(time => { window.__activeRafs.delete(id); callback(time); });
    window.__activeRafs.add(id); return id;
  };
  window.cancelAnimationFrame = id => { window.__activeRafs.delete(id); nativeCancel(id); };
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

    const workbench = page => page.getByTestId('woodblock-workbench');
    const paper = page => page.getByTestId('woodblock-paper');
    const printButton = page => page.getByTestId('print-next');
    const postCount = page => page.evaluate(() => window.__passportQa.calls.filter(call => call.method === 'POST').length);
    const savedHeading = page => page.getByRole('dialog').getByRole('heading', { name: /收好了。|練習.*好了。/ });
    const currentDesign = page => paper(page).locator('svg[data-design]').getAttribute('data-design');
    const visibleInks = page => paper(page).locator('svg[data-design] g[data-ink]').evaluateAll(groups => groups.filter(group => {
      const style = getComputedStyle(group);
      return style.display !== 'none' && style.visibility !== 'hidden' && Number(style.opacity) > 0;
    }).map(group => group.getAttribute('data-ink')));
    async function printPass(page, completed) {
      const before = await postCount(page);
      assert.equal(await workbench(page).getAttribute('data-printed-count'), String(completed - 1));
      await printButton(page).click();
      await until(async () => await workbench(page).getAttribute('data-printed-count') === String(completed), 'The next colour never appeared on the paper');
      if (completed < 4) {
        await until(async () => await printButton(page).isEnabled(), 'The print action did not settle');
        assert.equal(await postCount(page), before, `Pass ${completed} must not save a stamp`);
      }
      await until(async () => (await visibleInks(page)).length === completed, `Exactly ${completed} ink layers should become visible on the actual paper`);
    }
    async function allPasses(page) { for (let completed = 1; completed <= 4; completed++) await printPass(page, completed); }
    async function settle(page) {
      await until(async () => await workbench(page).getAttribute('data-animation') === 'idle', 'The printing animation did not settle');
      await until(() => page.evaluate(() => window.__activeRafs.size === 0), 'The print scene retained an idle RAF loop');
    }

    async function layout(width) {
      return withPage({ width }, async page => {
        const layoutMetrics = await measurements(page); assertNoOverflow(layoutMetrics, width);
        await screenshot(page, `passport-ready-${width}`);
        await openFirst(page); await visible(workbench(page));
        assert.equal(await workbench(page).getAttribute('data-printed-count'), '0');
        assert.equal((await visibleInks(page)).length, 0);
        assert.equal(await page.locator('dialog canvas').count(), 0, 'Layered artwork must work without WebGL');
        const dialogMetrics = await measurements(page); assertNoOverflow(dialogMetrics, width);
        const controls = await page.locator('dialog button').evaluateAll(buttons => buttons
          .filter(button => !button.matches(':disabled') && button.offsetParent !== null)
          .map(button => ({ name: button.textContent, width: button.getBoundingClientRect().width, height: button.getBoundingClientRect().height })));
        assert.ok(controls.every(control => control.width >= 44 && control.height >= 44), JSON.stringify(controls));
        await screenshot(page, `printmaking-workbench-${width}`, false);
        const mobileVisibility = [];
        if (width <= 390) {
          for (const height of width === 390 ? [900, 844] : [900]) {
            await page.setViewportSize({ width, height });
            const details = await page.evaluate(() => {
              const actions = ['ink-ochre', 'ink-sage', 'ink-blue', 'ink-key', 'print-next'];
              return { height: innerHeight, actions: actions.map(id => {
                const node = document.querySelector(`[data-testid="${id}"]`);
                const rect = node.getBoundingClientRect();
                const x = rect.left + rect.width / 2;
                const unobstructed = [rect.top + 4, rect.top + rect.height / 2, rect.bottom - 4]
                  .every(y => y >= 0 && y <= innerHeight && node.contains(document.elementFromPoint(x, y)));
                return { id, top: rect.top, bottom: rect.bottom, unobstructed };
              }) };
            });
            mobileVisibility.push(details);
            await screenshot(page, `printmaking-initial-${width}x${height}`, false);
          }
          assert.ok(mobileVisibility.every(view => view.actions.every(action => action.unobstructed)), `Initial ink choices or action are covered: ${JSON.stringify(mobileVisibility)}`);
          if (width === 390) {
            await page.setViewportSize({ width, height: 667 });
            assertNoOverflow(await measurements(page), width);
            for (const id of ['ink-ochre', 'ink-sage', 'ink-blue', 'ink-key', 'print-next']) {
              const target = page.getByTestId(id);
              await target.scrollIntoViewIfNeeded();
              const exposed = await target.evaluate(node => {
                const rect = node.getBoundingClientRect();
                const x = rect.left + rect.width / 2;
                return [rect.top + 4, rect.top + rect.height / 2, rect.bottom - 4]
                  .every(y => y >= 0 && y <= innerHeight && node.contains(document.elementFromPoint(x, y)));
              });
              assert.ok(exposed, `${id} must become unobstructed after scrolling at 390x667`);
              if (id === 'ink-key' || id === 'print-next') await screenshot(page, `printmaking-scrolled-${id === 'ink-key' ? 'colours' : 'action'}-390x667`, false);
            }
          }
          await page.setViewportSize({ width, height: 900 });
          await page.getByRole('dialog').evaluate(dialog => { dialog.scrollTop = 0; });
        }
        await printPass(page, 1); await printPass(page, 2);
        await settle(page); assertNoOverflow(await measurements(page), width);
        await screenshot(page, `two-colour-print-${width}`, false);
        assert.equal(await postCount(page), 0);
        await page.keyboard.press('Escape'); await noDialog(page); await focused(firstClaim(page));
        await until(() => page.evaluate(() => window.__activeRafs.size === 0), 'Unmount must cancel any remaining RAF');
        return { layout: layoutMetrics, dialog: dialogMetrics, mobileVisibility, allControlsAtLeast44px: true, partialPrintNoWrite: true };
      });
    }
    async function success(preview = false) {
      return withPage({ query: preview ? '?preview=1' : '' }, async page => {
        await page.evaluate(() => { window.__passportQa.mode = 'slow'; });
        await openFirst(page);
        const river = page.getByTestId('design-river');
        await river.click(); assert.equal(await river.getAttribute('aria-pressed'), 'true');
        const reads = await page.evaluate(() => window.__passportQa.calls.length);
        await page.evaluate(() => window.__passportQa.bump());
        await until(() => page.evaluate(count => window.__passportQa.calls.length > count, reads), 'Background refresh did not run');
        assert.equal(await river.getAttribute('aria-pressed'), 'true'); await focused(river);
        await printPass(page, 1); await printPass(page, 2);
        const revisionCalls = await page.evaluate(() => window.__passportQa.calls.length);
        await page.evaluate(() => window.__passportQa.bump());
        await until(() => page.evaluate(count => window.__passportQa.calls.length > count, revisionCalls), 'Mid-print refresh did not run');
        assert.equal(await workbench(page).getAttribute('data-printed-count'), '2');
        assert.equal(await currentDesign(page), 'river');
        await printPass(page, 3);
        assert.equal(await postCount(page), 0);
        await screenshot(page, preview ? 'three-colour-preview' : 'three-colour-print', false);
        await printPass(page, 4);
        await until(async () => await postCount(page) === 1, 'The final pass did not request one save');
        assert.ok(await printButton(page).isDisabled());
        await printButton(page).evaluate(button => { button.click(); button.click(); });
        assert.equal(await postCount(page), 1, 'Double click while saving must not duplicate a POST');
        assert.equal(await page.evaluate(() => window.__passportQa.data.stamps.length), 1);
        assert.equal(await savedHeading(page).count(), 0, 'No success before persisted confirmation');
        await screenshot(page, preview ? 'print-saving-preview' : 'print-saving', false);
        await page.evaluate(() => window.__passportQa.release());
        await visible(savedHeading(page)); await settle(page);
        await screenshot(page, preview ? 'print-success-preview' : 'print-success', false);
        assert.equal(await currentDesign(page), 'river');
        assert.equal(await page.evaluate(() => window.__passportQa.data.stamps.find(stamp => stamp.loanId === 'loan-1').design), 'river');
        assert.deepEqual(await page.evaluate(() => window.__passportQa.calls.filter(call => call.method === 'POST').map(call => call.path)), ['/api/me/stamps']);
        await page.getByRole('button', { name: '收好，回到我的護照' }).click();
        await focused(page.getByRole('heading', { name: '我的閱讀護照' }));
        await page.getByRole('tab', { name: '收藏章 2' }).click();
        await screenshot(page, preview ? 'collection-preview-390' : 'collection-390');
        assert.equal(await page.getByRole('article').count(), 2);
        const collected = page.getByRole('article').filter({ has: page.getByRole('heading', { name: '綠色生活的第一步', exact: true }) });
        assert.equal(await collected.locator('svg[data-design]').getAttribute('data-design'), 'river');
        assert.equal(await collected.locator('svg[data-design] g[data-ink]').count(), 4);
        return { fourColourLayers: true, firstThreePassesNoWrite: true, postOnlyOnce: true, noOptimisticCollection: true, refreshKeepsDesignAndProgress: true };
      });
    }
    async function retry() {
      return withPage({ blockGl: true, reduce: true }, async page => {
        await page.evaluate(() => { window.__passportQa.mode = 'fail'; }); await openFirst(page);
        await allPasses(page);
        await visible(page.getByRole('button', { name: '確認是否已收好' }));
        assert.equal(await page.evaluate(() => window.__passportQa.data.stamps.length), 1);
        assert.equal(await workbench(page).getAttribute('data-printed-count'), '4');
        assert.equal((await visibleInks(page)).length, 4);
        await page.getByRole('button', { name: '確認是否已收好' }).click();
        await until(async () => await page.getByRole('button', { name: '確認是否已收好' }).isEnabled(), 'Read verification did not settle');
        assert.equal(await postCount(page), 1, 'Checking the result must use GET, not another POST');
        assert.equal(await workbench(page).getAttribute('data-printed-count'), '4');
        await page.evaluate(() => { window.__passportQa.mode = 'ok'; });
        await printButton(page).click();
        await visible(savedHeading(page));
        assert.equal(await postCount(page), 2);
        assert.equal(await page.locator('dialog canvas').count(), 0);
        return { noWebglDependency: true, failedPostNoStamp: true, retryRetainsAllFourLayers: true };
      });
    }
    async function reconcile() {
      return withPage({ reduce: true }, async page => {
        await page.evaluate(() => { window.__passportQa.mode = 'commit-fail'; }); await openFirst(page);
        await allPasses(page);
        await visible(page.getByRole('button', { name: '確認是否已收好' }));
        await page.getByRole('button', { name: '確認是否已收好' }).click();
        await visible(savedHeading(page));
        assert.equal(await postCount(page), 1);
        assert.equal((await visibleInks(page)).length, 4);
        assert.equal(await page.locator('canvas').count(), 0);
        await screenshot(page, 'print-reconciled-reduced-motion', false);
        return { reducedMotion: true, timeoutReconciledWithoutSecondPost: true };
      });
    }
    async function existing() {
      return withPage({ reduce: true }, async page => {
        await page.evaluate(() => { window.__passportQa.mode = 'race-existing'; }); await openFirst(page);
        await page.getByTestId('design-river').click();
        await allPasses(page); await visible(savedHeading(page));
        assert.equal(await postCount(page), 1);
        assert.equal(await currentDesign(page), 'rail', 'Previously saved design returned by the server must win');
        assert.equal(await page.evaluate(() => window.__passportQa.data.stamps.find(stamp => stamp.loanId === 'loan-1').design), 'rail');
        return { persistedOriginalDesignPreserved: true };
      });
    }
    async function modal() {
      return withPage({ reduce: true }, async page => {
        await openFirst(page);
        assert.ok(await page.locator('dialog').evaluate(dialog => dialog.matches(':modal')));
        for (const [key, count] of [['Tab', 22], ['Shift+Tab', 18]]) {
          for (let i = 0; i < count; i++) {
            await page.keyboard.press(key);
            assert.ok(await page.evaluate(() => !!document.activeElement.closest('dialog')), 'Focus escaped the modal');
          }
        }
        await printButton(page).focus(); await page.keyboard.press('Enter');
        await until(async () => await workbench(page).getAttribute('data-printed-count') === '1', 'Keyboard activation did not print');
        assert.equal(await postCount(page), 0);
        await page.mouse.click(1, 1); await noDialog(page); await focused(firstClaim(page));
        assert.equal(await page.evaluate(() => window.__passportQa.outside), 0);
        return { strictModeNativeModal: true, focusTrap: true, keyboardPrinting: true, backdropReturnFocus: true };
      });
    }
    async function initial() {
      return withPage({ reduce: true, query: '?initial=loan-1' }, async page => {
        await visible(page.getByRole('dialog'));
        assert.equal(await postCount(page), 0);
        assert.ok(await page.evaluate(() => window.__passportQa.handled));
        await page.getByRole('button', { name: '下次再蓋也可以' }).click(); await noDialog(page);
        const reads = await page.evaluate(() => window.__passportQa.calls.length);
        await page.evaluate(() => window.__passportQa.bump());
        await until(() => page.evaluate(count => window.__passportQa.calls.length > count, reads), 'Background refresh did not run');
        await noDialog(page);
        return { deepLinkNoPost: true, oneOpenOnly: true };
      });
    }
    async function abandon() {
      return withPage({}, async page => {
        await openFirst(page);
        await printPass(page, 1); await printPass(page, 2); await printPass(page, 3);
        await printButton(page).click();
        await page.getByRole('button', { name: '關閉蓋章視窗' }).click();
        await noDialog(page); await focused(firstClaim(page));
        await new Promise(resolveWait => setTimeout(resolveWait, 1500));
        assert.equal(await postCount(page), 0, 'Closing during the final animation before save must not write later');
        assert.equal(await page.evaluate(() => window.__passportQa.data.stamps.length), 1);
        await until(() => page.evaluate(() => window.__activeRafs.size === 0), 'Unmount must stop the animation');
        return { finalPassCancelledBeforeWrite: true };
      });
    }

    async function inkOrder() {
      return withPage({ reduce: true }, async page => {
        await openFirst(page);
        const order = ['blue', 'key', 'ochre', 'sage'];
        for (const [index, ink] of order.entries()) {
          await page.getByTestId('ink-' + ink).click();
          await printPass(page, index + 1);
          assert.deepEqual((await visibleInks(page)).sort(), order.slice(0, index + 1).sort());
        }
        await visible(savedHeading(page));
        assert.equal(await postCount(page), 1);
        return { freeColourOrder: true, eachInkOnlyOnce: true };
      });
    }
    async function restart() {
      return withPage({ reduce: true }, async page => {
        await openFirst(page); await page.getByTestId('design-river').click();
        await printPass(page, 1); await printPass(page, 2);
        assert.ok(await page.getByTestId('design-rice').isDisabled(), 'Changing the design mid-print must be explicit');
        await page.getByRole('button', { name: '換一幅圖，重新套印' }).click();
        assert.equal(await workbench(page).getAttribute('data-printed-count'), '0');
        assert.equal((await visibleInks(page)).length, 0);
        await page.getByTestId('design-rice').click();
        assert.equal(await currentDesign(page), 'rice');
        assert.equal(await postCount(page), 0);
        await printPass(page, 1);
        assert.deepEqual(await visibleInks(page), ['ochre']);
        return { explicitRestartClearsPreviousLayers: true, restartedPrintNoWrite: true };
      });
    }
    async function inspectSaved() {
      return withPage({ width: 320, reduce: true }, async page => {
        await page.getByRole('tab', { name: '收藏章 1' }).click();
        const card = page.getByRole('article').filter({ has: page.getByRole('heading', { name: '把故事帶回家', exact: true }) });
        await card.getByRole('button', { name: /放大/ }).click();
        await visible(page.getByRole('dialog'));
        assert.equal(await page.getByRole('dialog').locator('svg[data-design="rail"]').count(), 1);
        assert.equal(await printButton(page).count(), 0, 'A saved print must open read-only');
        assertNoOverflow(await measurements(page), 320);
        await screenshot(page, 'saved-edition-detail-320', false);
        await page.keyboard.press('Escape'); await noDialog(page);
        assert.equal(await postCount(page), 0);
        await focused(card.getByRole('button', { name: /放大/ }));
        return { collectedEditionOpensReadOnly: true, savedDetailNoWrite: true };
      });
    }

    const cases = [
      ...[320, 390, 1440].map(width => [`printmaking-layout-${width}`, () => layout(width)]),
      ['four-pass-confirmed-save-and-background-refresh', () => success()],
      ['memory-preview-complete-four-pass-ritual', () => success(true)],
      ['preserved-artwork-after-save-error-and-retry', retry],
      ['reduced-motion-commit-timeout-reconcile', reconcile],
      ['server-original-design-is-preserved', existing],
      ['modal-keyboard-and-backdrop', modal],
      ['initial-loan-direct-open-no-post', initial],
      ['abandoned-partial-artwork-does-not-write', abandon],
      ['reader-can-choose-colour-order', inkOrder],
      ['explicit-restart-clears-colour-layers', restart],
      ['saved-print-opens-read-only', inspectSaved],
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
