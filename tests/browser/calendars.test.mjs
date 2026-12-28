import assert from 'node:assert/strict';
import { offlineTest } from './offline.mjs';

offlineTest(
  'offline lunar distance, apparent size and jumps to a perigee',
  async ({ page, button, activate, count }) => {
    await button('Skip tour').tap();
    await count(10);
    await activate('Reset system');
    await page.getByText('01 Jan 2026', { exact: true }).waitFor();
    await activate('Simulation date');
    assert.match(await button('Simulation date').getAttribute('data-guide'), /Moon phases.*Distance/);
    await page.locator('.moon-link').tap();
    await button('Distance').tap();
    const graph = page.getByRole('slider', { name: 'Moon distance through the month' });
    const passes = page.locator('.moon-passes button');
    const preview = page.locator('.moon-preview');
    assert.equal(await passes.count(), 3);
    const curve = page.locator('.moon-distance .distance-graph svg');
    await curve.scrollIntoViewIfNeeded();
    const plot = await curve.boundingBox();
    assert.ok(plot);
    const last = Number(await graph.getAttribute('max'));
    for (const fraction of [0.1, 0.9]) {
      await page.touchscreen.tap(plot.x + plot.width * fraction, plot.y + plot.height - 4);
      assert.ok(Math.abs(Number(await graph.inputValue()) / last - fraction) < 0.01);
    }
    await passes.nth(1).tap();
    assert.match(await graph.getAttribute('aria-valuetext'), /13 Jan 2026 · 20:48:00 TDB · 405,438 km · 29.46 arcminutes/);
    // Chrome can keep :active briefly after a tap. The HUD scales a pressed
    // button to 96%, which would also shrink the Moon we are measuring.
    await page.locator('.moon-passes button:active').waitFor({ state: 'detached' });
    const widths = await passes.locator('.moon-surface').evaluateAll((disks) =>
      disks.map((disk) => disk.getBoundingClientRect().width));
    assert.ok(Math.abs(widths[0] / widths[1] - 1.1251) < 0.001);
    await graph.press('ArrowRight');
    assert.match(await preview.textContent(), /21:48:00 TDB/);
    assert.equal(await page.locator('.moon-passes [aria-pressed=true]').count(), 0);
    await graph.press('ArrowLeft');
    assert.equal(await passes.nth(1).getAttribute('aria-pressed'), 'true');
    await graph.press('End');
    assert.match(await preview.textContent(), /31 Jan 2026 · 23:59:59 TDB/);
    await passes.first().press('Enter');
    assert.match(await preview.textContent(), /01 Jan 2026 · 21:46 TDB.*360,348 km/);
    assert.equal(await page.locator('.date-button time').textContent(), '00:00:00');
    await activate('Distance');
    assert.equal(await page.locator('.moon-days [aria-current=date]').textContent(), '1');
    await activate('Go to date');
    await page.locator('.date-button time', { hasText: '21:46:00' }).waitFor();
    await button('Play').waitFor();
    await activate('Rewind one checkpoint');
    await page.locator('.date-button time', { hasText: '00:00:00' }).waitFor();
  },
);

offlineTest(
  'offline lunar phases and calendar jumps',
  async ({ page, button, activate, count }) => {
    await button('Skip tour').tap();
    await count(10);
    await activate('Reset system');
    await page.getByText('01 Jan 2026', { exact: true }).waitFor();
    await activate('Simulation date');
    const moonLink = page.locator('.moon-link');
    await moonLink.filter({ hasText: 'Waxing gibbous · 91.4% lit' }).tap();
    const moonDays = page.locator('.moon-days button');
    const moonPreview = page.locator('.moon-preview');
    assert.equal(await moonDays.count(), 31);
    const phases = page.getByRole('group', { name: 'Estimated phase times in TDB' });
    assert.equal(await phases.getByRole('button').count(), 4);
    await phases.getByRole('button', { name: /Full Moon · 03 Jan 2026/ }).press('Enter');
    assert.equal(await moonPreview.locator('time').textContent(), '03 Jan 2026 · 10:05 TDB');
    assert.equal(await moonPreview.locator('strong').textContent(), 'Full Moon');
    assert.match(await moonPreview.textContent(), /99\.9% lit/);
    assert.equal(await page.locator('.moon-days [aria-current=date]').textContent(), '3');
    assert.equal(await page.locator('.date-button span').textContent(), '01 Jan 2026');
    await moonDays.nth(2).tap();
    await moonPreview.filter({ hasText: 'Near full Moon' }).waitFor();
    assert.match(await moonPreview.textContent(), /00:00 TDB/);
    assert.equal(await phases.locator('[aria-pressed=true]').count(), 0);
    assert.match(await moonPreview.textContent(), /99\.6% lit/);
    await moonDays.nth(2).press('ArrowDown');
    await page.locator('.moon-days button:focus', { hasText: /^10$/ }).waitFor();
    await activate('Next month');
    assert.equal(await moonDays.count(), 28);
    assert.equal(await page.locator('.date-button span').textContent(), '01 Jan 2026');
    await activate('Date entry');
    assert.equal(await page.locator('input[type=date]').inputValue(), '2026-02-10');
    await page.locator('input[type=date]').fill('2026-05-01');
    await moonLink.tap();
    assert.equal(await phases.getByRole('button', { name: /Full Moon/ }).count(), 2);
    await phases.getByRole('button', { name: /Full Moon · 31 May 2026/ }).tap();
    assert.match(await moonPreview.textContent(), /31 May 2026 · 08:47 TDB/);
    await activate('Go to date');
    await page.locator('.date-button span', { hasText: '31 May 2026' }).waitFor();
    assert.ok(await button('Simulation date').evaluate((el) => el === document.activeElement));
    assert.equal(await page.locator('.date-button time').textContent(), '08:47:00');
    await button('Play').waitFor();
    await activate('Rewind one checkpoint');
    await page.locator('.date-button span', { hasText: '01 Jan 2026' }).waitFor();
    await activate('Simulation date');
    await page.locator('input[type=date]').fill('2026-01-19');
    await moonLink.tap();
    await activate('Go to date');
    await page.locator('.date-button span', { hasText: '19 Jan 2026' }).waitFor();
    assert.match(await button('Simulation date').getAttribute('title'), /Near new Moon · 0\.1% lit/);

    await activate('Simulation date');
    await moonLink.tap();
    await activate('Next month');
    const februarySecond = page.locator('.moon-days').getByRole('button', { name: /^02 Feb 2026/ });
    assert.match(await februarySecond.getAttribute('aria-label'), /over 99\.9% lit/);
    await phases.getByRole('button', { name: /Full Moon · 01 Feb 2026/ }).press('Enter');
    assert.match(await moonPreview.textContent(), /over 99\.9% lit/);
    await phases.getByRole('button', { name: /New Moon · 17 Feb 2026/ }).press('Enter');
    assert.match(await moonPreview.textContent(), /under 0\.1% lit/);
  },
);
