import { type ReactNode, useState } from 'react';
import './controlPanels.css';
import {
  Atom,
  Check,
  CircleDot,
  Disc3,
  Flame,
  Focus,
  Gauge,
  History,
  Infinity as InfinityIcon,
  Magnet,
  MousePointer2,
  Navigation,
  Orbit,
  Pause,
  Play,
  Rocket,
  Sparkles,
  Telescope,
  Sun,
  Trash2,
  X,
  type LucideIcon,
} from 'lucide-react';
import type {
  BodyClass,
  EngineSettings,
  EngineStats,
  ScenePresetId,
  SelectedBodyInfo,
  CatalogGroup,
  ToolId,
} from './types';
import { KM_PER_UNIT, MASS_KG, UNITS_PER_AU } from './engine/solar';
import { SpeedControls, solarPeriod, solarSpeed } from './SpeedControls';
import { RewindHistory } from './RewindHistory';
import { idleDelaySeconds } from './useIdleControls';
import { formatSpinTime, solarRotationInfo } from './engine/solarRotation';
import { BODY_SPECS, calendar, type OrbitalEngine } from './engine/orbitalEngine';
import {
  readSharedSnapshot,
  deleteSnapshot,
  listSaves,
  loadSnapshot,
  saveSnapshot,
  type Checkpoint,
} from './engine/snapshots';

export const scenes: { id: ScenePresetId; title: string; description: string; icon: LucideIcon }[] = [
  { id: 'solar', title: 'Solar System', description: 'Planetary orbits from JPL data', icon: Sun },
  { id: 'orrery', title: 'Orrery', description: 'Illustrative sizes and spacing', icon: Orbit },
  { id: 'binary', title: 'Binary Stars', description: 'Two stars orbit a shared center', icon: Atom },
  { id: 'blackhole', title: 'Black Hole', description: 'A spinning disk of matter', icon: CircleDot },
  {
    id: 'figure8',
    title: 'Figure Eight',
    description: 'Three stars trace a single loop',
    icon: InfinityIcon,
  },
  { id: 'trojans', title: 'Trojans', description: 'Asteroids lead and follow a giant', icon: Orbit },
  {
    id: 'galaxy',
    title: 'Galaxy Collision',
    description: 'Try Origins to trace each disk’s tidal tails',
    icon: Sparkles,
  },
  {
    id: 'challenge',
    title: 'Orbit Challenge',
    description: 'Tap beside the Sun. The dial times your latest planet’s first 360° turn',
    icon: Rocket,
  },
];

export const tools: { id: ToolId; title: string; shortcut: string; hint: string; icon: LucideIcon }[] = [
  {
    id: 'focus',
    title: 'Explore',
    shortcut: '3',
    hint: 'Drag to rotate. Pinch or scroll to zoom. Select a body to follow it. Try the Moon, pause and tap Speed. Compare Prograde and Brake with the dashed orbit. Tap one to change speed, then Rewind to undo.',
    icon: MousePointer2,
  },
  {
    id: 'launch',
    title: 'Slingshot',
    shortcut: '1',
    hint: 'Hold to see launch speeds. Drag to aim or tap for a circular orbit.',
    icon: Navigation,
  },
  {
    id: 'orbit',
    title: 'Orbit drop',
    shortcut: '2',
    hint: 'Hold beside the Sun in Orbit Challenge. Drag outward to see a slower, longer orbit. Arrows show the direction. Tap Prograde before dragging or hold Shift to reverse. Release to place the body.',
    icon: Orbit,
  },
  {
    id: 'well',
    title: 'Gravity well',
    shortcut: '4',
    hint: 'Pause and hold in space to preview the pull. The ring marks the body with the largest added acceleration. Tap Attract before dragging or hold Shift to repel. Hold during playback to apply the force.',
    icon: Magnet,
  },
  {
    id: 'belt',
    title: 'Asteroid belt',
    shortcut: '5',
    hint: 'Drag outward from the Sun. Dots mark where the asteroids will start. Arrows show their direction. Tap Prograde before dragging or hold Shift to reverse. Release to form the belt.',
    icon: Disc3,
  },
  { id: 'nova', title: 'Supernova', shortcut: '6', hint: 'Select a body to detonate it.', icon: Flame },
];

type Patch = (patch: Partial<EngineSettings>) => void;
type Options = { settings: EngineSettings; change: Patch };
type ActionProps = { engine: OrbitalEngine; close: () => void; notify: (msg: string) => void };

export function Panel({
  title,
  close,
  children,
  action,
  side = 'right',
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  action?: ReactNode;
  side?: string;
}) {
  return (
    <section aria-label={title} className={'panel surface ' + side}>
      <div className="panel-head">
        <h2>{title}</h2>
        {action}
        <button className="icon" aria-label="Close panel" onClick={close}>
          <X />
        </button>
      </div>
      <div className="panel-content">{children}</div>
    </section>
  );
}

function Toggle({ label, value, toggle }: { label: string; value: boolean; toggle: () => void }) {
  return (
    <button className="option" role="switch" aria-checked={value} onClick={toggle}>
      {label}
      <span className="switch" />
    </button>
  );
}

function Slider({
  label,
  value,
  min,
  max,
  step,
  update,
  unit = '',
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  update: (v: number) => void;
  unit?: string;
}) {
  return (
    <label className="slider">
      <span>
        {label}
        <output>
          {value}
          {unit}
        </output>
      </span>
      <input
        type="range"
        aria-label={label}
        aria-valuetext={unit ? value + unit : undefined}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => update(+e.target.value)}
      />
    </label>
  );
}

function ControlPanel({ title, close, sections }: {
  title: string;
  close: () => void;
  sections: Record<string, ReactNode>;
}) {
  const labels = Object.keys(sections);
  const [active, select] = useState(labels[0]);
  return (
    <Panel title={title} side="control-panel" close={close}>
      <div className="segments control-sections" role="group" aria-label={title + ' sections'}>
        {labels.map((label) => (
          <button key={label} aria-pressed={label === active} onClick={() => select(label)}>
            {label}
          </button>
        ))}
      </div>
      <div key={active} className="control-options">
        {sections[active]}
      </div>
    </Panel>
  );
}

export function ViewOptions({
  settings: s, change, engine, close, openCatalog, openStars, solarView,
}: Options & Pick<ActionProps, 'engine' | 'close'> & {
  solarView?: EngineStats['solarView'];
  openCatalog: () => void;
  openStars: () => void;
}) {
  const [sky, setSky] = useState(engine.skyMode);
  const names = (
    <Toggle label="Body names" value={s.showLabels} toggle={() => change({ showLabels: !s.showLabels })} />
  );
  const layers = (
    <>
      {!solarView && names}
      <Toggle
        label="Orbital paths"
        value={s.showOrbits}
        toggle={() => change({ showOrbits: !s.showOrbits })}
      />
      <Toggle
        label="Motion trails"
        value={s.showTrails}
        toggle={() => change({ showTrails: !s.showTrails })}
      />
      {s.showTrails && (
        <Slider
          label="Trail length"
          min={20}
          max={260}
          step={10}
          value={s.trailLength}
          update={(trailLength) => change({ trailLength })}
        />
      )}
      <Toggle label="Gravity grid" value={s.showGrid} toggle={() => change({ showGrid: !s.showGrid })} />
      <Toggle
        label="Force and velocity"
        value={s.showVectors}
        toggle={() => change({ showVectors: !s.showVectors })}
      />
      <p className="note">Paths show predicted orbits. Trails trace past motion.</p>
    </>
  );
  const bodies = (
    <>
      {names}
      <Toggle label="Asteroid belt" value={s.mainBelt} toggle={() => change({ mainBelt: !s.mainBelt })} />
      <Toggle
        label="Kuiper belt & TNOs"
        value={s.kuiperBelt}
        toggle={() => change({ kuiperBelt: !s.kuiperBelt })}
      />
      <Toggle
        label="Satellite markers"
        value={s.showMoons}
        toggle={() => change({ showMoons: !s.showMoons })}
      />
      <Toggle label="True sizes" value={s.trueSize} toggle={() => change({ trueSize: !s.trueSize })} />
      <p className="note">
        {s.trueSize ? 'Planets may be smaller than a pixel.' : 'Bodies are enlarged for visibility.'}{' '}
        Distances stay to scale. Catalog dots mark positions.
      </p>
    </>
  );
  const camera = (
    <>
      <h3>Camera angle</h3>
      <div className="segments" role="group" aria-label="Camera angle">
        {(['angled', 'top', 'ecliptic'] as const).map((angle, i) => (
          <button
            key={angle}
            onClick={() => {
              engine.setCameraPreset(angle);
              close();
            }}
          >
            {['Angled', 'Top', 'Side'][i]}
          </button>
        ))}
      </div>
      {solarView && (
        <>
          <h3>Focus on</h3>
          <div className="segments solar-picker">
            {solarView.bodies.map(({ id, name }) => (
              <button
                key={id}
                onClick={() => {
                  engine.select(id);
                  engine.focusSelected();
                  close();
                }}
              >
                {name}
              </button>
            ))}
            {solarView.bodies.some((b) => b.index === 0) && (
              <button
                onClick={() => {
                  engine.showCatalog({ group: 'kuiper', name: 'Pluto', closeUp: true });
                  openCatalog();
                }}
              >
                Pluto
              </button>
            )}
            {solarView.bodies.some((b) => b.name === 'Earth') &&
              solarView.bodies.some((b) => b.name === 'Moon') && (
                <button
                  onClick={() => {
                    engine.lunarView();
                    openCatalog();
                  }}
                >
                  Earth &amp; Moon
                </button>
              )}
          </div>
          {solarView.bodies.some((b) => b.index === 0) && (
            <button
              className="secondary solar-link"
              onClick={() => {
                engine.showCatalog({ group: 0, center: true });
                openCatalog();
              }}
            >
              <Orbit /> Solar barycenter
            </button>
          )}
        </>
      )}
    </>
  );
  const background = (
    <>
      <h3>Sky background</h3>
      <div className="segments" role="group" aria-label="Sky background">
        {(['Steady', 'Rotating', 'Off'] as const).map((mode) => (
          <button
            key={mode}
            aria-pressed={sky === mode}
            onClick={() => {
              engine.skyMode = mode;
              setSky(mode);
            }}
          >
            {mode}
          </button>
        ))}
      </div>
      <p className="note">
        {sky === 'Steady'
          ? 'Gentle drift while you orbit.'
          : sky === 'Rotating'
            ? 'Stars follow the camera’s true direction.'
            : 'Only the simulation is visible.'}
      </p>
      {engine.hdr.available && (
        <Toggle
          label="HDR highlights"
          value={engine.hdr.enabled}
          toggle={() => (engine.hdr.enabled = !engine.hdr.enabled)}
        />
      )}
      {solarView?.reference && (
        <button className="secondary solar-link" onClick={openStars}>
          <Telescope /> Explore stars
        </button>
      )}
    </>
  );
  return (
    <ControlPanel
      title="View options"
      close={close}
      sections={{ Layers: layers, ...(solarView && { Bodies: bodies }), Camera: camera, Sky: background }}
    />
  );
}

type SettingProps = Options & ActionProps & { stats: EngineStats };

function SimulationSettings({ settings: s, change, engine, stats, close, notify }: SettingProps) {
  const [confirm, setConfirm] = useState(false);
  return (
    <>
      <Slider
        label="Gravity"
        min={0}
        max={3}
        step={0.05}
        unit="×"
        value={s.gravityG}
        update={(gravityG) => change({ gravityG })}
      />
      <h3>Collisions</h3>
      <div className="segments" role="group" aria-label="Collisions">
        {(['merge', 'shatter', 'bounce'] as const).map((mode) => (
          <button
            key={mode}
            aria-pressed={mode === s.collisionMode}
            onClick={() => change({ collisionMode: mode })}
          >
            {mode}
          </button>
        ))}
      </div>
      <h3>Current scene</h3>
      <p className="note">
        {stats.preset === 'solar'
          ? 'Orbitona opens at the current time (TDB). Earth and the Moon move separately. Mars and the giant planets include their moons in their system masses. Reset restores the reference orbits and gravity for 1 Jan 2026.'
          : 'Sizes, distances, masses and time use model units.'}
      </p>
      <p className="row telemetry">
        <span>{stats.fps} fps</span>
        <span>{stats.mergers} mergers</span>
        <span>{stats.bodies} / 185 bodies</span>
      </p>
      <button
        className="secondary danger"
        onClick={() => {
          if (!confirm) return setConfirm(true);
          engine.clearAll();
          close();
          notify('System cleared. Rewind to restore it.');
        }}
      >
        <Trash2 />
        {confirm ? 'Confirm clear' : 'Clear all bodies'}
      </button>
    </>
  );
}

export function Settings({ children, ...props }: SettingProps & { children: ReactNode }) {
  const { settings: s, change, engine, stats, close } = props;
  const preferences = (
    <>
      <Toggle label="Sound effects" value={s.soundEnabled} toggle={() => {
        change({ soundEnabled: !s.soundEnabled });
        if (!s.soundEnabled) engine.sound.playUiClick();
      }} />
      <h3>Instrument</h3>
      <div className="segments" role="group" aria-label="Instrument">
        {(['crystal', 'harp', 'synth', 'pulsar'] as const).map((patch) => (
          <button
            key={patch}
            aria-pressed={patch === s.soundPatch && s.soundEnabled}
            onClick={() => {
              change({ soundPatch: patch, soundEnabled: true });
              engine.sound.playCosmicNote(0.5);
            }}
          >
            {patch}
          </button>
        ))}
      </div>
      {s.soundEnabled && stats.lastNote && <p className="note">Last note · {stats.lastNote}</p>}
      {children}
    </>
  );
  return (
    <ControlPanel
      title="Settings"
      close={close}
      sections={{ Simulation: <SimulationSettings {...props} />, Preferences: preferences }}
    />
  );
}

const kinds: BodyClass[] = ['asteroid', 'moon', 'planet', 'giant', 'star', 'blackhole'];
export function Builder({ settings: s, change, close }: Options & { close: () => void }) {
  const base = BODY_SPECS[s.bodyClass];
  return (
    <>
      <div className="kinds">
        {kinds.map((bodyClass) => (
          <button
            key={bodyClass}
            aria-pressed={s.bodyClass === bodyClass}
            onClick={() => change({ bodyClass, customMass: null, customRadius: null })}
          >
            <i className={'mini ' + bodyClass} />
            {BODY_SPECS[bodyClass].label}
          </button>
        ))}
      </div>
      <label className="field">
        Name
        <input
          placeholder="Automatic"
          maxLength={32}
          value={s.customName}
          onChange={(e) => change({ customName: e.target.value })}
        />
      </label>
      <div className="row">
        <label className="field">
          Mass
          <input
            type="number"
            key={s.bodyClass}
            min={0.001}
            max={1600}
            step="any"
            defaultValue={s.customMass ?? base.mass}
            onChange={(e) =>
              change({ customMass: Math.max(0.001, Math.min(1600, Number(e.target.value) || base.mass)) })
            }
            onBlur={(e) => (e.target.value = String(s.customMass ?? base.mass))}
          />
        </label>
        <label className="field">
          Radius
          <input
            type="number"
            key={s.bodyClass}
            min={0.1}
            max={5}
            step="any"
            defaultValue={s.customRadius ?? base.radius}
            onChange={(e) =>
              change({ customRadius: Math.max(0.1, Math.min(5, Number(e.target.value) || base.radius)) })
            }
            onBlur={(e) => (e.target.value = String(s.customRadius ?? base.radius))}
          />
        </label>
      </div>
      <Toggle label="Retrograde orbit" value={s.reverse} toggle={() => change({ reverse: !s.reverse })} />
      <p className="note">
        {s.tool === 'launch'
          ? 'Drag toward a target for a circular orbit. The dashed ring marks escape speed relative to the attractor. Other bodies can change the path. A tap uses the selected orbit direction.'
          : 'Hold and drag to preview a circular orbit. The ring, speed and orbit time assume only this body and the named attractor. Other bodies can change the path. Release to place it.'}
      </p>
      <button className="primary" onClick={close}>
        <Check />
        Ready to place
      </button>
    </>
  );
}

export function Library({ engine, close, notify, title, historyLength }: ActionProps & {
  title: string;
  historyLength: number;
}) {
  const [saves, setSaves] = useState(listSaves);
  const [history, browse] = useState<readonly Checkpoint[]>();
  const [name, setName] = useState(title);
  const [remove, setRemove] = useState('');
  const [code, setCode] = useState('');
  function attempt(fn: () => void) {
    try {
      fn();
    } catch (e) {
      notify((e as Error).message);
    }
  }
  return (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          attempt(() => {
            saveSnapshot(name, engine.snapshot());
            setSaves(listSaves());
            notify('Saved in this browser');
          });
        }}
      >
        <label className="field">
          Simulation name
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={64} required />
        </label>
        <button className="primary" disabled={!name.trim()}>
          Save snapshot
        </button>
      </form>
      <button
        className="secondary rewind-open"
        aria-label="Rewind history"
        aria-haspopup="dialog"
        aria-describedby="rewind-count"
        disabled={!historyLength}
        onClick={() => browse(engine.checkpoints)}
      >
        <History /> Rewind history
        <small id="rewind-count">
          {historyLength ? historyLength + (historyLength === 1 ? ' checkpoint' : ' checkpoints') : 'Play or edit to start'}
        </small>
      </button>
      {!!history?.length && (
        <RewindHistory
          engine={engine}
          checkpoints={history}
          sceneName={(id) => scenes.find((scene) => scene.id === id)!.title}
          cancel={() => browse(undefined)}
          save={(name, checkpoint) => {
            saveSnapshot(name, checkpoint.state);
            setSaves(listSaves());
            setRemove('');
          }}
          restore={(checkpoint) => {
            if (!engine.rewind(checkpoint)) {
              browse(undefined);
              notify('This checkpoint is no longer available.');
              return;
            }
            close();
            notify('Rewound and paused');
            requestAnimationFrame(() => document.querySelector<HTMLButtonElement>('[aria-label="Save and load"]')?.focus());
          }}
        />
      )}
      <details>
        <summary>Open a link or snapshot code</summary>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const state = await readSharedSnapshot(code, calendar);
              if (!state) throw new Error('Paste an Orbitona link or snapshot code.');
              engine.restore(state);
              close();
              notify('Simulation loaded and paused');
            } catch (e) {
              notify((e as Error).message);
            }
          }}
        >
          <input
            aria-label="Snapshot code"
            placeholder="#orbitona=…"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            required
          />
          <button className="secondary">Open snapshot</button>
        </form>
      </details>
      <h3>Saved in this browser</h3>
      {!saves.length && <p className="note">Save a moment here to return to it later.</p>}
      {saves.map((save) => (
        <div key={save.id} className="row saved">
          <button
            className="choice"
            onClick={() =>
              attempt(() => {
                engine.restore(loadSnapshot(save.id));
                close();
                notify('Snapshot loaded and paused');
              })
            }
          >
            <span>
              {save.name}
              <small>
                {save.bodies} bodies · {new Date(save.savedAt).toLocaleString()}
              </small>
            </span>
          </button>
          <button
            className="icon danger"
            aria-label={remove === save.id ? 'Confirm delete' : 'Delete ' + save.name}
            onClick={() =>
              attempt(() => {
                if (remove !== save.id) return setRemove(save.id);
                deleteSnapshot(save.id);
                setSaves(listSaves());
                setRemove('');
              })
            }
          >
            {remove === save.id ? <Check /> : <Trash2 />}
          </button>
        </div>
      ))}
    </>
  );
}

function readings(b: SelectedBodyInfo) {
  if (b.galactic !== undefined) {
    return [
      ['Mass', Number(b.mass.toPrecision(4))],
      ['Core speed', b.speed.toFixed(2)],
      ...(b.galactic
        ? [
            ['Core separation', b.galactic.separation.toFixed(2)],
            ['Radial speed', b.galactic.radialSpeed.toFixed(2)],
          ]
        : []),
    ];
  }
  if (b.solar) {
    const { periodDays, inclination } = b.solar;
    const spin = b.solar.index === undefined ? null : solarRotationInfo(b.solar.index);
    const km = (b.radius * KM_PER_UNIT).toLocaleString('en-US', { maximumFractionDigits: 1 });
    return [
      [
        b.solar.index !== undefined && b.solar.index >= 4 && b.solar.index <= 8 ? 'System mass' : 'Mass',
        (b.mass * MASS_KG).toExponential(4) + ' kg',
      ],
      ['Mean radius', km + ' km'],
      ...(spin
        ? [
            ['Spin period', formatSpinTime(spin.periodHours)],
            ['Axial tilt', spin.tiltDegrees.toFixed(2) + '°' + (spin.retrograde ? ' · retrograde' : '')],
          ]
        : []),
      [b.primaryName ? 'Orbital speed' : 'Speed', solarSpeed(b.speed)],
      ...(b.primaryName && b.distFromPrimary !== null
        ? [
            [
              'Distance to ' + b.primaryName,
              b.distFromPrimary < 1
                ? Math.round(b.distFromPrimary * KM_PER_UNIT).toLocaleString('en-US') + ' km'
                : (b.distFromPrimary / UNITS_PER_AU).toFixed(5) + ' AU',
            ],
          ]
        : []),
      ...(b.eccentricity !== null ? [['Eccentricity', b.eccentricity.toFixed(5)]] : []),
      ...(inclination !== null ? [['Inclination', inclination.toFixed(3) + '°']] : []),
      ...(periodDays !== null ? [['Est. period', solarPeriod(periodDays)]] : []),
    ];
  }
  return [
    ['Mass', Number(b.mass.toPrecision(4))],
    ['Radius', b.radius.toFixed(2)],
    ['Speed', b.speed.toFixed(2)],
    ...(b.primaryName
      ? [
          ['Distance to ' + b.primaryName, b.distFromPrimary?.toFixed(2)],
          ['Eccentricity', b.eccentricity?.toFixed(3)],
        ]
      : []),
  ];
}

export function Inspector({
  body: b,
  paused,
  pause,
  canRewind,
  worldTools,
  engine,
  close,
  catalog,
}: Pick<ActionProps, 'close' | 'engine'> & {
  body: SelectedBodyInfo;
  paused: boolean;
  pause: () => void;
  canRewind: boolean;
  worldTools: ReactNode;
  catalog: (group: CatalogGroup) => void;
}) {
  return (
    <Panel
      title={b.name} close={close} side="inspect"
      action={b.solar && (
        <div className="inspect-shortcuts">
          <button
            aria-controls="speed-controls"
            onClick={() => {
              const group = document.getElementById('speed-controls')!;
              group.scrollIntoView({ block: 'center' });
              group.focus({ preventScroll: true });
            }}
          >
            <Gauge aria-hidden="true" /> Speed
          </button>
          <button aria-label="Rewind" disabled={!canRewind} onClick={() => engine.rewind()}>
            <History />
          </button>
          <button aria-label={paused ? 'Play simulation' : 'Pause simulation'} onClick={pause}>
            {paused ? <Play /> : <Pause />}
          </button>
        </div>
      )}
    >
      <div className="body-type">
        <i className={'mini ' + b.bodyClass} />
        {b.galactic !== undefined ? (
          <>
            Simulation units
            <span>{b.galactic && (b.galactic.radialSpeed < 0 ? 'Approaching' : 'Separating')}</span>
          </>
        ) : (
          <>
            {b.solar?.index === 7 || b.solar?.index === 8 ? 'Ice giant' : BODY_SPECS[b.bodyClass].label}
            <span>{b.orbitState}</span>
          </>
        )}
      </div>
      {worldTools}
      <dl>
        {readings(b).map(([label, val]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{val}</dd>
          </div>
        ))}
      </dl>
      {b.galactic !== undefined && (
        <p className="note">
          The arms start out trailing the rotation of each disk. As the galaxies pass, gravity draws stars
          into long tidal tails.
        </p>
      )}
      {b.solar?.index === 0 && (
        <>
          <p className="note">
            Sunspots and activity are illustrative. The Sun uses a single mean spin rate.
          </p>
          <button className="secondary" onClick={() => catalog(0)}>
            <Orbit /> Solar barycenter
          </button>
        </>
      )}
      {b.solar?.index !== undefined && [2, 3, 5, 6, 7, 8].includes(b.solar.index) && (
        <p className="note">Clouds are illustrative and independent of the selected date.</p>
      )}
      {(b.solar?.index === 3 || b.solar?.index === 9) && (
        <button className="secondary" onClick={() => catalog(3)}>
          <Orbit /> Earth &amp; Moon
        </button>
      )}
      {b.solar?.index !== undefined && b.solar.index >= 4 && b.solar.index <= 8 && (
        <>
          <p className="note">Mass and orbit include moons. Radius is for the planet alone.</p>
          <button className="secondary" onClick={() => catalog(b.solar!.index as CatalogGroup)}>
            <Orbit /> Explore moons
          </button>
        </>
      )}
      <SpeedControls body={b} engine={engine} />
      <div className="row">
        <button className="primary" onClick={() => engine.focusSelected()}>
          <Focus />
          Focus camera
        </button>
        <button
          className="secondary danger remove"
          aria-label="Delete body"
          onClick={() => engine.deleteSelectedBody()}
        >
          <Trash2 />
        </button>
      </div>
    </Panel>
  );
}

export function Help() {
  return (
    <>
      <p className="note">
        Select a body or its name to follow it. Drag to rotate, scroll or pinch to zoom. Right-drag rotates
        with any tool. Middle-drag pans. Controls and labels fade after {idleDelaySeconds} seconds of
        inactivity. Tap the scene or move the pointer to bring them back.
      </p>
      {tools.map(({ title, icon: Icon, shortcut }) => (
        <div key={title} className="key">
          <Icon />
          {title}
          <kbd>{shortcut}</kbd>
        </div>
      ))}
      <h3>Playback and view</h3>
      {[
        ['Search objects', '/'],
        ['Pause or resume', 'Space'],
        ['Rewind', 'Z'],
        ['Reset scene', 'R'],
        ['Slow motion', 'S'],
        ['Center', 'C'],
        ['Grid, trails, vectors', 'G  T  V'],
        ['Body names', 'L'],
        ['Start screensaver', 'F'],
        ['Hide interface', 'H'],
        ['Comets, rogue star', 'E  Q'],
        ['Explore / close', 'Esc'],
      ].map(([title, key]) => (
        <div key={title} className="key">
          {title}
          <kbd>{key}</kbd>
        </div>
      ))}
    </>
  );
}
