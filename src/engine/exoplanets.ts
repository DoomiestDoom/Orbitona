import catalog from './exoplanets.json' with { type: 'json' };
import { catalogKey, catalogSuffix, STARS, type Star } from './stars.ts';
import { skyDirection } from './skyCoordinates.ts';

type Sources = Record<string, string>;

/** NASA PS default solution. Days, AU, degrees, full Julian dates, Earth radii/masses and K. */
export interface Planet {
  name: string;
  period: number | null;
  axis: number | null;
  ecc: number | null;
  inc: number | null;
  omega: number | null;
  peri: number | null;
  transit: number | null;
  radius: number | null;
  mass: number | null;
  massType: string | null;
  method: string;
  year: number | null;
  temperature: number | null;
  circumbinary: boolean;
  controversial: boolean;
  ttv: boolean;
  reference: string | null;
  timeRef: string | null;
  periodError: number | null;
  /** Larger absolute reported error, in days, for transit if present, else peri. */
  epochError: number | null;
  supplemental: string[];
  sources: Sources;
}

/** Stellar mass and radius are solar units. Directions are decimal degrees. */
export interface Host {
  name: string;
  aliases: string[];
  stars: number;
  distanceLy: number | null;
  raDeg: number | null;
  decDeg: number | null;
  mass: number | null;
  radius: number | null;
  temperature: number | null;
  spectral: string | null;
  reference?: string | null;
  sources?: Sources;
  planets: Planet[];
}

// Compact row order is shared with scripts/exoplanets.py.
type HostRow = [
  string,
  string[],
  number,
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
  string | null,
  string | null,
  Sources | null,
];
type PlanetRow = [
  number,
  string,
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
  string | null,
  string,
  number | null,
  number | null,
  number,
  number,
  number,
  string | null,
  string | null,
  number | null,
  number | null,
  Sources | null,
];

export const CATALOG_DATE: string = catalog.date;
export const HOSTS: Host[] = (catalog.hosts as HostRow[]).map(
  ([
    name,
    aliases,
    stars,
    distanceLy,
    raDeg,
    decDeg,
    mass,
    radius,
    temperature,
    spectral,
    reference,
    sources,
  ]) => ({
    name,
    aliases,
    stars,
    distanceLy,
    raDeg,
    decDeg,
    mass,
    radius,
    temperature,
    spectral,
    reference,
    sources: sources ?? {},
    planets: [],
  }),
);

for (const [
  host,
  name,
  period,
  axis,
  ecc,
  inc,
  omega,
  peri,
  transit,
  radius,
  mass,
  massType,
  method,
  year,
  temperature,
  cb,
  controversial,
  ttv,
  reference,
  timeRef,
  periodError,
  epochError,
  sources,
] of catalog.planets as PlanetRow[]) {
  HOSTS[host].planets.push({
    name,
    period,
    axis,
    ecc,
    inc,
    omega,
    peri,
    transit,
    radius,
    mass,
    massType,
    method,
    year,
    temperature,
    circumbinary: Boolean(cb),
    controversial: Boolean(controversial),
    ttv: Boolean(ttv),
    reference,
    timeRef,
    periodError,
    epochError,
    supplemental: Object.keys(sources ?? {}),
    sources: sources ?? {},
  });
}

const byStar = new Map<Star, Host>();
const byHost = new Map<Host, Star>();

export const hostForStar = (star: Star): Host | undefined => byStar.get(star);
export const starForHost = (host: Host): Star | undefined => byHost.get(host);

// A positional coincidence is insufficient. Require a unique shared name or
// identifier and verify its direction, allowing for motion since J2000.
function matchStars() {
  const names = new Map<string, Star | null>();
  for (const star of STARS) {
    for (const label of [star.name, ...star.aliases]) {
      const key = catalogKey(label);
      if (names.has(key) && names.get(key) !== star) names.set(key, null);
      else names.set(key, star);
    }
  }

  const matches = new Map<Star, Host | null>();
  for (const host of HOSTS) {
    if (host.raDeg === null || host.decDeg === null) continue;
    const direction = skyDirection(host.raDeg, host.decDeg);
    const candidates = new Set<Star>();
    for (const label of [host.name, ...host.aliases]) {
      const star = names.get(catalogKey(label));
      if (!star) continue;
      const arcsec = direction.angleTo(star.direction) * (648000 / Math.PI);
      const tolerance = star.distanceLy && star.distanceLy < 40 ? 210 : 30;
      if (arcsec < tolerance) candidates.add(star);
    }
    if (candidates.size !== 1) continue;
    const [star] = candidates;
    matches.set(star, matches.has(star) ? null : host);
  }
  for (const [star, host] of matches) {
    if (!host) continue;
    byHost.set(host, star);
    byStar.set(star, host);
    // Anchor travel to the same J2000 position used by the local star map.
    host.raDeg = star.raDeg;
    host.decDeg = star.decDeg;
    const sources = (host.sources ??= {});
    if (star.distanceLy && (star.distanceLy < 32.616 || !host.distanceLy)) {
      host.distanceLy = star.distanceLy;
      sources.distanceLy = 'Orbitona stellar catalog';
    }
    if (!host.spectral && star.spectral) {
      host.spectral = star.spectral;
      sources.spectral = 'Orbitona stellar catalog';
    }
    host.aliases = [...new Set([...host.aliases, star.name, ...star.aliases])].filter(
      (alias) => alias !== host.name,
    );
  }
}
matchStars();

export function planetLabels(host: Host, planet: Planet) {
  const letter = planet.name.match(/ ([b-z])$/)?.[1];
  if (!letter) return [planet.name];
  return [planet.name, ...[host.name, ...host.aliases].map((alias) => alias + ' ' + letter)];
}

/** Resolve an exact planet designation, including common names for its host. */
export function planetForQuery(host: Host, query: string): Planet | undefined {
  const term = catalogKey(query);
  return host.planets.find((planet) => planetLabels(host, planet).some((label) => catalogKey(label) === term));
}

const index = HOSTS.map((host) => {
  const labels = [host.name, ...host.aliases];
  for (const planet of host.planets) {
    labels.push(...planetLabels(host, planet));
  }
  return labels.map(catalogKey);
});

/** Return hosts, including when the search text names one of their planets. */
export function searchHosts(query: string): Host[] {
  return searchHostMatches(query).hosts;
}

export function searchHostMatches(query: string) {
  const term = catalogKey(query);
  if (!term) return { hosts: query.trim() ? [] : HOSTS, hasExact: false };
  // Recognize a complete HIP number without promoting shorter fragments to prefix matches.
  const hip = /^\d+$/.test(term) ? 'hip' + term : undefined;
  const exact: Host[] = [],
    prefix: Host[] = [],
    partial: Host[] = [];
  for (let i = 0; i < index.length; i++) {
    const labels = index[i];
    if (labels.includes(term) || (hip && labels.includes(hip))) exact.push(HOSTS[i]);
    else if (labels.some((label) => label.startsWith(term))) prefix.push(HOSTS[i]);
    else if (labels.some((label) => label.includes(term))) partial.push(HOSTS[i]);
  }
  // A planet and a different host can share a key (55 Cnc b vs 55 Cnc B).
  // Break exact ties using the destination that the finder will open.
  if (exact.length > 1) {
    const suffix = catalogSuffix(query);
    const matchesSuffix = (host: Host) => (planetForQuery(host, query) ?? host).name.at(-1) === suffix;
    exact.sort((a, b) => Number(matchesSuffix(b)) - Number(matchesSuffix(a)));
  }
  return { hosts: exact.concat(prefix, partial), hasExact: exact.length > 0 };
}
