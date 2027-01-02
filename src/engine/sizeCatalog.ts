import beltAliases from './beltAliases.json' with { type: 'json' };
import { catalogEntries } from './catalog.ts';
import { componentStyle } from './exoArt.ts';
import { planetLabels, type Host, type Planet } from './exoplanets.ts';
import { MOON_DATA } from './moonData.ts';
import { multipleFor } from './multipleSystems.ts';
import type { Component } from './multipleTypes.ts';
import { SOLAR_DATA } from './solarData.ts';
import { catalogKey, catalogSuffix, STARS } from './stars.ts';
import { stellarParameters } from './stellarParameters.ts';
import { fromStar } from './stellarTravel.ts';
import { getTourCatalog, type TourDestination } from './tourCatalog.ts';

export type SizeBody = {
  // Only indices 0–9 are stable across catalog revisions.
  index: number;
  name: string;
  radiusKm: number;
  detail: string;
  aliases: readonly string[];
} & (
  | { kind: 'solar' }
  | { kind: 'moon' | 'main' | 'kuiper'; rawName: string; id: string; parentName?: string }
  | { kind: 'planet'; planet: Planet }
  | { kind: 'star'; star: Pick<Host, 'name' | 'spectral' | 'temperature' | 'radius'> }
);

const local: SizeBody[] = SOLAR_DATA.map(({ name, radiusKm }, index) => ({
  index, name, radiusKm, kind: 'solar', detail: 'Solar System',
  aliases: index === 0 ? ['Sol'] : index === 3 ? ['Terra'] :
    index === 9 ? ['Luna', 'The Moon', 'Earth’s Moon', 'Earth Moon', 'Moon Earth', 'Earth moons'] : [],
}));

const minorPlanets: Record<string, string[]> = beltAliases;

function smallWorlds(occupied: Set<string>) {
  const byId = new Map<string, Extract<SizeBody, { id: string }>>();
  const estimatedMoons = new Set(MOON_DATA.filter((m) => m.estimatedRadius).map((m) => m.name));
  const estimatedBelt = new Set(
    [...catalogEntries('main'), ...catalogEntries('kuiper')].filter((b) => b.estimatedRadius).map((b) => b.name),
  );
  for (const d of getTourCatalog()) {
    const { id, title: rawName, radiusKm, parentName, companion } = d;
    const kind = d.kind === 'moon' ? 'moon' : d.belt;
    if (!kind || d.solarIndex !== undefined || !radiusKm || radiusKm <= 0 || !Number.isFinite(radiusKm)) continue;
    const record = companion?.moon.record;
    if (record && record.status !== 'confirmed') continue;

    // Planetary moons precede the belts in the tour. Keep Europa for
    // Jupiter’s moon, (52) Europa for the asteroid and Atlas for the star.
    const aliases = new Set<string>([rawName]);
    let name = rawName;
    let detail = d.category;
    if (kind === 'moon') {
      const title = companion?.moon.name ?? rawName;
      if (occupied.has(name)) name += ' (' + parentName + ')';
      aliases.add(parentName + ' ' + title).add(title + ' ' + parentName);
      aliases.add(rawName + ' moon').add(parentName + ' moons');
      for (const alias of record?.aliases ?? []) aliases.add(alias);
      if (record?.designation) aliases.add(record.designation + ' ' + title);
      detail = (record ? 'Companion' : 'Moon') + ' · ' + parentName;
      if (record || estimatedMoons.has(rawName)) detail += ' · Estimated';
    } else {
      const otherNames = minorPlanets[rawName] ?? [];
      for (const alias of otherNames) aliases.add(alias);
      const number = [rawName, ...otherNames].find((s) => /^\d+$/.test(s));
      if (number) {
        aliases.add('MPC ' + number);
        if (number !== rawName) aliases.add(number + ' ' + rawName);
      }
      if (occupied.has(name)) {
        name = number ? '(' + number + ') ' + rawName : rawName + ' (' + d.category + ')';
        aliases.add(rawName + ' ' + d.category).add(d.category + ' ' + rawName);
      }
      if (d.category === 'Dwarf planet') detail += kind === 'main' ? ' · Main belt' : ' · Beyond Neptune';
      if (estimatedBelt.has(rawName)) detail += ' · Estimated';
    }
    occupied.add(name);
    aliases.delete(name);
    byId.set(id, { index: 0, id, kind, rawName, name, parentName, radiusKm, detail, aliases: [...aliases] });
  }
  return byId;
}

// Catalog Earth units follow exoScene.ts. The Solar System comparison
// itself keeps Earth's mean radius, not the nominal equatorial radius.
const earthKm = 6378.1;
const sunKm = SOLAR_DATA[0].radiusKm;
const featured = [
  'TRAPPIST-1 e', 'Proxima Centauri', 'Kepler-16 b', 'Sirius A', '55 Cnc e', 'Sirius B',
  'WASP-12 b', 'Betelgeuse', 'HD 189733 b', 'Alpha Centauri A', 'K2-18 b', 'TRAPPIST-1',
  'Kepler-37 b', 'Rigel', 'Kepler-22 b', 'Arcturus', 'HD 209458 b', 'Antares',
];

function buildCatalog() {
  // A familiar sky name can be an alias for just one component, e.g.
  // Sirius A. Don't give both members of the pair every alias.
  const labels = new Map<Component, string[]>();
  for (const sky of STARS) {
    const system = multipleFor(sky.name);
    if (!system) continue;
    const aliases = [sky.name, ...sky.aliases];
    const keys = aliases.map(catalogKey);
    const member = system.stars.find((s) => keys.includes(catalogKey(s.name)));
    if (member) labels.set(member, aliases);
  }

  // The flyby catalog already unifies stars with their planet-host and
  // multiple-system entries. Use only published or catalog-fitted radii.
  const destinations = new Map<string, SizeBody>();
  for (const d of getTourCatalog()) {
    if (d.system === 'Solar System') continue;
    const { planet, host, star, component, title: name } = d;
    if (planet && host) {
      if (planet.controversial || !planet.radius || planet.radius <= 0) continue;
      destinations.set(d.id, {
        index: 0, name, kind: 'planet', planet, radiusKm: planet.radius * earthKm,
        detail: 'Exoplanet · NASA Archive',
        aliases: planetLabels(host, planet).filter((alias) => alias !== name),
      });
      continue;
    }
    if (d.kind !== 'star') continue;
    // A circumbinary solution can name a pair, not an individual star.
    // The host list also contains substellar objects.
    if (!component && host) {
      if (host.mass != null && host.mass < 0.075) continue;
      if (host.planets.some((p) => p.circumbinary)) continue;
    }
    const field = !component && !host && star ? stellarParameters(fromStar(star).host) : null;
    const radius = component?.radius ?? host?.radius ?? field?.radius;
    if (!radius || radius <= 0) continue;
    const source = component ? 'Component fit' : host ? 'NASA Archive'
      : field?.massSource.startsWith('Gaia') ? 'Gaia DR3' : 'Literature';
    const aliases = new Set([
      ...(host ? [host.name, ...host.aliases] : []),
      ...(star ? [star.name, ...star.aliases] : []),
      ...(component ? labels.get(component) ?? [] : []),
    ]);
    aliases.delete(name);
    destinations.set(d.id, {
      index: 0, name, kind: 'star', radiusKm: radius * sunKm, aliases: [...aliases],
      detail: (component ? d.category : 'Star') + ' · ' + source,
      // Match the flyby's color palette even for components with no
      // spectral class. This is a visual choice only.
      star: component ? componentStyle(component) : {
        name, radius,
        temperature: host?.temperature ?? field?.temperature ?? null,
        spectral: host?.spectral ?? star?.spectral ?? null,
      },
    });
  }

  const order = new Map(featured.map((name, i) => [name, i]));
  const collator = new Intl.Collator('en-US', { numeric: true });
  const extras = [...destinations.values()];
  extras.sort((a, b) => (order.get(a.name) ?? order.size) - (order.get(b.name) ?? order.size)
    || collator.compare(a.name, b.name));
  const byId = smallWorlds(new Set([...local, ...extras].map((body) => body.name)));
  const nearby = [...byId.values()].sort((a, b) => b.radiusKm - a.radiusKm || collator.compare(a.name, b.name));
  const all = [...local, ...extras, ...nearby];
  all.forEach((body, i) => { body.index = i; });
  // Keep the original indices and put a sample of each collection in easy reach.
  const picks = new Set(['moon/Ganymede', 'belt/Pluto', 'belt/Ceres']);
  const highlights = [
    local[3], ...extras.slice(0, 2), local[0], ...extras.slice(2, 4),
    ...nearby.filter((body) => picks.has(body.id)),
    ...local.filter((body) => body.index !== 0 && body.index !== 3), ...extras.slice(4),
    ...nearby.filter((body) => !picks.has(body.id)),
  ];
  return { all, byId, destinations, highlights };
}

let catalog: ReturnType<typeof buildCatalog> | undefined;
let search: { body: SizeBody; name: string; aliases: string[]; primaryAliases?: string[] }[] | undefined;

function getCatalog() {
  return catalog ??= buildCatalog();
}

export function sizeCatalog(): readonly SizeBody[] {
  return getCatalog().all;
}

export function catalogSize(id: string): SizeBody | undefined {
  return getCatalog().byId.get(id);
}

// Flybys may use illustrative sizes. Only compare an exact destination
// with a catalog radius, never a namesake, alias or its host star.
export function discoverySizeIndex({ id, solarIndex }: TourDestination): number | undefined {
  if (solarIndex !== undefined) return solarIndex;
  const { byId, destinations } = getCatalog();
  return (byId.get(id) ?? destinations.get(id))?.index;
}

export function sizeBody(index: number): SizeBody {
  return local[index] ?? sizeCatalog()[index];
}

type Filter = SizeBody['kind'] | 'system';

function matchesKind(body: SizeBody, kind?: Filter) {
  if (!kind || body.kind === kind) return true;
  if (kind === 'system') return body.kind !== 'star' && body.kind !== 'planet';
  return kind === 'moon' && body.index === 9;
}

export function searchSizes(query: string, kind?: Filter): SizeBody[] {
  const raw = query.trim();
  if (!raw) {
    if (kind === 'solar') return local;
    if (kind) return sizeCatalog().filter((body) => matchesKind(body, kind));
    return getCatalog().highlights;
  }
  // Match the object finder's “No. 52” label without treating designations like NO16 as numbers.
  const number = raw.normalize('NFKD').match(/^no\.\s*(\d+)$/i)?.[1];
  const term = number ? 'mpc' + number : catalogKey(raw);
  if (!term) return [];
  // As in object search, require the full MPC number but allow bare numeric fragments.
  const exactMpc = /^mpc\d+$/.test(term);
  search ??= sizeCatalog().map((body) => {
    const primary = body.kind === 'moon' && body.parentName ? catalogSize('belt/' + body.parentName) : undefined;
    return {
      body, name: catalogKey(body.name), aliases: body.aliases.map(catalogKey),
      primaryAliases: primary?.kind === 'kuiper' ? primary.aliases.map(catalogKey) : undefined,
    };
  });
  const suffix = catalogSuffix(raw);
  const hip = /^\d+$/.test(term) ? 'hip' + term : undefined;
  const matches = Array.from({ length: 8 }, () => [] as SizeBody[]);
  for (const { body, name, aliases, primaryAliases } of search) {
    if (!matchesKind(body, kind)) continue;
    // Kepler-16 b is a planet, Kepler-16 B a star. Keep both searchable.
    if (name === term) matches[suffix === body.name.at(-1) ? 0 : 1].push(body);
    else if (aliases.includes(term)) matches[2].push(body);
    // A bare HIP number outranks fragments, but an exact minor planet number still comes first.
    else if (hip && body.kind === 'star' && (name === hip || aliases.includes(hip))) matches[3].push(body);
    else if (!exactMpc && name.startsWith(term)) matches[4].push(body);
    else if (!exactMpc && aliases.some((alias) => alias.startsWith(term))) matches[5].push(body);
    else if (!exactMpc && (name.includes(term) || aliases.some((alias) => alias.includes(term)))) matches[6].push(body);
    // Match a primary’s full designation only after the moon’s own names and aliases.
    else if (primaryAliases?.includes(term)) matches[7].push(body);
  }
  // Keep exact names and aliases so Closest size can't put Ganymede ahead of “Moon”
  // or Euanthe ahead of “Anthe moon”. Allow prefixes like “Mars moon” for “Mars moons”.
  if (term.endsWith('moon')) {
    const exact = matches.slice(0, 3).flat();
    if (exact.length) return exact;
  }
  return matches.flat();
}
