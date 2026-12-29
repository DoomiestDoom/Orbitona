import assert from 'node:assert/strict';
import { offlineTest } from './offline.mjs';

offlineTest(
  'offline Earth and Moon motion, Pluto comparisons and moons',
  async ({ page, button, activate, count }) => {
    await button('Skip tour').tap();
    await count(10);
    await activate('Reset system');
    await page.getByText('01 Jan 2026', { exact: true }).waitFor();
    const sizes = page.getByRole('dialog', { name: 'Compare sizes & spin' });
    const firstBody = button('First body');
    const secondBody = button('Second body');
    const search = page.getByRole('combobox', { name: 'Search comparison bodies' });
    const delay = page.locator('.inspect .light-link');
    await activate('Inner planets');
    await activate('True sizes');
    await activate('Experiments');
    await button('Gravity drop').waitFor();
    await button('Light travel time').waitFor();
    await activate('View options');
    await page.getByRole('switch', { name: 'Orbital paths' }).waitFor();
    assert.equal(await button('Gravity drop').count(), 0);
    await activate('Bodies');
    await page.getByRole('switch', { name: 'Satellite markers' }).waitFor();
    await activate('Sky');
    assert.equal(await button('Steady').getAttribute('aria-pressed'), 'true');
    await activate('Rotating');
    assert.equal(await button('Rotating').getAttribute('aria-pressed'), 'true');
    await activate('Steady');
    await activate('Camera');
    await activate('Earth & Moon');
    await page.locator('.center-markers .pair-center').waitFor();
    await page.locator('.catalog [data-offset="planet"]').filter({ hasText: '4,386.7 km' }).waitFor();
    await activate('Planet motion');
    await page.locator('.planet-center').waitFor();
    await activate('Orbits');
    await activate('Inspect Moon');
    await page.getByText('361,026 km', { exact: true }).waitFor();
    assert.equal(await delay.locator('span').textContent(), '1.20 s');
    // The Sun pulls harder on the Moon, but both the readout and these
    // edits must use Earth's moving frame. Check the result and undo it.
    await button('Speed').tap();
    const change = page.getByRole('group', { name: 'Change speed' });
    const frame = change.locator('#speed-frame');
    assert.match(await frame.innerText(), /Relative to Earth\s+1\.089 km\/s/);
    assert.equal(await change.locator('ellipse').count(), 4);
    for (const [name, speed, period] of [
      ['Brake', '0.980 km/s', '20.39 days'],
      ['Prograde', '1.198 km/s', '40.97 days'],
    ]) {
      assert.ok((await button(name).innerText()).includes(speed));
      assert.ok((await button(name).innerText()).includes(period));
      if (name === 'Brake') await button(name).tap();
      else await activate(name);
      await frame.getByText(speed).waitFor();
      const readings = page.locator('.inspect dl');
      assert.ok((await readings.innerText()).includes(period));
      assert.equal(await page.locator('.inspect .body-type span').textContent(), 'Elliptical');
      await button('Rewind').tap();
      await frame.getByText('1.089 km/s').waitFor();
    }
    await activate('Focus camera');
    await activate('Close panel');
    await activate('Full system');
    await button('Inspect Saturn').waitFor();
    await activate('View options');
    await activate('Camera');
    await activate('Pluto');
    await button('Show orbit').waitFor();
    await page.getByRole('heading', { name: 'Pluto', exact: true }).waitFor();
    await button('Compare sizes').tap();
    assert.match(await firstBody.textContent(), /Pluto.*2,377 km/);
    assert.match(await secondBody.textContent(), /Charon.*1,212 km/);
    await secondBody.tap();
    await activate('Solar System');
    await activate('Moons');
    await search.fill('MPC 134340');
    await page.getByText('5 results', { exact: true }).waitFor();
    const moons = page.getByRole('option');
    assert.equal(await moons.count(), 5);
    assert.match(await moons.first().textContent(), /^Charon/);
    await search.fill('Europa');
    await search.press('Enter');
    await firstBody.tap();
    await activate('Solar System');
    await activate('Main belt');
    await search.fill('MPC 52');
    assert.equal(await page.getByRole('option').count(), 1);
    await search.fill('No. 52');
    assert.equal(await page.getByRole('option').count(), 1);
    assert.match(await page.getByRole('option').textContent(), /^\(52\) Europa/);
    await search.press('Enter');
    await sizes.getByText(/Europa has 10\.27× the diameter and 1,084× the volume of \(52\) Europa/).waitFor();
    assert.ok(await button('Spin').isDisabled());
    await page.keyboard.press('Escape');
    await page.locator('.catalog-compare:focus').waitFor();
    assert.equal(await page.locator('.catalog h2').textContent(), 'Pluto');
    await activate('Pluto & Charon');
    await page.locator('.pair-center').waitFor();
    await page.getByText('Shared center of mass', { exact: true }).waitFor();
    await button('Inspect Charon').waitFor();
    await activate('All 5 moons');
    await page.locator('.pair-center').waitFor({ state: 'hidden' });
    await page.locator('.catalog .choice').filter({ hasText: 'Hydra' }).press('Enter');
    await page.getByRole('heading', { name: 'Hydra', exact: true }).waitFor();
    await activate('Show system');
    await activate('Pluto orbit');
    await activate('Focus camera');
    await activate('Show orbit');
    await activate('Kuiper belt & TNOs');
    await activate('Back');
  },
);
