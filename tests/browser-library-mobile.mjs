// Mobile-first onboarding and reader smoke checks against the actual components.
// All requests outside this process are intercepted. Auth/loan data are local fixtures;
// this never sends a verification email or changes production circulation records.
// Run: node tests/browser-library-mobile.mjs
// Optional: PLAYWRIGHT_MODULE, ESBUILD_MODULE, SPARTICUZ_MODULE or CHROMIUM_PATH.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { catalogFixture } from './books-catalog-fixture.mjs';

const repo = fileURLToPath(new URL('..', import.meta.url));
const temporary = mkdtempSync(path.join(os.tmpdir(), 'rinan-mobile-build-'));
const qa = process.env.RINAN_LIBRARY_MOBILE_QA_DIR || path.join(os.tmpdir(), 'rinan-mobile-onboarding-qa');
const apiOrigin = 'https://library-mobile-test.invalid';
const result = { passed: false, checks: [], geometry: [], screenshots: [], errors: [], unexpectedRequests: [], mockedRequests: [] };
mkdirSync(qa, { recursive: true });
let browser, server;

const loan = {
  id: 'mobile-review-loan-1', book_id: 'book-005', title: '測試讀者的閱讀小旅行', author: '測試作者',
  cover: '/books/assets/covers/005.webp', borrowed_at: '2026-12-10T02:00:00.000Z',
  due_at: '2026-12-24T02:00:00.000Z', returned_at: null, received_at: null,
  contact_code: 'LOCAL001', overdue: 0, renewed: null,
};
const passport = {
  schemaVersion: 1, generatedAt: '2026-12-10T02:01:00.000Z',
  summary: { borrowedBooks: 1, borrowCount: 1, openLoans: 1, returnedLoans: 0, receivedReturns: 0, stampCount: 0, borrowStamps: 0, returnStamps: 0, claimableStamps: 1 },
  stamps: [], loans: [{ id: loan.id, bookId: loan.book_id, title: loan.title, author: loan.author, cover: loan.cover,
    contactCode: loan.contact_code, borrowedAt: loan.borrowed_at, dueAt: loan.due_at, effectiveDueAt: loan.due_at,
    returnedAt: null, receivedAt: null, renewal: 'none', overdue: false, eligibleKinds: ['borrow'], stamps: { borrow: null, return: null } }],
};

try {
  const [{ chromium }, esbuild, serverless] = await Promise.all([
    import(process.env.PLAYWRIGHT_MODULE || 'playwright'),
    import(process.env.ESBUILD_MODULE || 'esbuild'),
    process.env.SPARTICUZ_MODULE ? import(process.env.SPARTICUZ_MODULE).then(module => module.default) : null,
  ]);
  await esbuild.build({
    stdin: { contents: `
      import { createRoot } from 'react-dom/client';
      import { LibraryReader } from './library/reader';
      const config = window.__mobileConfig || {};
      window.__mobileQa = { lineInitCalls: 0, lineLoginCalls: [], lineState: { loggedIn: !!config.loggedIn, inClient: !!config.inClient } };
      window.liff = {
        init: async () => { window.__mobileQa.lineInitCalls++; },
        isLoggedIn: () => window.__mobileQa.lineState.loggedIn,
        isInClient: () => window.__mobileQa.lineState.inClient,
        logout: () => { window.__mobileQa.lineState.loggedIn = false; }, openWindow: () => {},
        getIDToken: () => window.__mobileQa.lineState.loggedIn ? 'lib.local-line-only' : null,
        login: options => { window.__mobileQa.lineLoginCalls.push(options); },
      };
      createRoot(document.getElementById('root')).render(<LibraryReader />);
    `, resolveDir: repo, sourcefile: 'library-mobile-test.tsx', loader: 'tsx' },
    outfile: path.join(temporary, 'mobile.js'), bundle: true, format: 'esm', jsx: 'automatic',
    loader: { '.module.css': 'local-css' },
    define: { 'process.env.NEXT_PUBLIC_BASE_PATH': '""', 'process.env.NEXT_PUBLIC_LIBRARY_API': JSON.stringify(apiOrigin), 'process.env.NODE_ENV': '"development"' },
    plugins: [{ name: 'local-line-sdk', setup(build) {
      build.onResolve({ filter: /^next\/script$/ }, () => ({ path: 'next-script', namespace: 'test-script' }));
      build.onLoad({ filter: /.*/, namespace: 'test-script' }, () => ({ contents: `
        import { useEffect } from 'react';
        export default function Script({ onReady }) {
          useEffect(() => {
            window.__mobileQa.releaseLineSdk = onReady;
            if (!window.__mobileConfig?.holdSdk) onReady();
          }, [onReady]); return null;
        }`, loader: 'jsx', resolveDir: repo }));
    } }],
  });
  // Use the site's own global CSS, except build-only Tailwind import. Library
  // styling uses CSS modules and does not depend on utility classes.
  writeFileSync(path.join(temporary, 'site.css'), ['globals.css', 'commons.css', 'refinement.css', 'entry-media.css']
    .map(file => readFileSync(path.join(repo, 'app', file), 'utf8').replace(/^@import\s+"tailwindcss";\s*/m, '')).join('\n'));
  const mime = { '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
  server = createServer((request, response) => {
    const pathname = new URL(request.url, 'http://localhost').pathname;
    if (pathname === '/library/') {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      response.end('<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/__mobile__/site.css"><link rel="stylesheet" href="/__mobile__/mobile.css"><div id="root"></div><script type="module" src="/__mobile__/mobile.js"></script></html>'); return;
    }
    const directory = pathname.startsWith('/__mobile__/') ? temporary : path.join(repo, 'public');
    const relative = pathname.startsWith('/__mobile__/') ? pathname.slice('/__mobile__'.length) : pathname;
    const file = path.resolve(directory, '.' + relative);
    if (!file.startsWith(directory + path.sep) || !existsSync(file) || !statSync(file).isFile()) { response.writeHead(404); response.end(); return; }
    response.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' }); response.end(readFileSync(file));
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  const origin = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ executablePath: serverless ? await serverless.executablePath() : process.env.CHROMIUM_PATH || undefined, args: serverless?.args || ['--no-sandbox'] });

  async function fixture({ width = 390, height = 844, session = false, linked = false, config = {}, path: suffix = '' } = {}) {
    const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce' });
    const requests = [];
    await context.addInitScript(({ session, config }) => {
      window.__mobileConfig = config;
      if (session) sessionStorage.setItem('library-member-session', 'lib.local-phone-only');
    }, { session, config });
    await context.route('**/*', async route => {
      const request = route.request(), url = new URL(request.url());
      if (url.origin === origin) return route.continue();
      if (url.origin !== apiOrigin) { result.unexpectedRequests.push(request.url()); return route.abort(); }
      const entry = { method: request.method(), path: url.pathname, body: request.postDataJSON() };
      requests.push(entry); result.mockedRequests.push(entry);
      let data, status = 200;
      if (entry.method === 'POST' && entry.path === '/api/auth/start') data = { id: 'local-challenge-' + requests.length };
      else if (entry.method === 'POST' && entry.path === '/api/auth/verify') {
        if (entry.body.code === '246810') data = { token: 'lib.local-phone-only' };
        else { status = 400; data = { error: '驗證碼不正確，請再試一次。' }; }
      } else if (entry.method === 'GET' && entry.path === '/api/me/profile') data = { profile: { name: '測試讀者', phone: '0900000000', email: 'reader@example.invalid' }, linked, chat: linked };
      else if (entry.method === 'GET' && entry.path === '/api/me/contact') data = { lineReminder: false, phone: '', email: '', officialAccountId: null, pushConfigured: false };
      else if (entry.method === 'GET' && entry.path === '/api/catalog') data = catalogFixture();
      else if (entry.method === 'GET' && entry.path === '/api/me/loans') data = [loan];
      else if (entry.method === 'GET' && entry.path === '/api/me/passport') data = passport;
      else { result.unexpectedRequests.push(entry.method + ' ' + request.url()); status = 405; data = { error: 'No real service or unsupported mutation in mobile QA.' }; }
      await route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });
    });
    const page = await context.newPage(); page.setDefaultTimeout(12000);
    page.on('pageerror', error => result.errors.push(error.message));
    await page.goto(origin + '/library/' + suffix, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof window.__mobileQa?.releaseLineSdk === 'function');
    return { context, page, requests };
  }
  async function screenshot(page, filename, fullPage = true) {
    await page.screenshot({ path: path.join(qa, filename), fullPage }); result.screenshots.push(filename);
  }
  async function assertClickable(locator, label) {
    await locator.scrollIntoViewIfNeeded();
    const hit = await locator.evaluate(element => {
      const box = element.getBoundingClientRect();
      const x = box.x + box.width / 2, y = box.y + box.height / 2;
      const target = document.elementFromPoint(x, y);
      return { insideViewport: x >= 0 && x < innerWidth && y >= 0 && y < innerHeight,
        hit: target === element || element.contains(target), text: target?.textContent?.trim().slice(0, 60) };
    });
    assert.ok(hit.insideViewport && hit.hit, `${label}: button is visible and receives taps (${hit.text})`);
  }
  async function geometry(page, label) {
    const metrics = await page.evaluate(() => {
      const visible = element => element.checkVisibility
        ? element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
        : !!element.getClientRects().length && getComputedStyle(element).visibility !== 'hidden';
      const inputs = [...document.querySelectorAll('input:not([type=hidden])')].filter(visible).map(element => ({ name: element.name, width: element.getBoundingClientRect().width, height: element.getBoundingClientRect().height, font: parseFloat(getComputedStyle(element).fontSize), label: element.labels?.[0]?.textContent.trim() }));
      const actions = [...document.querySelectorAll('button,summary,a')].filter(visible).filter(element => !element.className?.includes?.('skip')).map(element => {
        const bounds = element.getBoundingClientRect(); return { text: (element.getAttribute('aria-label') || element.textContent).trim().slice(0, 60), width: bounds.width, height: bounds.height };
      });
      return { width: innerWidth, scrollWidth: document.documentElement.scrollWidth, inputs, actions };
    });
    result.geometry.push({ label, ...metrics });
    assert.ok(metrics.scrollWidth <= metrics.width, `${label}: no horizontal overflow`);
    for (const input of metrics.inputs) { assert.ok(input.font >= 16, `${label}: ${input.name} at least 16px`); assert.ok(input.label, `${label}: ${input.name} has visible label`); }
    return metrics;
  }

  // Initial viewport: no extra choice screen or explanation above registration.
  for (const [width, height] of [[320, 740], [390, 844], [430, 932], [1440, 1000]]) {
    const { context, page, requests } = await fixture({ width, height });
    try {
      await page.locator('input[name=email]').waitFor();
      assert.equal(await page.locator('input[name=phone]').count(), 1);
      assert.equal(await page.locator('input[name=name]').count(), 1);
      const primary = page.getByRole('button', { name: /^寄送驗證碼/ });
      assert.equal(await primary.count(), 1);
      const dimensions = await primary.boundingBox();
      assert.ok(dimensions.height >= 44, 'primary has a finger-sized hit target');
      if (width === 390 || width === 430) assert.ok(dimensions.y + dimensions.height <= height, `registration CTA visible at ${width}px before scrolling`);
      const rules = page.getByText('借閱與還書說明', { exact: true });
      assert.ok((await rules.boundingBox()).y > dimensions.y, 'borrow/return explanation follows the first registration action');
      const metrics = await geometry(page, `register-${width}`);
      for (const action of metrics.actions) assert.ok(action.height >= 44, `register-${width}: target ${action.text} >= 44px`);
      await assertClickable(primary, `register-${width}`);
      await page.evaluate(() => scrollTo(0, 0));
      assert.equal(await page.evaluate(() => window.__mobileQa.lineLoginCalls.length), 0, 'first visit does not start LINE login');
      assert.equal(requests.length, 0, 'first visit does not create membership or send email');
      await screenshot(page, `register-${width}.png`);
      result.checks.push(`registration first, labelled fields, clear CTA and no automatic auth at ${width}px`);
    } finally { await context.close(); }
  }

  // Small screen and text-only zoom: natural vertical scrolling retains the CTA,
  // all content reflows and a keyboard-focused action is never covered.
  for (const textZoom of [1, 2]) {
    const { context, page } = await fixture({ width: 390, height: 667 });
    try {
      await page.locator('input[name=email]').waitFor();
      if (textZoom === 2) await page.evaluate(() => {
        const values = [...document.querySelectorAll('h1,h2,h3,p,label,small,strong,button,input,summary,a,span')]
          .filter(element => element instanceof HTMLElement)
          .map(element => ({ element, size: parseFloat(getComputedStyle(element).fontSize) }));
        for (const { element, size } of values) element.style.setProperty('font-size', `${size * 2}px`, 'important');
        const style = document.createElement('style');
        style.textContent = 'input::placeholder { font-size: inherit !important; }'; document.head.appendChild(style);
      });
      await geometry(page, `register-390x667-text-${textZoom * 100}`);
      await page.locator('input[name=email]').focus();
      await page.keyboard.press('Tab');
      const primary = page.getByRole('button', { name: /^寄送驗證碼/ });
      assert.ok(await primary.evaluate(element => document.activeElement === element), 'keyboard moves from final field to primary action');
      assert.ok(await primary.evaluate(element => getComputedStyle(element).outlineStyle !== 'none'), 'keyboard focus remains visible');
      await assertClickable(primary, `register-390x667-text-${textZoom * 100}`);
      await screenshot(page, `register-390x667-text-${textZoom * 100}.png`);
      result.checks.push(`390x667 at ${textZoom * 100}% text: reflow, visible keyboard focus and unblocked primary action`);
    } finally { await context.close(); }
  }

  // Registration, duplicate protection, native code validation, server error and recovery.
  {
    const { context, page, requests } = await fixture();
    try {
      await page.locator('input[name=phone]').fill('0900000000');
      await page.locator('input[name=name]').fill('測試讀者');
      await page.locator('input[name=email]').fill('reader@example.invalid');
      await page.evaluate(() => { const form = document.querySelector('form'); form.requestSubmit(); form.requestSubmit(); });
      const code = page.locator('input[name=code]'); await code.waitFor();
      assert.equal(requests.filter(request => request.path === '/api/auth/start').length, 1, 'double submit only starts one challenge');
      assert.equal(requests.find(request => request.path === '/api/auth/start').body.mode, 'register');
      assert.ok(await code.evaluate(element => document.activeElement === element), 'OTP input receives focus');
      assert.equal(await code.getAttribute('autocomplete'), 'one-time-code');
      await screenshot(page, 'verify-390.png');
      await code.fill('12345');
      await page.locator('form').evaluate(form => form.requestSubmit());
      assert.equal(requests.filter(request => request.path === '/api/auth/verify').length, 0, 'five digits are not sent');
      await code.fill('000000'); await page.locator('form').evaluate(form => form.requestSubmit());
      await page.getByRole('alert').waitFor();
      assert.equal(await page.getByRole('alert').evaluate(element => element === document.activeElement), true, 'error is focused');
      assert.match(await page.getByRole('alert').textContent(), /驗證碼不正確/);
      await code.fill('246810'); await page.locator('form').evaluate(form => form.requestSubmit());
      await page.getByRole('navigation', { name: '借閱功能' }).waitFor();
      await page.locator('article[data-book-id]').first().waitFor();
      assert.equal(await page.evaluate(() => sessionStorage.getItem('library-member-session')), 'lib.local-phone-only');
      await screenshot(page, 'books-390.png');
      await geometry(page, 'books-390');
      result.checks.push('registration uses one challenge, accessible OTP, server error recovery and authenticated book browser');
    } finally { await context.close(); }
  }

  // Returning users can choose phone or LINE directly, without entering signup data.
  {
    const { context, page, requests } = await fixture();
    try {
      await page.getByRole('button', { name: '手機登入', exact: true }).click();
      assert.equal(await page.locator('input[name=email]').count(), 0);
      assert.equal(await page.locator('input[name=name]').count(), 0);
      await page.locator('input[name=phone]').fill('0900000000');
      await page.locator('form').evaluate(form => form.requestSubmit());
      await page.locator('input[name=code]').waitFor();
      assert.equal(requests.find(request => request.path === '/api/auth/start').body.mode, 'login');
      result.checks.push('existing phone member uses the login challenge, not a new registration');
    } finally { await context.close(); }
  }
  {
    const { context, page, requests } = await fixture();
    try {
      await page.getByRole('button', { name: 'LINE 登入', exact: true }).click();
      await page.waitForFunction(() => window.__mobileQa.lineLoginCalls.length === 1);
      const redirect = await page.evaluate(() => window.__mobileQa.lineLoginCalls[0].redirectUri);
      assert.match(redirect, /^https:\/\/www\.rinancommons\.com\/library\//);
      assert.equal(new URL(redirect).searchParams.get('login'), 'line');
      assert.equal(requests.filter(request => request.method === 'POST').length, 0);
      result.checks.push('LINE alternative calls explicit LIFF login with canonical callback and no registration write');
    } finally { await context.close(); }
  }

  // A slow SDK must not discard the signup a reader has already started.
  {
    const { context, page, requests } = await fixture({ config: { holdSdk: true } });
    try {
      await page.locator('input[name=name]').fill('尚未送出的名字');
      await page.locator('input[name=phone]').fill('0900000000');
      await page.evaluate(() => {
        window.__mobileQa.lineState = { loggedIn: true, inClient: true };
        window.__mobileQa.releaseLineSdk();
      });
      await page.waitForFunction(() => window.__mobileQa.lineInitCalls === 1);
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.equal(await page.locator('input[name=name]').inputValue(), '尚未送出的名字');
      assert.equal(await page.locator('input[name=phone]').inputValue(), '0900000000');
      assert.equal(requests.length, 0, 'SDK release cannot silently switch to an existing identity');
      result.checks.push('late LIFF initialization preserves an active registration and its typed fields');
    } finally { await context.close(); }
  }

  // Deliberate LINE callback still restores the requested private passport view.
  {
    const { context, page } = await fixture({ linked: true, config: { loggedIn: true, inClient: true }, path: '?login=line&line_return=1&view=passport' });
    try {
      await page.getByRole('region', { name: '我的閱讀護照', exact: true }).waitFor();
      assert.equal(await page.locator('input[name=phone]').count(), 0);
      assert.equal(await page.getByRole('button', { name: '閱讀護照', exact: true }).getAttribute('aria-pressed'), 'true');
      await geometry(page, 'line-callback-passport-390');
      await screenshot(page, 'passport-390.png');
      result.checks.push('explicit LINE callback opens the requested reading passport instead of first-time registration');
    } finally { await context.close(); }
  }

  // Reader navigation and current loan information remain reachable on narrow screens.
  {
    const { context, page } = await fixture({ session: true, linked: true, width: 320, height: 740 });
    try {
      await page.locator('article[data-book-id]').first().waitFor();
      await geometry(page, 'books-320');
      await page.getByRole('button', { name: '我的借閱', exact: true }).click();
      await page.getByRole('heading', { name: loan.title, exact: true }).waitFor();
      await geometry(page, 'current-loans-320');
      assert.match(await page.locator('main').textContent(), /工作人員/);
      await screenshot(page, 'loans-320.png');
      await page.getByRole('button', { name: '閱讀護照', exact: true }).click();
      await page.getByRole('region', { name: '我的閱讀護照', exact: true }).waitFor();
      await geometry(page, 'passport-320');
      await screenshot(page, 'passport-320.png');
      result.checks.push('320px reader can navigate available books, current loans and eligible passport without overflow');
    } finally { await context.close(); }
  }
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.unexpectedRequests, [], 'no request may reach a real external service');
  result.passed = true;
  console.log(JSON.stringify({ passed: result.passed, checks: result.checks, screenshots: result.screenshots,
    errors: result.errors, unexpectedRequests: result.unexpectedRequests,
    mockedRequestCount: result.mockedRequests.length, resultFile: path.join(qa, 'results.json') }, null, 2));
} finally {
  writeFileSync(path.join(qa, 'results.json'), JSON.stringify(result, null, 2));
  await browser?.close(); if (server) await new Promise(resolve => server.close(resolve));
  rmSync(temporary, { recursive: true, force: true });
}
