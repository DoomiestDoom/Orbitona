import assert from 'node:assert/strict';
import test from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { discoveryPhase, flyby, postcardTimes } from '../src/engine/tourCamera.ts';
import { postcardUrl, readPostcard } from '../src/engine/postcardShare.ts';
import { discoveries, discoveryIds, getTourCatalog, tourDestination } from '../src/engine/tourCatalog.ts';
import { favoriteIds, galleryStops, previewPosition, searchFlybys } from '../src/engine/discoveryGallery.ts';

test('the daily pick changes at local midnight, including across clock changes', () => {
  const pick = (day) => discoveries(new Date(2026, 11, day))[0].id;
  assert.equal(pick(18), discoveries(new Date(2026, 11, 19)).at(-1).id);
  assert.equal(pick(19), 'solar/Saturn');
  assert.equal(pick(20), discoveries(new Date(2026, 11, 19))[1].id);
  for (const [month, day] of [[2, 8], [10, 1], [11, 31]]) {
    const start = discoveries(new Date(2026, month, day));
    assert.equal(discoveries(new Date(2026, month, day, 23, 59, 59))[0], start[0]);
    assert.equal(discoveries(new Date(2026, month, day + 1))[0], start[1]);
  }
});

test('the daily rotation visits the entire catalog once before repeating', () => {
  const catalog = getTourCatalog();
  const cycle = discoveries(new Date(2026, 11, 19));
  assert.equal(cycle.length, catalog.length);
  assert.equal(new Set(cycle).size, catalog.length);
  for (const [i, subject] of cycle.entries()) {
    assert.equal(subject, tourDestination(subject.id));
    assert.notEqual(subject.system, cycle.at(i - 1).system);
  }
  // Exercise both sides of the epoch, the former 22-day boundary and wraparound.
  for (const i of [-1, 0, 1, 22, 365, 1461, cycle.length - 1, cycle.length, cycle.length + 1]) {
    const stops = discoveries(new Date(2026, 11, 19 + i));
    assert.equal(stops[0], cycle.at(i % cycle.length));
    assert.equal(stops.at(-1), cycle.at((i - 1) % cycle.length));
  }
});

test('gallery filters cover every destination, including stars with no known distance', () => {
  const stops = discoveries(new Date(2026, 11, 19));
  const near = galleryStops(stops, 'Solar System', new Set());
  const far = galleryStops(stops, 'Beyond', new Set());
  assert.equal(near.length + far.length, stops.length);
  assert.ok(near.every((stop) => stop.system === 'Solar System'));
  assert.ok(far.every((stop) => stop.system !== 'Solar System'));
  assert.ok(far.some((stop) => !stop.distanceLy));
  assert.deepEqual(searchFlybys('Europa').map((d) => d.id), ['moon/Europa', 'belt/Europa']);
  assert.deepEqual(searchFlybys('Europa moon').map((d) => d.id), ['moon/Europa']);
  assert.deepEqual(searchFlybys('Europa asteroid').map((d) => d.id), ['belt/Europa']);
  assert.deepEqual(searchFlybys('Mars moons').map((d) => d.id), ['moon/Phobos', 'moon/Deimos']);
  assert.deepEqual(searchFlybys('1995 TL8 companion').map((d) => d.id), ['moon/48639/Companion']);
  assert.deepEqual(searchFlybys('MPC 52').map((d) => d.id), ['belt/Europa']);
  assert.deepEqual(searchFlybys('No. 52'), searchFlybys('MPC 52'));
  assert.deepEqual(searchFlybys('MPC 134340'), searchFlybys('Pluto'));
  assert.equal(searchFlybys('Sagitta')[0].id, 'host/HD 231701');
  assert.equal(searchFlybys('Kepler-16 b')[0].id, 'planet/Kepler-16 b');
  assert.ok(searchFlybys('Kepler-16').every((d) => tourDestination(d.id) === d));
});

test('only the original highlights use atlas tiles, independent of the date', () => {
  assert.equal(new Set(discoveryIds.map(previewPosition)).size, 22);
  assert.equal(previewPosition('solar/Saturn'), '0% 0%');
  assert.equal(previewPosition('component/Sirius A'), '100% 0%');
  assert.equal(previewPosition('solar/Earth'), '0% 100%');
  for (const stop of discoveries(new Date(2026, 11, 20))) {
    assert.equal(!!previewPosition(stop.id), !!stop.featured, stop.id);
  }
});

test('favorites are distinct known IDs and appear in daily order after reload', () => {
  for (const value of [null, '', '{', 'null', 'false', '{}', '"solar/Earth"']) {
    assert.equal(favoriteIds(value).size, 0);
  }
  const ids = ['solar/Saturn', 'moon/Europa', 'belt/Europa', 'planet/TRAPPIST-1 e'];
  const saved = favoriteIds(JSON.stringify([...ids, null, 'solar/Saturn', 'solar/Unknown', {}]));
  assert.deepEqual(saved, new Set(ids));
  const trips = (day) => galleryStops(discoveries(new Date(2026, 11, day)), 'Favorites', saved).map((s) => s.id);
  assert.equal(trips(19)[0], 'solar/Saturn');
  assert.deepEqual(trips(20), [...trips(19).slice(1), 'solar/Saturn']);
});

test('postcard frames span the camera sweep even at a turning point or halfway between views', () => {
  for (let i = -100; i <= 100; i++) {
    const original = 11 * (Math.PI + Math.asin(i / 100));
    const times = postcardTimes(original);
    assert.equal(times.length, 5);
    assert.equal(times[0], original);
    const positions = times.map((t) => Math.sin(t / 11)).sort((a, b) => a - b);
    // Replacing the closest view can halve one of the four equal gaps.
    assert.ok(positions[4] - positions[0] >= 1.75 - 1e-12);
    for (let j = 1; j < positions.length; j++) assert.ok(positions[j] - positions[j - 1] >= 0.25 - 1e-12);
  }
});

test('postcard links reproduce the exact flyby time and original camera paths', () => {
  for (const original of [0, 12.345678901234567, 365 * 86400]) {
    const times = postcardTimes(original);
    assert.equal(times[0], original);
    for (const seconds of times) {
      const card = { id: 'solar/Saturn', format: 'Square', message: '', seconds, sky: 'Steady' };
      const { hash, pathname } = new URL(postcardUrl(card));
      assert.deepEqual(readPostcard(hash, pathname), card);
      assert.equal(discoveryPhase(seconds, true), 0.14 + 0.11 * Math.sin(seconds / 11));
      assert.equal(discoveryPhase(seconds, false), 0.56 + 0.15 * Math.sin(seconds / 11));
    }
  }
});

test('discovery portraits frame complete disks and Saturn’s outer rings throughout the drift', () => {
  const camera = new PerspectiveCamera();
  const point = new Vector3();
  for (const type of ['world', 'rings', 'star']) {
    const rings = type === 'rings';
    const shot = flyby(101, 0, type);
    for (const aspect of [320 / 640, 390 / 844, 1, 1.1, 1366 / 768, 844 / 390]) {
      for (const seconds of postcardTimes(0)) {
        shot.sample(camera, aspect, discoveryPhase(seconds, rings), true);
        for (let i = 0; i < 64; i++) {
          const angle = (Math.PI * i) / 32;
          if (rings) point.set(2.45 * Math.cos(angle), 0, 2.45 * Math.sin(angle));
          else point.set(Math.cos(angle), Math.sin(angle), 0).applyQuaternion(camera.quaternion);
          point.project(camera);
          assert.ok(Math.abs(point.x) < 1 && Math.abs(point.y) < 1, type + ' at ' + aspect);
        }
      }
    }
  }
});
