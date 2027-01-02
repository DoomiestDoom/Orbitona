import assert from 'node:assert/strict';
import test from 'node:test';
import { categories, catalogTypes, searchObjects, objectTarget } from '../src/engine/objectSearch.ts';
import { getTourCatalog } from '../src/engine/tourCatalog.ts';
import { MULTIPLES } from '../src/engine/multipleSystems.ts';
import { MAIN_BELT, KUIPER_BELT, SATELLITE_HOSTS, DISTANT_TNOS } from '../src/engine/beltData.ts';
import aliases from '../src/engine/beltAliases.json' with { type: 'json' };

test('all catalog objects are browsable once, independently of flyby order', () => {
  const rows = categories.slice(1).flatMap((category) => searchObjects('', category));
  const byId = new Map(rows.map((row) => [row.id, row]));
  assert.equal(rows.length, byId.size);
  for (const subject of getTourCatalog()) assert.equal(byId.get(subject.id)?.subject, subject, subject.id);
  for (const multiple of MULTIPLES) {
    const system = byId.get('system/' + multiple.name);
    assert.equal(system.category, 'Systems');
    assert.equal(objectTarget(system).focus, null);
  }
  const belts = [...MAIN_BELT, ...KUIPER_BELT, ...SATELLITE_HOSTS, ...DISTANT_TNOS];
  for (const [name] of belts) {
    if (!/^\d{4} /.test(name)) assert.ok(aliases[name]?.length, name);
  }
});

test('shared object names keep distinct categories, parents and camera targets', () => {
  const europa = searchObjects('Europa');
  assert.deepEqual(
    europa.map((row) => row.id),
    ['moon/Europa', 'belt/Europa'],
  );
  assert.deepEqual(
    europa.map((row) => objectTarget(row).focus.group),
    [5, 'main'],
  );
  assert.match(europa[0].detail, /Jupiter/);
  assert.match(europa[1].detail, /52/);
  assert.equal(searchObjects('Europa', 'Asteroids')[0].id, 'belt/Europa');
  assert.equal(objectTarget(searchObjects('Charon')[0]).focus.satellite, 'Charon');
  assert.equal(objectTarget(searchObjects('Quaoar companion')[0]).detail.host, 'Quaoar');
  assert.equal(searchObjects('Jupiter Europa')[0].id, 'moon/Europa');
  assert.equal(searchObjects('does-not-exist').length, 0);
});

test('a full name followed by moon or asteroid distinguishes namesakes', () => {
  const ids = (query, filter, scene) => searchObjects(query, filter, scene).map((row) => row.id);
  const catalog = getTourCatalog();
  const moons = new Map(catalog.filter((d) => d.kind === 'moon').map((d) => [d.title, d.id]));
  for (const { belt, title, id } of catalog) {
    if (belt !== 'main' || !moons.has(title)) continue;
    assert.deepEqual(ids(title + ' moon'), [moons.get(title)], title);
    assert.deepEqual(ids(title + ' asteroid'), [id], title);
  }
  assert.deepEqual(ids('  eUrOpA-MOON  ', 'Moons'), ['moon/Europa']);
  assert.deepEqual(ids('Europa asteroid', 'Asteroids'), ids('asteroid Europa'));
  assert.deepEqual(ids('Europa moon', 'Asteroids'), []);
  assert.deepEqual(ids('Europa asteroid', 'Moons'), []);
  assert.deepEqual(ids('Europa moon', 'Probable moons'), []);
  assert.deepEqual(ids('Europa asteroid', 'Dwarf planets'), []);
  for (const query of ['Europ moon', 'Europa moo', 'Europ asteroid', 'Europa ast', 'Moon moon']) {
    assert.deepEqual(ids(query), [], query);
  }
  const scene = [{ id: 76, name: 'Europa moon', bodyClass: 'planet' }];
  for (const query of ['Europa moon', 'europa moon']) {
    assert.deepEqual(ids(query, 'All', scene), ['scene/76', 'moon/Europa']);
  }
});

test('unsearchable text never opens a whole catalog filter and keeps literal scene matches', () => {
  for (const [query, filter] of [
    ['---', 'All'], ['---', 'Stars'], ['🪐', 'Planets'], ['???', 'Rocky planets'], ['TNO ---', 'All'],
  ]) assert.equal(searchObjects(query, filter).length, 0, query + ' in ' + filter);

  const planet = { name: '🪐', bodyClass: 'planet', id: 12 };
  const rows = searchObjects('🪐', 'Planets', [planet]);
  assert.equal(rows.length, 1);
  assert.equal(objectTarget(rows[0]).body, planet);
  assert.equal(searchObjects('   ', 'Rocky planets').length, 4);
  assert.equal(searchObjects('TNO').length, searchObjects('', 'TNOs').length);
});

test('decimal catalog IDs select the right star without mixing in a different system', () => {
  const ids = (query) => searchObjects(query).map((row) => row.id);
  assert.deepEqual(ids('GJ 34.1'), ['star/hip-3810']);
  assert.deepEqual(ids('GJ 341'), ['host/GJ 341', 'system/GJ 341', 'planet/GJ 341 b']);
  assert.deepEqual(ids('Gl 87.1A'), ['star/hip-10305']);
  assert.deepEqual(ids('Gl 871A'), ['star/hip-112117']);
});

test('object search distinguishes planet and star suffixes across spelling variants', () => {
  const kepler = ['planet/Kepler-16 b', 'component/Kepler-16 B'];
  const cancri = ['planet/55 Cnc b', 'host/55 Cnc B'];
  const firstTwo = (query) => searchObjects(query).slice(0, 2).map((row) => row.id);
  for (const query of ['kepler16b', '  KEPLER 16 b  ', 'Kepler-16 b', 'Kepler-16 b.', 'kepler16ｂ']) {
    assert.deepEqual(firstTwo(query), kepler, query);
  }
  for (const query of ['kepler16B', 'Kepler-16 B']) {
    assert.deepEqual(firstTwo(query), kepler.toReversed(), query);
  }
  assert.deepEqual(firstTwo('55cncb'), cancri);
  assert.deepEqual(firstTwo('55cncB'), cancri.toReversed());
  assert.deepEqual(firstTwo('(55 Cnc B)'), cancri.toReversed());
  assert.deepEqual(firstTwo('55cncＢ'), cancri.toReversed());
  assert.equal(objectTarget(searchObjects('kepler16b')[0]).focus.name, 'Kepler-16 b');
  assert.equal(objectTarget(searchObjects('kepler16B')[0]).focus, 'Kepler-16 B');
  assert.equal(searchObjects('kepler16b', 'Stars')[0].id, kepler[1]);
  assert.equal(searchObjects('kepler16B', 'Planets')[0].id, kepler[0]);
});

test('a lowercase planet alias outranks a matching stellar title without hiding the star', () => {
  const ids = (query, filter, scene) => searchObjects(query, filter, scene).map((row) => row.id);
  for (const [lower, upper, planet, star, ...other] of [
    ['Tau Boötis b', 'Tau Bootis B', 'planet/tau Boo b', 'component/Tau Boötis B'],
    ['γ Cephei b', 'γ Cephei B', 'planet/gam Cep b', 'component/Gamma Cephei B'],
    ['Groombridge 34 b', 'Groombridge 34 B', 'planet/GJ 15 A b', 'component/Groombridge 34 B'],
    ['HD 196885b', 'HD 196885B', 'planet/HD 196885 A b', 'component/HD 196885 B'],
    ['ψ1 Dra b', 'ψ1 Dra B', 'planet/psi1 Dra B b', 'host/psi1 Dra B', 'system/psi1 Dra B'],
  ]) {
    assert.deepEqual(ids(lower), [planet, star, ...other], lower);
    assert.deepEqual(ids(upper), [star, ...other, planet], upper);
  }
  assert.equal(objectTarget(searchObjects('(τ Boötis ｂ)')[0]).focus.name, 'tau Boo b');
  assert.equal(objectTarget(searchObjects('τ Boötis Ｂ.')[0]).focus, 'Tau Boötis B');
  assert.deepEqual(ids('Tau Boötis b', 'Stars'), ['component/Tau Boötis B']);
  assert.deepEqual(ids('Tau Boötis B', 'Planets'), ['planet/tau Boo b']);
  const scene = [{ id: 76, name: 'Tau Boötis b', bodyClass: 'planet' }];
  assert.deepEqual(ids('Tau Boötis b', 'All', scene), ['scene/76', 'planet/tau Boo b', 'component/Tau Boötis B']);
});

test('alternate designations resolve across minor planet, moon, sky and planetary catalogs', () => {
  const cases = {
    Luna: 'solar/Moon',
    'abo 4': 'belt/Vesta',
    '(52) Europa': 'belt/Europa',
    '1999 VX104': 'belt/102735',
    'KBO 134340': 'belt/Pluto',
    'MPC 136199': 'belt/Eris',
    '2003 EL61': 'belt/Haumea',
    'TNO Sedna': 'belt/Sedna',
    'S/2001 (1999 TC36) 1': 'moon/Lempo/Paha',
    Hiʻiaka: 'moon/Haumea/Hiʻiaka',
    'HIP 70890': 'component/Proxima Centauri',
    'α Centauri B': 'component/Alpha Centauri B',
    'Gl 896B': 'component/GJ 896 B',
    'Gl 473B': 'component/Wolf 424 B',
    'Proxima Centauri b': 'planet/Proxima Cen b',
    trappist1e: 'planet/TRAPPIST-1 e',
    'Kepler 16': 'system/Kepler-16',
    'TRAPPIST-1 system': 'system/TRAPPIST-1',
    'Solar System': 'system/solar',
    'Asteroid belt': 'system/main',
    'Kuiper belt': 'system/kuiper',
  };
  for (const [query, id] of Object.entries(cases)) assert.equal(searchObjects(query)[0]?.id, id, query);
  assert.equal(searchObjects('ABO').length, MAIN_BELT.length);
  assert.equal(searchObjects('KBO').length, searchObjects('', 'TNOs').length);
  assert.equal(objectTarget(searchObjects('TRAPPIST-1')[0]).focus, 'star');
  assert.equal(objectTarget(searchObjects('TRAPPIST-1', 'Systems')[0]).focus, null);
  assert.equal(objectTarget(searchObjects('TRAPPIST-1 e')[0]).focus.name, 'TRAPPIST-1 e');
});

test('the Systems filter finds a multiple by its member names and sky catalog IDs', () => {
  const systems = (query) => searchObjects(query, 'Systems').map((row) => row.id);
  for (const [query, system] of [
    ['HIP 32349', 'Sirius'], ['GJ 244B', 'Sirius'], ['α Cen B', 'Alpha Centauri'],
    ['Gliese 473B', 'Wolf 424'], ['Kepler-16 B', 'Kepler-16'],
  ]) {
    assert.deepEqual(systems(query), ['system/' + system], query);
  }
  assert.ok(systems('HIP 3234').includes('system/Sirius'));
  assert.deepEqual(systems('HIP 7751'), ['system/p Eridani', 'system/HD 330075']);
  assert.equal(objectTarget(searchObjects('HIP 7751', 'Systems')[0]).focus, null);
  assert.deepEqual(systems('HIP 91262'), []);
  for (const filter of ['All', 'Stars']) {
    assert.deepEqual(searchObjects('HIP 32349', filter).map((row) => row.id), ['component/Sirius A']);
  }
});

test('the Systems filter ranks complete HIP numbers ahead of fragments', () => {
  const systems = (query) => searchObjects(query, 'Systems').map((row) => row.id);
  assert.deepEqual(systems('21152').slice(0, 3), ['system/HIP 21152', 'system/CoRoT-31', 'system/HIP 109600']);
  assert.equal(systems('７２')[0], 'system/Gaia-14 A');
  assert.equal(systems('2115')[0], 'system/CoRoT-31');
  const target = objectTarget(searchObjects('21152', 'Systems')[0]);
  assert.equal(target.destination.host.name, 'HIP 21152');
  assert.equal(target.focus, null);
  assert.equal(searchObjects('72')[0].id, 'belt/Feronia');
  const all = searchObjects('21152').slice(0, 2).map((row) => row.id);
  assert.deepEqual(all, ['host/HIP 21152', 'host/CoRoT-31']);
});

test('a primary designation can identify an unnamed companion without repeating the host', () => {
  const ids = (query, filter) => searchObjects(query, filter).map((row) => row.id);
  const companion = ['moon/48639/Companion'];
  assert.deepEqual(ids('1995 TL8 companion'), companion);
  assert.deepEqual(ids('48639 companion'), companion);
  assert.deepEqual(ids('1995 TL8 48639 companion'), companion);
  assert.deepEqual(ids('  2000 eb173 COMPANION  ', 'Moons'), ['moon/Huya/Companion']);
  assert.deepEqual(ids('2002 LM60 companion', 'Probable moons'), ['moon/Quaoar/Companion']);
  assert.deepEqual(ids('2002 LM60 companion', 'TNOs'), []);
  assert.deepEqual(ids('2002 LM60 Weywot'), ['moon/Quaoar/Weywot']);
  assert.equal(objectTarget(searchObjects('1995 TL8 companion')[0]).detail.host, '48639');
});

test('whole constellation names rank their stars ahead of partial matches but behind exact names', () => {
  const ids = (query, filter, scene) => searchObjects(query, filter, scene).map((row) => row.id);
  for (const [query, constellation] of [['  sAgItTa  ', 'Sagitta'], ['Taurus', 'Taurus']]) {
    const members = getTourCatalog()
      .filter((d) => d.kind === 'star' && d.star?.constellation === constellation)
      .map((d) => d.id);
    for (const filter of ['All', 'Stars']) {
      const results = ids(query, filter);
      assert.deepEqual(results.slice(0, members.length), members, query + ' in ' + filter);
      assert.equal(new Set(results).size, results.length);
    }
  }
  const fragment = searchObjects('Sagitt');
  assert.equal(fragment[0].title, 'Kaus Australis');
  assert.deepEqual(fragment.map((row) => row.id), ids('Sagit'));
  const neighbors = fragment.filter((row) => row.subject.star?.constellation === 'Sagittarius');
  assert.deepEqual(ids('Sagitta').slice(-neighbors.length), neighbors.map((row) => row.id));
  assert.ok(ids('Taurus').includes('component/Alpha Centauri A'));
  assert.deepEqual(ids('Taurus', 'Systems'), ['system/Alpha Centauri']);
  assert.equal(ids('hydra')[0], 'moon/Pluto/Hydra');
  const scene = [{ id: 76, name: 'Sagitta', bodyClass: 'planet' }];
  assert.equal(ids('Sagitta', 'All', scene)[0], 'scene/76');
});

test('a full parent name followed by moons finds that group without broadening partial matches', () => {
  const ids = (query, filter, scene) => searchObjects(query, filter, scene).map((row) => row.id);
  const mars = ['moon/Phobos', 'moon/Deimos'];
  assert.deepEqual(ids('  mArS-mOoNs  '), mars);
  assert.deepEqual(ids('Pluto moons', 'Moons'),
    ['Charon', 'Styx', 'Nix', 'Kerberos', 'Hydra'].map((name) => 'moon/Pluto/' + name));
  const jupiter = getTourCatalog().filter((d) => d.kind === 'moon' && d.parentName === 'Jupiter');
  assert.deepEqual(ids('Jupiter moons'), jupiter.map((d) => d.id));
  assert.deepEqual(ids('Mars moons', 'Planets'), []);
  assert.deepEqual(ids('Quaoar moons', 'Probable moons'), ['moon/Quaoar/Companion']);
  assert.deepEqual(ids('Plu moons'), []);
  assert.deepEqual(ids('Venus moons'), []);
  assert.deepEqual(ids('Moon'), ['solar/Moon']);
  const scene = [{ id: 76, name: 'Mars moons', bodyClass: 'planet' }];
  assert.deepEqual(ids('Mars moons', 'All', scene), ['scene/76', ...mars]);
});

test('MPC numbers match whole catalog IDs while scene names and other searches allow fragments', () => {
  const ids = (query, filter, scene) => searchObjects(query, filter, scene).map((row) => row.id);
  for (const query of ['MPC 52', 'mPc-５２', '(52) Eur']) {
    assert.deepEqual(ids(query), ['belt/Europa'], query);
  }
  assert.deepEqual(ids('MPC 520'), ['belt/Franziska']);
  assert.deepEqual(ids('MPC 52', 'Asteroids'), ['belt/Europa']);
  assert.deepEqual(ids('MPC 52', 'TNOs'), []);
  assert.deepEqual(ids('MPC 13434'), []);
  assert.ok(ids('13434').includes('belt/Pluto'));
  assert.ok(ids('MPC').includes('belt/Europa'));
  const scene = [{ id: 76, name: 'MPC 520 model', bodyClass: 'planet' }];
  assert.deepEqual(ids('MPC 52', 'All', scene), ['belt/Europa', 'scene/76']);
});

test('displayed minor planet numbers find the same objects as full MPC IDs', () => {
  const ids = (query, filter, scene) => searchObjects(query, filter, scene).map((row) => row.id);
  assert.deepEqual(ids('No. 1'), ['belt/Ceres']);
  assert.deepEqual(ids('No. 52'), ['belt/Europa']);
  assert.deepEqual(ids('no.５２０'), ['belt/Franziska']);
  assert.deepEqual(ids('No. 52', 'TNOs'), []);
  assert.deepEqual(ids('No. 13434'), []);
  assert.deepEqual(ids('No. 134340'), ids('MPC 134340'));
  assert.ok(ids('NO16').includes('belt/515836'));
  const scene = [{ id: 76, name: 'No. 520 model', bodyClass: 'planet' }];
  assert.deepEqual(ids('No. 52', 'All', scene), ['belt/Europa', 'scene/76']);
});

test('exact primary designations find TNO moons without promoting or duplicating them', () => {
  const ids = (query, filter) => searchObjects(query, filter).map((row) => row.id);
  const moons = ['Charon', 'Styx', 'Nix', 'Kerberos', 'Hydra'].map((name) => 'moon/Pluto/' + name);
  for (const alias of ['134340', '1930 BM', 'MPC 134340', '(134340) Pluto']) {
    assert.deepEqual(ids(alias, 'Moons'), moons, alias);
    assert.deepEqual(ids(alias, 'All'), ['belt/Pluto', ...moons], alias);
  }
  assert.equal(objectTarget(searchObjects('MPC 134340', 'Moons')[0]).focus.satellite, 'Charon');
  assert.deepEqual(ids('MPC 13434', 'Moons'), []);
  assert.deepEqual(ids('KBO 134340', 'All'), ['belt/Pluto']);
  assert.deepEqual(ids('MPC 48639', 'Moons'), ['moon/48639/Companion']);
  assert.deepEqual(ids('MPC 50000', 'Probable moons'), ['moon/Quaoar/Companion']);
  assert.deepEqual(ids('50000', 'Moons'), ['moon/Quaoar/Weywot', 'moon/Quaoar/Companion']);
});

test('live scene selection keeps object identity, avoids catalog duplicates and never caches removals', () => {
  const moon = { name: 'Gemma', bodyClass: 'moon', id: 4 };
  const earth = { name: 'Earth', bodyClass: 'planet', id: 5, solarIndex: 3 };
  const scene = [moon, earth];
  assert.equal(searchObjects('', 'Current scene', scene).length, 2);
  assert.equal(searchObjects('Earth', 'Planets', scene).filter((r) => r.title === 'Earth').length, 1);
  assert.equal(objectTarget(searchObjects('Earth', 'All', scene)[0]).body, earth);
  assert.equal(objectTarget(searchObjects('Terra', 'All', scene)[0]).body, earth);
  assert.equal(objectTarget(searchObjects('Gemma', 'All', scene)[0]).body, moon);
  scene.shift();
  assert.deepEqual(searchObjects('Gemma', 'Current scene', scene), []);
  assert.equal(objectTarget(searchObjects('Earth')[0]).kind, 'body');
});

test('solar aliases and context keep searches in the edited scene while the original body exists', () => {
  const earth = { id: 4, name: 'Earth', bodyClass: 'planet', solarIndex: 3 };
  const moon = { id: 10, name: 'Moon', bodyClass: 'moon', solarIndex: 9 };
  const scene = [earth, moon];
  for (const [query, filter, body] of [
    ['Earth Moon', 'All', moon],
    ['Earth Moon', 'Moons', moon],
    ['Earth Moon', 'Current scene', moon],
    ['Earth moons', 'All', moon],
    ['Earth moons', 'Current scene', moon],
    ['Lun', 'All', moon],
    ['una', 'All', moon],
    ['Earth', 'Moons', moon],
    ['Terr', 'All', earth],
    ['Terr', 'Rocky planets', earth],
    ['Solar System', 'Rocky planets', earth],
  ]) {
    const rows = searchObjects(query, filter, scene).filter((row) => row.title === body.name);
    assert.deepEqual(rows.map((row) => row.id), ['scene/' + body.id], query + ' in ' + filter);
    assert.equal(objectTarget(rows[0]).body, body);
  }
  assert.deepEqual(searchObjects('...', 'Current scene', scene), []);

  const renamed = { ...moon, name: 'Earth' };
  assert.deepEqual(searchObjects('Earth moons', 'Current scene', [renamed]), []);
  assert.deepEqual(searchObjects('Terra', 'Current scene', [renamed]), []);
  assert.ok(searchObjects('Earth', 'All', [renamed]).some((row) => row.id === 'solar/Earth'));

  scene.pop();
  assert.deepEqual(searchObjects('Earth moons', 'All', scene).map((row) => row.id), ['solar/Moon']);
  assert.deepEqual(objectTarget(searchObjects('Earth Moon', 'All', scene)[0]), { kind: 'body', index: 9 });
});

test('typed catalog types and the menu cover the same objects once, with the original destinations', () => {
  const catalog = getTourCatalog();
  for (const type of Object.values(catalogTypes).flat()) {
    const expected = catalog.filter((d) => type === 'Exoplanets' ? d.planet : d.category === type.slice(0, -1));
    const rows = searchObjects('', type);
    assert.ok(rows.length > 0, type);
    assert.equal(rows.length, expected.length, type);
    assert.deepEqual(new Set(rows.map((r) => r.subject)), new Set(expected), type);
    assert.deepEqual(searchObjects(type.toLowerCase()), rows);
    assert.deepEqual(searchObjects(type.slice(0, -1).toUpperCase()), rows);
  }
  const names = (query, category) => searchObjects(query, category).map((row) => row.title);
  assert.deepEqual(names('dwarf planets'), ['Ceres', 'Pluto', 'Haumea', 'Makemake', 'Eris']);
  assert.deepEqual(names('dwarf planet', 'Asteroids'), ['Ceres']);
  assert.deepEqual(names('dwarf planets', 'TNOs'), ['Pluto', 'Haumea', 'Makemake', 'Eris']);
  assert.deepEqual(names('KBO 136199', 'Dwarf planets'), ['Eris']);
  assert.deepEqual(names('ice-giants', 'Planets'), ['Uranus', 'Neptune']);
  assert.deepEqual(names('ice giants', 'Gas giants'), []);
  assert.deepEqual(names('Terra', 'Rocky planets'), ['Earth']);
  assert.equal(objectTarget(searchObjects('α Centauri B', 'Triple stars')[0]).focus, 'Alpha Centauri B');
  assert.equal(objectTarget(searchObjects('Quaoar', 'Probable moons')[0]).detail.host, 'Quaoar');
});

test('browsing circumbinary planets leads with modeled pairs and keeps flagged and unresolved entries', () => {
  const pairs = searchObjects('circumbinary planets', 'Exoplanets');
  assert.equal(pairs.length, 54);
  assert.deepEqual(pairs, searchObjects('exoplanet', 'Circumbinary planets'));
  for (const [i, row] of pairs.entries()) {
    assert.equal(!!row.subject.multiple, i < 18);
    assert.match(row.detail, i < 18 ? /Both stars modeled/ : /Unresolved pair/);
    assert.equal(row.detail.includes('Controversial'), row.subject.planet.controversial);
    assert.equal(objectTarget(row).focus, row.subject.planet);
  }
  assert.equal(searchObjects('HU Aqr AB b', 'Circumbinary planets')[0].title, 'HU Aqr AB b');
  assert.equal(searchObjects('Kepler-16 b', 'Circumbinary planets')[0].title, 'Kepler-16 b');
});

test('type filters keep edited planets in the scene and never classify sandbox bodies by appearance', () => {
  const neptune = { id: 8, name: 'Neptune', bodyClass: 'giant', solarIndex: 8 };
  const custom = { id: 12, name: 'Ice giant', bodyClass: 'giant' };
  const scene = [neptune, custom];
  const results = searchObjects('', 'Ice giants', scene);
  assert.deepEqual(results.map((r) => r.title), ['Neptune', 'Uranus']);
  assert.equal(objectTarget(results[0]).body, neptune);
  assert.equal(objectTarget(searchObjects('Ice giant', 'Current scene', scene)[0]).body, custom);
  assert.deepEqual(searchObjects('gas giants', 'All', scene).map((r) => r.title), ['Jupiter', 'Saturn']);
  scene.shift();
  assert.equal(objectTarget(searchObjects('Neptune', 'Ice giants', scene)[0]).kind, 'body');
});
