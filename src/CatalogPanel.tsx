import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft, ChartSpline, ChevronRight, Crosshair, Focus,
  Orbit, Pause, Play, Ruler, Search,
} from 'lucide-react';
import { CenterPanel } from './CenterPanel';
import { OrbitOrderSelect, period } from './OrbitOrderSelect';
import { SunPassages } from './SunPassages';
import { pageSize, useCatalogPaging } from './useCatalogPaging';
import { hasMajorOrbit } from './engine/majorMoons';
import { Panel } from './controls';
import {
  catalogSearchTerm,
  confirmed,
  CompanionLinks,
  matchesBeltAlias,
  matchesMoonNames,
  preserveCatalogQuery,
  searchKey,
  searchMoon,
  SystemPanel,
  TnoIndex,
  useTnoIndex,
  type CompanionEntry,
} from './TnoPanel';
import { systemFor, beltMotion, catalogEllipses, catalogPosition } from './engine/tnoSystems';
import {
  catalogEntries, catalogTitle, orbitOrders, orbitShape, orderOrbits, type CatalogEntry, type OrbitOrder,
} from './engine/catalog';
import { KM_PER_UNIT } from './engine/solar';
import { MAX_DAY, MIN_DAY, ONE_YEAR } from './engine/calendar';
import { comparisonSubject } from './engine/sizeComparison';
import { AU_KM, SOLAR_DATA } from './engine/solarData';
import type { CatalogFocus, CatalogGroup, CenterStats, SunStats } from './types';
import './catalog.css';

interface CatalogProps {
  reference?: boolean;
  watchSun?: boolean;
  focus: CatalogFocus | null;
  initialCompanion?: CompanionEntry;
  compare: (index: number, from: HTMLButtonElement) => void;
  select: (focus: CatalogFocus | null) => void;
  close: () => void;
  hosts: number[];
  days: number;
  center?: CenterStats;
  sun?: SunStats;
  jump: (day: number) => void;
  showOrbits: boolean;
  enableOrbits: () => void;
  speed: number;
  play: (rate: number) => void;
}

const groups = [4, 5, 6, 7, 8] as const;
const belts = ['main', 'kuiper'] as const;
const number = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 5 });
const count = new Intl.NumberFormat('en-US');

const eccentricity = (e: number) => (e > 0 && e < 0.0001 ? '<0.0001' : e.toFixed(4));

function OrbitShape({ shape }: { shape: ReturnType<typeof orbitShape> }) {
  return (
    <svg className="catalog-shape" viewBox="-1.15 -1.15 2.3 2.3" aria-hidden="true">
      <ellipse rx="1" ry={shape.minorRatio} fill="none" vectorEffect="non-scaling-stroke" />
      <circle cx={shape.focus} r="0.13" />
    </svg>
  );
}

function CatalogIndex({ hosts, select, browse }: CatalogProps & { browse: () => void }) {
  function row(group: CatalogGroup) {
    const moons = typeof group === 'number';
    const total = catalogEntries(group).length;
    return (
      <button className="choice" key={group} onClick={() => select({ group })}>
        <i className={'catalog-orb orb-' + group} aria-hidden="true" />
        {moons ? SOLAR_DATA[group].name : catalogTitle(group)}
        <span className="catalog-stat">
          {count.format(total)} {moons ? 'moons' : 'objects'}
        </span>
        <ChevronRight />
      </button>
    );
  }

  return (
    <>
      {hosts.includes(0) && (
        <div className="catalog-belts">
          <button className="choice" onClick={() => select({ group: 0, center: true })}>
            <i className="catalog-orb orb-sun" aria-hidden="true" />
            Solar barycenter
            <span className="catalog-stat">Sun’s motion</span>
            <ChevronRight />
          </button>
          {belts.map(row)}
          <button className="choice" onClick={() => select({ group: 'kuiper', name: 'Pluto', system: true })}>
            <i className="catalog-orb orb-pluto" aria-hidden="true" />
            Pluto &amp; Charon
            <span className="catalog-stat">5 moons</span>
            <ChevronRight />
          </button>
          <button className="choice" onClick={browse}>
            <i className="catalog-orb orb-tno" aria-hidden="true" />
            TNO moons
            <span className="catalog-stat">{confirmed} confirmed</span>
            <ChevronRight />
          </button>
        </div>
      )}
      {hosts.includes(3) && hosts.includes(9) && (
        <button className="choice" onClick={() => select({ group: 3, center: true })}>
          <i className="catalog-orb orb-3" aria-hidden="true" />
          Earth &amp; Moon
          <span className="catalog-stat">1 moon</span>
          <ChevronRight />
        </button>
      )}
      {groups.filter((group) => hosts.includes(group)).map(row)}
      <p className="note">Mercury and Venus have no moons. Belt counts cover the objects in this catalog.</p>
    </>
  );
}

function CatalogGroupView({
  focus,
  select,
  days,
  reference = false,
  watchSun = false,
}: CatalogProps & { focus: CatalogFocus }) {
  const { group, name, wide, closeUp } = focus;
  const [query, setQuery] = useState('');
  const [order, setOrder] = useState<OrbitOrder>('Catalog order');
  const shapes = order === 'Most eccentric' || order === 'Most circular';
  const [limit, setLimit] = useState(pageSize);
  const { firstNew, showMore } = useCatalogPaging(limit, setLimit);
  const back = useRef<HTMLButtonElement>(null);
  const previous = useRef<{ name: string; scroll: number } | null>(null);
  const entries = catalogEllipses(group, days);
  const title = catalogTitle(group);
  const moons = typeof group === 'number';
  const host = moons ? SOLAR_DATA[group].name : 'the Sun';
  const belt = moons ? undefined : beltMotion(days, reference, watchSun);
  const scale = belt?.scale ?? 1;
  const orbitPeriod = (item: CatalogEntry) => period(item.periodDays * scale ** 2);
  const entry = name && entries.find((item) => item.name === name);
  const matches = useMemo(() => {
    const term = catalogSearchTerm(query);
    if (!term && query.trim()) return [];
    const filtered = term
      ? entries.filter(
          (item) =>
            searchKey(item.name).includes(term) ||
            (moons && matchesMoonNames(host, item.name, term)) ||
            (typeof group !== 'number' && matchesBeltAlias(item.name, term)) ||
            (group === 'kuiper' && systemFor(item.name)?.moons.some((m) => searchMoon(item.name, m, term))),
        )
      : entries;
    return orderOrbits(filtered, order);
  }, [entries, query, group, order]);
  useLayoutEffect(() => {
    const container = back.current?.closest('.panel-content');
    if (!container) return;
    const last = previous.current;
    container.scrollTop = !name && last ? last.scroll : 0;
    if (!last) return;
    if (name) back.current?.focus({ preventScroll: true });
    else {
      const row = container.querySelector<HTMLButtonElement>(`[data-orbit="${CSS.escape(last.name)}"]`);
      (row ?? back.current)?.focus({ preventScroll: true });
      // The same scroll offset may no longer fit after a phone rotates.
      row?.scrollIntoView({ block: 'nearest' });
      previous.current = null;
    }
  }, [name]);

  if (entry) {
    const shape = orbitShape(entry, scale);
    const system = group === 'kuiper' ? systemFor(entry.name) : undefined;
    const distance = catalogPosition(entry, days, undefined, belt).length() * KM_PER_UNIT;
    const length = (km: number) => (moons ? number.format(km) + ' km' : number.format(km / AU_KM) + ' AU');
    return (
      <>
        <button ref={back} className="catalog-back" onClick={() => select({ group, wide })}>
          <ArrowLeft /> {title}
        </button>
        {moons && (
          <>
            <button
              className="secondary center-link"
              onClick={() =>
                select({
                  group,
                  center: true,
                  closeUp: true,
                  ...(entry.massFraction ? { name: entry.name } : {}),
                })
              }
            >
              <Crosshair />
              {entry.massFraction ? 'Shared center of mass' : 'System center of mass'}
            </button>
            {!entry.massFraction && (
              <p className="note">
                No reliable mass is listed for this moon. Its individual balance point is unknown.
              </p>
            )}
          </>
        )}
        {system && <CompanionLinks system={system} select={select} />}
        <dl>
          <div>
            <dt>From {host}</dt>
            <dd>{length(distance)}</dd>
          </div>
          <div>
            <dt>{entry.estimatedRadius ? 'Estimated radius' : 'Radius'}</dt>
            <dd>{entry.radiusKm ? number.format(entry.radiusKm) + ' km' : 'Unknown'}</dd>
          </div>
          <div>
            <dt>Orbit period</dt>
            <dd>{orbitPeriod(entry)}</dd>
          </div>
          <div>
            <dt>Semimajor axis</dt>
            <dd>{length(entry.axisKm * scale)}</dd>
          </div>
          <div>
            <dt>Eccentricity</dt>
            <dd>{eccentricity(entry.eccentricity)}</dd>
          </div>
          <div>
            <dt>Direction</dt>
            <dd>{entry.retrograde ? 'Retrograde' : 'Prograde'}</dd>
          </div>
        </dl>
        {entry.radiusKm ? (
          <button className="primary" onClick={() => select({ ...focus, closeUp: !closeUp })}>
            {closeUp ? (
              <>
                <Orbit /> Show orbit
              </>
            ) : (
              <>
                <Focus /> Focus camera
              </>
            )}
          </button>
        ) : (
          <p className="note">No radius is listed. A marker shows the estimated position.</p>
        )}
        <figure className="catalog-limits">
          <figcaption>Model ellipse · dot marks {host}</figcaption>
          <span>Nearest<b>{length(shape.nearestKm)}</b></span>
          <OrbitShape shape={shape} />
          <span>Farthest<b>{length(shape.farthestKm)}</b></span>
        </figure>
        <p className="note">
          {belt
            ? 'Estimated orbit with solar mass loss.' +
              (watchSun ? ' Orbital motion is slowed for viewing.' : '')
            : days > MAX_DAY && (entry.name === 'Pluto' || (entry.moonId && hasMajorOrbit(entry.moonId)))
              ? entry.name === 'Pluto'
                ? 'Approximate orbit continued from the final JPL position and velocity in 2149.'
                : 'Approximate orbit beyond the 1850–2149 fit. Elements describe the 2026 orbit.'
              : entry.name === 'Pluto'
                ? 'JPL DE440 system position for 1850–2149. The ellipse shows the 2026 orbit. New Horizons mosaic with illustrative color and polar fill.'
                : entry.moonId && hasMajorOrbit(entry.moonId)
                  ? 'Position from a JPL satellite ephemeris fit for 1850–2149. Elements describe the 2026 orbit.'
                  : entry.source === 'Estimated orbit'
                    ? 'This orbit uses estimated elements. The position is approximate.'
                    : 'Orbit estimated from ' + entry.source + ' using fixed Keplerian elements.'}
          {entry.name !== 'Pluto' && entry.radiusKm && ' Surface detail is illustrative.'}
        </p>
      </>
    );
  }

  return (
    <>
      <div className="row catalog-bar">
        <button ref={back} className="catalog-back" onClick={() => select(null)}>
          <ArrowLeft /> Back
        </button>
        {moons && (
          <button
            className="option"
            role="switch"
            aria-checked={!!wide}
            onClick={() => select({ group, wide: !wide })}
          >
            All moons <span className="switch" />
          </button>
        )}
      </div>
      {moons && (
        <button
          className="secondary center-link"
          onClick={() => select({ group, center: true, closeUp: true })}
        >
          <Crosshair /> Shared center of mass
        </button>
      )}
      {group === 'kuiper' && (
        <p className="note">Includes trans-Neptunian objects (TNOs) and two Centaurs, 459865 and 501214.</p>
      )}
      <label className="catalog-search">
        <Search />
        <input
          type="search"
          value={query}
          placeholder={moons ? 'Search moons' : 'Search names or designations'}
          aria-label={'Search ' + title}
          onKeyDown={preserveCatalogQuery}
          onChange={(event) => {
            setQuery(event.target.value);
            setLimit(pageSize);
          }}
        />
      </label>
      <div className="row catalog-order">
        <OrbitOrderSelect orders={orbitOrders} order={order} change={(next) => {
          setOrder(next);
          setLimit(pageSize);
        }} />
        <div>
          <span role="status">
            {count.format(matches.length)} {matches.length === 1 ? 'result' : 'results'}
          </span>
          {matches.length > 0 && <strong>{shapes ? 'Eccentricity' : 'Orbit period'}</strong>}
        </div>
      </div>
      {shapes && matches.length > 0 && (
        <p className="catalog-shape-key">A circle has <i>e</i> = 0. The dot marks {host}.</p>
      )}
      {matches.slice(0, limit).map((item, i) => (
        <button
          ref={i === limit - pageSize ? firstNew : undefined}
          className="choice"
          key={item.name}
          data-orbit={item.name}
          aria-label={item.name + (shapes
            ? ', eccentricity ' + eccentricity(item.eccentricity)
            : ', orbit period ' + orbitPeriod(item))}
          onClick={() => {
            previous.current = {
              name: item.name,
              scroll: back.current?.closest('.panel-content')?.scrollTop ?? 0,
            };
            select({ group, name: item.name, wide });
          }}
        >
          <span className="catalog-name">{item.name}</span>
          <span className="catalog-stat">
            {shapes ? (
              <>
                <OrbitShape shape={orbitShape(item)} />
                <span aria-hidden="true">e</span> {eccentricity(item.eccentricity)}
              </>
            ) : orbitPeriod(item)}
          </span>
          <ChevronRight />
        </button>
      ))}
      {!matches.length && <p className="note">Try part of a name or designation.</p>}
      {limit < matches.length && (
        <button className="secondary" onClick={showMore}>
          Show more
        </button>
      )}
      <p className="note">Markers show estimated orbits. Their sizes are illustrative.</p>
    </>
  );
}

function SunPanel({
  sun,
  focus,
  days,
  speed,
  play,
  select,
  jump,
  showOrbits,
  enableOrbits,
}: CatalogProps & { sun: SunStats }) {
  const { offsetKm, radiusKm, speedMps, reference } = sun;
  const gap = offsetKm - radiusKm;
  const rate = reference ? ONE_YEAR : 5;
  const passages = useRef<HTMLElement>(null);
  const canBrowse = reference && days >= MIN_DAY && days <= MAX_DAY;
  return (
    <div className="sun-panel">
      <div className="row">
        <button className="catalog-back" onClick={() => select(null)}>
          <ArrowLeft /> Moons &amp; belts
        </button>
        {canBrowse && (
          <button
            className="catalog-compare passage-link"
            onClick={() => {
              const graph = passages.current;
              const panel = graph?.closest('.panel-content');
              if (!graph || !panel) return;
              // Scroll only the panel, keeping playback visible where it fits.
              const space = Math.max(0, panel.clientHeight - graph.offsetHeight - 4);
              panel.scrollTop += graph.getBoundingClientRect().top - panel.getBoundingClientRect().top - space;
              graph.querySelector('select')?.focus({ preventScroll: true });
            }}
          >
            <ChartSpline aria-hidden="true" /> Passages
          </button>
        )}
      </div>
      <div className="center-legend">
        <span className="center-key">
          <i />
          Barycenter
        </span>
        <span className="planet-key">
          <i />
          Sun’s center
        </span>
      </div>
      <dl>
        <div>
          <dt>Sun to barycenter</dt>
          <dd data-offset="sun">{count.format(Math.round(offsetKm))} km</dd>
        </div>
        <div>
          <dt>Sun’s speed</dt>
          <dd>{speedMps.toFixed(3)} m/s</dd>
        </div>
        <div>
          <dt>Barycenter</dt>
          <dd>{Math.abs(gap) < 0.5 ? 'At the surface' : gap < 0 ? 'Inside the Sun' : 'Outside the Sun'}</dd>
        </div>
      </dl>
      <button className="primary" onClick={() => play(rate)}>
        {speed === rate ? (
          <>
            <Pause /> Pause motion
          </>
        ) : (
          <>
            <Play /> Play motion · {reference ? '1 yr/s' : '20 d/s'}
          </>
        )}
      </button>
      {canBrowse && (
        <SunPassages ref={passages} day={days} offsetKm={offsetKm} paused={!speed} jump={jump} />
      )}
      {!showOrbits ? (
        <button className="secondary" onClick={enableOrbits}>
          <Orbit /> Show Sun’s path
        </button>
      ) : (
        reference && (
          <>
            <div className="sun-key">
              <span>Past path</span>
              <span>Future path</span>
            </div>
            <div className="system-views" role="group" aria-label="Sun’s path length">
              {([10, 30, 60] as const).map((years) => (
                <button
                  key={years}
                  aria-pressed={(focus?.sunYears ?? 30) === years}
                  onClick={() => select({ group: 0, center: true, sunYears: years })}
                >
                  {years} years
                </button>
              ))}
            </div>
          </>
        )
      )}
      <p className="note">
        {reference && days > MAX_DAY
          ? 'Projected path. Surface crossing dates are available through 2149. The center of mass stays fixed in this view.'
          : reference
            ? 'JPL DE440s · True scale. The Solar System’s center of mass stays fixed as the Sun moves. Pick a date to pause. The ring on the graph tracks the current distance during that passage.'
            : 'Edited system · The center and speed use the masses and velocities of all simulated bodies. The path traces motion since you opened this view.'}
      </p>
    </div>
  );
}

export function CatalogPanel(props: CatalogProps) {
  const { focus, close } = props;
  const [browse, setBrowse] = useState(!!props.initialCompanion);
  const [detail, show] = useState(props.initialCompanion);
  const index = useTnoIndex();
  const subject = useMemo(() => comparisonSubject(focus, detail), [focus, detail]);
  const system = focus?.system ? systemFor(focus.name) : undefined;
  const satellite = focus ? focus.satellite : detail?.moon.name;
  const companionName = satellite === 'Companion' ? (focus?.name ?? detail?.host) + ' companion' : satellite;
  const title = focus
    ? focus.center && typeof focus.group === 'number'
      ? focus.group === 0
        ? 'Solar barycenter'
        : focus.group === 3
          ? 'Earth & Moon'
          : SOLAR_DATA[focus.group].name + (focus.name ? ' & ' + focus.name : ' system')
      : system
        ? focus.closeUp
          ? (companionName ?? focus.name!)
          : system.primary.id
            ? 'Pluto system'
            : focus.name + ' · ' + (focus.satellite ?? system.moons[0].name)
        : focus.name || catalogTitle(focus.group)
    : browse
      ? (companionName ?? 'TNO moons')
      : 'Moons & belts';
  return (
    <Panel
      side="catalog"
      title={title}
      close={close}
      action={subject && (
        <button
          className="catalog-compare"
          aria-haspopup="dialog"
          aria-label="Compare sizes"
          onClick={(event) => props.compare(subject.index, event.currentTarget)}
        >
          <Ruler aria-hidden="true" /> Compare
        </button>
      )}
    >
      {focus?.group === 0 && props.sun ? (
        <SunPanel {...props} sun={props.sun} />
      ) : focus?.center && typeof focus.group === 'number' && focus.group !== 0 && props.center ? (
        <CenterPanel
          key={focus.group}
          group={focus.group}
          days={props.days}
          focus={focus}
          stats={props.center}
          select={props.select}
          speed={props.speed}
          play={props.play}
        />
      ) : focus && system ? (
        <SystemPanel
          {...props}
          focus={focus}
          system={system}
          fromIndex={browse}
          back={() => props.select(null)}
        />
      ) : focus ? (
        <CatalogGroupView {...props} focus={focus} key={focus.group} />
      ) : browse ? (
        <TnoIndex
          select={props.select}
          back={() => setBrowse(false)}
          index={index}
          detail={detail}
          show={show}
        />
      ) : (
        <CatalogIndex {...props} browse={() => setBrowse(true)} />
      )}
    </Panel>
  );
}
