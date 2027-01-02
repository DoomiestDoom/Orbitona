import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import settings from '../../adsense.json' with { type: 'json' };
import { adSense } from '../../scripts/adsense.mjs';
import { launchBrowser, prepareWebGL } from './offline.mjs';

const dist = new URL('../../dist/', import.meta.url);
const read = (file) => readFileSync(new URL(file, dist), 'utf8');
const home = read('index.html');
const article = read('guide/index.html');
const live = 'https://orbitona.com/';
const client = 'ca-' + settings.publisherId;
const library = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + client;
const example = adSense({ ...settings, guideSlot: '1234567890', simulatorSlot: '0987654321' });

test('publisher verification and manual slots stay on their own web pages', () => {
  const ads = adSense(settings);
  assert.equal(read('ads.txt'), `google.com, ${settings.publisherId}, DIRECT, f08c47fec0942fa0\n`);
  for (const [html, tag] of [[home, ads.simulator], [article, ads.guide]]) {
    assert.ok(html.split('</head>')[0].includes(ads.verification + tag));
    assert.equal(html.match(/google-adsense-account/g)?.length, 1);
    assert.equal(html.match(/orbitona-ad-slot/g)?.length ?? 0, tag ? 1 : 0);
    assert.doesNotMatch(html, /adsbygoogle|googlesyndication/);
  }
  for (const file of ['privacy/index.html', 'p/saturn/index.html', 'Orbitona.html', 'sw.js']) {
    const html = read(file);
    assert.doesNotMatch(html, /adsbygoogle|googlesyndication|orbitona-ad-slot/);
    assert.ok(!html.includes(settings.publisherId));
  }
  assert.match(read('sw.js'), /"guide\/index.html"/);
  assert.match(read('sw.js'), /"privacy\/index.html"/);
  assert.doesNotMatch(read('sw.js'), /"ads.txt"/);
  assert.throws(() => adSense({ ...settings, publisherId: 'pub-123' }), /publisher/);
  for (const key of ['guideSlot', 'simulatorSlot']) {
    assert.throws(() => adSense({ ...settings, [key]: '"><script>' }), /data-ad-slot/);
    assert.throws(() => adSense({ ...settings, [key]: 123 }), /data-ad-slot/);
  }
});

// All requests are fulfilled locally. Tests never contact Ko-fi or create
// real impressions, even when the production build has a configured slot.
async function fixture(t, options = {}) {
  const browser = await launchBrowser();
  t.after(() => browser.close());
  const page = await browser.newPage({
    viewport: { width: 1440, height: 820 }, reducedMotion: 'reduce', deviceScaleFactor: .5,
    serviceWorkers: 'block', ...options,
  });
  const state = { paid: true, adFree: false, blocked: false, calls: [], errors: [] };
  page.setDefaultTimeout(180000);
  page.on('pageerror', e => state.errors.push(e.message));
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.hostname === 'pagead2.googlesyndication.com') {
      state.calls.push(url.href);
      if (state.blocked) return route.abort();
      return route.fulfill({
        contentType: 'text/javascript',
        body: 'document.querySelector("ins").dataset.adStatus = "filled";',
      });
    }
    if (!['orbitona.com', 'localhost'].includes(url.hostname)) {
      state.errors.push(url.hostname);
      return route.abort();
    }
    if (url.pathname === '/' || url.pathname === '/guide/') {
      const guide = url.pathname !== '/';
      let body = (guide ? article : home).replace(/<meta name="orbitona-ad-slot"[^>]*>/g, '');
      const slot = state.paid ? (guide ? example.guide : example.simulator) : '';
      const access = state.adFree ? '<meta name="orbitona-access" content="ad-free">' : '';
      body = body.replace('</head>', slot + access + '</head>');
      return route.fulfill({ contentType: 'text/html', body });
    }
    if (/^\/(assets\/[\w.-]+|orbitona\.svg|orbitona-saturn\.jpg)$/.test(url.pathname)) {
      return route.fulfill({ path: fileURLToPath(new URL(url.pathname.slice(1), dist)) });
    }
    return route.abort();
  });
  return { page, state };
}

test('guide sizes, no-fill fallback, offline and ad-free reads', async t => {
  const { page, state } = await fixture(t);
  const url = live + 'guide/';
  const unit = page.locator('ins.adsbygoogle');
  const wrapper = page.locator('.guide-unit');
  const support = wrapper.locator('a.orbitona-support');
  await page.goto('http://localhost:4173/guide/');
  assert.equal(await support.count(), 1);
  await page.context().setOffline(true);
  await page.goto(url);
  assert.equal(await wrapper.isVisible(), false);
  await page.setViewportSize({ width: 320, height: 700 });
  await page.context().setOffline(false);
  await page.reload();
  assert.equal(await support.isVisible(), true);
  assert.equal(state.calls.length, 0);

  for (const [width, w, h] of [[360, 320, 50], [640, 468, 60], [1024, 728, 90]]) {
    await page.setViewportSize({ width, height: 740 });
    await page.reload();
    await page.locator('ins[data-ad-status="filled"]').waitFor();
    assert.equal(await unit.getAttribute('data-ad-client'), client);
    assert.equal(await unit.getAttribute('data-ad-slot'), '1234567890');
    assert.equal(await page.evaluate(() => window.adsbygoogle.length), 1);
    const box = await unit.boundingBox();
    assert.deepEqual([box.width, box.height], [w, h]);
    assert.ok(box.x >= 0 && box.x + w <= width);
    const first = await page.locator('section').first().boundingBox();
    const second = await page.locator('section').nth(1).boundingBox();
    assert.ok(box.y > first.y + first.height && box.y + h < second.y);
    await unit.evaluate(ins => { ins.dataset.adStatus = 'unfilled'; });
    await support.waitFor();
    assert.equal(await unit.count(), 0);
  }
  state.blocked = true;
  await page.reload();
  await support.waitFor();
  assert.equal(await page.locator('section').count(), 3);
  state.adFree = true;
  await page.reload();
  assert.equal(await wrapper.isVisible(), false);
  state.adFree = state.paid = false;
  await page.reload();
  await support.waitFor();
  assert.equal(await support.getAttribute('href'), 'https://ko-fi.com/doomiestdoom');
  assert.deepEqual(state.calls, Array(4).fill(library));
  assert.deepEqual(state.errors, []);
});

const activate = (page, name) => page.getByRole('button', { name, exact: true }).press('Enter');

async function checkPlacement(page, creative) {
  const banner = page.locator('.orbitona-banner');
  const content = banner.locator(creative);
  await content.waitFor();
  assert.equal(await banner.count(), 1);
  await page.waitForFunction(() => {
    const canvas = document.querySelector('.canvas-host canvas');
    return canvas && canvas.clientHeight === canvas.parentElement.clientHeight;
  });
  const box = await content.boundingBox();
  const sky = await page.locator('.canvas-host').boundingBox();
  assert.ok(box.y >= sky.y + sky.height);
  assert.ok(box.x >= 0 && box.x + box.width <= page.viewportSize().width);
  assert.ok(box.y + box.height <= page.viewportSize().height);
  assert.ok(await content.evaluate(el => {
    const r = el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
  }));
  return box;
}

test('simulator uses one desktop slot and releases the entire viewport for screensaver', async t => {
  // Keep the real desktop CSS sizes with a smaller software-rendered buffer.
  const { page, state } = await fixture(t, { deviceScaleFactor: 0.25 });
  await prepareWebGL(page);
  await page.goto(live);
  await page.getByRole('button', { name: 'Skip tour' }).waitFor();
  await checkPlacement(page, 'a');
  assert.equal(state.calls.length, 0);
  await activate(page, 'Skip tour');
  const box = await checkPlacement(page, 'ins[data-ad-status="filled"]');
  assert.equal(await page.locator('ins').getAttribute('data-ad-slot'), '0987654321');
  assert.deepEqual([box.width, box.height], [300, 50]);
  const playback = await page.locator('.playback').boundingBox();
  assert.ok(box.x - playback.x - playback.width > 150);
  await activate(page, 'Play');
  await activate(page, 'Pause');
  await activate(page, 'Start screensaver');
  await page.locator('.screensaver').waitFor();
  assert.equal(await page.locator('.orbitona-banner, ins, script[src*="googlesyndication"]').count(), 0);
  await page.waitForFunction(() => document.querySelector('.canvas-host canvas').clientHeight === innerHeight);
  await page.keyboard.press('Space');
  await checkPlacement(page, 'a');
  assert.deepEqual(state.calls, [library]);
  state.adFree = true;
  await page.reload();
  await page.getByRole('button', { name: 'Experiments' }).waitFor();
  assert.equal(await page.locator('.orbitona-banner').count(), 0);
  assert.equal(await page.locator('.canvas-host').evaluate(el => el.clientHeight === innerHeight), true);
  assert.deepEqual(state.calls, [library]);
  assert.deepEqual(state.errors, []);
});

test('compact web views and experiments keep one local banner outside the scene', async t => {
  const { page, state } = await fixture(t, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await prepareWebGL(page);
  await page.goto(live + '#experiments');
  await checkPlacement(page, 'a');
  await activate(page, 'Gravity drop');
  await page.locator('dialog.gravity-drop[open]').waitFor();
  await checkPlacement(page, 'a');
  await page.keyboard.press('Escape');
  await page.locator('dialog.gravity-drop').waitFor({ state: 'detached' });
  await activate(page, 'Today’s discovery');
  await page.locator('dialog.discoveries[open]').waitFor();
  await checkPlacement(page, 'a');
  await page.keyboard.press('Escape');
  await page.locator('dialog.discoveries').waitFor({ state: 'detached' });
  await activate(page, 'Close panel');
  await page.locator('.panel.experiments').waitFor({ state: 'detached' });
  await page.setViewportSize({ width: 320, height: 320 });
  await checkPlacement(page, 'a');
  await page.locator('.zoom button').first().waitFor();
  const blocked = await page.locator('.zoom button').evaluateAll(buttons => buttons.filter(button => {
    const r = button.getBoundingClientRect();
    return !button.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
  }).map(button => button.getAttribute('aria-label')));
  assert.deepEqual(blocked, []);
  await page.setViewportSize({ width: 844, height: 390 });
  await checkPlacement(page, 'a');
  await page.context().setOffline(true);
  await page.locator('.orbitona-banner').waitFor({ state: 'detached' });
  await page.context().setOffline(false);
  await checkPlacement(page, 'a');
  assert.deepEqual(state.calls, []);
  assert.deepEqual(state.errors, []);
});
