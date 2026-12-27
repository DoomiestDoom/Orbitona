import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { MAX_DAY, MIN_DAY } from '../src/engine/calendar.ts';
import { KM_PER_UNIT, UNITS_PER_AU } from '../src/engine/solar.ts';
import {
  GALACTIC_PERIOD_MYR,
  GALACTIC_RADIUS_KPC,
  GALACTIC_SPEED_KMS,
  SOLAR_HEIGHT_PC,
  galacticOrbit,
  galacticTurn,
  galacticToScene,
  galacticVelocity,
  translation,
} from '../src/engine/galactic.ts';

function near(actual, expected, tolerance) {
  const error = actual.distanceTo(new Vector3(...expected));
  assert.ok(error < tolerance, 'Vector error ' + error + ', expected < ' + tolerance);
}

test('the local frame points toward Sgr A* and carries the measured transverse motion into scene axes', () => {
  const { pos, vel } = galacticOrbit(0);
  assert.equal(pos.x, -GALACTIC_RADIUS_KPC);
  assert.equal(pos.z * 1000, SOLAR_HEIGHT_PC);
  assert.ok(Math.abs(pos.length() - 8.277) < 1e-12);
  assert.equal(vel.length(), GALACTIC_SPEED_KMS);
  // Astropy 8.0.3, Galactic → ICRS, then J2000 obliquity 84381.448 arcsec.
  near(galacticVelocity(), [115.454736608, 219.608947496, 39.093170392], 1e-6);
  const center = galacticToScene(pos).negate().normalize();
  const e = (84381.448 * Math.PI) / 648000;
  const y = -Math.cos(e) * center.z - Math.sin(e) * center.y;
  const z = -Math.sin(e) * center.z + Math.cos(e) * center.y;
  assert.ok(Math.abs((Math.atan2(y, center.x) * 180) / Math.PI + 360 - 266.41679758) < 1e-8);
  assert.ok(Math.abs((Math.asin(z) * 180) / Math.PI + 29.00785482) < 1e-8);
  const [xAxis, yAxis, zAxis] = [0, 1, 2].map((i) => galacticToScene(new Vector3().setComponent(i, 1)));
  assert.ok(xAxis.cross(yAxis).distanceTo(zAxis) < 1e-14);
  assert.ok(Math.abs(translation(365.25).length() / UNITS_PER_AU - 52.9841) < 1e-4);
});

test('translations are local, time-dependent, reversible and preserve each simultaneous planet separation', () => {
  assert.equal(translation(0, MAX_DAY).length(), 0);
  const out = new Vector3();
  assert.equal(translation(1 / 86400, 0, out), out);
  assert.ok(out.multiplyScalar(KM_PER_UNIT).distanceTo(galacticVelocity()) < 1e-9);
  const a = translation(120.5, MIN_DAY);
  const b = translation(730.75, MIN_DAY + 120.5);
  assert.ok(a.clone().add(b).distanceTo(translation(851.25, MIN_DAY)) < 1e-11);
  assert.ok(
    a
      .clone()
      .add(translation(-120.5, MIN_DAY + 120.5))
      .length() < 1e-12,
  );
  assert.ok(translation(120.5, 0).distanceTo(a) > 1e-4);
  const sun = new Vector3(0.01, 0.005, -0.003);
  const earth = new Vector3(0.1, 0.007, -20.2);
  assert.ok(Math.abs(earth.distanceTo(sun) - earth.add(a).distanceTo(sun.add(a))) < 1e-12);
  // Independent DOP853 propagation with the Gala potential, integrating
  // displacement directly in kpc, converted to km at both calendar limits.
  for (const [day, xyz] of [
    [MIN_DAY, [-61646795926.897675, -1392749774069.9077, -49967731743.05399]],
    [MAX_DAY, [43436496294.70068, 981249121099.4795, 35204224644.076195]],
  ]) {
    const expected = galacticToScene(new Vector3(...xyz));
    assert.ok(translation(day).multiplyScalar(KM_PER_UNIT).distanceTo(expected) < 0.01);
  }
});

test('the open Galactic orbit agrees with Gala v2 and SciPy DOP853 in both time directions', () => {
  const samples = [
    [300, [-3.13963038999, 9.5178179996, 0.13348314989], [201.84927146, 49.17554169, -0.97856166]],
    [-300, [-4.3822954643, -8.5860958347, -0.10738422064], [-204.60747613, 72.74230099, 4.15208142]],
    [-15.75, [-7.65701576377, -3.91100475943, -0.10316999844], [-85.51873388, 227.38538521, 4.45499094]],
    [99.3, [8.47738529138, 5.63489943293, 0.09576948674], [112.92998774, -169.77033377, 5.37927282]],
  ];
  for (const [time, p, v] of samples) {
    const state = galacticOrbit(time);
    near(state.pos, p, 1e-8);
    near(state.vel, v, 1e-6);
    // Drawing code is free to modify the returned vectors.
    state.pos.setScalar(0);
    state.vel.setScalar(0);
    near(galacticOrbit(time).pos, p, 1e-8);
    near(galacticOrbit(time).vel, v, 1e-6);
  }
  for (const time of [-300.1, 300.1, NaN, Infinity]) assert.throws(() => galacticOrbit(time), RangeError);
});

test('one azimuthal turn conserves axial angular momentum and ends at another radius and height', () => {
  const start = galacticOrbit(0);
  const axial = start.pos.clone().cross(start.vel).z;
  let angle = 0;
  let previous = start.pos;
  for (let i = 1; i <= 500; i++) {
    const { pos, vel } = galacticOrbit((GALACTIC_PERIOD_MYR * i) / 500);
    assert.ok(Math.abs(pos.clone().cross(vel).z / axial - 1) < 1e-10);
    angle += Math.atan2(previous.x * pos.y - previous.y * pos.x, previous.x * pos.x + previous.y * pos.y);
    previous = pos;
  }
  assert.ok(Math.abs(angle + 2 * Math.PI) < 1e-8);
  near(previous, [-9.45716143276, 0, -0.12455542613], 1e-8);
});

test('the three profiles share one turn and bracket every disk crossing', () => {
  const { samples, crossings } = galacticTurn();
  assert.equal(samples[0].time, 0);
  assert.equal(samples.at(-1).time, GALACTIC_PERIOD_MYR);
  const changes = [];
  for (const [i, { time, pos, vel }] of samples.entries()) {
    assert.deepEqual({ pos, vel }, galacticOrbit(time));
    assert.ok(Math.abs(pos.z) * 1000 < 150, 'Profile stays within its parsec scale');
    assert.ok(pos.length() > 8 && pos.length() < 10.4, 'Distance stays within 8–10.4 kpc');
    assert.ok(vel.length() > 200 && vel.length() < 260, 'Speed stays within 200–260 km/s');
    if (i === 0) continue;
    const start = samples[i - 1];
    assert.ok(time > start.time && time - start.time < 0.35);
    if (pos.z * start.pos.z < 0) changes.push([start.time, time]);
  }
  assert.equal(changes.length, crossings.length);
  crossings.forEach((t, i) => assert.ok(changes[i][0] < t && t < changes[i][1]));
});

test('3D distance and speed turn at distinct times with the expected maxima and minima', () => {
  const { distanceTurns, speedTurns } = galacticTurn();
  // Independent cylindrical integration with conserved axial angular momentum,
  // fifth-order Dormand–Prince steps of 0.03125 Myr and bisection on r·v or v·a.
  // Each row gives Myr, kpc, km/s and whether the curve falls after the turn.
  function check(turns, key, expected) {
    assert.equal(turns.length, expected.length);
    for (const [i, { time, falling }] of turns.entries()) {
      const [reference, distance, speed, maximum] = expected[i];
      const state = galacticOrbit(time);
      assert.ok(Math.abs(time - reference) < 1e-7);
      assert.ok(Math.abs(state.pos.length() - distance) < 1e-8);
      assert.ok(Math.abs(state.vel.length() - speed) < 1e-6);
      assert.equal(falling, maximum);
      for (const dt of [-0.01, 0.01]) {
        const neighbor = galacticOrbit(time + dt)[key].length();
        assert.equal(Math.sign(state[key].length() - neighbor), maximum ? 1 : -1);
      }
    }
  }
  check(distanceTurns, 'pos', [
    [8.208018507, 8.229980510, 252.278373744, false],
    [99.427578864, 10.179758590, 203.969678639, true],
    [190.616579704, 8.229956398, 252.300051896, false],
  ]);
  check(speedTurns, 'vel', [
    [7.879503684, 8.230056654, 252.280281082, true],
    [99.730471203, 10.179714251, 203.968584302, false],
    [190.285893841, 8.230033587, 252.302016240, true],
  ]);
});

test('disk jumps land on the plane with the expected direction and vertical speed', () => {
  // Independent integration in cylindrical coordinates with conserved axial
  // angular momentum and sixth-order Yoshida steps of 0.0625 Myr. North is +z.
  const expected = [
    [37.206014996, -8.787805755],
    [85.821049747, 7.784214315],
    [139.165424723, -8.215505745],
    [181.978109319, 9.177163817],
    [221.592332523, -8.737572708],
  ];
  const { crossings } = galacticTurn();
  assert.equal(crossings.length, expected.length);
  for (const [i, time] of crossings.entries()) {
    const { pos, vel } = galacticOrbit(time);
    const [reference, vertical] = expected[i];
    assert.ok(Math.abs(time - reference) < 1e-7);
    assert.ok(Math.abs(pos.z) < 1e-12);
    assert.ok(Math.abs(vel.z - vertical) < 1e-7);
    assert.ok(galacticOrbit(time - 0.01).pos.z * vertical < 0);
    assert.ok(galacticOrbit(time + 0.01).pos.z * vertical > 0);
  }
});

test('distant local trails follow the integrated velocity up to a bounded illustrative horizon', () => {
  for (const myr of [0.1, 5, 210, 300]) {
    const day = myr * 365.25e6;
    const velocity = galacticToScene(galacticOrbit(myr).vel);
    assert.ok(velocity.distanceTo(galacticVelocity(day)) < 1e-9);
    assert.ok(
      translation(1 / 86400, day)
        .multiplyScalar(KM_PER_UNIT)
        .distanceTo(velocity) < 1e-9,
    );
    const path = translation(-60182, day);
    assert.ok(path.add(translation(60182, day - 60182)).length() < 1e-6);
  }
  const far = galacticVelocity(365.25e9);
  assert.ok(far.length() > 180 && far.length() < 260);
  assert.deepEqual(far, galacticVelocity(Number.MAX_SAFE_INTEGER));
});
