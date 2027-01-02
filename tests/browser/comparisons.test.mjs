import assert from 'node:assert/strict';
import { checkFinderDrag, offlineTest } from './offline.mjs';

offlineTest(
  'offline planetary comparisons and light travel time',
  async ({ page, button, activate, count }) => {
    await button('Skip tour').tap();
    await count(10);
    await activate('Reset system');
    await page.getByText('01 Jan 2026', { exact: true }).waitFor();
    await activate('Inspect Saturn');
    await button('Focus camera').waitFor();
    await button('Compare sizes & spin').tap();
    const sizes = page.getByRole('dialog', { name: 'Compare sizes & spin' });
    const firstBody = button('First body');
    const secondBody = button('Second body');
    const search = page.getByRole('combobox', { name: 'Search comparison bodies' });
    const choose = async (picker, name) => {
      await picker.tap();
      await search.fill(name);
      await search.press('Enter');
      await search.waitFor({ state: 'hidden' });
    };
    assert.match(await secondBody.textContent(), /Saturn/);
    await secondBody.tap();
    const closest = button('Closest size');
    const options = page.getByRole('option');
    const best = options.first();
    await activate('Solar System');
    await activate('Moons');
    await page.getByRole('button', { name: /^Show more/ }).press('Space');
    const scrollTop = () => page.locator('.object-scroll').evaluate((el) => el.scrollTop);
    const expandedScroll = await scrollTop();
    assert.ok(expandedScroll > 0);
    await button('Solar System').tap();
    assert.equal(await button('Moons').getAttribute('aria-pressed'), 'true');
    assert.equal(await options.count(), 64);
    assert.equal(await search.getAttribute('aria-activedescendant'), 'object-option-32');
    assert.equal(await scrollTop(), expandedScroll);
    await activate('All solar');
    assert.equal(await button('All solar').getAttribute('aria-pressed'), 'true');
    assert.equal(await options.count(), 32);
    assert.match(await best.textContent(), /^Sun/);
    assert.equal(await search.getAttribute('aria-activedescendant'), 'object-option-0');
    await activate('Stars');
    await checkFinderDrag(page, search, 'Europa');
    await button('Search all bodies').press('Space');
    assert.equal(await button('All').getAttribute('aria-pressed'), 'true');
    assert.ok(await search.evaluate((input) => input.matches(':focus')));
    assert.equal(await search.inputValue(), 'Europa');
    assert.equal(await search.getAttribute('aria-activedescendant'), 'object-option-0');
    await page.keyboard.press('ArrowDown');
    assert.equal(await search.getAttribute('aria-activedescendant'), 'object-option-1');

    await activate('Closest size');
    await search.fill('Moon');
    assert.equal(await page.getByRole('option').count(), 1);
    assert.match(await best.textContent(), /^Moon/);
    assert.equal(await search.getAttribute('aria-activedescendant'), 'object-option-0');
    await search.fill('Terra');
    await activate('Show all matches');
    assert.equal(await closest.getAttribute('aria-pressed'), 'false');
    assert.ok(await search.evaluate((input) => input.matches(':focus')));
    assert.equal(await search.inputValue(), 'Terra');
    assert.equal(await search.getAttribute('aria-activedescendant'), 'object-option-0');
    assert.match(await best.textContent(), /^Earth/);
    await search.fill('');
    await search.press('ArrowDown');
    await activate('Closest size');
    assert.equal(await best.getAttribute('aria-selected'), 'true');
    assert.match(await best.textContent(), /EPIC 201833600 c.*0\.11% larger/);
    await activate('Stars');
    assert.match(await best.textContent(), /Sirius B.*11,268 km.*11\.57% smaller/);
    await search.press('Enter');
    await search.waitFor({ state: 'hidden' });
    assert.match(await firstBody.textContent(), /Earth/);
    assert.match(await secondBody.textContent(), /Sirius B/);
    await firstBody.tap();
    assert.equal(await closest.getAttribute('aria-pressed'), 'false');
    await closest.tap();
    assert.match(await page.locator('#size-reference').textContent(), /Sirius B/);
    await search.press('Escape');
    await choose(secondBody, '1086');
    assert.match(await secondBody.textContent(), /23 Andromedae/);
    await choose(secondBody, 'Earth Moon');
    assert.match(await secondBody.textContent(), /Moon/);
    await choose(secondBody, 'Jupiter');
    await sizes.getByText(/Jupiter has 10\.97× the diameter and 1,321× the volume of Earth/).waitFor();
    await activate('Overlay');
    const outlines = sizes.locator('.size-outline');
    const earth = await outlines.first().boundingBox();
    const jupiter = await outlines.last().boundingBox();
    assert.ok(Math.abs(earth.x + earth.width / 2 - jupiter.x - jupiter.width / 2) < 1);
    assert.ok(Math.abs(earth.y + earth.height / 2 - jupiter.y - jupiter.height / 2) < 1);
    assert.ok(Math.abs(jupiter.width / earth.width - 10.97) < 0.05);
    const rotation = sizes.getByRole('slider', { name: 'Rotate both bodies' });
    await rotation.press('ArrowRight');
    assert.equal(await rotation.getAttribute('aria-valuenow'), '15');
    await activate('Spin');
    await firstBody.tap();
    assert.equal(await closest.count(), 0);
    const period = button('Closest period');
    assert.equal(await options.count(), 10);
    assert.match(await best.textContent(), /^Sun.*7\.25° tilt.*25\.38 d/);
    assert.match(await page.locator('#size-reference').textContent(), /Jupiter · 9\.92 h/);
    await period.tap();
    assert.equal(await options.count(), 9);
    assert.match(await best.textContent(), /^Saturn.*10\.66 h.*44 min longer/);
    await search.fill('Jupiter');
    await activate('Show all matches');
    assert.equal(await period.getAttribute('aria-pressed'), 'false');
    assert.ok(await search.evaluate((input) => input.matches(':focus')));
    assert.equal(await search.inputValue(), 'Jupiter');
    await search.press('Escape');
    await secondBody.tap();
    await search.press('ArrowDown');
    await period.press('Space');
    assert.match(await page.locator('#size-reference').textContent(), /Earth · 23\.93 h/);
    assert.equal(await best.getAttribute('aria-selected'), 'true');
    assert.match(await best.textContent(), /^Mars.*24\.62 h.*41 min longer/);
    assert.match(await options.nth(1).textContent(), /^Uranus.*97\.77° tilt · Retrograde.*6\.69 h shorter/);
    await page.emulateMedia({ forcedColors: 'active' });
    assert.ok(await best.evaluate((row) =>
      getComputedStyle(row.querySelector('.spin-preview')).color === getComputedStyle(row).color));
    await page.emulateMedia({ forcedColors: 'none' });
    await search.press('Enter');
    await sizes.getByText('349.93°', { exact: true }).waitFor();
    await choose(secondBody, 'Jupiter');
    const spin = sizes.getByRole('slider', { name: 'Spin time' });
    const latitude = sizes.getByRole('slider', { name: 'Latitude' });
    const speeds = sizes.locator('.spin-latitude span b');
    assert.deepEqual(await speeds.allTextContents(), ['1,672 km/h', '44,259 km/h']);
    assert.equal(await spin.inputValue(), '0');
    await spin.press('End');
    assert.equal(await spin.getAttribute('aria-valuetext'), '9.925 h, Earth 149.28°, Jupiter 360.00°');
    await latitude.press('Home');
    assert.equal(await latitude.getAttribute('aria-valuetext'), 'South pole, Earth 0 km/h, Jupiter 0 km/h');
    assert.equal(await spin.inputValue(), '1000');
    assert.deepEqual(await speeds.allTextContents(), ['0 km/h', '0 km/h']);
    const dots = sizes.locator('.spin-axis circle');
    assert.ok(await dots.evaluateAll((list) => list.every((dot) => dot.cy.baseVal.value > 0 && dot.cx.baseVal.value === 0)));
    await latitude.press('End');
    await choose(firstBody, 'Venus');
    assert.equal(await sizes.locator('.spin-caption strong').textContent(), '0.6126°');
    for (const [key, hours, venus, jupiter] of [
      [null, '0.000', '0.0000°', '0.00°'],
      ['ArrowRight', '0.010', '0.0006°', '0.36°'],
      ['ArrowRight', '0.020', '0.0012°', '0.72°'],
      ['End', '9.925', '0.6126°', '360.00°'],
      ['ArrowLeft', '9.915', '0.6120°', '359.64°'],
      ['ArrowLeft', '9.905', '0.6114°', '359.28°'],
    ]) {
      if (key) await spin.press(key);
      assert.equal(await sizes.locator('.spin-controls span').textContent(), hours + ' h');
      assert.deepEqual(await sizes.locator('.spin-axis b').allTextContents(), [venus, jupiter]);
      assert.equal(await spin.getAttribute('aria-valuetext'), `${hours} h, Venus ${venus}, Jupiter ${jupiter}`);
    }
    await choose(firstBody, 'Uranus');
    await sizes.getByText('97.77° tilt · Retrograde').waitFor();
    assert.equal(await latitude.inputValue(), '90');
    assert.ok(await dots.first().evaluate((dot) => dot.cy.baseVal.value > 0));
    assert.ok(await dots.last().evaluate((dot) => dot.cy.baseVal.value < 0));
    await latitude.press('ArrowLeft');
    assert.deepEqual(await speeds.allTextContents(), ['161 km/h', '772 km/h']);
    assert.equal(await spin.inputValue(), '0');
    await activate('Play spin');
    await page.waitForFunction(() => Number(document.querySelector('.spin-controls input')?.value) > 0);
    await spin.press('Home');
    await button('Play spin').waitFor();
    assert.equal(await spin.inputValue(), '0');
    await activate('Overlay');
    assert.equal(await rotation.getAttribute('aria-valuenow'), '15');
    await activate('Swap bodies');
    assert.match(await firstBody.textContent(), /Jupiter/);
    await firstBody.tap();
    await activate('Exoplanets');
    await search.fill('TRAPPIST-1');
    await page.getByRole('option', { name: /^TRAPPIST-1 e / }).tap();
    assert.match(await firstBody.textContent(), /11,736 km/);
    assert.ok(await button('Spin').isDisabled());
    await choose(secondBody, 'Sirius B');
    await sizes.getByText(/TRAPPIST-1 e has 1\.042× the diameter/).waitFor();
    await firstBody.tap();
    await search.press('Escape');
    assert.match(await firstBody.textContent(), /TRAPPIST-1 e/);
    await page.keyboard.press('Escape');
    await sizes.waitFor({ state: 'hidden' });
    await page.locator('.inspect .size-link:focus').waitFor();
    await page.locator('.inspect h2').filter({ hasText: 'Saturn' }).waitFor();
    const delay = page.locator('.inspect .light-link');
    await delay.filter({ hasText: '1 h 20 min 48 s' }).tap();
    const signal = page.locator('.light-panel .signal');
    const times = signal.locator('.signal-jumps b');
    assert.deepEqual(await times.allTextContents(), ['1 h 20 min 48 s', '2 h 41 min 36 s']);
    const pulse = signal.locator('.primary');
    await pulse.press('Enter');
    await signal.getByText('Outbound').waitFor();
    await page.locator('.signal-targets button').filter({ hasText: 'Moon' }).tap();
    assert.deepEqual(await times.allTextContents(), ['1.20 s', '2.41 s']);
    // Selecting a destination focuses the new launch button on the next frame.
    // Let that finish before sending keys to the slider.
    await signal.locator('.primary:focus').waitFor();
    // Each step of the Earth–Moon round trip takes about 2.4 milliseconds.
    const time = signal.getByRole('slider', { name: 'Pulse elapsed time' });
    await time.press('Home');
    for (const [key, elapsed, phase, reached] of [
      ['ArrowRight', '0.002 s', 'Outbound', 0],
      ['ArrowRight', '0.005 s', 'Outbound', 0],
      ['End', '2.409 s', 'Echo received', 1],
      ['ArrowLeft', '2.406 s', 'Returning', 1],
      ['Home', '0.000 s', 'Outbound', 0],
    ]) {
      await time.press(key);
      assert.equal(await signal.locator('.signal-time span').textContent(), elapsed);
      assert.equal(await time.getAttribute('aria-valuetext'), `${elapsed}, ${phase}, ${reached} of 9 reached`);
    }
    await activate('Cancel pulse');
    await pulse.filter({ hasText: 'Real time' }).tap();
    await signal.getByText('Echo received').waitFor();
    const from = page.getByRole('combobox', { name: 'Send from' });
    const to = page.getByRole('combobox', { name: 'Send to' });
    const endpoints = () => Promise.all([from.inputValue(), to.inputValue()]);
    assert.deepEqual(await endpoints(), ['3', '9']);
    await from.selectOption({ label: 'Jupiter' });
    await to.selectOption({ label: 'Saturn' });
    await page.getByRole('heading', { name: 'One way from Jupiter' }).waitFor();
    const giantDelays = ['1 h 40 min 59 s', '3 h 21 min 59 s'];
    assert.deepEqual(await times.allTextContents(), giantDelays);
    assert.equal(await to.locator('option[value="5"]').count(), 0);
    const distance = signal.locator('.signal-path span').last();
    // Playwright keeps tabs visible. Return only after React has paused the pulse.
    const whileHidden = async (action) => {
      await page.evaluate(() => {
        Object.defineProperty(document, 'hidden', { configurable: true, value: true });
      });
      try {
        await action();
        await pulse.filter({ hasText: 'Resume pulse' }).waitFor();
        const paused = Number(await time.inputValue());
        const elapsed = await time.getAttribute('aria-valuetext');
        await page.clock.fastForward(9000);
        assert.match(await pulse.textContent(), /Resume pulse/);
        assert.equal(Number(await time.inputValue()), paused);
        assert.equal(await time.getAttribute('aria-valuetext'), elapsed);
        return { paused, elapsed };
      } finally {
        await page.evaluate(() => {
          delete document.hidden;
          document.dispatchEvent(new Event('visibilitychange'));
        });
      }
    };
    // Control the short flight even on slow software renderers.
    await page.clock.pauseAt(await page.evaluate(() => Date.now()));
    await whileHidden(() => pulse.press('Enter'));
    assert.equal(await time.inputValue(), '0');
    await pulse.press('Enter');
    await pulse.filter({ hasText: 'Pause pulse' }).waitFor();
    await signal.getByText('Outbound').waitFor();
    const launchDistance = await distance.textContent();
    await page.clock.fastForward(250);
    await page.waitForFunction(() => Number(document.querySelector('.signal-time input')?.value) > 0);
    const { paused, elapsed } = await whileHidden(() =>
      page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))));
    assert.ok(paused > 0 && paused < 1000);
    await page.clock.fastForward(9000);
    assert.match(await pulse.textContent(), /Resume pulse/);
    assert.equal(Number(await time.inputValue()), paused);
    assert.equal(await time.getAttribute('aria-valuetext'), elapsed);
    assert.equal(await distance.textContent(), launchDistance);
    assert.deepEqual(await endpoints(), ['5', '6']);
    assert.deepEqual(await times.allTextContents(), giantDelays);
    await pulse.press('Enter');
    await pulse.filter({ hasText: 'Pause pulse' }).waitFor();
    await page.clock.fastForward(250);
    await page.waitForFunction((value) => Number(document.querySelector('.signal-time input')?.value) > value, paused);
    assert.match(await pulse.textContent(), /Pause pulse/);
    await activate('Swap signal endpoints');
    await page.clock.resume();
    assert.deepEqual(await endpoints(), ['6', '5']);
    assert.deepEqual(await times.allTextContents(), giantDelays);
    assert.equal(await signal.getByRole('status').textContent(), 'Distance');
    // Choosing the destination as the sender reverses the route, too.
    await from.selectOption({ label: 'Jupiter' });
    assert.deepEqual(await endpoints(), ['5', '6']);
    const speedBefore = await button('Playback speed').textContent();
    await from.press('s');
    assert.equal(await from.inputValue(), '6');
    assert.equal(await button('Playback speed').textContent(), speedBefore);

    // Two adjacent steps just before Mercury replies used to both read 3 min 50 s.
    await from.selectOption({ label: 'Sun' });
    await to.selectOption({ label: 'Mercury' });
    await signal.getByRole('button', { name: /^One way/ }).press('Enter');
    for (const [step, elapsed] of [['499', '3 min 50.4 s'], ['498', '3 min 49.9 s']]) {
      await time.press('ArrowLeft');
      assert.equal(await time.inputValue(), step);
      assert.equal(await signal.locator('.signal-time span').textContent(), elapsed);
      assert.equal(await time.getAttribute('aria-valuetext'), `${elapsed}, Outbound, 0 of 9 reached`);
    }

    // Scrub the same launch through the reply and the returning echo.
    await to.selectOption({ label: 'Earth' });
    assert.deepEqual(await times.allTextContents(), ['8 min 11 s', '16 min 21 s']);
    await signal.getByRole('button', { name: /^One way/ }).tap();
    assert.equal(await time.inputValue(), '500');
    assert.equal(await time.getAttribute('aria-valuetext'), '8 min 10.7 s, Instant reply, 3 of 9 reached');
    await button('Moon, 8 min 12 s, in transit').waitFor();
    await time.press('ArrowRight');
    await time.press('ArrowRight');
    await button('Moon, 8 min 12 s, reached').waitFor();
    assert.match(await time.getAttribute('aria-valuetext'), /Returning, 4 of 9 reached/);
    await signal.getByRole('button', { name: /^Round trip/ }).press('Enter');
    assert.equal(await time.getAttribute('aria-valuetext'), '16 min 21.4 s, Echo received, 5 of 9 reached');
    await time.press('Home');
    assert.equal(await time.getAttribute('aria-valuetext'), '0.00 s, Outbound, 0 of 9 reached');
    await activate('Cancel pulse');
    assert.ok(await pulse.evaluate((el) => el.matches(':focus')));
    assert.equal(await signal.getByRole('status').textContent(), 'Distance');

    // Earth and the Moon share a slider tick on this longer route.
    await to.selectOption({ label: 'Neptune' });
    const next = button('Next arrival');
    const previous = button('Previous arrival');
    const stop = signal.locator('.signal-arrivals [aria-live]');
    assert.ok(await previous.isDisabled());
    for (const world of ['Mercury', 'Venus', 'Earth']) {
      await next.press('Enter');
      assert.equal(await stop.locator('strong').textContent(), world + ' reached');
    }
    assert.equal(await time.inputValue(), '16');
    await button('Moon, 8 min 12 s, in transit').waitFor();
    await next.tap();
    assert.equal(await time.inputValue(), '16');
    assert.equal(await stop.locator('span').textContent(), '0.996 s after Earth');
    await button('Moon, 8 min 12 s, reached').waitFor();
    assert.deepEqual(await endpoints(), ['0', '8']);
    await previous.press('Space');
    assert.equal(await stop.locator('strong').textContent(), 'Earth reached');
    assert.match(await pulse.textContent(), /Resume pulse/);

    // The Moon is less than half a tick from launch when sending from Earth.
    await from.selectOption({ label: 'Earth' });
    assert.equal(await stop.textContent(), '');
    await next.press('Enter');
    assert.equal(await time.inputValue(), '0');
    assert.equal(await stop.locator('strong').textContent(), 'Moon reached');
    await time.press('Home');
    assert.equal(await time.getAttribute('aria-valuetext'), '0.00 s, Outbound, 0 of 9 reached');

    await page.emulateMedia({ forcedColors: 'active' });
    await to.selectOption({ label: 'Sun' });
    await signal.getByRole('button', { name: /^One way/ }).press('Enter');
    assert.equal(await stop.locator('strong').textContent(), 'Sun reached');
    assert.match(await stop.locator('.signal-world').evaluate((el) => getComputedStyle(el).backgroundImage), /gradient/);
    await page.emulateMedia({ forcedColors: 'none' });
    await activate('Close panel');
    await page.locator('.inspect h2').filter({ hasText: 'Saturn' }).waitFor();
    await activate('Close panel');
  },
);
