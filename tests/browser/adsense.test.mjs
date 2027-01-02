import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { chromium } from 'playwright-core';
import settings from '../../adsense.json' with { type: 'json' };
import { adSense } from '../../scripts/adsense.mjs';
import { chrome } from './offline.mjs';

const dist = new URL('../../dist/', import.meta.url);
const read = (file) => readFileSync(new URL(file, dist), 'utf8');
const article = read('guide/index.html');

test('AdSense verification is static and only the field guide can request an ad', () => {
  const { verification, unit } = adSense(settings);
  assert.equal(read('ads.txt'), `google.com, ${settings.publisherId}, DIRECT, f08c47fec0942fa0\n`);
  for (const html of [read('index.html'), article]) {
    assert.ok(html.split('</head>')[0].includes(verification));
    assert.equal(html.match(/google-adsense-account/g)?.length, 1);
  }
  for (const file of ['index.html', 'privacy/index.html', 'p/saturn/index.html', 'Orbitona.html', 'sw.js']) {
    const html = read(file);
    assert.doesNotMatch(html, /adsbygoogle|googlesyndication/);
    if (file !== 'index.html') assert.ok(!html.includes(settings.publisherId));
  }
  assert.match(read('sw.js'), /"guide\/index.html"/);
  assert.match(read('sw.js'), /"privacy\/index.html"/);
  assert.doesNotMatch(read('sw.js'), /"ads.txt"/);
  if (settings.guideSlot) assert.ok(article.includes(unit));
  else assert.doesNotMatch(article, /adsbygoogle|googlesyndication|<aside/);
  assert.equal(adSense({ ...settings, guideSlot: '' }).unit, '');
  assert.throws(() => adSense({ ...settings, publisherId: 'pub-123' }), /publisher/);
  assert.throws(() => adSense({ ...settings, guideSlot: '"><script>' }), /data-ad-slot/);
});

test('one inline banner fits the reader, with no requests offline, in previews or on small screens', async (t) => {
  const browser = await chromium.launch(chrome ? { executablePath: chrome } : { channel: 'chrome' });
  t.after(() => browser.close());
  const page = await browser.newPage({ serviceWorkers: 'block' });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  // Intercept every request, including the library. Never generate real impressions in CI.
  const { unit } = adSense({ ...settings, guideSlot: '1234567890' });
  const html = article.replace(/<!-- guide-ad -->[\s\S]*?<!-- end guide-ad -->/, unit);
  const live = 'https://orbitona.com/guide/';
  const calls = [];
  let blocked = false;
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/guide/') return route.fulfill({ contentType: 'text/html', body: html });
    if (url.pathname.startsWith('/assets/') && url.pathname.endsWith('.css')) {
      return route.fulfill({ contentType: 'text/css', body: read(url.pathname.slice(1)) });
    }
    if (url.host === 'pagead2.googlesyndication.com') {
      calls.push(url.href);
      if (blocked) return route.abort();
      return route.fulfill({ contentType: 'text/javascript', body: 'document.querySelector("ins").dataset.adStatus = "filled";' });
    }
    return route.abort();
  });
  const banner = page.locator('ins.adsbygoogle');
  const wrapper = page.locator('.guide-unit');
  await page.goto('http://localhost:4173/guide/');
  assert.equal(await wrapper.isVisible(), false);
  await page.context().setOffline(true);
  await page.goto(live);
  assert.equal(await wrapper.isVisible(), false);
  await page.context().setOffline(false);
  await page.setViewportSize({ width: 320, height: 700 });
  await page.reload();
  assert.equal(await wrapper.isVisible(), false);
  assert.equal(calls.length, 0);

  for (const [width, w, h] of [[360, 320, 50], [640, 468, 60], [1024, 728, 90]]) {
    await page.setViewportSize({ width, height: 740 });
    await page.reload();
    assert.equal(await banner.getAttribute('data-ad-status'), 'filled');
    assert.equal(await banner.getAttribute('data-ad-client'), 'ca-' + settings.publisherId);
    assert.equal(await banner.getAttribute('data-ad-slot'), '1234567890');
    assert.equal(await page.evaluate(() => window.adsbygoogle.length), 1);
    const box = await banner.boundingBox();
    assert.deepEqual([box.width, box.height], [w, h]);
    assert.ok(box.x >= 0 && box.x + w <= width);
    const first = await page.locator('section').first().boundingBox();
    const second = await page.locator('section').nth(1).boundingBox();
    assert.ok(box.y > first.y + first.height && box.y + h < second.y);
    await banner.evaluate((ins) => { ins.dataset.adStatus = 'unfilled'; });
    assert.equal(await wrapper.isVisible(), false);
  }
  blocked = true;
  await page.reload();
  assert.equal(await wrapper.count(), 0);
  assert.equal(await page.locator('section').count(), 3);
  assert.deepEqual(calls, Array(4).fill('https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-' + settings.publisherId));
  assert.deepEqual(errors, []);
});
