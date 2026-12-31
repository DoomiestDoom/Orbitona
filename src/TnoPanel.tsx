import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { ArrowLeft, ChevronRight, Focus, Orbit, Pause, Play, Search } from 'lucide-react';
import beltAliases from './engine/beltAliases.json' with { type: 'json' };
import { ONE_YEAR } from './engine/calendar';
import { periodOrders, type PeriodOrder } from './engine/catalog';
import { isPlutoDate } from './engine/pluto';
import { OrbitOrderSelect, period } from './OrbitOrderSelect';
import { pageSize, useCatalogPaging } from './useCatalogPaging';
import {
  companionList,
  companionPlayback,
  companionRange,
  hasPath,
  localKm,
  pairCenter,
  type Member,
  type MoonSystem,
} from './engine/tnoSystems';
import type { CatalogFocus } from './types';

const km = (value: number) => value.toLocaleString('en-US', { maximumFractionDigits: 1 }) + ' km';
const daysText = (value: number) => value.toLocaleString('en-US', { maximumFractionDigits: 5 }) + ' d';
const plutoHost = 'Pluto';
const featured = [plutoHost, 'Eris', 'Haumea', 'Makemake', 'Gonggong', 'Quaoar', 'Orcus', 'Salacia', 'Lempo'];
const rank = (name: string) => (featured.includes(name) ? featured.indexOf(name) : featured.length);
const records = companionList().sort(
  (a, b) =>
    rank(a.host) - rank(b.host) ||
    Number(a.moon.record?.status === 'probable') - Number(b.moon.record?.status === 'probable') ||
    Number(hasPath(b.moon)) - Number(hasPath(a.moon)),
);
export const confirmed = records.filter(
  (r) => !r.moon.record?.centaur && r.moon.record?.status !== 'probable',
).length;

export function searchKey(value: string) {
  return value
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[\p{M}\sʻʼ’'()/-]/gu, '');
}

export function preserveCatalogQuery(event: KeyboardEvent<HTMLInputElement>) {
  // Escape can clear the entire search while the IME is handling candidate selection.
  if (event.key === 'Escape' && event.nativeEvent.isComposing) event.preventDefault();
}

export function catalogSearchTerm(query: string) {
  // Match the object finder’s “No. 52” as MPC 52. Keep the dot mandatory so NO16 finds 2015 NO16.
  const number = query.trim().normalize('NFKD').match(/^no\.\s*(\d+)$/i)?.[1];
  return number ? 'mpc' + number : searchKey(query);
}

const minorPlanets: Record<string, string[]> = beltAliases;

export function matchesBeltAlias(name: string, term: string) {
  const aliases = minorPlanets[name] ?? [];
  if (aliases.some((alias) => searchKey(alias).includes(term))) return true;
  const number = /^\d+$/.test(name) ? name : aliases.find((alias) => /^\d+$/.test(alias));
  if (!number) return false;
  // Keep MPC 52 distinct from MPC 520, but allow typing part of (52) Europa.
  return term === 'mpc' + number ||
    (number !== name && (number + searchKey(name)).startsWith(term));
}

// Match whole groups like “Pluto moons” and complete pairs like “Eris · Dysnomia”.
export function matchesMoonNames(host: string, moon: string, term: string) {
  const primary = searchKey(host);
  const satellite = searchKey(moon);
  if (!primary || !satellite) return false;
  if (term === primary + 'moons') return true;
  const pair = (a: string, b: string) => term === a + b || term === a + '·' + b || term === a + '&' + b;
  return pair(primary, satellite) || pair(satellite, primary);
}

export function searchMoon(host: string, member: Member, term: string) {
  const row = member.record;
  return [host, member.name, row?.designation, row?.number, ...(row?.aliases ?? [])].some(
    (s) => s && searchKey(s).includes(term),
  ) || matchesMoonNames(host, member.name, term) ||
    (!!row?.designation && row.designation !== host && matchesMoonNames(row.designation, member.name, term));
}

type Select = (focus: CatalogFocus | null) => void;
export type CompanionEntry = (typeof records)[number];
function status(moon: Member) {
  if (moon.record?.status === 'probable') return 'Candidate';
  if (hasPath(moon)) return 'View orbit';
  return 'Details';
}

function CompanionInfo({ row }: { row: CompanionEntry }) {
  const { moon, host } = row;
  const rec = moon.record!;
  const diameter = rec.primaryDiameterKm;
  const companion = rec.diameterKm;
  const largest = Math.max(diameter ?? 0, companion ?? 0);
  return (
    <>
      {diameter && companion ? (
        <figure className="diameters">
          <div>
            <i style={{ width: (96 * diameter) / largest }} />
            <i style={{ width: (96 * companion) / largest }} />
          </div>
          <figcaption>
            Estimated diameters · {km(diameter)} and {km(companion)}
          </figcaption>
        </figure>
      ) : null}
      <dl>
        <div>
          <dt>Primary</dt>
          <dd>{host}</dd>
        </div>
        <div>
          <dt>Companion</dt>
          <dd>{moon.name}</dd>
        </div>
        <div>
          <dt>Status</dt>
          <dd>{rec.status === 'confirmed' ? 'Confirmed' : 'Candidate'}</dd>
        </div>
        <div>
          <dt>Est. diameter</dt>
          <dd>{moon.radiusKm ? km(2 * moon.radiusKm) : 'Unknown'}</dd>
        </div>
        {moon.periodDays && (
          <div>
            <dt>Reported period</dt>
            <dd>{daysText(moon.periodDays)}</dd>
          </div>
        )}
        {moon.axisKm && (
          <div>
            <dt>Reported axis</dt>
            <dd>{km(moon.axisKm)}</dd>
          </div>
        )}
      </dl>
      <p className="note">
        No complete orbital solution in Orbitona. This companion has no plotted position.{' '}
        <a href={rec.source} target="_blank" rel="noreferrer">
          Source
        </a>
      </p>
    </>
  );
}

// A plotted system replaces the index while it's open. Keep the visitor's
// list and return position on the parent panel for both kinds of detail.
export function useTnoIndex() {
  const [query, search] = useState('');
  const [limit, more] = useState(pageSize);
  const [filter, setFilter] = useState('Confirmed');
  const [order, sort] = useState<PeriodOrder>('Catalog order');
  const previous = useRef<{ key: string; scroll: number } | null>(null);
  return { query, search, limit, more, filter, setFilter, order, sort, previous };
}

const companionKey = ({ host, moon }: CompanionEntry) => host + '/' + moon.name;

export function TnoIndex({
  select,
  back,
  index,
  detail,
  show,
}: {
  select: Select;
  back: () => void;
  index: ReturnType<typeof useTnoIndex>;
  detail?: CompanionEntry;
  show: (entry?: CompanionEntry) => void;
}) {
  const { query, search, limit, more, filter, setFilter, order, sort, previous } = index;
  const { firstNew, showMore } = useCatalogPaging(limit, more);
  const head = useRef<HTMLButtonElement>(null);
  const plotted = filter === 'Orbits';
  const matches = useMemo(() => {
    const term = catalogSearchTerm(query);
    if (!term && query.trim()) return [];
    const list = records.filter(
      ({ host, moon }) =>
        (!term || searchMoon(host, moon, term) || matchesBeltAlias(host, term)) &&
        (filter === 'All' || (plotted ? hasPath(moon) : moon.record?.status !== 'probable')),
    );
    if (plotted && order !== 'Catalog order') {
      const direction = order === 'Shortest period' ? 1 : -1;
      list.sort((a, b) => direction * (a.moon.periodDays! - b.moon.periodDays!));
    }
    return list;
  }, [query, filter, plotted, order]);
  useLayoutEffect(() => {
    const panel = head.current?.closest('.panel-content');
    if (!panel) return;
    const last = previous.current;
    // React can run mount effects twice. Keep a row already restored in view.
    if (!last && panel.querySelector('[data-companion]:focus')) return;
    panel.scrollTop = !detail && last ? last.scroll : 0;
    if (!last) return;
    if (detail) return head.current?.focus({ preventScroll: true });
    const row = panel.querySelector<HTMLButtonElement>(`[data-companion="${CSS.escape(last.key)}"]`);
    (row ?? head.current)?.focus({ preventScroll: true });
    row?.scrollIntoView({ block: 'nearest' });
    previous.current = null;
  }, [detail, previous]);
  if (detail)
    return (
      <>
        <button ref={head} className="catalog-back" onClick={() => show(undefined)}>
          <ArrowLeft /> TNO moons
        </button>
        <CompanionInfo row={detail} />
        {detail.host !== '[hst5]' && (
          <button
            className="secondary"
            onClick={() => {
              show(undefined);
              select({ group: 'kuiper', name: detail.host });
            }}
          >
            <Orbit /> Show primary orbit
          </button>
        )}
      </>
    );
  return (
    <>
      <button ref={head} className="catalog-back" onClick={back}>
        <ArrowLeft /> Moons &amp; belts
      </button>
      <div className="system-views">
        {['Confirmed', 'Orbits', 'All'].map((f) => (
          <button
            key={f}
            aria-pressed={filter === f}
            onClick={() => {
              setFilter(f);
              more(pageSize);
            }}
          >
            {f}
          </button>
        ))}
      </div>
      <label className="catalog-search">
        <Search />
        <input
          type="search"
          aria-label="Search TNO moons"
          placeholder="Search moons or primaries"
          value={query}
          onKeyDown={preserveCatalogQuery}
          onChange={(e) => {
            search(e.target.value);
            more(pageSize);
          }}
        />
      </label>
      <div className={plotted ? 'row catalog-order' : 'row catalog-legend'}>
        {plotted && (
          <OrbitOrderSelect orders={periodOrders} order={order} change={(next) => {
            sort(next);
            more(pageSize);
          }} />
        )}
        <div>
          <span role="status">
            {matches.length} {matches.length === 1 ? 'companion' : 'companions'}
          </span>
          {plotted && matches.length > 0 && <strong>Orbit period</strong>}
        </div>
        {!plotted && <span>{filter === 'All' ? 'Including candidates' : 'Confirmed'}</span>}
      </div>
      {matches.slice(0, limit).map((row, i) => (
        <button
          ref={i === limit - pageSize ? firstNew : undefined}
          className="choice"
          key={companionKey(row)}
          data-companion={companionKey(row)}
          onClick={() => {
            previous.current = {
              key: companionKey(row),
              scroll: head.current?.closest('.panel-content')?.scrollTop ?? 0,
            };
            if (hasPath(row.moon))
              select({
                group: 'kuiper',
                name: row.host,
                system: true,
                satellite: row.moon.name,
                wide: row.host === plutoHost && row.moon.name !== 'Charon',
              });
            else show(row);
          }}
        >
          <span className="catalog-name">
            {row.moon.name}
            <small>
              {row.host}
              {row.moon.record?.centaur ? ' · Centaur' : ''}
            </small>
          </span>
          <span className="catalog-stat">{plotted ? period(row.moon.periodDays!) : status(row.moon)}</span>
          <ChevronRight />
        </button>
      ))}
      {limit < matches.length && (
        <button className="secondary" onClick={showMore}>
          Show more
        </button>
      )}
      {!matches.length && <p className="note">Try another name or select All to include candidates.</p>}
      <p className="note">
        Includes unnamed binary companions. Candidates await confirmation. Only published orbit fits are
        animated.
      </p>
    </>
  );
}

export function CompanionLinks({ system, select }: { system: MoonSystem; select: Select }) {
  return (
    <div className="companion-links">
      {system.primary.id ? (
        <button
          className="secondary"
          onClick={() => select({ group: 'kuiper', name: 'Pluto', system: true })}
        >
          <Orbit /> Pluto &amp; Charon
        </button>
      ) : (
        system.moons.map((moon) =>
          hasPath(moon) ? (
            <button
              key={moon.name}
              className="choice"
              onClick={() =>
                select({ group: 'kuiper', name: system.host.name, system: true, satellite: moon.name })
              }
            >
              <span className="catalog-name">{moon.name}</span>
              <span className="catalog-stat">View orbit</span>
              <ChevronRight />
            </button>
          ) : (
            <details key={moon.name}>
              <summary>
                {moon.name} · {status(moon)}
              </summary>
              <CompanionInfo row={{ host: system.host.name, moon }} />
            </details>
          ),
        )
      )}
    </div>
  );
}

interface SystemProps {
  focus: CatalogFocus;
  select: Select;
  days: number;
  system: MoonSystem;
  play: (rate: number) => void;
  speed: number;
  reference?: boolean;
  back: () => void;
  fromIndex: boolean;
}

export function SystemPanel({
  focus, select, days, system, play, speed, reference = false, back, fromIndex,
}: SystemProps) {
  const { primary, moons } = system;
  const pluto = primary.id === 999;
  const paths = moons.filter(hasPath);
  const body = paths.find((m) => m.name === focus.satellite) ?? primary;
  const active = (pluto && !focus.wide) || body === primary ? paths[0] : body;
  const pair = pluto && !focus.wide;
  const { rate, daysPerSecond, seconds } = companionPlayback(active.periodDays!, reference);
  const pace = rate === ONE_YEAR ? '1 yr/s'
    : daysPerSecond < 1 ? (daysPerSecond * 24).toFixed(1) + ' h/s' : daysPerSecond + ' d/s';
  const duration = seconds < 60 ? Math.round(seconds) + ' s' : (seconds / 60).toFixed(1) + ' min';
  const head = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const parent = head.current?.closest('.panel-content');
    if (parent) parent.scrollTop = 0;
    if (fromIndex) head.current?.focus({ preventScroll: true });
  }, [focus, fromIndex]);
  const center = pluto ? pairCenter(days) : undefined;
  const origin = pair && localKm(system, primary, days);
  const pos = pair && localKm(system, active, days);
  const range = companionRange(active, days);
  const show = (m: Member, closeUp = false) =>
    select({
      group: 'kuiper',
      name: primary.name,
      system: true,
      ...(m === primary ? {} : { satellite: m.name }),
      closeUp,
      wide: pluto && (!!focus.wide || (m !== primary && m.id !== 901)),
    });
  const home = () => select({ group: 'kuiper', name: primary.name });
  return (
    <>
      <button ref={head} className="catalog-back" onClick={fromIndex ? back : home}>
        <ArrowLeft /> {fromIndex ? 'TNO moons' : primary.name + ' orbit'}
      </button>
      {pluto && (
        <div className="system-views">
          <button
            aria-pressed={pair && !focus.closeUp}
            onClick={() => select({ group: 'kuiper', name: 'Pluto', system: true })}
          >
            Pluto &amp; Charon
          </button>
          <button
            aria-pressed={!pair && !focus.closeUp}
            onClick={() => select({ group: 'kuiper', name: 'Pluto', system: true, wide: true })}
          >
            All 5 moons
          </button>
        </div>
      )}
      {focus.closeUp ? (
        <>
          <dl>
            <div>
              <dt>{pluto ? 'Mean radius' : 'Est. radius'}</dt>
              <dd>{km(body.radiusKm!)}</dd>
            </div>
            {body.periodDays && (
              <div>
                <dt>Orbit period</dt>
                <dd>{daysText(body.periodDays)}</dd>
              </div>
            )}
            {center && (
              <div>
                <dt>From pair center</dt>
                <dd>{km(localKm(system, body, days).distanceTo(center))}</dd>
              </div>
            )}
          </dl>
          <button className="primary" onClick={() => show(body)}>
            <Orbit /> Show system
          </button>
        </>
      ) : (
        <>
          {origin && pos && center ? (
            <>
              <p className="center-key">
                <i /> Shared center of mass
              </p>
              <dl>
                <div>
                  <dt>Pluto to center</dt>
                  <dd>{km(origin.distanceTo(center))}</dd>
                </div>
                <div>
                  <dt>Charon to center</dt>
                  <dd>{km(pos.distanceTo(center))}</dd>
                </div>
                <div>
                  <dt>Separation</dt>
                  <dd>{km(pos.distanceTo(origin))}</dd>
                </div>
                <div>
                  <dt>Mutual period</dt>
                  <dd>{daysText(paths[0].periodDays!)}</dd>
                </div>
              </dl>
            </>
          ) : null}
          <div className="tno-motion">
            {range && (
              <div>
                <dl>
                  <div>
                    <dt>From {active.relativeToInnerPair ? 'inner pair center' : primary.name}</dt>
                    <dd>{km(range.distanceKm)}</dd>
                  </div>
                </dl>
                {range.farthestKm > range.nearestKm && (
                  <div className="tno-range">
                    <div aria-hidden="true"><i style={{ width: range.fraction * 100 + '%' }} /></div>
                    <span>Nearest <b>{km(range.nearestKm)}</b></span>
                    <span>Farthest <b>{km(range.farthestKm)}</b></span>
                  </div>
                )}
              </div>
            )}
            <div>
              <button className="primary tno-play" aria-describedby="tno-duration" onClick={() => play(rate)}>
                {speed === rate ? <><Pause /> Pause orbit</> : <><Play /> Play orbit · {pace}</>}
              </button>
              <p id="tno-duration">
                {pluto && !pair && active.name + ' · '}About {duration} per orbit at {pace}
              </p>
            </div>
          </div>
          {range && (
            <dl>
              <div>
                <dt>Orbit period</dt>
                <dd>{daysText(active.periodDays!)}</dd>
              </div>
              <div>
                <dt>Semimajor axis</dt>
                <dd>{km(active.axisKm!)}</dd>
              </div>
            </dl>
          )}
          <div className="row catalog-legend">
            <span>Close-ups</span>
            <span>Orbit period</span>
          </div>
          {[primary, ...(pair ? paths.slice(0, 1) : paths)]
            .filter((m) => m.radiusKm)
            .map((m) => (
              <button key={m.name} className="choice" onClick={() => show(m, true)}>
                <Focus />
                <span className="catalog-name">{m.name}</span>
                <span className="catalog-stat">{m.periodDays ? daysText(m.periodDays) : 'Primary'}</span>
              </button>
            ))}
        </>
      )}
      {pluto ? (
        <p className="note">
          {!isPlutoDate(days)
            ? 'Approximate motion outside 1850–2149. '
            : 'JPL PLU060 · True sizes and distances. '}
          {focus.closeUp
            ? body === primary || body.id === 901
              ? 'New Horizons mosaic with illustrative color and south polar fill.'
              : 'Shape and spin from the New Horizons flyby. Surface and rotation phase are illustrative.'
            : pair
              ? 'The center lies outside Pluto. Both worlds turn once per orbit, keeping the same faces toward each other.'
              : 'Small dots mark moons too small to see at this scale.'}
        </p>
      ) : (
        <p className="note">
          {active.record?.centaur ? 'Centaur binary. ' : ''}Approximate positions from a{' '}
          <a href={active.orbit!.source} target="_blank" rel="noreferrer">
            published orbit
          </a>
          . {active.ambiguous && 'One of several possible orientations is shown. '}
          {!active.orbit?.massFraction &&
            !active.relativeToInnerPair &&
            'The primary is held at the origin. '}
          {active.radiusKm ? 'Sizes are estimates.' : 'Unknown companion size. A dot marks its position.'}{' '}
          Surface detail is illustrative.
        </p>
      )}
      {fromIndex && (
        <button className="secondary" onClick={home}>
          Show {primary.name} orbit
        </button>
      )}
    </>
  );
}
