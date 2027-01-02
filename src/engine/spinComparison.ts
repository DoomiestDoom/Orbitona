import { formatSpinTime, solarRotationInfo, solarSpin } from './solarRotation.ts';
import { SOLAR_DATA } from './solarData.ts';
import type { Disk, SizeBody } from './sizeComparison.ts';

// A retrograde turn still takes positive time. Compare sidereal periods,
// independent of the direction of spin or the latitude of the markers.
export function closestPeriods(matches: readonly SizeBody[], reference: number) {
  const hours = solarRotationInfo(reference).periodHours;
  const gap = (body: SizeBody) => Math.abs(solarRotationInfo(body.index).periodHours - hours);
  return matches.filter((body) => body.kind === 'solar' && body.index !== reference)
    .sort((a, b) => gap(a) - gap(b));
}

export function formatSpinPeriod(index: number) {
  const { periodHours } = solarRotationInfo(index);
  return formatSpinTime(periodHours, periodHours, 'd');
}

export function formatPeriodDifference(index: number, reference: number) {
  const delta = solarRotationInfo(index).periodHours - solarRotationInfo(reference).periodHours;
  if (delta === 0) return 'Same period';
  const hours = Math.abs(delta);
  const time = hours < 1 ? Math.round(hours * 60) + ' min' : formatSpinTime(hours, hours, 'd');
  return time + (delta < 0 ? ' shorter' : ' longer');
}

// Stop when the faster body completes a sidereal turn. This keeps even
// Jupiter vs Venus legible without changing either body's relative speed.
export function spinPair(a: number, b: number) {
  const [first, second] = solarRotationInfo(a).periodHours < solarRotationInfo(b).periodHours
    ? [a, b] : [b, a];
  const duration = solarRotationInfo(first).periodHours;
  return { first, second, duration };
}

// The comparison draws mean-radius spheres edge-on. A parallel projects
// to a chord. Its radius, not the full globe's, sets the point's speed.
export function spinParallel(index: number, latitude: number) {
  const radians = latitude * Math.PI / 180;
  const radius = Math.abs(latitude) === 90 ? 0 : Math.cos(radians);
  // SVG y increases downwards. On retrograde worlds north is opposite
  // the angular momentum arrow, just as it is on the globe's texture.
  const y = (solarRotationInfo(index).retrograde ? 1 : -1) * Math.sin(radians);
  const kmh = radius * SOLAR_DATA[index].radiusKm * Math.abs(solarSpin(index)) / 24;
  return { radius, y, kmh };
}

const speed = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const slowSpeed = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

export function formatSpinSpeed(kmh: number) {
  return (kmh < 100 ? slowSpeed : speed).format(kmh) + ' km/h';
}

// Below 10 hours, each of the 1000 slider steps spans less than 0.01 h.
// All current comparisons shown in days span more than 10 days.
export function formatSpinElapsed(hours: number, span: number) {
  return span < 10 ? hours.toFixed(3) + ' h' : formatSpinTime(hours, span);
}

// Across 1000 slider steps, spans below 10° advance by less than 0.01°
// per step, and those below 1° by less than 0.001°.
export function formatSpinAngle(degrees: number, span: number) {
  return degrees.toFixed(span < 1 ? 4 : span < 10 ? 3 : 2) + '°';
}

export function spinPose(index: number, hours: number) {
  const { tiltDegrees, retrograde } = solarRotationInfo(index);
  // Show each orbit edge-on with its normal up. The arrow points along
  // angular momentum, whereas the texture's north pole is the IAU pole.
  // For retrograde spin these are opposites and the spin rate is negative.
  const roll = (retrograde ? Math.PI : 0) - tiltDegrees * Math.PI / 180;
  const phase = solarSpin(index) * hours / 24;
  const angle = Math.abs(phase);
  return {
    roll, phase, tiltDegrees,
    degrees: angle * 180 / Math.PI,
    marker: Math.sin(angle),
    behind: Math.cos(angle) < 0,
  };
}

// Each cell reserves space beyond the poles for the arrow and a label.
export function spinLayout(width: number, height: number) {
  const vertical = height > width + 24;
  const w = vertical ? width : width / 2;
  const h = vertical ? height / 2 : height;
  const available = h - Math.min(26, h / 4);
  const radius = Math.min(w, available) / 2.4;
  const disk = (i: number): Disk => ({
    x: w * (vertical ? 0.5 : i + 0.5),
    y: available / 2 + (vertical ? h * i : 0),
    radius,
  });
  return { disks: [disk(0), disk(1)] as [Disk, Disk], vertical };
}
