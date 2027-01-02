import { getTourCatalog, type TourDestination } from './tourCatalog.ts';
import { tourTarget, type TourTarget, type SceneBody } from './tourTarget.ts';
import { catalogKey, catalogSuffix, STARS, type Star } from './stars.ts';
import { MULTIPLES, multipleFor, planetHosts } from './multipleSystems.ts';
import { destination, multipleDestination } from './stellarTravel.ts';
import { planetLabels } from './exoplanets.ts';
import beltAliases from './beltAliases.json' with { type: 'json' };

export const categories = [
  'All',
  'Current scene',
  'Planets',
  'Moons',
  'Asteroids',
  'TNOs',
  'Stars',
  'Systems',
] as const;
export type Category = (typeof categories)[number];

// The type menu and typed searches use the same catalog classifications.
// Keep them separate from the disjoint categories above. For example,
// dwarf planets span both belts and circumbinary planets are exoplanets.
export const catalogTypes = {
  'Solar System': ['Rocky planets', 'Gas giants', 'Ice giants', 'Dwarf planets', 'Probable moons'],
  'Beyond the Sun': ['Exoplanets', 'Circumbinary planets', 'Binary stars', 'Triple stars'],
} as const;
type CatalogType = (typeof catalogTypes)[keyof typeof catalogTypes][number];
export type ObjectFilter = Category | CatalogType;

const typeNames = new Map<string, CatalogType>();
for (const type of Object.values(catalogTypes).flat()) {
  typeNames.set(catalogKey(type), type);
  typeNames.set(catalogKey(type.slice(0, -1)), type);
}

function matchesType(d: TourDestination | undefined, type: CatalogType) {
  return !!d && (type === 'Exoplanets' ? !!d.planet : d.category + 's' === type);
}

export type ObjectResult = {
  id: string;
  title: string;
  detail: string;
  category: Exclude<Category, 'All'>;
  subject: TourDestination | TourTarget;
};

export function objectTarget(result: ObjectResult): TourTarget {
  return 'id' in result.subject ? tourTarget(result.subject) : result.subject;
}

const minorPlanets: Record<string, string[]> = beltAliases;
const localNames = new Map([
  ['Sun', ['Sol']],
  ['Earth', ['Terra']],
  ['Moon', ['Luna', 'The Moon', 'Earth’s Moon']],
]);
const featured = [
  'solar/Earth',
  'moon/Europa',
  'belt/Pluto',
  'planet/TRAPPIST-1 e',
  'system/Alpha Centauri',
  'belt/Ceres',
  'star/hip-27989',
  'solar/Saturn',
];

function skyNames(star: Star) {
  return [star.name, star.id, ...star.aliases, ...(star.hip ? [String(star.hip)] : [])];
}

// Resolve the alternate sky catalog names of a component to the component
// where known. A designation shared by a whole binary belongs to its overview.
function componentNames() {
  const names = new Map<string, string[]>();
  for (const star of STARS) {
    const system = multipleFor(star.name);
    if (!system) continue;
    const labels = skyNames(star);
    const keys = labels.map(catalogKey);
    // Some visual binaries use Gliese suffixes in the sky catalog, e.g.
    // Gl 473B is Wolf 424 B. Leave unresolved pairs on the system view.
    const suffix = labels.find((n) => /^Gl \d+[AB]$/.test(n))?.at(-1);
    const component = system.stars.find(
      (s) => keys.includes(catalogKey(s.name)) || (suffix && s.name === system.name + ' ' + suffix),
    );
    const key = component?.name ?? system.name;
    names.set(key, [...(names.get(key) ?? []), ...labels]);
  }
  return names;
}

function buildIndex() {
  const entries: { row: ObjectResult; title: string; aliases: string[]; context: string }[] = [];
  const primaryAliases = new Map<string, string[]>();
  const systemAliases = new Map<string, string[]>();
  const solar = new Map<number, { destination: TourDestination; aliases: string[]; context: string }>();
  const add = (row: ObjectResult, aliases: string[] = [], context = '') => {
    const entry = {
      row,
      title: catalogKey(row.title),
      aliases: aliases.map(catalogKey),
      context: catalogKey(context),
    };
    entries.push(entry);
    return entry;
  };
  const components = componentNames();

  for (const d of getTourCatalog()) {
    const { id, title, host, star, planet, belt, companion } = d;
    const names: string[] = [];
    let detail = d.category;
    let category: ObjectResult['category'];
    let context = '';
    if (belt) {
      category = belt === 'main' ? 'Asteroids' : 'TNOs';
      if (belt === 'main') detail += ' · Main belt';
      else if (d.category === 'Dwarf planet') detail += ' · Beyond Neptune';
      const aliases = minorPlanets[title] ?? [];
      names.push(...aliases);
      const number = aliases.find((a) => /^\d+$/.test(a));
      if (number) names.push(number + title, 'MPC ' + number);
      if (/^\d+$/.test(title)) names.push('MPC ' + title);
      const alt = number ? 'No. ' + number : aliases[0];
      if (alt) detail += ' · ' + alt;
    } else if (d.kind === 'moon') {
      category = 'Moons';
      detail += ' · ' + d.parentName;
      names.push(
        d.parentName + ' ' + title,
        title + ' ' + d.parentName,
        ...(companion?.moon.record?.aliases ?? []),
      );
      if (companion?.moon.record?.designation) {
        const designation = companion.moon.record.designation;
        names.push(designation + ' ' + title);
        // Unnamed companions already include the host in their title, e.g. “48639 companion”.
        if (companion.moon.name !== title && designation !== d.parentName) {
          names.push(designation + ' ' + companion.moon.name);
        }
      }
      context = d.parentName!;
    } else if (d.kind === 'planet') {
      category = 'Planets';
      if (planet?.circumbinary) detail += d.multiple ? ' · Both stars modeled' : ' · Unresolved pair';
      else detail += ' · ' + d.system;
      if (planet?.controversial) detail += ' · Controversial';
      if (host && planet) names.push(...planetLabels(host, planet));
      context = d.system;
    } else {
      category = 'Stars';
      if (star) names.push(...skyNames(star));
      if (host) names.push(host.name, ...host.aliases);
      names.push(...(components.get(title) ?? []));
      if (d.multiple) {
        detail += ' · ' + d.system;
        context = d.system;
      } else if (host) {
        detail += ' · ' + planetCount(host.planets.length);
      } else detail += ' · ' + (star?.constellation ?? d.system);
      if (star) context = star.constellation;
    }
    if (d.solarIndex !== undefined) names.push(...(localNames.get(title) ?? []));
    const entry = add({ id, title, category, detail, subject: d }, names, context);
    if (belt === 'kuiper') primaryAliases.set(title, entry.aliases);
    if (d.solarIndex !== undefined) {
      solar.set(d.solarIndex, { destination: d, aliases: entry.aliases, context: entry.context });
    }

    if (d.kind === 'star' && host && !d.multiple) {
      add(
        {
          id: 'system/' + title,
          title: title + ' system',
          category: 'Systems',
          detail: 'Planetary system · ' + planetCount(host.planets.length),
          subject: { kind: 'visit', destination: destination(host), focus: null },
        },
        [title, ...host.aliases],
      );
    }
  }

  for (const system of MULTIPLES) {
    const hosts = planetHosts(system);
    const count = hosts.reduce((sum, h) => sum + h.planets.length, 0);
    const title = system.name;
    const entry = add(
      {
        id: 'system/' + title,
        title,
        category: 'Systems',
        detail: system.stars.length + ' stars' + (count ? ' · ' + planetCount(count) : ''),
        subject: { kind: 'visit', destination: multipleDestination(system), focus: null },
      },
      [
        title + ' system',
        ...(system.aliases ?? []),
        ...(components.get(title) ?? []),
        ...hosts.flatMap((h) => [h.name, ...h.aliases]),
      ],
    );
    // Only the Systems filter should turn a member's name or sky ID into an overview match.
    const members = system.stars.flatMap(({ name }) => [name, ...(components.get(name) ?? [])]);
    systemAliases.set(entry.row.id, [...entry.aliases, ...members.map(catalogKey)]);
  }
  add(
    {
      id: 'system/solar',
      title: 'Solar System',
      category: 'Systems',
      detail: 'Sun · 8 planets',
      subject: { kind: 'catalog', focus: null },
    },
    ['Sol system'],
  );
  add(
    {
      id: 'system/main',
      title: 'Asteroid belt',
      category: 'Systems',
      detail: 'Solar System',
      subject: { kind: 'catalog', focus: { group: 'main' } },
    },
    ['Main belt'],
  );
  add({
    id: 'system/kuiper',
    title: 'Kuiper belt',
    category: 'Systems',
    detail: 'Solar System · Kuiper belt & TNOs',
    subject: { kind: 'catalog', focus: { group: 'kuiper' } },
  });
  return { entries, solar, primaryAliases, systemAliases };
}

function planetCount(n: number) {
  return n + (n === 1 ? ' planet' : ' planets');
}

let index: ReturnType<typeof buildIndex> | undefined;
const sceneTypes = {
  moon: ['Moon', 'Moons'],
  asteroid: ['Asteroid', 'Asteroids'],
  giant: ['Gas giant', 'Planets'],
  planet: ['Planet', 'Planets'],
  star: ['Star', 'Stars'],
  blackhole: ['Black hole', 'Current scene'],
} as const;
const groups: Record<string, Category> = {
  abo: 'Asteroids',
  abos: 'Asteroids',
  asteroid: 'Asteroids',
  asteroids: 'Asteroids',
  kbo: 'TNOs',
  kbos: 'TNOs',
  tno: 'TNOs',
  tnos: 'TNOs',
  moons: 'Moons',
  planets: 'Planets',
  stars: 'Stars',
  systems: 'Systems',
};

function partialRank(term: string, title: string, aliases?: string[], context?: string) {
  if (title.startsWith(term) || aliases?.some((n) => n.startsWith(term))) return 3;
  if (title.includes(term) || aliases?.some((n) => n.includes(term))) return 4;
  if (context?.includes(term)) return 5;
}

// Build lazily so opening the simulator is unaffected. Exact names first,
// then alternate identifiers, prefixes, substrings, and finally parent names.
export function searchObjects(
  query: string,
  filter: ObjectFilter = 'All',
  scene?: readonly SceneBody[],
): ObjectResult[] {
  index ??= buildIndex();
  const selectedType = typeNames.get(catalogKey(filter));
  let category = selectedType ? 'All' : filter;
  const raw = query.trim();
  const prefix = raw.match(/^((?:abo|kbo|tno)s?|asteroid(?!\s+belt))(?:\s+|$)/i);
  const label = (prefix?.[1] ?? raw).toLowerCase();
  const group = Object.hasOwn(groups, label) ? groups[label] : undefined;
  const useGroup = group && (category === 'All' || category === group);
  if (useGroup) category = group;
  const text = (useGroup ? raw.slice(prefix?.[0].length ?? raw.length) : raw).toLowerCase();
  const key = catalogKey(text);
  const queryType = category === 'Current scene' ? undefined : typeNames.get(key);
  const term = queryType ? '' : key;
  // In Systems, rank complete HIP numbers as aliases without promoting shorter fragments.
  const hip = category === 'Systems' && /^\d+$/.test(term) ? 'hip' + term : undefined;
  // Match the displayed “No. 52” as MPC 52. Require the dot so NO16 still finds 2015 NO16.
  const number = text.normalize('NFKD').match(/^no\.\s*(\d+)$/)?.[1];
  const aliasTerm = number ? 'mpc' + number : term;
  // MPC 52 identifies Europa, not Franziska (MPC 520). Bare numbers can still be fragments.
  const exactMpc = /^mpc\d+$/.test(aliasTerm);
  // Only match a full parent group here. A general alias would make “Moon” match every moon.
  const moonParent = term.match(/^(.+)moons$/)?.[1];
  // Match full names like "Europa moon" without adding "moon" to every partial search.
  const moonName = term.match(/^(.+)moon$/)?.[1];
  const asteroidName = term.match(/^(.+)asteroid$/)?.[1];
  const browsingPairs = !term && (selectedType === 'Circumbinary planets' || queryType === 'Circumbinary planets');
  const buckets = Array.from({ length: 6 }, () => [] as ObjectResult[]);
  const constellationMatches: ObjectResult[] = [];
  // Live objects never enter the persistent lookup table. When editing the
  // Solar System, prefer its existing bodies over their catalog equivalents.
  const replaced = new Set<string>();
  for (const body of scene ?? []) {
    const [label, type] = sceneTypes[body.bodyClass];
    if (category !== 'All' && category !== 'Current scene' && category !== type) continue;
    const solar = body.solarIndex === undefined ? undefined : index.solar.get(body.solarIndex);
    const original = solar?.destination.title === body.name ? solar : undefined;
    const destination = original?.destination;
    if (selectedType && !matchesType(destination, selectedType)) continue;
    const name = body.name.toLowerCase();
    const nameKey = catalogKey(name);
    let rank: number | undefined;
    if (
      name === text || (key && nameKey === key) || (term && original?.aliases.includes(term)) ||
      (moonParent && original?.destination.kind === 'moon' && original.context === moonParent)
    ) {
      rank = 0;
    } else if (queryType) {
      if (matchesType(destination, queryType)) rank = 0;
    } else if (term) {
      rank = partialRank(term, nameKey, original?.aliases, original?.context) ?? (name.includes(text) ? 4 : undefined);
    } else if (name.includes(text)) rank = 0;
    if (rank === undefined) continue;
    if (destination) replaced.add(destination.id);
    buckets[rank].push({
      id: 'scene/' + body.id,
      title: body.name,
      category: type,
      detail: (destination?.category ?? label) + ' · Current scene #' + body.id,
      subject: { kind: 'scene', body },
    });
  }
  // Keep literal scene matches, but don't browse the catalog if the text
  // after any group prefix has no searchable characters.
  if (category === 'Current scene' || (text && !key)) return buckets.flat();
  if (!term && category === 'All' && !selectedType && !queryType) {
    if (scene?.length) return buckets.flat();
    const rows = new Map(
      index.entries.filter(({ row }) => featured.includes(row.id)).map(({ row }) => [row.id, row]),
    );
    return featured.flatMap((id) => rows.get(id) ?? []);
  }
  for (const { row, title, aliases: baseAliases, context } of index.entries) {
    if (replaced.size && replaced.has(row.id)) continue;
    if (category !== 'All' && row.category !== category) continue;
    if (selectedType || queryType) {
      if (!('id' in row.subject)) continue;
      if (selectedType && !matchesType(row.subject, selectedType)) continue;
      if (queryType && !matchesType(row.subject, queryType)) continue;
      // Lead with visits that animate both stars. A name or ID still
      // takes precedence over the availability of a binary orbit.
      if (browsingPairs && !row.subject.multiple) {
        buckets[1].push(row);
        continue;
      }
    }
    const aliases = category === 'Systems' ? index.systemAliases.get(row.id) ?? baseAliases : baseAliases;
    if (!term || raw === row.title) buckets[0].push(row);
    else if (title === term) buckets[1].push(row);
    else if (
      aliases.includes(aliasTerm) ||
      (hip && aliases.includes(hip)) ||
      (moonName && moonName !== 'moon' && title === moonName && row.subject.kind === 'moon') ||
      (asteroidName && title === asteroidName && row.category === 'Asteroids') ||
      (moonParent && row.subject.kind === 'moon' && context === moonParent)
    ) {
      buckets[2].push(row);
    } else if (context === term && row.subject.kind === 'star' && row.subject.star) {
      constellationMatches.push(row);
    } else {
      const rank = exactMpc ? undefined : partialRank(term, title, aliases, context);
      if (rank !== undefined) buckets[rank].push(row);
      // A primary's designation is parent context, not the moon's own alias.
      // Require the full key so MPC 13434 doesn't match Pluto's moons.
      else if (
        row.subject.kind === 'moon' && row.subject.companion &&
        index.primaryAliases.get(row.subject.companion.host)?.includes(aliasTerm)
      ) buckets[5].push(row);
    }
  }
  // A full planet alias (Tau Boötis b) can match a star title (Tau Boötis B).
  // Let it compete with normalized titles before breaking ties by suffix.
  if (term && buckets[1].length) {
    const suffix = catalogSuffix(raw);
    if (
      suffix && /^[b-z]$/.test(suffix) &&
      buckets[1].some((row) => row.category === 'Stars' && row.title.endsWith(' ' + suffix.toUpperCase()))
    ) {
      const planet = (row: ObjectResult) => row.subject.kind === 'planet' && row.title.endsWith(' ' + suffix);
      buckets[1].push(...buckets[2].filter(planet));
      buckets[2] = buckets[2].filter((row) => !planet(row));
    }
    if (buckets[1].length > 1) {
      buckets[1].sort((a, b) => Number(b.title.at(-1) === suffix) - Number(a.title.at(-1) === suffix));
    }
  }
  // Keep exact names and aliases first, then stars in Sagitta before partial matches like Sagittarius.
  buckets.splice(3, 0, constellationMatches);
  return buckets.flat();
}
