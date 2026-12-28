import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Vector3 } from 'three';
import { approachCalendar, closestApproaches, distanceKm, planetDisk } from '../src/engine/approaches.ts';
import { dayOf, isoDay, MAX_DAY, MIN_DAY, PlanetCalendar, yearAt } from '../src/engine/calendar.ts';
import { PlanetPaths } from '../src/engine/planetPaths.ts';
import { AU_KM, SOLAR_DATA } from '../src/engine/solarData.ts';

const calendar = new PlanetCalendar(readFileSync(new URL('../src/engine/planetEpochs.bin', import.meta.url)));
const paths = new PlanetPaths(calendar);

test('the sunlit limb faces the projected Sun with ecliptic north up and east left', () => {
  // Earth looks along +X. In the Y-up scene, north is +Y and east is −Z.
  const target = new Vector3(1, 0, 0);
  for (const [direction, fraction, angle] of [
    [[1, 0, 0], 0],
    [[-1, 0, 0], 1],
    [[0, 1, 0], 0.5, -Math.PI / 2],
    [[0, -1, 0], 0.5, Math.PI / 2],
    [[0, 0, 1], 0.5, 0],
    [[0, 0, -1], 0.5, Math.PI],
    [[1, 1, 1], (1 - 1 / Math.sqrt(3)) / 2, -Math.PI / 4],
  ]) {
    const sun = target.clone().add(new Vector3(...direction));
    const sky = { positionAt: (index) => [sun, target, null, new Vector3()][index].clone() };
    const disk = planetDisk(sky, 1, 0);
    assert.ok(Math.abs(disk.illuminated - fraction) < 1e-12);
    if (angle !== undefined) assert.ok(Math.cos(disk.angle - angle) > 1 - 1e-12);
  }
});

test('Venus grows into a thin crescent while Mars looks nearly full at its close pass', () => {
  const venus = closestApproaches(paths, 2026).find((p) => p.index === 2);
  const day = Math.round(venus.day * 1440) / 1440;
  const before = planetDisk(paths, 2, day - 30);
  const closest = planetDisk(paths, 2, day);
  const after = planetDisk(paths, 2, day + 30);
  assert.equal(before.arcseconds.toFixed(1), '43.6');
  assert.equal((100 * before.illuminated).toFixed(1), '20.3');
  assert.equal(closest.arcseconds.toFixed(1), '61.2');
  assert.equal((100 * closest.illuminated).toFixed(1), '0.6');
  assert.ok(Math.cos(before.angle) > 0.98 && Math.cos(after.angle) < -0.98);
  const mars = planetDisk(paths, 4, dayOf('2003-08-27') + (9 * 60 + 52) / 1440);
  assert.equal(mars.arcseconds.toFixed(1), '25.1');
  assert.equal((100 * mars.illuminated).toFixed(1), '99.8');
});

test('angular widths use the whole mean diameter at the plotted distance, including calendar limits', () => {
  for (const day of [MIN_DAY, 0, MAX_DAY]) {
    for (const index of [1, 2, 4, 5, 6, 7, 8]) {
      const disk = planetDisk(paths, index, day);
      assert.equal(disk.km, distanceKm(paths, index, day));
      const halfAngle = disk.arcseconds * Math.PI / (2 * 180 * 3600);
      assert.ok(Math.abs(disk.km * Math.sin(halfAngle) - SOLAR_DATA[index].radiusKm) < 1e-8);
      assert.ok(disk.illuminated >= 0 && disk.illuminated <= 1 && Number.isFinite(disk.angle));
    }
  }
  for (const index of [0, 3, 9, NaN]) assert.throws(() => planetDisk(paths, index, 0), RangeError);
  for (const day of [MIN_DAY - 1, MAX_DAY + 1, NaN]) assert.throws(() => planetDisk(paths, 2, day), RangeError);
});

test('distances use all three axes, Earth as origin and kilometers at the reference epoch', () => {
  const earth = SOLAR_DATA[3].position;
  for (const index of [1, 2, 4, 5, 6, 7, 8]) {
    const delta = SOLAR_DATA[index].position.map((value, i) => value - earth[i]);
    assert.ok(Math.abs(distanceKm(paths, index, 0) - AU_KM * Math.hypot(...delta)) < 1);
  }
});

test('passes are chronological local minima, including repeated Mercury passes and years without Mars', () => {
  const events = closestApproaches(paths, 2026);
  assert.deepEqual(events.map((event) => event.index), [5, 1, 1, 8, 6, 2, 1, 7]);
  for (const [i, { index, day, km }] of events.entries()) {
    if (i) assert.ok(day > events[i - 1].day);
    assert.equal(km, distanceKm(paths, index, day));
    for (const offset of [-1 / 24, 1 / 24]) assert.ok(km < distanceKm(paths, index, day + offset));
  }
  const venus = events.find((event) => event.index === 2);
  assert.equal(isoDay(venus.day), '2026-10-25');
  assert.ok(Math.abs(venus.km - 40_810_000) < 1000);
  const mars = closestApproaches(paths, 2003).find((event) => event.index === 4);
  assert.equal(isoDay(mars.day), '2003-08-27');
  assert.ok(Math.abs(mars.km - 55_758_000) < 1000);
});

test('the refined TDB instant determines the year across midnight and calendar boundaries', () => {
  for (const [year, index, date] of [[2003, 6, '2003-12-31'], [2030, 1, '2030-01-01']]) {
    const passes = [year - 1, year, year + 1].flatMap((y) => closestApproaches(paths, y));
    const matches = passes.filter((p) => p.index === index && isoDay(p.day) === date);
    assert.equal(matches.length, 1);
    assert.ok(closestApproaches(paths, year).some((p) => p.day === matches[0].day));
    assert.ok(matches[0].day > dayOf(date));
  }
  for (const year of [1850, 2149]) {
    const events = closestApproaches(paths, year);
    assert.equal(events.length, 8);
    assert.ok(events.every(({ day }) => yearAt(day) === year));
  }
  for (const year of [1849, 2150, 2024.5, NaN]) assert.deepEqual(closestApproaches(paths, year), []);
  for (const day of [MIN_DAY - 1, MAX_DAY + 1, NaN]) {
    assert.throws(() => distanceKm(paths, 1, day), RangeError);
  }
});

test('a planet can return in the same year or skip two entire years between passes', () => {
  const { inYear, adjacent } = approachCalendar(paths);
  const mercury = inYear(2026).filter((pass) => pass.index === 1);
  assert.equal(mercury.length, 3);
  assert.equal(adjacent(mercury[1], -1), mercury[0]);
  assert.equal(adjacent(mercury[1], 1), mercury[2]);
  const mars = inYear(2007).find((pass) => pass.index === 4);
  const next = adjacent(mars, 1);
  assert.equal(isoDay(next.day), '2010-01-27');
  assert.equal(next.index, 4);
  assert.equal(adjacent(next, -1), mars);
});

test('pass navigation stops at the first and last encounter of each planet', () => {
  const { inYear, adjacent } = approachCalendar(paths);
  for (const index of [1, 2, 4, 5, 6, 7, 8]) {
    const first = inYear(index === 4 ? 1852 : 1850).find((pass) => pass.index === index);
    const last = inYear(index === 4 ? 2148 : 2149).filter((pass) => pass.index === index).at(-1);
    assert.equal(adjacent(first, -1), undefined);
    assert.equal(adjacent(last, 1), undefined);
    assert.equal(adjacent(adjacent(first, 1), -1), first);
    assert.equal(adjacent(adjacent(last, -1), 1), last);
  }
});
