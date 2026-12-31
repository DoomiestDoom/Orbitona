import { primaryGm } from './catalog.ts';
import { MOON_DATA } from './moonData.ts';
import { CHARON_GM, PLUTO_GM } from './pluto.ts';
import { SOLAR_DATA } from './solarData.ts';
import { systemFor } from './tnoSystems.ts';

// Spherical, nonrotating worlds. GM in km³/s² divided by mean radius
// squared gives km/s². Use each body's own GM, excluding its satellites.
function world({ name, radiusKm }: { name: string; radiusKm: number | null }, gm: number) {
  if (!radiusKm || !gm) throw new Error('Missing gravity data for ' + name);
  return { name, gravity: (1000 * gm) / radiusKm ** 2 };
}

const pluto = systemFor('Pluto')!;
export const worlds: readonly { name: string; gravity: number }[] = [
  ...[1, 2, 3, 9, 4].map((i) => world(SOLAR_DATA[i], primaryGm[i])),
  ...[501, 502, 503, 504, 602, 606, 801].map((id) => {
    const moon = MOON_DATA.find((m) => m.id === id)!;
    return world(moon, moon.gm);
  }),
  world(pluto.primary, PLUTO_GM),
  world(pluto.moons.find((m) => m.id === 901)!, CHARON_GM),
];

// Release from rest in vacuum with constant near-surface gravity. Clamp the
// clock at contact to retain the impact speed while the other object falls.
export function fall(gravity: number, height: number, seconds: number) {
  const duration = Math.sqrt((2 * height) / gravity);
  const time = Math.min(duration, Math.max(0, seconds));
  const landed = seconds >= duration;
  return {
    duration,
    height: landed ? 0 : Math.max(0, height - 0.5 * gravity * time ** 2),
    speed: gravity * time,
    landed,
  };
}

// From rest, the fraction of the drop covered is (time / duration)².
// Keep the exact times for seeking, even between two slider steps.
export function fallStops(duration: number) {
  return [
    { label: 'Half time', time: duration / 2, fallen: 0.25 },
    { label: 'Half height', time: duration / Math.SQRT2, fallen: 0.5 },
  ] as const;
}

// Toss straight up from ground level. In vacuum the descent mirrors the
// ascent. The speed fraction is zero at the peak and one at either endpoint.
export function toss(gravity: number, speed: number, seconds: number) {
  const peakTime = speed / gravity;
  const peakHeight = speed ** 2 / (2 * gravity);
  const duration = 2 * peakTime;
  const fraction = peakTime > 0 ? Math.min(1, Math.abs(1 - seconds / peakTime)) : 1;
  return {
    peakTime,
    peakHeight,
    duration,
    height: peakHeight * (1 - fraction ** 2),
    speed: speed * fraction,
    landed: seconds >= duration,
  };
}
