import assert from 'node:assert/strict';
import { offlineTest } from './offline.mjs';

async function checkGravityDrop(page, button, activate) {
  const date = await button('Simulation date').textContent();
  const drop = page.getByRole('dialog', { name: 'Gravity drop' });
  const world = (side) => drop.getByRole('combobox', { name: side + ' world' });
  const readings = drop.locator('dd');
  await activate('Gravity drop');
  await drop.waitFor();
  assert.equal(await world('Left').inputValue(), 'Earth');
  assert.equal(await world('Right').inputValue(), 'Moon');
  assert.equal(await world('Right').locator('option').count(), 14);
  await button('First landing').tap();
  assert.deepEqual(await readings.allTextContents(), ['1.43 s', '14.01 m/s', '8.35 m', '2.32 m/s']);
  const ballHeights = () => drop.locator('.drop-scale').evaluateAll((scales) => scales.map((scale) => {
    const ball = scale.querySelector('.drop-ball').getBoundingClientRect();
    return (scale.getBoundingClientRect().bottom - ball.bottom - 1) / scale.clientHeight;
  }));
  const heights = await ballHeights();
  assert.ok(Math.abs(heights[0]) < 0.01 && Math.abs(heights[1] - 0.835) < 0.01);
  const clock = drop.getByRole('slider', { name: 'Elapsed time' });
  const times = drop.locator('.drop-time span');
  const checkClock = async (elapsed, duration) => {
    assert.deepEqual(await times.allTextContents(), [elapsed, duration]);
    assert.equal((await clock.getAttribute('aria-valuetext')).split(',')[0], elapsed);
  };
  await clock.press('End');
  assert.match(await drop.getByRole('status').textContent(), /2\.08 s before/);
  await clock.press('Home');
  assert.equal(await readings.first().textContent(), '10.00 m');
  await checkClock('0.000 s', '3.509 s');
  await clock.press('ArrowRight');
  await checkClock('0.004 s', '3.509 s');

  const height = drop.getByRole('combobox', { name: 'Release height' });
  await height.selectOption('100');
  await checkClock('0.00 s', '11.10 s');
  await clock.press('ArrowRight');
  await checkClock('0.01 s', '11.10 s');
  await height.selectOption('10');

  await activate('Toss');
  const speed = drop.getByRole('combobox', { name: 'Launch speed' });
  assert.equal(await speed.inputValue(), '4');
  assert.deepEqual(await readings.allTextContents(), ['0.00 m', '4.00 m/s', '0.00 m', '4.00 m/s']);
  await drop.getByRole('button', { name: /^Peak 0\.81 m on Earth/ }).tap();
  assert.deepEqual(await readings.allTextContents(), ['0.81 m', '0.00 m/s', '1.49 m', '3.34 m/s']);
  assert.match(await clock.getAttribute('aria-valuetext'), /Earth 0\.81 m At peak, Moon 1\.49 m Rising/);
  const [earth, moon] = await ballHeights();
  assert.ok(Math.abs(earth - 0.165) < 0.01 && Math.abs(moon - 0.303) < 0.01);
  await activate('First landing');
  assert.match(await drop.getByRole('status').textContent(), /2\.72 m up and rising/);
  await drop.getByRole('button', { name: /^Peak 4\.93 m on the Moon/ }).press('Enter');
  assert.deepEqual(await readings.allTextContents(), ['0.81 s', '4.00 m/s', '4.93 m', '0.00 m/s']);
  await clock.press('ArrowRight');
  assert.match(await clock.getAttribute('aria-valuetext'), /Falling/);
  await clock.press('End');
  assert.match(await drop.getByRole('status').textContent(), /6\.05× as high on the Moon/);
  await speed.selectOption('2');
  assert.equal(await clock.inputValue(), '0');
  assert.equal(await readings.nth(1).textContent(), '2.00 m/s');

  // One step either side of the Moon's peak, the ball is moving at 0.004 m/s.
  const moonMotion = async () => [
    await clock.inputValue(),
    await drop.locator('dt').nth(3).textContent(),
    await readings.nth(3).textContent(),
  ];
  await drop.getByRole('button', { name: /^Peak 1\.23 m on the Moon/ }).press('Enter');
  assert.deepEqual(await moonMotion(), ['500', 'At peak', '0.00 m/s']);
  await clock.press('ArrowLeft');
  assert.deepEqual(await moonMotion(), ['499', 'Rising', '<0.01 m/s']);
  await checkClock('1.229 s', '2.463 s');
  await clock.press('ArrowRight');
  assert.deepEqual(await moonMotion(), ['500', 'At peak', '0.00 m/s']);
  await checkClock('1.231 s', '2.463 s');
  await clock.press('ArrowRight');
  assert.deepEqual(await moonMotion(), ['501', 'Falling', '<0.01 m/s']);
  await checkClock('1.234 s', '2.463 s');
  await clock.press('Home');
  assert.equal(await clock.inputValue(), '0');

  await activate('Toss both');
  await activate('Drop');
  assert.equal(await readings.first().textContent(), '10.00 m');
  assert.equal(await button('Drop both').count(), 1);

  await world('Right').selectOption('Mars');
  await height.selectOption('1');
  await activate('Drop both');
  await button('Replay').waitFor();
  assert.equal(await readings.nth(2).textContent(), '0.73 s');

  // Mercury is still falling when Mars lands, just 3 ms before it.
  await world('Left').selectOption('Mercury');
  await activate('First landing');
  assert.deepEqual(await times.allTextContents(), ['0.7325 s', '0.7350 s']);
  assert.equal(await clock.getAttribute('aria-valuetext'), '0.7325 s, Mercury 0.01 m, Mars landed');
  assert.equal(await readings.nth(2).textContent(), '0.732 s');
  await clock.press('End');
  assert.equal(await readings.first().textContent(), '0.735 s');
  assert.equal(await readings.nth(2).textContent(), '0.732 s');
  assert.match(await drop.getByRole('status').textContent(), /Mars lands 3 ms before/);

  await activate('Toss');
  // Both peaks round to 0.54 m at centimeter precision.
  await speed.selectOption('2');
  assert.deepEqual(await drop.locator('.drop-peak b').allTextContents(), ['0.540 m', '0.536 m']);
  assert.equal(await readings.nth(2).textContent(), '0.000 m');
  await clock.press('ArrowRight');
  assert.equal(await readings.first().textContent(), '0.002 m');
  await drop.getByRole('button', { name: /^Peak 0\.536 m on Mars/ }).press('Enter');
  assert.deepEqual(await readings.allTextContents(), ['0.540 m', '0.01 m/s', '0.536 m', '0.00 m/s']);
  assert.match(await clock.getAttribute('aria-valuetext'), /Mercury 0\.540 m Rising, Mars 0\.536 m At peak/);
  assert.match(await drop.getByRole('status').textContent(), /On Mars the ball reaches 0\.536 m/);
  // At the last slider step before landing, the ball on Mars is still 0.000374 m above ground.
  await clock.fill('993');
  assert.equal(await readings.nth(2).textContent(), '<0.001 m');

  await speed.selectOption('1');
  assert.deepEqual(await drop.locator('.drop-peak b').allTextContents(), ['0.14 m', '0.13 m']);
  await drop.getByRole('button', { name: /on Mercury, jump to 0\.270 s/ }).waitFor();
  await drop.getByRole('button', { name: /on Mars, jump to 0\.268 s/ }).press('Enter');
  await checkClock('0.2682 s', '0.5402 s');
  assert.match(await drop.getByRole('status').textContent(), /On Mars .* after 0\.268 s/);
  await clock.press('End');
  assert.equal(await readings.first().textContent(), '0.540 s');
  assert.equal(await readings.nth(2).textContent(), '0.536 s');

  // At 1 m/s on Earth and Venus, each step is less than a millisecond.
  await world('Left').selectOption('Earth');
  await world('Right').selectOption('Venus');
  await checkClock('0.0000 s', '0.2255 s');
  await clock.press('ArrowRight');
  await checkClock('0.0002 s', '0.2255 s');
  await clock.press('ArrowRight');
  await checkClock('0.0005 s', '0.2255 s');
  await clock.press('End');
  await checkClock('0.2255 s', '0.2255 s');

  await page.keyboard.press('Escape');
  await page.locator('.inspect .drop-link:focus').waitFor();
  assert.equal(await button('Simulation date').textContent(), date);
}

offlineTest(
  'offline gravity drop, moon catalog and Kuiper belt',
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
    await activate('Inspect Earth');
    await page.getByText('6,371 km', { exact: true }).waitFor();
    await page.getByText('0.98333 AU', { exact: true }).waitFor();
    await checkGravityDrop(page, button, activate);
    await activate('Close panel');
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
