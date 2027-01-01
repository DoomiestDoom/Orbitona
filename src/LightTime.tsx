import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight, ArrowRight, Check, ChevronLeft, ChevronRight, CornerDownLeft, Pause, Play, Radio, Send, X,
} from 'lucide-react';
import {
  formatArrivalGap, formatDelay, formatPulseElapsed, lightSeconds, pulseArrivals, pulseAt, pulseRate, signalRoute,
} from './engine/lightTime';
import { solarMap } from './engine/surfaceMaps';
import type { SolarReading } from './types';
import './lightTime.css';

const kmFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

export function LightTimeLink({ km, open, describe }: { km?: number; open: () => void; describe?: boolean }) {
  return (
    <button className="light-link" aria-label={describe ? 'Light travel time' : undefined} onClick={open}>
      <Radio aria-hidden="true" />
      {describe ? (
        <span>Light travel time<small>Send a pulse and step through its arrivals.</small></span>
      ) : km === undefined ? 'Light travel time' : 'Light from Earth'}
      {km !== undefined && <span className="light-delay">{formatDelay(lightSeconds(km))}</span>}
      <ChevronRight aria-hidden="true" />
    </button>
  );
}

export const World = memo(function World({ index }: { index: number }) {
  const map = solarMap(index);
  return (
    <i
      aria-hidden="true"
      className="signal-world"
      data-world={index}
      style={map ? { backgroundImage: 'url(' + map + ')' } : undefined}
    />
  );
});

type Route = NonNullable<ReturnType<typeof signalRoute>>;
type Flight = { route: Route; elapsed: number; playing: boolean };

const names = (bodies: SolarReading[]) => bodies.map((body) => body.name).join(' & ');

function ArrivalSteps({ route, elapsed, seek }: {
  route: Route;
  elapsed: number;
  seek: (time: number) => void;
}) {
  const { previous, current, next } = pulseArrivals(route.targets, lightSeconds(route.target.km), elapsed);
  // The selected destination always receives the signal within the trip.
  const shown = current ?? next ?? previous!;
  const label = names(shown.bodies);
  const detail = current && previous
    ? formatArrivalGap(current.time - previous.time) + ' after ' + names(previous.bodies)
    : formatArrivalGap(shown.time) + ' from launch';
  const caption = (
    <>
      <strong>
        <World index={shown.bodies[0].index} />
        {current ? label + ' reached' : (next ? 'Next arrival · ' : 'Last arrival · ') + label}
      </strong>
      <span>{detail}</span>
    </>
  );
  return (
    <div className="signal-arrivals" role="group" aria-label="Pause at a one-way arrival">
      <button
        aria-label="Previous arrival" aria-disabled={!previous}
        title={previous ? 'Previous arrival · ' + names(previous.bodies) : 'No earlier arrival'}
        onClick={() => { if (previous) seek(previous.time); }}
      ><ChevronLeft aria-hidden="true" /></button>
      <div>
        {/* Announce a stop, never the continuously changing live distances. */}
        <div aria-live="polite" aria-atomic="true">{current && caption}</div>
        {!current && caption}
      </div>
      <button
        aria-label="Next arrival" aria-disabled={!next}
        title={next ? 'Next arrival · ' + names(next.bodies) : 'No later arrival before the echo'}
        onClick={() => { if (next) seek(next.time); }}
      ><ChevronRight aria-hidden="true" /></button>
    </div>
  );
}

function Pulse({ live, sendTo }: { live: Route; sendTo: (to: number) => void }) {
  // Use one snapshot for the diagram and every row, even if the Solar
  // System is playing at a different speed behind the experiment.
  const launch = useRef<HTMLButtonElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const [flight, setFlight] = useState<Flight>();
  const route = flight?.route ?? live;
  const { origin, target, targets } = route;
  const oneWay = lightSeconds(target.km);
  const duration = oneWay * 2;
  const rate = pulseRate(oneWay);
  const elapsed = flight?.elapsed ?? 0;
  const { phase, position, progress, reached } = pulseAt(targets, oneWay, elapsed);
  const finished = phase === 'received';
  const playing = !!flight?.playing && !finished;
  const seek = (time: number) => setFlight({ route, elapsed: time, playing: false });
  const message = !flight ? 'Distance' : {
    out: 'Outbound', reply: 'Instant reply', back: 'Returning', received: 'Echo received',
  }[phase];

  useLayoutEffect(() => {
    if (!playing) return;
    let frame: number;
    let previous = performance.now();
    const tick = (now: number) => {
      const step = Math.max(0, now - previous) * rate / 1000;
      previous = now;
      setFlight((current) => current?.playing
        ? { ...current, elapsed: Math.min(duration, current.elapsed + step) } : current);
      frame = requestAnimationFrame(tick);
    };
    const pauseHidden = () => {
      if (document.hidden) {
        setFlight((current) => current?.playing && current.elapsed < duration
          ? { ...current, playing: false } : current);
      }
    };
    document.addEventListener('visibilitychange', pauseHidden);
    pauseHidden();
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', pauseHidden);
    };
  }, [playing, rate, duration]);

  // A played echo returns to live distances. A deliberate jump to the
  // end stays paused so the arrival marks can be inspected.
  useEffect(() => {
    if (!finished || !flight?.playing) return;
    const timer = window.setTimeout(() => {
      if (document.activeElement === cancel.current) launch.current?.focus();
      setFlight(undefined);
    }, 2400);
    return () => clearTimeout(timer);
  }, [finished, flight?.playing]);

  const arrivals = reached + ' of ' + targets.length + ' reached';
  const elapsedText = formatPulseElapsed(elapsed, duration);
  const step = Math.round(1000 * elapsed / duration);
  // Keep the track still when the elapsed time gains minutes or hours.
  const clockWidth = duration >= 3600 ? 15 : duration >= 1000 ? 11 : duration >= 10 ? 13 : 8;
  return (
    <>
      <div className="signal">
        <div className="signal-route">
          <World index={origin.index} />
          <div className="signal-path">
            <span role="status">{message}</span>
            <div className="signal-beam" aria-hidden="true">
              {flight && <i style={{ left: position * 100 + '%' }} />}
            </div>
            <span>{kmFormat.format(target.km)} km</span>
          </div>
          <World index={target.index} />
        </div>
        <div className="signal-jumps">
          <button onClick={() => seek(oneWay)} title="Pause at the instant reply">
            <span><ArrowRight aria-hidden="true" />One way</span>
            <b>{formatDelay(oneWay)}</b>
          </button>
          <button onClick={() => seek(duration)} title="Pause when the echo returns">
            <span><CornerDownLeft aria-hidden="true" />Round trip</span>
            <b>{formatDelay(duration)}</b>
          </button>
        </div>
        <ArrivalSteps route={route} elapsed={elapsed} seek={seek} />
        <div className="signal-time">
          <span style={{ minWidth: clockWidth + 'ch' }}>{elapsedText}</span>
          <input
            type="range" min={0} max={1000} step={1}
            aria-label="Pulse elapsed time"
            aria-valuetext={[elapsedText, message, arrivals].join(', ')}
            value={step}
            onPointerDown={() => seek(elapsed)}
            onKeyDown={(e) => {
              // An exact arrival can round to the first or last tick. The
              // native slider then won't fire a change at that endpoint.
              if (e.key === 'Home' || (step === 0 && ['ArrowLeft', 'ArrowDown'].includes(e.key))) {
                e.preventDefault();
                seek(0);
              } else if (e.key === 'End' || (step === 1000 && ['ArrowRight', 'ArrowUp'].includes(e.key))) {
                e.preventDefault();
                seek(duration);
              }
            }}
            onChange={(e) => seek(Number(e.target.value) / 1000 * duration)}
          />
        </div>
        <div className="signal-actions">
          <button
            ref={launch}
            className="primary"
            onClick={() => {
              if (playing) seek(elapsed);
              else if (!flight || finished) setFlight({ route: live, elapsed: 0, playing: true });
              else setFlight({ ...flight, playing: true });
            }}
          >
            {playing ? <Pause /> : flight && !finished ? <Play /> : <Send />}
            {playing ? 'Pause pulse' : flight && !finished ? 'Resume pulse' : 'Send pulse'}
            <span>{rate === 1 ? 'Real time' : kmFormat.format(rate) + '×'}</span>
          </button>
          {flight && (
            <button
              ref={cancel}
              className="signal-cancel" aria-label="Cancel pulse" title="Return to live distances"
              onClick={() => {
                launch.current?.focus();
                setFlight(undefined);
              }}
            ><X aria-hidden="true" /></button>
          )}
        </div>
      </div>
      <p className="note">All signals leave together. Distances stay fixed. Use the arrows to pause at each arrival.</p>
      <h3>
        One way from {origin.name === 'Sun' || origin.name === 'Moon' ? 'the ' : ''}{origin.name}
        {flight && <span>{arrivals}</span>}
      </h3>
      <div className="signal-targets" role="group" aria-label="Signal destination">
        {targets.map((body, i) => {
          const arrived = progress[i] === 1;
          const delay = formatDelay(lightSeconds(body.km));
          return (
            <button
              key={body.id}
              aria-pressed={body === target}
              aria-label={body.name + ', ' + delay + (flight ? arrived ? ', reached' : ', in transit' : '')}
              onClick={(e) => {
                const panel = e.currentTarget.closest('.panel-content');
                sendTo(body.index);
                // The new route replaces the pulse. Bring the launch
                // button into reach even when the whole panel scrolls.
                if (panel) {
                  panel.scrollTop = 0;
                  requestAnimationFrame(() => panel.querySelector<HTMLButtonElement>('.primary')?.focus());
                }
              }}
            >
              <World index={body.index} />
              <span className="signal-name">{body.name}</span>
              {arrived && <Check aria-hidden="true" />}
              <span>{delay}</span>
              {flight && <i className="signal-track" aria-hidden="true"><i style={{ width: progress[i] * 100 + '%' }} /></i>}
            </button>
          );
        })}
      </div>
    </>
  );
}

export function LightTime({ bodies, initial }: { bodies: SolarReading[]; initial?: number }) {
  const [pair, select] = useState({ from: 3, to: initial });
  const route = signalRoute(bodies, pair.from, pair.to);
  if (!route) return <p className="note">This view needs two Solar System bodies in different positions.</p>;
  const { origins, origin, targets, target } = route;
  const swap = () => select({ from: target.index, to: origin.index });
  const sendTo = (to: number) => select({ from: origin.index, to });

  return (
    <>
      <div className="signal-endpoints">
        <label>
          Send from
          <select
            value={origin.index}
            onChange={(event) => {
              const from = Number(event.target.value);
              if (from === target.index) swap();
              else select({ from, to: target.index });
            }}
          >
            {origins.map((body) => <option key={body.id} value={body.index}>{body.name}</option>)}
          </select>
        </label>
        <button aria-label="Swap signal endpoints" title="Swap signal endpoints" onClick={swap}>
          <ArrowLeftRight aria-hidden="true" />
        </button>
        <label>
          Send to
          <select value={target.index} onChange={(event) => sendTo(Number(event.target.value))}>
            {targets.map((body) => <option key={body.id} value={body.index}>{body.name}</option>)}
          </select>
        </label>
      </div>
      <Pulse
        key={[origin.id, target.id, ...targets.map((body) => body.id)].join(':')}
        live={route}
        sendTo={sendTo}
      />
    </>
  );
}
