import { useLayoutEffect, useRef } from 'react';
import { ArrowDownToLine, Play, Radio, Sun } from 'lucide-react';
import { todayTDB } from './engine/calendar';
import {
  ageDay,
  closestEarthOrbit,
  earthClearance,
  earthTrack,
  solarHistory,
  solarSample,
  WATCH_SECONDS,
  DAYS_PER_GYR,
  isEngulfed,
  solarEnd,
} from './engine/liveSun';
import { AU_KM } from './engine/solarData';
import type { OrbitalEngine } from './engine/orbitalEngine';
import './solarTimeline.css';

const { planets, timeline, track, reference, peak } = solarHistory;
const start = timeline.position(reference.age);
const giant = track.points.find((s) => s.stage === 'Red giant')!;
const remnant = track.points.find((s) => s.stage === 'White dwarf')!;
const number = (x: number) =>
  Number(x.toPrecision(3)).toLocaleString('en-US', { maximumSignificantDigits: 3 });

// Fixed 0–2 AU scale, with a little space for the cursor at either edge.
const x = (age: number) => (100 * (timeline.position(age) - start)) / (1 - start);
const y = (au: number) => 90 - 40 * au;
const curve = (key: 'radius' | 'peri') =>
  earthTrack
    .map((p, i) => (i ? 'L' : 'M') + (10 * x(p.age)).toFixed(3) + ' ' + y(p[key]).toFixed(3))
    .join('');
const solarCurve = curve('radius');
const stops = [
  giant.age,
  ...planets.slice(0, 2).map((p) => p.engulfed),
  closestEarthOrbit.age,
  peak.age,
  remnant.age,
];
const beforePeak = number((peak.age - closestEarthOrbit.age) * 1e9) + ' yr before peak';
const historyPlot = (
  <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
    {stops.map((age) => (
      <path key={age} d={'M' + 10 * x(age) + ' 0v100'} className="sun-tick" />
    ))}
    <path d={solarCurve + 'V90H0Z'} className="sun-fill" />
    <path d={solarCurve} className="sun-edge" />
    <path d={curve('peri')} className="earth-edge" />
  </svg>
);

type Props = {
  engine: OrbitalEngine;
  days: number;
  watch: boolean;
  idle: boolean;
};

export function SolarTimeline({ engine, days, watch, idle }: Props) {
  const panel = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const chart = panel.current!;
    const app = chart.parentElement!;
    // Measure the space left by the real controls, including safe areas.
    // Keep the same framing when the controls fade during playback.
    const fit = () => {
      if (chart.inert) return;
      const box = chart.getBoundingClientRect();
      const beside = box.left + box.width / 2 > app.clientWidth / 2 + 1;
      const bounds = (selector: string) => app.querySelector(selector)!.getBoundingClientRect();
      engine.timelineFrame = {
        top: bounds('.solar-scale').bottom,
        bottom: beside ? bounds('.playback').top : box.top,
        left: beside ? bounds('.tools').right : 0,
        right: beside ? box.left : app.clientWidth,
      };
    };
    const observer = new ResizeObserver(fit);
    observer.observe(app);
    observer.observe(chart);
    fit();
    return () => {
      observer.disconnect();
      engine.timelineFrame = null;
    };
  }, [engine]);
  const s = solarSample(days);
  const u = timeline.position(s.age);
  const lost = planets.filter((_, i) => isEngulfed(i + 1, days));
  const recent = lost.at(-1);
  const earth = earthClearance(s);
  const gap = number((earth.gap * AU_KM) / 1e6) + ' million km';
  const atMin = Math.abs(s.age - closestEarthOrbit.age) < 1e-12;
  const atPeak = Math.abs(s.age - peak.age) < 1e-12;
  const radius = s.radius >= 20 ? earth.radius.toFixed(3) + ' AU' : number(s.radius) + ' R☉';
  const peri = earth.peri.toFixed(3) + ' AU';
  const message =
    days >= solarEnd - 1
      ? 'Track ended · Last stellar state held'
      : recent && watch && u < timeline.position(recent.engulfed) + 2.8 / WATCH_SECONDS
        ? recent.name + ' engulfed'
        : lost.length === 2
          ? 'Mercury and Venus engulfed'
          : lost.length
            ? 'Mercury engulfed'
            : watch
              ? 'Variable speed · Illustrative orbital phases'
              : 'Stellar evolution';
  const drag = useRef(false);
  const seek = (age: number) => engine.watchSun({ day: ageDay(age), playing: false, reframe: !watch });
  const encounter = (age: number) =>
    engine.watchSun({ day: ageDay(timeline.ageAt(timeline.position(age) - 2.4 / WATCH_SECONDS)) });
  return (
    <section
      ref={panel}
      className={'sun-time surface' + (idle ? ' quiet' : '')}
      aria-label="Solar evolution"
      inert={idle}
    >
      <div className="sun-readout">
        <strong>
          <Sun />
          {s.stage}
        </strong>
        <span>+{(days / DAYS_PER_GYR).toFixed(s.stage === 'Thermal pulses' ? 5 : 3)} Gyr</span>
        <span className="sun-radius" title="Solar radius">{radius}</span>
        <span title="Solar mass">{s.mass.toFixed(3)} M☉</span>
        <span className="sun-temperature">{Math.round(s.temperature).toLocaleString('en-US')} K</span>
      </div>
      <div className="sun-progress">
        {historyPlot}
        <div className="sun-cursor" style={{ left: x(s.age) + '%' }} aria-hidden="true">
          <i style={{ top: y(earth.peri) + '%' }} />
          <i style={{ top: y(earth.radius) + '%' }} />
        </div>
        <input
          type="range"
          aria-label="Solar evolution timeline"
          min={start}
          max={1}
          step="any"
          value={u}
          aria-description="Time stretches brief stages. The solid curve is solar radius. The dashed curve shows Earth’s modeled perihelion, the closest part of its orbit. The gap between them excludes tides."
          aria-valuetext={`${s.stage}, ${s.age.toFixed(5)} billion years old, solar radius ${radius}, Earth perihelion ${peri}, model gap ${gap}`}
          onPointerDown={() => {
            drag.current = false;
          }}
          onPointerUp={() => {
            drag.current = false;
          }}
          onPointerCancel={() => {
            drag.current = false;
          }}
          // React can restore the previous frame's rounded value between
          // the native input and change events. Seek only on input.
          onInput={(e) => {
            engine.watchSun({
              day: ageDay(timeline.ageAt(e.currentTarget.valueAsNumber)),
              playing: false,
              checkpoint: !drag.current,
              reframe: !watch,
            });
            drag.current = e.currentTarget.matches(':active');
          }}
        />
      </div>
      <div className="earth-gap">
        <span title="Closest point of Earth’s modeled orbit to the Sun’s center">
          Earth perihelion <b>{peri}</b>
        </span>
        <span title="From the Sun’s surface to Earth’s orbit in the stellar evolution model, independent of the animation">
          Model gap <b>{gap}</b>
        </span>
        <button
          onClick={() => seek(closestEarthOrbit.age)}
          aria-current={atMin ? 'time' : undefined}
          aria-label="Min gap between the Sun’s surface and Earth’s modeled orbit"
          title={'Jump to the smallest gap, ' + beforePeak}
        >
          <ArrowDownToLine /> Min gap
        </button>
      </div>
      <div className="sun-stops">
        <button onClick={() => seek(giant.age)}>Red giant</button>
        {planets.slice(0, 2).map((p) => (
          <button
            key={p.name}
            onClick={() => encounter(p.engulfed)}
            aria-label={'Watch the Sun engulf ' + p.name}
          >
            <Play />
            {p.name}
          </button>
        ))}
        <button
          onClick={() => seek(peak.age)}
          aria-label="Peak solar radius"
          aria-current={atPeak ? 'time' : undefined}
        >
          Peak
        </button>
        <button onClick={() => seek(remnant.age)}>White dwarf</button>
        <button onClick={() => engine.goToDay(todayTDB(), true)}>
          <Radio />
          Now
        </button>
      </div>
      <div className="sun-note">
        <span>{atMin ? beforePeak : message}</span>
        <span title="Earth’s orbital semimajor axis. Tidal drag could lead to engulfment.">
          Earth {earth.axis === null ? 'unbound' : earth.axis.toFixed(2) + ' AU'}
          {lost.length === 2 && ' · Tides omitted'}
        </span>
      </div>
    </section>
  );
}
