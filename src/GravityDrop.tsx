import { memo, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { ArrowDownToLine, ArrowUpToLine, ChevronDown, Pause, Play, RotateCcw, SkipForward, X } from 'lucide-react';
import { fall, fallStops, toss, worlds } from './engine/gravityDrop';
import { SOLAR_DATA } from './engine/solarData';
import type { OrbitalEngine } from './engine/orbitalEngine';
import './gravityDrop.css';

type World = (typeof worlds)[number];
type Sample = ReturnType<typeof fall | typeof toss>;
const earth = worlds.find((body) => body.name === 'Earth')!;
const moon = worlds.find((body) => body.name === 'Moon')!;
const palette: Record<string, string> = {
  Mercury: '#cfbca9', Venus: '#ffc678', Earth: '#74d6ff', Moon: '#d1d5ff', Mars: '#ff9670',
  Io: '#ffd580', Europa: '#92ecff', Ganymede: '#e1c0a2', Callisto: '#aa9aff', Enceladus: '#b6f0ff',
  Titan: '#ffa35c', Triton: '#97c3ff', Pluto: '#f0b39d', Charon: '#b3a9ef',
};

const formatReading = (value: number, digits: 2 | 3 = 2) => {
  const unit = 1 / 10 ** digits;
  return value > 0 && value < unit / 2 ? '<' + unit : value.toFixed(digits);
};
const place = (world: World) => world === moon ? 'the Moon' : world.name;

function motion(sample: Sample, elapsed: number) {
  if (sample.landed) return 'Impact';
  if (!('peakTime' in sample)) return 'Speed';
  return elapsed === sample.peakTime ? 'At peak' : elapsed < sample.peakTime ? 'Rising' : 'Falling';
}

// Deterministic silhouettes and stars are illustration only. Neither the
// ball diameter nor the distant terrain is part of the vertical scale.
const Landscape = memo(function Landscape({ world }: { world: World }) {
  let seed = 311 * (worlds.indexOf(world) + 1);
  const random = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32);
  const ridge = (floor: number, relief: number) => {
    let d = 'M 0 100';
    const phase = 6 * random();
    for (let x = 0; x <= 400; x += 2) {
      const slope = Math.sin(x / 46 + phase) + 0.5 * Math.cos(x / 13 + phase) + 0.18 * Math.sin(x / 4);
      const y = floor + relief * (slope + 0.31 * random());
      d += ' L' + x + ' ' + y.toFixed(1);
    }
    return d + ' L400 100 Z';
  };
  return (
    <div className="drop-sky" aria-hidden="true">
      {Array.from({ length: 80 }, (_, i) => (
        <i key={i} style={{ left: random() * 100 + '%', top: random() * 90 + '%', opacity: random() * 0.8 }} />
      ))}
      <svg viewBox="0 0 400 100" preserveAspectRatio="none">
        <path d={ridge(46, 18)} />
        <path d={ridge(66, 14)} />
        <path d={ridge(87, 7)} />
      </svg>
    </div>
  );
});

function Lane({
  world, label, choose, height, sample, stops, elapsed, seek, seconds, clockTime, heightText,
}: {
  world: World;
  label: string;
  choose: (world: World) => void;
  height: number;
  sample: Sample;
  stops?: ReturnType<typeof fallStops>;
  elapsed: number;
  seek: (time: number) => void;
  seconds: (s: number) => string;
  clockTime: (s: number) => string;
  heightText: (m: number) => string;
}) {
  const progress = 1 - sample.height / height;
  const tossSample = 'peakTime' in sample ? sample : null;
  const peak = tossSample ? 1 - tossSample.peakHeight / height : 0;
  const rising = tossSample && elapsed < tossSample.peakTime;
  return (
    <section
      className="drop-lane"
      aria-label={world.name}
      style={{ '--tint': palette[world.name], '--flight': progress * 100 + '%' } as CSSProperties}
    >
      <div className="drop-world">
        <label>
          {world.name}<ChevronDown aria-hidden="true" />
          <select
            aria-label={label}
            value={world.name}
            onChange={(e) => choose(worlds[e.target.selectedIndex])}
          >
            {worlds.map(({ name }) => <option key={name}>{name}</option>)}
          </select>
        </label>
        <span>{world.gravity.toFixed(2)} m/s²</span>
      </div>
      <div className="drop-field" aria-hidden="true">
        <Landscape world={world} />
        <div className="drop-scale">
          <span>{tossSample ? heightText(height) : height + ' m'}</span><span>0 m</span>
          {tossSample && <i className="drop-peak-line" style={{ top: peak * 100 + '%' }} />}
          {stops?.map(({ label, time, fallen }) => (
            <div
              key={label}
              className={'drop-level' + (elapsed === time ? ' current' : '')}
              style={{ top: fallen * 100 + '%' }}
            >
              {height * (1 - fallen)} m
            </div>
          ))}
          <i className="drop-trail" style={{
            top: rising ? 'var(--flight)' : peak * 100 + '%',
            bottom: rising ? 0 : 'calc(100% - var(--flight))',
          }} />
          <i className="drop-shadow" style={{ opacity: 0.13 + 0.85 * progress ** 5 }} />
          <i className="drop-ball" />
        </div>
      </div>
      <dl className="drop-metrics">
        <div>
          <dt>{sample.landed ? 'Landed at' : 'Height'}</dt>
          <dd>{sample.landed ? seconds(sample.duration) : heightText(sample.height)}</dd>
        </div>
        <div>
          <dt>{motion(sample, elapsed)}</dt>
          <dd>{formatReading(sample.speed)} m/s</dd>
        </div>
      </dl>
      {stops && (
        <div className="drop-stops">
          {stops.map(({ label, time }) => (
            <button
              key={label}
              aria-label={label + ' on ' + place(world) + ', jump to ' + clockTime(time)}
              aria-current={elapsed === time ? 'time' : undefined}
              onClick={() => seek(time)}
            >
              {label} <b>{clockTime(time)}</b>
            </button>
          ))}
        </div>
      )}
      {tossSample && (
        <button
          className="drop-peak"
          aria-label={'Peak ' + heightText(tossSample.peakHeight) + ' on ' + place(world) + ', jump to ' + seconds(tossSample.peakTime)}
          onClick={() => seek(tossSample.peakTime)}
        >
          <ArrowUpToLine aria-hidden="true" />Peak <b>{heightText(tossSample.peakHeight)}</b>
        </button>
      )}
    </section>
  );
}

export function GravityDrop({
  engine, initial, close,
}: {
  engine: OrbitalEngine;
  initial: number;
  close: () => void;
}) {
  const [pair, setPair] = useState<[World, World]>(() => {
    const target = worlds.find((w) => w.name === SOLAR_DATA[initial]?.name);
    return [earth, target && target !== earth ? target : moon];
  });
  const [height, setHeight] = useState(10);
  const [tossing, setTossing] = useState(false);
  const [speed, setSpeed] = useState(4);
  const [slow, setSlow] = useState(false);
  const [clock, setClock] = useState({ elapsed: 0, playing: false });
  const { elapsed, playing } = clock;
  const dialog = useRef<HTMLDialogElement>(null);
  const [a, b] = pair;
  const sampleAt = (world: World, time: number): Sample => tossing
    ? toss(world.gravity, speed, time) : fall(world.gravity, height, time);
  const samples = pair.map((w) => sampleAt(w, elapsed));
  const stops = tossing ? [] : samples.map((s) => fallStops(s.duration));
  // Use millimeter precision throughout the toss when centimeters would hide the difference.
  const [left, right] = samples;
  const closePeaks = 'peakHeight' in left && 'peakHeight' in right &&
    formatReading(left.peakHeight) === formatReading(right.peakHeight);
  const heightText = (m: number) => formatReading(m, closePeaks ? 3 : 2) + ' m';
  const first = a.gravity > b.gravity ? 0 : 1;
  const last = 1 - first;
  const contact = samples[first].duration;
  const longest = samples[last];
  const duration = longest.duration;
  // On Mercury and Mars, landings and toss peaks can be just milliseconds apart.
  const gap = duration - contact;
  const closeFinish = gap < 0.01;
  const seconds = (s: number) => s.toFixed(closeFinish ? 3 : 2) + ' s';
  // Keep all 1000 slider steps distinct, even on flights shorter than a second.
  const clockDigits = duration < 1 ? 4 : duration < 10 ? 3 : 2;
  const clockTime = (s: number) => s.toFixed(clockDigits) + ' s';
  const elapsedText = clockTime(elapsed);
  const scale = 'peakHeight' in longest ? longest.peakHeight : height;
  const finished = elapsed >= duration;
  const seek = (time: number) => setClock({ elapsed: time, playing: false });
  const toggle = () => setClock({ elapsed: finished ? 0 : elapsed, playing: !playing });
  const changeMode = (next: boolean) => {
    if (next === tossing) return;
    seek(0);
    setTossing(next);
  };
  const choose = (i: number, world: World) => {
    seek(0);
    if (pair[1 - i] === world) setPair([b, a]);
    else setPair(i === 0 ? [world, b] : [a, world]);
  };

  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    engine.setSceneSuspended(true);
    return () => {
      engine.setSceneSuspended(false);
      el.close();
    };
  }, [engine]);

  useEffect(() => {
    if (!playing) return;
    let frame: number;
    let previous = performance.now();
    const tick = (now: number) => {
      const dt = Math.max(0, now - previous) / (slow ? 4000 : 1000);
      previous = now;
      setClock((state) => {
        if (!state.playing) return state;
        const time = Math.min(duration, state.elapsed + dt);
        return { elapsed: time, playing: time < duration };
      });
      frame = requestAnimationFrame(tick);
    };
    const pauseHidden = () => {
      if (document.hidden) setClock((state) => ({ ...state, playing: false }));
    };
    document.addEventListener('visibilitychange', pauseHidden);
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', pauseHidden);
    };
  }, [duration, playing, slow]);

  function message() {
    const early = place(pair[first]);
    const late = place(pair[last]);
    if (finished && tossing) {
      // For equal launch speeds peak height is inversely proportional to gravity.
      const ratio = (pair[first].gravity / pair[last].gravity).toFixed(2);
      return `The ball rises ${ratio}× as high on ${late} as on ${early}.`;
    }
    if (finished) {
      const difference = closeFinish ? Math.round(gap * 1000) + ' ms' : seconds(gap);
      return `The ball on ${early} lands ${difference} before the one on ${late}.`;
    }
    const peak = samples.findIndex((s) => 'peakTime' in s && elapsed === s.peakTime);
    if (peak >= 0) {
      return `On ${place(pair[peak])} the ball reaches ${heightText(samples[peak].height)} after ${seconds(elapsed)}.`;
    }
    // The other ball may have landed before this stop.
    for (const [i, levels] of stops.entries()) {
      const stop = levels.find((level) => level.time === elapsed);
      if (!stop) continue;
      const distance = height * stop.fallen;
      const rest = height - distance;
      const later = rest === distance ? clockTime(samples[i].duration - elapsed) : 'the same time';
      return (
        <>On {place(pair[i])}, the ball falls <span>{distance} m</span> in <span>{clockTime(elapsed)}</span>,
          then <span>{rest} m</span> in <span>{later}</span>.</>
      );
    }
    if (elapsed >= contact) {
      const other = sampleAt(pair[last], contact);
      const direction = tossing ? ' and ' + motion(other, contact).toLowerCase() : '';
      return `When the ball on ${early} lands, the one on ${late} is ${heightText(other.height)} up${direction}.`;
    }
    return tossing ? `Both balls launch straight up at ${speed} m/s. Choose a peak to pause there.`
      : 'Two balls, the same release height. Which will land first?';
  }

  return (
    <dialog
      ref={dialog}
      className="gravity-drop"
      aria-label="Gravity drop"
      onCancel={close}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <div className="drop-lab">
        <div className="drop-heading">
          <h1>Gravity drop</h1>
          <div className="segments" role="group" aria-label="Ball motion">
            <button aria-pressed={!tossing} onClick={() => changeMode(false)}>
              <ArrowDownToLine aria-hidden="true" />Drop
            </button>
            <button aria-pressed={tossing} onClick={() => changeMode(true)}>
              <ArrowUpToLine aria-hidden="true" />Toss
            </button>
          </div>
          <label>
            <span>{tossing ? 'Launch speed' : 'Release height'}</span>
            <select aria-label={tossing ? 'Launch speed' : 'Release height'} value={tossing ? speed : height} onChange={(e) => {
              seek(0);
              const value = Number(e.target.value);
              if (tossing) setSpeed(value);
              else setHeight(value);
            }}>
              {(tossing ? [1, 2, 3, 4] : [1, 2, 10, 50, 100]).map((value) => (
                <option key={value} value={value}>{value} {tossing ? 'm/s' : 'm'}</option>
              ))}
            </select>
          </label>
          <button className="icon" aria-label="Close gravity drop" onClick={close}><X /></button>
        </div>
        <div className="drop-pair">
          {pair.map((world, i) => (
            <Lane
              key={i} world={world} label={i ? 'Right world' : 'Left world'}
              choose={(next) => choose(i, next)} height={scale} sample={samples[i]}
              stops={stops[i]} elapsed={elapsed} seek={seek} seconds={seconds} clockTime={clockTime} heightText={heightText}
            />
          ))}
        </div>
        <div className="drop-controls">
          <div className="drop-time">
            <span>{elapsedText}</span>
            <input
              type="range" min={0} max={1000} step={1}
              aria-label="Elapsed time"
              aria-valuetext={[elapsedText, ...samples.map((s, i) =>
                pair[i].name + ' ' + (s.landed ? 'landed' : heightText(s.height) + (tossing ? ' ' + motion(s, elapsed) : ''))
              )].join(', ')}
              value={Math.round(1000 * elapsed / duration)}
              onPointerDown={() => seek(elapsed)}
              onChange={(e) => seek((Number(e.target.value) / 1000) * duration)}
            />
            <span>{clockTime(duration)}</span>
          </div>
          <div className="drop-buttons">
            <button aria-label={tossing ? 'Reset toss' : 'Reset drop'} className="icon" onClick={() => seek(0)}><RotateCcw /></button>
            <button className="drop-start" onClick={toggle}>
              {playing ? <Pause /> : <Play />}
              {playing ? 'Pause' : finished ? 'Replay' : elapsed > 0 ? 'Resume' : tossing ? 'Toss both' : 'Drop both'}
            </button>
            <button onClick={() => seek(contact)}><SkipForward aria-hidden="true" />First landing</button>
            <button aria-label="¼× Slow motion" aria-pressed={slow} onClick={() => setSlow(!slow)}>
              ¼× <span>Slow motion</span>
            </button>
          </div>
          <p role="status">{message()}</p>
          <small>Vacuum · Constant gravity at mean radius · No rotation · Illustrative terrain</small>
        </div>
      </div>
    </dialog>
  );
}
