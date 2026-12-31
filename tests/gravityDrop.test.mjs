import assert from 'node:assert/strict';
import test from 'node:test';
import { fall, fallStops, toss, worlds } from '../src/engine/gravityDrop.ts';

test('solid worlds use individual body gravity at their mean radii in m/s²', () => {
  assert.deepEqual(worlds.map(({ name, gravity }) => [name, gravity.toFixed(7)]), [
    ['Mercury', '3.7024167'],
    ['Venus', '8.8700328'],
    ['Earth', '9.8202244'],
    ['Moon', '1.6242189'],
    ['Mars', '3.7278662'],
    ['Io', '1.7963316'],
    ['Europa', '1.3146901'],
    ['Ganymede', '1.4282143'],
    ['Callisto', '1.2357736'],
    ['Enceladus', '0.1134519'],
    ['Titan', '1.3542933'],
    ['Triton', '0.7808005'],
    ['Pluto', '0.6156453'],
    ['Charon', '0.2889181'],
  ]);
});

test('release starts at rest and half the flight time covers one quarter of the drop', () => {
  const start = { duration: 2, height: 20, speed: 0, landed: false };
  assert.deepEqual(fall(10, 20, -5), start);
  assert.deepEqual(fall(10, 20, 0), start);
  assert.deepEqual(fall(10, 20, 1), { duration: 2, height: 15, speed: 10, landed: false });
});

test('half time and half height land on the marked levels for every world and release height', () => {
  for (const { gravity } of worlds) {
    for (const height of [1, 2, 10, 50, 100]) {
      const { duration } = fall(gravity, height, 0);
      const stops = fallStops(duration);
      assert.equal(stops[0].time, duration / 2);
      assert.deepEqual(stops.map((s) => s.fallen), [0.25, 0.5]);
      for (const { time, fallen } of stops) {
        const sample = fall(gravity, height, time);
        assert.ok(Math.abs(sample.height - height * (1 - fallen)) < 1e-12);
      }
    }
  }
});

test('contact freezes altitude and impact speed on each world independently', () => {
  for (const { gravity } of worlds) {
    const { duration } = fall(gravity, 10, 0);
    const impact = fall(gravity, 10, duration);
    assert.equal(impact.landed, true);
    assert.equal(impact.height, 0);
    assert.ok(Math.abs(impact.speed - Math.sqrt(20 * gravity)) < 1e-12);
    assert.deepEqual(fall(gravity, 10, duration + 100), impact);
  }
  const earth = fall(worlds[2].gravity, 10, 2);
  const moon = fall(worlds[3].gravity, 10, 2);
  assert.equal(earth.duration.toFixed(2), '1.43');
  assert.equal(moon.duration.toFixed(2), '3.51');
  assert.ok(earth.landed && !moon.landed);
  assert.equal(moon.height.toFixed(2), '6.75');
});

test('a vertical toss rises and falls symmetrically around its peak', () => {
  const ascent = toss(2, 4, 1);
  assert.deepEqual(ascent, {
    peakTime: 2, peakHeight: 4, duration: 4, height: 3, speed: 2, landed: false,
  });
  assert.deepEqual(toss(2, 4, 3), ascent);
  assert.deepEqual(toss(2, 4, 2), { ...ascent, height: 4, speed: 0 });
});

test('every toss starts and lands at ground level with the same speed', () => {
  for (const { gravity } of worlds) {
    for (const speed of [1, 2, 3, 4]) {
      const start = toss(gravity, speed, 0);
      const { peakTime, peakHeight, duration } = start;
      assert.equal(start.height, 0);
      assert.equal(start.speed, speed);
      assert.equal(start.landed, false);
      assert.deepEqual(toss(gravity, speed, -1), start);
      assert.deepEqual(toss(gravity, speed, peakTime), { ...start, height: peakHeight, speed: 0 });
      assert.deepEqual(toss(gravity, speed, duration), { ...start, landed: true });
      assert.deepEqual(toss(gravity, speed, duration + 1), { ...start, landed: true });

      // Check against the constant-acceleration equations on both legs.
      for (const time of [duration / 3, 2 * duration / 3]) {
        const sample = toss(gravity, speed, time);
        assert.ok(Math.abs(sample.height - (speed * time - gravity * time ** 2 / 2)) < 1e-12);
        assert.ok(Math.abs(sample.speed - Math.abs(speed - gravity * time)) < 1e-12);
      }
    }
  }
});
