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

  // The balls share a clock. Half the fall time leaves ¾ of the height.
  const current = drop.locator('button[aria-current="time"]');
  for (const [label, elapsed, expected] of [
    ['Half time on Earth', '0.714 s', ['7.50 m', '7.01 m/s', '9.59 m', '1.16 m/s']],
    ['Half height on Earth', '1.009 s', ['5.00 m', '9.91 m/s', '9.17 m', '1.64 m/s']],
    ['Half time on the Moon', '1.755 s', ['1.43 s', '14.01 m/s', '7.50 m', '2.85 m/s']],
    ['Half height on the Moon', '2.481 s', ['1.43 s', '14.01 m/s', '5.00 m', '4.03 m/s']],
  ]) {
    const name = label + ', jump to ' + elapsed;
    if (label.includes('Earth')) await button(name).tap();
    else await activate(name);
    await checkClock(elapsed, '3.509 s');
    assert.equal(await current.count(), 1);
    assert.equal(await button(name).getAttribute('aria-current'), 'time');
    assert.deepEqual(await readings.allTextContents(), expected);
  }
  const [landed, halfway] = await ballHeights();
  assert.ok(Math.abs(landed) < 0.01 && Math.abs(halfway - 0.5) < 0.01);
  assert.match(await drop.getByRole('status').textContent(), /On the Moon.*5 m in 2\.481 s, then 5 m in 1\.028 s/);
  await clock.press('ArrowRight');
  assert.equal(await current.count(), 0);

  await activate('Toss');
  assert.equal(await drop.getByRole('button', { name: /^Half / }).count(), 0);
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

  // Both half times round to 1.16 s at hundredth precision.
  await height.selectOption('10');
  await button('Half time on Mercury, jump to 1.162 s').waitFor();
  await button('Half time on Mars, jump to 1.158 s').waitFor();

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
  'offline gravity drop and toss from Earth inspection',
  async ({ page, button, activate, count }) => {
    await button('Skip tour').tap();
    await count(10);
    await activate('Reset system');
    await page.getByText('01 Jan 2026', { exact: true }).waitFor();
    await activate('Inner planets');
    await activate('Inspect Earth');
    await page.getByText('6,371 km', { exact: true }).waitFor();
    await page.getByText('0.98333 AU', { exact: true }).waitFor();
    await checkGravityDrop(page, button, activate);
    await activate('Close panel');
  },
);
