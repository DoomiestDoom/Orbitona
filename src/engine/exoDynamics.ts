import { Vector3 } from 'three';
import type { Host, Planet } from './exoplanets.ts';
import { AU_KM, SOLAR_DATA } from './solarData.ts';
import type { Elements } from './multipleTypes.ts';

const tau = 2 * Math.PI;
const rad = Math.PI / 180;
export const earthPerSun = SOLAR_DATA[0].gm / SOLAR_DATA[3].gm;
const solarMu = (SOLAR_DATA[0].gm * 86400 ** 2) / AU_KM ** 3; // AU³/day²

export interface ExoOrbit {
  planet: Planet;
  axis: number; // AU
  period: number; // days
  ecc: number;
  inc: number; // degrees
  omega: number; // degrees, planet convention
  epoch: number; // full Julian day, approximately TDB
  phase: 'transit' | 'periapsis' | 'elements' | 'illustrative';
  phaseKnown: boolean;
  massUsed: number | null; // Earth masses included in the host reflex
  axisDerived: boolean;
  periodDerived: boolean;
  notes: string[];
  mean: number; // mean anomaly in radians at epoch
  p: Vector3;
  q: Vector3;
}

export interface ExoSystem {
  host: Host;
  orbits: ExoOrbit[];
  omitted: { planet: Planet; reason: string }[];
  reflexCount: number;
  totalMass: number; // Earth masses of the host and included planets
  notes: string[];
}

const positive = (n: number | null): n is number => n !== null && n > 0 && Number.isFinite(n);
const wrap = (a: number) => a - tau * Math.round(a / tau);

// Effective Julian days of TAI−UTC steps, beginning at 10 s. Use only
// when the source explicitly says UTC. See docs/exoDynamics.md.
const utcSteps = [
  2441317.5, 2441499.5, 2441683.5, 2442048.5, 2442413.5, 2442778.5, 2443144.5, 2443509.5, 2443874.5,
  2444239.5, 2444786.5, 2445151.5, 2445516.5, 2446247.5, 2447161.5, 2447892.5, 2448257.5, 2448804.5,
  2449169.5, 2449534.5, 2450083.5, 2450630.5, 2451179.5, 2453736.5, 2454832.5, 2456109.5, 2457204.5,
  2457754.5,
];

function epochJD(raw: number | null, system: string | null) {
  // Ignore placeholders and reduced dates instead of guessing the omitted offset.
  if (raw === null || !Number.isFinite(raw) || raw < 2e6 || raw >= 3e6) return null;
  if (system?.endsWith('UTC') && raw >= utcSteps[0]) {
    let tai = 9;
    for (const step of utcSteps) if (raw >= step) tai++;
    return raw + (tai + 32.184) / 86400; // TT ≈ TDB to within 2 ms
  }
  return raw;
}

// M = E − e sin E is monotone on the bracket for every bound ellipse.
// Safeguard Newton's method for near-parabolic orbits close to periapsis.
export function eccentricAnomaly(mean: number, ecc: number) {
  const m = wrap(mean);
  if (ecc === 0 || m === 0) return m;
  let lo = -Math.PI,
    hi = Math.PI;
  let e = ecc < 0.8 ? m : Math.sign(m) * Math.PI;
  for (let i = 0; i < 60; i++) {
    const residual = e - ecc * Math.sin(e) - m;
    if (residual === 0) break;
    if (residual < 0) lo = e;
    else hi = e;
    const next = e - residual / (1 - ecc * Math.cos(e));
    if (Math.abs(next - e) < 1e-14) return next;
    e = next > lo && next < hi ? next : (lo + hi) / 2;
  }
  return e;
}

// Find the minimum projected separation nearest inferior conjunction.
// u = true anomaly + argument of periapsis. On the near side 0 < u < π.
// For an edge-on or circular orbit the minimum is exactly at u = π/2.
function conjunction(ecc: number, inc: number, omega: number) {
  const sin2 = Math.sin(inc) ** 2;
  const slope = (u: number) => {
    const s = Math.sin(u);
    return (
      ecc * Math.sin(u - omega) * (1 - sin2 * s * s) -
      sin2 * s * Math.cos(u) * (1 + ecc * Math.cos(u - omega))
    );
  };
  const mid = Math.PI / 2;
  let u = mid;
  if (ecc && sin2 < 1 && sin2 > 1e-14) {
    let lo = mid,
      hi = mid;
    while (lo > 0 && slope(lo) > 0) lo -= rad;
    while (hi < Math.PI && slope(hi) < 0) hi += rad;
    // A nearly face-on orbit might have no near-side minimum. In that
    // case retain the conventional conjunction longitude.
    if (lo > 0 && hi < Math.PI) {
      for (let i = 0; i < 42; i++) {
        u = (lo + hi) / 2;
        if (slope(u) < 0) lo = u;
        else hi = u;
      }
    }
  }
  const f = u - omega;
  const e = Math.atan2(Math.sqrt(1 - ecc ** 2) * Math.sin(f), ecc + Math.cos(f));
  return e - ecc * Math.sin(e);
}

// Keep the placeholder phase stable across visits and catalog reordering.
function illustrativePhase(name: string) {
  let hash = 0;
  for (const c of name) hash = Math.imul(hash + c.charCodeAt(0), 0x9e3779b1);
  return ((hash >>> 0) / 2 ** 32) * tau;
}

function fit(host: Host, planet: Planet, resolved?: Partial<Elements>): ExoOrbit | string {
  const notes: string[] = [];
  const stellar = (resolved || !planet.circumbinary) && positive(host.mass) ? host.mass : 0;
  const massUsed =
    stellar && positive(planet.mass) && (planet.massType === 'Mass' || planet.massType === 'Msin(i)/sin(i)')
      ? planet.mass
      : null;
  const mu = solarMu * (stellar + (massUsed ?? 0) / earthPerSun);
  const projected = /microlensing|imaging/i.test(planet.method);
  const measuredInc = planet.inc !== null && planet.inc >= 0 && planet.inc <= 180;
  const clockSource = planet.sources?.period ?? planet.reference;
  const otherAxis =
    !resolved?.axis && planet.supplemental?.includes('axis') && planet.sources?.axis !== clockSource;
  let period = resolved?.period ?? (positive(planet.period) ? planet.period : null);
  let axis = resolved?.axis ?? (positive(planet.axis) ? planet.axis : null);
  // For a period tied to the source epochs, use that same period to infer
  // scale in preference to a semimajor axis borrowed from a different fit.
  if (otherAxis && period && stellar) axis = null;
  if (projected && axis) {
    // Imaging fits with e and i in the same solution include a physical
    // semimajor axis. A projected separation alone cannot fix the orbit.
    if (measuredInc && planet.ecc !== null && !otherAxis)
      notes.push('The orbital fit uses a limited arc. Its scale may be uncertain.');
    else if (period && stellar) axis = null;
    else return 'The separation may be projected. There is too little information to infer an orbital scale.';
  }
  const axisDerived = axis === null;
  const periodDerived = period === null;
  if (period && !axis && mu) {
    axis = Math.cbrt(mu * (period / tau) ** 2);
    notes.push('Orbit size inferred from period and mass.');
  }
  if (axis && !period && mu) {
    period = tau * Math.sqrt(axis ** 3 / mu);
    notes.push('Period inferred from orbit size and mass.');
  }
  if (!positive(period) || !positive(axis))
    return planet.circumbinary
      ? 'A binary orbit needs both period and size or the combined stellar mass.'
      : 'Missing orbital period or size and insufficient data to derive it.';
  if (mu && !axisDerived && !periodDerived) {
    const expected = Math.cbrt(mu * (period / tau) ** 2);
    if (axis > expected * 1.25 || expected > axis * 1.25)
      notes.push(
        'Published orbit size and period disagree with the adopted mass. Both values are shown as reported.',
      );
  }
  const ecc = resolved?.ecc ?? planet.ecc ?? 0;
  if (!Number.isFinite(ecc) || ecc < 0 || ecc >= 1)
    return 'The eccentricity does not define a bound ellipse.';
  if (planet.ecc === null && resolved?.ecc === undefined) notes.push('Circular orbit assumed.');
  const inc = resolved?.inc ?? (measuredInc ? planet.inc! : 90);
  if (!measuredInc && resolved?.inc === undefined) notes.push('Edge-on inclination assumed.');
  const i = inc * rad;
  const transit = epochJD(planet.transit, planet.timeRef);
  const peri = epochJD(planet.peri, planet.timeRef);
  const measuredOmega = planet.omega !== null && Number.isFinite(planet.omega);
  let w =
    resolved?.omega !== undefined ? resolved.omega * rad : measuredOmega ? wrap(planet.omega! * rad) : 0;
  let phase: ExoOrbit['phase'] = 'illustrative';
  let epoch = 2451545;
  let mean = illustrativePhase(planet.name);

  if (resolved?.epoch !== undefined && resolved.mean !== undefined) {
    epoch = resolved.epoch;
    mean = resolved.mean * rad;
    phase = resolved.illustrative ? 'illustrative' : 'elements';
  } else if (transit !== null) {
    phase = 'transit';
    epoch = transit;
    if (planet.method === 'Radial Velocity')
      notes.push('The conjunction epoch alone does not establish a visible transit.');
    if (ecc && peri !== null) {
      const atTransit = tau * (((transit - peri) % period) / period);
      if (measuredOmega) {
        // NASA preserves both stellar and planetary ω conventions. Resolve
        // the 180° ambiguity using the two epochs from this same solution.
        const error = (angle: number) => Math.abs(wrap(conjunction(ecc, i, angle) - atTransit));
        if (error(w + Math.PI) < error(w)) {
          w += Math.PI;
          notes.push('Periapsis angle reversed by 180° for closer agreement with conjunction.');
        }
        if (error(w) > 0.01 * tau)
          notes.push('The two epochs disagree by over 1% of a cycle. Conjunction sets the clock.');
      } else {
        const e = eccentricAnomaly(atTransit, ecc);
        const f = Math.atan2(Math.sqrt(1 - ecc * ecc) * Math.sin(e), Math.cos(e) - ecc);
        w = Math.PI / 2 - f;
        notes.push('Periapsis direction estimated from both epochs at conjunction.');
      }
    }
    mean = conjunction(ecc, i, w);
  } else if (peri !== null && ecc > 0) {
    phase = 'periapsis';
    epoch = peri;
    mean = 0;
  }
  // Agol's TRAPPIST-1 angles were reconstructed from the planet eccentricity vectors.
  if (
    resolved?.omega === undefined &&
    ecc &&
    (transit === null || peri === null) &&
    planet.sources?.omega !== 'Agol et al. 2021, Table 2'
  )
    notes.push(
      measuredOmega
        ? 'Published periapsis angle used as planetary. Its convention may differ by 180°.'
        : 'Periapsis direction assumed.',
    );
  if (phase === 'illustrative')
    notes.push('No usable phase reference. Position along the orbit is illustrative.');
  if (planet.ttv) notes.push('Transit timing variations are not modeled.');
  if (planet.circumbinary && !resolved) notes.push('The binary is represented by a single center.');
  if (resolved && resolved.node === undefined)
    notes.push('Orbital node assumed. The relative tilt may be unknown.');
  if (resolved && planet.circumbinary && phase === 'transit')
    notes.push('A transit of a moving star only approximates conjunction with the binary center.');
  if (planet.massType === 'Msini') notes.push('Minimum mass excluded from stellar motion.');

  // +Z points to the observer. The unmeasured node is along +X. P and Q
  // include the semiaxes, allowing the line and moving body to share a basis.
  const { p, q } = orbitalBasis(axis, ecc, i, w, (resolved?.node ?? 0) * rad);
  return {
    planet,
    axis,
    period,
    ecc,
    inc,
    omega: (((w / rad) % 360) + 360) % 360,
    epoch,
    phase,
    phaseKnown: phase !== 'illustrative',
    massUsed,
    axisDerived,
    periodDerived,
    notes,
    mean,
    p,
    q,
  };
}

export function assembleSystem(host: Host, resolved?: Record<string, Partial<Elements>>): ExoSystem {
  const orbits: ExoOrbit[] = [];
  const omitted: ExoSystem['omitted'] = [];
  const notes: string[] = [];
  let totalMass = positive(host.mass) ? earthPerSun * host.mass : 0;
  let reflexCount = 0;
  for (const planet of host.planets) {
    const orbit = fit(host, planet, resolved && (resolved[planet.name] ?? {}));
    if (typeof orbit === 'string') {
      omitted.push({ planet, reason: orbit });
      continue;
    }
    orbits.push(orbit);
    if (orbit.massUsed !== null) {
      totalMass += orbit.massUsed;
      reflexCount++;
    }
  }
  if (orbits.length)
    notes.push('Keplerian paths with a common sky node. Published epochs approximate observed timing.');
  if (host.stars > 1) notes.push('Companion stars are unresolved.');
  if (orbits.length && !reflexCount) notes.push('No reliable mass pair for stellar motion.');
  else if (reflexCount && reflexCount < host.planets.length)
    notes.push('Only planets with usable masses and orbits contribute to stellar motion.');
  return { host, orbits, omitted, reflexCount, totalMass, notes };
}

export type KeplerPath = Pick<ExoOrbit, 'p' | 'q' | 'ecc' | 'period' | 'mean' | 'epoch' | 'axis'>;

function orbitalBasis(axis: number, ecc: number, i: number, w: number, node: number) {
  const c = Math.cos(w),
    s = Math.sin(w);
  const toward = new Vector3(0, 0, 1);
  const p = new Vector3(c, s * Math.cos(i), s * Math.sin(i))
    .applyAxisAngle(toward, node)
    .multiplyScalar(axis);
  const q = new Vector3(-s, c * Math.cos(i), c * Math.sin(i))
    .applyAxisAngle(toward, node)
    .multiplyScalar(axis * Math.sqrt(1 - ecc ** 2));
  return { p, q };
}

export function relativeOrbit({ axis, period, ecc, inc, omega, node, mean, epoch }: Elements): KeplerPath {
  return {
    axis,
    period,
    ecc,
    epoch,
    mean: mean * rad,
    ...orbitalBasis(axis, ecc, inc * rad, omega * rad, node * rad),
  };
}

function evaluate(orbit: KeplerPath, e: number, out: Vector3) {
  return out
    .copy(orbit.p)
    .multiplyScalar(Math.cos(e) - orbit.ecc)
    .addScaledVector(orbit.q, Math.sin(e));
}

// Keep the preview's fractional days separate. At a distant epoch adding
// them to the Julian date first can make a short orbit jump by whole days.
export function meanAnomaly(orbit: KeplerPath, jd: number, offset = 0) {
  const turns = ((jd - orbit.epoch) % orbit.period) / orbit.period;
  return orbit.mean + tau * (turns + (offset % orbit.period) / orbit.period);
}

// AU relative to the host at the specified full Julian date.
export function orbitPosition(orbit: KeplerPath, jd: number, out = new Vector3(), offset = 0) {
  return evaluate(orbit, eccentricAnomaly(meanAnomaly(orbit, jd, offset), orbit.ecc), out);
}

// For r = P (cos E − e) + Q sin E, dE/dt = n / (1 − e cos E).
// Recover E from the same position used by the renderer. This preserves the
// fitted velocity even when the catalog's period and mass are inconsistent.
export function orbitState(path: KeplerPath, jd: number) {
  const position = orbitPosition(path, jd);
  const c = position.dot(path.p) / path.p.lengthSq() + path.ecc;
  const s = position.dot(path.q) / path.q.lengthSq();
  const velocity = path.q
    .clone()
    .multiplyScalar(c)
    .addScaledVector(path.p, -s)
    .multiplyScalar((2 * Math.PI) / (path.period * (1 - path.ecc * c)));
  return { position, velocity };
}

// Uniform eccentric-anomaly sampling for the path, not equal time steps.
export function orbitPoint(orbit: KeplerPath, fraction: number, out = new Vector3()) {
  return evaluate(orbit, tau * fraction, out);
}

// The published orbits are host-relative. Their weighted sum uses a single
// denominator for the host and all usable masses, never a sum of pair offsets.
export function hostPosition(system: ExoSystem, jd: number, out = new Vector3()) {
  out.set(0, 0, 0);
  if (!system.reflexCount) return out;
  const point = new Vector3();
  for (const orbit of system.orbits) {
    if (orbit.massUsed !== null)
      out.addScaledVector(orbitPosition(orbit, jd, point), -orbit.massUsed / system.totalMass);
  }
  return out;
}

// Approximate uncertainty in cycles, assuming independent period and epoch
// errors. No estimate when either uncertainty is absent.
export function phaseUncertainty(orbit: ExoOrbit, jd: number) {
  const { periodError, epochError } = orbit.planet;
  if (
    orbit.phase === 'elements' ||
    !orbit.phaseKnown ||
    orbit.periodDerived ||
    !positive(periodError) ||
    !positive(epochError)
  )
    return null;
  const cycles = (jd - orbit.epoch) / orbit.period;
  return Math.hypot(epochError, cycles * periodError) / orbit.period;
}
