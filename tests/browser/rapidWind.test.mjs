import assert from 'node:assert/strict';
import { offlineTest } from './offline.mjs';

offlineTest(
  'HR 8799 b remains available through rapid winds in both views',
  async ({ page, activate, button }) => {
    await activate('Skip tour');
    await activate('Exoplanets');
    await activate('Travel to HR 8799');
    const visit = button('Visit HR 8799 b');
    await visit.waitFor();
    const jump = async (year) => {
      await activate('Simulation date');
      if (await button('Enter year').count()) await activate('Enter year');
      await page.locator('input[name=year]').fill(year);
      await activate('Go to date');
    };
    await jump('2785970250');
    await page.locator('.exo-age', { hasText: /HR 8799 b.*180\.2 AU.*Bound/ }).waitFor();
    assert.ok(await visit.isEnabled());
    await activate('System details');
    await page.getByText('4 of 4', { exact: true }).waitFor();
    await page.getByText('Rapid wind · Bound', { exact: true }).waitFor();
    await activate('Close details');
    await activate('Visit HR 8799 b');
    await page.getByRole('heading', { name: 'HR 8799 b', exact: true }).waitFor();
    await activate('Stellar evolution');
    const panel = page.locator('.ev-readout');
    await panel.getByText(/Bound · Eccentricity/).waitFor();
    assert.match(await panel.textContent(), /180\.2 AU/);
    assert.equal(await page.locator('.ev-orbit ellipse[stroke="#9adbf9"]').count(), 1);
    await activate('Exit stellar evolution');
    await jump('3000000000');
    await page.locator('.exo-age', { hasText: /White dwarf.*181\.4 AU/ }).waitFor();
    assert.equal(await visit.getAttribute('aria-pressed'), 'true');
    await activate('System');
    await jump('2026');
    await page.locator('.exo-age').waitFor({ state: 'detached' });
    assert.ok(await visit.isEnabled());
  },
);
