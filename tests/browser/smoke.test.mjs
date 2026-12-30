import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { postcardPath, readPostcard } from '../../src/engine/postcardShare.ts';
import { getTourCatalog } from '../../src/engine/tourCatalog.ts';
import { chrome, offlineTest } from './offline.mjs';

test('Orbitona keeps the install scope, fullscreen setting, icons and old download link', () => {
  const dist = new URL('../../dist/', import.meta.url);
  const html = readFileSync(new URL('index.html', dist), 'utf8');
  assert.match(html, /<title>Orbitona · Interactive Gravity Simulator<\/title>/);
  // Preview crawlers read the initial HTML without running the simulator.
  assert.match(html, /property="og:url" content="https:\/\/orbitona\.com\/"/);
  assert.match(html, /name="twitter:card" content="summary_large_image"/);
  for (const tag of ['og:image', 'twitter:image']) {
    assert.ok(html.includes(tag + '" content="https://orbitona.com/orbitona-saturn.jpg"'));
  }
  assert.match(html, /property="og:image:width" content="1200"/);
  assert.match(html, /property="og:image:height" content="630"/);
  assert.ok(existsSync(new URL('orbitona-saturn.jpg', dist)));
  assert.match(html, /name="apple-mobile-web-app-title" content="Orbitona"/);
  assert.match(html, /href="\.\/orbitona\.svg"/);
  assert.ok(existsSync(new URL('orbitona.svg', dist)));
  assert.match(readFileSync(new URL('Orbita.html', dist), 'utf8'), /Orbitona\.html.*location\.hash/);
  assert.match(html, /rel="manifest" href="\.\/manifest\.webmanifest"/);
  const manifest = JSON.parse(readFileSync(new URL('manifest.webmanifest', dist), 'utf8'));
  assert.equal(manifest.short_name, 'Orbitona');
  assert.equal(manifest.name, 'Orbitona · Solar System Simulator');
  for (const { src } of manifest.icons) {
    assert.match(src, /^\.\/icons\/orbitona-/);
    assert.ok(existsSync(new URL(src, dist)));
  }
  assert.equal(manifest.display, 'fullscreen');
  assert.equal(manifest.scope, './');
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.background_color, '#000000');
  assert.equal(manifest.theme_color, manifest.background_color);
  assert.ok(html.includes(`name="theme-color" content="${manifest.theme_color}"`));
});

test('postcard previews expose the selected destination and its own image without JavaScript', () => {
  const dist = new URL('../../dist/', import.meta.url);
  const worker = readFileSync(new URL('sw.js', dist), 'utf8');
  const images = new Set();
  for (const stop of getTourCatalog().filter((d) => d.featured)) {
    const path = postcardPath(stop.id);
    const entry = path.slice(1) + 'index.html';
    const html = readFileSync(new URL(entry, dist), 'utf8');
    assert.ok(html.includes('<base href="../../"'));
    assert.ok(html.includes('property="og:url" content="https://orbitona.com' + path + '"'));
    assert.ok(html.includes('property="og:title" content="Postcard from ' + stop.title + ' · Orbitona"'));
    assert.ok(html.includes('property="og:description" content="' + stop.fact + '"'));
    const image = html.match(/property="og:image" content="https:\/\/orbitona\.com\/(postcards\/[\w-]+\.jpg)"/)?.[1];
    assert.ok(image && html.includes('name="twitter:image" content="https://orbitona.com/' + image + '"'));
    assert.ok(!images.has(image));
    images.add(image);
    assert.ok(existsSync(new URL(image, dist)), image);
    assert.ok(worker.includes(entry) && !worker.includes(image));
    assert.equal(readPostcard('', path).id, stop.id);
  }
  assert.equal(images.size, 22);
});

test(
  'HDR output preserves black, exceeds standard white and falls back on device loss',
  {
    skip: process.env.ORBITONA_TEST_HDR !== '1' && 'Requires accelerated WebGL and WebGPU',
  },
  async (t) => {
    const browser = await chromium.launch({
      ...(chrome ? { executablePath: chrome } : { channel: 'chrome' }),
      args: [
        '--enable-unsafe-swiftshader',
        '--enable-unsafe-webgpu',
        '--use-gl=angle',
        '--use-angle=gl',
        '--enable-gpu',
      ],
    });
    t.after(() => browser.close());
    const page = await browser.newPage({ offline: true, viewport: { width: 640, height: 384 } });
    await page.addInitScript(() => {
      // Simulate the display and permit the test adapter. The transfer, shader
      // and readback still run through the browser's real WebGPU implementation.
      const match = window.matchMedia.bind(window);
      window.matchMedia = (q) => match(q === '(dynamic-range: high)' ? 'all' : q);
      if (!window.GPUAdapterInfo || !window.GPUCanvasContext) return;
      Object.defineProperty(GPUAdapterInfo.prototype, 'isFallbackAdapter', { get: () => false });
      const configure = GPUCanvasContext.prototype.configure;
      GPUCanvasContext.prototype.configure = function (config) {
        configure.call(this, {
          ...config,
          usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
        });
      };
    });
    await page.goto(new URL('../../dist/Orbitona.html', import.meta.url).href);
    const output = page.locator('.hdr-output');
    await output.waitFor();
    const levels = await output.evaluate(async (canvas) => {
      const context = canvas.getContext('webgpu');
      const { device, format, toneMapping } = context.getConfiguration();
      const { width, height } = canvas;
      const stride = Math.ceil((width * 8) / 256) * 256;
      const pixels = device.createBuffer({
        size: stride * height,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
      });
      await new Promise(requestAnimationFrame);
      const encoder = device.createCommandEncoder();
      encoder.copyTextureToBuffer(
        { texture: context.getCurrentTexture() },
        { buffer: pixels, bytesPerRow: stride },
        [width, height],
      );
      device.queue.submit([encoder.finish()]);
      await pixels.mapAsync(GPUMapMode.READ);
      const data = new Float16Array(pixels.getMappedRange());
      let black = 0,
        peak = 0;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const i = (y * stride) / 2 + 4 * x;
          const level = Math.max(data[i], data[i + 1], data[i + 2]);
          if (level === 0) black++;
          peak = Math.max(peak, level);
        }
      }
      pixels.unmap();
      pixels.destroy();
      device.destroy();
      return { black, peak, format, mode: toneMapping.mode };
    });
    t.diagnostic(JSON.stringify(levels));
    assert.equal(levels.format, 'rgba16float');
    assert.equal(levels.mode, 'extended');
    assert.ok(levels.black > 0 && levels.peak > 1 && levels.peak < 1.5, JSON.stringify(levels));
    await output.waitFor({ state: 'detached' });
    await page.locator('.canvas-host canvas').waitFor();
  },
);

offlineTest(
  'offline TNO moons sort by period, play at the selected pace and return to the same row',
  async ({ page, button, activate }) => {
    await activate('Skip tour');
    await activate('Reset system');
    await activate('Moons & belts');
    await page.locator('.catalog .choice').filter({ hasText: 'TNO moons' }).press('Enter');
    const search = page.getByRole('searchbox', { name: 'Search TNO moons' });
    const rows = page.locator('[data-companion]');
    const checkMoons = async (query, expected) => {
      await search.fill(query);
      assert.deepEqual(await rows.evaluateAll((items) => items.map((row) => row.dataset.companion)), expected, query);
    };
    const pluto = ['Pluto/Charon', 'Pluto/Styx', 'Pluto/Nix', 'Pluto/Kerberos', 'Pluto/Hydra'];
    for (const alias of ['134340', '1930 BM', 'MPC 134340', 'No. 134340', '(134340) Pluto']) {
      await checkMoons(alias, pluto);
    }
    await checkMoons('Pluto moons', pluto);
    await checkMoons('Plu moons', []);
    await checkMoons('Quaoar moons', ['Quaoar/Weywot']);
    await checkMoons('MPC 13434', []);
    await checkMoons('No. 13434', []);
    await checkMoons('MPC 50000', ['Quaoar/Weywot']);
    await checkMoons('Pluto & Charon', ['Pluto/Charon']);
    await checkMoons('Charon Pluto', ['Pluto/Charon']);
    await checkMoons('Eris · Dysnomia', ['Eris/Dysnomia']);
    await checkMoons('Huya companion', ['Huya/Companion']);
    await checkMoons('Pluto Dysnomia', []);
    await checkMoons('2002 LM60 Weywot', ['Quaoar/Weywot']);
    await checkMoons('Weywot · 2002 lm60', ['Quaoar/Weywot']);
    await checkMoons('2002 LM6 Weywot', []);
    await checkMoons('2002 LM60 Dysnomia', []);
    await checkMoons('1995 TL8 companion', ['48639/Companion']);
    await checkMoons('2002 LM60 companion', []);
    await checkMoons('Quaoar companion', []);
    await activate('All');
    await checkMoons('2002 LM60 companion', ['Quaoar/Companion']);
    await checkMoons('2002 LM60 moons', ['Quaoar/Weywot', 'Quaoar/Companion']);
    await checkMoons('Quaoar companion', ['Quaoar/Companion']);
    await checkMoons('Quaoar moons', ['Quaoar/Weywot', 'Quaoar/Companion']);
    await checkMoons('MPC 50000', ['Quaoar/Weywot', 'Quaoar/Companion']);
    await activate('Orbits');
    await checkMoons('2002 LM60 moons', ['Quaoar/Weywot']);
    await checkMoons('Quaoar moons', ['Quaoar/Weywot']);
    await checkMoons('1930 BM', pluto);
    await search.fill('');
    const sort = page.getByRole('combobox', { name: 'Sort orbits' });
    await sort.selectOption('Shortest period');
    assert.match(await rows.first().textContent(), /Hiisi.*45\.763 h/);
    await activate('Show more');
    assert.equal(await rows.count(), 59);
    assert.equal(await button('Show more').count(), 0);
    const checkFocusedRow = async (target) => {
      assert.ok(await target.evaluate((row) => {
        const box = row.getBoundingClientRect();
        const panel = row.closest('.panel-content').getBoundingClientRect();
        return row.matches(':focus') && box.top >= panel.top - 1 && box.bottom <= panel.bottom + 1;
      }));
    };
    await checkFocusedRow(rows.nth(30));
    assert.match(await rows.last().textContent(), /2001 QW322.*18\.043 yr/);
    await rows.last().press('Enter');
    await button('Play orbit · 1 yr/s').waitFor();
    const separation = page.locator('.tno-motion dd');
    assert.equal(await separation.textContent(), '101,744.4 km');
    assert.deepEqual(await page.locator('.tno-range b').allTextContents(), ['56,071.6 km', '151,245.2 km']);
    assert.match(await page.locator('#tno-duration').textContent(), /18 s per orbit at 1 yr\/s/);
    await button('Play orbit · 1 yr/s').tap();
    await page.waitForFunction(() => document.querySelector('.tno-motion dd')?.textContent !== '101,744.4 km');
    await activate('Pause orbit');
    assert.equal(await button('Playback speed').textContent(), '1 yr/s');
    await activate('TNO moons');
    await page.locator('[data-companion="2001 QW322/Companion"]:focus').waitFor();
    await checkFocusedRow(rows.last());
    assert.equal(await sort.inputValue(), 'Shortest period');
    assert.equal(await rows.count(), 59);
    await sort.selectOption('Longest period');
    assert.equal(await rows.count(), 30);
    assert.match(await rows.first().textContent(), /2001 QW322/);
    await search.fill('CH69');
    await rows.first().press('Enter');
    await activate('Play orbit · 80 d/s');
    await activate('Pause orbit');
    assert.equal(await button('Playback speed').textContent(), '20×');
  },
);

offlineTest(
  'offline discovery search keeps namesakes distinct through favorites, postcards and Explore',
  async ({ page, activate }) => {
    await activate('Skip tour');
    await activate('Today’s discovery');
    await activate('Flyby gallery');
    const tiles = page.locator('.flyby-tile');
    await page.getByRole('searchbox', { name: 'Search flybys' }).fill('Europa');
    assert.equal(await tiles.count(), 2);
    const asteroid = tiles.filter({ hasText: 'Asteroid' });
    await asteroid.locator('.flyby-heart').tap();
    await page.reload();
    await activate('Today’s discovery');
    await activate('Flyby gallery');
    await activate('Favorites');
    assert.equal(await tiles.count(), 1);
    await asteroid.locator('.flyby-open').tap();
    await activate('Make a postcard');
    await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined }));
    await activate('Share');
    const url = new URL(await page.getByRole('textbox', { name: 'Postcard link' }).inputValue());
    assert.equal(readPostcard(url.hash, url.pathname).id, 'belt/Europa');
    await page.keyboard.press('Escape');
    await activate('Close discoveries');
    await page.evaluate((hash) => { location.hash = hash; }, url.hash);
    await activate('View flyby');
    assert.match(await page.locator('.tour-category').textContent(), /Asteroid/);
    await activate('Explore Europa');
    await page.locator('.catalog-back').filter({ hasText: 'Asteroid belt' }).waitFor();
  },
);
