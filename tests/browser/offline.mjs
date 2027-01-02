// Run against the same standalone artifact a player can open offline.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { chromium } from 'playwright-core';

const candidates = ['google-chrome', 'chromium', 'chromium-browser'];
export const chrome =
  process.env.CHROME_BIN ??
  process.env.PATH.split(delimiter)
    .flatMap((dir) => candidates.map((name) => join(dir, name)))
    .find(existsSync);

// Local Linux tests run faster with Mesa under X11 or Xvfb. Keep Chrome's
// SwiftShader path on hosted runners, where Mesa can stall for minutes.
const useOpenGL = process.platform === 'linux' && process.env.DISPLAY && !process.env.GITHUB_ACTIONS;
const args = ['--enable-unsafe-swiftshader'];
if (useOpenGL) {
  args.push(
    '--use-gl=angle',
    '--use-angle=gl',
    '--enable-gpu',
    '--ignore-gpu-blocklist',
    '--ozone-platform=x11',
    '--enable-gpu-rasterization',
  );
}

// Dragging a selection out of the input shouldn't discard the search.
export async function checkFinderDrag(page, input, query) {
  await input.fill(query);
  const field = await input.boundingBox();
  const point = { x: 4, y: field.y + field.height / 2 };
  assert.ok(await input.evaluate((el, { x, y }) =>
    document.elementFromPoint(x, y) === el.closest('dialog'), point,
  ));
  await page.mouse.move(field.x + field.width / 2, point.y);
  await page.mouse.down();
  await page.mouse.move(point.x, point.y, { steps: 5 });
  await page.mouse.up();
  assert.ok(await input.isVisible());
  assert.equal(await input.inputValue(), query);
  return point;
}

export async function checkComposingEscape(page, input, query) {
  await input.fill(query);
  const ime = await page.context().newCDPSession(page);
  try {
    await ime.send('Input.imeSetComposition', { text: 'ほし', selectionStart: 2, selectionEnd: 2 });
    assert.equal(await input.inputValue(), query + 'ほし');
    await page.keyboard.press('Escape');
    assert.ok(await input.isVisible());
    assert.ok(await input.evaluate((el) => el.matches(':focus')));
    assert.equal(await input.inputValue(), query + 'ほし');
    await ime.send('Input.imeSetComposition', { text: '', selectionStart: 0, selectionEnd: 0 });
  } finally {
    await ime.detach();
  }
  assert.equal(await input.inputValue(), query);
}

export function launchBrowser() {
  return chromium.launch({
    ...(chrome ? { executablePath: chrome } : { channel: 'chrome' }),
    args,
  });
}

export async function prepareWebGL(page) {
  // A WebGL frame on a software renderer can take longer than the idle
  // delay. Simulate pointer activity while navigating, including during
  // visibility checks. The sandbox test stops it for real idle and wake cycles.
  await page.addInitScript(() => {
    setInterval(() => {
      if (!window.testingIdle) {
        window.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse', pointerId: -1 }));
      }
    }, 1000);
  });
  // Read one pixel per frame to keep the software WebGL driver from
  // queuing seconds of work in front of the next input event.
  await page.addInitScript(() => {
    const pixel = new Uint8Array(4);
    function syncFrame() {
      const gl = document.querySelector('canvas')?.getContext('webgl2');
      if (gl) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      requestAnimationFrame(syncFrame);
    }
    requestAnimationFrame(syncFrame);
  });
}

export function offlineTest(title, run) {
  test(title, { timeout: 900000 }, async (t) => {
    const browser = await launchBrowser();
    t.after(() => browser.close());
    const page = await browser.newPage({
      offline: true,
      hasTouch: true,
      isMobile: true,
      // Keep the same CSS viewport and hit targets on software-rendered CI runners.
      deviceScaleFactor: 0.5,
      reducedMotion: 'reduce',
      viewport: { width: 390, height: 844 },
    });
    const errors = [];
    const report = (message) => {
      errors.push(message);
      t.diagnostic(message);
    };
    page.on('pageerror', (error) => report(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') report(message.text());
    });
    page.setDefaultTimeout(180000);
    const button = (name) => page.getByRole('button', { name, exact: true });
    const activate = (name) => button(name).press('Enter');
    const count = (n) => page.getByText(n === 1 ? '1 body' : n + ' bodies', { exact: true }).waitFor();
    await prepareWebGL(page);
    // Present-day TDB falls on the next day for this UTC instant.
    await page.clock.setFixedTime(new Date('2028-02-28T23:59:30Z'));
    await page.goto(new URL('../../dist/Orbitona.html', import.meta.url).href);
    const renderer = await page.locator('.canvas-host canvas').first().evaluate((canvas) => {
      const gl = canvas.getContext('webgl2');
      const info = gl?.getExtension('WEBGL_debug_renderer_info');
      return info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL);
    });
    t.diagnostic(`WebGL renderer: ${renderer ?? 'unknown'}`);
    await run({ page, button, activate, count });
    assert.deepEqual(errors, []);
  });
}
