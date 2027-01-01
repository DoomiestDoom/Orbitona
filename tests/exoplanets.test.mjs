import assert from 'node:assert/strict';
import test from 'node:test';
import { STARS, searchStars } from '../src/engine/stars.ts';
import { MULTIPLES, multipleFor, planetHosts, searchMultiples } from '../src/engine/multipleSystems.ts';
import {
  CATALOG_DATE,
  HOSTS,
  hostForStar,
  planetForQuery,
  searchHostMatches,
  searchHosts,
  starForHost,
} from '../src/engine/exoplanets.ts';

const planets = HOSTS.flatMap((host) => host.planets);
const byName = new Map(planets.map((p) => [p.name, p]));

test('offline inventory matches the NASA PS default rows and preserves caution flags', () => {
  assert.equal(CATALOG_DATE, '2026-12-17');
  assert.equal(HOSTS.length, 4877);
  assert.equal(new Set(HOSTS.map((host) => host.name)).size, HOSTS.length);
  assert.equal(planets.length, 6488);
  assert.equal(byName.size, planets.length);
  assert.equal(planets.filter((p) => p.controversial).length, 59);
  assert.equal(planets.filter((p) => p.circumbinary).length, 54);
  assert.equal(planets.filter((p) => p.ttv).length, 498);
  assert.ok(byName.get('Kepler-16 b').circumbinary);
  assert.ok(byName.get('Kepler-452 b').controversial);
  assert.equal(HOSTS.filter((h) => h.distanceLy === null).length, 26);
  for (const h of HOSTS) {
    assert.ok(h.name && h.planets.length && h.stars > 0);
    assert.ok(h.raDeg >= 0 && h.raDeg < 360 && Math.abs(h.decDeg) <= 90);
    assert.ok(h.distanceLy === null || h.distanceLy > 0);
    for (const p of h.planets) {
      assert.ok(p.method && p.reference && p.year > 1900);
      assert.equal(planetForQuery(h, p.name), p);
      assert.ok(p.ecc === null || (p.ecc >= 0 && p.ecc < 1));
      assert.ok(p.inc === null || (p.inc >= 0 && p.inc <= 180));
      for (const v of [p.period, p.axis, p.radius, p.mass, p.temperature]) assert.ok(v === null || v > 0);
      for (const v of [p.transit, p.peri]) assert.ok(v === null || v > 2000000);
      assert.ok(['Mass', 'Msini', 'Msin(i)/sin(i)', null].includes(p.massType));
      assert.equal(p.mass === null, p.massType === null);
      for (const key of p.supplemental) assert.ok(p.sources[key] && p[key] !== null);
      if (p.sources.period && !p.sources.transit) assert.ok(!p.transit && !p.peri);
    }
  }
});

test('data limits and calculated mass–radius values never become measurements', () => {
  assert.equal(byName.get('KELT-20 b').mass, null);
  assert.equal(byName.get('K2-18 c').ecc, null);
  assert.equal(byName.get('HD 331093 b').inc, null);
  assert.equal(byName.get('GJ 508.2 b').omega, null);
  assert.equal(byName.get('Ross 458 c').axis, null);
  assert.equal(byName.get('Kepler-93 c').period, null);
  assert.equal(byName.get('HD 219134 d').radius, null);
  assert.equal(byName.get('Kepler-186 f').mass, null);
  assert.equal(byName.get('Proxima Cen b').radius, null);
});

test('alternate transit epochs always have a period from the same published solution', () => {
  const fits = planets.filter((p) => p.sources.period && p.sources.transit);
  assert.equal(fits.length, 285);
  for (const p of fits) {
    assert.equal(p.sources.period, p.sources.transit);
    assert.ok(!p.circumbinary && !p.ttv);
    assert.ok(p.epochError > 0 && p.periodError > 0);
    for (const key of ['inc', 'ecc', 'omega', 'peri']) {
      if (p[key] !== null) assert.equal(p.sources[key], p.sources.period);
    }
  }
  const hd = byName.get('HD 209458 b');
  assert.equal(hd.reference, 'Stassun et al. 2017');
  assert.equal(hd.sources.period, 'Kokori et al. 2023');
  assert.equal(hd.period, 3.52474955);
  assert.equal(hd.transit, 2455420.84456);
  assert.equal(hd.timeRef, 'BJD-TDB');
  assert.equal(hd.sources.axis, 'Bonomo et al. 2017');
  // The only paired ephemeris here is a candidate fit.
  assert.equal(byName.get('WASP-108 b').period, null);
});

test('TRAPPIST-1 uses the same Agol fit for period, transit time and eccentricity vector', () => {
  const host = searchHosts('TRAPPIST 1')[0];
  assert.equal(host.planets.length, 7);
  for (const p of host.planets) {
    assert.equal(p.timeRef, 'BJD-TDB');
    assert.equal(p.reference, 'Agol et al. 2021');
    assert.match(p.sources.transit, /Table 2/);
    assert.ok(p.ttv && p.epochError > 0 && p.periodError > 0);
  }
  const p = byName.get('TRAPPIST-1 e');
  assert.equal(p.period, 6.101013);
  assert.equal(p.transit, 2457257.82771);
  assert.equal(p.epochError, 0.00041);
  assert.ok(Math.abs(p.ecc * Math.cos((p.omega * Math.PI) / 180) - 0.00433) < 1e-8);
  assert.ok(Math.abs(p.ecc * Math.sin((p.omega * Math.PI) / 180) + 0.00461) < 1e-8);
});

test('Proxima b and d use published RV conjunctions, preserving minimum masses', () => {
  for (const [name, epoch] of [
    ['Proxima Cen b', 2460548.59],
    ['Proxima Cen d', 2460557.55],
  ]) {
    const p = byName.get(name);
    assert.equal(p.transit, epoch);
    assert.equal(p.timeRef, 'BJD');
    assert.equal(p.peri, null);
    assert.equal(p.ecc, 0);
    assert.equal(p.massType, 'Msini');
    assert.equal(p.method, 'Radial Velocity');
    assert.match(p.sources.transit, /inferior conjunction/);
  }
});

test('linked hosts use the catalog sky positions and preserve binary component distinctions', () => {
  const linked = HOSTS.filter(starForHost);
  assert.equal(linked.length, 306);
  assert.equal(STARS.filter(hostForStar).length, linked.length);
  for (const h of linked) {
    const s = starForHost(h);
    assert.equal(hostForStar(s), h);
    assert.equal(h.raDeg, s.raDeg);
    assert.equal(h.decDeg, s.decDeg);
    if (s.distanceLy < 32.616 && s.distanceLy !== null) assert.equal(h.distanceLy, s.distanceLy);
  }
  assert.equal(hostForStar(searchStars('Proxima Centauri')[0]).name, 'Proxima Cen');
  assert.equal(hostForStar(searchStars('Alpha Centauri A')[0]), undefined);
  assert.equal(hostForStar(searchStars('Alpha Centauri B')[0]), undefined);
  assert.equal(starForHost(searchHosts('sig1 CrB')[0]), undefined);
  assert.equal(starForHost(searchHosts('GJ 667 C')[0]).name, 'Gl 667C');
  assert.equal(starForHost(searchHosts('Wolf 1069')[0]).name, 'GJ 1253');
  assert.equal(searchHosts('HIP 87937')[0].planets.length, 4);
});

test('star and system searches distinguish blank input from text with no searchable characters', () => {
  for (const [search, catalog] of [[searchStars, STARS], [searchHosts, HOSTS], [searchMultiples, MULTIPLES]]) {
    for (const query of ['', '  ']) assert.deepEqual(search(query), catalog);
    for (const query of ['---', ' 星 ']) assert.equal(search(query).length, 0, search.name + ' ' + query);
  }
  assert.equal(searchMultiples('Kepler-16')[0].name, 'Kepler-16');
});

test('system search ranks complete HIP numbers ahead of fragments and reports exact matches', () => {
  assert.deepEqual(searchHosts('21152').slice(0, 2).map((h) => h.name), ['HIP 21152', 'CoRoT-31']);
  for (const [query, name] of [
    ['７０８９０', 'Proxima Cen'], ['HIP 70890', 'Proxima Cen'],
    ['HIP 70890 b', 'Proxima Cen'], ['91772', 'Gl 725 B'],
  ]) {
    const { hosts, hasExact } = searchHostMatches(query);
    assert.equal(hasExact, true, query);
    assert.equal(hosts[0].name, name, query);
  }
  assert.equal(searchHosts('2115')[0].name, 'CoRoT-31');
  for (const query of ['2115', '', '---']) assert.equal(searchHostMatches(query).hasExact, false, query);
});

test('multiple-star searches recognize sky catalog aliases without changing system links', () => {
  for (const [query, system] of [
    ['HIP 32349', 'Sirius'], ['GJ 244B', 'Sirius'],
    ['α Cen B', 'Alpha Centauri'], ['Gliese 473B', 'Wolf 424'],
  ]) {
    assert.deepEqual(searchMultiples(query).map((m) => m.name), [system], query);
  }
  assert.deepEqual(searchMultiples('HIP 91262'), []);
  assert.equal(multipleFor('HIP 32349'), undefined);
});

test('multiple-star searches find the system and planet by canonical name or host alias', () => {
  for (const [query, system, planet] of [
    ['Proxima Cen b', 'Alpha Centauri', 'Proxima Cen b'],
    ['Proxima Centauri b', 'Alpha Centauri', 'Proxima Cen b'],
    ['HIP 70890 b', 'Alpha Centauri', 'Proxima Cen b'],
    ['Struve 2398 B c', 'Struve 2398', 'Gl 725 B c'],
  ]) {
    const matches = searchMultiples(query);
    assert.deepEqual(matches.map((m) => m.name), [system], query);
    const host = planetHosts(matches[0]).find((h) => planetForQuery(h, query));
    assert.ok(host, query);
    assert.equal(planetForQuery(host, query).name, planet, query);
  }
  assert.deepEqual(searchMultiples('TRAPPIST-1 e'), []);
});

test('system searches keep decimal identifiers distinct for hosts, planets and multiples', () => {
  const [host] = searchHosts('GJ 341 b');
  assert.equal(host.name, 'GJ 341');
  assert.equal(planetForQuery(host, 'GJ 341 b'), byName.get('GJ 341 b'));
  assert.deepEqual(searchHosts('GJ 34.1'), []);
  assert.deepEqual(searchHosts('GJ 34.1 b'), []);
  assert.equal(planetForQuery(host, 'GJ 34.1 b'), undefined);
  for (const [fragment, name] of [['508.2', 'GJ 508.2 b'], ['1599.01', 'KOI-1599.01']]) {
    assert.equal(planetForQuery(searchHosts(fragment)[0], name), byName.get(name), fragment);
  }
  assert.deepEqual(searchMultiples('Gl 1.5'), []);
  assert.equal(searchMultiples('Gl 15')[0].name, 'Groombridge 34');
});

test('system searches preserve Greek letters in host, multiple-star and planet names', () => {
  assert.equal(searchHosts('τ Ceti')[0].name, 'tau Cet');
  assert.deepEqual(searchMultiples('τ Ceti'), []);
  assert.deepEqual(searchMultiples('ε Eridani b'), []);
  for (const input of ['ξ Bootis', 'Xi Bootis']) {
    assert.deepEqual(searchMultiples(input).map((m) => m.name), ['Xi Boötis'], input);
  }
  for (const [input, official] of [['β Pic b', 'bet Pic b'], ['ε Eridani b', 'eps Eri b']]) {
    assert.equal(planetForQuery(searchHosts(input)[0], input)?.name, official, input);
  }
});

test('system search distinguishes a planet from a different host with the same normalized name', () => {
  for (const [query, first, second] of [
    ['55 Cnc B', '55 Cnc B', '55 Cnc b'],
    ['55 Cnc b', '55 Cnc b', '55 Cnc B'],
    [' 55cncB ', '55 Cnc B', '55 Cnc b'],
    ['55 Cnc B!', '55 Cnc B', '55 Cnc b'],
    ['TOI-2267 B', 'TOI-2267 B', 'TOI-2267 b'],
    ['toi2267b', 'TOI-2267 b', 'TOI-2267 B'],
  ]) {
    const names = searchHosts(query).map((host) => (planetForQuery(host, query) ?? host).name);
    assert.deepEqual(names.slice(0, 2), [first, second], query);
  }
  const shared = searchHosts('Gaia DR3 4794830231453653888');
  assert.deepEqual(shared.slice(0, 2).map((host) => host.name), ['HD 41004 A', 'HD 41004 B']);
});

test('common names and planet aliases land on the intended host and planet', () => {
  for (const [input, official] of [
    ['Proxima b', 'Proxima Cen b'],
    ['Proxima Centauri d', 'Proxima Cen d'],
    ['TRAPPIST1e', 'TRAPPIST-1 e'],
    ['Kepler-90 b', 'KOI-351 b'],
    ['55 Cancri e', '55 Cnc e'],
    ['Kepler 90 i', 'Kepler-90 i'],
    ['Luyten’s Star b', 'GJ 273 b'],
  ])
    assert.equal(planetForQuery(searchHosts(input)[0], input)?.name, official, input);
  assert.equal(searchHosts('Kepler-90')[0].planets.length, 8);
  assert.equal(searchHosts('Star that does not exist').length, 0);
});
