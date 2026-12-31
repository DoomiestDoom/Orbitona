import assert from 'node:assert/strict';
import { offlineTest } from './offline.mjs';

async function checkOrbitDrop(page, activate, count) {
  await page.keyboard.press('2');
  const drop = page.getByRole('group', { name: 'Orbit drop preview' });
  const ring = page.locator('.drop-ring');
  const arrows = page.locator('.drop-arrows');
  await page.mouse.move(207, 422);
  await page.mouse.down();
  await drop.getByText('Contact · Sun').waitFor();
  assert.equal(await ring.getAttribute('d'), '');
  // Clear of the Sun, but inside the previous minimum ring radius.
  await page.mouse.move(219, 422);
  await drop.getByText('Radius 4.993').waitFor();
  assert.ok((await ring.getAttribute('d')).startsWith('M219.00,422.00'));
  await page.mouse.move(265, 422);
  await drop.getByText('Orbit ≈ 8.07 s').waitFor();
  assert.match(await drop.textContent(), /Prograde · Sun.*Speed 29\.84/);
  const forward = await arrows.getAttribute('d');
  assert.ok(forward.startsWith('M'));
  await page.keyboard.down('Shift');
  await drop.getByText('Retrograde · Sun').waitFor();
  assert.notEqual(await arrows.getAttribute('d'), forward);
  await page.mouse.up();
  await page.keyboard.up('Shift');
  await count(2);
  await drop.waitFor({ state: 'hidden' });
  assert.ok(await page.locator('.drop-guide').isHidden());
  // The newest planet starts a fresh attempt immediately, even while paused.
  const mission = page.locator('.mission');
  const progress = mission.getByRole('progressbar', { name: 'Orbit around the Sun' });
  await mission.getByText('Aurelia').waitFor();
  assert.equal(await progress.getAttribute('aria-valuetext'), '0 of 360 degrees');
  await page.touchscreen.tap(125, 422);
  await mission.getByText('Kepler').waitFor();
  await activate('Rewind one checkpoint');
  await mission.getByText('Aurelia').waitFor();
  await activate('Rewind one checkpoint');
  await count(1);
  await mission.getByText('Launch a planet').waitFor();
  await activate('Settings');
  await page.getByRole('slider', { name: 'Gravity' }).press('Home');
  await activate('Close panel');
  await page.mouse.move(265, 422);
  await page.mouse.down();
  await drop.getByText('Gravity off · Sun').waitFor();
  assert.equal(await ring.getAttribute('d'), '');
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await drop.waitFor({ state: 'hidden' });
  await count(1);
  await activate('Reset system');
}

async function checkBeltPreview(page, activate, count) {
  await page.keyboard.press('5');
  await page.mouse.move(195, 422);
  await page.mouse.down();
  const belt = page.getByRole('group', { name: 'Asteroid belt preview' });
  await belt.getByText('Center · Sun').waitFor();
  assert.match(await belt.textContent(), /26 asteroids.*Prograde.*6\.2–7\.8 units/);
  const band = page.locator('.belt-band');
  const initial = await band.boundingBox();
  await page.mouse.move(265, 422);
  await page.waitForFunction((width) =>
    document.querySelector('.belt-band').getBoundingClientRect().width > width * 2, initial.width);
  const arrows = page.locator('.belt-arrows');
  const forward = await arrows.getAttribute('d');
  assert.ok(forward.startsWith('M'));
  const positions = () => page.locator('.belt-dot:visible').evaluateAll((dots) =>
    dots.map((dot) => dot.getAttribute('transform')));
  const before = await positions();
  assert.equal(before.length, 26);
  await page.keyboard.down('Shift');
  await belt.getByText('Retrograde').waitFor();
  assert.notEqual(await arrows.getAttribute('d'), forward);
  assert.deepEqual(await positions(), before);
  await count(1);
  await page.mouse.up();
  await page.keyboard.up('Shift');
  await count(27);
  await belt.waitFor({ state: 'hidden' });
  assert.ok(await page.locator('.belt-guide').isHidden());
  await activate('Rewind one checkpoint');
  await count(1);
  await page.keyboard.press('1');
}

offlineTest(
  'offline galaxy collision, orbit challenge, screensaver and persistence',
  async ({ page, button, activate, count }) => {
    await button('Skip tour').tap();
    await count(10);
    await button('Play').waitFor();
    await activate('Solar System');
    await page.locator('.scenes .choice').filter({ hasText: 'Galaxy Collision' }).press('Enter');
    await count(2);
    assert.equal(await page.locator('.body-labels button:visible').count(), 0);
    // Tap the upper nucleus in the initial portrait framing, before changing the viewport.
    await page.touchscreen.tap(145, 338);
    await page.locator('.inspect').getByText('Approaching').waitFor();
    await activate('Focus camera');
    await activate('Close panel');
    const disks = page.getByRole('navigation', { name: 'Galaxy Collision disks' });
    const activeDisk = (name) => disks.getByRole('button', { name, pressed: true }).waitFor();
    await activeDisk('Starlight');
    await button('Origins').tap();
    await activeDisk('Origins');
    assert.deepEqual(await disks.locator('.disk-counts [data-disk]').allTextContents(), [
      'A 0 / 2,048', 'B 0 / 2,048',
    ]);
    await activate('Disk A');
    await activeDisk('Disk A');
    // The portrait camera toolbar must leave the disk controls reachable.
    await page.setViewportSize({ width: 320, height: 320 });
    await button('Disk B').tap();
    await activeDisk('Disk B');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForFunction(() => document.querySelector('.canvas-host canvas').clientHeight === 844);
    await activate('Reset system');
    await activeDisk('Starlight');
    await activate('Rewind one checkpoint');
    await activeDisk('Disk B');
    await activate('Starlight');
    await disks.locator('.disk-counts').waitFor({ state: 'hidden' });
    await activate('Galaxy Collision');
    await page.locator('.scenes .choice').filter({ hasText: 'Orbit Challenge' }).press('Enter');
    await count(1);
    await checkOrbitDrop(page, activate, count);
    await checkBeltPreview(page, activate, count);
    // Chrome can synthesize a click over a button revealed by the wake tap.
    const wake = page.locator('.wake-controls');
    const play = await button('Play').boundingBox();
    await page.evaluate(() => {
      window.testingIdle = true;
    });
    // The tour uses the existing renderer even in the offline build. It
    // must not edit the sandbox or pass the waking gesture to its tools.
    const info = page.locator('.tour-caption');
    await activate('Settings');
    await page.getByRole('slider', { name: 'Gravity' }).waitFor();
    await activate('Preferences');
    await page.getByRole('switch', { name: 'Sound effects' }).waitFor();
    const emptyFavorites = page.getByRole('option', { name: 'Favorites · 0' });
    assert.ok(await emptyFavorites.evaluate((option) => option.disabled));
    assert.equal(await button('Screensaver off').getAttribute('aria-pressed'), 'true');
    await activate('Start now');
    await info.waitFor();
    const first = await info.locator('h1').textContent();
    assert.ok(first && (await info.locator('.tour-fact').textContent()).length > 12);
    assert.equal(await page.locator('canvas:not(.hdr-output)').count(), 1);
    assert.ok(await page.locator('.hud').isHidden());
    await page.touchscreen.tap(265, 422);
    await count(1);
    await activate('Start screensaver');
    await info.waitFor();
    assert.notEqual(await info.locator('h1').textContent(), first);
    await page.keyboard.press('Space');
    await button('Play').waitFor();
    await page.clock.pauseAt(await page.evaluate(() => Date.now()));
    try {
      // Let any frame already running when the clock paused finish before
      // the pointer move starts the 15-second countdown.
      await page.clock.fastForward(1000);
      await page.evaluate(() => document.activeElement?.blur());
      await page.mouse.move(195, 422);
      await page.clock.fastForward(14_999);
      assert.equal(await wake.count(), 0);
      assert.ok(await button('Play').isVisible());
      await page.clock.fastForward(1);
      await wake.waitFor();
    } finally {
      await page.clock.resume();
    }
    await page.touchscreen.tap(play.x + play.width / 2, play.y + play.height / 2);
    await button('Play').waitFor();
    // A wake tap must never activate the selected sandbox tool.
    await wake.waitFor();
    assert.ok(await page.locator('.hud').isHidden());
    await page.touchscreen.tap(265, 422);
    await count(1);
    assert.equal(await wake.count(), 0);
    await page.touchscreen.tap(265, 422);
    await count(2);
    await page.evaluate(() => {
      window.testingIdle = false;
    });
    await activate('Rewind one checkpoint');
    await count(1);
    // Hold for a circular launch, then change the forecast without spawning.
    // Use the actual projected target for the orbit we fly and save below.
    await page.mouse.move(265, 422);
    await page.mouse.down();
    const launch = page.getByRole('group', { name: 'Launch preview' });
    const forecast = (name) => launch.getByText(name, { exact: true }).waitFor();
    await forecast('Circular orbit');
    await forecast('Relative to Sun');
    await forecast('Circular 29.84');
    await forecast('Escape 42.2');
    const targets = page.locator('.launch-target:visible');
    assert.equal(await targets.count(), 2);
    const target = await targets.last().boundingBox();
    const ring = await page.locator('.escape-ring').boundingBox();
    assert.ok(ring.y < target.y && target.y < 422);
    await page.mouse.move(224, 422);
    await forecast('Collision course');
    await page.mouse.move(259, 333);
    await forecast('Escape trajectory');
    await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2);
    await forecast('Circular orbit');
    await count(1);
    await page.mouse.up();
    await count(2);
    await launch.waitFor({ state: 'hidden' });
    assert.ok(await page.locator('.launch-guide').isHidden());
    const mission = page.locator('.mission');
    await mission.getByText('Near circular').waitFor();
    await activate('Playback speed');
    await page.locator('.speeds .choice').last().press('Enter');
    await mission.getByText('Orbit complete').waitFor();
    assert.equal(await mission.getByRole('progressbar').getAttribute('aria-valuenow'), '360');
    const lap = await mission.locator('b').textContent();
    assert.ok(Math.abs(parseFloat(lap) - 8.07) < 0.1, lap);
    await activate('Pause');
    await activate('Save and load');
    await activate('Save snapshot');
    await page.locator('.saved .choice').waitFor();
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.clock.setFixedTime(new Date('2030-06-15T10:20:30Z'));
    await page.reload();
    await count(10);
    await button('Pause').waitFor();
    assert.equal(await page.locator('.date-button span').textContent(), '15 Jun 2030');
    assert.equal(await button('Playback speed').textContent(), 'Real time');
    const launchClock = await page.locator('.date-button time').textContent();
    await page.waitForFunction(
      (t) => document.querySelector('.date-button time').textContent !== t,
      launchClock,
    );
    await activate('Save and load');
    await page.locator('.saved .choice').press('Enter');
    await count(2);
    await button('Try again').waitFor();
    assert.equal(await mission.locator('b').textContent(), lap);
    await activate('Share');
    await page.waitForFunction(() => document.querySelector('[aria-label="Simulation link"]')?.value);
    const code = await page.getByLabel('Simulation link').inputValue();
    assert.ok(code.startsWith('#orbitona='));
    await activate('Close panel');
    await activate('Reset system');
    await count(1);
    await activate('Save and load');
    await page.locator('summary').press('Enter');
    // Also accept a full URL from the previous release.
    await page
      .getByLabel('Snapshot code')
      .fill('https://example.test/' + code.replace('#orbitona=', '#orbita='));
    await activate('Open snapshot');
    await count(2);
    await button('Play').waitFor();
    assert.equal(await mission.locator('b').textContent(), lap);
    // In Explore the portrait camera toolbar normally moves to the center.
    // A square screen needs it to stay beside the dial and its retry button.
    await page.keyboard.press('3');
    await page.setViewportSize({ width: 320, height: 320 });
    await page.waitForFunction(() => document.querySelector('.canvas-host canvas').clientHeight === 320);
    const dial = await mission.boundingBox();
    assert.ok(dial.x + dial.width <= (await page.locator('.zoom').boundingBox()).x);
    await button('Try again').tap();
    await count(1);
    await page.setViewportSize({ width: 390, height: 844 });
    // Starting a fresh tour gives us a featured subject with an explorer.
    // Moving the mouse towards its caption must leave the name tappable.
    await page.evaluate(() => localStorage.removeItem('orbitona.tour.v1'));
    await page.reload();
    await count(10);
    await activate('Start screensaver');
    const name = page.locator('.tour-info:not([inert]) .tour-explore');
    await name.waitFor();
    const subject = await name.textContent();
    // Swipe on the name itself. Its synthetic click must not open the
    // explorer. A swipe back on the background must not wake the sandbox.
    const touch = await page.context().newCDPSession(page);
    const swipe = async (x, y, dx) => {
      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx, y }] });
      await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    const label = await name.boundingBox();
    await swipe(label.x + label.width - 12, label.y + label.height / 2, -80);
    await page.waitForFunction((first) => {
      const current = document.querySelector('.tour-info:not([inert]) .tour-explore');
      return current && current.textContent !== first;
    }, subject);
    await swipe(90, 370, 160);
    await name.filter({ hasText: subject }).waitFor();
    assert.equal(await name.textContent(), subject);
    await touch.detach();
    await name.hover();
    await name.tap();
    await info.waitFor({ state: 'detached' });
    await page.getByRole('heading', { name: subject, exact: true }).waitFor();
  },
);
