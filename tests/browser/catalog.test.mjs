import assert from 'node:assert/strict';
import { offlineTest } from './offline.mjs';

offlineTest(
  'offline moon and belt searches and Kuiper belt sorting',
  async ({ page, button, activate, count }) => {
    await button('Skip tour').tap();
    await count(10);
    await activate('Reset system');
    await page.getByText('01 Jan 2026', { exact: true }).waitFor();
    await activate('Moons & belts');
    const beltQuery = page.getByRole('searchbox');
    const checkComposingEscape = async (query) => {
      const allowed = await beltQuery.evaluate((el) =>
        el.dispatchEvent(new KeyboardEvent('keydown', {
          key: 'Escape', isComposing: true, bubbles: true, cancelable: true,
        })));
      assert.ok(allowed);
      assert.ok(await beltQuery.isVisible());
      assert.ok(await beltQuery.evaluate((el) => el.matches(':focus')));
      assert.equal(await beltQuery.inputValue(), query);
    };
    const checkOrbits = async (query, expected) => {
      await beltQuery.fill(query);
      assert.deepEqual(await page.locator('.catalog .catalog-name').allTextContents(), expected, query);
    };
    const checkBlankAndPunctuation = async () => {
      await beltQuery.waitFor();
      const initial = await page.locator('.catalog .catalog-name').allTextContents();
      assert.ok(initial.length);
      await checkOrbits('---', []);
      await checkOrbits('  ', initial);
    };
    await page.locator('.catalog .choice').filter({ hasText: 'Asteroid belt' }).press('Enter');
    await checkBlankAndPunctuation();
    await checkOrbits('Jupiter moons', []);
    await checkOrbits('Jupiter Europa', []);
    await checkOrbits('MPC 52', ['Europa']);
    await checkComposingEscape('MPC 52');
    await checkOrbits('MPC 520', ['Franziska']);
    await checkOrbits('No. 52', ['Europa']);
    await checkOrbits('  nO.５２０  ', ['Franziska']);
    await checkOrbits('No. 16', ['Psyche']);
    await checkOrbits('NO16', ['515836']);
    await checkOrbits('(52) Eur', ['Europa']);
    await checkOrbits('(52) Europa', ['Europa']);
    await checkOrbits('a858-ca', ['Europa']);
    await checkOrbits('2016 LQ9', ['516160']);
    await checkOrbits('MPC 516160', ['516160']);
    await checkOrbits('No. 516160', ['516160']);
    await checkOrbits('516160516160', []);
    await activate('Back');
    await page.locator('.catalog .choice').filter({ hasText: 'Jupiter' }).press('Enter');
    await page.locator('.catalog .catalog-name').first().waitFor();
    const jupiterPage = await page.locator('.catalog .catalog-name').allTextContents();
    await checkOrbits('JUPITER-moons', jupiterPage);
    assert.equal(await page.locator('.catalog [role="status"]').textContent(), '115 results');
    const moons = page.locator('[data-orbit]');
    const checkFocusedMoon = async (index) => {
      assert.ok(await moons.nth(index).evaluate((row) => {
        const box = row.getBoundingClientRect();
        const panel = row.closest('.panel-content').getBoundingClientRect();
        return row.matches(':focus') && box.top >= panel.top - 1 && box.bottom <= panel.bottom + 1;
      }), `Expected visible focus on moon ${index + 1}`);
    };
    const more = button('Show more');
    await more.press('Enter');
    assert.equal(await moons.count(), 60);
    await checkFocusedMoon(30);
    await page.keyboard.press('Tab');
    await checkFocusedMoon(31);
    await page.keyboard.press('Enter');
    await activate('Jupiter moons');
    await checkFocusedMoon(31);
    await more.tap();
    assert.equal(await moons.count(), 90);
    assert.equal(await page.locator('[data-orbit]:focus').count(), 0);
    await more.press('Space');
    assert.equal(await moons.count(), 115);
    assert.equal(await more.count(), 0);
    await checkFocusedMoon(90);
    await checkOrbits('Mars moons', []);
    await checkOrbits('Jup moons', []);
    await checkOrbits('MPC 52', []);
    await checkOrbits('No. 52', []);
    await checkOrbits('Jupiter Europa', ['Europa']);
    await checkOrbits('Europa Jupiter', ['Europa']);
    await checkOrbits('Jupiter & Io', ['Io']);
    await checkOrbits('Mars Europa', []);
    await checkOrbits('Jupiter Eur', []);
    await checkOrbits('Europa', ['Europa']);
    await checkComposingEscape('Europa');
    await activate('Back');
    await page.locator('.catalog .choice').filter({ hasText: 'TNO moons' }).press('Enter');
    await checkBlankAndPunctuation();
    await beltQuery.fill('MK2');
    await checkComposingEscape('MK2');
    await page.locator('.catalog .choice').filter({ hasText: 'Makemake' }).press('Enter');
    await page.getByText(/No complete orbital solution/).waitFor();
    await activate('TNO moons');
    await page.getByRole('searchbox').fill('Dysnomia');
    await page.locator('.catalog .choice').filter({ hasText: 'Dysnomia' }).press('Enter');
    await page.getByRole('heading', { name: 'Eris · Dysnomia' }).waitFor();
    await activate('Show Eris orbit');
    await activate('Kuiper belt & TNOs');
    const orbitOrder = page.getByRole('combobox', { name: 'Sort orbits' });
    const topOrbit = page.locator('.catalog .choice').first();
    await orbitOrder.waitFor();
    assert.equal(await topOrbit.locator('.catalog-name').textContent(), 'Pluto');
    // The shortest period belongs to an object well beyond the first page.
    await orbitOrder.selectOption({ label: 'Shortest period' });
    assert.equal(await topOrbit.locator('.catalog-name').textContent(), '459865');
    assert.match(await topOrbit.locator('.catalog-stat').textContent(), /48\.879 yr/);
    await orbitOrder.selectOption({ label: 'Most eccentric' });
    assert.equal(await topOrbit.locator('.catalog-name').textContent(), 'Sedna');
    assert.match(await topOrbit.locator('.catalog-stat').textContent(), /0\.8610/);
    assert.ok(await topOrbit.locator('svg.catalog-shape').isVisible());
    await checkOrbits('1930 BM', ['Pluto']);
    await checkOrbits('134340', ['Pluto']);
    await checkOrbits('No. 134340', ['Pluto']);
    await checkOrbits('No. 13434', []);
    await checkOrbits('Pluto moons', ['Pluto']);
    await checkOrbits('Jupiter moons', []);
    await checkOrbits('Charon', ['Pluto']);
    await checkOrbits('Eris · Dysnomia', ['Eris']);
    await checkOrbits('2003 UB313 Dysnomia', ['Eris']);
    await checkOrbits('Pluto & Charon', ['Pluto']);
    await checkOrbits('2001 QW322', ['2001 QW322']);
    await beltQuery.fill('2003 VB12');
    await topOrbit.filter({ hasText: 'Sedna' }).press('Enter');
    await button('Focus camera').waitFor();
    assert.deepEqual(await page.locator('.catalog-limits b').allTextContents(), ['76.215 AU', '1,020.8 AU']);
    await page.setViewportSize({ width: 480, height: 320 });
    await activate('Kuiper belt & TNOs');
    assert.equal(await beltQuery.inputValue(), '2003 VB12');
    assert.ok(await topOrbit.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return document.activeElement === el && el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    }));
    await page.setViewportSize({ width: 390, height: 844 });
    assert.equal(await orbitOrder.locator('option:checked').textContent(), 'Most eccentric');
    await beltQuery.fill('');
    await orbitOrder.selectOption({ label: 'Catalog order' });
    assert.equal(await topOrbit.locator('.catalog-name').textContent(), 'Pluto');
    await beltQuery.press('Escape');
    await page.locator('.catalog').waitFor({ state: 'detached' });
    await activate('Full system');
    await button('Inspect Saturn').waitFor();
  },
);
