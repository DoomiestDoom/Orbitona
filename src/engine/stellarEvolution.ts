import { Vector3 } from 'three';
import { AU_KM, SOLAR_DATA } from './solarData.ts';
import { earthPerSun } from './exoDynamics.ts';
import { rapidWindOrbit, type RapidWind } from './rapidWind.ts';
import { DAYS_PER_GYR } from './windOrbit.ts';
import type { Planet } from './exoplanets.ts';
import type { Group, VisitSystem } from './multipleSystems.ts';
import type { Component } from './multipleTypes.ts';
import { stellarParameters, type StellarParameters } from './stellarParameters.ts';
import {
  stellarTrack,
  stellarAt,
  minTrackMass,
  maxTrackMass,
  type StellarSample,
  type StellarTrack,
} from './stellarTracks.ts';

export type EvolutionTarget = {
  system?: VisitSystem;
  focus?: Planet | string | null;
  days?: number;
};

export const solarAU = SOLAR_DATA[0].radiusKm / AU_KM;
type Orbit = {
  name: string;
  mass: number; // solar masses
  axis: number; // AU
  ecc: number;
  period: number; // days
  assumedCircular?: boolean;
  inferredAxis?: boolean;
  companion?: { mass: number; light: number | null };
  rapid?: RapidWind;
};

// Heliocentric osculating elements at the reference epoch. Use the
// Earth-Moon barycenter so the Moon's monthly reflex isn't frozen into e.
function solarOrbits(): Orbit[] {
  const sun = SOLAR_DATA[0];
  const vec = (v: readonly number[]) => new Vector3().fromArray(v);
  return SOLAR_DATA.slice(1, 9).map((body) => {
    const r = vec(body.position),
      v = vec(body.velocity);
    let gm: number = body.gm;
    if (body.name === 'Earth') {
      const moon = SOLAR_DATA[9];
      gm += moon.gm;
      r.lerp(vec(moon.position), moon.gm / gm);
      v.lerp(vec(moon.velocity), moon.gm / gm);
    }
    r.sub(vec(sun.position));
    v.sub(vec(sun.velocity));
    const mu = ((sun.gm + gm) * 86400 ** 2) / AU_KM ** 3;
    const axis = 1 / (2 / r.length() - v.lengthSq() / mu);
    const ecc = v.clone().cross(r.clone().cross(v)).divideScalar(mu).sub(r.normalize()).length();
    return { name: body.name, mass: gm / sun.gm, axis, ecc, period: 2 * Math.PI * Math.sqrt(axis ** 3 / mu) };
  });
}

function includesStar(group: Group, star: Component): boolean {
  return group.star === star || !!group.children?.some((g) => includesStar(g, star));
}
export function selectedStar({ system, focus }: EvolutionTarget) {
  const multi = system?.hierarchy;
  if (!multi) return;
  const stars = multi.data.stars;
  const selected = stars.find((s) => s.name === focus);
  if (selected) return selected;
  const parent =
    focus && typeof focus !== 'string'
      ? multi.parent.get(focus)
      : multi.groups.get(multi.data.hosts[system!.host.name]);
  return stars.find((s) => parent && includesStar(parent, s)) ?? stars[0];
}

function planetOrbits(system?: VisitSystem, star?: Component): Orbit[] {
  if (!system) return solarOrbits();
  const hierarchy = system.hierarchy;
  return system.orbits
    .flatMap<Orbit>((o) => {
      const parent = hierarchy?.parent.get(o.planet);
      let companion: Orbit['companion'];
      if (parent && star) {
        if (!includesStar(parent, star)) return [];
        if (parent.pair) {
          const others = hierarchy!.data.stars.filter((s) => s !== star && includesStar(parent, s));
          const mass = others.reduce((m, s) => m + s.mass, 0);
          const light = others.every((s) => s.radius && s.temperature)
            ? others.reduce((l, s) => l + s.radius! ** 2 * (s.temperature! / 5772) ** 4, 0)
            : null;
          companion = { mass, light };
        }
      } else if (o.planet.circumbinary) return []; // Unknown total binary mass.
      return [
        {
          name: o.planet.name,
          mass: (o.massUsed ?? 0) / earthPerSun,
          axis: o.axis,
          period: o.period,
          ecc: o.ecc,
          assumedCircular: o.notes.includes('Circular orbit assumed.'),
          inferredAxis: o.axisDerived,
          companion,
        },
      ];
    })
    .sort((a, b) => a.axis - b.axis);
}

// Approximate reference for a solar-composition analogue. A measured
// present-day mass is not a birth mass. On the giant branch try a short
// grid of larger initial masses and match surface properties first.
function chooseTrack(star: StellarParameters, solar: boolean) {
  if (solar) {
    const track = stellarTrack(1, true);
    return { track, reference: stellarAt(track, 4.57), ageKnown: true };
  }
  const track = stellarTrack(star.mass);
  const first = track.points[0],
    last = track.points.at(-1)!;
  const age = star.ageGyr;
  const dated = age && age >= first.age && age <= last.age ? stellarAt(track, age) : null;
  const error = (p: StellarSample) => {
    const dr = star.radius ? Math.log(p.radius / star.radius) : 0;
    const dt = star.temperature ? Math.log(p.temperature / star.temperature) : 0;
    const dm = Math.log(p.mass / star.mass);
    return dr * dr + 9 * dt * dt + 16 * dm * dm;
  };
  if (
    dated &&
    error(dated) < 0.15 &&
    dated.stage !== 'White dwarf' &&
    (!star.evolved || dated.stage !== 'Main sequence')
  ) {
    return { track, reference: dated, ageKnown: true };
  }
  const ms = track.points.filter((p) => p.stage === 'Main sequence');
  const pivot = stellarAt(track, Math.min(5, last.age * 0.5));
  let best = Infinity,
    reference = pivot,
    chosen = track;
  for (const ratio of star.evolved ? [1, 1.02, 1.05, 1.1, 1.2, 1.35] : [1]) {
    if (star.mass * ratio > maxTrackMass) break;
    const t = ratio === 1 ? track : stellarTrack(star.mass * ratio);
    const mid = stellarAt(t, Math.min(age ?? 5, t.points.at(-1)!.age * 0.5));
    for (const p of [mid, ...t.points]) {
      if (p.age > 13.8 || p === t.points.at(-1)) continue;
      if (p.stage === 'White dwarf' || p.stage === 'Post-AGB' || p.stage === 'Pre-main sequence') continue;
      if (!star.evolved && ms.length && p.stage !== 'Main sequence') continue;
      const prior = age || Math.min(pivot.age, 5);
      // Disfavor brief late-phase solutions when surface measurements
      // fit a longer-lived first-ascent giant about equally well.
      const late = ['Asymptotic giant', 'Thermal pulses', 'Late burning'].includes(p.stage);
      const score = error(p) + 0.008 * Math.log(p.age / prior) ** 2 + (late ? 0.04 : 0);
      if (score < best) {
        best = score;
        chosen = t;
        reference = p;
      }
    }
  }
  return { track: chosen, reference, ageKnown: false };
}

// Split the time axis between elapsed time, changes in log radius and
// luminosity, and phase duration on a compressed scale. This keeps even
// the very short post-AGB crossing scrubbable in a billion-year sequence.
export function stellarTimeline(track: StellarTrack) {
  const p = track.points,
    end = p.length - 1;
  const starts = p.flatMap((s, i) => (i === 0 || s.stage !== p[i - 1].stage ? [i] : []));
  const widths = starts.map((lo, j) => {
    const duration = (p[starts[j + 1] ?? end].age - p[lo].age) / p[end].age;
    return (p[lo].stage === 'Main sequence' ? 3 : 1) + 2 * Math.sqrt(duration);
  });
  const x = [0];
  for (const [j, lo] of starts.entries()) {
    const hi = starts[j + 1] ?? end;
    if (hi === lo) break;
    const weights = [];
    let total = 0;
    for (let i = lo + 1; i <= hi; i++) {
      const a = p[i - 1],
        b = p[i];
      const w =
        (b.age - a.age) / (p[hi].age - p[lo].age) +
        0.24 * Math.abs(Math.log(b.radius / a.radius)) +
        0.1 * Math.abs(Math.log(b.luminosity / a.luminosity)) +
        Math.abs(Math.log(b.mass / a.mass));
      weights.push(w);
      total += w;
    }
    for (const w of weights) x.push(x.at(-1)! + (widths[j] * w) / total);
  }
  const u = x.map((v) => v / x[end]);
  const ages = p.map((s) => s.age);
  function convert(value: number, source: number[], to: number[]) {
    if (value <= source[0]) return to[0];
    if (value >= source[end]) return to[end];
    let i = 0,
      k = end;
    while (k - i > 1) {
      const m = (i + k) >> 1;
      if (source[m] <= value) i = m;
      else k = m;
    }
    return to[i] + ((to[k] - to[i]) * (value - source[i])) / (source[k] - source[i]);
  }
  return {
    u,
    starts,
    ageAt: (value: number) => convert(value, u, ages),
    position: (age: number) => convert(age, ages, u),
  };
}

export type StellarQuantity = 'luminosity' | 'radius' | 'temperature' | 'mass';

// Between samples each log quantity is linear in age, including log T
// (a linear combination of log L and log R). The extrema therefore occur
// at stored samples. Keep the first age when the model has a plateau.
export function stellarCurve(track: StellarTrack, quantity: StellarQuantity) {
  let low = track.points[0], high = low;
  for (const point of track.points) {
    if (point[quantity] < low[quantity]) low = point;
    if (point[quantity] > high[quantity]) high = point;
  }
  const base = Math.log(low[quantity]);
  const span = Math.log(high[quantity]) - base;
  const height = (sample: StellarSample) => span ? (Math.log(sample[quantity]) - base) / span : 0.5;
  return { low, high, height };
}

// Slow winds preserve a(M + m) and eccentricity. During or after a
// rapid wind, use the instantaneous elements from the integrated state.
export function orbitAt(o: Orbit, reference: StellarSample, s: StellarSample) {
  const rest = o.mass + (o.companion?.mass ?? 0);
  const factor = (reference.mass + rest) / (s.mass + rest);
  const motion = o.rapid?.((s.age - reference.age) * DAYS_PER_GYR);
  const light = o.companion?.light === null ? null : s.luminosity + (o.companion?.light ?? 0);
  if (motion && !motion.path) {
    return {
      unbound: true as const,
      axis: null,
      period: null,
      apo: null,
      peri: motion.peri,
      ecc: motion.ecc,
      distance: motion.relative.length(),
      x: motion.relative.dot(motion.p),
      y: motion.relative.dot(motion.q),
      flux: light === null ? null : light / motion.relative.lengthSq(),
    };
  }
  const axis = motion?.path?.axis ?? o.axis * factor;
  const period = motion?.path?.period ?? o.period * factor * factor;
  const ecc = motion?.ecc ?? o.ecc;
  const flux = light === null ? null : light / (axis ** 2 * Math.sqrt(1 - ecc ** 2));
  return {
    unbound: false as const,
    integrated: !!motion,
    axis,
    period,
    flux,
    ecc,
    peri: axis * (1 - ecc),
    apo: axis * (1 + ecc),
  };
}

// Locate the first future crossing and retain that event when scrubbing
// past contraction. Never resurrect planets when the giant shrinks.
function crossing(track: StellarTrack, reference: StellarSample, clearance: (s: StellarSample) => number) {
  let lo = reference.age;
  if (clearance(reference) <= 0) return lo;
  for (const p of track.points) {
    if (p.age <= lo) continue;
    if (clearance(p) <= 0) {
      let hi = p.age;
      for (let i = 0; i < 30; i++) {
        const mid = (lo + hi) / 2;
        if (clearance(stellarAt(track, mid)) > 0) lo = mid;
        else hi = mid;
      }
      return hi;
    }
    lo = p.age;
  }
  return Infinity;
}

export function evolutionFor(target: EvolutionTarget) {
  const { system, focus } = target;
  const component = selectedStar(target);
  const star = stellarParameters(system?.host, component);
  if (!star || !(star.mass >= minTrackMass && star.mass <= maxTrackMass)) return null;
  const { track, reference, ageKnown } = chooseTrack(star, !system);
  const parent = system?.hierarchy?.data.pairs.find(
    (p) => p.primary === component?.name || p.secondary === component?.name,
  );
  let interaction = Infinity;
  if (parent && component) {
    const sibling = parent.primary === component.name ? parent.secondary : parent.primary;
    const other = system!.hierarchy!.groups.get(sibling)!.mass / earthPerSun;
    // Eggleton's volume-equivalent lobe at pericenter is a warning
    // threshold, especially approximate for eccentric/asynchronous pairs.
    interaction = crossing(track, reference, (s) => {
      const q = Math.cbrt(s.mass / other);
      const peri = (parent.orbit.axis * (1 - parent.orbit.ecc) * (reference.mass + other)) / (s.mass + other);
      return (peri * 0.49 * q * q) / (0.6 * q * q + Math.log1p(q)) - s.radius * solarAU;
    });
  }
  const planets = planetOrbits(system, component).map((o) => {
    const fit = system?.orbits.find((path) => path.planet.name === o.name);
    if (fit) {
      const rest = o.mass + (o.companion?.mass ?? 0);
      o.rapid = rapidWindOrbit(track, reference, rest, fit, interaction);
    }
    const engulfed = o.companion
      ? Infinity
      : crossing(track, reference, (s) => {
          const orbit = orbitAt(o, reference, s);
          return (orbit.unbound ? orbit.distance : orbit.peri) - s.radius * solarAU;
        });
    return { ...o, engulfed, limit: interaction };
  });
  const initialName = typeof focus === 'string' ? focus : focus?.name;
  const selected = planets.find((p) => p.name === initialName) ?? planets[system ? 0 : 2];
  const peak = track.points.reduce((a, b) => (a.radius > b.radius ? a : b));
  const mismatch =
    (star.radius && Math.abs(Math.log(star.radius / reference.radius)) > Math.log(1.5)) ||
    (star.temperature && Math.abs(Math.log(star.temperature / reference.temperature)) > Math.log(1.2));
  return {
    star,
    component,
    reference,
    track,
    ageKnown,
    mismatch,
    interaction,
    planets,
    selected,
    peak,
    timeline: stellarTimeline(track),
  };
}

export type Evolution = NonNullable<ReturnType<typeof evolutionFor>>;
export type EvolvingOrbit = Evolution['planets'][number];
