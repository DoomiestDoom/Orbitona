import { memo, useState, useMemo, useRef, useLayoutEffect, useEffect, type ReactNode } from 'react';
import {
  ArrowDownToLine, ArrowLeft, ArrowUpToLine, ChevronDown, Crosshair, Info, Pause, Play, Search, SkipBack, SkipForward, X,
} from 'lucide-react';
import {
  evolutionFor,
  solarAU,
  orbitAt,
  selectedStar,
  stellarCurve,
  type Evolution,
  type EvolutionTarget,
  type EvolvingOrbit,
  type StellarQuantity,
} from './engine/stellarEvolution';
import { stellarAt, type StellarSample } from './engine/stellarTracks';
import { EvolutionScene } from './engine/evolutionScene';
import { eccentricAnomaly } from './engine/exoDynamics';
import { assembleVisit } from './engine/multipleSystems';
import { HOSTS } from './engine/exoplanets';
import { STARS } from './engine/stars';
import { fromStar } from './engine/stellarTravel';
import type { OrbitalEngine } from './engine/orbitalEngine';
import './evolution.css';

const digits = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 4 });
const number = (v: number) => (v > 0 && (v < 0.0001 || v >= 1e6) ? v.toExponential(2) : digits.format(v));
const quantities = {
  luminosity: ['Luminosity', 'L☉'],
  radius: ['Radius', 'R☉'],
  temperature: ['Temperature', 'K'],
  mass: ['Mass', 'M☉'],
};
function reading(sample: StellarSample, quantity: StellarQuantity) {
  const value = quantity === 'temperature'
    ? Math.round(sample.temperature).toLocaleString('en-US')
    : number(sample[quantity]);
  return value + ' ' + quantities[quantity][1];
}
const time = (age: number) =>
  age < 0.001
    ? number(age * 1e6) + ' thousand years'
    : age < 1
      ? number(age * 1000) + ' million years'
      : number(age) + ' billion years';
const tint = (k: number) =>
  k < 3200
    ? '#ff7e54'
    : k < 4700
      ? '#ffa65f'
      : k < 6200
        ? '#ffd097'
        : k < 8000
          ? '#ffeace'
          : k < 12000
            ? '#daebff'
            : '#89c9ff';
const brief: Record<string, string> = {
  'Pre-main sequence':
    'Gravity contracts the young star. Planets may still be forming in the surrounding disk.',
  'Main sequence':
    'Hydrogen fuses into helium in the core. Changes in luminosity affect planets long before their orbits shift appreciably.',
  'Red giant':
    'Hydrogen burns in a shell around the core. The envelope expands and stellar winds carry mass away.',
  'Core helium burning':
    'The core fuses helium into carbon and oxygen. The outer layers can shrink after the red giant peak.',
  'Asymptotic giant':
    'Hydrogen and helium burn in shells around the core. Strong winds widen the orbits of distant planets.',
  'Thermal pulses':
    'Bursts of helium fusion change the star’s brightness and size as its outer layers escape.',
  'Post-AGB': 'The stellar envelope has mostly dispersed. The exposed core heats up as it contracts.',
  'White dwarf': 'The compact remnant radiates stored heat. Over billions of years it cools and fades.',
  Supergiant: 'The core has depleted its hydrogen. The outer layers expand and strong winds carry mass away.',
  'Late burning': 'The core burns heavier elements. The track ends before the final collapse.',
  'Wolf–Rayet': 'Intense winds reveal hot inner layers. The model stops before core collapse.',
};

function Metric({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div>
      <dt>{name}</dt>
      <dd>{children}</dd>
    </div>
  );
}

// Display each ellipse in its own orbital plane. The marker is a preview
// of one revolution, not an orbital phase propagated across billions of years.
function PlanetView({
  model,
  sample,
  planet,
  choose,
  jump,
  angle,
}: {
  model: Evolution;
  sample: StellarSample;
  planet: EvolvingOrbit;
  choose: (p: EvolvingOrbit) => void;
  jump: (age: number) => void;
  angle: number;
}) {
  const orbit = orbitAt(planet, model.reference, sample);
  const before = sample.stage === 'Pre-main sequence' && sample.age < Math.min(0.01, model.reference.age);
  const hasContact = planet.engulfed < planet.limit;
  const engulfed = hasContact && sample.age >= planet.engulfed;
  const atContact = hasContact && sample.age === planet.engulfed;
  const invalid = sample.age >= planet.limit && !engulfed;
  const live = !before && !engulfed && !invalid;
  const radius = sample.radius * solarAU;
  const base = planet.axis * (1 + planet.ecc);
  const extent = orbit.unbound ? orbit.distance : orbit.apo;
  const scale = 106 / Math.max(base * 1.28, live || atContact ? extent : base, radius);
  const a = (orbit.axis ?? 0) * scale,
    b = orbit.unbound ? 0 : a * Math.sqrt(1 - orbit.ecc ** 2);
  const u = orbit.unbound ? 0 : eccentricAnomaly(angle, orbit.ecc);
  const x = orbit.unbound ? orbit.x * scale : a * (Math.cos(u) - orbit.ecc),
    y = orbit.unbound ? orbit.y * scale : b * Math.sin(u);
  const color = tint(sample.temperature);
  const today = !orbit.unbound && Math.abs(orbit.axis / planet.axis - 1) < 0.004;
  let status;
  if (before) status = 'Planet formation is not modeled.';
  else if (atContact) {
    if (orbit.unbound) status = 'The star reaches the escaping planet.';
    else if (orbit.ecc === 0)
      status = planet.assumedCircular
        ? 'The star fills the assumed circular orbit.'
        : 'The star fills the circular orbit.';
    else status = 'The star reaches the nearest point of the orbit.';
  } else if (engulfed) status = 'Orbit reached the star at ' + time(planet.engulfed) + '.';
  else if (invalid) status = 'Possible mass transfer between stars.';
  else if (orbit.unbound) status = 'Unbound after rapid mass loss.';
  else if (orbit.integrated) status = 'Rapid wind · Bound · Eccentricity ' + number(orbit.ecc);
  else if (planet.name === 'Earth' && model.star.name === 'Sun' && sample.age >= 10)
    status = 'Earth’s fate depends on uncertain tides and winds.';
  else if (planet.companion) status = 'Orbit around both stars. Companion held fixed.';
  else if (radius > 0.45 * orbit.peri) status = 'Tides could pull this planet closer.';
  else if (planet.assumedCircular) status = 'Circular orbit assumed.';
  else if (planet.inferredAxis) status = 'Orbit size inferred from period and mass.';
  else status = today ? 'Face-on orbit · Planet marker enlarged' : 'Dashed line shows the reference orbit.';
  const refAxis = planet.axis * scale;
  return (
    <section className="ev-planet">
      <div className="ev-orbit">
        <svg viewBox="-122 -122 244 244" role="img" aria-label={'Orbit of ' + planet.name + '. ' + status}>
          <defs>
            <radialGradient id="ev-surface" cx=".4" cy=".4" r=".62">
              <stop stopColor="#fff4d2" />
              <stop offset=".79" stopColor={color} />
              <stop offset="1" stopColor={color} stopOpacity=".7" />
            </radialGradient>
            <radialGradient id="ev-light">
              <stop stopColor={color} stopOpacity=".55" />
              <stop offset="1" stopColor={color} stopOpacity="0" />
            </radialGradient>
          </defs>
          {live &&
            model.planets.map((p) => {
              if (
                p === planet ||
                sample.age >= Math.min(p.limit, p.engulfed) ||
                !!p.companion !== !!planet.companion
              )
                return null;
              const other = orbitAt(p, model.reference, sample);
              if (other.unbound || other.apo * scale > 115) return null;
              const r = other.axis * scale;
              return (
                <ellipse
                  key={p.name}
                  cx={-r * other.ecc}
                  rx={r}
                  ry={r * Math.sqrt(1 - other.ecc ** 2)}
                  fill="none"
                  stroke="#cde2ff"
                  strokeWidth=".5"
                  opacity=".24"
                />
              );
            })}
          {!planet.companion && (
            <>
              <circle r={Math.min(120, Math.max(20, radius * scale * 1.5))} fill="url(#ev-light)" />
              <circle r={atContact ? radius * scale : Math.max(2.6, radius * scale)} fill="url(#ev-surface)" />
            </>
          )}
          {planet.companion && <path d="M-4 0H4M0 -4V4" stroke={color} />}
          {!before && !invalid && !atContact && (!today || engulfed) && (
            <ellipse
              cx={-refAxis * planet.ecc}
              rx={refAxis}
              ry={refAxis * Math.sqrt(1 - planet.ecc ** 2)}
              stroke="#b3bed3"
              strokeDasharray="3 3"
              strokeWidth=".8"
              opacity=".8"
              fill="none"
            />
          )}
          {(live || atContact) && !orbit.unbound && (
            <ellipse
              cx={-a * orbit.ecc}
              rx={a}
              ry={b}
              fill="none"
              stroke="#9adbf9"
              strokeWidth={atContact && orbit.ecc === 0 ? 3 : 1.05}
            />
          )}
          {atContact && orbit.ecc > 0 && (
            // The preview clock doesn't predict the planet's phase. Mark
            // the point of tangency instead of placing a planet there.
            <g transform={`translate(${orbit.unbound ? x : orbit.peri * scale} ${orbit.unbound ? y : 0})`}>
              <circle r="7" fill="none" stroke="#171421" strokeWidth="4" />
              <circle r="7" fill="none" stroke="#ffcf95" strokeWidth="2" />
              <path d="M-12 0H-4M4 0H12M0 -12V-4M0 4V12" stroke="#fff" strokeWidth="1.5" />
            </g>
          )}
          {live && (
            <>
              <circle cx={x} cy={y} r="7" fill="#84d8ff" opacity=".19" />
              <circle cx={x} cy={y} r="3.4" stroke="#9adbf9" strokeWidth=".7" fill="#dcf4ff" />
            </>
          )}
        </svg>
      </div>
      <div className="ev-readout">
        <label className="ev-choice">
          <select
            aria-label="Planet orbit"
            value={planet.name}
            onChange={(e) => choose(model.planets.find((p) => p.name === e.target.value)!)}
          >
            {model.planets.map((p) => (
              <option key={p.name} value={p.name}>
                {p.name}
              </option>
            ))}
          </select>
          <ChevronDown />
        </label>
        {atContact ? (
          <dl>
            <Metric name="Stellar radius">{number(radius)} AU</Metric>
            {orbit.unbound ? (
              <Metric name="Separation">{number(orbit.distance)} AU</Metric>
            ) : (
              <>
                <Metric name="Nearest point">{number(orbit.peri)} AU</Metric>
                <Metric name="Farthest point">{number(orbit.apo)} AU</Metric>
              </>
            )}
            <Metric name="Eccentricity">{number(orbit.ecc)}</Metric>
          </dl>
        ) : live ? (
          <dl>
            {orbit.unbound ? (
              <>
                <Metric name="Separation">{number(orbit.distance)} AU</Metric>
                <Metric name="Eccentricity">{number(orbit.ecc)}</Metric>
              </>
            ) : (
              <>
                <Metric name="Semimajor axis">{number(orbit.axis)} AU</Metric>
                <Metric name="Orbital period">
                  {orbit.period >= 730.5
                    ? number(orbit.period / 365.25) + ' yr'
                    : number(orbit.period) + ' d'}
                </Metric>
              </>
            )}
            <Metric name="Starlight">
              {orbit.flux === null ? 'Unknown' : number(orbit.flux) + ' × Earth'}
            </Metric>
            {orbit.flux !== null && (
              <Metric name="Equilibrium">{number(278.3 * orbit.flux ** 0.25)} K</Metric>
            )}
          </dl>
        ) : (
          <strong>{before ? 'Early disk' : engulfed ? 'Engulfed in model' : 'Forecast ends'}</strong>
        )}
        <div className="ev-caption">
          <p id="ev-orbit-status">{status}</p>
          {hasContact && (
            <button
              className="ev-contact"
              title={'Jump to contact at age ' + time(planet.engulfed)}
              aria-label={'Orbit contact for ' + planet.name + ' at age ' + time(planet.engulfed)}
              aria-current={atContact ? 'true' : undefined}
              aria-describedby={atContact ? 'ev-orbit-status' : undefined}
              onClick={() => jump(planet.engulfed)}
            >
              <Crosshair aria-hidden="true" /> Orbit contact
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

function ModelNotes({ model, close }: { model: Evolution; close: () => void }) {
  const modal = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const node = modal.current!;
    node.showModal();
    return () => node.close();
  }, []);
  const s = model.star;
  return (
    <dialog
      ref={modal}
      className="ev-notes"
      aria-label="About stellar evolution"
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div>
        <div className="ev-row">
          <h2>{s.name}</h2>
          <button aria-label="Close model notes" onClick={close}>
            <X />
          </button>
        </div>
        <h3>Reference star</h3>
        <p>
          {number(s.mass)} solar masses · {s.massSource}
          {s.estimatedMass ? ' (estimated)' : ''}
        </p>
        {s.ageGyr != null && (
          <p>
            Age {time(s.ageGyr)}
            {s.agePlusGyr != null && s.ageMinusGyr != null
              ? ' (+' + number(s.agePlusGyr) + ' / −' + number(Math.abs(s.ageMinusGyr)) + ' Gyr)'
              : ''}{' '}
            · {s.ageSource}
          </p>
        )}
        {!model.ageKnown && (
          <p>
            Age is unknown or inconsistent with this track. The reference is a model comparison at{' '}
            {time(model.reference.age)}.
          </p>
        )}
        {!!model.mismatch && (
          <p>
            The model differs substantially from the catalog
            {s.radius ? ' radius of ' + number(s.radius) + ' R☉' : ''}
            {s.radius && s.temperature ? ' or' : ''}
            {s.temperature ? ' temperature of ' + number(s.temperature) + ' K' : ''}. Treat this as an
            illustrative track.
          </p>
        )}
        <p>
          {model.track.source} · {number(model.track.initialMass)} initial solar masses. A single star with
          solar composition approximates this object. Metallicity, rotation and interactions can change the
          outcome. The track stops at {time(model.track.points.at(-1)!.age)}.
        </p>
        <h3>Reading the timeline</h3>
        <p>
          Choose luminosity, radius, temperature or mass above the curve. Each graph uses its own logarithmic
          scale. Min and Max pause at the first age that reaches each extreme in this model. The line color
          always follows temperature, from orange for cooler stars to blue for hotter ones.
        </p>
        <p>
          Time stretches to reveal short phases. The dashed white line marks the reference age. The portrait
          exaggerates changes in small stars for visibility. The orbit plot uses a common distance scale
          with enlarged markers for small bodies.
        </p>
        <p>
          In solar units, M☉ is mass, R☉ is radius and L☉ is total light output. One Gyr is a billion years.
        </p>
        <h3>Planetary response</h3>
        <p>
          Slow, uniform mass loss expands orbits while preserving eccentricity. During rapid mass loss we
          integrate each affected planet’s motion with the changing stellar gravity. It can stay bound on a
          different ellipse or escape. The outcome depends on the assumed orbital phase and wind history.
          Bound orbits are drawn face-on with an illustrative marker on a separate playback clock.
        </p>
        <p>
          Starlight is the orbit-averaged flux relative to Earth, or the current flux for an unbound planet.
          Equilibrium temperature assumes full heat redistribution, zero reflectivity and no atmosphere. It
          does not predict surface conditions.
        </p>
        <p>
          Orbit contact pauses when the model first shows the stellar surface reaching the orbit’s nearest
          point. The crosshair marks where they touch. For a circular orbit, the whole ring touches at
          once. The planet’s position at that age is unknown.
          The orbit stays engulfed even if the star shrinks. Tides, drag, planet
          formation, migration and gravitational scattering are omitted. In particular, Earth’s survival is
          uncertain.
        </p>
        {model.component && (
          <p>
            Only this component evolves. Companion properties stay fixed. For orbits around both stars, light
            and gravity are combined at the center. Possible mass transfer ends the orbital forecast.
          </p>
        )}
        <a
          href={model.track.source === 'MIST' ? 'https://mist.science/' : 'https://arxiv.org/abs/1503.04107'}
          target="_blank"
          rel="noreferrer"
        >
          Stellar tracks · {model.track.source} ↗
        </a>
      </div>
    </dialog>
  );
}

// Keep the moving dot and the static SVG on the same vertical scale.
const curveY = (height: number) => 88 - 76 * height;
const HistoryCurve = memo(function HistoryCurve({
  model,
  height,
}: {
  model: Evolution;
  height: (sample: StellarSample) => number;
}) {
  const { timeline, track, reference } = model;
  const d = track.points
    .map((p, i) => (i ? 'L' : 'M') + (1000 * timeline.u[i]).toFixed(3) + ' ' + curveY(height(p)).toFixed(3))
    .join('');
  return (
    <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="ev-spectrum" gradientUnits="userSpaceOnUse" x2="1000">
          {track.points.map((s, i) => (
            <stop key={i} offset={timeline.u[i]} stopColor={tint(s.temperature)} />
          ))}
        </linearGradient>
      </defs>
      {timeline.starts.map((i) => (
        <path
          key={i}
          d={'M' + timeline.u[i] * 1000 + ' 0v100'}
          stroke="#8da5c8"
          opacity=".25"
          strokeDasharray="2 4"
        />
      ))}
      <path d={d + 'V100H0Z'} fill="url(#ev-spectrum)" opacity=".14" />
      <path
        d={d}
        stroke="url(#ev-spectrum)"
        strokeWidth="1.7"
        vectorEffect="non-scaling-stroke"
        fill="none"
      />
      <path
        d={'M' + timeline.position(reference.age) * 1000 + ' 0v100'}
        stroke="#fff"
        opacity=".55"
        strokeDasharray="3 3"
      />
    </svg>
  );
});
type CurveChoice = {
  quantity: StellarQuantity;
  setQuantity: (quantity: StellarQuantity) => void;
};

function HistoryPlot({
  model, sample, jump, quantity, setQuantity,
}: CurveChoice & { model: Evolution; sample: StellarSample; jump: (age: number) => void }) {
  const { timeline, track } = model;
  const { low, high, height } = useMemo(() => stellarCurve(track, quantity), [track, quantity]);
  const pos = timeline.position(sample.age);
  const [name] = quantities[quantity];
  const current = reading(sample, quantity);
  const extreme = (point: StellarSample, min: boolean) => {
    const value = reading(point, quantity);
    const label = (min ? 'Minimum ' : 'Maximum ') + quantity + ', ' + value;
    return (
      <button
        aria-label={label + ', ' + point.stage + ', ' + time(point.age)}
        aria-current={point.age === sample.age ? 'true' : undefined}
        title={'Jump to ' + point.stage + ' at ' + time(point.age)}
        onClick={() => jump(point.age)}
      >
        <span>
          {min ? <ArrowDownToLine aria-hidden="true" /> : <ArrowUpToLine aria-hidden="true" />}
          {min ? 'Min' : 'Max'}
        </span>
        <b>{value}</b>
      </button>
    );
  };
  return (
    <>
      <div className="ev-curve-controls">
        <div className="ev-quantity">
          <label className="ev-choice">
            <select
              aria-label="Graph quantity"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value as StellarQuantity)}
            >
              {Object.entries(quantities).map(([key, [label]]) => (
                <option key={key} value={key}>{label}</option>
              ))}
            </select>
            <ChevronDown />
          </label>
          <b>{current}</b>
        </div>
        {low === high ? (
          <span>Constant in this model</span>
        ) : (
          <>
            <span className="ev-log">Log scale</span>
            {extreme(low, true)}
            {extreme(high, false)}
          </>
        )}
      </div>
      <div className="ev-track">
        <HistoryCurve model={model} height={height} />
        <div className="ev-cursor" style={{ left: pos * 100 + '%' }}>
          <i style={{ top: curveY(height(sample)) + '%' }} />
        </div>
        <input
          aria-label="Stellar age"
          aria-description="Time stretches brief stages. The curve uses a logarithmic scale."
          aria-valuetext={time(sample.age) + ', ' + sample.stage + ', ' + name + ' ' + current}
          type="range"
          min="0"
          max="1"
          step="0.0001"
          value={pos}
          onChange={(e) => jump(timeline.ageAt(+e.target.value))}
        />
      </div>
    </>
  );
}

type Props = {
  engine: OrbitalEngine;
  initial: EvolutionTarget;
  live?: (age: number) => void;
  finding: boolean;
  openFinder: () => void;
  close: () => void;
};
const objectName = (target: EvolutionTarget) =>
  selectedStar(target)?.name ?? target.system?.host.name ?? 'Sun';
function examples(initial: EvolutionTarget) {
  const options = new Map<string, EvolutionTarget>();
  options.set(objectName(initial), initial);
  for (const star of initial.system?.hierarchy?.data.stars ?? []) {
    if (!options.has(star.name)) options.set(star.name, { system: initial.system, focus: star.name });
  }
  if (!options.has('Sun')) options.set('Sun', {});
  for (const label of ['Proxima Centauri', 'TRAPPIST-1', 'Kepler-16', 'Kepler-186', 'Sirius', 'Betelgeuse']) {
    const star = STARS.find((s) => s.name === label);
    const host = HOSTS.find((h) => h.name === label) ?? (star ? fromStar(star).host : null);
    if (!host) continue;
    const option = { system: assembleVisit(host), focus: label };
    const name = objectName(option);
    if (!options.has(name)) options.set(name, option);
  }
  return options;
}

export function StellarEvolution({ engine, initial, close, openFinder, finding, live }: Props) {
  const options = useMemo(() => examples(initial), [initial]);
  const [target, select] = useState(initial);
  const [quantity, setQuantity] = useState<StellarQuantity>('luminosity');
  const model = useMemo(() => evolutionFor(target), [target]);
  const [notes, show] = useState(false);
  const name = objectName(target);
  useEffect(() => {
    if (finding || notes) return;
    const keys = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  }, [finding, notes, close]);
  return (
    <section className="evolution" aria-label="Stellar evolution">
      <div className="ev-head">
        <button className="ev-back" aria-label="Exit stellar evolution" onClick={close}>
          <ArrowLeft />
          <span>Stellar evolution</span>
        </button>
        <label className="ev-choice">
          <select
            value={name}
            aria-label="Choose example star"
            onChange={(e) => select(options.get(e.target.value)!)}
          >
            {Array.from(options.keys(), (n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
          <ChevronDown />
        </label>
        <div className="ev-actions">
          {model && (
            <button onClick={() => show(true)} aria-label="About stellar evolution" title="About the model">
              <Info />
              <span>Model</span>
            </button>
          )}
          <button onClick={openFinder} aria-label="Search objects" title="Search objects (/)">
            <Search />
          </button>
        </div>
      </div>
      {model ? (
        <EvolutionPlayback
          key={name}
          engine={engine}
          model={model}
          target={target}
          quantity={quantity}
          setQuantity={setQuantity}
          live={target.system ? undefined : live}
          blocked={notes || finding}
        />
      ) : (
        <div className="ev-unavailable">
          <h2>No reliable track for {name}</h2>
          <p>
            This star lacks a usable mass estimate or falls outside the single-star models. Choose another
            star above.
          </p>
          <button onClick={() => select(options.get('Sun')!)}>View the Sun</button>
        </div>
      )}
      {model && notes && <ModelNotes model={model} close={() => show(false)} />}
    </section>
  );
}

function EvolutionPlayback({
  engine,
  model,
  target,
  live,
  blocked,
  quantity,
  setQuantity,
}: CurveChoice & {
  engine: OrbitalEngine;
  model: Evolution;
  target: EvolutionTarget;
  live?: Props['live'];
  blocked: boolean;
}) {
  const { track, reference, timeline, peak, star } = model;
  const end = track.points.at(-1)!;
  const initialAge =
    reference.age + (model.ageKnown && (target.days ?? 0) > 365.25e4 ? target.days! / 365.25e9 : 0);
  const [age, seek] = useState(Math.min(end.age, initialAge));
  const [playing, play] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [planet, choose] = useState(model.selected);
  const [angle, turn] = useState(-0.94);
  const [edit, setEdit] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  const scene = useRef<EvolutionScene | null>(null);
  const sample = useMemo(() => stellarAt(track, age), [age, track]);
  const jump = (age: number) => {
    play(false);
    setEdit(false);
    seek(age);
  };
  const toggle = () => {
    if (!playing && document.hidden) return;
    if (age >= end.age) seek(track.points[0].age);
    play(!playing);
  };
  useLayoutEffect(() => {
    const portrait = new EvolutionScene(frame.current!, star.name, sample);
    scene.current = portrait;
    engine.setEvolution(portrait);
    return () => {
      engine.setEvolution();
      portrait.dispose();
      scene.current = null;
    };
  }, [engine, model]);
  useLayoutEffect(() => {
    scene.current?.show(sample);
  }, [sample]);
  useEffect(() => {
    if (blocked || edit) return;
    const keys = (e: KeyboardEvent) => {
      if (e.key === ' ' && (e.target === document.body || e.target === frame.current)) {
        e.preventDefault();
        toggle();
      }
    };
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  }, [blocked, edit, playing, age]);
  // A separate preview clock makes orbital slowing visible without
  // aliasing billions of revolutions into arbitrary jumps between frames.
  const position = useRef(age);
  position.current = age;
  useLayoutEffect(() => {
    if (!playing) return;
    if (document.hidden) return play(false);
    let id: number | undefined;
    let previous = performance.now();
    const cancelFrame = () => {
      if (id !== undefined) cancelAnimationFrame(id);
      id = undefined;
    };
    const pauseHidden = () => {
      if (document.hidden) {
        cancelFrame();
        play(false);
      }
    };
    const step = (now: number) => {
      id = undefined;
      if (document.hidden) return play(false);
      const dt = Math.min(0.15, (now - previous) / 1000);
      if (dt >= 0.03) {
        previous = now;
        const value = Math.min(1, timeline.position(position.current) + (dt * speed) / 72);
        const next = timeline.ageAt(value);
        position.current = next;
        seek(next);
        if (planet) {
          const period = orbitAt(planet, reference, stellarAt(track, next)).period;
          if (period) turn((a) => a + (dt * ((2 * Math.PI) / 9) * planet.period) / period);
        }
        if (value >= 1) {
          play(false);
          return;
        }
      }
      id = requestAnimationFrame(step);
    };
    // Notes and search suspend frames, but hiding the tab still pauses playback.
    document.addEventListener('visibilitychange', pauseHidden);
    if (!blocked) id = requestAnimationFrame(step);
    return () => {
      cancelFrame();
      document.removeEventListener('visibilitychange', pauseHidden);
    };
  }, [model, blocked, playing, speed, planet]);
  const stages = timeline.starts.map((i) => track.points[i]);
  const prev = stages.filter((s) => s.age < age).at(-1);
  const next = stages.find((s) => s.age > age) ?? end;
  const delta = age - reference.age;
  const atRef = Math.abs(delta) < 1e-11;
  const refLabel = model.ageKnown ? 'Today' : 'Reference';
  const atLimit = initialAge > end.age && age === end.age;
  const phase = sample.stage;
  const note = atLimit
    ? 'Requested date exceeds this track. Showing its last model.'
    : atRef && model.mismatch
      ? 'This track differs from the measured star. Open Model to compare the catalog values.'
      : age === end.age
        ? 'End of the available stellar track.'
        : age >= model.interaction
          ? 'Possible binary mass transfer. Only the isolated star is shown.'
          : brief[phase];
  return (
    <>
      <div className={'ev-content' + (planet ? '' : ' ev-solo')}>
        <section className="ev-star">
          <div className="ev-disc" ref={frame} aria-hidden="true" />
          <div className="ev-profile">
            <h2 style={{ color: tint(sample.temperature) }}>{phase}</h2>
            <dl>
              <Metric name="Temperature">{reading(sample, 'temperature')}</Metric>
              <Metric name="Radius">{reading(sample, 'radius')}</Metric>
              <Metric name="Mass">{reading(sample, 'mass')}</Metric>
              <Metric name="Luminosity">{reading(sample, 'luminosity')}</Metric>
            </dl>
          </div>
        </section>
        {planet ? (
          <PlanetView angle={angle} sample={sample} model={model} planet={planet} choose={choose} jump={jump} />
        ) : (
          <div className="ev-no-planets">
            {target.system?.host.planets.length
              ? 'No usable orbit around this component.'
              : 'No planets linked to this star.'}
          </div>
        )}
      </div>
      <div className="ev-timeline">
        <div className="ev-story">{note}</div>
        <div className="ev-row ev-toolbar">
          <div className="ev-player">
            <button aria-label="Previous stage" disabled={!prev} onClick={() => prev && jump(prev.age)}>
              <SkipBack />
            </button>
            <button
              className="ev-play"
              aria-label={playing ? 'Pause evolution' : 'Play evolution'}
              onClick={toggle}
            >
              {playing ? <Pause /> : <Play />}
            </button>
            <button aria-label="Next stage" disabled={age >= end.age} onClick={() => jump(next.age)}>
              <SkipForward />
            </button>
            <label className="ev-choice">
              <select aria-label="Evolution speed" value={speed} onChange={(e) => setSpeed(+e.target.value)}>
                {[0.25, 0.5, 1, 2, 4].map((v) => (
                  <option key={v} value={v}>
                    {v}×
                  </option>
                ))}
              </select>
              <ChevronDown />
            </label>
          </div>
          <div className="ev-time">
            {edit ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  jump(Number(new FormData(e.currentTarget).get('age')));
                  setEdit(false);
                }}
              >
                <input
                  aria-label="Age in billions of years"
                  name="age"
                  autoFocus
                  type="number"
                  required
                  min={track.points[0].age}
                  max={end.age}
                  step="any"
                  defaultValue={age}
                  onFocus={(e) => e.target.select()}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      e.stopPropagation();
                      setEdit(false);
                    }
                  }}
                />
                <button type="submit">Go</button>
                <button type="button" aria-label="Cancel age edit" onClick={() => setEdit(false)}>
                  <X />
                </button>
              </form>
            ) : (
              <button
                title="Enter stellar age in billions of years"
                aria-label="Set stellar age"
                onClick={() => {
                  play(false);
                  setEdit(true);
                }}
              >
                Age {time(age)}
              </button>
            )}
            <small>
              {edit
                ? 'Billions of years (Gyr)'
                : atRef
                  ? model.ageKnown
                    ? 'Present age'
                    : 'Model reference · Age uncertain'
                  : (delta > 0 ? '+' : '−') +
                    time(Math.abs(delta)) +
                    ' from ' +
                    (model.ageKnown ? 'today' : 'reference')}
            </small>
          </div>
          <div className="ev-jumps">
            <button aria-pressed={atRef} onClick={() => jump(reference.age)}>
              {refLabel}
            </button>
            <button onClick={() => jump(peak.age)}>Peak radius</button>
            <label className="ev-choice">
              <select aria-label="Jump to stage" value="" onChange={(e) => jump(+e.target.value)}>
                <option value="" disabled>
                  Stages
                </option>
                {stages.map((s) => (
                  <option key={s.age} value={s.age}>
                    {s.stage}
                  </option>
                ))}
                <option value={end.age}>End of track</option>
              </select>
              <ChevronDown />
            </label>
          </div>
        </div>
        <HistoryPlot model={model} sample={sample} jump={jump} quantity={quantity} setQuantity={setQuantity} />
        <div className="ev-legend">
          <button onClick={() => jump(track.points[0].age)}>Start</button>
          {live && age >= reference.age ? (
            <button className="ev-live" onClick={() => live(age)}>
              View in simulation ↗
            </button>
          ) : (
            <span>
              {track.source} · {star.estimatedMass ? 'Est. mass · ' : ''}Variable time scale
            </span>
          )}
          <button onClick={() => jump(end.age)}>{number(end.age)} Gyr</button>
        </div>
      </div>
    </>
  );
}
