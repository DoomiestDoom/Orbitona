import test from 'node:test';
import assert from 'node:assert/strict';
import { dayOf, LAST_DAY, MAX_DAY, yearAt } from '../src/engine/calendar.ts';
import { orbitPosition, relativeOrbit } from '../src/engine/exoDynamics.ts';
import { visitEvolution } from '../src/engine/exoEvolution.ts';
import { HOSTS } from '../src/engine/exoplanets.ts';
import { assembleVisit } from '../src/engine/multipleSystems.ts';
import { rapidWindOrbit } from '../src/engine/rapidWind.ts';
import { SYSTEM_EPOCH_JD } from '../src/engine/stellarTravel.ts';
import { evolutionFor, orbitAt } from '../src/engine/stellarEvolution.ts';
import { DAYS_PER_GYR } from '../src/engine/windOrbit.ts';

const visit = (name) => assembleVisit(HOSTS.find((h) => h.name === name));

test('calendar evolution requires a dated single-star fit and preserves ordinary dates', () => {
  for (const name of ['Kepler-16', '55 Cnc', 'HIP 57274', 'TOI-700']) {
    assert.equal(visitEvolution(visit(name)), undefined, name);
  }
  const at = visitEvolution(visit('TRAPPIST-1'));
  assert.equal(at(0), undefined);
  assert.equal(at(MAX_DAY), undefined);
  assert.equal(at(DAYS_PER_GYR).star.age, 8.6);
  const end = at(3 * DAYS_PER_GYR);
  assert.ok(end.ended);
  assert.equal(end.star.stage, 'Main sequence');
  const later = at(3 * DAYS_PER_GYR + 0.5);
  assert.equal(later.star.age, end.star.age);
  assert.notDeepEqual(later.planets, end.planets);
});

test('a giant loses its inner planet and retains a barycentric, expanding outer orbit after contraction', () => {
  const system = visit('HD 164604');
  const at = visitEvolution(system);
  const {
    reference,
    planets: [inner, outer],
  } = evolutionFor({ system });
  const [b, c] = system.host.planets;
  const contact = (inner.engulfed - reference.age) * DAYS_PER_GYR;
  const before = at(contact - 1);
  assert.equal(before.reflexCount, 2);
  assert.equal(at(contact + 1).planets.get(b).unavailable, 'Engulfed');
  const after = at(30 * DAYS_PER_GYR);
  assert.equal(after.star.stage, 'White dwarf');
  assert.equal(after.reflexCount, 1);
  assert.equal(after.planets.get(b).unavailable, 'Engulfed');
  assert.equal(after.active, 1);
  const { relative, scale, period, axis } = after.planets.get(c);
  const expected = orbitAt(outer, reference, after.star);
  const { peri, apo } = expected;
  assert.ok(scale > 1 && Math.abs(axis - expected.axis) < 1e-10);
  assert.ok(Math.abs(period - expected.period) < 1e-8);
  assert.ok(relative.length() >= peri && relative.length() <= apo);
  assert.ok(
    after.host
      .clone()
      .multiplyScalar(after.star.mass + outer.mass)
      .addScaledVector(relative, outer.mass)
      .length() < 1e-12,
  );
  assert.deepEqual(at(contact - 1), before);
});

test('HR 8799 b remains on its evolving orbit through rapid winds and white dwarf cooling', () => {
  const system = visit('HR 8799');
  const at = visitEvolution(system);
  const { planets, reference, track } = evolutionFor({ system });
  const b = system.host.planets.find((p) => p.name === 'HR 8799 b');
  const p = planets.find((p) => p.name === b.name);
  assert.deepEqual(
    planets.filter((p) => p.rapid).map((p) => p.name),
    [b.name],
  );
  assert.equal(p.limit, Infinity);
  const day = dayOf('2785970250-01-01');
  const sample = at(day);
  assert.equal(sample.active, 4);
  assert.equal(sample.engulfed, 0);
  assert.equal(sample.unbound, 0);
  assert.equal(sample.reflexCount, 4);
  const current = sample.planets.get(b);
  assert.ok(current.path);
  assert.equal(current.unavailable, undefined);
  assert.ok(orbitPosition(current.path, day).distanceTo(current.relative) < 1e-10);
  // Independent DOP853 integration (rtol 3e-14) in the orbital plane,
  // using the same pre-wind radial drift and log-linear stellar masses.
  assert.ok(Math.abs(current.relative.length() - 179.5835074063) < 1e-6);
  assert.ok(Math.abs(current.axis - 180.2259492268) < 1e-6);
  assert.ok(Math.abs(current.ecc - 0.01708157882) < 1e-8);
  const diagram = orbitAt(p, reference, sample.star);
  assert.ok(Math.abs(diagram.ecc - current.ecc) < 1e-10);
  assert.ok(Math.abs(diagram.axis - current.axis) < 1e-8);

  // At the handoff, the former cutoff, and the final mass knot, check
  // continuity in both position and velocity, including reverse seeks.
  for (const year of [2785966646, 2785970240, 2785970659]) {
    const knot = track.points.find((s) => yearAt((s.age - reference.age) * DAYS_PER_GYR) === year);
    const t = (knot.age - reference.age) * DAYS_PER_GYR;
    const r = (d) => at(d).planets.get(b).relative;
    const before = r(t - 1),
      now = r(t),
      after = r(t + 1);
    assert.ok(now.distanceTo(before) < 0.002);
    assert.ok(after.add(before).addScaledVector(now, -2).length() < 1e-7);
  }
  const future = 3 * DAYS_PER_GYR;
  const remnant = at(future).planets.get(b);
  assert.ok(Math.abs(remnant.axis - 181.4008708468) < 1e-6);
  assert.ok(Math.abs(remnant.ecc - 0.01777518079) < 1e-8);
  const position = (t) => at(t).planets.get(b).relative;
  assert.ok(position(future + remnant.period).distanceTo(remnant.relative) < 1e-6);
  assert.ok(position(LAST_DAY).distanceTo(position(LAST_DAY - 1000)) > 0.5);
  assert.equal(at(dayOf('2785966000-01-01')).planets.get(b).path, undefined);
  assert.deepEqual(at(day), sample);
});

test('a short isotropic wind can leave a bound ellipse or an escaping planet without a position jump', () => {
  const fit = relativeOrbit({
    axis: 1,
    period: 365.25,
    ecc: 0,
    mean: 0,
    epoch: SYSTEM_EPOCH_JD,
    inc: 0,
    omega: 0,
    node: 0,
  });
  const reference = { age: 0, mass: 1 };
  const duration = 1e-5;
  function impulse(mass) {
    const points = [reference, { age: duration / DAYS_PER_GYR, mass }];
    return rapidWindOrbit({ points }, reference, 0, fit);
  }
  // In the impulsive limit r and v are unchanged, e = ΔM / M_final.
  const retained = impulse(0.75);
  const bound = retained(duration);
  assert.ok(Math.abs(bound.ecc - 1 / 3) < 1e-10);
  assert.ok(Math.abs(bound.path.axis - 1.5) < 1e-10);
  assert.ok(bound.relative.distanceTo(fit.p) < 1e-6);
  const escaping = impulse(0.4);
  const open = escaping(duration);
  assert.equal(open.path, null);
  assert.ok(Math.abs(open.ecc - 1.5) < 1e-10);
  assert.ok(open.relative.distanceTo(fit.p) < 1e-6);
  const later = escaping(365.25);
  assert.ok(later.relative.length() > 3);
  assert.ok(Number.isFinite(escaping(LAST_DAY).relative.length()));
  assert.deepEqual(escaping(365.25), later);
});

test('an unbound planet stays selectable without a fictitious period or orbit-averaged flux', () => {
  // Give a synthetic planet a much longer period than the envelope loss.
  const host = HOSTS.find((h) => h.name === 'HR 8799');
  const planet = { ...host.planets[0], period: 1e9 };
  const system = assembleVisit({ ...host, planets: [planet] });
  const at = visitEvolution(system);
  const sample = at(3 * DAYS_PER_GYR);
  assert.equal(sample.active, 1);
  assert.equal(sample.unbound, 1);
  assert.equal(sample.engulfed, 0);
  const state = sample.planets.get(planet);
  assert.equal(state.unavailable, undefined);
  assert.equal(state.path, null);
  assert.equal(state.period, null);
  assert.equal(state.axis, null);
  assert.ok(state.ecc > 1);
  const { planets, reference } = evolutionFor({ system });
  const preview = orbitAt(planets[0], reference, sample.star);
  assert.ok(preview.unbound);
  assert.equal(preview.flux, sample.star.luminosity / state.relative.lengthSq());
  assert.ok(Math.abs(Math.hypot(preview.x, preview.y) - state.relative.length()) < 1e-6);
  assert.ok(
    at(4 * DAYS_PER_GYR)
      .planets.get(planet)
      .relative.length() > state.relative.length(),
  );
});

test('the other rapid-wind systems conserve orbital angular momentum, including eccentric starts', () => {
  for (const name of ['AB Aur', 'HD 81817', 'HD 97048', 'TYC 8998-760-1']) {
    const { planets, reference, track } = evolutionFor({ system: visit(name) });
    const b = planets.find((p) => p.name === name + ' b');
    const end = track.points.at(-1);
    const final = orbitAt(b, reference, end);
    assert.ok(final.integrated && !final.unbound, name);
    // In an isotropic wind, h² is proportional to (M + m) a (1 − e²).
    const initial = (reference.mass + b.mass) * b.axis * (1 - b.ecc ** 2);
    const remaining = (end.mass + b.mass) * final.axis * (1 - final.ecc ** 2);
    assert.ok(Math.abs(remaining / initial - 1) < 1e-8, name);
  }
});
