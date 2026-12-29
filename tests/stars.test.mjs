import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Vector3 } from 'three';
import { skyPeaks } from '../src/engine/skyCoordinates.ts';
import {
  STARS, browseStars, catalogKey, compareStars, searchStars, skyAngleLabel, starGapLabel, starSeparation,
} from '../src/engine/stars.ts';

test('the local catalog has unique IDs, finite directions and no placeholder distances', () => {
  assert.equal(STARS.length, 9285);
  assert.equal(new Set(STARS.map((s) => s.id)).size, STARS.length);
  assert.equal(new Set(STARS.map((s) => s.name)).size, STARS.length);
  assert.equal(new Set(STARS.map((s) => s.constellation)).size, 88);
  assert.equal(STARS.filter((s) => s.distanceLy === null).length, 209);
  assert.equal(STARS.filter((s) => s.magnitude === null).length, 34);
  for (const star of STARS) {
    assert.ok(star.id && star.name && star.constellation);
    assert.ok(!['Sol', 'Sun'].includes(star.name));
    assert.ok(star.raDeg >= 0 && star.raDeg < 360);
    assert.ok(Math.abs(star.decDeg) <= 90);
    assert.ok(Math.abs(star.direction.length() - 1) < 1e-12);
    assert.ok(star.distanceLy === null || (star.distanceLy > 0 && star.distanceLy < 10000));
  }
});

test('names, identifiers, Bayer letters, Flamsteed numbers and constellations are searchable', () => {
  for (const [term, name] of [
    ['HIP32349', 'Sirius'],
    ['HD 48915', 'Sirius'],
    ['hr 2491', 'Sirius'],
    ['Dog Star', 'Sirius'],
    ['North Star', 'Polaris'],
    ['Alpha Centauri', 'Alpha Centauri A'],
    ['Toliman', 'Alpha Centauri B'],
    ['α Cen C', 'Proxima Centauri'],
    ['gj551', 'Proxima Centauri'],
    ['β Ori', 'Rigel'],
    ['58 Orionis', 'Betelgeuse'],
    ['alpha lyrae', 'Vega'],
    ['Barnard’s Star', "Barnard's Star"],
    ['Teegardens star', "Teegarden's Star"],
    ['trappist 1', 'TRAPPIST-1'],
    ['2MASS J23062928-0502285', 'TRAPPIST-1'],
  ])
    assert.equal(searchStars(term)[0]?.name, name, term);
  assert.ok(searchStars('canis major').some((s) => s.hip === 32349));
  assert.deepEqual(
    searchStars('53 Aquarii').map((s) => s.name),
    ['53 Aquarii (HR 8544)', '53 Aquarii (HR 8545)'],
  );
  assert.equal(searchStars('does not exist').length, 0);
});

test('catalog keys keep decimal points between digits in designations and search fragments', () => {
  for (const [query, key] of [
    ['Kepler-16 b', 'kepler16b'], ['No. 52', 'no52'], ['β Ori', 'betaori'], ['...', ''],
    ['Gl. 341', 'gl341'], ['GJ 34.', 'gj34'], ['KOI-1599.01', 'koi1599.01'],
  ]) assert.equal(catalogKey(query), key, query);

  const names = (query) => searchStars(query).map((star) => star.name);
  assert.deepEqual(names('GJ 54.1'), ['Gl 54.1']);
  assert.deepEqual(names('GJ 541'), ['Arcturus', 'Gl 541.1']);
  assert.deepEqual(names('(gL. ８７．１a)'), ['66 Ceti']);
  assert.deepEqual(names('Gliese 871A'), ['Gl 871A']);
  assert.deepEqual(names('34.1'), ['64 Piscium', 'Gl 534.1A']);
  assert.deepEqual(names('54.1'), ['Gl 654.1', 'Gl 54.1']);
  assert.deepEqual(names('87.1A'), ['66 Ceti']);
});

test('the star finder keeps its highlights and ranks exact matches first by default', () => {
  assert.deepEqual(
    browseStars('  ', 'Highlights').map((s) => s.name),
    [
      'Proxima Centauri', 'Alpha Centauri A', "Barnard's Star", 'Sirius',
      'Vega', 'Polaris', 'Betelgeuse', 'TRAPPIST-1',
    ],
  );
  const matches = browseStars('GJ 1', 'Highlights');
  assert.deepEqual(matches, searchStars('GJ 1'));
  assert.equal(matches[0].name, 'Gl 1');
  assert.equal(browseStars('GJ 1', 'Brightest')[0].name, 'Capella');
});

test('distance and brightness preserve all matches, stable ties and unknowns at the end', () => {
  const original = STARS.slice();
  for (const [order, field] of [['Nearest', 'distanceLy'], ['Brightest', 'magnitude']]) {
    for (const query of ['', 'Orion', 'GJ 1', 'HIP 91262', 'does not exist']) {
      const matches = query ? searchStars(query) : original;
      const known = matches.filter((s) => s[field] !== null).sort((a, b) => a[field] - b[field]);
      const expected = known.concat(matches.filter((s) => s[field] === null));
      const results = browseStars(query, order);
      assert.equal(results.length, expected.length);
      expected.forEach((star, i) => assert.equal(results[i], star, `${order} ${query} at ${i}`));
    }
    assert.deepEqual(STARS, original);
    assert.equal(searchStars('HIP 91262')[0].name, 'Vega');
  }
});

test('complete constellation names keep neighboring search terms out of the star finder', () => {
  for (const name of new Set(STARS.map((star) => star.constellation))) {
    const members = STARS.filter((star) => star.constellation === name);
    const query = ' ' + name.toLowerCase() + ' ';
    assert.deepEqual(browseStars(query, 'Highlights'), members);
    for (const order of ['Nearest', 'Brightest']) {
      const results = browseStars(query, order);
      assert.equal(results.length, members.length);
      assert.ok(results.every((star) => star.constellation === name), name);
    }
  }
  assert.equal(browseStars('Taur', 'Nearest')[0].name, 'Proxima Centauri');
  assert.equal(browseStars('Taurus', 'Nearest')[0].constellation, 'Taurus');
});

test('the nearby data replace old parallaxes and preserve distinct components', () => {
  const nearby = STARS.filter((s) => s.distanceLy !== null && s.distanceLy <= 32.616).sort(
    (a, b) => a.distanceLy - b.distanceLy,
  );
  assert.equal(nearby.length, 338);
  assert.deepEqual(
    nearby.slice(0, 5).map((s) => s.name),
    ['Proxima Centauri', 'Alpha Centauri A', 'Alpha Centauri B', "Barnard's Star", 'Wolf 359'],
  );
  assert.ok(Math.abs(nearby[0].distanceLy - 4.2465) < 0.001);
  assert.ok(Math.abs(nearby[0].raDeg - 217.429) < 0.001);
  assert.ok(Math.abs(nearby[3].distanceLy - 5.963) < 0.001);
  assert.equal(nearby[1].distanceLy, nearby[2].distanceLy);
  assert.ok(nearby[1].direction.angleTo(nearby[2].direction) > 0);
  assert.equal(searchStars('TRAPPIST-1')[0].constellation, 'Aquarius');
});

test('stellar directions coincide with bright points in the independently projected NASA sky', () => {
  const peaks = skyPeaks(readFileSync(new URL('../src/maps/starPeaks.bin', import.meta.url)));
  const position = peaks.getAttribute('position');
  const tint = peaks.getAttribute('tint');
  const dir = new Vector3();
  for (const name of ['Sirius', 'Vega', 'Betelgeuse', 'Rigel']) {
    const [{ direction }] = searchStars(name);
    let nearest = Infinity;
    for (let i = 0; i < position.count; i++) {
      if (tint.getY(i) > 0.9)
        nearest = Math.min(nearest, dir.fromBufferAttribute(position, i).angleTo(direction));
    }
    assert.ok(nearest < (0.01 * Math.PI) / 180, name);
  }
});

test('separation uses the angle at the Sun and the full distance between fixed sky positions', () => {
  const star = (x, y, r) => ({ direction: new Vector3(x, y, 0).normalize(), distanceLy: r });
  const a = star(1, 0, 3);
  assert.deepEqual(starSeparation(a, star(0, 1, 4)), { angle: 90, gap: 5 });
  assert.deepEqual(starSeparation(a, star(-1, 0, 4)), { angle: 180, gap: 7 });
  assert.deepEqual(starSeparation(a, star(1, 0, 4)), { angle: 0, gap: 1 });
  assert.deepEqual(starSeparation(a, star(0, 1, null)), { angle: 90, gap: null });
  const [vega] = searchStars('Vega');
  const [altair] = searchStars('Altair');
  const before = vega.direction.clone();
  const pair = starSeparation(vega, altair);
  assert.deepEqual(starSeparation(altair, vega), pair);
  assert.ok(Math.abs(pair.angle - 34.19518) < 0.00001);
  assert.ok(Math.abs(pair.gap - 14.62863) < 0.00001);
  assert.deepEqual(vega.direction, before);
});

test('pair results exclude the reference and distinguish apparent and spatial neighbors', () => {
  const [vega] = searchStars('Vega');
  const original = STARS.slice();
  assert.equal(compareStars(vega, '', 'Highlights').length, 7);
  assert.deepEqual(compareStars(vega, 'HIP 91262', 'Highlights'), []);
  for (const [order, field, first] of [
    ['Sky angle', 'angle', 'HIP 91552'],
    ['3D gap', 'gap', 'Gl 747A'],
  ]) {
    const results = compareStars(vega, '', order);
    assert.equal(new Set(results).size, original.length - 1);
    assert.ok(!results.includes(vega));
    assert.equal(results[0].name, first);
    const values = results.map((star) => starSeparation(vega, star)[field] ?? Infinity);
    assert.ok(values.every((v, i) => i === 0 || values[i - 1] <= v));
    assert.deepEqual(compareStars(vega, 'Lyra', order), results.filter((s) => s.constellation === 'Lyra'));
  }
  assert.deepEqual(STARS, original);
});

test('close companions, shared positions and missing distances do not imply a zero physical gap', () => {
  const pair = (a, b) => starSeparation(searchStars(a)[0], searchStars(b)[0]);
  const sirius = pair('Sirius', 'Sirius B');
  assert.equal(skyAngleLabel(sirius.angle), '6.19″');
  assert.equal(starGapLabel(sirius.gap), '<0.001 ly');
  const shared = pair('Gl 667A', 'Gl 667B');
  assert.equal(skyAngleLabel(shared.angle), 'Unresolved');
  assert.equal(starGapLabel(shared.gap), 'Unresolved');
  const unknown = pair('Beta Phoenicis', 'Vega');
  assert.ok(unknown.angle > 0);
  assert.equal(starGapLabel(unknown.gap), 'Unknown');
});
