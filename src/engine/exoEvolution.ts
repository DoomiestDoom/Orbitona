import { Vector3 } from 'three';
import { MAX_DAY } from './calendar.ts';
import { orbitPosition, type KeplerPath } from './exoDynamics.ts';
import type { Planet } from './exoplanets.ts';
import type { VisitSystem } from './multipleSystems.ts';
import { evolutionFor } from './stellarEvolution.ts';
import { stellarAt } from './stellarTracks.ts';
import { SYSTEM_EPOCH_JD } from './stellarTravel.ts';
import { DAYS_PER_GYR, windOrbit } from './windOrbit.ts';

type PlanetState = {
  scale: number;
  axis: number | null;
  period: number | null;
  ecc: number;
  // Undefined uses the scaled catalog path. Null is an open trajectory.
  path?: KeplerPath | null;
  relative: Vector3;
  unavailable?: 'Engulfed';
};

// Prepare only once per visit. The standalone evolution explorer can show
// analogues with inferred ages, but these cannot be tied to a calendar year.
export function visitEvolution(system: VisitSystem) {
  if (system.hierarchy || system.host.stars !== 1 || system.host.planets.some((p) => p.circumbinary)) return;
  const model = evolutionFor({ system });
  if (!model?.ageKnown || model.mismatch || model.star.estimatedMass || model.reference.age > 13.8) return;
  const { track, reference } = model;
  const orbits = system.orbits.map((orbit) => {
    const p = model.planets.find((p) => p.name === orbit.planet.name)!;
    return { orbit, p, wind: windOrbit(track, reference, p.mass, p.period) };
  });
  return (days: number) => {
    // Keep the fitted catalog positions, temperatures and radii at ordinary dates.
    if (days <= MAX_DAY) return;
    const age = reference.age + days / DAYS_PER_GYR;
    const star = stellarAt(track, age);
    const planets = new Map<Planet, PlanetState>();
    const host = new Vector3();
    let mass = star.mass,
      reflexCount = 0,
      engulfed = 0,
      unbound = 0;
    for (const { orbit, p, wind } of orbits) {
      const { scale, phaseDays } = wind(days);
      const motion = p.rapid?.(days);
      const path = motion?.path;
      const relative =
        motion?.relative ?? orbitPosition(orbit, SYSTEM_EPOCH_JD + phaseDays).multiplyScalar(scale);
      const unavailable = star.age >= p.engulfed ? 'Engulfed' : undefined;
      planets.set(orbit.planet, {
        scale: motion ? (path ? path.axis / orbit.axis : 1) : scale,
        axis: path === null ? null : (path?.axis ?? orbit.axis * scale),
        period: path === null ? null : (path?.period ?? orbit.period * scale ** 2),
        ecc: motion?.ecc ?? orbit.ecc,
        path,
        relative,
        unavailable,
      });
      if (unavailable) {
        engulfed++;
        continue;
      }
      if (path === null) unbound++;
      if (p.mass) {
        mass += p.mass;
        host.addScaledVector(relative, -p.mass);
        reflexCount++;
      }
    }
    host.divideScalar(mass);
    const active = planets.size - engulfed;
    return {
      star,
      host,
      planets,
      active,
      reflexCount,
      engulfed,
      unbound,
      ended: age >= track.points.at(-1)!.age,
    };
  };
}
export type VisitEvolution = NonNullable<ReturnType<typeof visitEvolution>>;
export type VisitEpoch = NonNullable<ReturnType<VisitEvolution>>;
