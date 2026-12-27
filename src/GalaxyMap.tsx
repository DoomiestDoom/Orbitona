import { useMemo } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react';
import type { Vector3 } from 'three';
import { galacticOrbit, galacticTurn, GALACTIC_PERIOD_MYR } from './engine/galactic';
import milkyWay from './maps/gaia-milky-way.webp';

// ESA's labelled version spans 40 kpc. Looking from Galactic north, the
// Sun is below the center and moves left. +X points up and +Y left.
const x = (pos: Vector3) => 500 - 25 * pos.y;
const y = (pos: Vector3) => 500 - 25 * pos.x;
const coordinates = (pos: Vector3) => x(pos).toFixed(3) + ',' + y(pos).toFixed(3);
const location = (pos: Vector3) => ({ left: x(pos) / 10 + '%', top: y(pos) / 10 + '%' });
const progress = (time: number) => (100 * time) / GALACTIC_PERIOD_MYR + '%';
type State = ReturnType<typeof galacticOrbit>;
export type OrbitMetric = 'distance' | 'speed' | 'height';

const distance = ({ pos }: State) => pos.length().toFixed(2) + ' kpc';
const speed = ({ vel }: State) => Math.round(vel.length()) + ' km/s';
const rate = (v: number) => (Math.abs(v) < 0.05 ? '<0.1' : Math.abs(v).toFixed(1)) + ' km/s';

function orbitPaths() {
  const { samples, crossings, distanceTurns, speedTurns } = galacticTurn();
  const line = samples.map(({ pos }) => coordinates(pos));
  // All profiles share a linear time axis. Use the same scale for the
  // plotted samples, jump markers and live cursor, including between samples.
  function profile(
    value: (state: State) => number,
    min: number,
    max: number,
    events: { time: number; name: string }[],
    describe: (state: State) => string,
  ) {
    const top = (state: State) => 100 * (max - value(state)) / (max - min);
    const points = samples.map((s) => s.time.toFixed(4) + ',' + top(s).toFixed(3)).join(' ');
    const stops = events.map(({ time, name }) => {
      const state = galacticOrbit(time);
      const label = name + ' · +' + time.toFixed(1) + ' Myr · ' + describe(state);
      return { time, pos: state.pos, top: top(state), name, label };
    });
    return { points, top, stops };
  }
  return {
    start: samples[0].pos,
    line,
    outline: line.join(' '),
    crossings,
    distance: {
      label: 'From center', axis: ['10.4 kpc', '9.2', '8 kpc'],
      jump: 'distance turning point', summary: 'Near / far',
      ...profile(
        ({ pos }) => pos.length(), 8, 10.4,
        distanceTurns.map(({ time, falling }) => ({ time, name: falling ? 'Far point' : 'Near point' })),
        distance,
      ),
    },
    speed: {
      label: 'Orbital speed', axis: ['260 km/s', '230', '200 km/s'],
      jump: 'speed turning point', summary: 'Fast / slow',
      ...profile(
        ({ vel }) => vel.length(), 200, 260,
        speedTurns.map(({ time, falling }) => ({ time, name: falling ? 'Speed peak' : 'Speed low' })),
        speed,
      ),
    },
    height: {
      label: 'Disk height', axis: ['+150 pc', 'Plane', '−150 pc'],
      jump: 'disk crossing', summary: crossings.length + ' crossings',
      ...profile(
        ({ pos }) => 1000 * pos.z, -150, 150,
        crossings.map((time, i) => ({ time, name: 'Disk crossing ' + (i + 1) })),
        ({ vel }) => vel.z > 0 ? 'northbound' : 'southbound',
      ),
    },
  };
}

type Props = {
  time: number;
  playing: boolean;
  toggle: () => void;
  seek: (time: number) => void;
  metric: OrbitMetric;
  select: (metric: OrbitMetric) => void;
};

export function GalaxyMap({ time, playing, toggle, seek, metric, select }: Props) {
  const paths = useMemo(orbitPaths, []);
  const { start, line, outline } = paths;
  const { points, axis, stops, top, jump, summary } = paths[metric];
  const state = galacticOrbit(time);
  const { pos, vel } = state;
  const sample = Math.floor((time / GALACTIC_PERIOD_MYR) * (line.length - 1));
  const index = stops.findIndex((stop) => stop.time === time);
  const previous = stops.filter((stop) => stop.time < time).at(-1);
  const next = stops.find((stop) => stop.time > time);
  // Retain exact crossings when switching curves. Nearby samples can
  // round to zero in whole parsecs, so keep their direction and side.
  const height = paths.crossings.includes(time) ? 0 : pos.z * 1000;
  const plane = (height === 0 ? 'on' : height > 0 ? 'above' : 'below') + ' the disk plane';
  const nearPlane = height !== 0 && Math.abs(height) < 0.5;
  const pc = nearPlane ? '<1 pc' : Math.round(Math.abs(height)) + ' pc';
  const sign = height === 0 ? '' : height > 0 ? '+' : '−';
  const values = {
    distance: distance(state),
    speed: speed(state),
    height: nearPlane ? pc + (height > 0 ? ' N' : ' S') : sign + pc,
  };
  // On both distance and speed, show how fast the distance is changing.
  // At a speed peak the system can still be heading inward.
  const radial = paths.distance.stops.some((s) => s.time === time) ? 0 : pos.dot(vel) / pos.length();
  const motion = metric === 'height'
    ? (vel.z > 0 ? 'North' : 'South') + ' · ' + rate(vel.z)
    : radial === 0 ? 'Radial · 0 km/s' : (radial < 0 ? 'Inward' : 'Outward') + ' · ' + rate(radial);
  const elapsed = time ? '+' + time.toFixed(1) + ' million years' : 'Present day';
  const event = index < 0 ? undefined
    : metric === 'height' ? 'Crossing ' + (index + 1) + '/' + stops.length : stops[index].name;
  const details = metric === 'height'
    ? [pc + ' ' + plane, motion]
    : [values.distance + ' from the center', values.speed + ' orbital speed', motion];
  const reading = [elapsed, ...details, ...(event ? [event] : [])].join(', ');

  return (
    <>
      <div className="galaxy-readings" role="group" aria-label="Galactic orbit graph">
        {(['distance', 'speed', 'height'] as const).map((key) => (
          <button
            key={key}
            aria-label={paths[key].label}
            aria-describedby={'galactic-' + key}
            aria-pressed={metric === key}
            onClick={() => select(key)}
          >
            <small>{paths[key].label}</small>
            <span id={'galactic-' + key}>{values[key]}</span>
            <svg viewBox={`0 0 ${GALACTIC_PERIOD_MYR} 100`} preserveAspectRatio="none" aria-hidden="true">
              <polyline points={paths[key].points} />
              <path d={`M${time} ${paths[key].top(state)}h0`} />
            </svg>
          </button>
        ))}
      </div>
      <div className="galaxy-map" role="group" aria-label="Modeled orbit of the Solar System around the Milky Way">
        <div className="galaxy-disk">
          <img
            src={milkyWay}
            draggable="false"
            alt="ESA Gaia artist’s impression of the Milky Way from above its disk"
          />
          <svg viewBox="0 0 1000 1000" aria-hidden="true">
            <polyline points={outline} className="map-outline" />
            <polyline points={outline} className="map-guide" />
            <polyline
              points={line.slice(0, sample + 1).concat(coordinates(pos)).join(' ')}
              className="map-progress"
            />
          </svg>
          <span className="galaxy-core">
            <i />
            Galactic center
          </span>
          <span className="galaxy-today" style={location(start)}>
            <i />
            {time > 0 ? 'Today' : 'Solar System'}
          </span>
          {stops.map((stop, i) => (
            <button
              key={stop.time}
              className="galaxy-stop"
              style={location(stop.pos)}
              aria-label={stop.label}
              title={stop.label}
              aria-current={index === i ? 'step' : undefined}
              onClick={() => seek(stop.time)}
            />
          ))}
          <span className="galaxy-location" style={location(pos)} />
        </div>
      </div>
      <div className="mw-bottom">
        <div className="mw-scrub surface">
          <div className="galaxy-chart">
            <div aria-hidden="true">
              {axis.map((tick) => <span key={tick}>{tick}</span>)}
            </div>
            <div className="galaxy-profile">
              <svg
                aria-hidden="true"
                viewBox={`0 0 ${GALACTIC_PERIOD_MYR} 100`}
                preserveAspectRatio="none"
              >
                <polyline points={points} />
                <polyline
                  points={points}
                  className="map-progress"
                  style={{ clipPath: 'inset(0 ' + progress(GALACTIC_PERIOD_MYR - time) + ' 0 0)' }}
                />
              </svg>
              {stops.map((stop) => (
                <i key={stop.time} style={{ left: progress(stop.time), top: stop.top + '%' }} />
              ))}
              <div className="galaxy-cursor" style={{ left: progress(time) }}>
                <i style={{ top: top(state) + '%' }} />
              </div>
              <input
                type="range"
                min={0}
                max={GALACTIC_PERIOD_MYR}
                step="any"
                aria-label="Million years from now"
                aria-valuetext={reading}
                value={time}
                onChange={(e) => seek(Number(e.target.value))}
              />
            </div>
          </div>
          <div className="mw-player">
            <button aria-label="Return to present" onClick={() => seek(0)}>
              <RotateCcw />
            </button>
            <button
              className="mw-play"
              aria-label={playing ? 'Pause Galactic orbit' : 'Play Galactic orbit'}
              onClick={toggle}
            >
              {playing ? <Pause /> : <Play />}
            </button>
            <div className="mw-time">
              <output aria-live={playing ? 'off' : 'polite'} aria-label={reading}>
                {time ? (
                  <>+{time.toFixed(1)} <span>million years</span><abbr>Myr</abbr></>
                ) : 'Present day'}
              </output>
              <span>{motion}</span>
            </div>
            <div className="galaxy-jumps" role="group" aria-label={'Jump to a ' + jump}>
              <button
                aria-label={'Previous ' + jump}
                aria-disabled={!previous}
                onClick={() => previous && seek(previous.time)}
              >
                <ChevronLeft />
              </button>
              <span>{event ?? summary}</span>
              <button
                aria-label={'Next ' + jump}
                aria-disabled={!next}
                onClick={() => next && seek(next.time)}
              >
                <ChevronRight />
              </button>
            </div>
          </div>
        </div>
        <small>One turn ≈ {Math.round(GALACTIC_PERIOD_MYR)} Myr · 10 million years per second</small>
      </div>
      <div className="map-credit">Illustration · ESA/Gaia/DPAC, Stefan Payne-Wardenaar</div>
    </>
  );
}
