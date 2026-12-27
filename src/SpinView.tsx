import { useEffect, useLayoutEffect, useState, type RefObject } from 'react';
import { ArrowUpRight, Circle, Pause, Play, RotateCcw } from 'lucide-react';
import { SOLAR_DATA } from './engine/solarData';
import { formatSpinTime } from './engine/solarRotation';
import { formatSpinAngle, formatSpinSpeed, spinPair, spinParallel, spinPose } from './engine/spinComparison';
import type { Disk } from './engine/sizeComparison';
import type { SizeScene } from './engine/sizeScene';

const name = (index: number) => SOLAR_DATA[index].name;
const subject = (index: number) => (index === 0 || index === 9 ? 'the ' : '') + name(index);
const playbackMs = 10000;

function describeLatitude(latitude: number) {
  if (latitude === 0) return 'Equator';
  if (latitude === 90) return 'North pole';
  if (latitude === -90) return 'South pole';
  const angle = Math.abs(latitude);
  return angle + (angle === 1 ? ' degree ' : ' degrees ') + (latitude > 0 ? 'north' : 'south');
}

function SpinAxis({ disk, index, pose, angle, parallel }: {
  disk: Disk;
  index: number;
  pose: ReturnType<typeof spinPose>;
  angle: string;
  parallel: ReturnType<typeof spinParallel>;
}) {
  const { x, y, radius: r } = disk;
  const pole = r * 1.17;
  const tip = Math.min(10, r / 6);
  const dot = Math.min(6, r * 0.09);
  const halfWidth = r * parallel.radius;
  const offset = r * parallel.y;
  return (
    <div className="spin-axis" style={{ left: x, top: y }}>
      <svg
        aria-hidden="true"
        style={{ width: 2 * pole, height: 2 * pole }}
        viewBox={[-pole, -pole, 2 * pole, 2 * pole].join(' ')}
      >
        <path stroke="#cfdaeb" strokeDasharray="3 4" d={'M0 ' + -pole + 'V' + -r * 0.5} />
        <g transform={'rotate(' + pose.tiltDegrees + ')'}>
          {!pose.behind && (
            <path
              transform={'scale(' + pose.marker + ' 1)'}
              d={`M0 ${-r}A${r} ${r} 0 0 1 0 ${r}`}
              fill="none" stroke="currentColor" strokeOpacity=".82" vectorEffect="non-scaling-stroke"
            />
          )}
          <path stroke="currentColor" strokeWidth="2" d={'M0 ' + pole + 'V' + (-pole + tip / 2)} />
          <path fill="currentColor" d={`M0 ${-pole}l${tip * 0.62} ${tip * 1.4}h${-tip * 1.24}Z`} />
          {offset !== 0 && (
            <path stroke="currentColor" opacity=".55" strokeDasharray="2 5" d={'M' + -r + ' 0H' + r} />
          )}
          <line x1={-halfWidth} x2={halfWidth} y1={offset} y2={offset} stroke="currentColor" strokeWidth="1.5" />
          <circle
            r={dot} cx={pose.marker * halfWidth} cy={offset}
            fill={halfWidth > 0 && pose.behind ? 'none' : 'white'}
            stroke="currentColor" strokeWidth="2.5"
          />
        </g>
      </svg>
      <span style={{ top: pole + 1 }}>
        <em>{name(index)}</em> <b>{angle}</b>
      </span>
    </div>
  );
}

export function SpinView({ pair, scene, stage, disks, latitude, setLatitude }: {
  pair: [number, number];
  scene: RefObject<SizeScene | null>;
  stage: RefObject<HTMLDivElement | null>;
  disks?: [Disk, Disk];
  latitude: number;
  setLatitude: (value: number) => void;
}) {
  const [clock, setClock] = useState({ progress: 0, playing: false });
  const { progress, playing } = clock;
  const { first, second, duration } = spinPair(...pair);
  const hours = duration * progress;
  const poses = pair.map((index) => spinPose(index, hours));
  const slowerTotal = spinPose(second, duration).degrees;
  const angles = poses.map((pose, i) => formatSpinAngle(pose.degrees, pair[i] === second ? slowerTotal : 360));
  const parallels = pair.map((index) => spinParallel(index, latitude));
  const speeds = parallels.map((p) => formatSpinSpeed(p.kmh));
  const latitudeText = latitude === 0 ? '0°' : Math.abs(latitude) + (latitude > 0 ? '° N' : '° S');
  const elapsed = formatSpinTime(hours, duration);
  const seek = (value: number) => setClock({ progress: value, playing: false });

  useLayoutEffect(() => {
    const preview = scene.current!;
    preview.spinHours = hours;
    return () => { preview.spinHours = undefined; };
  }, [scene, hours]);

  useEffect(() => {
    if (!playing) return;
    let frame: number;
    let previous = performance.now();
    const tick = (now: number) => {
      const delta = Math.max(0, now - previous) / playbackMs;
      previous = now;
      setClock((state) => {
        if (!state.playing) return state;
        const next = Math.min(1, state.progress + delta);
        return { progress: next, playing: next < 1 };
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
  }, [playing]);

  return (
    <>
      <div className="spin-stage" ref={stage}>
        {disks?.map((disk, i) => (
          <SpinAxis key={pair[i]} disk={disk} index={pair[i]} pose={poses[i]} angle={angles[i]} parallel={parallels[i]} />
        ))}
      </div>
      <div className="spin-caption">
        <div
          className="spin-latitude" role="group" aria-label="Speed from rotation on mean-radius spheres"
          title="The dots move more slowly near the poles because they trace smaller circles. Speeds use each body's mean radius."
        >
          <span>{name(pair[0])}<b>{speeds[0]}</b></span>
          <label>
            Latitude <b>{latitudeText}</b>
            <input
              type="range" min={-90} max={90} step={1} value={latitude} list="spin-latitudes"
              aria-label="Latitude"
              aria-valuetext={[describeLatitude(latitude), ...pair.map((index, i) => name(index) + ' ' + speeds[i])].join(', ')}
              onChange={(e) => setLatitude(Number(e.target.value))}
            />
            <datalist id="spin-latitudes">
              {[-90, -60, 0, 60, 90].map((value) => <option key={value} value={value} />)}
            </datalist>
          </label>
          <span>{name(pair[1])}<b>{speeds[1]}</b></span>
        </div>
        <p aria-live="polite">
          In one turn of {subject(first)}, {subject(second)} spins{' '}
          <strong>{formatSpinAngle(slowerTotal, slowerTotal)}</strong>.
        </p>
        <div className="spin-controls">
          <button
            className="primary"
            onClick={() => setClock({ progress: progress === 1 ? 0 : progress, playing: !playing })}
          >
            {playing ? <Pause /> : <Play />}
            {playing ? 'Pause spin' : progress === 1 ? 'Replay spin' : 'Play spin'}
          </button>
          <input
            type="range" min={0} max={1000} step={1} value={Math.round(progress * 1000)}
            aria-label="Spin time"
            aria-valuetext={[elapsed, ...angles.map((angle, i) => name(pair[i]) + ' ' + angle)].join(', ')}
            onChange={(e) => seek(Number(e.target.value) / 1000)}
          />
          <span style={{ minWidth: formatSpinTime(duration).length + 'ch' }}>{elapsed}</span>
          <button className="icon" onClick={() => seek(0)} aria-label="Reset spin"><RotateCcw /></button>
        </div>
        <small>
          Equal display sizes · Mean radii
          <span><ArrowUpRight aria-hidden="true" />Spin axis</span>
          <span><Circle aria-hidden="true" />Far side</span>
        </small>
      </div>
    </>
  );
}
