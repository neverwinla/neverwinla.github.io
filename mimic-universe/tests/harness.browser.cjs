/* Requires Playwright; use NODE_PATH if it is installed outside this repository. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { resolve } = require('node:path');
const source = process.argv[2];
if (!source) throw new Error('Usage: node harness.browser.cjs <index.html path or deployed URL>');
const url = new URL(/^https?:/.test(source) ? source : pathToFileURL(resolve(source)).href);
url.hash = 'run=sofa__variant_0&harness=medenv';
(async () => {
 const browser = await chromium.launch({ args: ['--no-sandbox'] });
 try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
  const errors = []; page.on('pageerror', e => errors.push(String(e)));
  await page.goto(url.href, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.mimicReplay?.ready);
  const selected = await page.locator('.task-item.selected').innerText();
  const time = await page.evaluate(() => mimicReplay.time);
  assert.equal(await page.locator('#harness-overview').getAttribute('data-route'), 'medenv');
  for (const route of ['ehrqa', 'icu', 'medenv']) {
   await page.locator('#harness-tab-' + route).click();
   assert.equal(await page.locator('#harness-tab-' + route).getAttribute('aria-selected'), 'true');
   await page.waitForFunction(() => { const i = document.querySelector('.harness-diagram'); return i.complete && i.naturalWidth === 1440; });
   assert.equal(await page.locator('.task-item.selected').innerText(), selected);
   assert.equal(await page.evaluate(() => mimicReplay.time), time);
   assert.equal(await page.evaluate(() => new URLSearchParams(location.hash.slice(1)).get('run')), 'sofa__variant_0');
  }
  await page.reload({ waitUntil: 'networkidle' });
  assert.equal(await page.locator('#harness-overview').getAttribute('data-route'), 'medenv');
  await page.locator('#harness-tab-medenv').focus(); await page.keyboard.press('ArrowRight');
  assert.equal(await page.locator('#harness-tab-icu').getAttribute('aria-selected'), 'true');
  await page.keyboard.press('Home');
  assert.equal(await page.locator('#harness-tab-ehrqa').getAttribute('aria-selected'), 'true');
  await page.locator('#harness-toggle').click(); assert.equal(await page.locator('#harness-body').isHidden(), true);
  await page.locator('#harness-nav').click(); assert.equal(await page.locator('#harness-body').isVisible(), true);
  await page.locator('.harness-replay-link').click(); await page.locator('#play').click();
  await page.waitForTimeout(300); assert.equal(await page.evaluate(() => mimicReplay.playing), true);
  await page.evaluate(() => mimicReplay.pause());
  await page.locator('#theme').click();
  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, reducedMotion: 'reduce' });
  mobile.on('pageerror', e => errors.push(String(e)));
  await mobile.goto(url.href, { waitUntil: 'networkidle' });
  assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  await mobile.locator('#harness-tab-icu').click();
  const scroll = mobile.locator('.harness-diagram-scroll');
  assert.ok(await scroll.evaluate(e => e.scrollWidth > e.clientWidth));
  await scroll.evaluate(e => e.scrollLeft = e.scrollWidth);
  assert.ok(await scroll.evaluate(e => e.scrollLeft > 0));
  await mobile.locator('#harness-tab-medenv').click();
  assert.deepEqual(errors, []);
  console.log('PASS: task switching preserves replay, URL persistence, keyboard controls, collapse/expand, playback, theme, mobile layout.');
 } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
