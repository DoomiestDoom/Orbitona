import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { SOLAR_DATA } from '../src/engine/solarData.ts';
import { formatSpinTime, solarRotationInfo } from '../src/engine/solarRotation.ts';
import { searchSizes } from '../src/engine/sizeComparison.ts';
import {
  closestPeriods, formatPeriodDifference, formatSpinPeriod,
  formatSpinAngle, formatSpinElapsed, formatSpinSpeed, spinLayout, spinPair, spinParallel, spinPose,
} from '../src/engine/spinComparison.ts';

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, a + ' ≠ ' + b);

test('closest periods rank the current spin matches without changing the Solar System order', () => {
  const bodies = searchSizes('', 'solar');
  for (const { index } of bodies) {
    const results = closestPeriods(bodies, index);
    assert.equal(results.length, 9);
    assert.ok(results.every((body) => body.index !== index));
    const distances = results.map((body) =>
      Math.abs(solarRotationInfo(body.index).periodHours - solarRotationInfo(index).periodHours));
    assert.deepEqual(distances, distances.toSorted((a, b) => a - b));
  }
  assert.deepEqual(bodies.map((body) => body.index), [...SOLAR_DATA.keys()]);
  assert.deepEqual(closestPeriods(searchSizes('Terra', 'solar'), 3), []);
  assert.deepEqual(closestPeriods(searchSizes('m', 'solar'), 3).map((body) => body.name), ['Mars', 'Moon', 'Mercury']);
  assert.equal(closestPeriods(bodies, 8)[0].name, 'Uranus');
});

test('spin differences use unrounded sidereal periods and distinguish shorter from longer turns', () => {
  assert.equal(formatSpinPeriod(3), '23.93 h');
  assert.equal(formatSpinPeriod(2), '243.02 d');
  assert.equal(formatPeriodDifference(4, 3), '41 min longer');
  assert.equal(formatPeriodDifference(3, 4), '41 min shorter');
  assert.equal(formatPeriodDifference(6, 5), '44 min longer');
  assert.equal(formatPeriodDifference(8, 7), '1.27 h shorter');
  assert.equal(formatPeriodDifference(2, 3), '242.02 d longer');
  assert.equal(formatPeriodDifference(5, 5), 'Same period');
});

test('both bodies share one clock until the faster finishes one sidereal turn', () => {
  for (const a of SOLAR_DATA.keys()) {
    for (const b of SOLAR_DATA.keys()) {
      if (a === b) continue;
      const pair = spinPair(a, b);
      assert.deepEqual(pair, spinPair(b, a));
      const { first, second, duration } = pair;
      close(spinPose(first, duration).degrees, 360);
      const other = spinPose(second, duration).degrees;
      assert.ok(other > 0 && other < 360);
      close(spinPose(second, duration / 2).degrees, other / 2);
    }
  }
  const { duration } = spinPair(3, 5);
  assert.equal(formatSpinTime(duration), '9.92 h');
  assert.equal(spinPose(3, duration).degrees.toFixed(2), '149.28');
  assert.equal(formatSpinTime(solarRotationInfo(3).periodHours), '23.93 h');
  assert.equal(formatSpinTime(solarRotationInfo(2).periodHours), '243.02 days');
  assert.equal(formatSpinTime(12, spinPair(1, 2).duration), '0.50 days');
});

test('elapsed spin time distinguishes every slider step for every pair', () => {
  assert.equal(formatSpinElapsed(0, 9.99), '0.000 h');
  assert.equal(formatSpinElapsed(0, 10), '0.00 h');
  assert.equal(formatSpinElapsed(12, spinPair(1, 2).duration), '0.50 days');
  for (const a of SOLAR_DATA.keys()) {
    for (let b = a + 1; b < SOLAR_DATA.length; b++) {
      const { duration } = spinPair(a, b);
      const labels = new Set();
      for (let step = 0; step <= 1000; step++) {
        labels.add(formatSpinElapsed(duration * (step / 1000), duration));
      }
      assert.equal(labels.size, 1001, SOLAR_DATA[a].name + ' and ' + SOLAR_DATA[b].name);
    }
  }
});

test('the slower spin angle distinguishes every slider step for every pair', () => {
  assert.equal(formatSpinAngle(0.0006, 0.99), '0.0006°');
  assert.equal(formatSpinAngle(0.001, 1), '0.001°');
  assert.equal(formatSpinAngle(0, 9.99), '0.000°');
  assert.equal(formatSpinAngle(0, 10), '0.00°');
  for (const a of SOLAR_DATA.keys()) {
    for (let b = a + 1; b < SOLAR_DATA.length; b++) {
      const { second, duration } = spinPair(a, b);
      const span = spinPose(second, duration).degrees;
      const labels = new Set();
      for (let step = 0; step <= 1000; step++) {
        const pose = spinPose(second, duration * (step / 1000));
        labels.add(formatSpinAngle(pose.degrees, span));
      }
      assert.equal(labels.size, 1001, SOLAR_DATA[a].name + ' and ' + SOLAR_DATA[b].name);
    }
  }
});

test('latitude changes distance traveled per turn, with stationary poles and symmetric hemispheres', () => {
  for (const [index, body] of SOLAR_DATA.entries()) {
    const equator = spinParallel(index, 0);
    const circumference = 2 * Math.PI * body.radiusKm;
    const hours = solarRotationInfo(index).periodHours;
    close(equator.kmh * hours, circumference);
    close(spinParallel(index, 60).kmh, equator.kmh / 2);
    for (let latitude = 1; latitude <= 90; latitude++) {
      const north = spinParallel(index, latitude);
      const south = spinParallel(index, -latitude);
      assert.equal(north.kmh, south.kmh);
      assert.equal(north.y, -south.y);
      assert.ok(north.kmh < spinParallel(index, latitude - 1).kmh);
      close(north.radius ** 2 + north.y ** 2, 1);
      close(north.kmh * hours, circumference * north.radius);
      assert.equal(formatSpinSpeed(north.kmh) === '0 km/h', latitude === 90);
    }
    assert.equal(spinParallel(index, -90).radius, 0);
    assert.equal(spinParallel(index, 90).kmh, 0);
  }
  assert.equal(formatSpinSpeed(spinParallel(2, 89).kmh), '0.11 km/h');
  assert.equal(formatSpinSpeed(spinParallel(3, 0).kmh), '1,672 km/h');
  assert.equal(formatSpinSpeed(spinParallel(3, -60).kmh), '836 km/h');
});

test('latitude markers and spin arrows match the 3D orientation, including retrograde worlds', () => {
  const x = new Vector3(1, 0, 0);
  const y = new Vector3(0, 1, 0);
  const z = new Vector3(0, 0, 1);
  for (const index of SOLAR_DATA.keys()) {
    const retrograde = index === 2 || index === 7;
    for (const fraction of [0, 0.125, 0.25, 0.5, 0.8, 1]) {
      const pose = spinPose(index, solarRotationInfo(index).periodHours * fraction);
      const tilt = pose.tiltDegrees * Math.PI / 180;
      const pole = y.clone().multiplyScalar(retrograde ? -1 : 1).applyAxisAngle(z, pose.roll);
      close(pole.angleTo(y), tilt);
      assert.equal(pole.y < 0, retrograde);
      for (const latitude of [-90, -60, -17, 0, 45, 89, 90]) {
        const point = z.clone().applyAxisAngle(x, -latitude * Math.PI / 180)
          .applyAxisAngle(y, pose.phase).applyAxisAngle(z, pose.roll);
        const parallel = spinParallel(index, latitude);
        const marker = new Vector3(pose.marker * parallel.radius, -parallel.y, 0).applyAxisAngle(z, -tilt);
        close(point.x, marker.x);
        close(point.y, marker.y);
        if (Math.abs(point.z) > 1e-9) assert.equal(pose.behind, point.z < 0);
      }
    }
  }
});

test('equal-size disks, axis arrows and labels fit both comparison orientations', () => {
  for (const [w, h] of [[830, 380], [350, 425], [248, 127], [280, 280], [158, 142]]) {
    const { disks: [a, b], vertical } = spinLayout(w, h);
    assert.equal(a.radius, b.radius);
    const extent = 1.17 * a.radius;
    assert.ok(a.x - extent >= 0 && a.y - extent >= 0);
    assert.ok(b.x + extent <= w && b.y + extent + 18 <= h);
    assert.ok(vertical ? b.y - a.y > 2 * extent + 18 : b.x - a.x > 2 * extent);
  }
});
