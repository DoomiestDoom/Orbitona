import { Vector3 } from 'three';
import { dayOf, MAX_DAY, MIN_DAY, yearAt } from './calendar.ts';
import type { PlanetPaths } from './planetPaths.ts';
import { KM_PER_UNIT } from './solar.ts';
import { SOLAR_DATA } from './solarData.ts';

export type Approach = { index: number; day: number; km: number };
const firstYear = yearAt(MIN_DAY);
const lastYear = yearAt(MAX_DAY);

// Simultaneous geometric distance from Earth's center. As in PlanetPaths,
// Mars and the giant planets use their planet–moon system barycenters.
export function distanceKm(paths: PlanetPaths, index: number, day: number) {
  if (!(day >= MIN_DAY && day <= MAX_DAY)) throw new RangeError('Outside the DE440s calendar');
  return paths.positionAt(3, day).distanceTo(paths.positionAt(index, day)) * KM_PER_UNIT;
}

// Geometric view from Earth at the same instant as the distance graph.
// The projected Sun points toward the bright limb. In the Y-up scene,
// put J2000 ecliptic north at the top and measure clockwise from the right.
export function planetDisk(paths: PlanetPaths, index: number, day: number) {
  if (!(day >= MIN_DAY && day <= MAX_DAY)) throw new RangeError('Outside the DE440s calendar');
  if (!Number.isInteger(index) || index < 1 || index > 8 || index === 3)
    throw new RangeError('Expected a planet other than Earth');
  const planet = paths.positionAt(index, day);
  const toEarth = paths.positionAt(3, day).sub(planet);
  const km = toEarth.length() * KM_PER_UNIT;
  toEarth.normalize();
  const toSun = paths.positionAt(0, day).sub(planet).normalize();
  const right = new Vector3(0, 1, 0).cross(toEarth).normalize();
  const up = new Vector3().crossVectors(toEarth, right);
  return {
    km,
    illuminated: Math.max(0, Math.min(1, (1 + toEarth.dot(toSun)) / 2)),
    arcseconds: 2 * Math.asin(SOLAR_DATA[index].radiusKm / km) * (180 * 3600 / Math.PI),
    angle: Math.atan2(-toSun.dot(up), toSun.dot(right)),
  };
}

export function closestApproaches(paths: PlanetPaths, year: number): Approach[] {
  if (!Number.isInteger(year) || year < firstYear || year > lastYear) return [];
  const start = dayOf(year + '-01-01');
  const end = dayOf(year + 1 + '-01-01');
  const events: Approach[] = [];

  // Bracket every local minimum at one-day intervals. Include both January
  // firsts, then assign each refined instant to its year, even on Dec 31.
  const first = Math.max(MIN_DAY + 1, start);
  const last = Math.min(MAX_DAY - 1, end);
  for (const index of [1, 2, 4, 5, 6, 7, 8]) {
    const at = (day: number) => distanceKm(paths, index, day);
    let before = at(first - 1);
    let current = at(first);
    for (let t = first; t <= last; t++) {
      const after = at(t + 1);
      if (current <= before && current < after) {
        let lo = t - 1;
        let hi = t + 1;
        // Narrow the bracket to under one second without rounding the
        // distance or converting the TDB clock to a local time zone.
        while (hi - lo > 1 / 86400) {
          const third = (hi - lo) / 3;
          if (at(lo + third) < at(hi - third)) hi -= third;
          else lo += third;
        }
        const day = (lo + hi) / 2;
        if (day >= start && day < end) events.push({ index, day, km: at(day) });
      }
      before = current;
      current = after;
    }
  }
  return events.sort((a, b) => a.day - b.day);
}

// Keep the years a visitor explores for the lifetime of the preview. The
// list and both directions of travel share the same refined instants.
export function approachCalendar(paths: PlanetPaths) {
  const years = new Map<number, Approach[]>();
  function inYear(year: number) {
    if (!years.has(year)) years.set(year, closestApproaches(paths, year));
    return years.get(year)!;
  }
  function adjacent(event: Approach, direction: -1 | 1) {
    // Mercury can return within the year. Mars can skip two entire years.
    for (let year = yearAt(event.day); year >= firstYear && year <= lastYear; year += direction) {
      const matches = inYear(year).filter((other) =>
        other.index === event.index && (other.day - event.day) * direction > 0
      );
      if (matches.length) return direction > 0 ? matches[0] : matches.at(-1);
    }
  }
  return { inYear, adjacent };
}
