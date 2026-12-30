import { memo, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Radio, RotateCcw } from 'lucide-react';
import { approachCalendar, planetDisk, type Approach } from './engine/approaches';
import { dayOf, MAX_DAY, MIN_DAY, solarClock, yearAt } from './engine/calendar';
import { formatDelay, lightSeconds } from './engine/lightTime';
import type { OrbitalEngine } from './engine/orbitalEngine';
import type { PlanetPaths } from './engine/planetPaths';
import { DAYS_PER_UNIT, solarDate } from './engine/solar';
import { SOLAR_DATA } from './engine/solarData';
import { solarMap } from './engine/surfaceMaps';
import { DistancePlot } from './DistancePlot';
import { World } from './LightTime';
import './approachCalendar.css';

const date = (day: number) => solarDate(day / DAYS_PER_UNIT);
const shortDate = (day: number) => date(day).slice(0, 6);
const time = (day: number) => date(day) + ' · ' + solarClock(day).slice(0, 5) + ' TDB';
const format = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const millions = (km: number) => format.format(km / 1e6);
const firstYear = yearAt(MIN_DAY);
const lastYear = yearAt(MAX_DAY);
const years = Array.from({ length: lastYear - firstYear + 1 }, (_, i) => firstYear + i);

export function ApproachLink({ day, open, returning }: { day: number; open: () => void; returning: boolean }) {
  return (
    <button
      type="button" className="approach-link" aria-label="Closest approaches" onClick={open} autoFocus={returning}
    >
      <span className="approach-icon"><World index={3} /><World index={4} /></span>
      <span>Closest approaches<small>Distances and phases in {yearAt(day)}</small></span>
      <ChevronRight aria-hidden="true" />
    </button>
  );
}

const YearPicker = memo(function YearPicker({ year, change }: { year: number; change: (year: number) => void }) {
  return (
    <div className="approach-year">
      <button aria-label="Previous year" disabled={year === firstYear} onClick={() => change(year - 1)}>
        <ChevronLeft />
      </button>
      <label>
        {year} <ChevronDown aria-hidden="true" />
        <select
          aria-label="Approach year" value={year} autoFocus
          onKeyDown={(e) => { if (e.key !== 'Escape') e.stopPropagation(); }}
          onChange={(e) => change(Number(e.target.value))}
        >
          {years.map((n) => <option key={n}>{n}</option>)}
        </select>
      </label>
      <button aria-label="Next year" disabled={year === lastYear} onClick={() => change(year + 1)}>
        <ChevronRight />
      </button>
    </div>
  );
});

// A fresh, bounded path cache belongs to this preview only. Sampling a
// different century never integrates or changes the user's running scene.
export const ApproachCalendar = memo(function ApproachCalendar({
  engine, day, reference, back, close,
}: {
  engine: OrbitalEngine;
  day: number;
  reference: boolean;
  back: () => void;
  close: () => void;
}) {
  const [paths] = useState(() => engine.previewPaths());
  const [calendar] = useState(() => approachCalendar(paths));
  const [target, select] = useState(day);
  const [offset, seek] = useState(0);
  const year = yearAt(target);
  const events = calendar.inYear(year);
  const chosen = events.reduce((best, item) =>
    Math.abs(item.day - target) < Math.abs(best.day - target) ? item : best
  );
  const choose = useCallback((day: number) => {
    select(day);
    seek(0);
  }, []);
  const changeYear = useCallback((n: number) => choose(dayOf(n + '-01-01')), [choose]);
  const visit = (day: number) => {
    engine.goToApproach(day, chosen.index);
    close();
  };
  return (
    <>
      <div className="approach-events">
        <YearPicker year={year} change={changeYear} />
        <select
          className="approach-choice" aria-label="Planet and date"
          value={chosen.day}
          onKeyDown={(e) => { if (e.key !== 'Escape') e.stopPropagation(); }}
          onChange={(e) => choose(Number(e.target.value))}
        >
          {events.map((event) => (
            <option key={event.day} value={event.day}>
              {shortDate(event.day)} · {SOLAR_DATA[event.index].name}
            </option>
          ))}
        </select>
        <div
          className="approach-list"
          role="group"
          aria-label="Closest approaches to Earth"
          onKeyDown={(e) => {
            const i = events.indexOf(chosen);
            const columns = getComputedStyle(e.currentTarget).gridTemplateColumns.split(' ').length;
            const moves: Record<string, number> = {
              ArrowUp: i - columns, ArrowLeft: i - 1, ArrowDown: i + columns, ArrowRight: i + 1,
              Home: 0, End: events.length - 1,
            };
            if (!Object.hasOwn(moves, e.key)) return;
            e.preventDefault();
            const next = moves[e.key];
            if (!events[next]) return;
            choose(events[next].day);
            e.currentTarget.querySelectorAll('button')[next].focus();
          }}
        >
          {events.map((event) => (
            <button
              key={event.day}
              aria-pressed={event === chosen}
              tabIndex={event === chosen ? 0 : -1}
              onClick={() => choose(event.day)}
            >
              <World index={event.index} />
              {SOLAR_DATA[event.index].name}
              <time>{shortDate(event.day)}</time>
            </button>
          ))}
        </div>
      </div>
      <div className="approach-detail">
        <div className="approach-curve">
          <PassPicker calendar={calendar} event={chosen} choose={choose} />
          <DistanceCurve paths={paths} event={chosen} offset={offset} seek={seek} />
        </div>
        <p className="note">
          Disk widths in Earth’s sky use arcseconds (″). Each planet keeps the same scale across passes.
          {chosen.index >= 4 && ' Distances use the center of mass of ' + SOLAR_DATA[chosen.index].name + ' and its moons.'}
          {chosen.index === 6 && ' Rings are omitted.'}
        </p>
        {!reference && <p className="note">Go to date restores the original system. Rewind returns to your edits.</p>}
        <div className="row">
          <button className="secondary" onClick={back}><ArrowLeft />Date entry</button>
          <button className="primary" onClick={() => visit(approachMinute(chosen) + offset)}>
            <CalendarDays />Go to date
          </button>
        </div>
      </div>
    </>
  );
});

// The label, chart and date jump all use the same rounded TDB minute.
const approachMinute = (event: Approach) => Math.round(event.day * 1440) / 1440;

const PassPicker = memo(function PassPicker({ calendar, event, choose }: {
  calendar: ReturnType<typeof approachCalendar>;
  event: Approach;
  choose: (day: number) => void;
}) {
  const name = SOLAR_DATA[event.index].name;
  const jump = (direction: -1 | 1) => {
    const pass = calendar.adjacent(event, direction);
    const previous = direction === -1;
    const label = (previous ? 'Previous ' : 'Next ') + name + ' pass';
    const limit = previous ? 'First pass' : 'Last pass';
    const when = pass && date(approachMinute(pass));
    return (
      <button
        aria-label={when ? label + ', ' + when : limit + ' of ' + name + ' in this calendar'}
        title={pass ? label + ' · ' + when + ' · ' + millions(pass.km) + ' million km' : undefined}
        aria-disabled={!pass}
        onClick={() => pass && choose(pass.day)}
      >
        {previous && <ChevronLeft aria-hidden="true" />}
        {when ? <time><span>{when.slice(0, 3)}</span>{when.slice(3)}</time> : limit}
        {!previous && <ChevronRight aria-hidden="true" />}
      </button>
    );
  };
  return (
    <div className="approach-passes" role="group" aria-label={name + ' passes'}>
      {jump(-1)}
      <strong>{name}</strong>
      {jump(1)}
    </div>
  );
});

function sampleCurve(paths: PlanetPaths, event: Approach) {
  const center = approachMinute(event);
  const min = Math.max(-30, Math.ceil(MIN_DAY - center));
  const max = Math.min(30, Math.floor(MAX_DAY - center));
  const values = Array.from({ length: max - min + 1 }, (_, i) =>
    planetDisk(paths, event.index, center + min + i)
  );
  const distances = values.map(({ km }) => km);
  const hi = Math.max(...distances);
  const lo = Math.min(...distances);
  const points = values.map((disk, i) => ({
    disk,
    x: 300 * i / (max - min),
    y: 8 + 80 * (hi - disk.km) / (hi - lo),
  }));
  const line = points.map(({ x, y }) => x.toFixed(2) + ',' + y.toFixed(2)).join(' ');
  return { min, max, hi, lo, line, points, center };
}

type Disk = ReturnType<typeof planetDisk>;

// Arcseconds across each frame, in SOLAR_DATA order. Round up the widest
// disk for each planet in 1850–2149 so a more distant pass looks smaller.
const frameArcseconds = [0, 13, 64, 0, 26, 49, 21, 4.1, 2.4];

function diskLabel({ illuminated, arcseconds }: Disk, spoken = false) {
  const percent = illuminated * 100;
  const lit = percent < 0.05 ? (spoken ? 'less than 0.1' : '<0.1')
    : percent >= 99.95 ? (spoken ? 'over 99.9' : '>99.9') : percent.toFixed(1);
  return lit + '% lit · ' + arcseconds.toFixed(1) + (spoken ? ' arcseconds wide' : '″ wide');
}

// The terminator is a projected semicircle. Shade the night side, then
// turn the bright limb toward the Sun. Keep the map illustrative and fixed.
const PhaseDisk = memo(function PhaseDisk({ index, disk }: {
  index: number;
  disk: Disk;
}) {
  const edge = disk.illuminated * 2 - 1;
  const night = 'M0 -1 A' + Math.abs(edge) + ' 1 0 0 ' + (edge > 0 ? 0 : 1) + ' 0 1 H-1 V-1 Z';
  return (
    <i className="phase-disk" aria-hidden="true">
      <svg
        viewBox="-1 -1 2 2"
        style={{ width: 100 * disk.arcseconds / frameArcseconds[index] + '%', backgroundImage: 'url(' + solarMap(index) + ')' }}
      >
        <path d={night} transform={'rotate(' + disk.angle * 180 / Math.PI + ')'} fill="#080f1bf0" />
      </svg>
    </i>
  );
});

function DistanceCurve({
  paths, event, offset, seek,
}: {
  paths: PlanetPaths;
  event: Approach;
  offset: number;
  seek: (offset: number) => void;
}) {
  const { min, max, hi, lo, line, points, center } = useMemo(() => sampleCurve(paths, event), [paths, event]);
  const { disk, x, y } = points[offset - min];
  const { km } = disk;
  const dateTime = time(center + offset);
  const slider = useRef<HTMLInputElement>(null);
  const focusPending = useRef(false);

  // Closest disables itself. Resume keyboard navigation once the slider shows the reset date.
  useLayoutEffect(() => {
    if (!focusPending.current) return;
    focusPending.current = false;
    slider.current?.focus();
  }, [offset]);

  return (
    <>
      <div className="approach-readout" role="status" aria-label={SOLAR_DATA[event.index].name} aria-atomic="true">
        <PhaseDisk index={event.index} disk={disk} />
        <div>
          <time>{dateTime}</time>
          <b>{millions(km)} million km</b>
          <span className="disk-label" role="img" aria-label={diskLabel(disk, true)}>{diskLabel(disk)}</span>
          <span><Radio aria-hidden="true" /> Light time {formatDelay(lightSeconds(km))}</span>
        </div>
      </div>
      <div className="approach-phases" role="group" aria-label="Planet phases from Earth">
        {[min, Math.round(min / 2), 0, Math.round(max / 2), max].map((step) => {
          const sample = points[step - min].disk;
          return (
            <button
              key={step} aria-pressed={offset === step}
              aria-label={date(center + step) + ' · ' + diskLabel(sample, true)}
              onClick={() => seek(step)}
            >
              <PhaseDisk index={event.index} disk={sample} />
              <time>{shortDate(center + step)}</time>
            </button>
          );
        })}
      </div>
      <div className="approach-tools">
        <span>Distance (million km)</span>
        <button
          disabled={!offset}
          onClick={(e) => {
            focusPending.current = e.detail === 0;
            seek(0);
          }}
        >
          <RotateCcw />Closest
        </button>
      </div>
      <DistancePlot
        line={line} x={x} y={y} high={millions(hi)} low={millions(lo)}
        start={shortDate(center + min)} end={shortDate(center + max)}
        middle={(offset > 0 ? '+' : '') + (offset === 0 ? 'Closest' : offset + (Math.abs(offset) === 1 ? ' day' : ' days'))}
      >
        <input
          ref={slider}
          type="range"
          aria-label="Days from closest approach"
          aria-valuetext={dateTime + ', ' + millions(km) + ' million km, ' + diskLabel(disk, true)}
          min={min} max={max} step={1} value={offset}
          onChange={(e) => seek(Number(e.target.value))}
        />
      </DistancePlot>
      <small className="distance-tip">Tap a disk, drag the graph or use ← →</small>
    </>
  );
}
