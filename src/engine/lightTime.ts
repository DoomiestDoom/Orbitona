import type { Vector3 } from 'three';
import { KM_PER_UNIT } from './solar.ts';
import type { SolarReading } from '../types.ts';

type Body = { id: number; name: string; solarIndex?: number; pos: Vector3 };

function separationKm(a: SolarReading['position'], b: SolarReading['position']) {
  const km = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * KM_PER_UNIT;
  return km > 0 && Number.isFinite(km) ? km : undefined;
}

// Copy all positions from the same simulation frame, including any edits.
// Keep the inspector's Earth distances independent of the experiment.
export function solarReadings(bodies: readonly Body[]): SolarReading[] {
  const earth = bodies.find((b) => b.solarIndex === 3)?.pos.toArray();
  const readings: SolarReading[] = [];
  for (const { id, name, solarIndex: index, pos } of bodies) {
    if (index === undefined) continue;
    const position = pos.toArray();
    const earthKm = earth && index !== 3 ? separationKm(position, earth) : undefined;
    readings.push({ id, name, index, position, earthKm });
  }
  return readings;
}

export function signalRoute(bodies: readonly SolarReading[], fromIndex = 3, toIndex?: number) {
  const origins = bodies.filter((body) => body.position.every(Number.isFinite));
  const origin = origins.find((body) => body.index === fromIndex)
    ?? origins.find((body) => body.index === 3)
    ?? origins.find((body) => body.index !== toIndex);
  if (!origin) return;
  const targets = origins.flatMap((body) => {
    const km = separationKm(origin.position, body.position);
    return km === undefined ? [] : [{ ...body, km }];
  });
  if (!targets.length) return;
  // Lead with the real-time round trip in the reference system.
  targets.sort((a, b) => Number(b.index === 9) - Number(a.index === 9));
  const target = targets.find((body) => body.index === toIndex) ?? targets[0];
  return { origins, origin, targets, target };
}

export const lightSeconds = (km: number) => km / 299792.458;

export function formatDelay(seconds: number) {
  if (seconds < 10) return seconds.toFixed(2) + ' s';
  const rounded = Math.round(seconds);
  const hours = Math.floor(rounded / 3600);
  const minutes = Math.floor(rounded / 60) % 60;
  return (
    (hours ? hours + ' h ' : '') +
    (hours || minutes ? minutes + ' min ' : '') +
    (rounded % 60) + ' s'
  );
}

// Compare the original times, even when two arrivals share a slider step
// or a rounded clock reading. Light keeps spreading until the echo returns.
export function pulseArrivals(targets: readonly (SolarReading & { km: number })[], oneWay: number, elapsed: number) {
  type Arrival = { time: number; bodies: SolarReading[] };
  let previous: Arrival | undefined;
  let current: Arrival | undefined;
  let next: Arrival | undefined;
  for (const body of targets) {
    const time = lightSeconds(body.km);
    if (time > 2 * oneWay) continue;
    if (time < elapsed) {
      if (!previous || time > previous.time) previous = { time, bodies: [] };
      if (time === previous.time) previous.bodies.push(body);
    } else if (time > elapsed) {
      if (!next || time < next.time) next = { time, bodies: [] };
      if (time === next.time) next.bodies.push(body);
    } else {
      current ??= { time, bodies: [] };
      current.bodies.push(body);
    }
  }
  return { previous, current, next };
}

export function formatArrivalGap(seconds: number) {
  if (seconds < 0.001) return 'under 0.001 s';
  return seconds < 10 ? seconds.toFixed(3) + ' s' : formatDelay(seconds);
}

// Each slider step spans 1/1000 of the round trip. Round before splitting
// minutes so the clock carries into the next minute instead of showing 60 s.
export function formatPulseElapsed(elapsed: number, duration: number) {
  if (duration < 10) return elapsed.toFixed(3) + ' s';
  if (duration >= 1000 || elapsed < 10) return formatDelay(elapsed);
  const digits = duration < 100 ? 2 : 1;
  const scale = 10 ** digits;
  const ticks = Math.round(elapsed * scale);
  const minutes = Math.floor(ticks / (60 * scale));
  const seconds = (ticks % (60 * scale)) / scale;
  return (minutes ? minutes + ' min ' : '') + seconds.toFixed(digits) + ' s';
}

// The Moon plays at real speed. For longer trips pick a readable time scale
// that keeps the complete demonstration under eight seconds.
export function pulseRate(oneWay: number) {
  const minimum = Math.max(1, (2 * oneWay) / 8);
  const unit = 10 ** Math.floor(Math.log10(minimum));
  return [1, 2, 5, 10].find((n) => n * unit >= minimum)! * unit;
}

// All one-way signals leave together. The selected destination replies
// immediately, while light keeps spreading to the other worlds.
export function pulseAt(targets: readonly { km: number }[], oneWay: number, elapsed: number) {
  const time = Math.max(0, Math.min(2 * oneWay, elapsed));
  const phase = time === 2 * oneWay ? 'received' : time === oneWay ? 'reply' : time < oneWay ? 'out' : 'back';
  const position = Math.min(time, 2 * oneWay - time) / oneWay;
  const progress = targets.map(({ km }) => Math.min(1, time / lightSeconds(km)));
  const reached = progress.filter((fraction) => fraction === 1).length;
  return { phase, position, progress, reached };
}
