import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import {
  formatArrivalGap, formatDelay, formatPulseElapsed, lightSeconds, pulseArrivals, pulseAt, pulseRate, signalRoute, solarReadings,
} from '../src/engine/lightTime.ts';
import { KM_PER_UNIT, solarBodies } from '../src/engine/solar.ts';

test('the 1 January 2026 reference positions give geometric light times from Earth', () => {
  const bodies = solarBodies().map((b, i) => ({ ...b, id: i + 1 }));
  const rows = solarReadings(bodies);
  assert.equal(rows.length, 10);
  const byName = (name) => rows.find((row) => row.name === name);
  assert.equal(byName('Earth').earthKm, undefined);
  assert.equal(Math.round(byName('Moon').earthKm), 361026);
  assert.equal(lightSeconds(299792.458), 1);
  const moon = lightSeconds(byName('Moon').earthKm);
  assert.ok(Math.abs(moon - 1.204253) < 0.000001);
  assert.equal(formatDelay(moon), '1.20 s');
  assert.equal(formatDelay(2 * moon), '2.41 s');
  assert.equal(formatDelay(lightSeconds(byName('Sun').earthKm)), '8 min 11 s');
  assert.equal(formatDelay(lightSeconds(byName('Saturn').earthKm)), '1 h 20 min 48 s');
});

test('readings use the live Earth and 3D separation, ignoring names and enlarged disks', () => {
  const impostor = { id: 4, name: 'Earth', pos: new Vector3() };
  const earth = { id: 51, solarIndex: 3, name: 'Terra', pos: new Vector3(10, 20, 30) };
  const mars = { id: 73, solarIndex: 4, name: 'Mars', pos: new Vector3(12, 23, 36), displayRadius: 9 };
  const rows = solarReadings([impostor, mars, earth]);
  assert.deepEqual(
    rows.map(({ id, index, name }) => [id, index, name]),
    [[73, 4, 'Mars'], [51, 3, 'Terra']],
  );
  assert.equal(rows[0].earthKm, 7 * KM_PER_UNIT);
  assert.equal(rows[1].earthKm, undefined);
  assert.deepEqual(earth.pos.toArray(), [10, 20, 30]);
  assert.deepEqual(mars.pos.toArray(), [12, 23, 36]);
});

test('moving, deleting and restoring Earth with a reused ID never leaves a stale distance', () => {
  const mars = { id: 12, solarIndex: 4, name: 'Mars', pos: new Vector3() };
  const earth = { id: 17, solarIndex: 3, name: 'Earth', pos: new Vector3(1, 0, 0) };
  const distance = (origin) => solarReadings([mars, origin])[0].earthKm;
  assert.equal(distance(earth), KM_PER_UNIT);
  for (const x of [0, NaN, Infinity]) {
    earth.pos.x = x;
    assert.equal(distance(earth), undefined);
  }
  assert.equal(solarReadings([mars])[0].earthKm, undefined);
  assert.equal(distance({ id: 17, name: 'Earth', pos: new Vector3(2, 0, 0) }), undefined);
  assert.equal(distance({ ...earth, pos: new Vector3(0, 0, 3) }), 3 * KM_PER_UNIT);
});

test('signals default to Earth and the Moon and can travel between Jupiter and Saturn', () => {
  const rows = solarReadings(solarBodies().map((b, i) => ({ ...b, id: i + 1 })));
  const initial = signalRoute(rows);
  assert.deepEqual([initial.origin.index, initial.target.index], [3, 9]);
  assert.equal(Math.round(initial.target.km), 361026);
  const { origin, target, targets } = signalRoute(rows, 5, 6);
  assert.deepEqual([origin.index, target.index], [5, 6]);
  assert.equal(Math.round(target.km), 1816552100);
  assert.equal(formatDelay(lightSeconds(target.km)), '1 h 40 min 59 s');
  assert.equal(signalRoute(rows, 6, 5).target.km, target.km);
  assert.equal(targets.length, 9);
  assert.ok(targets.every((b) => b.index !== origin.index && b.km > 0 && Number.isFinite(b.km)));
});

test('routes without Earth use a snapshot of both 3D positions', () => {
  const mars = { id: 12, solarIndex: 4, name: 'Mars', pos: new Vector3(1, 2, 3) };
  const sun = { id: 17, solarIndex: 0, name: 'Sun', pos: new Vector3(3, 5, 9) };
  const rows = solarReadings([mars, sun]);
  mars.pos.set(0, 0, 0);
  sun.pos.set(0, 0, 2);
  const { origin, target } = signalRoute(rows);
  assert.deepEqual([origin.index, target.index], [4, 0]);
  assert.equal(target.km, 7 * KM_PER_UNIT);
  assert.equal(signalRoute(solarReadings([mars, sun])).target.km, 2 * KM_PER_UNIT);
});

test('a route requires two distinct finite positions and skips unusable destinations', () => {
  const earth = { id: 1, solarIndex: 3, name: 'Earth', pos: new Vector3() };
  const mars = { id: 2, solarIndex: 4, name: 'Mars', pos: new Vector3(1, 0, 0) };
  assert.equal(signalRoute([]), undefined);
  assert.equal(signalRoute(solarReadings([earth])), undefined);
  for (const x of [0, NaN, Infinity]) {
    const moon = { id: 3, solarIndex: 9, name: 'Moon', pos: new Vector3(x, 0, 0) };
    assert.equal(signalRoute(solarReadings([earth, moon])), undefined);
    const route = signalRoute(solarReadings([earth, moon, mars]), 3, 9);
    assert.equal(route.target.index, 4);
    assert.deepEqual(route.targets.map((b) => b.index), [4]);
  }
});

test('light delays round before splitting into hours, minutes and seconds', () => {
  assert.equal(formatDelay(9.876), '9.88 s');
  assert.equal(formatDelay(10.6), '11 s');
  assert.equal(formatDelay(59.49), '59 s');
  assert.equal(formatDelay(59.5), '1 min 0 s');
  assert.equal(formatDelay(3599.49), '59 min 59 s');
  assert.equal(formatDelay(3599.5), '1 h 0 min 0 s');
});

test('the pulse clock keeps fractional seconds and carries rounded minutes', () => {
  assert.equal(formatPulseElapsed(10, 10), '10.00 s');
  assert.equal(formatPulseElapsed(59.996, 99), '1 min 0.00 s');
  assert.equal(formatPulseElapsed(59.96, 100), '1 min 0.0 s');
  assert.equal(formatPulseElapsed(9.876, 100), '9.88 s');
  assert.equal(formatPulseElapsed(490.685, 999), '8 min 10.7 s');
  assert.equal(formatPulseElapsed(490.685, 1000), '8 min 11 s');
});

test('each pulse slider step has a distinct time on intermediate round trips', () => {
  const rows = solarReadings(solarBodies().map((b, i) => ({ ...b, id: i + 1 })));
  const fromSun = (index) => 2 * lightSeconds(signalRoute(rows, 0, index).target.km);
  for (const duration of [10, 99.999, 100, fromSun(1), fromSun(3), 999.999, 1000]) {
    const labels = Array.from({ length: 1001 }, (_, i) => formatPulseElapsed(i / 1000 * duration, duration));
    assert.equal(new Set(labels).size, labels.length, duration + ' s round trip');
  }
});

test('the pulse uses real time for the Moon and accelerates long round trips', () => {
  assert.equal(pulseRate(1.204253), 1);
  assert.equal(pulseRate(4847.91771), 2000);
  for (const seconds of [0.1, 4, 4.01, 8, 20, 100, 490.7, 1202.9, 14999.4, 1e9]) {
    const rate = pulseRate(seconds);
    assert.ok(rate >= 1 && 2 * seconds / rate <= 8);
  }
});

test('a simultaneous pulse keeps spreading while the selected echo comes back', () => {
  const targets = [1, 2, 2, 3, 8].map((seconds) => ({ km: seconds * 299792.458 }));
  const at = (elapsed) => pulseAt(targets, 2, elapsed);
  assert.deepEqual(at(-1), at(0));
  assert.deepEqual(at(1), {
    phase: 'out', position: 0.5, reached: 1, progress: [1, 0.5, 0.5, 1 / 3, 0.125],
  });
  assert.equal(at(2 - 1e-10).reached, 1);
  assert.deepEqual(at(2), {
    phase: 'reply', position: 1, reached: 3, progress: [1, 1, 1, 2 / 3, 0.25],
  });
  assert.deepEqual(at(3), {
    phase: 'back', position: 0.5, reached: 4, progress: [1, 1, 1, 1, 0.375],
  });
  assert.deepEqual(at(4), {
    phase: 'received', position: 0, reached: 4, progress: [1, 1, 1, 1, 0.5],
  });
  assert.deepEqual(at(5), at(4));
});

test('Reset sunlight reaches Earth just under one second before the Moon', () => {
  const rows = solarReadings(solarBodies().map((b, i) => ({ ...b, id: i + 1 })));
  const { targets, target } = signalRoute(rows, 0, 3);
  const arrival = lightSeconds(target.km);
  const moon = lightSeconds(targets.find((b) => b.name === 'Moon').km);
  assert.equal(formatDelay(arrival), '8 min 11 s');
  assert.equal(formatDelay(moon), '8 min 12 s');
  assert.ok(moon - arrival > 0.99 && moon - arrival < 1);
  const at = (time) => pulseAt(targets, arrival, time).reached;
  assert.deepEqual([arrival, arrival + 0.99, arrival + 1, 2 * arrival].map(at), [3, 3, 4, 5]);
});

test('arrival jumps separate a shared slider tick and stop at the last world reached by the echo', () => {
  const rows = solarReadings(solarBodies().map((b, i) => ({ ...b, id: i + 1 })));
  const { targets, target } = signalRoute(rows, 0, 8);
  const oneWay = lightSeconds(target.km);
  const at = (time) => pulseArrivals(targets, oneWay, time);
  const earth = lightSeconds(targets.find((b) => b.name === 'Earth').km);
  const moon = lightSeconds(targets.find((b) => b.name === 'Moon').km);
  assert.equal(Math.round(500 * earth / oneWay), 16);
  assert.equal(Math.round(500 * moon / oneWay), 16);
  assert.equal(at(earth).next.time, moon);
  assert.equal(at(moon).previous.time, earth);
  assert.equal(formatArrivalGap(moon - earth), '0.996 s');
  assert.equal(formatArrivalGap(0.0003), 'under 0.001 s');
  const route = (elapsed) => pulseArrivals(targets, earth, elapsed);
  assert.equal(route(earth).next.time, moon);
  const mars = route(moon).next.time;
  assert.equal(route(mars).current.bodies[0].name, 'Mars');
  assert.equal(pulseAt(targets, earth, mars).phase, 'back');
  assert.equal(route(mars).next, undefined);
  assert.equal(route(2 * earth).previous.time, mars);
});

test('arrival steps group only exact ties and include arrivals at the instant of the echo', () => {
  const targets = [5, 2, 1, 2, 2.0001, 4].map((time, id) => ({ id, km: time * 299792.458 }));
  const at = (time) => pulseArrivals(targets, 2, time);
  const tied = at(2).current;
  assert.deepEqual(tied.bodies.map((b) => b.id), [1, 3]);
  assert.deepEqual(at(1).next, tied);
  assert.deepEqual(at(2.00005).previous, tied);
  assert.equal(at(2.00005).current, undefined);
  assert.equal(at(2).next.bodies[0].id, 4);
  assert.equal(at(2.0002).next.time, 4);
  assert.equal(at(4).current.bodies[0].id, 5);
  assert.equal(at(4).next, undefined);
});

test('arrival arrows traverse every reference route in both directions in order of reception', () => {
  const rows = solarReadings(solarBodies().map((b, i) => ({ ...b, id: i + 1 })));
  for (const a of rows) for (const b of rows) {
    if (a === b) continue;
    const { targets, target } = signalRoute(rows, a.index, b.index);
    const oneWay = lightSeconds(target.km);
    const at = (time) => pulseArrivals(targets, oneWay, time);
    const order = targets.filter((t) => t.km <= 2 * target.km).sort((a, b) => a.km - b.km);
    let stop = at(0);
    assert.equal(stop.previous, undefined);
    for (const [i, body] of order.entries()) {
      const time = stop.next.time;
      const last = stop.current;
      stop = at(time);
      assert.deepEqual(stop.previous, last);
      assert.deepEqual(stop.current.bodies, [body]);
      assert.equal(pulseAt(targets, oneWay, time).reached, i + 1);
    }
    assert.equal(stop.next, undefined);
  }
});
