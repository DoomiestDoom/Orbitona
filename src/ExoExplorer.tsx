import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { EvolutionTarget } from './engine/stellarEvolution';
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  ChevronDown,
  Eclipse,
  Eye,
  EyeOff,
  ExternalLink,
  Focus,
  Fullscreen,
  Info,
  Minimize,
  Orbit,
  Pause,
  Play,
  Search,
  Sun,
  Telescope,
  X,
} from 'lucide-react';
import {
  CATALOG_DATE,
  HOSTS,
  planetForQuery,
  searchHosts,
  type Host,
  type Planet,
} from './engine/exoplanets';
import { browseStars, catalogKey, STARS } from './engine/stars';
import {
  SYSTEM_EPOCH_JD,
  destination,
  multipleDestination,
  fromStar,
  coordinates,
  type Destination,
} from './engine/stellarTravel';
import { earthPerSun, orbitPosition, phaseUncertainty } from './engine/exoDynamics';
import {
  assembleVisit,
  componentLabel,
  planetHosts,
  multipleFor,
  searchMultiples,
  startingScope,
  type Hierarchy,
  type VisitSystem,
  type Scope,
} from './engine/multipleSystems';
import type { ExoScene, FocusBody } from './engine/exoScene';
import type { OrbitalEngine } from './engine/orbitalEngine';
import {
  solarClock,
  LAST_DAY,
  MAX_DAY,
  validDay,
  YEAR_RATES,
  DEEP_RATES,
  yearRateLabel,
} from './engine/calendar';
import { visitEvolution, type VisitEpoch } from './engine/exoEvolution';
import { ExoGravity, gravityUnavailable } from './engine/exoGravity';
import { dateDescription, DateForm } from './SolarDate';
import { OrbitPreview } from './OrbitPreview';
import { previewTarget } from './engine/orbitPreview';
import { TransitPreview } from './TransitPreview';
import { transitRatio } from './engine/transit';
import { AU_KM } from './engine/solarData';
import { solarDate, DAYS_PER_UNIT } from './engine/solar';
import { useFinderBackdrop } from './useFinderBackdrop';

const n = (value: number, digits = 4) => value.toLocaleString('en-US', { maximumSignificantDigits: digits });
const planetTotal = HOSTS.reduce((a, h) => a + h.planets.length, 0);
const count = (h: Host) => h.planets.length + ' ' + (h.planets.length === 1 ? 'planet' : 'planets');
const lengthLy = (d: Destination) => d.star?.distanceLy ?? d.host.distanceLy;
const distance = (d: Destination) => (lengthLy(d) ? n(lengthLy(d)!, 3) + ' ly' : 'Distance unknown');
const presets = [
  'TRAPPIST-1',
  'Kepler-16',
  'Proxima Cen',
  'Kepler-90',
  '55 Cnc',
  'HR 8799',
  'HD 209458',
  'Kepler-186',
  'Gliese 581',
  'TOI-700',
];
const short = (p: Planet, h: Host) =>
  p.name.startsWith(h.name + ' ') ? p.name.slice(h.name.length + 1) : p.name;
const groups = ['Highlights', 'Multiple stars', 'Nearest', 'Most planets', 'All stars'] as const;
type Filter = (typeof groups)[number];
const real = 1 / 86400;
const rates: [number, string][] = [
  [real, 'Real time'],
  [1 / 24, '1 hr/s'],
  [0.25, '6 hr/s'],
  [1, '1 d/s'],
  [10, '10 d/s'],
  [100, '100 d/s'],
  ...YEAR_RATES.map((y): [number, string] => [y * 365.25, yearRateLabel(y, true)]),
];
function initialSpeed(system: VisitSystem, scope?: Scope) {
  const period =
    scope?.period ?? system.hierarchy?.root.path?.period ?? Math.min(...system.orbits.map((o) => o.period));
  const target = period / 25;
  return rates
    .slice(1)
    .reduce(
      (best, [v]) => (Math.abs(Math.log(v / target)) < Math.abs(Math.log(best / target)) ? v : best),
      1,
    );
}

function tint(planet: Planet) {
  const t = planet.temperature;
  return !t
    ? '#b9b8d0'
    : t > 1200
      ? '#ff8252'
      : t > 550
        ? '#f6bb84'
        : t > 300
          ? '#e6d5aa'
          : t > 180
            ? '#96d8e1'
            : '#88baf8';
}

const firstPage = { limit: 32, focusIndex: -1 };

export function SystemFinder({
  initial = '',
  travel,
  close,
}: {
  initial?: string;
  travel: (d: Destination) => void;
  close: () => void;
}) {
  const [query, setQuery] = useState(initial),
    [mode, filter] = useState<Filter>('Highlights'),
    [{ limit, focusIndex }, setPage] = useState(firstPage);
  const items = useMemo(() => {
    const q = query.trim();
    if (mode === 'Multiple stars')
      return searchMultiples(q).map((m) => {
        const host = q && planetHosts(m).find((h) => planetForQuery(h, q));
        return host ? destination(host) : multipleDestination(m);
      });
    if (mode === 'All stars') return (q ? browseStars(q, 'Highlights') : STARS).map(fromStar);
    if (!q && mode === 'Highlights') {
      const results = presets.map((s) => searchHosts(s)[0]).filter(Boolean);
      const featured = [...new Set(results)].map(destination);
      featured.splice(2, 0, ...searchMultiples('Alpha Centauri').slice(0, 1).map(multipleDestination));
      return featured;
    }
    const found = (q ? searchHosts(q) : HOSTS).map(destination);
    if (q && mode === 'Highlights') {
      const term = catalogKey(q);
      const extra = searchMultiples(q)
        .map(multipleDestination)
        .filter((d) => !found.some((x) => x.host.name === d.host.name));
      if (
        found.length &&
        (planetForQuery(found[0].host, q) ||
          [found[0].host.name, ...found[0].host.aliases].some((s) => catalogKey(s) === term))
      )
        return [...found, ...extra];
      return [...extra, ...found];
    }
    if (mode === 'Nearest')
      return found.filter((d) => lengthLy(d)! > 0).sort((a, b) => lengthLy(a)! - lengthLy(b)!);
    if (mode === 'Most planets') return found.sort((a, b) => b.host.planets.length - a.host.planets.length);
    return found;
  }, [query, mode]);
  const choose = (d: Destination) => {
    const p = query.trim() && planetForQuery(d.host, query);
    travel(p ? { ...d, planet: p } : d);
  };
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const backdrop = useFinderBackdrop(close);
  useLayoutEffect(() => {
    const el = dialog.current!;
    const viewport = window.visualViewport;
    const target = viewport ?? window;
    const resize = () => el.style.setProperty('--finder-height', (viewport?.height ?? innerHeight) + 'px');
    resize();
    target.addEventListener('resize', resize);
    el.showModal();
    input.current!.focus();
    return () => {
      target.removeEventListener('resize', resize);
      el.close();
    };
  }, []);

  return (
    <dialog
      ref={dialog}
      className="star-overlay exo-overlay"
      aria-label="Explore planetary systems"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onKeyDown={(e) => {
        // Keep scene shortcuts out of the finder, including when a filter has focus.
        e.stopPropagation();
        if (e.key === 'Escape') {
          // Keep the search intact while the IME handles Escape.
          e.preventDefault();
          if (!e.nativeEvent.isComposing) close();
        }
      }}
      {...backdrop}
    >
      <div className="star-finder exo-finder surface">
        <div className="mw-row">
          <h2>Exoplanets</h2>
          <button aria-label="Close system search" onClick={close}>
            <X />
          </button>
        </div>
        <span className="exo-sub">
          {n(planetTotal)} planets in {n(HOSTS.length)} systems
        </span>
        <label>
          <Search />
          <input
            ref={input}
            type="search"
            value={query}
            placeholder={
              mode === 'All stars' ? 'Search stars and catalog IDs' : 'Search by planet or host star'
            }
            aria-label="Find a system"
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(firstPage);
            }}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || e.nativeEvent.isComposing || !items.length) return;
              // Closing can restore focus to the button that opens the finder.
              e.preventDefault();
              choose(items[0]);
            }}
          />
        </label>
        <div className="exo-filters" role="group" aria-label="Browse destinations">
          {groups.map((g) => (
            <button
              key={g}
              aria-pressed={g === mode}
              onClick={() => {
                filter(g);
                setPage(firstPage);
              }}
            >
              {g === 'Highlights' && query.trim() ? 'Matches' : g}
            </button>
          ))}
        </div>
        <div className="star-results" key={mode + query}>
          {items.slice(0, limit).map((d, i) => {
            const h = d.host;
            const match = query.trim() && planetForQuery(h, query);
            const m = multipleFor(h.name);
            const planets = m ? planetHosts(m).flatMap((host) => host.planets) : h.planets;
            const title = match
              ? match.name
              : m && mode !== 'All stars' && m.anchor === h.name
                ? m.name
                : h.name;
            return (
              <button
                className="exo-result"
                autoFocus={i === focusIndex}
                aria-label={'Travel to ' + title}
                key={d.star?.id + '-' + h.name}
                onClick={() => choose(d)}
              >
                <span>
                  <b>{title}</b>
                  <small>
                    {m
                      ? m.stars.length +
                        ' stars' +
                        (planets.length
                          ? ' · ' + planets.length + (planets.length === 1 ? ' planet' : ' planets')
                          : '')
                      : h.planets.length
                        ? count(h)
                        : 'No linked planets'}
                    {h.spectral ? ' · ' + h.spectral : ''}
                  </small>
                </span>
                <span className="exo-mini" aria-hidden="true">
                  {planets.map((p) => (
                    <i
                      key={p.name}
                      style={{
                        backgroundColor: tint(p),
                        width: Math.min(11, 4 + Math.sqrt(p.radius ?? 1) * 1.6),
                      }}
                    />
                  ))}
                </span>
                <span className="exo-distance">{distance(d)}</span>
                <ArrowRight />
              </button>
            );
          })}
          {items.length > limit && (
            <button
              onClick={(e) => {
                // Resume keyboard navigation at the first new destination without moving focus on taps.
                setPage({ limit: limit + 48, focusIndex: e.detail === 0 ? limit : -1 });
              }}
            >
              Show more · {n(items.length - limit)} left
            </button>
          )}
          {!items.length && <p>No match in this list. Try TRAPPIST-1, Kepler-22 b or the All stars tab.</p>}
        </div>
        <small>NASA Exoplanet Archive · {CATALOG_DATE}</small>
      </div>
    </dialog>
  );
}

function value(x: number | null, u: string) {
  return x === null ? 'Unknown' : n(x) + u;
}
const duration = (days: number, digits = 4) =>
  days > 730 ? n(days / 365.25, digits) + ' yr' : n(days, digits) + ' d';
function References({ model }: { model: Hierarchy }) {
  return (
    <div className="orbit-papers">
      {model.data.sources.map(({ url, label }) => (
        <a href={url} key={url + label} target="_blank" rel="noreferrer">
          {label} <ExternalLink />
        </a>
      ))}
    </div>
  );
}
const offsetLabel = (au: number) =>
  au < 0.01 ? Math.round(au * AU_KM).toLocaleString('en-US') + ' km' : n(au) + ' AU';
function MultipleData({
  model,
  selected,
  days,
  offset,
  gravity,
}: {
  model: Hierarchy;
  selected: string | null;
  offset: number;
  gravity?: ExoGravity;
  days: number;
}) {
  const star = selected ? model.groups.get(selected)?.star : null;
  const { data, root } = model;
  return (
    <>
      <dl>
        {star ? (
          <>
            <div>
              <dt>Mass</dt>
              <dd>{value(star.mass, ' M☉')}</dd>
            </div>
            <div>
              <dt>Radius</dt>
              <dd>{value(star.radius, ' R☉')}</dd>
            </div>
            <div>
              <dt>Temperature</dt>
              <dd>{value(star.temperature, ' K')}</dd>
            </div>
            {star.spectral && (
              <div>
                <dt>Spectrum</dt>
                <dd>{star.spectral}</dd>
              </div>
            )}
          </>
        ) : (
          <>
            <div>
              <dt>Modeled mass</dt>
              <dd>{n(root.mass / earthPerSun)} M☉</dd>
            </div>
            {data.stars.map((s) => (
              <div key={s.name}>
                <dt>{s.name}</dt>
                <dd>{n(s.mass)} M☉</dd>
              </div>
            ))}
          </>
        )}
      </dl>
      {data.pairs.map((pair) => {
        const group = model.groups.get(pair.name)!;
        const fit = orbitPosition(group.path!, SYSTEM_EPOCH_JD + days, undefined, offset);
        const [a, b] = group.children!;
        const live = gravity && b.center.clone().sub(a.center);
        const separation = (live ?? fit).length();
        const { axis, period, ecc, inc } = pair.orbit;
        return (
          <div key={pair.name}>
            <h3>
              {pair.primary} + {pair.secondary}
            </h3>
            <dl>
              <div>
                <dt>Period</dt>
                <dd>{duration(period)}</dd>
              </div>
              <div>
                <dt>Relative semimajor axis</dt>
                <dd>{n(axis)} AU</dd>
              </div>
              <div>
                <dt>Current separation</dt>
                <dd>{n(separation)} AU</dd>
              </div>
              {live && (
                <div>
                  <dt>Offset from fit</dt>
                  <dd>{offsetLabel(live.distanceTo(fit))}</dd>
                </div>
              )}
              <div>
                <dt>Eccentricity</dt>
                <dd>{n(ecc)}</dd>
              </div>
              <div>
                <dt>Inclination</dt>
                <dd>{n(inc)}°</dd>
              </div>
              {group.children!.map((g) => (
                <div key={g.name}>
                  <dt>{g.name} to pair center</dt>
                  <dd>
                    {n(separation * (1 - g.mass / (group.children![0].mass + group.children![1].mass)))} AU
                  </dd>
                </div>
              ))}
            </dl>
            {pair.orbit.illustrative && <p className="exo-warning">Illustrative stellar phase</p>}
          </div>
        );
      })}
      {Array.from(model.parent, ([p, g]) => (
        <p key={p.name}>
          {p.name} orbits {g.name}.{' '}
          {p.massType === 'Msini'
            ? 'Minimum mass excluded from the center of mass.'
            : !p.mass
              ? 'Mass unknown and excluded from the center of mass.'
              : ''}
        </p>
      ))}
      <p>
        The marker tracks the center of mass of the selected system. In a pair, the more massive side travels
        the smaller orbit. Stellar masses and radii use solar units.
      </p>
      {data.notes.map((note) => (
        <p key={note}>{note}</p>
      ))}
      <References model={model} />
    </>
  );
}
function Data({
  system,
  focus,
  days,
  offset = 0,
  gravity,
  projection,
}: {
  system: VisitSystem;
  focus: FocusBody;
  days: number;
  offset?: number;
  gravity?: ExoGravity;
  projection?: VisitEpoch;
}) {
  const h = system.host;
  const p = typeof focus === 'string' ? null : focus;
  const model = system.hierarchy;
  if (model && !p)
    return (
      <MultipleData
        gravity={gravity}
        model={model}
        selected={typeof focus === 'string' ? focus : null}
        days={days}
        offset={offset}
      />
    );
  const o = system.orbits.find((o) => o.planet === p);
  const epoch = SYSTEM_EPOCH_JD + days;
  const projected = p ? projection?.planets.get(p) : undefined;
  const uncertainty = o && !gravity && !projected ? phaseUncertainty(o, epoch) : null;
  const livePlanet = p && gravity?.byKey.get(p);
  const liveHost = p && (model?.parent.get(p)?.anchor ?? gravity?.byKey.get('star')?.position);
  const fit = projected?.relative ?? (o && orbitPosition(o, epoch));
  const relative = livePlanet && liveHost && livePlanet.position.clone().sub(liveHost);
  const separation = relative?.length() ?? fit?.length() ?? null;
  const row = (label: string, v: string) => (
    <div>
      <dt>{label}</dt>
      <dd>{v}</dd>
    </div>
  );
  const massLabel = p?.massType === 'Msini' ? 'Minimum mass' : 'Mass';
  return (
    <>
      <dl>
        {p ? (
          <>
            {model && row('Orbits', model.parent.get(p)!.name)}
            {row('Radius', value(p.radius, ' R⊕'))}
            {row(massLabel, value(p.mass, ' M⊕'))}
            {row(projected ? 'Catalog temp.' : 'Equilibrium temp.', value(p.temperature, ' K'))}
            {projected?.path !== undefined && row('Rapid wind', projected.path ? 'Bound' : 'Unbound')}
            {projected?.path !== null &&
              row(
                'Period' + (o?.periodDerived ? ' ≈' : ''),
                value(projected?.period ?? o?.period ?? p.period, ' d'),
              )}
            {projected?.path !== null &&
              row(
                o ? 'Semimajor axis' + (o.axisDerived ? ' ≈' : '') : 'Reported separation',
                value(projected?.axis ?? o?.axis ?? p.axis, ' AU'),
              )}
            {row(
              'Eccentricity',
              value(
                projected?.path !== undefined ? projected.ecc : (model?.data.planets?.[p.name]?.ecc ?? p.ecc),
                '',
              ),
            )}
            {row('Inclination', value(model?.data.planets?.[p.name]?.inc ?? p.inc, '°'))}
            {o && row('Current separation', value(separation, ' AU'))}
            {relative && fit && row('Offset from fit', offsetLabel(relative.distanceTo(fit)))}
            {o &&
              row(
                'Phase',
                projected
                  ? 'Illustrative'
                  : o.phase === 'elements'
                    ? 'Orbital elements'
                    : o.phase === 'transit'
                      ? 'Transit or conjunction'
                      : o.phase === 'periapsis'
                        ? 'Periapsis epoch'
                        : 'Illustrative',
              )}
            {uncertainty !== null && row('Phase error ≈', n(uncertainty * 100, 2) + '% of cycle')}
          </>
        ) : (
          <>
            {projection ? row('Stage', projection.star.stage) : row('Spectrum', h.spectral ?? 'Unknown')}
            {row('Temperature', value(projection?.star.temperature ?? h.temperature, ' K'))}
            {row('Radius', value(projection?.star.radius ?? h.radius, ' R☉'))}
            {row('Mass', value(projection?.star.mass ?? h.mass, ' M☉'))}
            {!!h.planets.length &&
              row('Modeled orbits', (projection?.active ?? system.orbits.length) + ' of ' + h.planets.length)}
            {!!system.orbits.length &&
              row('Stellar motion', (projection?.reflexCount ?? system.reflexCount) + ' mass terms')}
            {projection &&
              [...projection.planets].map(
                ([planet, state]) =>
                  (state.unavailable || state.path !== undefined) && (
                    <div key={planet.name}>
                      <dt>{planet.name}</dt>
                      <dd>{state.unavailable ?? (state.path ? 'Rapid wind · Bound' : 'Unbound')}</dd>
                    </div>
                  ),
              )}
          </>
        )}
      </dl>
      {p && (
        <p>
          {p.method}
          {p.year ? ' · ' + p.year : ''}
          {p.controversial && ' · Flagged as controversial by NASA'}
          {p.circumbinary && ' · Circumbinary'}
        </p>
      )}
      {p && !o && (
        <p className="exo-warning">
          Isolated illustration. {system.omitted.find((a) => a.planet === p)?.reason}
        </p>
      )}
      {model && <References model={model} />}
      {p && projected?.path !== undefined && (
        <p>The orbit above includes mass loss. The following notes describe the starting orbit.</p>
      )}
      {p && o?.notes.map((note) => <p key={note}>{note}</p>)}
      {(p ? p.reference : h.reference) && <p>{p ? p.reference : h.reference}</p>}
      {[...new Set(Object.values((p ?? h).sources ?? {}))].map((source) => (
        <p key={source}>
          {source} ·{' '}
          {Object.entries((p ?? h).sources ?? {})
            .filter(([, s]) => s === source)
            .map(([field]) => field)
            .join(', ')}
        </p>
      ))}
      {!p && system.notes.map((note) => <p key={note}>{note}</p>)}
      <p>
        Colors and surface features are illustrative.{' '}
        {p
          ? '⊕ denotes Earth units. Equilibrium temperature excludes greenhouse warming.'
          : '☉ denotes solar units.'}
      </p>
      {h.planets.length ? (
        <a
          href={'https://exoplanetarchive.ipac.caltech.edu/overview/' + encodeURIComponent(p?.name ?? h.name)}
          target="_blank"
          rel="noreferrer"
        >
          NASA Exoplanet Archive <ExternalLink />
        </a>
      ) : (
        <a
          href={'https://simbad.cds.unistra.fr/simbad/sim-id?Ident=' + encodeURIComponent(h.name)}
          target="_blank"
          rel="noreferrer"
        >
          SIMBAD <ExternalLink />
        </a>
      )}
    </>
  );
}

type Props = {
  first: Destination;
  openFinder: () => void;
  evolve: (target: EvolutionTarget) => void;
  initialFocus?: FocusBody;
  engine: OrbitalEngine;
  days: number;
  close: () => void;
  idle: boolean;
  touring: boolean;
  back: () => void;
  keepVisible: (value: boolean) => void;
};
type Panel = 'search' | 'date' | 'info' | 'transit' | null;
export function ExoExplorer({
  first,
  openFinder,
  evolve,
  initialFocus,
  engine,
  days: initialDays,
  back,
  close,
  idle,
  touring,
  keepVisible,
}: Props) {
  const [[to, from], route] = useState<[Destination, Destination?]>([first]);
  const system = useMemo(() => assembleVisit(to.host), [to]);
  const evolution = useMemo(() => visitEvolution(system), [system]);
  const { host: h, hierarchy: model } = system;
  const [region, setRegion] = useState(() => startingScope(system)?.label);
  const [centers, mark] = useState(true);
  const scope = model?.scopes.find((s) => s.label === region);
  const tracked = useMemo(() => model && previewTarget(model, scope), [model, scope]);
  const period = tracked?.path.period ?? 0;
  const previewButton = useRef<HTMLButtonElement>(null);
  const [preview, trace] = useState<number | null>(null);
  const previewing = preview !== null;
  const offset = previewing ? period * preview : undefined;
  const noTracks = !model && system.orbits.length === 0;
  const hasClock = !noTracks || !!evolution;
  const [focus, select] = useState<FocusBody>(initialFocus ?? first.planet ?? (noTracks ? 'star' : null));
  const [days, setDays] = useState(initialDays);
  const [playing, play] = useState(false);
  const [gravity, setGravity] = useState<ExoGravity>();
  const projection = !gravity ? evolution?.(days) : undefined;
  const [limited, setLimited] = useState(false);
  const unavailable = gravityUnavailable(system);
  const tracers = system.orbits.filter((o) => !o.massUsed).length;
  const stopped = days >= LAST_DAY || !!gravity?.failure;
  const [panel, menu] = useState<Panel>(null);
  // Keep the measurements visible for the whole 24-second preview.
  useLayoutEffect(() => keepVisible(!!panel || previewing), [panel, previewing]);
  const [labels, label] = useState(true),
    [trueSize, scale] = useState(false),
    [lines, paths] = useState(true);
  const [rate, speed] = useState(() => initialSpeed(system, scope));
  const [full, setFull] = useState(!!document.fullscreenElement);
  const reduce = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const [remaining, progress] = useState(reduce || initialFocus !== undefined ? 0 : 1);
  const visit = useRef<ExoScene | null>(null);
  // Preview a fitted ellipse without overwriting the visit date.
  useLayoutEffect(() => {
    if (touring || !playing || !previewing) return;
    if (document.hidden) {
      play(false);
      return;
    }
    let last = performance.now();
    let id = 0;
    const step = (now: number) => {
      const delta = Math.max(0, now - last);
      last = now;
      trace((p) => (p === null ? null : Math.min(1, p + delta / 24000)));
      id = requestAnimationFrame(step);
    };
    const pauseHidden = () => {
      if (document.hidden) {
        cancelAnimationFrame(id);
        play(false);
      }
    };
    document.addEventListener('visibilitychange', pauseHidden);
    id = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(id);
      document.removeEventListener('visibilitychange', pauseHidden);
    };
  }, [touring, playing, previewing]);
  useEffect(() => {
    if (preview === 1) play(false);
  }, [preview]);
  const leavePreview = () => {
    if (previewing) {
      play(false);
      trace(null);
    }
  };
  const exitPreview = () => {
    leavePreview();
    previewButton.current?.focus({ preventScroll: true });
  };
  const togglePlayback = () => {
    if (preview === 1) trace(0);
    play(!playing);
  };
  const choose = (f: FocusBody) => {
    leavePreview();
    select(f);
    menu(null);
    visit.current?.skip();
  };
  const frame = (s?: Scope) => {
    if (!focus && scope === s) visit.current?.reset();
    choose(null);
    setRegion(s?.label);
    if (model) speed(initialSpeed(system, s));
  };
  const travel = (d: Destination) => {
    leavePreview();
    if (to.host === d.host) {
      if (d.planet || noTracks) choose(d.planet ?? 'star');
      else frame(startingScope(system));
      return;
    }
    setGravity(undefined);
    setLimited(false);
    route([d, to]);
    const next = assembleVisit(d.host);
    setRegion(startingScope(next)?.label);
    select(d.planet ?? (next.hierarchy || next.orbits.length ? null : 'star'));
    speed(initialSpeed(next, startingScope(next)));
    play(false);
    progress(reduce ? 0 : 1);
    menu(null);
  };
  const target = typeof focus === 'string' ? null : focus;
  const ratio = target && transitRatio(h, target);
  const orbit = system.orbits.find((o) => o.planet === target);
  const trackedOrbit =
    projection &&
    (target ? orbit : system.orbits.find((o) => !projection.planets.get(o.planet)?.unavailable));
  const trackedState = trackedOrbit && projection?.planets.get(trackedOrbit.planet);
  const title = model?.data.name ?? h.name;
  const selectedName = target?.name ?? (typeof focus === 'string' && model ? focus : title);
  const live = !stopped && hasClock && playing && !previewing && panel !== 'transit';
  const distanceLy = useMemo(() => {
    const end = coordinates(to),
      start = from ? coordinates(from) : null;
    return end && (start || !from) ? (start ? start.distanceTo(end) : end.length()) : null;
  }, [to, from]);
  useLayoutEffect(() => {
    const scene = engine.startVisit({
      to,
      from,
      system,
      evolution,
      days,
      gravity,
      focus,
      scope,
      offset,
      centers,
      labels,
      trueSize,
      lines,
      rate,
      paused: !live,
      reduce,
      choose,
      sync: (time, left, slow) => {
        setLimited(slow);
        setDays(time);
        progress(left);
        const options = visit.current?.options;
        if ((time >= LAST_DAY && !options?.paused) || options?.gravity?.failure) play(false);
      },
    });
    if (initialFocus !== undefined && !from) scene.skip();
    visit.current = scene;
    return () => {
      engine.endVisit();
      visit.current = null;
    };
  }, [engine, to]);
  useLayoutEffect(() => {
    if (visit.current)
      Object.assign(visit.current.options, {
        focus,
        gravity,
        scope,
        offset,
        centers,
        labels,
        trueSize,
        lines,
        rate,
        paused: !live,
        choose,
      });
  });
  useEffect(() => {
    const resize = () => setFull(!!document.fullscreenElement);
    const keys = (e: KeyboardEvent) => {
      if (touring) return;
      if (e.key === 'Escape') {
        if (panel) menu(null);
        else if (previewing) exitPreview();
        else if (remaining) visit.current?.skip();
        else if (focus && !noTracks) choose(null);
        else back();
      }
      if (e.key === ' ' && !panel && hasClock && e.target === document.body && (previewing || !stopped)) {
        e.preventDefault();
        togglePlayback();
      }
    };
    document.addEventListener('fullscreenchange', resize);
    window.addEventListener('keydown', keys);
    return () => {
      document.removeEventListener('fullscreenchange', resize);
      window.removeEventListener('keydown', keys);
    };
  });
  const jump = (day: number, now = false) => {
    if (!visit.current || !validDay(day)) return;
    if (gravity) setGravity(new ExoGravity(system, SYSTEM_EPOCH_JD + day));
    setLimited(false);
    visit.current.options.days = day;
    setDays(day);
    play(now);
    if (now) speed(real);
    menu(null);
    document.querySelector<HTMLButtonElement>('.exo-clock .mw-calendar')?.focus({ preventScroll: true });
  };
  const warning =
    !model && h.stars > 1 && !focus
      ? 'Companion orbits unresolved'
      : model && !focus && model.data.pairs.some((p) => p.orbit.illustrative)
        ? 'Illustrative stellar phase'
        : !h.planets.length && !model
          ? 'No planets linked in this catalog'
          : !focus &&
              trueSize &&
              ((model ? model.data.stars.some((s) => !s.radius) : !h.radius) ||
                system.orbits.some((o) => !o.planet.radius))
            ? 'Bodies of unknown size have no disk'
            : target && !orbit
              ? 'Orbit unavailable'
              : target?.controversial
                ? 'Controversial detection'
                : orbit && !orbit.phaseKnown
                  ? 'Illustrative orbital phase'
                  : noTracks
                    ? 'No constrained orbits'
                    : !focus && system.orbits.some((o) => !o.phaseKnown)
                      ? 'Some phases illustrative'
                      : '';
  const toggleGravity = () => {
    if (projection || unavailable || !visit.current) return;
    const day = visit.current.options.days;
    if (gravity) model?.root.center.setScalar(0);
    if (!gravity && rate > rates.at(-1)![0]) speed(initialSpeed(system, scope));
    setDays(day);
    setLimited(false);
    setGravity(gravity ? undefined : new ExoGravity(system, SYSTEM_EPOCH_JD + day));
    play(!gravity);
  };
  return (
    <div className="hud mw-ui exo-ui" inert={idle || touring}>
      <div className="exo-top">
        <button onClick={close} aria-label="Back to Solar System">
          <ArrowLeft /> Solar System
        </button>
        <div className="exo-navigation surface">
          <button onClick={back} aria-label="Back to stars">
            <Telescope /> Stars
          </button>
          <button className="exo-find" onClick={() => menu('search')}>
            <Search /> Find a system
          </button>
        </div>
        <div className="exo-tools">
          <button aria-label="Search objects" title="Search objects (/)" onClick={openFinder}>
            <Search />
          </button>
          <button onClick={() => label(!labels)} aria-pressed={labels} aria-label="Body names">
            {labels ? <Eye /> : <EyeOff />}
          </button>
          <button onClick={() => paths(!lines)} aria-label="Orbital paths" aria-pressed={lines}>
            <Orbit />
          </button>
          <button onClick={() => visit.current?.reset()} aria-label="Reset camera">
            <Focus />
          </button>
          {document.fullscreenEnabled && (
            <button
              aria-label={full ? 'Exit fullscreen' : 'Fullscreen'}
              onClick={() => {
                void (
                  full
                    ? document.exitFullscreen()
                    : document.documentElement.requestFullscreen({ navigationUI: 'hide' })
                ).catch(() => menu('info'));
              }}
            >
              {full ? <Minimize /> : <Fullscreen />}
            </button>
          )}
        </div>
      </div>
      {remaining > 0 ? (
        <div className="exo-journey">
          <small>Simulated flight from {from?.host.name ?? 'the Sun'}</small>
          <h2>{title}</h2>
          {distanceLy && <p>{n(distanceLy, 3)} light-years</p>}
          <button onClick={() => visit.current?.skip()}>
            Skip flight <ArrowRight />
          </button>
        </div>
      ) : (
        <>
          <div className="exo-title">
            <h2>{selectedName}</h2>
            <p>
              {focus ? title + ' · ' : model ? model.data.stars.length + ' stars · ' : ''}
              {distance(to)}
              {!focus && h.planets.length ? ' · ' + count(h) + (projection ? ' in catalog' : '') : ''}
            </p>
            <div className="exo-title-buttons">
              <button aria-expanded={panel === 'info'} onClick={() => menu(panel === 'info' ? null : 'info')}>
                <Info /> {focus ? 'Details' : 'System details'}
              </button>
              {ratio !== null && (
                <button className="transit-open" aria-haspopup="dialog" onClick={() => menu('transit')}>
                  <Eclipse /> Transit
                </button>
              )}
              <button
                aria-label="Stellar evolution"
                onClick={() => {
                  menu(null);
                  evolve({ system, focus, days });
                }}
              >
                <Sun /> Evolution
              </button>
              {!focus && (
                <button aria-pressed={trueSize} onClick={() => scale(!trueSize)}>
                  {trueSize ? 'True sizes' : 'Enlarged bodies'}
                </button>
              )}
              {!noTracks && !previewing && !unavailable && !projection && (
                <button className="gravity-button" aria-pressed={!!gravity} onClick={toggleGravity}>
                  <i aria-hidden="true" /> Mutual gravity
                </button>
              )}
            </div>
            {model && !focus && (
              <div className="mass-tools">
                <button aria-pressed={centers} onClick={() => mark(!centers)} aria-label="Barycenter">
                  <i />
                  {scope ? (scope.kind === 'pair' ? 'Pair' : 'Local') : 'System'} barycenter
                </button>
                {!gravity && (
                  <button
                    ref={previewButton}
                    className="trace-orbit"
                    aria-label="Preview one orbit"
                    aria-pressed={previewing}
                    onClick={() => {
                      if (previewing) exitPreview();
                      else {
                        menu(null);
                        // The scene can be several frames ahead of its last HUD update.
                        setDays(visit.current?.options.days ?? days);
                        trace(0);
                        play(true);
                      }
                    }}
                  >
                    <Play />
                    {duration(period)} orbit
                  </button>
                )}
              </div>
            )}
            {gravity && (
              <div className="gravity-status">
                {gravity.failure ? (
                  'Paused · ' + gravity.failure
                ) : (
                  <>
                    {gravity.bodies.length - tracers}{' '}
                    {gravity.bodies.length - tracers === 1 ? 'mass' : 'masses'}
                    {tracers ? ' · ' + tracers + (tracers === 1 ? ' tracer' : ' tracers') : ''}
                    {' · +'}
                    {duration(Math.max(0, gravity.jd - gravity.start))}
                    {live && limited && ' · Speed limited'}
                  </>
                )}
              </div>
            )}
            {projection && (
              <div className="exo-age">
                {projection.star.stage} · {n(projection.star.age, 5)} Gyr · {n(projection.star.radius, 3)} R☉
                {projection.ended && ' · End of track'}
                {!!projection.engulfed && ' · ' + projection.engulfed + ' engulfed'}
                {!!projection.unbound && ' · ' + projection.unbound + ' unbound'}
                {trackedOrbit && trackedState?.path === null && !trackedState.unavailable && (
                  <div>
                    {trackedOrbit.planet.name} · {n(trackedState.relative.length())} AU away
                  </div>
                )}
                {trackedOrbit &&
                  trackedState &&
                  !trackedState.unavailable &&
                  trackedState.axis !== null &&
                  trackedState.scale > 1.001 && (
                    <div title="Semimajor axis today and at the selected date">
                      {trackedOrbit.planet.name} · {n(trackedOrbit.axis)} → {n(trackedState.axis)} AU
                      {trackedState.path && ' · Bound'}
                    </div>
                  )}
              </div>
            )}
            {days > MAX_DAY && !projection ? (
              <div className="exo-warning">
                {gravity ? 'Stellar evolution off during mutual gravity' : 'No dated single-star model'}
              </div>
            ) : (
              warning &&
              (!projection || (target && (!orbit || target.controversial))) && (
                <div className="exo-warning">{warning}</div>
              )
            )}
          </div>
          {focus && panel !== 'info' && (
            <aside key={selectedName} className="exo-card surface">
              <div className="mw-row">
                <h3>{target ? 'Planet' : 'Host star'}</h3>
                {!noTracks && (
                  <button aria-label="System overview" onClick={() => choose(null)}>
                    <X />
                  </button>
                )}
              </div>
              <Data projection={projection} gravity={gravity} system={system} focus={focus} days={days} />
            </aside>
          )}
          <div className="mw-bottom exo-bottom">
            <small>
              {!focus
                ? 'Drag to rotate · Select a body to visit'
                : target
                  ? 'Illustrative surface · Drag to rotate'
                  : 'Illustrative star · Drag to rotate'}
            </small>
            <div className="exo-strip surface" role="group" aria-label="Objects in system">
              {!noTracks && (
                <button aria-pressed={!focus && !scope} onClick={() => frame()}>
                  <Orbit /> System
                </button>
              )}
              {model ? (
                <>
                  {model.scopes.map((s) => (
                    <button
                      key={s.label}
                      onClick={() => frame(s)}
                      aria-pressed={!focus && s === scope}
                      className="orbit-scope"
                    >
                      <Orbit />
                      {s.label}
                    </button>
                  ))}
                  {model.data.stars.map((s) => (
                    <button
                      key={s.name}
                      title={s.name}
                      aria-label={'Focus star ' + s.name}
                      aria-pressed={focus === s.name}
                      onClick={() => choose(s.name)}
                    >
                      <Sun />
                      {componentLabel(model.data, s.name)}
                    </button>
                  ))}
                </>
              ) : (
                <button
                  aria-label={'Focus star ' + h.name}
                  aria-pressed={focus === 'star'}
                  title={h.name}
                  onClick={() => choose('star')}
                >
                  <Sun /> Star
                </button>
              )}
              {h.planets.map((p) => {
                const lost = projection?.planets.get(p)?.unavailable;
                return (
                  <button
                    key={p.name}
                    disabled={!!lost}
                    title={lost ? p.name + ' · ' + lost : p.name}
                    aria-label={lost ? p.name + ' · ' + lost : 'Visit ' + p.name}
                    aria-pressed={p === focus}
                    onClick={() => choose(p)}
                  >
                    <i style={{ backgroundColor: tint(p) }} />
                    {model ? p.name.split(' ').at(-1) : short(p, h)}
                  </button>
                );
              })}
            </div>
            {previewing && tracked && (
              <OrbitPreview
                target={tracked}
                jd={SYSTEM_EPOCH_JD + days}
                fraction={preview}
                // Distinguish all 10,000 time steps, even on circular orbits with constant readings.
                elapsed={duration(period * preview, 5)}
                playing={playing}
                toggle={togglePlayback}
                seek={(fraction) => {
                  play(false);
                  trace(fraction);
                }}
                close={exitPreview}
              />
            )}
            {hasClock && !previewing && (
              <div className="mw-playback exo-clock surface">
                <button
                  className={days > 1e10 ? 'mw-calendar deep-time' : 'mw-calendar'}
                  aria-label="Simulation date"
                  aria-description={dateDescription(days)}
                  onClick={() => menu(panel === 'date' ? null : 'date')}
                >
                  <CalendarDays />
                  {solarDate(days / DAYS_PER_UNIT)}
                  <ChevronDown />
                </button>
                <button className="mw-play" disabled={stopped} onClick={() => play(!playing)}>
                  {live ? <Pause /> : <Play />}
                  {live ? 'Pause' : noTracks || projection?.active === 0 ? 'Play' : 'Play orbits'}
                </button>
                <label className="mw-select">
                  <select
                    aria-label="Motion speed"
                    value={rate}
                    onChange={(e) => {
                      speed(+e.target.value);
                      play(!stopped);
                    }}
                  >
                    {rates.map(([v, s]) => (
                      <option key={v} value={v}>
                        {s}
                      </option>
                    ))}
                    {evolution && !gravity && (
                      <optgroup label="Stellar evolution">
                        {DEEP_RATES.map((y) => (
                          <option key={y} value={y * 365.25}>
                            {yearRateLabel(y, true)}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                  <ChevronDown />
                </label>
              </div>
            )}
            {(!playing || rate < 1) && days < 1e10 && hasClock && !previewing && (
              <small className="exo-time">{solarClock(days)} TDB</small>
            )}
          </div>
        </>
      )}
      {panel === 'info' && (
        <div className="exo-details exo-card surface" role="dialog" aria-label="System details">
          <div className="mw-row">
            <h2>{selectedName}</h2>
            <button aria-label="Close details" onClick={() => menu(null)}>
              <X />
            </button>
          </div>
          <h3>{gravity ? 'Mutual gravity' : projection ? 'Stellar evolution' : 'Fitted orbits'}</h3>
          {previewing && tracked && (
            <p>
              <strong>{tracked.description}</strong>. The small diagram shows the relative orbit face-on.
              The gold point stays fixed and the blue ring follows the companion. Dots mark equal time
              intervals. Wider gaps mean faster motion. The readings use the full separation and relative
              speed in the fitted orbit, regardless of the camera angle.
            </p>
          )}
          {evolution && (
            <p>
              After 2149 the clock follows a single-star model using the estimated age today. Slow mass loss
              expands orbits. For rapid winds, the model follows each affected planet under the star’s
              changing gravity. Its orbit can change shape or become unbound. A planet leaves the view when
              its orbit reaches the star. Orbital phases are illustrative. Tides and interactions between
              planets are omitted. The star holds its final modeled state at the end of the track. Mutual
              gravity uses fixed stellar properties.
            </p>
          )}
          {gravity && (
            <p>
              Run started on {solarDate((gravity.start - SYSTEM_EPOCH_JD) / DAYS_PER_UNIT)}. The lines trace
              simulated motion. Offset from fit measures how far the simulated position has moved from the
              fitted orbit at the same time. Other orbital elements describe the starting fits. Turn gravity
              off to return to the fits at the current date.
            </p>
          )}
          {projection ? null : unavailable ? (
            <p>Mutual gravity unavailable. {unavailable}</p>
          ) : (
            <>
              <p>
                Mutual gravity starts from the fitted positions and velocities on the selected date. All
                modeled stars and planets with usable masses pull on one another. Tracers have unknown or
                minimum masses and feel gravity without exerting it.
              </p>
              <p>
                The clock slows as needed to resolve close encounters and pauses on contact. Unknown geometry
                and inconsistent measurements can produce apparent escapes or collisions. Treat long runs as
                experiments.
              </p>
            </>
          )}
          <Data
            projection={projection}
            gravity={gravity}
            system={system}
            focus={focus}
            days={days}
            offset={offset}
          />
          <h3>About this model</h3>
          <p>
            Dates use an independent clock. Fitted orbits include the host’s response to modeled planet
            masses. Unknown nodes share an axis. Timing uncertainty grows over time.
          </p>
          <p>
            The 3D sky uses catalog stars with known distances. Flight duration is compressed.
            {!model && ' Only the primary or a single marker for an unresolved host system is shown.'}
          </p>
          {system.omitted.map(({ planet, reason }) => (
            <p key={planet.name}>
              {planet.name} · {reason}
            </p>
          ))}
          <p>NASA Exoplanet Archive · {CATALOG_DATE}</p>
        </div>
      )}
      {panel === 'date' && (
        <div className="exo-date surface" role="dialog" aria-label="Choose date">
          <div className="mw-row">
            <h2>System date</h2>
            <button aria-label="Close date" onClick={() => menu(null)}>
              <X />
            </button>
          </div>
          <DateForm days={days} jump={jump}>
            {() => (
              <p className="note">
                {gravity
                  ? 'Choosing a date restarts mutual gravity with fixed stellar properties.'
                  : evolution
                    ? 'After 2149, the star and its orbits follow an approximate evolution model.'
                    : 'No dated single-star model is available. Orbit fits become less certain far from the observations.'}{' '}
                The Solar System clock is independent.
              </p>
            )}
          </DateForm>
        </div>
      )}
      {panel === 'search' && <SystemFinder travel={travel} close={() => menu(null)} />}
      {panel === 'transit' && ratio !== null && (
        <TransitPreview name={selectedName} ratio={ratio} close={() => menu(null)} />
      )}
    </div>
  );
}
