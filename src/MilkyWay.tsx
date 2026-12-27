import { futureModel } from './engine/solarFuture';
import type { EvolutionTarget } from './engine/stellarEvolution';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Search,
  ArrowLeft,
  ChevronDown,
  CircleHelp,
  Clock3,
  Eye,
  EyeOff,
  Focus,
  Fullscreen,
  Minimize,
  Pause,
  Play,
  X,
} from 'lucide-react';
import { DAYS_PER_UNIT, solarDate } from './engine/solar';
import {
  MAX_DAY,
  MIN_DAY,
  ONE_YEAR,
  REAL_TIME,
  solarClock,
  YEAR_RATES,
  yearRateLabel,
} from './engine/calendar';
import { SOLAR_DATA } from './engine/solarData';
import { GALACTIC_PERIOD_MYR, galacticVelocity } from './engine/galactic';
import { flightDefaults, flightSpan, type FlightOptions } from './engine/flightPaths';
import { StarFinder, StarInfo } from './StarFinder';
import { StarNeighborhood } from './StarNeighborhood';
import { STARS, type Star } from './engine/stars';
import { ExoExplorer, SystemFinder } from './ExoExplorer';
import { fromStar, type Destination } from './engine/stellarTravel';
import type { FocusBody } from './engine/exoScene';
import { GalaxyMap, type OrbitMetric } from './GalaxyMap';
import { dateDescription, SolarDate } from './SolarDate';
import type { OrbitalEngine } from './engine/orbitalEngine';
import type { EngineSettings } from './types';
import './milkyWay.css';
import './exoplanets.css';

export function GalaxyIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="1.4" fill="currentColor" />
      <path d="M7 21C-1 16 2 5 10 6c5 .6 8 5 5.5 8.2C13 17.5 7.3 15 8 11M17 3c8 5 5 16-3 15-5-.6-8-5-5.5-8.2C11 6.5 16.7 9 16 13" />
    </svg>
  );
}

type Props = {
  initial: 'paths' | 'sky' | 'systems';
  initialVisit?: { destination: Destination; focus: FocusBody };
  openFinder: () => void;
  evolve: (target: EvolutionTarget) => void;
  engine: OrbitalEngine;
  days: number;
  settings: EngineSettings;
  change: (patch: Partial<EngineSettings>) => void;
  close: () => void;
  idle: boolean;
  touring: boolean;
  keepVisible: (active: boolean) => void;
};
const tabs = { paths: 'Planet paths', orbit: 'Galactic orbit', sky: 'Our sky', nearby: 'Nearby' } as const;
const angles = { perspective: 'Perspective', side: 'Side view', along: 'Along motion' } as const;
const directions = {
  center: 'Galactic center',
  motion: 'Direction of travel',
  opposite: 'Opposite side',
  north: 'North of disk',
} as const;
const speeds: [number, string][] = [
  [REAL_TIME, 'Real time'],
  [1, '4 d/s'],
  [5, '20 d/s'],
  ...YEAR_RATES.map((y): [number, string] => [y * ONE_YEAR, yearRateLabel(y, true)]),
];

function Segments<T extends string>({
  values,
  current,
  select,
  label,
}: {
  values: Record<T, string>;
  current: T;
  select: (v: T) => void;
  label: string;
}) {
  return (
    <div className="mw-choices" role="group" aria-label={label}>
      {(Object.keys(values) as T[]).map((k) => (
        <button key={k} aria-pressed={current === k} onClick={() => select(k)}>
          {values[k]}
        </button>
      ))}
    </div>
  );
}

function Details({ tab, close }: { tab: FlightOptions['tab']; close: () => void }) {
  return (
    <div className="mw-notes surface" role="dialog" aria-label="About this view">
      <div className="mw-row">
        <h2>{tabs[tab]}</h2>
        <button aria-label="Close details" onClick={close}>
          <X />
        </button>
      </div>
      {tab === 'paths' ? (
        <>
          <p>
            Each line traces a body's motion relative to the Milky Way’s center. The camera travels with the
            Solar System, about 53 AU a year. One AU is the mean Earth–Sun distance.
          </p>
          <p>
            Drag to rotate or pinch to zoom. Perspective looks back along the trails. Side view shows the full
            distance traveled. Along motion looks forward in the direction of travel.
          </p>
          <p>
            The date picker shows how far the JPL data extend. Distant motion is illustrative. Mars and the
            giant planets leave tracks at their planet–moon system centers. Disks are enlarged unless you
            select true sizes.
          </p>
        </>
      ) : tab === 'orbit' ? (
        <>
          <p>
            The Solar System is in the Orion Spur, about 27,000 light-years from the Galactic center. This
            view follows it through one turn in a model of the Milky Way’s gravity.
          </p>
          <p>
            Time here is independent of the planetary calendar. The disk, bulge and halo are held fixed. The
            spiral arms are an illustration of the present Galaxy. The exact future orbit is unknown.
          </p>
          <p>
            Tap a reading to graph it. Drag the curve to change time. Tap a map ring or use the arrows
            to pause at a marked point.
          </p>
          <p>
            <strong>Disk height</strong> shows crossings of the Galactic plane. Positive heights are north
            of the plane. North and south give the speed perpendicular to it.
          </p>
          <p>
            <strong>From center</strong> marks near and far points. <strong>Orbital speed</strong> marks
            speed peaks and lows. Both show how fast the Solar System moves inward or outward.
            In this model it’s still moving inward at the first speed peak. It reaches the near point
            about 330,000 years later.
          </p>
          <p>One Myr is a million years. One kiloparsec (kpc) is 1,000 parsecs (pc), or about 3,262 light-years.</p>
          <p>
            <a
              href="https://www.esa.int/media/the-best-milky-way-map-by-gaia"
              target="_blank"
              rel="noreferrer"
            >
              ESA/Gaia/DPAC, Stefan Payne-Wardenaar
            </a>{' '}
            ·{' '}
            <a href="https://creativecommons.org/licenses/by-sa/3.0/igo/" target="_blank" rel="noreferrer">
              CC BY-SA 3.0 IGO
            </a>
          </p>
        </>
      ) : tab === 'nearby' ? (
        <>
          <p>
            The Sun sits at the center. Rings measure light-years in a plane parallel to the Galactic disk.
            Lines show how far stars sit above or below that plane.
          </p>
          <p>
            Drag to rotate. Pinch or scroll to change the range. Tap a star to inspect it. Sizes are symbolic
            and colors approximate. Only stars with a distance estimate appear here. Beyond 10 parsecs the
            catalog favors bright stars.
          </p>
        </>
      ) : (
        <>
          <p>
            Drag to look around the sky from the Solar System. Aim at Sagittarius A*, the compact radio source
            at our Galactic center, or face the direction we travel.
          </p>
          <p>
            This is the same star field you see behind the planets, with the nearby bodies hidden. Stellar
            positions are fixed on a J2000 reference sphere. Brightness is adjusted for visibility.
          </p>
          <p>
            <a href="https://svs.gsfc.nasa.gov/4851/" target="_blank" rel="noreferrer">
              Deep Star Maps 2020
            </a>{' '}
            · NASA Goddard Scientific Visualization Studio, Ernie Wright.
          </p>
        </>
      )}
      {(tab === 'sky' || tab === 'nearby') && (
        <p>
          Select a star and choose Compare. Sky angle measures how far apart the stars look from the Sun.
          The 3D gap estimates the distance between their catalog positions. Distances can be uncertain,
          especially for distant stars and companions that share a measurement. Unresolved means the
          catalog positions overlap. Tap another star to change the second one or swap to center the first
          in Our sky.
        </p>
      )}
      {(tab === 'sky' || tab === 'nearby') && (
        <p>
          We adapted the{' '}
          <a
            href="https://github.com/astronexus/HYG-Database/tree/main/hyg/CURRENT"
            target="_blank"
            rel="noreferrer"
          >
            HYG 4.1 catalog
          </a>{' '}
          by David Nash (
          <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">
            CC BY-SA 4.0
          </a>
          ) with updates from the{' '}
          <a href="https://dc.g-vo.org/10pcsample/q/cone/info" target="_blank" rel="noreferrer">
            10 pc sample by Reylé et al.
          </a>{' '}
          (
          <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">
            CC BY 4.0
          </a>
          ). Distances are estimates. A ring marks the selected position even when a star is too faint to see
          or overlaps a companion.
        </p>
      )}
    </div>
  );
}

export function MilkyWay({
  initial,
  initialVisit,
  openFinder,
  evolve,
  engine,
  days,
  settings,
  change,
  close,
  idle,
  touring,
  keepVisible,
}: Props) {
  const [options, set] = useState<FlightOptions>({
    ...flightDefaults,
    tab: initial === 'systems' ? 'sky' : initial,
  });
  const [visit, setVisit] = useState<Destination | null>(initialVisit?.destination ?? null);
  const [query, setQuery] = useState('');
  const { tab, scope } = options;
  const hud = useRef<HTMLDivElement>(null);
  const [starArea, setStarArea] = useState<FlightOptions['starArea']>();
  const [panel, setPanel] = useState<'date' | 'info' | 'search' | 'compare' | 'systems' | null>(
    initial === 'systems' ? 'systems' : initial === 'sky' ? 'search' : null,
  );
  const [nearbyReset, resetNearby] = useState(0);
  const [miss, setMiss] = useState(0);
  const [time, setTime] = useState(0);
  const [metric, selectMetric] = useState<OrbitMetric>('height');
  const [playing, setPlaying] = useState(false);
  const [full, setFull] = useState(!!document.fullscreenElement);
  const [speed, setSpeed] = useState(settings.timeScale === REAL_TIME ? 5 : settings.timeScale);
  const menu = (p: typeof panel) => {
    setPanel(p);
    keepVisible(!!p);
  };
  const patch = (changes: Partial<FlightOptions>) => set((o) => ({ ...o, ...changes }));
  const animating = !settings.paused && (settings.timeScale !== REAL_TIME || speed === REAL_TIME);
  const compareWith = panel === 'compare' ? options.reference ?? options.star : undefined;
  const endComparison = () => patch({ star: options.reference, reference: undefined });
  const selectStar = (star: Star, reference?: Star) => {
    menu(null);
    setMiss(0);
    if (star === reference) return endComparison();
    if (options.star === star && tab === 'sky') engine.resetFlight();
    patch({ star, reference, tab: tab === 'nearby' && star.distanceLy !== null ? 'nearby' : 'sky' });
  };
  const pick = useCallback<NonNullable<FlightOptions['pick']>>((ray, tolerance) => {
    let best: Star | undefined,
      score = Infinity;
    for (const star of STARS) {
      const d = ray.distanceToSquared(star.direction);
      if (d > tolerance * tolerance) continue;
      // Favor bright, visible stars when catalog entries overlap.
      const rank = d / (tolerance * tolerance) + 0.045 * (star.magnitude ?? 12);
      if (rank < score) {
        score = rank;
        best = star;
      }
    }
    if (best) {
      setMiss(0);
      set((o) => ({ ...o, star: best, reference: o.reference === best ? undefined : o.reference }));
    } else setMiss((n) => n + 1);
  }, []);
  useEffect(() => {
    if (!miss) return;
    const timeout = setTimeout(() => setMiss(0), 2000);
    return () => clearTimeout(timeout);
  }, [miss]);
  const toggle = () => {
    if (tab === 'orbit') {
      if (time >= GALACTIC_PERIOD_MYR) setTime(0);
      setPlaying(!playing);
    } else if (tab === 'paths') {
      change(animating ? { paused: true } : { timeScale: speed, paused: false });
    }
  };
  // Both maps must fit above a bottom card or beside a side card, even
  // when a catalog name wraps or a phone rotates during a comparison.
  useLayoutEffect(() => {
    const el = hud.current;
    if (!el || !options.star || (tab !== 'sky' && tab !== 'nearby')) {
      setStarArea(undefined);
      return;
    }
    const header = el.querySelector('.mw-top')!;
    const footer = el.querySelector('.exo-links')!;
    const card = el.querySelector('.star-info')!;
    const measure = () => {
      const bounds = card.getBoundingClientRect();
      const side = bounds.left + bounds.width / 2 > el.clientWidth / 2 + 1;
      setStarArea({
        top: header.getBoundingClientRect().bottom + 5,
        right: side ? bounds.left - 5 : el.clientWidth,
        bottom: (side ? footer.getBoundingClientRect().top : bounds.top) - 6,
      });
    };
    const observer = new ResizeObserver(measure);
    for (const part of [el, header, footer, card]) observer.observe(part);
    measure();
    return () => observer.disconnect();
  }, [tab, !!options.star, visit]);
  useLayoutEffect(() => {
    engine.setFlight({ ...options, pick, starArea });
  }, [engine, options, pick, starArea]);
  useLayoutEffect(() => () => engine.setFlight(null), [engine]);
  useLayoutEffect(() => {
    if (tab !== 'orbit' || touring || !playing) return;
    if (time >= GALACTIC_PERIOD_MYR || document.hidden) {
      setPlaying(false);
      return;
    }
    let frame = 0,
      previous = performance.now();
    const step = (now: number) => {
      const delta = Math.max(0, now - previous);
      previous = now;
      setTime((t) => Math.min(GALACTIC_PERIOD_MYR, t + delta * 0.01));
      frame = requestAnimationFrame(step);
    };
    const pauseHidden = () => {
      if (document.hidden) {
        cancelAnimationFrame(frame);
        setPlaying(false);
      }
    };
    document.addEventListener('visibilitychange', pauseHidden);
    frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', pauseHidden);
    };
  }, [tab, touring, playing, time >= GALACTIC_PERIOD_MYR]);
  useEffect(() => {
    if (visit || touring) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (panel) menu(null);
        else if (options.reference && (tab === 'nearby' || tab === 'sky')) endComparison();
        else close();
      }
      if (
        e.key === ' ' &&
        !(
          e.target instanceof HTMLButtonElement ||
          e.target instanceof HTMLInputElement ||
          e.target instanceof HTMLSelectElement
        )
      ) {
        e.preventDefault();
        toggle();
      }
    };
    const update = () => setFull(!!document.fullscreenElement);
    window.addEventListener('keydown', key);
    document.addEventListener('fullscreenchange', update);
    return () => {
      window.removeEventListener('keydown', key);
      document.removeEventListener('fullscreenchange', update);
    };
  });
  const travel = (d: Destination) => {
    menu(null);
    setVisit(d);
  };
  const systems = (q: string) => {
    setQuery(q);
    menu('systems');
  };
  if (visit)
    return (
      <ExoExplorer
        first={visit}
        openFinder={openFinder}
        evolve={evolve}
        initialFocus={visit === initialVisit?.destination ? initialVisit.focus : undefined}
        engine={engine}
        days={days}
        close={close}
        idle={idle}
        touring={touring}
        keepVisible={keepVisible}
        back={() => {
          setVisit(null);
          menu(null);
        }}
      />
    );
  const total = flightSpan(scope).days;
  const length = Math.min(total, Math.max(0, days - MIN_DAY));
  const activeRate = animating ? settings.timeScale : speed;
  return (
    <>
      {tab === 'nearby' && (
        <StarNeighborhood
          key={nearbyReset}
          star={options.star ?? null}
          reference={options.reference}
          area={starArea}
          select={(star) => selectStar(star, options.reference)}
          labels={options.labels}
        />
      )}
      <div ref={hud} className={'mw-ui hud mw-' + tab} inert={idle || touring}>
        <div className="mw-top">
          <button className="mw-back" onClick={close} aria-label="Back to Solar System">
            <ArrowLeft /> Solar System
          </button>
          <div className="mw-tabs surface">
            <Segments
              label="Milky Way views"
              values={tabs}
              current={tab}
              select={(tab) => {
                menu(null);
                setMiss(0);
                const missing = options.reference?.distanceLy === null || options.star?.distanceLy === null;
                patch({
                  tab,
                  star: tab === 'nearby' && options.star?.distanceLy === null ? undefined : options.star,
                  reference: tab === 'nearby' && missing ? undefined : options.reference,
                });
              }}
            />
          </div>
          <div className="mw-actions">
            <button aria-label="Search objects" title="Search objects (/)" onClick={openFinder}>
              <Search />
            </button>
            <button
              aria-label="About this view"
              aria-expanded={panel === 'info'}
              onClick={() => menu(panel === 'info' ? null : 'info')}
            >
              <CircleHelp />
            </button>
            {tab !== 'orbit' && (
              <>
                <button
                  aria-label="Body names"
                  aria-pressed={options.labels}
                  onClick={() => patch({ labels: !options.labels })}
                >
                  {options.labels ? <Eye /> : <EyeOff />}
                </button>
                <button
                  aria-label="Reset camera"
                  onClick={() => (tab === 'nearby' ? resetNearby((n) => n + 1) : engine.resetFlight())}
                >
                  <Focus />
                </button>
              </>
            )}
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
        {tab === 'paths' && (
          <>
            <div className="mw-facts">
              <span>
                <GalaxyIcon /> {Math.round(galacticVelocity(days).length())} km/s
              </span>
              <span>
                {length < 366 ? Math.round(length) + ' days' : (length / 365.25).toFixed(1) + ' years'} of
                travel
              </span>
              <button aria-pressed={options.trueSize} onClick={() => patch({ trueSize: !options.trueSize })}>
                {options.trueSize ? 'True sizes' : 'Enlarged bodies'}
              </button>
            </div>
            <div className="mw-bottom">
              <div className="mw-camera surface">
                <label className="mw-select">
                  <select
                    aria-label="Bodies to follow"
                    value={scope}
                    onChange={(e) => {
                      const value = e.target.value;
                      const scope = /^\d+$/.test(value) ? Number(value) : (value as FlightOptions['scope']);
                      patch({ scope });
                      const suggested =
                        flightSpan(scope).days > 6000
                          ? ONE_YEAR * 10
                          : flightSpan(scope).days > 700
                            ? ONE_YEAR
                            : 5;
                      if (speed !== REAL_TIME) {
                        setSpeed(suggested);
                        if (animating) change({ timeScale: suggested });
                      }
                    }}
                  >
                    <option value="inner">Inner planets</option>
                    <option value="outer">Outer planets</option>
                    <option value="all">All planets</option>
                    <optgroup label="One orbit with the Sun">
                      {SOLAR_DATA.slice(1, 9).map((b, i) => (
                        <option key={i} value={i + 1}>
                          {b.name}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                  <ChevronDown />
                </label>
                <Segments
                  label="Viewing angle"
                  values={angles}
                  current={options.angle}
                  select={(angle) => patch({ angle })}
                />
              </div>
              {days > MAX_DAY && <small className="future-model">{futureModel(days)}</small>}
              {(settings.paused || settings.timeScale === REAL_TIME) && days < 1e10 && (
                <small>{!settings.paused && 'Real time · '}{solarClock(days)} TDB</small>
              )}
              <div className="mw-playback surface">
                <button
                  className={days > 1e10 ? 'mw-calendar deep-time' : 'mw-calendar'}
                  onClick={() => menu(panel === 'date' ? null : 'date')}
                  aria-label="Simulation date"
                  aria-description={dateDescription(days)}
                >
                  <Clock3 />
                  {solarDate(days / DAYS_PER_UNIT)}
                  <ChevronDown />
                </button>
                <button className="mw-play" onClick={toggle}>
                  {animating ? <Pause /> : <Play />}
                  {animating ? 'Pause' : 'Play motion'}
                </button>
                <label className="mw-select">
                  <select
                    value={activeRate}
                    aria-label="Motion speed"
                    onChange={(e) => {
                      const rate = Number(e.target.value);
                      setSpeed(rate);
                      change({ paused: false, timeScale: rate });
                    }}
                  >
                    {!speeds.some(([r]) => r === activeRate) && (
                      <option value={activeRate}>{activeRate * 4} d/s</option>
                    )}
                    {speeds.map(([r, s]) => (
                      <option key={r} value={r}>
                        {s}
                      </option>
                    ))}
                  </select>
                  <ChevronDown />
                </label>
              </div>
            </div>
          </>
        )}
        {tab === 'orbit' && (
          <GalaxyMap
            metric={metric}
            select={selectMetric}
            time={time}
            playing={playing}
            toggle={toggle}
            seek={(value) => {
              setPlaying(false);
              setTime(value);
            }}
          />
        )}
        {(tab === 'sky' || tab === 'nearby') && (
          <>
            {options.star && (
              <StarInfo
                star={options.star}
                reference={options.reference}
                compare={() => menu('compare')}
                swap={() => patch({ star: options.reference, reference: options.star })}
                travel={() => travel(fromStar(options.star!))}
                sky={tab === 'sky'}
                close={endComparison}
                switchView={() => patch({ tab: tab === 'sky' ? 'nearby' : 'sky' })}
              />
            )}
            <div className="mw-bottom">
              {miss > 0 && <small role="status">No catalog star here. Try searching by name.</small>}
              <div className="exo-links">
                <button className="surface star-find" onClick={() => menu('search')}>
                  <Search /> Find a star
                </button>
                <button className="surface star-find" onClick={() => systems('')}>
                  Exoplanets
                </button>
              </div>
              {!options.star && tab === 'sky' && (
                <div className="mw-camera surface">
                  <Segments
                    label="Aim at"
                    values={directions}
                    current={options.sky}
                    select={(sky) => {
                      if (sky === options.sky) engine.resetFlight();
                      else patch({ sky });
                    }}
                  />
                </div>
              )}
              {!options.star && (
                <small>
                  {tab === 'sky'
                    ? 'Tap a bright star · NASA Goddard Deep Star Maps'
                    : 'Drag to rotate · Pinch or scroll to zoom'}
                </small>
              )}
            </div>
          </>
        )}
        {panel === 'systems' && <SystemFinder initial={query} close={() => menu(null)} travel={travel} />}
        {(panel === 'search' || panel === 'compare') && (
          <StarFinder
            systems={systems}
            reference={compareWith}
            select={(star) => selectStar(star, compareWith)}
            close={() => menu(null)}
          />
        )}
        {panel === 'date' && (
          <SolarDate
            engine={engine}
            days={days}
            reference={true}
            close={() => menu(null)}
            evolve={(day) => {
              menu(null);
              evolve({ days: day });
            }}
          />
        )}
        {panel === 'info' && <Details tab={tab} close={() => menu(null)} />}
      </div>
    </>
  );
}
