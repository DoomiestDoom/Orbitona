import assert from 'node:assert/strict';
import test from 'node:test';
import { catalogSize, discoverySizeIndex } from '../src/engine/sizeCatalog.ts';
import {
  closestSizes, compareSizes, formatDiameter, formatRatio, searchSizes, sizeBody, sizeCatalog, sizeLayout,
} from '../src/engine/sizeComparison.ts';
import { SOLAR_DATA } from '../src/engine/solarData.ts';
import { discoveries, getTourCatalog } from '../src/engine/tourCatalog.ts';

test('discovery flybys use the measured or fitted radius for their exact destination', () => {
  const stops = discoveries(new Date(2026, 11, 19));
  const sizes = new Set();
  for (const stop of stops) {
    const index = discoverySizeIndex(stop);
    if (index === undefined) continue;
    sizes.add(index);
    const body = sizeBody(index);
    if ('id' in body) assert.equal(body.id, stop.id);
    else assert.equal(body.name, stop.title, stop.id);
    if (stop.radiusKm) assert.equal(body.radiusKm, stop.radiusKm, stop.id);
    if (stop.planet) assert.equal(body.planet, stop.planet);
    if (stop.component) assert.equal(body.radiusKm, stop.component.radius * 695700);
    if (stop.solarIndex !== undefined) assert.equal(index, stop.solarIndex);
    assert.equal(discoverySizeIndex({ ...stop, title: 'A different caption' }), index);
  }
  assert.equal(sizes.size, sizeCatalog().length);
  for (const id of ['planet/51 Peg b', 'planet/Proxima Cen b']) {
    assert.equal(discoverySizeIndex(stops.find((d) => d.id === id)), undefined);
  }
});

test('flyby size lookup separates namesakes without widening catalogSize or reordering search', () => {
  const before = searchSizes('').map((body) => body.index);
  const stops = new Map(getTourCatalog().map((d) => [d.id, d]));
  for (const [id, name] of [
    ['moon/Europa', 'Europa'], ['belt/Europa', '(52) Europa'], ['solar/Sun', 'Sun'],
    ['planet/Kepler-16 b', 'Kepler-16 b'], ['component/Kepler-16 B', 'Kepler-16 B'],
  ]) assert.equal(sizeBody(discoverySizeIndex(stops.get(id))).name, name);
  assert.equal(discoverySizeIndex({ ...stops.get('moon/Europa'), id: 'unknown/Europa' }), undefined);
  assert.equal(catalogSize('solar/Sun'), undefined);
  assert.equal(catalogSize('planet/Kepler-16 b'), undefined);
  assert.deepEqual(searchSizes('').map((body) => body.index), before);
});

test('the collection preserves solar indices and offers each world and star once', () => {
  const catalog = sizeCatalog();
  assert.equal(sizeCatalog(), catalog);
  assert.deepEqual(new Set(searchSizes('')), new Set(catalog));
  assert.deepEqual(searchSizes('').slice(0, 3).map((body) => body.name), ['Earth', 'TRAPPIST-1 e', 'Proxima Centauri']);
  assert.equal(new Set(catalog.map((body) => body.name)).size, catalog.length);
  for (const [index, body] of catalog.entries()) {
    assert.equal(body.index, index);
    assert.equal(sizeBody(index), body);
    assert.ok(Number.isFinite(body.radiusKm) && body.radiusKm > 0, body.name);
    if (index < SOLAR_DATA.length) {
      assert.equal(body.kind, 'solar');
      assert.equal(body.name, SOLAR_DATA[index].name);
      assert.equal(body.radiusKm, SOLAR_DATA[index].radiusKm);
    } else if ('id' in body) {
      assert.equal(catalogSize(body.id), body);
    } else if (body.kind === 'planet') {
      assert.ok(!body.planet.controversial);
      assert.equal(body.radiusKm, body.planet.radius * 6378.1);
    } else {
      assert.equal(body.kind, 'star');
      assert.equal(body.radiusKm, body.star.radius * 695700);
    }
  }
  assert.equal(searchSizes('', 'planet').length, 4865);
  assert.equal(searchSizes('', 'star').length, 6962);
  // Missing measurements, including planets known only from radial velocity,
  // and contested detections should never acquire illustrative radii.
  for (const query of ['Vega', 'Proxima Centauri b', '51 Peg b', 'Kepler-452 b']) {
    assert.deepEqual(searchSizes(query), [], query);
  }
});

test('the Solar System includes catalog radii and confirmed companions, with spin kept to the original ten', () => {
  const solar = searchSizes('', 'solar');
  assert.deepEqual(solar, sizeCatalog().slice(0, 10));
  assert.deepEqual(searchSizes('Europa', 'solar'), []);
  const system = searchSizes('', 'system');
  assert.equal(system.length, 1635);
  for (const [kind, total, first] of [
    ['moon', 574, ['Moon', 'Ganymede', 'Titan']],
    ['main', 893, ['Ceres', 'Vesta', 'Pallas']],
    ['kuiper', 159, ['Pluto', 'Eris', 'Haumea']],
  ]) {
    const group = searchSizes('', kind);
    assert.equal(group.length, total);
    assert.deepEqual(group.slice(0, 3).map((x) => x.name), first);
    assert.ok(group.every((x) => system.includes(x)));
  }
  assert.equal(searchSizes("Earth's moon", 'moon')[0], sizeBody(9));
  const expected = getTourCatalog().filter((d) =>
    d.system === 'Solar System' && d.solarIndex === undefined && d.radiusKm > 0
    && d.companion?.moon.record?.status !== 'probable');
  assert.equal(expected.length, system.length - solar.length);
  for (const d of expected) {
    const body = catalogSize(d.id);
    assert.equal(body?.rawName, d.title, d.id);
    assert.equal(body.radiusKm, d.radiusKm, d.id);
    assert.equal(body.parentName, d.parentName, d.id);
    assert.equal(body.kind, d.belt ?? 'moon');
  }
  for (const id of [
    'solar/Moon', 'planet/TRAPPIST-1 e', 'belt/Albion', 'moon/S/2020 S 49',
    'moon/2004 VU75/Companion', 'moon/139775/S/2003 (139775) 1',
  ]) assert.equal(catalogSize(id), undefined, id);
  assert.equal(catalogSize('moon/Pluto/Charon').radiusKm, 606);
  assert.equal(catalogSize('moon/Quaoar/Weywot').radiusKm, 73);
  assert.equal(catalogSize('belt/Orcus').radiusKm, 455);
  assert.match(catalogSize('moon/S/2009 S 1').detail, /Estimated/);
  assert.match(catalogSize('moon/Huya/Companion').detail, /Estimated/);
  assert.match(catalogSize('belt/Eris').detail, /Estimated/);
});

test('Earth’s Moon supports the same parent and moon searches in size and spin comparisons', () => {
  for (const query of ['Earth Moon', 'Moon Earth', 'Earth moons', '  eArTh-MoOn  ', 'Luna', 'Earth’s Moon']) {
    for (const kind of [undefined, 'system', 'moon', 'solar']) {
      assert.deepEqual(searchSizes(query, kind), [sizeBody(9)], query + ' in ' + (kind ?? 'All'));
    }
    for (const kind of ['planet', 'star']) {
      assert.deepEqual(searchSizes(query, kind), [], query + ' in ' + kind);
    }
  }
  assert.equal(searchSizes('Earth')[0], sizeBody(3));
});

test('exact moon searches exclude partial aliases before sorting by closest size', () => {
  const moon = sizeBody(9);
  for (const query of ['Moon', '  tHe-ＭＯＯＮ!  ']) {
    for (const kind of [undefined, 'system', 'moon', 'solar']) {
      const results = searchSizes(query, kind);
      assert.equal(results.length, 1, query + ' in ' + (kind ?? 'All'));
      assert.equal(results[0], moon);
    }
    for (const kind of ['star', 'planet', 'main', 'kuiper']) {
      assert.deepEqual(searchSizes(query, kind), [], query + ' in ' + kind);
    }
  }
  assert.deepEqual(searchSizes('Anthe moon'), [catalogSize('moon/Anthe')]);
  assert.deepEqual(closestSizes(searchSizes('Moon'), 3), [moon]);
  assert.deepEqual(closestSizes(searchSizes('Moon'), moon.index), []);
  assert.deepEqual(searchSizes('moons'), searchSizes('', 'moon'));
  assert.deepEqual(searchSizes('Mars moon').map((body) => body.name), ['Phobos', 'Deimos']);
});

test('shared names, planet designations and companion aliases lead to the correct physical body', () => {
  assert.deepEqual(searchSizes('Europa').slice(0, 2).map((x) => x.name), ['Europa', '(52) Europa']);
  assert.equal(searchSizes('Europa', 'main')[0], catalogSize('belt/Europa'));
  assert.equal(searchSizes('Io', 'system')[0], catalogSize('moon/Io'));
  assert.equal(searchSizes('Atlas')[0].kind, 'star');
  assert.equal(searchSizes('Atlas', 'system')[0].name, 'Atlas (Saturn)');
  assert.equal(searchSizes('Pluto moons', 'moon').length, 5);
  for (const [query, id] of [
    ['Europa asteroid', 'belt/Europa'], ['Europa moon', 'moon/Europa'],
    ['Jupiter Europa', 'moon/Europa'], ['(52) Europa', 'belt/Europa'], ['A858 CA', 'belt/Europa'],
    ['MPC 52', 'belt/Europa'], ['134340', 'belt/Pluto'], ['2003 UB313', 'belt/Eris'],
    ['Eris I', 'moon/Eris/Dysnomia'], ['1995 TL8 companion', 'moon/48639/Companion'],
  ]) assert.equal(searchSizes(query)[0]?.id, id, query);
});

test('MPC numbers match whole size catalog IDs while other searches allow fragments', () => {
  const ids = (query, kind) => searchSizes(query, kind).map((body) => body.id);
  for (const query of ['MPC 52', 'mPc-５２', '(52) Eur']) {
    assert.deepEqual(ids(query), ['belt/Europa'], query);
  }
  assert.deepEqual(ids('MPC 520'), ['belt/Franziska']);
  assert.deepEqual(ids('MPC 52', 'main'), ['belt/Europa']);
  assert.deepEqual(ids('MPC 52', 'kuiper'), []);
  assert.deepEqual(ids('MPC 13434'), []);
  assert.ok(ids('13434').includes('belt/Pluto'));
  assert.ok(ids('MPC').includes('belt/Europa'));
});

test('displayed minor planet numbers find the same sizes as full MPC IDs', () => {
  const ids = (query, kind) => searchSizes(query, kind).map((body) => body.id);
  assert.deepEqual(ids('No. 52'), ['belt/Europa']);
  assert.deepEqual(ids('  nO.５２０  ', 'main'), ['belt/Franziska']);
  assert.deepEqual(ids('No. 52', 'kuiper'), []);
  assert.deepEqual(ids('No. 13434'), []);
  assert.deepEqual(ids('No. 134340'), ids('MPC 134340'));
  assert.deepEqual(ids('No. 16'), ['belt/Psyche']);
  assert.ok(!ids('NO16').includes('belt/Psyche'));
});

test('exact primary designations find eligible moons after direct size matches', () => {
  const ids = (query, kind) => searchSizes(query, kind).map((body) => body.id);
  const moons = ['Charon', 'Hydra', 'Nix', 'Kerberos', 'Styx'].map((name) => 'moon/Pluto/' + name);
  for (const query of ['134340', '1930 BM', 'MPC 134340', '(134340) Pluto']) {
    assert.deepEqual(ids(query, 'moon'), moons, query);
    assert.deepEqual(ids(query), ['belt/Pluto', ...moons], query);
  }
  assert.deepEqual(ids('MPC 134340', 'kuiper'), ['belt/Pluto']);
  assert.deepEqual(ids('MPC 134340', 'solar'), []);
  assert.deepEqual(ids('MPC 13434', 'moon'), []);
  assert.deepEqual(ids('MPC 52', 'moon'), []);
  assert.deepEqual(ids('MPC 48639', 'moon'), ['moon/48639/Companion']);
  for (const query of ['MPC 50000', '50000']) {
    assert.deepEqual(ids(query, 'moon'), ['moon/Quaoar/Weywot'], query);
  }
});

test('bare HIP numbers rank ahead of fragments but after exact minor planet numbers', () => {
  const names = (query, kind) => searchSizes(query, kind).map((body) => body.name);
  assert.deepEqual(names('1086').slice(0, 2), ['23 Andromedae', '20 Pegasi']);
  assert.equal(names('１０８６', 'star')[0], '23 Andromedae');
  assert.equal(names('HIP 1086')[0], '23 Andromedae');
  assert.equal(names('50', 'star')[0], 'HIP 50');
  assert.deepEqual(names('50').slice(0, 2), ['Virginia', 'HIP 50']);
  assert.deepEqual(names('MPC 50'), ['Virginia']);
  assert.equal(names('50', 'main')[0], 'Virginia');
});

test('size search distinguishes GJ 34.1 from GJ 341 and its planet', () => {
  const names = (query) => searchSizes(query).map((body) => body.name);
  assert.deepEqual(names('GJ 34.1'), ['64 Piscium']);
  assert.deepEqual(names('GJ 341'), ['GJ 341', 'GJ 341 b']);
});

test('search understands aliases, short fragments, and planet vs stellar component suffixes', () => {
  for (const [query, name] of [
    [' luna ', 'Moon'], ['dog star', 'Sirius A'], ['α Centauri B', 'Alpha Centauri B'],
    ['HIP 70890', 'Proxima Centauri'], ['55 Cancri e', '55 Cnc e'], ['TRAPPIST1E', 'TRAPPIST-1 e'],
    ['Kepler-16 b', 'Kepler-16 b'], ['Kepler-16 B', 'Kepler-16 B'],
  ]) assert.equal(searchSizes(query)[0].name, name, query);
  const pair = ['Kepler-16 b', 'Kepler-16 B'];
  const firstTwo = (query) => searchSizes(query).slice(0, 2).map((body) => body.name);
  assert.deepEqual(firstTwo('(Kepler-16 b)'), pair);
  assert.deepEqual(firstTwo('kepler16ｂ'), pair);
  assert.deepEqual(firstTwo('Kepler-16 B.'), pair.toReversed());
  assert.deepEqual(firstTwo('kepler16Ｂ'), pair.toReversed());
  assert.equal(searchSizes('kepler16b', 'star')[0].name, 'Kepler-16 B');
  assert.equal(searchSizes('kepler16B', 'planet')[0].name, 'Kepler-16 b');
  assert.ok(searchSizes('iri', 'star').some((body) => body.name === 'Sirius B'));
  assert.equal(searchSizes('TRAPPIST-1', 'planet').length, 7);
  assert.deepEqual(searchSizes('---'), []);
});

test('closest sizes rank by unrounded diameter difference without changing the default search', () => {
  const matches = searchSizes('');
  const before = matches.map((body) => body.index);
  const mercury = sizeBody(1);
  const ranked = closestSizes(matches, mercury.index);
  assert.equal(ranked[0], catalogSize('moon/Callisto'));
  assert.equal(ranked.length, matches.length - 1);
  assert.deepEqual(new Set(ranked), new Set(matches.filter((body) => body !== mercury)));
  const gap = (body) => Math.abs(2 * body.radiusKm - 2 * mercury.radiusKm);
  for (let i = 1; i < ranked.length; i++) assert.ok(gap(ranked[i - 1]) <= gap(ranked[i]), ranked[i].name);
  assert.deepEqual(matches.map((body) => body.index), before);
});

test('closest sizes keep the search filters and preserve input order for equal catalog diameters', () => {
  const planets = closestSizes(searchSizes('TRAPPIST-1', 'planet'), 3);
  assert.deepEqual(planets.map((body) => body.name), [
    'TRAPPIST-1 f', 'TRAPPIST-1 e', 'TRAPPIST-1 c', 'TRAPPIST-1 b',
    'TRAPPIST-1 g', 'TRAPPIST-1 d', 'TRAPPIST-1 h',
  ]);
  assert.equal(closestSizes(searchSizes('', 'planet'), 5)[0].name, 'Kepler-425 b');
  const sun = sizeBody(0);
  const twins = searchSizes('', 'star').filter((star) => star.radiusKm === sun.radiusKm).reverse();
  assert.ok(twins.length > 1);
  assert.deepEqual(closestSizes([sizeBody(3), sun, ...twins], sun.index), [...twins, sizeBody(3)]);
  assert.deepEqual(closestSizes([sun], sun.index), []);
});

test('the same scale spans terrestrial planets, compact companions and supergiants', () => {
  const [trappist] = searchSizes('TRAPPIST-1 e');
  const [sirius] = searchSizes('Sirius B');
  const [giant] = searchSizes('Betelgeuse');
  assert.equal(formatRatio(compareSizes(3, giant.index).volumeRatio), '580.7 trillion×');
  assert.equal(formatDiameter(trappist.index), '11,736 km');
  assert.equal(formatDiameter(sirius.index), '11,268 km');
  assert.equal(formatDiameter(giant.index), '1,063,029,600 km');
  assert.equal(formatRatio(compareSizes(3, trappist.index).diameterRatio), '1.086×');
  const ratio = compareSizes(sirius.index, giant.index);
  assert.equal(ratio.larger, giant.index);
  assert.equal(ratio.volumeRatio, (giant.radiusKm / sirius.radiusKm) ** 3);
  for (const overlay of [false, true]) {
    const { disks: [small, large] } = sizeLayout(sirius.index, giant.index, 320, 470, overlay);
    assert.ok(small.radius > 0 && 2 * small.radius < 1);
    assert.ok(Math.abs(large.radius / small.radius - ratio.diameterRatio) < 1e-9);
    assert.equal(small.y === large.y, overlay);
  }
});
