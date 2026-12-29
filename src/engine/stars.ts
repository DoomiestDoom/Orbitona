import type { Vector3 } from 'three';
import catalog from './starCatalog.json' with { type: 'json' };
import { skyDirection } from './skyCoordinates.ts';

// HYG 4.1 (David Nash, CC BY-SA 4.0), supplemented as described in docs/stars.md.
export interface Star {
  id: string;
  name: string;
  aliases: string[];
  hip: number | null;
  distanceLy: number | null;
  magnitude: number | null;
  spectral: string | null;
  constellation: string;
  /** B−V color index in magnitudes. */
  bv: number | null;
  raDeg: number;
  decDeg: number;
  /** Unit vector in the same axes as the projected J2000 sky. */
  direction: Vector3;
}

type StarRow = [
  hyg: number | string,
  hip: number | null,
  hd: number | null,
  hr: number | null,
  gl: string,
  proper: string,
  bayer: string,
  flam: number | null,
  con: string,
  raDeg: number,
  decDeg: number,
  distanceLy: number | null,
  magnitude: number | null,
  spectral: string | null,
  bv: number | null,
];

const greek =
  'Alpha Beta Gamma Delta Epsilon Zeta Eta Theta Iota Kappa Lambda Mu Nu Xi Omicron Pi Rho Sigma Tau Upsilon Phi Chi Psi Omega'.split(
    ' ',
  );
const letters = 'αβγδεζηθικλμνξοπρστυφχψω';
const bayerNames = new Map(greek.map((name) => [name.slice(0, 3), name]));
const constellations: Record<string, string[]> = catalog.constellations;

// A familiar label in the first slot, followed by any additional search names.
// HYG's proper names are always kept, including Rigil Kentaurus and Toliman.
const labels: Record<string, string[]> = {
  'Gl 559A': ['Alpha Centauri A', 'Alpha Centauri', 'Alpha Cen A', 'Alpha Cen'],
  'Gl 559B': ['Alpha Centauri B', 'Alpha Cen B'],
  'Gl 551': ['Proxima Centauri', 'Alpha Centauri C', 'Alpha Cen C'],
  'Gl 244A': ['Sirius', 'Sirius A', 'Dog Star'],
  'Gl 244B': ['Sirius B'],
  'Gl 280A': ['Procyon', 'Procyon A'],
  'Gl 280B': ['Procyon B'],
  'Gl 65A': ['BL Ceti', 'Luyten 726-8 A'],
  'Gl 65B': ['UV Ceti', 'Luyten 726-8 B'],
  'Gl 15A': ['Groombridge 34 A'],
  'Gl 15B': ['Groombridge 34 B'],
  'Gl 66A': ['p Eridani A'],
  'Gl 66B': ['p Eridani B'],
  'Gl 820A': ['61 Cygni A'],
  'Gl 820B': ['61 Cygni B'],
  'Gl 860A': ['Kruger 60 A'],
  'Gl 860B': ['Kruger 60 B'],
  'alf PsA C': ['Fomalhaut C', 'Alpha Piscis Austrini C'],
  'chi Dra B': ['Chi Draconis B'],
  'mu. Her Ab': ['Mu Herculis Ab'],
  'ksi UMa Ab': ['Xi Ursae Majoris Ab'],
  'ksi UMa Bb': ['Xi Ursae Majoris Bb'],
  Polaris: ['Polaris', 'North Star'],
  'TRAPPIST-1': ['TRAPPIST-1', '2MASS J23062928-0502285', 'EPIC 246199087'],
};

function decodeStar(row: StarRow): Star {
  const [hyg, hip, hd, hr, gl, proper, bayer, flam, con, raDeg, decDeg, distanceLy, magnitude, spectral, bv] =
    row;
  const [constellation, genitive] = constellations[con];
  const names = new Set(labels[gl] ?? labels[proper]);
  if (proper) names.add(proper);
  if (bayer) {
    const [short, suffix = ''] = bayer.split('-');
    const letter = (bayerNames.get(short) ?? short) + suffix;
    names.add(`${letter} ${genitive}`);
    names.add(`${letter} ${con}`);
    names.add(`${bayer} ${con}`);
  }
  if (flam) names.add(`${flam} ${genitive}`).add(`${flam} ${con}`);
  if (gl) names.add(gl).add(gl.replace(/^Gl /, 'GJ ')).add(gl.replace(/^Gl /, 'Gliese '));
  if (hip) names.add(`HIP ${hip}`);
  if (hd) names.add(`HD ${hd}`);
  if (hr) names.add(`HR ${hr}`);
  if (typeof hyg === 'number') names.add(`HYG ${hyg}`);
  const [name, ...aliases] = names;

  return {
    id: hip ? `hip-${hip}` : typeof hyg === 'number' ? `hyg-${hyg}` : hyg,
    name,
    aliases,
    hip,
    distanceLy,
    magnitude,
    spectral,
    constellation,
    bv,
    raDeg,
    decDeg,
    direction: skyDirection(raDeg, decDeg),
  };
}

function buildCatalog(rows: StarRow[]) {
  const stars = rows.map(decodeStar);
  // Nine pairs share a Bayer or Flamsteed designation. Keep the original
  // searchable and qualify only ambiguous labels in the results list.
  const counts = new Map<string, number>();
  for (const { name } of stars) counts.set(name, (counts.get(name) ?? 0) + 1);
  for (const star of stars) {
    if (counts.get(star.name) === 1) continue;
    const hr = star.aliases.find((alias) => alias.startsWith('HR '));
    star.aliases.unshift(star.name);
    star.name += ` (${hr ?? star.id})`;
  }
  return stars;
}

/** Beyond the Sun, ordered by increasing apparent visual magnitude. */
export const STARS: Star[] = buildCatalog(catalog.stars as StarRow[]);

// Approximate B−V tints shared by the finder and the 3D neighborhood.
export function starTint(bv: number | null) {
  if (bv === null) return '#d5dff4';
  if (bv < 0) return '#a3cfff';
  if (bv < 0.38) return '#d1e7ff';
  if (bv < 0.82) return '#fff3cd';
  if (bv < 1.35) return '#ffc18a';
  return '#ff9879';
}

export function catalogKey(value: string) {
  return value
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[α-ω]/g, (symbol) => greek[letters.indexOf(symbol)]?.toLowerCase() ?? '')
    // Keep decimal points in catalog IDs and fragments: GJ 34.1 and GJ 341 are different stars.
    .replace(/(\d\.(?=\d))|[^a-z0-9]/g, '$1');
}

// Preserve the case of the last designation character when catalog keys tie.
export function catalogSuffix(value: string) {
  return value.normalize('NFKD').replace(/[^a-z0-9]/gi, '').at(-1);
}

const index = STARS.map((star) => ({
  names: [star.name, ...star.aliases].map(catalogKey),
  constellation: catalogKey(star.constellation),
}));

/** Rank exact, prefix and substring matches, brightest first within each group. */
export function searchStars(query: string): Star[] {
  const term = catalogKey(query);
  if (!term) return query.trim() ? [] : STARS;
  const exact: Star[] = [],
    prefixes: Star[] = [],
    partial: Star[] = [];
  for (let i = 0; i < index.length; ++i) {
    const { names, constellation } = index[i];
    const star = STARS[i];
    if (names.includes(term) || constellation === term || star.hip?.toString() === term) exact.push(star);
    else if (names.some((n) => n.startsWith(term)) || constellation.startsWith(term)) prefixes.push(star);
    else if (names.some((n) => n.includes(term)) || constellation.includes(term)) partial.push(star);
  }
  return exact.concat(prefixes, partial);
}

export const starOrders = ['Highlights', 'Nearest', 'Brightest'] as const;
export type StarOrder = (typeof starOrders)[number];

const constellationNames = new Map(Object.values(constellations).map(([name]) => [catalogKey(name), name]));
const highlights = [
  'Proxima Centauri',
  'Alpha Centauri A',
  "Barnard's Star",
  'Sirius',
  'Vega',
  'Polaris',
  'Betelgeuse',
  'TRAPPIST-1',
].map((name) => STARS.find((star) => star.name === name)!).filter(Boolean);

function matchingStars(query: string, order: StarOrder | PairOrder): Star[] {
  if (order === 'Highlights' && !query.trim()) return highlights;
  // A complete constellation name scopes the list. Otherwise sorting a search
  // for Taurus by distance would put Proxima Centauri (in Centaurus) first.
  const region = constellationNames.get(catalogKey(query));
  return region ? STARS.filter((s) => s.constellation === region) : searchStars(query);
}

export function browseStars(query: string, order: StarOrder): Star[] {
  const matches = matchingStars(query, order);
  if (order === 'Highlights') return matches;

  // Smaller apparent magnitudes are brighter. Keep unmeasured stars searchable
  // at the end and never reorder STARS, which shares positions with the index.
  const field = order === 'Nearest' ? 'distanceLy' : 'magnitude';
  return matches.slice().sort((a, b) =>
    a[field] === b[field] ? 0 : (a[field] ?? Infinity) - (b[field] ?? Infinity),
  );
}

export const pairOrders = ['Highlights', 'Sky angle', '3D gap'] as const;
export type PairOrder = (typeof pairOrders)[number];

/** Separation on the J2000 sphere and between the two fixed catalog positions.
 * atan2 preserves tiny angles between companions and angles close to 180°. */
export function starSeparation(a: Star, b: Star) {
  const cross = a.direction.clone().cross(b.direction).length();
  const angle = Math.atan2(cross, a.direction.dot(b.direction)) * (180 / Math.PI);
  const gap =
    a.distanceLy === null || b.distanceLy === null
      ? null
      : a.direction.clone().multiplyScalar(a.distanceLy).addScaledVector(b.direction, -b.distanceLy).length();
  return { angle, gap };
}

export function compareStars(reference: Star, query: string, order: PairOrder) {
  // Retain name ranking, constellation boundaries and the original highlights.
  const stars = matchingStars(query, order).filter((star) => star.id !== reference.id);
  if (order === 'Highlights') return stars;
  const pairs = stars.map((star) => ({ star, ...starSeparation(reference, star) }));
  if (order === 'Sky angle') pairs.sort((a, b) => a.angle - b.angle);
  if (order === '3D gap')
    pairs.sort((a, b) => (a.gap === b.gap ? 0 : (a.gap ?? Infinity) - (b.gap ?? Infinity)));
  return pairs.map(({ star }) => star);
}

export function skyAngleLabel(degrees: number) {
  if (degrees === 0) return 'Unresolved';
  if (degrees < 0.01 / 3600) return '<0.01″';
  if (degrees < 0.01) return (degrees * 3600).toFixed(2) + '″';
  return degrees.toFixed(2) + '°';
}

export function starGapLabel(ly: number | null) {
  if (ly === null) return 'Unknown';
  // Several components share an entry's position. Zero is not a physical measurement.
  if (ly === 0) return 'Unresolved';
  if (ly < 0.001) return '<0.001 ly';
  return '≈' + ly.toLocaleString('en-US', { maximumSignificantDigits: 3 }) + ' ly';
}
