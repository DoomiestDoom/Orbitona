import { Vector3 } from 'three';
import { orbitPosition, orbitState, type KeplerPath } from './exoDynamics.ts';
import type { StellarSample, StellarTrack } from './stellarTracks.ts';
import { SYSTEM_EPOCH_JD } from './stellarTravel.ts';
import { DAYS_PER_GYR, windOrbit } from './windOrbit.ts';

type State = { position: Vector3; velocity: Vector3 };
const tau = 2 * Math.PI;

// Instantaneous two-body elements. The eccentricity vector points at
// periapsis, which can rotate even though the orbital plane stays fixed.
function elements({ position: r, velocity: v }: State, mu: number, day: number) {
  const h = r.clone().cross(v);
  const e = v
    .clone()
    .cross(h)
    .divideScalar(mu)
    .addScaledVector(r, -1 / r.length());
  const ecc = e.length();
  const peri = h.lengthSq() / (mu * (1 + ecc));
  const p = (ecc > 1e-14 ? e : r.clone()).normalize();
  const q = h.cross(p).normalize();
  if (ecc >= 1) return { ecc, peri, path: null, p, q };
  const axis = peri / (1 - ecc);
  const period = tau * Math.sqrt(axis ** 3 / mu);
  const minor = axis * Math.sqrt(1 - ecc ** 2);
  const anomaly = Math.atan2(r.dot(q) / minor, r.dot(p) / axis + ecc);
  const path: KeplerPath = {
    axis,
    ecc,
    period,
    epoch: day,
    mean: anomaly - ecc * Math.sin(anomaly),
    p: p.multiplyScalar(axis),
    q: q.multiplyScalar(minor),
  };
  return { ecc, peri, path };
}

// Classical RK4 for r'' = -μ(t) r / |r|³. Resolve both the local free-fall
// time and the crossing time, including fast passage through periapsis.
// Times here are local to one stellar interval so substeps retain precision.
function integrate(initial: State, mu: (t: number) => number, duration: number, rate = 0) {
  const checkpoints = [{ t: 0, ...initial }];
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3(),
    d = new Vector3();
  const force = (r: Vector3, gm: number) => r.multiplyScalar(-gm / r.length() ** 3);
  function advance(end: number, save = false) {
    let lo = 0,
      hi = checkpoints.length;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (checkpoints[mid].t <= end) lo = mid;
      else hi = mid;
    }
    const start = checkpoints[lo];
    const r = start.position.clone(),
      v = start.velocity.clone();
    let t = start.t,
      steps = 0;
    while (t < end) {
      const gm = mu(t);
      const radius = r.length();
      const frequency = Math.sqrt(Math.max(gm / radius, v.lengthSq())) / radius;
      const h = Math.min(end - t, 0.01 / Math.max(frequency, Math.abs(rate)));
      const mid = mu(t + h / 2);
      force(a.copy(r), gm);
      force(b.copy(r).addScaledVector(v, h / 2), mid);
      const h2 = h * h;
      force(c.copy(r).addScaledVector(v, h / 2).addScaledVector(a, h2 / 4), mid);
      force(d.copy(r).addScaledVector(v, h).addScaledVector(b, h2 / 2), mu(t + h));
      r.addScaledVector(v, h)
        .addScaledVector(a, h2 / 6)
        .addScaledVector(b, h2 / 6)
        .addScaledVector(c, h2 / 6);
      v.addScaledVector(a, h / 6)
        .addScaledVector(b, h / 3)
        .addScaledVector(c, h / 3)
        .addScaledVector(d, h / 6);
      t += h;
      if (save && ++steps % 32 === 0) checkpoints.push({ t, position: r.clone(), velocity: v.clone() });
    }
    return { position: r, velocity: v };
  }
  return { end: advance(duration, true), at: advance };
}

/** Start at the left edge of the first rapid interval. Use the fitted
 * period and axis to calibrate μ so inconsistent catalog masses cannot
 * give a planet an artificial kick at the transition. */
export function rapidWindOrbit(
  track: StellarTrack,
  reference: StellarSample,
  rest: number,
  fit: KeplerPath,
  limit = Infinity,
) {
  const points = track.points;
  // Estimate fractional mass loss per revolution at the end of each
  // interval. A loss above ten percent triggers numerical integration.
  const first = points.findIndex((s, i) => {
    if (!i || s.age <= reference.age || points[i - 1].age >= limit) return false;
    const last = points[i - 1];
    const loss = (last.mass - s.mass) / (s.mass + rest);
    const period = fit.period * ((reference.mass + rest) / (s.mass + rest)) ** 2;
    return loss * period > 0.1 * (s.age - last.age) * DAYS_PER_GYR;
  });
  if (first < 0) return;
  const start = points[first - 1].age > reference.age ? points[first - 1] : reference;
  const day = (s: StellarSample) => (s.age - reference.age) * DAYS_PER_GYR;
  const wind = windOrbit(track, reference, rest, fit.period);
  const { scale, phaseDays } = wind(day(start));
  let state = orbitState(fit, SYSTEM_EPOCH_JD + phaseDays);
  state.position.multiplyScalar(scale);
  state.velocity.divideScalar(scale);
  // Include the radial drift from the preceding slow interval, never the
  // new (possibly impulsive) mass-loss rate.
  if (start.age > reference.age) {
    const prev = points[first - 2];
    const rate = Math.log(prev.mass / start.mass) / (day(start) - day(prev));
    state.velocity.addScaledVector(state.position, (rate * start.mass) / (start.mass + rest));
  }
  const unit = ((tau / fit.period) ** 2 * fit.axis ** 3) / (reference.mass + rest);
  const segments: { day: number; at: (dt: number) => State; mu: (dt: number) => number }[] = [];
  let left = start;
  let last = points.length - 1;
  while (last >= first && points[last].mass === points[last - 1].mass) last--;
  for (let i = first; i <= last; i++) {
    const right = points[i];
    const duration = day(right) - day(left);
    const mass = left.mass;
    const rate = Math.log(right.mass / mass) / duration;
    const mu = (t: number) => unit * (mass * Math.exp(rate * t) + rest);
    const { path } = elements(state, mu(0), 0);
    // Bridge long quiet gaps between bursts analytically, keeping the
    // newly acquired eccentricity and orientation.
    if (path && duration > 32 * path.period * Math.max(1, (mu(0) / mu(duration)) ** 2)) {
      const slow = windOrbit({ ...track, points: [left, right] }, left, rest, path.period);
      const at = (dt: number) => {
        const { scale, phaseDays } = slow(dt);
        const s = orbitState(path, phaseDays);
        s.position.multiplyScalar(scale);
        s.velocity.divideScalar(scale);
        return s;
      };
      segments.push({ day: day(left), at, mu });
      state = at(duration);
    } else {
      const segment = integrate(state, mu, duration, rate);
      segments.push({ day: day(left), at: segment.at, mu });
      state = segment.end;
    }
    left = right;
  }
  const finalMu = unit * (left.mass + rest);
  const final = elements(state, finalMu, day(left));
  // The remnant can persist for billions of years. Use the final ellipse
  // directly, or keep integrating the outgoing trajectory with growing steps.
  const escape = !final.path && integrate(state, () => finalMu, 0);
  return (days: number) => {
    if (days < day(start)) return;
    if (days >= day(left)) {
      const relative = escape ? escape.at(days - day(left)).position : orbitPosition(final.path!, days);
      return { ...final, relative };
    }
    let index = segments.length - 1;
    while (segments[index].day > days) index--;
    const segment = segments[index];
    const dt = days - segment.day;
    const current = segment.at(dt);
    return { ...elements(current, segment.mu(dt), days), relative: current.position };
  };
}

export type RapidWind = ReturnType<typeof rapidWindOrbit>;
