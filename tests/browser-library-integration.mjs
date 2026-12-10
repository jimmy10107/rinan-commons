// Exercise the isolated review adapter. No production membership or circulation writes.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const serverless = process.env.SPARTICUZ_MODULE ? (await import(process.env.SPARTICUZ_MODULE)).default : null;
const origin = process.env.LIBRARY_REVIEW_ORIGIN || 'http://127.0.0.1:3000';
const qa = process.env.RINAN_LIBRARY_QA_DIR || path.join(os.tmpdir(), 'rinan-library-integration-qa');
mkdirSync(qa, { recursive: true });
const server = process.env.LIBRARY_REVIEW_START === '1' ? spawn(process.execPath, ['node_modules/next/dist/bin/next', 'dev', '--hostname', '127.0.0.1', '--port', new URL(origin).port || '3000'], {
  env: { ...process.env, LIBRARY_UX_PREVIEW: 'true', NEXT_TELEMETRY_DISABLED: '1' }, stdio: ['ignore', 'pipe', 'pipe'],
}) : null;
if (server) await new Promise((resolve, reject) => {
  const timer = setTimeout(() => { server.kill(); reject(new Error('Local review server did not become ready')); }, 45000);
  server.stdout.on('data', chunk => { if (chunk.toString().includes('Ready in')) { clearTimeout(timer); resolve(); } });
  server.on('exit', code => { clearTimeout(timer); reject(new Error('Local review server exited: ' + code)); });
  server.on('error', error => { clearTimeout(timer); reject(error); });
});
const browser = await chromium.launch({ executablePath: serverless ? await serverless.executablePath() : process.env.CHROMIUM_PATH || undefined, args: serverless?.args || ['--no-sandbox'] });
const result = { checks: [], errors: [], outboundRequests: [], screenshots: [] };
const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
  await context.route('**/*', route => {
    const url = route.request().url();
    if (url.startsWith(origin + '/')) return route.continue();
    result.outboundRequests.push(url); return route.fulfill({ status: 200, body: '' });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.on('pageerror', error => result.errors.push(error.message));
  await page.goto(origin + '/library/review/', { waitUntil: 'networkidle' });
  const summary = page.getByRole('region', { name: '館藏同步數量' });
  const first = page.locator('article[data-book-id]').first();
  await first.getByRole('button', { name: /^我想借《/ }).waitFor();
  const title = await first.getByRole('heading').textContent();
  const stock = (await summary.locator(':scope > div > strong').allTextContents()).map(text => Number.parseInt(text));
  await first.getByRole('button', { name: /^我想借《/ }).click();
  await page.getByRole('button', { name: /下一步/ }).click();
  await page.getByRole('button', { name: /借這 1 本/ }).click();
  await page.getByRole('heading', { name: '借好了，開心閱讀！' }).waitFor();
  await page.getByRole('button', { name: /自己蓋一枚借書章/ }).click();
  const dialog = page.getByRole('dialog');
  await dialog.waitFor();
  assert.match(await dialog.textContent(), new RegExp(escape(title)));
  assert.equal(await dialog.locator('canvas').count(), 0, 'layered printmaking works without WebGL');
  await dialog.getByTestId('design-river').click();
  for (let count = 1; count <= 4; count++) {
    await dialog.getByTestId('print-next').click();
    await page.waitForFunction(expected => document.querySelector('[data-testid=woodblock-workbench]')?.getAttribute('data-printed-count') === String(expected), count);
  }
  await dialog.getByRole('heading', { name: '練習版畫，印好了。' }).waitFor();
  await dialog.getByRole('button', { name: '收好，回到我的護照' }).click();
  result.checks.push('borrow receipt opens the exact loan ritual; four colour passes save one practice stamp with reduced motion');
  await page.getByRole('tab', { name: /收藏章/ }).click();
  assert.equal(await page.getByRole('tabpanel').getByRole('heading', { name: title, exact: true }).count(), 1);
  await page.getByRole('button', { name: '找書借書', exact: true }).click();
  await page.waitForFunction(expected => [...document.querySelectorAll('section[aria-label="館藏同步數量"] > div > strong')].map(e => Number.parseInt(e.textContent))[1] === expected, stock[1] - 1);
  result.checks.push('reader catalog immediately reflects the new borrowed copy');
  await page.getByRole('button', { name: '我的借閱', exact: true }).click();
  await page.getByRole('heading', { name: title, exact: true }).waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: path.join(qa, 'borrowed-cards-390.png'), fullPage: true });
  result.screenshots.push('borrowed-cards-390.png');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await page.getByRole('button', { name: /預覽工具/ }).click();
  await page.getByRole('button', { name: '工作人員點收', exact: true }).click();
  await page.getByRole('checkbox', { name: new RegExp('^' + escape(title)) }).check();
  await page.getByRole('button', { name: /核對點收/ }).click();
  await page.getByRole('checkbox', { name: /我已收到上述實體書/ }).check();
  await page.getByRole('button', { name: /確認點收 1 本/ }).click();
  await page.getByRole('heading', { name: '點收已完成' }).waitFor();
  await page.getByRole('button', { name: /預覽工具/ }).click();
  await page.getByRole('button', { name: '讀者借書', exact: true }).click();
  await page.waitForFunction(expected => [...document.querySelectorAll('section[aria-label="館藏同步數量"] > div > strong')].map(e => Number.parseInt(e.textContent))[1] === expected, stock[1]);
  await page.getByRole('button', { name: '閱讀護照', exact: true }).click();
  await page.getByRole('button', { name: title + '，蓋歸還紀念章', exact: true }).click();
  await dialog.getByTestId('design-rail').click();
  for (let count = 1; count <= 4; count++) {
    await dialog.getByTestId('print-next').click();
    await page.waitForFunction(expected => document.querySelector('[data-testid=woodblock-workbench]')?.getAttribute('data-printed-count') === String(expected), count);
  }
  await dialog.getByRole('heading', { name: '練習版畫，印好了。' }).waitFor();
  await dialog.getByRole('button', { name: '收好，回到我的護照' }).click();
  await page.getByRole('tab', { name: /收藏章/ }).click();
  assert.equal(await page.getByRole('tabpanel').getByRole('heading', { name: title, exact: true }).count(), 2);
  result.checks.push('staff receipt restores inventory and unlocks a separate, reader-claimed return stamp');
  const passport = page.getByRole('region', { name: '我的閱讀護照', exact: true });
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `no horizontal overflow at ${width}px`);
    await passport.screenshot({ path: path.join(qa, `passport-collection-${width}.png`) });
    result.screenshots.push(`passport-collection-${width}.png`);
  }
  await page.getByRole('tab', { name: /閱讀旅程/ }).click();
  const timeline = page.getByRole('tabpanel');
  assert.equal(await timeline.getByRole('heading', { name: title, exact: true }).count(), 2);
  assert.match(await timeline.textContent(), /借出一本書/);
  assert.match(await timeline.textContent(), /完成歸還點收/);
  assert.doesNotMatch(await timeline.textContent(), /你看過的書|已讀完|閱讀完成|排行榜/);
  await passport.screenshot({ path: path.join(qa, 'passport-journey-320.png') });
  result.screenshots.push('passport-journey-320.png');
  result.checks.push('private collection and timeline remain usable at 1440, 390 and 320px without inventing reading completion');
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.outboundRequests, [], 'review never calls production services');
  console.log(JSON.stringify(result, null, 2));
} finally {
  writeFileSync(path.join(qa, 'results.json'), JSON.stringify(result, null, 2));
  await browser.close();
  server?.kill();
}
