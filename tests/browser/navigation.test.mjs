import assert from 'node:assert/strict';
import { checkComposingEscape, checkFinderDrag, offlineTest } from './offline.mjs';

async function checkPortrait(page, button) {
  // At this fixed date Uranus and Neptune straddle the Sun in the upright view.
  const neptune = button('Inspect Neptune');
  const uranus = button('Inspect Uranus');
  await neptune.waitFor();
  await uranus.waitFor();
  const outer = await neptune.boundingBox();
  const other = await uranus.boundingBox();
  assert.ok(outer.x - other.x > 90 && Math.abs(outer.y - other.y) < 70);
  const controls = await page.locator('.solar-scale button').evaluateAll((buttons) =>
    buttons.map((el) => {
      const { left, top, right, height } = el.getBoundingClientRect();
      return { left, top, right, height, label: el.innerText };
    }),
  );
  assert.equal(new Set(controls.map((r) => r.top)).size, 2);
  assert.deepEqual(
    controls.slice(0, 3).map((r) => r.label.trim()),
    ['Milky Way', 'Exoplanets', 'Evolution'],
  );
  assert.ok(controls.every((r) => r.left >= 0 && r.right <= 390 && r.height >= 34));
  const zoom = await button('Zoom in').boundingBox();
  assert.ok(zoom.y > 844 / 2 && zoom.y === (await button('Fullscreen').boundingBox()).y);

  // A manual drag and zoom should survive a round trip across the fold breakpoint.
  await button('Zoom in').tap();
  await page.mouse.move(65, 584);
  await page.mouse.down();
  await page.mouse.move(140, 543);
  await page.mouse.up();
  const frame = () =>
    page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
    );
  // Under load Chrome can still show the pre-drag label after two frames.
  // Wait for the leftward move itself so zoom alone can't satisfy the check.
  await page.waitForFunction((start) => {
    const rect = document.querySelector('[aria-label="Inspect Neptune"]')?.getBoundingClientRect();
    return rect?.width && rect.left < start - 20;
  }, outer.x);
  const moved = await neptune.boundingBox();
  await page.setViewportSize({ width: 818, height: 880 });
  await frame();
  await page.setViewportSize({ width: 390, height: 844 });
  await frame();
  const returned = await neptune.boundingBox();
  assert.ok(Math.hypot(moved.x - returned.x, moved.y - returned.y) <= 2);
  await button('Reset view').tap();
}

async function checkSystemViewport(page, search) {
  const finder = page.getByRole('dialog', { name: 'Explore planetary systems' });
  const height = () => finder.evaluate((dialog) => dialog.clientHeight);
  const original = await height();
  const fits = () => finder.evaluate((dialog) => {
    const bounds = (selector) => dialog.querySelector(selector).getBoundingClientRect();
    const panel = bounds('.exo-finder');
    const input = bounds('input');
    const list = bounds('.star-results');
    const row = bounds('.exo-result');
    return panel.top >= -1 && panel.bottom <= visualViewport.height + 1 &&
      input.top >= panel.top - 1 && input.bottom <= panel.bottom + 1 &&
      list.top >= panel.top - 1 && list.bottom <= panel.bottom + 1 &&
      row.height > 0 && row.top >= list.top - 1 && row.bottom <= list.bottom + 1;
  });

  // A phone keyboard can shrink only the visual viewport, leaving 100dvh unchanged.
  try {
    await page.evaluate(() => {
      Object.defineProperty(visualViewport, 'height', { configurable: true, value: 320 });
      visualViewport.dispatchEvent(new Event('resize'));
    });
    assert.ok(await finder.locator('.exo-result').count() > 1);
    assert.ok(await fits(), 'The first destination should fit above the keyboard');
    assert.equal(await height(), 320);
    await search.fill('TRAPPIST-1');
    assert.equal(await finder.locator('.exo-result').count(), 1);
    assert.ok(await search.evaluate((el) => el.matches(':focus')));
    assert.ok(await fits(), 'The input and single match should stay above the keyboard');
  } finally {
    await page.evaluate(() => {
      delete visualViewport.height;
      visualViewport.dispatchEvent(new Event('resize'));
    });
  }
  assert.equal(await height(), original);
  assert.equal(await search.inputValue(), 'TRAPPIST-1');
  await search.fill('');
}

async function checkSystemPaging(page, search) {
  const finder = page.getByRole('dialog', { name: 'Explore planetary systems' });
  const systems = finder.locator('.exo-result');
  const more = finder.getByRole('button', { name: /^Show more/ });
  const nearest = finder.getByRole('button', { name: 'Nearest' });
  const close = finder.getByRole('button', { name: 'Close system search' });
  const focusedInView = (index) => systems.nth(index).evaluate((el) => {
    const row = el.getBoundingClientRect();
    const list = el.parentElement.getBoundingClientRect();
    return el.matches(':focus') &&
      row.top >= Math.max(0, list.top) - 1 && row.bottom <= Math.min(innerHeight, list.bottom) + 1;
  });

  assert.ok(await search.evaluate((el) => el.matches(':focus')));
  await page.keyboard.press('Shift+Tab');
  assert.ok(await close.evaluate((el) => el.matches(':focus')));
  await page.keyboard.press('Shift+Tab');
  // Chrome can move focus to browser UI at the edge of a modal.
  assert.ok(await finder.evaluate((el) =>
    el.matches(':modal') && (document.activeElement === document.body || el.contains(document.activeElement)),
  ));
  await nearest.press('/');
  assert.ok(await nearest.evaluate((el) => el.matches(':focus')));
  assert.equal(await page.getByRole('dialog', { name: 'Search objects' }).count(), 0);

  await search.fill('WASP-1');
  assert.equal(await systems.count(), 32);
  await more.press('Enter');
  assert.equal(await systems.count(), 80);
  assert.ok(await focusedInView(32));
  await page.keyboard.press('Tab');
  assert.ok(await systems.nth(33).evaluate((el) => el.matches(':focus')));
  await more.press('Space');
  assert.equal(await more.count(), 0);
  assert.ok(await focusedInView(80));

  await search.fill('Kepler');
  assert.equal(await systems.count(), 32);
  const scrollTop = () => finder.locator('.star-results').evaluate((el) => el.scrollTop);
  await more.focus();
  const before = await scrollTop();
  await more.tap();
  assert.equal(await systems.count(), 80);
  assert.ok(await more.evaluate((el) => el.matches(':focus')));
  assert.equal(await scrollTop(), before);
  await systems.nth(59).scrollIntoViewIfNeeded();
  const expandedScroll = await scrollTop();
  assert.ok(expandedScroll > before);
  await finder.getByRole('button', { name: 'Matches', exact: true }).tap();
  assert.equal(await systems.count(), 80);
  assert.equal(await scrollTop(), expandedScroll);
  await nearest.press('Enter');
  assert.equal(await systems.count(), 32);

  // A full search for Sagitta should exclude stars in Sagittarius.
  await finder.getByRole('button', { name: 'All stars' }).press('Enter');
  await search.fill('');
  assert.equal(await systems.count(), 32);
  assert.equal(await more.count(), 1);
  await search.fill('  sAgItTa  ');
  const titles = await systems.locator('b').allTextContents();
  assert.equal(titles.length, 29);
  assert.equal(await more.count(), 0);
  assert.equal(titles[0], 'Gamma Sagittae');
  for (const name of ['Kaus Australis', 'Nunki', 'Ascella']) assert.ok(!titles.includes(name), name);
  await search.fill('Sagitt');
  assert.equal(await systems.first().locator('b').textContent(), 'Kaus Australis');
  assert.equal(await more.count(), 1);
  await finder.getByRole('button', { name: 'Matches' }).press('Enter');
}

async function checkStarFinder(page, button, activate) {
  await activate('Find a star');
  const finder = page.getByRole('dialog', { name: 'Find a star' });
  const search = finder.getByRole('searchbox', { name: 'Search stars' });
  const rows = finder.locator('.star-result');
  const first = rows.first();
  await search.waitFor();
  assert.equal(await rows.count(), 8);
  const backdrop = await checkFinderDrag(page, search, 'HIP 91262');
  await page.touchscreen.tap(backdrop.x, backdrop.y);
  await finder.waitFor({ state: 'detached' });
  await activate('Find a star');
  await search.fill('---');
  assert.equal(await rows.count(), 0);
  await search.press('Enter');
  assert.ok(await finder.isVisible());
  await search.press('Escape');
  await finder.waitFor({ state: 'detached' });
  await activate('Find a star');
  await button('Nearest').tap();
  assert.equal(await button('Nearest').getAttribute('aria-pressed'), 'true');
  assert.equal(await first.locator('b').textContent(), 'Proxima Centauri');
  assert.match(await first.textContent(), /4\.25 ly/);
  await activate('More results');
  assert.equal(await rows.count(), 80);
  assert.ok(await rows.nth(30).evaluate((el) => document.activeElement === el));

  const more = button('More results');
  const scrollTop = () => finder.locator('.star-results').evaluate((el) => el.scrollTop);
  await more.focus();
  const before = await scrollTop();
  await more.tap();
  assert.equal(await rows.count(), 130);
  assert.ok(await more.evaluate((el) => el.matches(':focus')));
  assert.equal(await scrollTop(), before);
  await more.press('Space');
  assert.equal(await rows.count(), 180);
  assert.ok(await rows.nth(130).evaluate((el) => el.matches(':focus')));
  await page.keyboard.press('Tab');
  assert.ok(await rows.nth(131).evaluate((el) => el.matches(':focus')));

  await activate('Brightest');
  assert.equal(await rows.count(), 30);
  assert.equal(await first.locator('b').textContent(), 'Sirius');
  assert.match(await first.textContent(), /-1\.46 mag/);
  assert.equal(await scrollTop(), 0);
  await search.fill('Orion');
  assert.equal(await first.locator('b').textContent(), 'Rigel');
  await activate('Nearest');
  assert.equal(await first.locator('b').textContent(), 'GJ 3379');
  await search.fill('Taurus');
  assert.equal(await first.locator('b').textContent(), 'Gl 176');
  assert.ok((await rows.locator('.star-name small').allTextContents()).every((s) => s.startsWith('Taurus')));
  await search.fill('Beta Phoenicis');
  assert.match(await first.textContent(), /Dist\. unknown/);
  await activate('Best match');
  await checkComposingEscape(page, search, 'HIP 91262');
  await search.press('Enter');
  await finder.waitFor({ state: 'detached' });
  assert.ok(await button('Find a star').evaluate((el) => el === document.activeElement));
  await page.locator('.flight-labels span', { hasText: 'Vega' }).waitFor();

  await button('Compare').tap();
  const compare = page.getByRole('dialog', { name: 'Compare with Vega' });
  const match = compare.locator('.star-result').first();
  await activate('Sky angle');
  assert.match(await compare.locator('.star-caption').textContent(), /9,284 matches/);
  assert.equal(await match.locator('b').textContent(), 'HIP 91552');
  assert.match(await match.textContent(), /0\.76°≈452 ly/);
  await match.tap();
  const readings = page.locator('.star-pair dd');
  assert.deepEqual(await readings.allTextContents(), ['25 ly', '477 ly', '0.76°', '≈452 ly']);
  await page.locator('.flight-labels .pair-reference').waitFor();
  await activate('Show in 3D');
  await activate('Change comparison star');
  await activate('3D gap');
  assert.equal(await match.locator('b').textContent(), 'Gl 747A');
  await compare.getByRole('searchbox').press('Enter');
  await compare.waitFor({ state: 'detached' });
  assert.deepEqual(await readings.allTextContents(), ['25 ly', '27.1 ly', '8.83°', '≈4.52 ly']);
  await page.locator('.star-neighborhood [data-reference]', { hasText: 'Vega' }).waitFor();
  await activate('Swap');
  assert.deepEqual(await readings.allTextContents(), ['27.1 ly', '25 ly', '8.83°', '≈4.52 ly']);
  await activate('Swap');
  await activate('Change comparison star');
  await checkComposingEscape(page, compare.getByRole('searchbox'), 'Beta Phoenicis');
  await compare.getByRole('searchbox').press('Enter');
  await compare.waitFor({ state: 'detached' });
  assert.equal(await button('Our sky').getAttribute('aria-pressed'), 'true');
  assert.equal(await readings.last().textContent(), 'Unknown');
  assert.equal(await button('Show in 3D').count(), 0);
  await activate('End comparison');
  await page.getByRole('heading', { name: 'Vega', exact: true }).waitFor();
}

offlineTest(
  'offline Star Wars galaxy jumps, globe rotation and return to the original simulation',
  async ({ page, button, activate, count }) => {
    await activate('Skip tour');
    await count(10);
    const date = await button('Simulation date').textContent();
    await activate('Solar System');
    await button('Star Wars galaxy').tap();
    const chart = page.getByRole('dialog', { name: 'Star Wars galaxy' });
    const stops = chart.getByRole('group', { name: 'Choose a destination' }).getByRole('button');
    assert.equal(await stops.count(), 12);
    assert.equal(await button('Coruscant').getAttribute('aria-current'), 'location');
    await button('Tatooine').press('ArrowRight');
    assert.equal(await chart.locator('.sw-stop:focus').textContent(), 'Kamino');
    await activate('Previous world');
    await button('Jump to Tatooine').tap();
    assert.equal(await chart.getAttribute('data-view'), 'orbit', 'Reduced motion skips hyperspace');
    assert.equal(await chart.locator('.sw-suns i').count(), 2);
    const globe = chart.getByRole('img', { name: /Tatooine/ });
    await globe.focus();
    const before = await globe.screenshot();
    await globe.press('ArrowRight');
    assert.ok(!before.equals(await globe.screenshot()), 'The lit globe turns');
    await page.keyboard.press('Escape');
    assert.equal(await button('Tatooine').getAttribute('aria-current'), 'location');
    await button('Endor').tap();
    await activate('Jump to Endor');
    const endor = await page.locator('.sw-globe').screenshot();
    await button('Inspect unidentified object near Endor').tap();
    await chart.getByRole('heading', { name: 'Death Star' }).waitFor();
    assert.equal(await chart.locator('.sw-scanner').count(), 0, 'The bonus signal is still hidden');
    assert.ok(!endor.equals(await page.locator('.sw-globe').screenshot()));
    await activate('Back to Endor');
    await chart.getByRole('heading', { name: 'Endor' }).waitFor();
    await chart.locator('.sw-contact:focus').waitFor();
    await activate('Galaxy map');
    assert.equal(await button('Endor').getAttribute('aria-current'), 'location');
    await page.setViewportSize({ width: 844, height: 390 });
    await button('Hoth').tap();
    await activate('Jump to Hoth');
    await activate('Galaxy map');
    assert.equal(await button('Hoth').getAttribute('aria-current'), 'location');
    await chart.getByRole('img', { name: /Hoth/ }).focus();
    for (const key of ['/', 'f', 'r', ' ']) await page.keyboard.press(key);
    await page.keyboard.press('Escape');
    await page.locator('.scene-select:focus').waitFor();
    assert.equal(await page.locator('dialog[open]').count(), 0);
    assert.equal(await button('Simulation date').textContent(), date);
    await button('Play').waitFor();
    assert.ok(await button('Rewind one checkpoint').isDisabled());
    await activate('Play');
    await activate('Solar System');
    await activate('Star Wars galaxy');
    await activate('Close Star Wars galaxy');
    await button('Pause').waitFor();
    await count(10);
  },
);

offlineTest(
  'offline Star Wars signal hunt, clue trail, saved log and final contact',
  async ({ page, button, activate }) => {
    await activate('Skip tour');
    await activate('Solar System');
    await activate('Star Wars galaxy');
    const chart = page.getByRole('dialog', { name: 'Star Wars galaxy' });
    const log = page.getByRole('dialog', { name: 'Signal log' });
    const scan = async () => {
      const turn = chart.locator('.sw-nudge');
      for (let i = 0; i < 9 && await turn.count(); i++) await turn.press('Enter');
      assert.equal(await chart.locator('.sw-reading span').textContent(), '100%');
      await activate('Decode signal');
      await chart.locator('.sw-info .sw-transmission').waitFor();
    };
    await activate('Jump to Tatooine');
    await activate('Signal scanner');
    assert.equal(await chart.locator('.sw-reticle').count(), 0);
    await activate('Signal scanner');
    const globe = chart.locator('.sw-globe');
    const { x, y, width } = await globe.boundingBox();
    await page.mouse.move(x + width * 0.5, y + width * 0.5);
    await page.mouse.down();
    await page.mouse.move(x + width * 0.29, y + width * 0.66, { steps: 3 });
    await page.mouse.up();
    await button('Decode signal').waitFor();
    await globe.press('ArrowRight');
    assert.equal(await button('Decode signal').count(), 0);
    await globe.press('ArrowLeft');
    await globe.press('Enter');
    assert.match(await chart.locator('.sw-transmission').textContent(), /city on stilts/);
    await activate('Close Star Wars galaxy');
    await page.reload();
    await activate('Solar System');
    await activate('Star Wars galaxy');
    assert.match(await button('Signal log').textContent(), /1\/12/);
    assert.equal(await button('Tatooine').getAttribute('data-decoded'), 'true');
    await activate('Signal log');
    assert.match(await log.textContent(), /Mos Eisley antenna/);
    await page.keyboard.press('Escape');
    await chart.locator('.sw-open-log:focus').waitFor();
    await button('Reveal').tap();
    await button('Jump to Kamino').tap();
    await scan();
    await activate('Galaxy map');
    assert.equal(await chart.locator('.sw-trail').count(), 1);
    const rest = ['Bespin', 'Mustafar', 'Hoth', 'Yavin 4', 'Coruscant', 'Mandalore', 'Kashyyyk', 'Dagobah', 'Naboo', 'Endor'];
    for (const name of rest) {
      await activate('Reveal');
      assert.equal(await button(name).getAttribute('aria-pressed'), 'true');
      await activate('Jump to ' + name);
      await scan();
      if (name !== 'Endor') await activate('Galaxy map');
    }
    assert.match(await chart.locator('.sw-last').textContent(), /grey sphere/);
    await button('Inspect unidentified object near Endor').tap();
    await scan();
    await chart.getByText('Courier found', { exact: true }).waitFor();
    await activate('Signal log');
    assert.equal(await log.locator('.sw-transmission').count(), 13);
    await activate('Start over');
    await log.locator('.sw-log-reset .sw-back:focus').waitFor();
    await activate('Keep log');
    await log.locator('.sw-reset:focus').waitFor();
    assert.equal(await log.locator('.sw-transmission').count(), 13);
    await activate('Start over');
    await activate('Erase and restart');
    assert.equal(await chart.locator('[data-decoded]').count(), 0);
    assert.match(await button('Signal log').textContent(), /0\/12/);
    await button('Jump to Tatooine').waitFor();
    await activate('Close Star Wars galaxy');
  },
);

offlineTest(
  'offline camera and Milky Way',
  async ({ page, button, activate, count }) => {
    await button('Skip tour').tap();
    await count(10);
    assert.match(await page.title(), /^Orbitona ·/);
    assert.equal((await page.locator('.wordmark').textContent()).trim(), 'ORBITONA');
    assert.ok(await page.locator('.wordmark img').evaluate((img) => img.naturalWidth > 0));
    await button('Play').waitFor();
    await page.evaluate(() => document.fonts.ready);
    assert.ok(await page.evaluate(() => document.querySelector('canvas').getContext('webgl2') !== null));
    assert.equal(
      await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor),
      'rgb(0, 0, 0)',
    );
    assert.equal(await page.evaluate(() => performance.getEntriesByType('resource').length), 0);
    assert.equal(await page.locator('.date-button span').textContent(), '29 Feb 2028');
    assert.equal(await page.locator('.date-button time').textContent(), '00:00:39');
    assert.equal(await button('Playback speed').textContent(), 'Real time');
    assert.ok(await button('Rewind one checkpoint').isDisabled());
    await checkPortrait(page, button);
    await button('Fullscreen').tap();
    await button('Exit fullscreen').waitFor();
    assert.ok(await page.evaluate(() => document.fullscreenElement === document.documentElement));
    await button('Exit fullscreen').tap();
    await button('Fullscreen').waitFor();
    assert.ok(await page.evaluate(() => !document.fullscreenElement));
    await activate('Reset system');
    await page.getByText('01 Jan 2026', { exact: true }).waitFor();
    await button('Stellar evolution').tap();
    const orbitChoice = page.getByRole('combobox', { name: 'Planet orbit' });
    await orbitChoice.waitFor();
    assert.equal(await orbitChoice.inputValue(), 'Earth');
    const quantity = page.getByRole('combobox', { name: 'Graph quantity' });
    const age = page.getByRole('slider', { name: 'Stellar age' });
    const contact = page.getByRole('button', { name: /^Orbit contact for / });
    assert.equal(await contact.count(), 0); // Earth never intersects the model Sun.
    assert.equal(await quantity.inputValue(), 'luminosity');
    await activate('Peak radius');
    await page.getByText(/Earth’s fate depends/).waitFor();
    const peakPosition = await age.inputValue();
    await quantity.selectOption('temperature');
    assert.equal(await age.inputValue(), peakPosition);
    assert.match(await age.getAttribute('aria-valuetext'), /Thermal pulses, Temperature 2,960 K/);
    await orbitChoice.selectOption('Mercury');
    await page.getByText('Engulfed in model').waitFor();
    await page.getByRole('button', { name: /^Maximum temperature/ }).tap();
    assert.match(await age.getAttribute('aria-valuetext'), /White dwarf, Temperature 106,663 K/);
    assert.ok(Number(await age.inputValue()) > Number(peakPosition));
    assert.equal(await orbitChoice.inputValue(), 'Mercury');
    await page.getByRole('button', { name: /^Minimum temperature/ }).press('Enter');
    assert.equal(await age.inputValue(), '1');
    // Jump back from a white dwarf to the first contact, then forward
    // to the next planet's contact without losing the graph selection.
    await contact.tap();
    assert.equal(await contact.getAttribute('aria-current'), 'true');
    assert.match(await age.getAttribute('aria-valuetext'), /11\.54 billion years, Red giant, Temperature/);
    const distances = page.locator('.ev-readout dd');
    assert.deepEqual(await distances.allTextContents(), ['0.3117 AU', '0.3117 AU', '0.473 AU', '0.2056']);
    // The expanded orbit touches the stellar disk. Neither the dashed
    // reference ellipse nor a planet at an arbitrary phase belongs here.
    const diagramAtContact = page.locator('.ev-orbit');
    assert.equal(await diagramAtContact.locator('circle[cx], [stroke-dasharray]').count(), 0);
    const gap = await diagramAtContact.evaluate((plot) => {
      const path = plot.querySelector('ellipse');
      const disk = plot.querySelector('circle[fill="url(#ev-surface)"]');
      return path.cx.baseVal.value + path.rx.baseVal.value - disk.r.baseVal.value;
    });
    assert.ok(Math.abs(gap) < 0.0001);
    const mercuryPosition = Number(await age.inputValue());
    await orbitChoice.selectOption('Venus');
    assert.equal(await contact.getAttribute('aria-current'), null);
    await activate('Play evolution');
    await contact.press('Enter');
    await button('Play evolution').waitFor();
    assert.ok(await contact.evaluate((el) => el.matches(':focus')));
    assert.match(await age.getAttribute('aria-valuetext'), /11\.67 billion years, Thermal pulses, Temperature/);
    const venusPosition = Number(await age.inputValue());
    assert.ok(mercuryPosition < venusPosition && venusPosition < Number(peakPosition));
    assert.deepEqual(await distances.allTextContents(), ['0.7795 AU', '0.7795 AU', '0.7901 AU', '0.006781']);
    await age.press('ArrowRight');
    await page.getByText('Engulfed in model').waitFor();
    await orbitChoice.selectOption('Mercury');
    const graph = await page.locator('.ev-track svg').boundingBox();
    await page.touchscreen.tap(graph.x + graph.width / 4, graph.y + graph.height - 4);
    assert.ok(Math.abs(Number(await age.inputValue()) - 0.25) < 0.01);
    await activate('Today');
    await page.getByRole('heading', { name: 'Main sequence' }).waitFor();
    // Playwright keeps tabs visible. Simulate switching away from each preview.
    const setHidden = (hidden) => page.evaluate((hidden) => {
      if (hidden) Object.defineProperty(document, 'hidden', { configurable: true, value: true });
      else delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
    const evolutionReading = () => age.evaluate((slider) => {
      const marker = document.querySelector('.ev-orbit circle[cx]');
      return {
        value: Number(slider.value),
        text: slider.getAttribute('aria-valuetext'),
        marker: [marker.getAttribute('cx'), marker.getAttribute('cy')],
      };
    });
    const advanceEvolution = async (from) => {
      await button('Pause evolution').waitFor();
      await page.clock.fastForward(1200);
      await page.waitForFunction((value) =>
        Number(document.querySelector('.ev-track input')?.value) > value, from.value, { polling: 50 });
      const reading = await evolutionReading();
      assert.ok(reading.value > from.value && reading.value < 1);
      assert.notDeepEqual(reading.marker, from.marker);
      return reading;
    };
    await page.clock.pauseAt(await page.evaluate(() => Date.now()));
    try {
      const today = await evolutionReading();
      await setHidden(true);
      await activate('Play evolution');
      await page.clock.fastForward(1200);
      assert.deepEqual(await evolutionReading(), today);
      await button('Play evolution').waitFor();
      await setHidden(false);
      await age.press('End');
      assert.equal(await age.inputValue(), '1');
      await setHidden(true);
      await activate('Play evolution');
      await page.clock.fastForward(1200);
      assert.equal(await age.inputValue(), '1', 'Hidden playback must not rewind the track');
      await button('Play evolution').waitFor();
      await setHidden(false);
      await activate('Today');
      await activate('Play evolution');
      const paused = await advanceEvolution(today);
      await setHidden(true);
      await button('Play evolution').waitFor();
      await page.clock.fastForward(25000);
      await setHidden(false);
      await page.clock.fastForward(25000);
      assert.deepEqual(await evolutionReading(), paused);
      assert.ok(await button('Play evolution').isVisible());
      await activate('Play evolution');
      const resumed = await advanceEvolution(paused);

      // Model notes suspend playback temporarily unless the tab is hidden too.
      await activate('About stellar evolution');
      await page.clock.fastForward(1200);
      await activate('Close model notes');
      assert.deepEqual(await evolutionReading(), resumed);
      const beforeNotes = await advanceEvolution(resumed);
      await activate('About stellar evolution');
      await button('Close model notes').waitFor();
      await setHidden(true);
      await page.clock.fastForward(25000);
      await setHidden(false);
      await activate('Close model notes');
      await button('Play evolution').waitFor();
      await page.clock.fastForward(1200);
      assert.deepEqual(await evolutionReading(), beforeNotes);
      await activate('Today');
    } finally {
      await setHidden(false);
      await page.clock.resume();
    }
    await activate('Exit stellar evolution');
    await page.getByText('01 Jan 2026', { exact: true }).waitFor();
    await page.keyboard.press('/');
    const queryBox = page.getByRole('combobox', { name: 'Object name or catalog ID' });
    const backdrop = await checkFinderDrag(page, queryBox, 'Europa');
    await page.touchscreen.tap(backdrop.x, backdrop.y);
    await queryBox.waitFor({ state: 'detached' });
    await page.keyboard.press('/');
    await queryBox.fill('Europa');
    await page.getByRole('option').filter({ hasText: 'Jupiter' }).waitFor();
    assert.equal(await page.getByRole('option').filter({ hasText: 'Europa' }).count(), 2);
    // A synthetic keydown won't trigger Chrome's native search-field clearing.
    const ime = await page.context().newCDPSession(page);
    try {
      await ime.send('Input.imeSetComposition', { text: 'ほし', selectionStart: 2, selectionEnd: 2 });
      assert.equal(await queryBox.inputValue(), 'Europaほし');
      await page.keyboard.press('Escape');
      assert.ok(await queryBox.evaluate((input) => input.matches(':focus')));
      assert.equal(await queryBox.inputValue(), 'Europaほし');
      await ime.send('Input.imeSetComposition', { text: '', selectionStart: 0, selectionEnd: 0 });
    } finally {
      await ime.detach();
    }
    assert.equal(await queryBox.inputValue(), 'Europa');
    await page.getByRole('option').filter({ hasText: 'Europa' }).nth(1).waitFor();
    await queryBox.press('ArrowDown');
    assert.equal(await queryBox.getAttribute('aria-activedescendant'), 'object-option-1');
    const escapeAllowed = await queryBox.evaluate((input) =>
      input.dispatchEvent(new KeyboardEvent('keydown', {
        key: 'Escape', isComposing: true, bubbles: true, cancelable: true,
      })));
    assert.equal(escapeAllowed, false);
    assert.ok(await queryBox.evaluate((input) => input.matches(':focus')));
    assert.equal(await queryBox.inputValue(), 'Europa');
    assert.equal(await queryBox.getAttribute('aria-activedescendant'), 'object-option-1');
    const objectType = page.getByRole('combobox', { name: 'Object type' });
    const objects = page.getByRole('listbox', { name: 'Objects' }).getByRole('option');
    const queryFocused = () => queryBox.evaluate((input) => input.matches(':focus'));
    const searchAll = button('Search all objects');
    await objectType.selectOption('Stars');
    await searchAll.press('Enter');
    assert.equal(await objectType.inputValue(), 'All');
    assert.ok(await queryFocused());
    assert.equal(await queryBox.inputValue(), 'Europa');
    assert.equal(await queryBox.getAttribute('aria-activedescendant'), 'object-option-0');
    await page.keyboard.press('ArrowDown');
    assert.equal(await queryBox.getAttribute('aria-activedescendant'), 'object-option-1');
    await objectType.selectOption('Stars');
    await searchAll.focus();
    assert.equal(await queryFocused(), false);
    await searchAll.tap();
    assert.equal(await objectType.inputValue(), 'All');
    assert.equal(await queryFocused(), false);
    await queryBox.fill('Sagitta');
    assert.match(await objects.first().textContent(), /^HD 231701/);
    assert.equal(await objects.first().getAttribute('aria-selected'), 'true');
    assert.match(await objects.nth(1).textContent(), /^Gamma Sagittae.*· Sagitta$/);
    await queryBox.fill('Mars moons');
    assert.equal(await objects.count(), 2);
    assert.match(await objects.first().textContent(), /^Phobos/);
    assert.match(await objects.last().textContent(), /^Deimos/);
    await queryBox.fill('Europa moon');
    assert.equal(await objects.count(), 1);
    assert.match(await objects.textContent(), /^Europa.*Moon · Jupiter$/);
    await queryBox.fill('Europa asteroid');
    assert.equal(await objects.count(), 1);
    assert.match(await objects.textContent(), /^Europa.*Asteroid.*No\. 52$/);
    await queryBox.fill('1995 TL8 companion');
    assert.equal(await objects.count(), 1);
    assert.match(await objects.textContent(), /^48639 companion.*Moon · 48639$/);
    await queryBox.fill('MPC 52');
    assert.equal(await objects.count(), 1);
    assert.match(await objects.textContent(), /^Europa.*No\. 52$/);
    await queryBox.fill('No. 52');
    assert.equal(await objects.count(), 1);
    assert.match(await objects.textContent(), /^Europa.*No\. 52$/);
    await queryBox.fill('MPC 13434');
    assert.equal(await objects.count(), 0);
    await queryBox.fill('MPC 134340');
    await objectType.selectOption('Moons');
    assert.equal(await objects.count(), 5);
    assert.match(await objects.first().textContent(), /^Charon/);
    await objectType.selectOption('All');
    await queryBox.fill('γ Cephei b');
    assert.match(await objects.first().textContent(), /^gam Cep b/);
    await queryBox.fill('γ Cephei B');
    assert.match(await objects.first().textContent(), /^Gamma Cephei B/);
    await objectType.selectOption('Systems');
    await queryBox.fill('21152');
    assert.match(await objects.first().textContent(), /^HIP 21152 system/);
    assert.equal(await objects.first().getAttribute('aria-selected'), 'true');
    assert.match(await objects.nth(1).textContent(), /^CoRoT-31 system/);
    await queryBox.fill('HIP 32349');
    assert.equal(await objects.count(), 1);
    assert.match(await objects.textContent(), /^Sirius.*2 stars/);
    await queryBox.fill('HIP 7751');
    assert.equal(await objects.count(), 2);
    assert.match(await objects.first().textContent(), /^p Eridani.*2 stars/);
    assert.match(await objects.last().textContent(), /^HD 330075 system/);
    await objectType.selectOption('All');
    assert.match(await objects.first().textContent(), /^p Eridani B/);
    await queryBox.fill('dwarf planets');
    assert.equal(await objects.count(), 5);
    await objectType.selectOption('Asteroids');
    assert.match(await objects.textContent(), /^Ceres/);
    await queryBox.fill('---');
    assert.equal(await objects.count(), 0);
    await queryBox.press('Enter');
    assert.ok(await queryBox.isVisible());
    await searchAll.focus();
    assert.equal(await queryFocused(), false);
    await page.keyboard.press('Space');
    assert.equal(await objectType.inputValue(), 'All');
    assert.ok(await queryFocused());
    assert.equal(await queryBox.inputValue(), '---');
    assert.equal(await queryBox.getAttribute('aria-activedescendant'), null);
    await objectType.selectOption('Asteroids');
    await queryBox.fill('');
    const showMore = page.getByRole('button', { name: /^Show more/ });
    assert.ok(Number(await objects.first().getAttribute('aria-setsize')) > 96);
    await showMore.focus();
    assert.equal(await queryFocused(), false);
    await showMore.tap();
    assert.equal(await objects.count(), 64);
    assert.equal(await queryBox.getAttribute('aria-activedescendant'), 'object-option-0');
    assert.equal(await queryFocused(), false);
    await showMore.press('Space');
    assert.equal(await objects.count(), 96);
    assert.ok(await queryFocused());
    assert.equal(await queryBox.getAttribute('aria-activedescendant'), 'object-option-64');
    await page.keyboard.press('ArrowDown');
    assert.equal(await queryBox.getAttribute('aria-activedescendant'), 'object-option-65');
    await objectType.selectOption('Circumbinary planets');
    assert.match(await objects.first().textContent(), /Both stars modeled/);
    assert.equal(await objects.first().getAttribute('aria-setsize'), '54');
    await showMore.press('Enter');
    assert.equal(await objects.count(), 54);
    assert.equal(await showMore.count(), 0);
    assert.ok(await queryFocused());
    assert.equal(await queryBox.getAttribute('aria-activedescendant'), 'object-option-32');
    await page.keyboard.press('ArrowDown');
    assert.equal(await queryBox.getAttribute('aria-activedescendant'), 'object-option-33');
    await queryBox.fill('Kepler-16 b');
    assert.match(await objects.textContent(), /^Kepler-16 b/);
    await queryBox.press('Escape');
    assert.ok(await queryBox.isHidden());
    await button('Milky Way').tap();
    await page.locator('.flight-labels span', { hasText: 'Earth' }).waitFor();
    await activate('Side view');
    await activate('Galactic orbit');
    await page.locator('.galaxy-disk img').evaluate((img) => img.decode());
    await page.getByText('Present day', { exact: true }).waitFor();
    const galacticTime = page.getByRole('slider', { name: 'Million years from now' });
    const crossings = page.getByRole('button', { name: /^Disk crossing / });
    assert.equal(await crossings.count(), 5);
    assert.ok(await button('Previous disk crossing').isDisabled());
    assert.match(await galacticTime.getAttribute('aria-valuetext'), /21 pc above the disk plane/);
    const advanceGalactic = async (from) => {
      await activate('Play Galactic orbit');
      await button('Pause Galactic orbit').waitFor();
      await page.clock.fastForward(1200);
      await page.waitForFunction((value) =>
        Number(document.querySelector('.galaxy-profile input')?.value) > value, from, { polling: 50 });
      const time = Number(await galacticTime.inputValue());
      assert.ok(time > from && time < Number(await galacticTime.getAttribute('max')));
      return time;
    };
    await page.clock.pauseAt(await page.evaluate(() => Date.now()));
    try {
      await setHidden(true);
      await activate('Play Galactic orbit');
      await page.clock.fastForward(25000);
      assert.equal(await galacticTime.inputValue(), '0');
      await button('Play Galactic orbit').waitFor();
      await setHidden(false);
      const paused = await advanceGalactic(0);
      const reading = await galacticTime.getAttribute('aria-valuetext');
      await setHidden(true);
      await button('Play Galactic orbit').waitFor();
      await page.clock.fastForward(25000);
      await setHidden(false);
      await page.clock.fastForward(25000);
      assert.equal(Number(await galacticTime.inputValue()), paused);
      assert.equal(await galacticTime.getAttribute('aria-valuetext'), reading);
      assert.ok(await button('Play Galactic orbit').isVisible());
      await advanceGalactic(paused);
    } finally {
      await setHidden(false);
      await page.clock.resume();
    }
    await crossings.first().tap();
    await button('Play Galactic orbit').waitFor();
    assert.match(
      await galacticTime.getAttribute('aria-valuetext'),
      /37\.2 million years, 0 pc on the disk plane, South/,
    );
    await activate('Next disk crossing');
    assert.equal(await crossings.nth(1).getAttribute('aria-current'), 'step');
    assert.match(
      await galacticTime.getAttribute('aria-valuetext'),
      /85\.8 million years, 0 pc on the disk plane, North/,
    );
    await crossings.last().press('Enter');
    assert.ok(await button('Next disk crossing').isDisabled());
    await activate('Previous disk crossing');
    assert.equal(await crossings.nth(3).getAttribute('aria-current'), 'step');
    const curve = await page.locator('.galaxy-profile svg').boundingBox();
    assert.deepEqual(await galacticTime.boundingBox(), curve);
    await page.touchscreen.tap(curve.x + curve.width / 4, curve.y + curve.height - 3);
    assert.ok(Math.abs(Number(await galacticTime.inputValue()) - 60.3) < 1);
    assert.match(await galacticTime.getAttribute('aria-valuetext'), /128 pc below the disk plane/);
    await galacticTime.press('End');
    assert.equal(await galacticTime.inputValue(), await galacticTime.getAttribute('max'));
    await activate('Return to present');
    assert.equal(await galacticTime.inputValue(), '0');
    // The first speed peak precedes the near point. Switching curves
    // preserves the exact time, including the fractional part between them.
    const reading = () => galacticTime.getAttribute('aria-valuetext');
    assert.equal(await button('Disk height').getAttribute('aria-pressed'), 'true');
    await button('Orbital speed').tap();
    assert.equal(await crossings.count(), 0);
    assert.ok(await button('Previous speed turning point').isDisabled());
    await activate('Next speed turning point');
    const peak = await galacticTime.inputValue();
    assert.match(await reading(), /7\.9 million years, 8\.23 kpc.*252 km\/s.*Inward · 0\.5 km\/s, Speed peak/);
    await activate('From center');
    assert.equal(await galacticTime.inputValue(), peak);
    assert.equal(await button('From center').getAttribute('aria-pressed'), 'true');
    assert.ok(await button('Previous distance turning point').isDisabled());
    await activate('Next distance turning point');
    assert.match(await reading(), /8\.2 million years.*Radial · 0 km\/s, Near point/);
    assert.ok(Math.abs(Number(await galacticTime.inputValue()) - Number(peak) - 0.3285) < 0.0001);
    const far = page.getByRole('button', { name: /^Far point / });
    await far.tap();
    assert.equal(await far.getAttribute('aria-current'), 'step');
    assert.match(await reading(), /99\.4 million years, 10\.18 kpc.*204 km\/s.*Far point/);
    await activate('Orbital speed');
    await activate('Next speed turning point');
    assert.match(await reading(), /99\.7 million years.*Speed low/);
    await activate('Next speed turning point');
    assert.ok(await button('Next speed turning point').isDisabled());
    await activate('From center');
    await activate('Next distance turning point');
    assert.match(await reading(), /190\.6 million years.*Near point/);
    assert.ok(await button('Next distance turning point').isDisabled());
    await activate('Disk height');
    await activate('Next disk crossing');
    assert.equal(await crossings.last().getAttribute('aria-current'), 'step');
    await activate('Return to present');
    await activate('Our sky');
    await checkStarFinder(page, button, activate);
    await activate('Show in 3D');
    await page.locator('.star-neighborhood canvas').waitFor();
    await page.getByRole('heading', { name: 'Vega', exact: true }).waitFor();
    await activate('Back to Solar System');
    await activate('Exoplanets');
    const systemSearch = page.getByRole('searchbox', { name: 'Find a system' });
    await checkSystemViewport(page, systemSearch);
    await checkSystemPaging(page, systemSearch);
    await systemSearch.fill('---');
    assert.equal(await page.locator('.exo-result').count(), 0);
    await systemSearch.press('Enter');
    assert.ok(await systemSearch.isVisible());
    await systemSearch.fill('21152');
    await systemSearch.press('Enter');
    await page.locator('.exo-title').getByRole('heading', { name: 'HIP 21152', exact: true }).waitFor();
    await activate('Find a system');
    for (const target of ['55 Cnc B', '55 Cnc b']) {
      await checkComposingEscape(page, systemSearch, target);
      await page.locator('.exo-result').first().and(button('Travel to ' + target)).waitFor();
      for (const key of ['Escape', 'Enter']) {
        const allowed = await systemSearch.evaluate((input, key) =>
          input.dispatchEvent(new KeyboardEvent('keydown', {
            key, isComposing: true, bubbles: true, cancelable: true,
          })), key);
        assert.equal(allowed, key === 'Enter');
        assert.ok(await systemSearch.isVisible());
        assert.equal(await systemSearch.inputValue(), target);
      }
      await systemSearch.press('Enter');
      await page.locator('.exo-title').getByRole('heading', { name: target, exact: true }).waitFor();
      await activate('Find a system');
    }
    await systemSearch.press('Escape');
    await systemSearch.waitFor({ state: 'hidden' });
    assert.ok(await button('Find a system').evaluate((el) => el.matches(':focus')));

    const back = await button('Back to Solar System').boundingBox();
    const point = { x: back.x + back.width / 2, y: back.y + back.height / 2 };
    await activate('Find a system');
    await checkFinderDrag(page, systemSearch, 'TRAPPIST-1');

    // A backdrop tap above the back button should dismiss only the finder.
    assert.ok(await page.evaluate(({ x, y }) =>
      document.elementFromPoint(x, y)?.matches('dialog.exo-overlay'), point,
    ));
    await page.touchscreen.tap(point.x, point.y);
    await systemSearch.waitFor({ state: 'hidden' });
    assert.ok(await page.getByRole('heading', { name: '55 Cnc b', exact: true }).isVisible());
    assert.ok(await button('Find a system').evaluate((el) => el.matches(':focus')));

    await activate('Find a system');
    for (const [query, target] of [
      ['70890', 'Proxima Cen'], ['91772', 'Gl 725 B'],
      ['τ Ceti', 'tau Cet'], ['α Centauri C', 'Proxima Cen'],
      ['HIP 7751', 'p Eridani'], ['β Pic b', 'bet Pic b'],
    ]) {
      await systemSearch.fill(query);
      await page.locator('.exo-result').first().and(button('Travel to ' + target)).waitFor();
    }
    await systemSearch.press('Enter');
    await page.getByRole('heading', { name: 'bet Pic b', exact: true }).waitFor();
    await activate('Find a system');
    await systemSearch.fill('TRAPPIST-1');
    await activate('Travel to TRAPPIST-1');
    await page.locator('.exo-labels span:not([hidden])').first().waitFor();
    await activate('Visit TRAPPIST-1 e');
    await page.getByRole('heading', { name: 'TRAPPIST-1 e', exact: true }).waitFor();
    await activate('Transit');
    const transit = page.getByRole('dialog', { name: 'TRAPPIST-1 e Transit' });
    const position = transit.getByRole('slider', { name: 'Transit position' });
    const height = transit.getByRole('slider', { name: 'Path height' });
    const readings = transit.locator('.transit-value');
    await position.waitFor();
    assert.deepEqual(await readings.allTextContents(), ['0%', '0.501%']);
    await button('Midpoint').tap();
    assert.match(await position.getAttribute('aria-valuetext'), /50% along path, 0.501% of starlight blocked/);
    // Tap before the partial crossings that start halfway along the slider.
    await height.tap({ position: { x: 80, y: 15 } });
    assert.match(await transit.locator('p').textContent(), /just as deep/);
    assert.deepEqual(await readings.allTextContents(), ['0.501%', '0.501%']);
    assert.equal(await transit.locator('[aria-pressed="true"]').count(), 0);
    await activate('Grazing');
    assert.match(await height.getAttribute('aria-valuetext'), /^100% of the star’s radius/);
    assert.match(await transit.locator('p').textContent(), /shallower.*35\.7%/);
    assert.deepEqual(await readings.allTextContents(), ['0.247%', '0.247%']);
    await height.press('ArrowLeft');
    assert.deepEqual(await readings.allTextContents(), ['0.255%', '0.255%']);
    assert.equal(await position.inputValue(), '500');
    await height.press('ArrowRight');
    assert.equal(await button('Grazing').getAttribute('aria-pressed'), 'true');
    await position.press('Home');
    await activate('Play transit');
    await height.press('Home');
    await button('Play transit').waitFor();
    assert.equal(await button('Center').getAttribute('aria-pressed'), 'true');
    await activate('Miss');
    assert.deepEqual(await readings.allTextContents(), ['0%', '0%']);
    await position.press('End');
    await button('Replay transit').waitFor();
    await position.press('Escape');
    await transit.waitFor({ state: 'hidden' });
    assert.ok(await button('Transit').evaluate((el) => el.matches(':focus')));
    assert.equal(await button('Simulation date').textContent(), '01 Jan 2026');
    await activate('Stellar evolution');
    await orbitChoice.waitFor();
    assert.equal(await orbitChoice.inputValue(), 'TRAPPIST-1 e');
    await quantity.selectOption('mass');
    await page.getByText('Constant in this model', { exact: true }).waitFor();
    assert.equal(await page.getByRole('button', { name: /^Maximum mass/ }).count(), 0);
    await activate('Search objects');
    await queryBox.fill('TRAPPIST-1 f');
    await queryBox.press('Enter');
    await page.getByRole('heading', { name: 'TRAPPIST-1 f', exact: true }).waitFor();
    await activate('Find a system');
    await systemSearch.fill('HIP 32349');
    assert.equal(await page.locator('.exo-result').count(), 1);
    await button('Travel to Sirius').waitFor();
    await activate('Multiple stars');
    assert.equal(await page.locator('.exo-result').count(), 1);
    await button('Travel to Sirius').waitFor();
    await systemSearch.fill('Proxima Centauri b');
    assert.equal(await page.locator('.exo-result').count(), 1);
    await button('Travel to Proxima Cen b').waitFor();
    await systemSearch.press('Enter');
    await page.getByRole('heading', { name: 'Proxima Cen b', exact: true }).waitFor();
    await activate('Find a system');
    await activate('Multiple stars');
    await activate('Travel to Kepler-16');
    await page.locator('.mass-center').waitFor();
    await button('Visit Kepler-16 b').waitFor();
    await activate('Binary');
    await button('Focus star Kepler-16 B').waitFor();
    await activate('Preview one orbit');
    const orbitTime = page.getByRole('slider', { name: 'Orbit preview time' });
    const orbitValues = page.locator('.orbit-readings dd');
    await button('Closest').tap();
    await button('Play preview').waitFor();
    assert.deepEqual(await orbitValues.allTextContents(), ['0.1885 AU', '69.77 km/s']);
    assert.equal(await button('Closest').getAttribute('aria-pressed'), 'true');
    assert.match(await orbitTime.getAttribute('aria-valuetext'), /^23\.398 d elapsed.*69\.77 km\/s/);
    await page.setViewportSize({ width: 480, height: 320 });
    const diagram = await page.locator('.relative-orbit').boundingBox();
    assert.ok(diagram.width >= 50 && diagram.y + diagram.height <= 320);
    await activate('Farthest');
    assert.deepEqual(await orbitValues.allTextContents(), ['0.2601 AU', '50.58 km/s']);
    assert.ok(Number(await page.locator('.relative-orbit line').getAttribute('x2')) < 0);
    await page.setViewportSize({ width: 390, height: 844 });
    await orbitTime.press('Home');
    assert.deepEqual(await orbitValues.allTextContents(), ['0.2575 AU', '51.17 km/s']);
    await orbitTime.press('End');
    assert.deepEqual(await orbitValues.allTextContents(), ['0.2575 AU', '51.17 km/s']);
    const checkElapsed = async (elapsed) => {
      assert.equal(await page.locator('.orbit-caption span').textContent(), '+' + elapsed);
      assert.equal(await orbitTime.getAttribute('aria-valuetext'),
        elapsed + ' elapsed, Separation 0.2575 AU, relative speed 51.17 km/s');
    };
    await checkElapsed('41.079 d');
    await orbitTime.press('ArrowLeft');
    await checkElapsed('41.075 d');
    await orbitTime.press('End');
    const advancePreview = async (from) => {
      await activate('Play preview');
      await button('Pause preview').waitFor();
      await page.clock.fastForward(1200);
      await page.waitForFunction((value) =>
        Number(document.querySelector('.orbit-playback input')?.value) > value, from, { polling: 50 });
      const fraction = Number(await orbitTime.inputValue());
      assert.ok(fraction > from && fraction < 1);
      return fraction;
    };
    await page.clock.pauseAt(await page.evaluate(() => Date.now()));
    try {
      await setHidden(true);
      await activate('Play preview');
      await page.clock.fastForward(25000);
      assert.equal(await orbitTime.inputValue(), '0');
      await button('Play preview').waitFor();
      await setHidden(false);
      const paused = await advancePreview(0);
      const reading = await orbitTime.getAttribute('aria-valuetext');
      await setHidden(true);
      await button('Play preview').waitFor();
      await page.clock.fastForward(25000);
      await setHidden(false);
      await page.clock.fastForward(25000);
      assert.equal(Number(await orbitTime.inputValue()), paused);
      assert.equal(await orbitTime.getAttribute('aria-valuetext'), reading);
      await advancePreview(paused);
      await activate('Exit orbit preview');
      assert.ok(await button('Preview one orbit').evaluate((el) => el.matches(':focus')));
      assert.equal(await button('Simulation date').textContent(), '01 Jan 2026');
      // The preview's visibility listener must not pause ordinary playback after exit.
      await activate('Mutual gravity');
      await page.locator('.gravity-status', { hasText: '3 masses' }).waitFor();
      await button('Pause').waitFor();
      await setHidden(true);
      await page.clock.fastForward(100);
      assert.ok(await button('Pause').isVisible());
    } finally {
      await setHidden(false);
      await page.clock.resume();
    }
    await activate('Pause');
    assert.equal(await button('Mutual gravity').getAttribute('aria-pressed'), 'true');
    await activate('Simulation date');
    await page.getByRole('slider', { name: 'Time of day' }).press('End');
    await activate('Go to date');
    await page.locator('.exo-time', { hasText: '23:59:59 TDB' }).waitFor();
    assert.equal(await button('Mutual gravity').getAttribute('aria-pressed'), 'true');
    await activate('Back to Solar System');
    assert.equal(await page.locator('.exo-labels').count(), 0);
    assert.equal(await page.locator('.date-button span').textContent(), '01 Jan 2026');
  },
);
