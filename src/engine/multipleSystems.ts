import { Vector3 } from 'three';
import { circumbinaries } from './circumbinaries.ts';
import { visualPairs } from './visualPairs.ts';
import { planetPairs } from './planetPairs.ts';
import { HOSTS, planetLabels, type Host, type Planet } from './exoplanets.ts';
import { catalogKey, STARS } from './stars.ts';
import {
  assembleSystem,
  earthPerSun,
  orbitPosition,
  relativeOrbit,
  type ExoOrbit,
  type ExoSystem,
  type KeplerPath,
} from './exoDynamics.ts';
import type { Component, Multiple, Pair } from './multipleTypes.ts';

const featured = ['Kepler-16', 'Alpha Centauri', 'Kepler-47', 'Sirius', 'GJ 896 A'];
const rank = (m: Multiple) => {
  const i = featured.findIndex((k) => m.anchor === k || m.name === k);
  return i < 0 ? featured.length : i;
};
export const MULTIPLES = [...circumbinaries, ...visualPairs, ...planetPairs].sort(
  (a, b) => rank(a) - rank(b),
);
const hosts = new Map(HOSTS.map((h) => [h.name, h]));
const sky = new Map(STARS.map((s) => [s.name, s]));
export function anchorFor(m: Multiple) {
  return hosts.get(m.anchor) ?? sky.get(m.anchor)!;
}
const linked = new Map<string, Multiple>();
const index = MULTIPLES.map((data) => {
  const labels = [
    data.anchor,
    data.name,
    ...data.stars.map((s) => s.name),
    ...Object.keys(data.hosts),
    ...(data.aliases ?? []),
  ];
  for (const name of labels) linked.set(name, data);
  // Sky catalog aliases help find a system without creating new identity links.
  const skyAliases = labels.flatMap((name) => sky.get(name)?.aliases ?? []);
  for (const name of Object.keys(data.hosts)) {
    const h = hosts.get(name)!;
    labels.push(...h.aliases, ...h.planets.flatMap((p) => planetLabels(h, p)));
  }
  return { data, labels: [...new Set([...labels, ...skyAliases].map(catalogKey))] };
});
export const multipleFor = (name: string) => linked.get(name);
export const planetHosts = (m: Multiple) => Object.keys(m.hosts).map((k) => hosts.get(k)!);
export const componentLabel = (m: Multiple, name: string) =>
  name.replace(m.name + ' ', '').replace('Proxima Centauri', 'Proxima');
export function searchMultiples(query: string) {
  const term = catalogKey(query);
  if (!term && query.trim()) return [];
  return index
    .filter((entry) => entry.labels.some((s) => s.includes(term)))
    .sort((a, b) => +b.labels.includes(term) - +a.labels.includes(term))
    .map((entry) => entry.data);
}

// Each subsystem has a center of mass (including its own planets) and a
// stellar anchor displaced from it by those planets. An outer orbit moves
// the entire subsystem, never its individual components a second time.
export type Group = {
  name: string;
  star?: Component;
  pair?: Pair;
  mass: number;
  center: Vector3;
  anchor: Vector3;
  children?: [Group, Group];
  path?: KeplerPath;
  orbits: ExoOrbit[];
};
export type Track = { group: Group; child: Group; scale: number; path: KeplerPath };
export type Scope = { label: string; group: Group; kind: 'pair' | 'planets'; period: number };
export type Hierarchy = {
  data: Multiple;
  root: Group;
  groups: Map<string, Group>;
  tracks: Track[];
  parent: Map<Planet, Group>;
  scopes: Scope[];
  update: (jd: number, offset?: number) => void;
};
export type VisitSystem = ExoSystem & { hierarchy?: Hierarchy };

export function assembleVisit(host: Host): VisitSystem {
  const data = multipleFor(host.name);
  if (!data) return assembleSystem(host);
  const groups = new Map<string, Group>();
  const parent = new Map<Planet, Group>();
  const tracks: Track[] = [];
  const scopes: Scope[] = [];
  const orbits: ExoOrbit[] = [];
  const omitted: ExoSystem['omitted'] = [];
  const planets: Planet[] = [];
  const make = (name: string, mass: number): Group => {
    const g: Group = { name, mass, center: new Vector3(), anchor: new Vector3(), orbits: [] };
    groups.set(name, g);
    for (const [catalog, owner] of Object.entries(data.hosts)) {
      if (owner !== name) continue;
      const h = hosts.get(catalog)!;
      const fitted = assembleSystem({ ...h, mass: mass / earthPerSun }, data.planets ?? {});
      for (const p of h.planets) parent.set(p, g);
      planets.push(...h.planets);
      omitted.push(...fitted.omitted);
      g.orbits.push(...fitted.orbits);
      orbits.push(...fitted.orbits);
      for (const orbit of fitted.orbits) g.mass += orbit.massUsed ?? 0;
    }
    return g;
  };
  for (const s of data.stars) make(s.name, s.mass * earthPerSun).star = s;
  for (const pair of data.pairs) {
    const a = groups.get(pair.primary)!,
      b = groups.get(pair.secondary)!;
    const total = a.mass + b.mass;
    const g = make(pair.name, total);
    g.pair = pair;
    g.children = [a, b];
    const path = (g.path = relativeOrbit(pair.orbit));
    tracks.push(
      { group: g, child: a, scale: -b.mass / total, path },
      { group: g, child: b, scale: a.mass / total, path },
    );
  }
  const root = groups.get(data.pairs.at(-1)!.name)!;
  for (const g of groups.values()) {
    if (g.path && (g !== root || g.orbits.length)) {
      scopes.push({
        label: g === root ? 'Binary' : componentLabel(data, g.name) + ' pair',
        group: g,
        kind: 'pair',
        period: g.path.period,
      });
    }
    if (g.star && g.orbits.length) {
      scopes.push({
        label: 'Around ' + componentLabel(data, g.name),
        group: g,
        kind: 'planets',
        period: Math.min(...g.orbits.map((o) => o.period)),
      });
    }
  }
  scopes.sort((a, b) => Number(a.kind === 'planets') - Number(b.kind === 'planets'));
  const scratch = new Vector3();
  function place(g: Group, jd: number, offset: number) {
    g.anchor.copy(g.center);
    for (const orbit of g.orbits) {
      if (orbit.massUsed)
        g.anchor.addScaledVector(orbitPosition(orbit, jd, scratch, offset), -orbit.massUsed / g.mass);
    }
    if (!g.children) return;
    const [a, b] = g.children;
    orbitPosition(g.path!, jd, scratch, offset);
    a.center.copy(g.anchor).addScaledVector(scratch, -b.mass / (a.mass + b.mass));
    b.center.copy(g.anchor).addScaledVector(scratch, a.mass / (a.mass + b.mass));
    place(a, jd, offset);
    place(b, jd, offset);
  }
  const hierarchy = {
    data, groups, parent, tracks, scopes, root,
    update: (jd: number, offset = 0) => place(root, jd, offset),
  };
  return {
    host: { ...host, planets },
    hierarchy,
    orbits,
    omitted,
    reflexCount: orbits.filter((o) => o.massUsed !== null).length,
    totalMass: root.mass,
    notes: data.notes,
  };
}

export function startingScope(system: VisitSystem) {
  const m = system.hierarchy;
  if (!m) return undefined;
  // A planet host in a wide multiple opens at its local scale. Selecting
  // the whole multiple in the directory always opens at the outer scale.
  const owner = m.data.hosts[system.host.name];
  return m.scopes.find(
    (s) => s.kind === 'planets' && s.group.name === owner && m.data.anchor !== system.host.name,
  );
}
