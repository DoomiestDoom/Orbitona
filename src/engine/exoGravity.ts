import { Vector3 } from 'three';
import { earthPerSun, orbitState } from './exoDynamics.ts';
import type { Planet } from './exoplanets.ts';
import type { Group, VisitSystem } from './multipleSystems.ts';
import { AU_KM, SOLAR_DATA } from './solarData.ts';

/** AU³ / (Earth mass × day²). The catalog uses Earth masses for planets. */
export const EARTH_MU = (SOLAR_DATA[3].gm * 86400 ** 2) / AU_KM ** 3;
const sunRadius = SOLAR_DATA[0].radiusKm / AU_KM;
const earthRadius = SOLAR_DATA[3].radiusKm / AU_KM;

export type GravityBody = {
  key: string | Planet;
  position: Vector3; // AU
  velocity: Vector3; // AU/day
  mass: number; // Earth masses, 0 for test particles
  radius: number; // AU, 0 when unknown
};

export function gravityUnavailable(system: VisitSystem): string | null {
  if (system.hierarchy) return null;
  if (!system.orbits.length) return 'No fitted orbits are available for this system.';
  if (system.orbits.some((o) => o.planet.circumbinary))
    return 'The binary orbit and both stellar masses are needed to simulate this system.';
  if (!system.host.mass || system.host.mass <= 0 || !Number.isFinite(system.host.mass))
    return 'The host star’s mass is unknown.';
  return null;
}

function initialBodies(system: VisitSystem, jd: number) {
  const stars: GravityBody[] = [],
    planets: GravityBody[] = [];
  function place(position: Vector3, velocity: Vector3, group?: Group) {
    const mass = group?.mass ?? system.totalMass;
    const first = planets.length;
    for (const orbit of group?.orbits ?? system.orbits) {
      const relative = orbitState(orbit, jd);
      const m = orbit.massUsed ?? 0;
      planets.push({
        ...relative,
        key: orbit.planet,
        mass: m,
        radius: (orbit.planet.radius ?? 0) * earthRadius,
      });
      position.addScaledVector(relative.position, -m / mass);
      velocity.addScaledVector(relative.velocity, -m / mass);
    }
    for (let i = first; i < planets.length; i++) {
      planets[i].position.add(position);
      planets[i].velocity.add(velocity);
    }
    if (group?.children && group.path) {
      const [a, b] = group.children;
      const total = a.mass + b.mass;
      const relative = orbitState(group.path, jd);
      for (const child of [a, b]) {
        const scale = child === a ? -b.mass / total : a.mass / total;
        place(
          position.clone().addScaledVector(relative.position, scale),
          velocity.clone().addScaledVector(relative.velocity, scale),
          child,
        );
      }
    } else {
      const star = group?.star ?? system.host;
      stars.push({
        key: group?.name ?? 'star',
        mass: star.mass! * earthPerSun,
        radius: (star.radius ?? 0) * sunRadius,
        position,
        velocity,
      });
    }
  }
  place(new Vector3(), new Vector3(), system.hierarchy?.root);
  return stars.concat(planets);
}

// Symmetric eighth-order composition of 15 drift–kick–drift leapfrogs.
// Hairer, Lubich & Wanner V.3 (3.13). Adjacent drifts can be combined.
const half = [
  0.74167036435061295, -0.40910082580003159, 0.19075471029623838, -0.57386247111608227, 0.29906418130365592,
  0.33462491824529818, 0.3152930923967666,
];
const kicks = [...half, -0.79688793935291635, ...half.slice().reverse()];
const drifts = kicks.map((k, i) => (k + (kicks[i - 1] ?? 0)) / 2);
drifts.push(drifts[0]);

/** A private, barycentric Newtonian continuation of the selected fitted state.
 * The input VisitSystem and its cached positions remain untouched. */
export class ExoGravity {
  readonly bodies: readonly GravityBody[];
  readonly byKey: ReadonlyMap<GravityBody['key'], GravityBody>;
  jd: number;
  failure: string | null;
  readonly start: number;
  private elapsed = 0;
  private timeError = 0;
  private readonly maxStep: number;
  private limit = 0;
  // Positions followed by velocities, each in packed xyz order.
  private readonly values: Float64Array;
  private readonly errors: Float64Array;
  private readonly saved: Float64Array;
  private readonly savedErrors: Float64Array;
  private readonly acceleration: Float64Array;
  private readonly mu: Float64Array;

  constructor(system: VisitSystem, jd: number) {
    this.start = this.jd = jd;
    this.failure = Number.isFinite(jd) ? gravityUnavailable(system) : 'Invalid start date.';
    this.bodies = this.failure ? [] : initialBodies(system, jd);
    this.byKey = new Map(this.bodies.map((b) => [b.key, b]));
    const n = this.bodies.length;
    this.values = new Float64Array(6 * n);
    this.errors = new Float64Array(6 * n);
    this.saved = new Float64Array(6 * n);
    this.savedErrors = new Float64Array(6 * n);
    this.acceleration = new Float64Array(3 * n);
    this.mu = new Float64Array(n);
    this.bodies.forEach((b, i) => {
      this.mu[i] = b.mass * EARTH_MU;
      b.position.toArray(this.values, 3 * i);
      b.velocity.toArray(this.values, 3 * (i + n));
    });
    const periods = system.orbits.map((o) => o.period);
    if (system.hierarchy)
      for (const group of system.hierarchy.groups.values()) if (group.path) periods.push(group.path.period);
    this.maxStep = Math.min(...periods) / 64;
    if (!this.failure) this.limit = this.safeStep();
  }

  // Pairwise free-fall and crossing times resolve fast periapsis passages
  // and encounters. Check contacts on complete steps, outside negative stages.
  private safeStep() {
    const x = this.values,
      n = this.bodies.length,
      k = 3 * n;
    let shortest = Infinity;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < i; j++) {
        const a = 3 * i,
          b = 3 * j;
        const dx = x[a] - x[b],
          dy = x[a + 1] - x[b + 1],
          dz = x[a + 2] - x[b + 2];
        const d2 = dx * dx + dy * dy + dz * dz,
          d = Math.sqrt(d2);
        const radius = this.bodies[i].radius + this.bodies[j].radius;
        const mu = this.mu[i] + this.mu[j];
        if (!mu && !radius) continue;
        if (d <= radius) {
          const name = (key: string | Planet) => (typeof key === 'string' ? key : key.name);
          this.failure =
            'Contact between ' + name(this.bodies[i].key) + ' and ' + name(this.bodies[j].key) + '.';
          return 0;
        }
        const vx = x[k + a] - x[k + b],
          vy = x[k + a + 1] - x[k + b + 1],
          vz = x[k + a + 2] - x[k + b + 2];
        const speed2 = vx * vx + vy * vy + vz * vz;
        if (!Number.isFinite(d2 + speed2)) {
          this.failure = 'The positions or velocities exceeded numerical range.';
          return 0;
        }
        // Nearly circular pairs can safely use the fixed 1/64-period cap.
        // For stronger field variation tighten the free-fall bound.
        const circular2 = mu / d;
        const radial = dx * vx + dy * vy + dz * vz;
        const circular =
          Math.abs(speed2 - circular2) < 0.08 * circular2 && radial * radial < 0.0064 * d2 * circular2;
        const scale2 = d2 / Math.max(speed2, circular ? circular2 : 6.25 * circular2);
        shortest = Math.min(shortest, d < 1.15 * radius ? 0.0025 * scale2 : scale2);
      }
    const limit = Math.min(this.maxStep, 0.1 * Math.sqrt(shortest));
    if (!Number.isFinite(limit) || limit < 1e-10) {
      this.failure = 'The encounter is too close to integrate reliably.';
      return 0;
    }
    return limit;
  }

  private gravity() {
    const x = this.values,
      error = this.errors,
      a = this.acceleration,
      mu = this.mu;
    a.fill(0);
    for (let i = 0; i < mu.length; i++)
      for (let j = 0; j < i; j++) {
        if (!mu[i] && !mu[j]) continue;
        const u = 3 * i,
          v = 3 * j;
        // Include the saved low bits when taking differences in a wide
        // hierarchy, e.g. a planet near Proxima thousands of AU from the origin.
        const dx = x[v] - x[u] + (error[v] - error[u]);
        const dy = x[v + 1] - x[u + 1] + (error[v + 1] - error[u + 1]);
        const dz = x[v + 2] - x[u + 2] + (error[v + 2] - error[u + 2]);
        const d2 = dx * dx + dy * dy + dz * dz,
          inv = 1 / (d2 * Math.sqrt(d2));
        const p = mu[j] * inv,
          q = mu[i] * inv;
        a[u] += dx * p;
        a[u + 1] += dy * p;
        a[u + 2] += dz * p;
        a[v] -= dx * q;
        a[v + 1] -= dy * q;
        a[v + 2] -= dz * q;
      }
  }

  // Compensated addition for each position drift and velocity kick.
  private add(h: number, drift: boolean) {
    const x = this.values,
      e = this.errors,
      n = this.acceleration.length;
    const src = drift ? x : this.acceleration;
    const offset = drift ? 0 : n,
      start = drift ? n : 0;
    for (let i = 0; i < n; i++) {
      const j = i + offset;
      const delta = h * src[start + i] + e[j];
      const next = x[j] + delta;
      e[j] = delta - (next - x[j]);
      x[j] = next;
    }
  }

  private step(h: number) {
    this.saved.set(this.values);
    this.savedErrors.set(this.errors);
    for (let i = 0; i < kicks.length; i++) {
      this.add(h * drifts[i], true);
      this.gravity();
      this.add(h * kicks[i], false);
    }
    this.add(h * drifts[kicks.length], true);
    this.limit = this.safeStep();
    if (this.failure) {
      this.values.set(this.saved);
      this.errors.set(this.savedErrors);
    }
  }

  /** Budget in milliseconds. Returns the JD actually reached, including on
   * contact or numerical failure. The optional sampler gets a borrowed,
   * read-only buffer of xyz positions then velocities in bodies order.
   * Copy the needed coordinates synchronously before the next step. */
  advance(targetJD: number, budget = 2, sample?: (jd: number, values: Float64Array) => void): number {
    if (this.failure || targetJD === this.jd || !(budget > 0)) return this.jd;
    if (!Number.isFinite(targetJD)) {
      this.failure = 'Invalid target date.';
      return this.jd;
    }
    const deadline = performance.now() + budget;
    const target = targetJD - this.start;
    for (let i = 0; i < 8192; i++) {
      const remaining = target - this.elapsed;
      const last = Math.abs(remaining) <= this.limit;
      const h = last ? remaining : Math.sign(remaining) * this.limit;
      this.step(h);
      if (this.failure) break;
      if (last) {
        this.elapsed = target;
        this.timeError = 0;
        this.jd = targetJD;
      } else {
        const increment = h + this.timeError;
        const next = this.elapsed + increment;
        this.timeError = increment - (next - this.elapsed);
        this.elapsed = next;
        this.jd = this.start + next;
      }
      sample?.(this.jd, this.values);
      if (last || performance.now() >= deadline) break;
    }
    const n = this.bodies.length;
    for (let i = 0; i < n; i++) {
      const b = this.bodies[i];
      b.position.fromArray(this.values, 3 * i);
      b.velocity.fromArray(this.values, 3 * (i + n));
    }
    return this.jd;
  }
}

// Explicit render adapter. Only this function writes to the hierarchy.
// An anchor excludes the planets orbiting it. A center includes their masses
// and is the point used to weight this branch by the next enclosing pair.
export function placeGravityCenters(system: VisitSystem, gravity: ExoGravity): void {
  if (!system.hierarchy || !gravity.bodies.length) return;
  const offset = new Vector3();
  function place(group: Group) {
    const { anchor, center, children } = group;
    if (children) {
      const [a, b] = children;
      place(a);
      place(b);
      anchor.copy(a.center).lerp(b.center, b.mass / (a.mass + b.mass));
    } else anchor.copy(gravity.byKey.get(group.name)!.position);
    center.copy(anchor);
    for (const orbit of group.orbits) {
      const body = gravity.byKey.get(orbit.planet)!;
      if (body.mass) center.addScaledVector(offset.subVectors(body.position, anchor), body.mass / group.mass);
    }
  }
  place(system.hierarchy.root);
}
