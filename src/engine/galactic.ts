import { Vector3 } from 'three';
import { KM_PER_UNIT } from './solar.ts';
import { skyDirection } from './skyCoordinates.ts';
import { AU_KM } from './solarData.ts';

// Distances, reflex motion of Sgr A*, potential and uncertainties: docs/galactic.md.
// +X points inward along the disk at the Sun, +Y along rotation, +Z north.
export const KPC_KM = (648000000 * AU_KM) / Math.PI;
const MYR_DAYS = 365.25e6;
const KPC_PER_MYR = (MYR_DAYS * 86400) / KPC_KM; // per km/s
const distance = 8.277; // kpc along the line of sight
export const SOLAR_HEIGHT_PC = 20.8;
const height = SOLAR_HEIGHT_PC / 1000;
export const GALACTIC_RADIUS_KPC = Math.sqrt(distance ** 2 - height ** 2);
const sinTilt = height / distance;
const cosTilt = GALACTIC_RADIUS_KPC / distance;

// Oyama et al. (2024). Reverse both angular components to obtain the
// Solar System's transverse motion. Only X needs a separate radial estimate.
const kmPerSecPerMasYr = (distance * AU_KM) / (365.25 * 86400);
const inward = 11.1;
const position = new Vector3(-GALACTIC_RADIUS_KPC, 0, height);
const velocity = new Vector3(
  inward,
  6.391 * kmPerSecPerMasYr,
  (0.23 * kmPerSecPerMasYr - inward * sinTilt) / cosTilt,
);
export const GALACTIC_SPEED_KMS = velocity.length();

// Time of first azimuthal return in this potential, computed independently
// with Gala and DOP853. The radial and vertical coordinates do not repeat.
export const GALACTIC_PERIOD_MYR = 241.20929067;

// Anchor the sightline at Sgr A* at J2026.0. Project the IAU north pole
// onto its tangent plane, then account for our height above the physical disk.
const sight = skyDirection(266.41679758, -29.00785482);
const axisY = skyDirection(192.85947789477606, 27.128252414968028).cross(sight).normalize();
const north = sight.clone().cross(axisY);
const axisX = sight.clone().multiplyScalar(cosTilt).addScaledVector(north, sinTilt);
const axisZ = north.multiplyScalar(cosTilt).addScaledVector(sight, -sinTilt);

// Rotate a Galactocentric vector to the scene's J2000 ecliptic (X,Z,-Y)
// axes. Preserve its units and magnitude, with no translation of the origin.
export function galacticToScene({ x, y, z }: Vector3, out = new Vector3()) {
  return out.copy(axisX).multiplyScalar(x).addScaledVector(axisY, y).addScaledVector(axisZ, z);
}

// Gala MilkyWayPotential v2. Miyamoto–Nagai expansion masses (solar masses)
// and radial scales (kpc) from its MN3 exponential disk. The signed terms
// are evaluated together. The combined disk has positive density.
const disk = [
  [7.872306998700792e9, 1.5259431976529216],
  [-2.7562522194433154e11, 6.782764436261113],
  [3.206184188979487e11, 5.894799616164217],
];
const b = 0.20663742603550295;
const G = 4.300917270036279e-6; // kpc (km/s)^2 per solar mass

// Return km/s per Myr. The Hernquist bulge and nucleus and the NFW halo
// are spherical. The flattened disk supplies additional vertical restoring force.
function acceleration({ x, y, z }: Vector3) {
  const planarSq = x * x + y * y;
  const r = Math.sqrt(planarSq + z * z);
  const u = r / 15.626;
  const halo = (5.5427e11 * (Math.log1p(u) - u / (1 + u))) / r ** 3;
  const bulge = 5e9 / (r * (r + 1) ** 2);
  const nucleus = 1.8142e9 / (r * (r + 0.0688867) ** 2);
  let radial = halo + bulge + nucleus;
  let vertical = radial;
  const h = Math.sqrt(z * z + b * b);
  for (const [mass, scale] of disk) {
    const f = mass / (planarSq + (scale + h) ** 2) ** 1.5;
    radial += f;
    vertical += (f * (scale + h)) / h;
  }
  return new Vector3(x * radial, y * radial, z * vertical).multiplyScalar(-G * KPC_PER_MYR);
}

// Short trails use a local expansion of velocity. Subtracting absolute
// kpc positions would lose the small curvature term at short intervals.
// Recenter the expansion for distant dates, once per frame for all tracks.
function expansion(day: number, pos: Vector3, vel: Vector3) {
  const h = 1e-4; // Myr
  const jerk = acceleration(pos.clone().addScaledVector(vel, h * KPC_PER_MYR))
    .sub(acceleration(pos.clone().addScaledVector(vel, -h * KPC_PER_MYR)))
    .multiplyScalar(0.5 / h);
  return { day, vel, acc: acceleration(pos), jerk };
}

const initial = expansion(0, position, velocity);
let recent = initial;
function localMotion(day: number) {
  if (day <= MYR_DAYS / 1000) return initial;
  // Keep the local velocity and curvature at one billion years for more
  // distant illustrations. The static potential has no predictive value
  // on these time scales. Never integrate unbounded calendar inputs.
  const epoch = Math.min(day, 1000 * MYR_DAYS);
  if (epoch !== recent.day) {
    const { pos, vel } = integrate(epoch / MYR_DAYS);
    recent = expansion(epoch, pos, vel);
  }
  return recent;
}

export function galacticVelocity(day = 0, out = new Vector3()) {
  const { vel, acc, jerk, day: epoch } = localMotion(day);
  const t = epoch === 0 ? day / MYR_DAYS : 0;
  out
    .copy(vel)
    .addScaledVector(acc, t)
    .addScaledVector(jerk, (t * t) / 2);
  return galacticToScene(out, out); // km/s in scene axes
}

// SSB(t + deltaDays) − SSB(t) in scene length units, for adding directly
// to a barycentric planet position. The midpoint formula integrates v(t).
export function translation(deltaDays: number, relativeToDay = 0, out = new Vector3()) {
  const { vel, acc, jerk, day: epoch } = localMotion(relativeToDay);
  const t = ((epoch === 0 ? relativeToDay : 0) + deltaDays / 2) / MYR_DAYS;
  out
    .copy(vel)
    .addScaledVector(acc, t)
    .addScaledVector(jerk, (t * t) / 2 + (deltaDays / MYR_DAYS) ** 2 / 24);
  return galacticToScene(out, out).multiplyScalar((deltaDays * 86400) / KM_PER_UNIT);
}

type State = { pos: Vector3; vel: Vector3 };
const forward = [{ pos: position, vel: velocity }];
const backward = [forward[0]];
const step = 0.125; // Myr

// Fourth-order Runge–Kutta in the smooth, time-independent Galactic field.
function advance({ pos, vel }: State, dt: number): State {
  const d = dt * KPC_PER_MYR;
  const a1 = acceleration(pos);
  const v2 = vel.clone().addScaledVector(a1, dt / 2);
  const a2 = acceleration(pos.clone().addScaledVector(vel, d / 2));
  const v3 = vel.clone().addScaledVector(a2, dt / 2);
  const a3 = acceleration(pos.clone().addScaledVector(v2, d / 2));
  const v4 = vel.clone().addScaledVector(a3, dt);
  const a4 = acceleration(pos.clone().addScaledVector(v3, d));
  return {
    pos: pos
      .clone()
      .addScaledVector(vel, d / 6)
      .addScaledVector(v2, d / 3)
      .addScaledVector(v3, d / 3)
      .addScaledVector(v4, d / 6),
    vel: vel
      .clone()
      .addScaledVector(a1, dt / 6)
      .addScaledVector(a2, dt / 3)
      .addScaledVector(a3, dt / 3)
      .addScaledVector(a4, dt / 6),
  };
}

// Myr relative to the solar epoch. Sample in either direction without
// depending on the order of requests or accumulating animation frame error.
export function galacticOrbit(myr: number): State {
  if (!Number.isFinite(myr) || Math.abs(myr) > 300) throw new RangeError('Galactic model spans ±300 Myr');
  return integrate(myr);
}

// Use the same clock for the overhead path and all three profiles.
// Each ~0.34 Myr interval is short compared with the spacing between
// successive events on any one curve. Refine the jumps against the model.
export function galacticTurn() {
  const steps = 720;
  const samples = Array.from({ length: steps + 1 }, (_, i) => {
    const time = (GALACTIC_PERIOD_MYR * i) / steps;
    return { time, ...galacticOrbit(time) };
  });
  function roots(value: (state: State) => number) {
    const events = [];
    let positive = value(samples[0]) > 0;
    for (let i = 1; i <= steps; i++) {
      if ((value(samples[i]) > 0) === positive) continue;
      let lo = samples[i - 1].time;
      let hi = samples[i].time;
      for (let j = 0; j < 32; j++) {
        const mid = (lo + hi) / 2;
        if ((value(galacticOrbit(mid)) > 0) === positive) lo = mid;
        else hi = mid;
      }
      events.push({ time: (lo + hi) / 2, falling: positive });
      positive = !positive;
    }
    return events;
  }
  // Half the derivatives of squared 3D distance and speed, up to positive
  // unit factors. In a flattened disk their zeros need not coincide.
  const distanceTurns = roots(({ pos, vel }) => pos.dot(vel));
  const speedTurns = roots(({ pos, vel }) => vel.dot(acceleration(pos)));
  const crossings = roots(({ pos }) => pos.z).map(({ time }) => time);
  return { samples, crossings, distanceTurns, speedTurns };
}

function integrate(myr: number): State {
  const cache = myr < 0 ? backward : forward;
  const dt = myr < 0 ? -step : step;
  const i = Math.floor(myr / dt);
  while (cache.length <= i) cache.push(advance(cache.at(-1)!, dt));
  const state = cache[i];
  const remainder = myr - i * dt;
  if (remainder) return advance(state, remainder);
  return { pos: state.pos.clone(), vel: state.vel.clone() };
}
