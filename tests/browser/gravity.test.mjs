import assert from 'node:assert/strict';
import { offlineTest } from './offline.mjs';

async function checkGravityWell(page, button) {
  await button('Play').waitFor();
  const preview = page.getByRole('group', { name: 'Gravity well' });
  const undo = button('Rewind one checkpoint');
  const clock = page.locator('.date-button time');
  const before = await clock.textContent();
  // Wait for the shortcut to switch tools and for the canvas to receive
  // pointer events at the target before starting either hold.
  const hold = async () => {
    await page.keyboard.press('4');
    await page.locator('[data-tool=well] canvas').hover({ position: { x: 265, y: 422 } });
    await page.mouse.down();
  };
  await hold();
  await preview.getByText('Attract · Preview').waitFor();
  await page.locator('.well-target').waitFor();
  const reading = await preview.locator('b').textContent();
  assert.match(reading, /m\/s²$/);
  await page.keyboard.down('Shift');
  await preview.getByText('Repel · Preview').waitFor();
  await page.locator('.well-guide.repel').waitFor();
  assert.equal(await preview.locator('b').textContent(), reading);
  await page.keyboard.up('Shift');
  await preview.getByText('Attract · Preview').waitFor();
  await page.mouse.up();
  await preview.waitFor({ state: 'hidden' });
  await page.keyboard.press('Escape');
  await button('Milky Way').waitFor();
  assert.ok(await undo.isDisabled());

  // Starting the clock mid-hold applies the well once and is reversible.
  await hold();
  await preview.waitFor();
  await page.keyboard.press('Space');
  await preview.getByText('Attract · Active').waitFor();
  await page.keyboard.press('Space');
  await preview.getByText('Attract · Preview').waitFor();
  await page.mouse.up();
  await preview.waitFor({ state: 'hidden' });
  await page.keyboard.press('Escape');
  await page.locator('[data-tool=focus]').waitFor();
  assert.equal(await button('Milky Way').count(), 0);
  assert.ok(await undo.isEnabled());
  await page.keyboard.press('z');
  await page.keyboard.press('Escape');
  await button('Milky Way').waitFor();
  assert.equal(await clock.textContent(), before);
  assert.ok(await undo.isDisabled());
}

async function checkRewindHistory(page, button, activate, count) {
  await activate('Save and load');
  assert.ok(await button('Rewind history').isDisabled());
  await activate('Close panel');
  await activate('Reset system');
  await page.getByText('01 Jan 2026', { exact: true }).waitFor();
  await page.keyboard.press('e');
  await count(20);
  await page.keyboard.press('q');
  await count(21);
  await activate('Save and load');
  await activate('Rewind history');
  const history = page.getByRole('dialog', { name: 'Rewind history' });
  const slider = history.getByRole('slider', { name: 'Checkpoint' });
  const jump = history.getByRole('combobox', { name: 'Jump to action' });
  const name = history.getByRole('textbox', { name: 'Checkpoint name' });
  await slider.waitFor();
  assert.equal(await slider.inputValue(), '2');
  assert.equal(await history.locator('svg g').count(), 20);
  assert.equal(await name.inputValue(), 'Before rogue star');
  await name.fill('   ');
  assert.ok(await button('Save copy').isDisabled());
  await name.fill('Comets in flight');
  await slider.press('ArrowLeft');
  assert.equal(await name.inputValue(), 'Before comet shower');
  await button('Save copy').tap();
  await history.getByRole('status').filter({ hasText: 'Saved in this browser' }).waitFor();
  assert.ok(await button('Saved').isDisabled());
  await name.press('Enter');
  await slider.press('End');
  assert.equal(await name.inputValue(), 'Comets in flight');
  // A failed save must leave the preview and its name available for retry.
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith('orbitona:save:')) {
        Storage.prototype.setItem = original;
        throw new DOMException('Storage full', 'QuotaExceededError');
      }
      return original.call(this, key, value);
    };
  });
  await name.press('Enter');
  await history.getByRole('status').filter({ hasText: 'Check browser storage' }).waitFor();
  assert.equal(await slider.inputValue(), '2');
  assert.equal(await name.inputValue(), 'Comets in flight');
  await name.press('Enter');
  await button('Saved').waitFor();
  await slider.press('ArrowLeft');
  assert.ok(await button('Saved').isDisabled());
  await activate('Older checkpoint');
  assert.ok(await slider.evaluate((el) => el === document.activeElement));
  await page.keyboard.press('r');
  await history.getByText('29 Feb 2028 00:00:39 TDB').waitFor();
  await slider.press('Escape');
  await history.waitFor({ state: 'hidden' });
  await count(21);
  assert.equal(await page.locator('#rewind-count').textContent(), '3 checkpoints');
  const saves = page.locator('.saved .choice');
  assert.equal(await saves.count(), 2);
  assert.match(await saves.filter({ hasText: 'Before comet shower' }).textContent(), /10 bodies/);
  const comets = saves.filter({ hasText: 'Comets in flight' });
  assert.match(await comets.textContent(), /20 bodies/);
  await page.locator('.rewind-open:focus').press('Enter');
  await jump.selectOption({ label: '2 steps back · Before comet shower' });
  assert.equal(await slider.inputValue(), '1');
  await history.getByText('Before comet shower', { exact: true }).waitFor();
  await button('Rewind and pause').tap();
  await count(10);
  await button('Play').waitFor();
  assert.equal(await page.locator('.date-button span').textContent(), '01 Jan 2026');
  await activate('Rewind one checkpoint');
  await page.getByText('29 Feb 2028', { exact: true }).waitFor();
  assert.ok(await button('Rewind one checkpoint').isDisabled());
  // The copy outlives the abandoned future, even after a fresh offline start.
  await page.reload();
  await count(10);
  await activate('Save and load');
  await comets.press('Enter');
  await count(20);
  await button('Play').waitFor();
  assert.equal(await page.locator('.date-button span').textContent(), '01 Jan 2026');
}

offlineTest(
  'offline gravity well and rewind history',
  async ({ page, button, activate, count }) => {
    await button('Skip tour').tap();
    await checkGravityWell(page, button);
    await checkRewindHistory(page, button, activate, count);
  },
);
