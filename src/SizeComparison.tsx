import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeftRight, Search, Circle, Columns2, MoveHorizontal, Rotate3D, Ruler, X } from 'lucide-react';
import { SizeFinder } from './SizeFinder';
import { solarRotationInfo } from './engine/solarRotation';
import {
  compareSizes, formatDiameter, formatPercentGap, formatRatio, initialSizePair, sizeBody, sizeLayout,
} from './engine/sizeComparison';
import { formatSpinPeriod, spinLayout } from './engine/spinComparison';
import { SpinView } from './SpinView';
import type { OrbitalEngine } from './engine/orbitalEngine';
import type { SizeScene } from './engine/sizeScene';
import './sizeComparison.css';

type Pair = [number, number];
const spinHint = 'Spin covers the Sun, eight planets and Earth’s Moon';

function name(index: number, first = false) {
  const article = index === 9 || index === 0 ? first ? 'The ' : 'the ' : '';
  return article + sizeBody(index).name;
}

function Picker({ value, label, spinning, open }: {
  value: number; label: string; spinning: boolean; open: () => void;
}) {
  const spin = spinning && solarRotationInfo(value);
  const body = sizeBody(value);
  return (
    <button
      className="size-picker"
      aria-label={label}
      aria-describedby={'world-' + value + ' measure-' + value}
      aria-haspopup="dialog"
      title={'Choose a body · ' + body.name}
      onClick={open}
    >
      <span><b id={'world-' + value}>{body.name}</b><Search aria-hidden="true" /></span>
      <small id={'measure-' + value}>
        {spin ? <>
          {formatSpinPeriod(value)} per turn
          <span className="axial-tilt">{spin.tiltDegrees.toFixed(2)}° tilt{spin.retrograde && ' · Retrograde'}</span>
        </> : formatDiameter(value)}
      </small>
    </button>
  );
}

export function SizeComparison({
  engine, initial, close,
}: {
  engine: OrbitalEngine;
  initial: number | Pair;
  close: () => void;
}) {
  const [pair, setPair] = useState<Pair>(() => typeof initial === 'number' ? initialSizePair(initial) : initial);
  const [view, setView] = useState<'side' | 'overlay' | 'spin'>('side');
  const [picking, setPicking] = useState<0 | 1>();
  const canSpin = pair.every((index) => sizeBody(index).kind === 'solar');
  const smallWorld = pair.some((index) => 'id' in sizeBody(index));
  const overlay = view === 'overlay';
  const spinning = view === 'spin';
  const [layout, setLayout] = useState<ReturnType<typeof spinLayout>>();
  const [angle, setAngle] = useState(0);
  const [latitude, setLatitude] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const scene = useRef<SizeScene | null>(null);
  const drag = useRef<{ start: number; angle: number } | null>(null);
  const [a, b] = pair;
  const { larger, smaller, diameterRatio, volumeRatio } = compareSizes(a, b);
  const tiny = layout?.disks.some((d) => d.radius < 6);
  const swap = () => setPair([b, a]);
  const choose = (value: number) => {
    if (picking === undefined) return;
    if (pair[1 - picking] === value) swap();
    else setPair(picking === 0 ? [value, b] : [a, value]);
    setPicking(undefined);
  };

  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    scene.current = engine.startSizeComparison();
    return () => {
      engine.endSizeComparison();
      scene.current = null;
      el.close();
    };
  }, [engine]);

  useLayoutEffect(() => {
    const area = stage.current!;
    const container = dialog.current!;
    const position = () => {
      const { left, top, width, height } = area.getBoundingClientRect();
      if (!width || !height) return;
      const frame = spinning ? spinLayout(width, height) : sizeLayout(a, b, width, height, overlay);
      scene.current?.show(pair, frame.disks, left, top);
      setLayout(frame);
    };
    position();
    const observer = new ResizeObserver(position);
    observer.observe(area);
    observer.observe(container);
    // The globes are drawn on the fixed canvas behind the dialog. Keep the
    // overlay aligned if zoom or a short viewport makes the dialog scroll.
    container.addEventListener('scroll', position);
    return () => {
      observer.disconnect();
      container.removeEventListener('scroll', position);
    };
  }, [engine, pair, overlay, spinning]);

  useLayoutEffect(() => {
    if (scene.current) scene.current.angle = angle * Math.PI / 180;
  }, [angle, engine]);

  return (
    <dialog
      ref={dialog}
      className="compare-sizes"
      data-view={view}
      aria-label="Compare sizes & spin"
      onCancel={close}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <div className="size-heading">
        <h1><Ruler aria-hidden="true" />Compare sizes &amp; spin</h1>
        <div className="segments" role="group" aria-label="Comparison view">
          <button aria-pressed={view === 'side'} onClick={() => setView('side')}>
            <Columns2 aria-hidden="true" />Side by side
          </button>
          <button aria-pressed={overlay} onClick={() => setView('overlay')}>
            <Circle aria-hidden="true" />Overlay
          </button>
          <button
            aria-pressed={spinning}
            disabled={!canSpin}
            title={canSpin ? undefined : spinHint}
            onClick={() => setView('spin')}
          >
            <Rotate3D aria-hidden="true" />Spin
          </button>
        </div>
        <button className="icon" onClick={close} aria-label="Close comparison"><X /></button>
      </div>
      <div className="size-pair">
        <Picker value={a} spinning={spinning} label="First body" open={() => setPicking(0)} />
        <button className="icon" aria-label="Swap bodies" onClick={swap}><ArrowLeftRight /></button>
        <Picker value={b} spinning={spinning} label="Second body" open={() => setPicking(1)} />
      </div>
      {spinning ? (
        <SpinView
          key={Math.min(a, b) + '/' + Math.max(a, b)}
          pair={pair} stage={stage} disks={layout?.disks} scene={scene}
          latitude={latitude} setLatitude={setLatitude}
        />
      ) : (
        <>
          <div
            className="size-stage"
            data-vertical={layout?.vertical}
            ref={stage}
            role="slider"
            aria-label="Rotate both bodies"
            aria-valuemin={0}
            aria-valuemax={360}
            aria-valuenow={angle}
            aria-valuetext={angle + ' degrees'}
            tabIndex={0}
            onKeyDown={(event) => {
              const keys: Record<string, number> = {
                ArrowLeft: angle - 15, ArrowDown: angle - 15, ArrowRight: angle + 15, ArrowUp: angle + 15,
                Home: 0, End: 360,
              };
              if (!Object.hasOwn(keys, event.key)) return;
              event.preventDefault();
              const next = keys[event.key];
              setAngle(next === 360 ? next : (next + 360) % 360);
            }}
            onPointerDown={(event) => {
              if (!event.isPrimary || event.button !== 0) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              drag.current = { start: event.clientX, angle };
            }}
            onPointerMove={(event) => {
              if (!event.isPrimary || !drag.current) return;
              const delta = 360 * (event.clientX - drag.current.start) / event.currentTarget.clientWidth;
              setAngle((Math.round(drag.current.angle + delta) % 360 + 360) % 360);
            }}
            onLostPointerCapture={() => { drag.current = null; }}
          >
            {layout?.disks.map(({ x, y, radius }, i) => {
              const diameter = 2 * radius;
              const marker = radius < 6;
              const vertical = layout.vertical;
              return (
                <i
                  key={i}
                  aria-hidden="true"
                  className={marker ? 'size-marker' : overlay ? 'size-outline' : 'size-rule'}
                  style={marker || overlay
                    ? { left: x, top: y, width: marker ? 20 : diameter, height: marker ? 20 : diameter }
                    : vertical
                      ? { left: x - radius - 12, top: y - radius, height: diameter }
                      : { left: x - radius, top: y + radius + 12, width: diameter }}
                />
              );
            })}
          </div>
          <div className="size-caption">
            <p aria-live="polite" aria-atomic="true">
              {diameterRatio === 1 ? <>
                {name(a, true)} and {name(b)} have the <strong>same</strong> catalog diameter and modeled volume.
              </> : diameterRatio < 1.01 ? <>
                {name(larger, true)} is <strong>{formatPercentGap(diameterRatio)}</strong> wider than{' '}
                {name(smaller)} and has <strong>{formatPercentGap(volumeRatio)}</strong> more volume.
              </> : <>
                {name(larger, true)} has <strong>{formatRatio(diameterRatio)}</strong> the diameter and{' '}
                <strong>{formatRatio(volumeRatio)}</strong> the volume of {name(smaller)}.
              </>}
            </p>
            <small>
              <MoveHorizontal aria-hidden="true" /> Drag to turn
              <span>{canSpin ? 'Mean diameters · Rings omitted' :
                smallWorld ? 'Estimated sizes · Shown as spheres' : 'Estimated sizes · Artist’s impressions'}</span>
              {tiny && <span>Dashed circle locates {name(smaller)}</span>}
              {!canSpin && <span>{spinHint}</span>}
            </small>
          </div>
        </>
      )}
      {picking !== undefined && (
        <SizeFinder
          spinning={spinning} reference={pair[1 - picking]} picking={picking}
          select={choose} close={() => setPicking(undefined)}
        />
      )}
    </dialog>
  );
}
