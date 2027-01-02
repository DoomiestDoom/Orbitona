import { futureModel } from './engine/solarFuture';
import { Search, Sun, Telescope } from 'lucide-react';
import { StellarEvolution } from './StellarEvolution';
import type { EvolutionTarget } from './engine/stellarEvolution';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { AppBanner } from './AppBanner';
import { canShowBanners, watchConnection } from './advertising';
import {
  ArrowDownToLine,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Check,
  CircleHelp,
  Clock3,
  Copy,
  Download,
  ExternalLink,
  FastForward,
  FlaskConical,
  Focus,
  Fullscreen,
  History,
  Layers,
  Maximize,
  Minimize,
  Minus,
  MonitorPlay,
  Orbit,
  Pause,
  Play,
  Plus,
  Rewind,
  Ruler,
  RotateCcw,
  Save,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Star,
  X,
  Zap,
  Keyboard,
} from 'lucide-react';
import { OrbitalEngine, BODY_SPECS, calendar } from './engine/orbitalEngine';
import { appLink, readPostcard, type SharedPostcard } from './engine/postcardShare';
import { pace } from './engine/presets';
import { elapsedClock } from './engine/checkpointView';
import { ACCELERATION_MS2, DAYS_PER_SECOND, DAYS_PER_UNIT, solarDate, SPEED_KMS, UNITS_PER_AU } from './engine/solar';
import { readSharedSnapshot, shareUrl, viewUrl } from './engine/snapshots';
import { defaults, type DropPreview, type EngineSettings, type EngineStats, type ScenePresetId, type ToolId } from './types';
import { scenes, tools, Panel, Library, Settings, ViewOptions, Help, Inspector, Builder } from './controls';

import { CatalogPanel } from './CatalogPanel';
import { GalaxyDisks } from './GalaxyDisks';
import { OrbitChallenge } from './OrbitChallenge';
import { MilkyWay, GalaxyIcon } from './MilkyWay';
import { StarWarsGalaxy } from './StarWarsGalaxy';
import { useSignalLog } from './SignalLog';
import { dateDescription, SolarDate } from './SolarDate';
import { MoonDisc } from './MoonPortrait';
import { phaseLabel } from './MoonCalendar';
import { LightTime, LightTimeLink } from './LightTime';
import { SizeComparison } from './SizeComparison';
import { GravityDrop } from './GravityDrop';
import { SolarTimeline } from './SolarTimeline';
import { ageDay, DAYS_PER_GYR, solarEnd } from './engine/liveSun';
import { Guide, useGuide } from './Guide';
import { SupportLink } from './SupportLink';
import { useIdleControls } from './useIdleControls';
import { useScreensaver } from './useScreensaver';
import { ScreensaverControls } from './ScreensaverControls';
import { Screensaver } from './Screensaver';
import { Discoveries } from './Discoveries';
import { useFavoriteFlybys } from './DiscoveryGallery';
import { ObjectFinder } from './ObjectFinder';
import type { TourDestination } from './engine/tourCatalog';
import { tourTarget, type TourTarget } from './engine/tourTarget';
import {
  ONE_HOUR,
  ONE_YEAR,
  REAL_TIME,
  solarClock,
  todayTDB,
  regularSpeeds,
  solarSpeeds,
  allSpeeds,
  yearRateLabel,
  MAX_DAY,
} from './engine/calendar';

interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}
const offline = location.protocol === 'file:';
const website = import.meta.env.MODE !== 'standalone' && !offline && !location.pathname.endsWith('/Orbitona.html');

function FieldGuideLink() {
  return (
    <a className="choice" href="./guide/" target="_blank" rel="noopener noreferrer"
       aria-label="Field guide" title="Read the field guide in a new tab">
      <BookOpen />
      <span>Field guide<small>Three Solar System experiments to try</small></span>
      <ExternalLink />
    </a>
  );
}

// A fullscreen launch from the home screen has no document.fullscreenElement.
const fullscreenWindow = window.matchMedia('(display-mode: fullscreen)');
function speedLabel(speed: number) {
  if (speed === REAL_TIME) return 'Real time';
  if (speed === ONE_HOUR) return '1 h/s';
  if (speed >= ONE_YEAR) return yearRateLabel(speed / ONE_YEAR);
  return speed + '×';
}
const predictions = {
  impact: 'Collision course',
  escape: 'Escape trajectory',
  circular: 'Circular orbit',
  elliptical: 'Elliptical orbit',
  free: 'Free flight',
};

function DropReadout({ aim, preset }: { aim: DropPreview; preset: ScenePresetId }) {
  if (aim.kind !== 'orbit') {
    const [title, detail] = {
      contact: ['Contact', 'Drag clear to avoid a collision.'],
      drift: ['Gravity off', 'Matches the body’s velocity.'],
      empty: ['No attractor', 'Starts at rest.'],
      recycled: ['Body limit', 'Release replaces this attractor.'],
    }[aim.kind];
    return (
      <div role="status" className={aim.kind === 'contact' || aim.kind === 'recycled' ? 'impact' : ''}>
        <strong>{title}{aim.kind !== 'empty' && <> · <bdi>{aim.anchor}</bdi></>}</strong>
        <span>{detail}</span>
      </div>
    );
  }
  const solar = preset === 'solar';
  const format = (n: number) => Number(n.toPrecision(4));
  const days = aim.period * DAYS_PER_UNIT;
  const period = solar
    ? days < 1000 ? format(days) + ' d' : format(days / 365.25) + ' yr'
    : format(aim.period / pace(preset)) + ' s';
  return (
    <>
      <div>
        <strong role="status" className={aim.reverse ? 'retrograde' : ''}>
          {aim.reverse ? 'Retrograde' : 'Prograde'} · <bdi>{aim.anchor}</bdi>
        </strong>
        <span>Orbit ≈ <b>{period}</b></span>
      </div>
      <div className="launch-frame">
        <span>Radius <b>{format(solar ? aim.distance / UNITS_PER_AU : aim.distance)}</b>{solar && ' AU'}</span>
        <span>Speed <b>{format(solar ? aim.speed * SPEED_KMS : aim.speed)}</b>{solar && ' km/s'}</span>
      </div>
    </>
  );
}

const wellNumber = (n: number) => Number(n.toPrecision(3));

function wellAcceleration(value: number, preset: ScenePresetId) {
  // Time here follows the simulation clock, independent of playback speed.
  if (preset !== 'solar') return wellNumber(value * pace(preset) ** 2) + ' units/s²';
  const a = value * ACCELERATION_MS2;
  if (a > 0 && a < 0.001) return wellNumber(a * 1e6) + ' µm/s²';
  if (a > 0 && a < 1) return wellNumber(a * 1000) + ' mm/s²';
  return wellNumber(a) + ' m/s²';
}

function LaunchReadout({ aim, preset }: { aim: NonNullable<EngineStats['aim']>; preset: ScenePresetId }) {
  const solar = preset === 'solar';
  if (aim.state === 'drop') {
    return (
      <div className="launch-readout drop-readout" role="group" aria-label="Orbit drop preview">
        <DropReadout aim={aim} preset={preset} />
      </div>
    );
  }
  if (aim.state === 'well') {
    const { reverse, active, peak } = aim;
    return (
      <div className="launch-readout well-readout" role="group" aria-label="Gravity well">
        <div>
          <strong role="status" className={reverse ? 'repel' : ''}>
            {reverse ? 'Repel' : 'Attract'} · {active ? 'Active' : 'Preview'}
          </strong>
          {peak && <b><span className="sr-only">Added acceleration </span>{wellAcceleration(peak.acceleration, preset)}</b>}
        </div>
        <div className="launch-frame">
          {peak ? (
            <>
              <span>Strongest on <bdi>{peak.name}</bdi></span>
              <span>{wellNumber(solar ? peak.distance / UNITS_PER_AU : peak.distance)} {solar ? 'AU' : 'units'} away</span>
            </>
          ) : <span>No bodies to compare</span>}
        </div>
      </div>
    );
  }
  if (aim.state === 'belt') {
    const { count, replaced, reverse, anchor, inner, outer } = aim;
    const format = (r: number) => Number((solar ? r / UNITS_PER_AU : r).toPrecision(4));
    return (
      <div className="launch-readout belt-readout" role="group" aria-label="Asteroid belt preview">
        <div role="status">
          <strong>{count} {count === 1 ? 'asteroid' : 'asteroids'}</strong>
          <span>{reverse ? 'Retrograde' : 'Prograde'}</span>
        </div>
        <div className="launch-frame">
          <span>{anchor ? <>Center · <bdi>{anchor}</bdi></> : 'Free space'}</span>
          <span><b>{format(inner)}–{format(outer)}</b> {solar ? 'AU' : 'units'}</span>
        </div>
        {replaced > 0 && (
          <div className="impact" role="status">
            Body limit · replaces {replaced} {replaced === 1 ? 'body' : 'bodies'}
          </div>
        )}
      </div>
    );
  }
  const { state, speed, relativeTo, reference } = aim;
  const format = (v: number) => Number((solar ? v * SPEED_KMS : v).toPrecision(4)).toString();
  return (
    <div className="launch-readout" role="group" aria-label="Launch preview">
      <div>
        <strong className={state} role="status">{predictions[state]}</strong>
        <b>{format(speed)}</b>
      </div>
      <div className="launch-frame">
        <span>{relativeTo ? <>Relative to <bdi>{relativeTo}</bdi></> : 'Launch speed'}</span>
        <span>{solar ? 'km/s' : 'model units'}</span>
      </div>
      {reference && (
        <div className="launch-key">
          <span>Circular <b>{format(reference.circularSpeed)}</b></span>
          <span>Escape <b>{format(reference.escapeSpeed)}</b></span>
        </div>
      )}
    </div>
  );
}

type DirectVisit = Extract<TourTarget, { kind: 'visit' }> & { id: number; checkpoint: boolean };
type Menu =
  | { companion: NonNullable<TourDestination['companion']> }
  | 'catalog'
  | 'galaxy'
  | 'date'
  | 'scenes'
  | 'star-wars'
  | 'builder'
  | 'settings'
  | 'experiments'
  | 'view'
  | 'light'
  | 'save'
  | 'share'
  | 'speed'
  | 'help'
  | 'events'
  | null;

function IconButton({
  label,
  guide,
  step,
  toggleLabel,
  children,
  active,
  disabled,
  click,
  position = 'below',
  styleName = '',
}: {
  label: string;
  guide: string;
  step?: number;
  toggleLabel?: boolean;
  children: ReactNode;
  active?: boolean;
  disabled?: boolean;
  click: () => void;
  position?: string;
  styleName?: string;
}) {
  return (
    <button
      className={'icon tip ' + position + ' ' + styleName}
      aria-label={label}
      data-tip={label}
      data-guide={guide}
      data-step={step}
      data-toggle-label={toggleLabel}
      aria-pressed={active}
      disabled={disabled}
      onClick={click}
    >
      {children}
    </button>
  );
}

export default function App() {
  const host = useRef<HTMLDivElement>(null);
  const engine = useRef<OrbitalEngine | null>(null);
  const [settings, setSettings] = useState({ ...defaults, timeScale: REAL_TIME });
  const [stats, setStats] = useState<EngineStats | null>(null);
  const [install, setInstall] = useState<InstallPrompt | null>(null);
  useEffect(() => {
    const available = (event: Event) => {
      if (fullscreenWindow.matches || window.matchMedia('(display-mode: standalone)').matches) return;
      event.preventDefault();
      setInstall(event as InstallPrompt);
    };
    const clear = () => setInstall(null);
    window.addEventListener('beforeinstallprompt', available);
    window.addEventListener('appinstalled', clear);
    return () => {
      window.removeEventListener('beforeinstallprompt', available);
      window.removeEventListener('appinstalled', clear);
    };
  }, []);
  const [menu, setMenu] = useState<Menu>(location.hash === '#experiments' ? 'experiments' : null);
  const systemsButton = useRef<HTMLButtonElement>(null);
  const [finding, setFinding] = useState(false);
  const [discovery, setDiscovery] = useState<{ card?: SharedPostcard; hash?: string }>();
  const discovering = !!discovery;
  const favoriteFlybys = useFavoriteFlybys();
  const signalLog = useSignalLog();
  const [comparison, compare] = useState<{
    kind: 'size' | 'drop';
    initial: number;
    from: HTMLButtonElement;
  }>();
  const discoveryButton = useRef<HTMLButtonElement>(null);
  const [evolution, setEvolution] = useState<EvolutionTarget | null>(null);
  const openFinder = () => setFinding(true);
  const visitNumber = useRef(0);
  const [galaxy, setGalaxy] = useState<'paths' | 'sky' | 'systems' | DirectVisit | null>(null);
  const visit = typeof galaxy === 'object' ? galaxy : null;
  const [toast, setToast] = useState('');
  const [shortLink, setShortLink] = useState<string | null>(null);
  const [snapshotLink, setSnapshotLink] = useState('');
  const [full, setFull] = useState(false);
  const link = !full && shortLink ? shortLink : snapshotLink;
  const [showAppLink, setShowAppLink] = useState(false);
  const [shareError, setShareError] = useState('');
  const shareRequest = useRef(0);
  const shareSession = useRef(0);
  const [hide, setHide] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [error, setError] = useState(false);
  const companion = typeof menu === 'object' ? menu?.companion : undefined;
  const guide = useGuide(!!stats && !error);
  const guiding = !!guide.mode;
  const browsing =
    guiding ||
    !!comparison ||
    finding ||
    discovering ||
    !!evolution ||
    (menu !== null &&
      !(
        (menu === 'catalog' || companion) &&
        (stats?.solarView?.focus?.name || stats?.solarView?.focus?.center)
      ));
  const stepTour = useCallback((direction: -1 | 1) => engine.current?.stepTour(direction), []);
  const tour = useScreensaver(
    !stats || error || hide || browsing || (settings.watchSun && !settings.paused && !galaxy),
    stepTour,
    favoriteFlybys.ids,
  );
  const aiming = !!stats?.aim;
  // Keep live readings and the pause button in reach on touch screens.
  const focus = stats?.solarView?.focus;
  const readingMoons = (menu === 'catalog' || companion) && (
    (focus?.system && !focus.closeUp) ||
    (focus?.center && !focus.name && typeof focus.group === 'number' && focus.group >= 4)
  );
  const flying = !settings.paused && (stats?.mission?.state === 'circular' || stats?.mission?.state === 'bound');
  const idle = useIdleControls(!stats || error || hide || browsing || aiming || tour.active || !!readingMoons || flying);
  const timer = useRef(0);
  const event = useRef(0);
  const notify = useCallback((message: string) => {
    setToast(message);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToast(''), 2900);
  }, []);
  const sync = useCallback(
    (patch: Partial<EngineSettings>) => setSettings((prev) => ({ ...prev, ...patch })),
    [],
  );
  const change = useCallback(
    (patch: Partial<EngineSettings>) => {
      // An edit can precede the next HUD refresh. Keep fast playback
      // out of the sandbox even if the old speed button is still visible.
      if (patch.timeScale !== undefined && patch.timeScale > 5 && !engine.current?.isReference)
        patch = { ...patch, timeScale: 5 };
      engine.current?.updateSettings(patch);
      sync(patch);
    },
    [sync],
  );

  useEffect(() => {
    let app: OrbitalEngine;
    try {
      app = new OrbitalEngine(
        host.current!,
        (next) => {
          setStats(next);
          if (next.eventSeq !== event.current && next.eventBanner) {
            event.current = next.eventSeq;
            notify(next.eventBanner);
          }
        },
        sync,
        (visible = true) =>
          setMenu((previous) => (visible ? 'catalog' : previous === 'catalog' ? null : previous)),
      );
    } catch (e) {
      console.error(e);
      setError(true);
      return;
    }
    engine.current = app;
    const restoreLink = async () => {
      const { hash, pathname } = location;
      const current = () => engine.current === app && hash === location.hash && pathname === location.pathname;
      try {
        const card = readPostcard(hash, pathname);
        const state = card ? null : await readSharedSnapshot(hash, calendar);
        if (!current()) return;
        if (!card && !state) {
          setDiscovery((viewer) => viewer?.card ? undefined : viewer);
          return;
        }
        tour.stop();
        guide.interrupt();
        setFinding(false);
        setHide(false);
        setMenu(null);
        setGalaxy(null);
        setEvolution(null);
        compare(undefined);
        setDiscovery(card ? { card, hash } : undefined);
        if (state) {
          app.restore(state);
          notify('Shared simulation loaded and paused');
        }
      } catch (e) {
        if (!current()) return;
        setDiscovery((viewer) => viewer?.card ? undefined : viewer);
        notify((e as Error).message);
      }
    };
    void restoreLink();
    const onFull = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFull);
    window.addEventListener('hashchange', restoreLink);
    return () => {
      window.removeEventListener('hashchange', restoreLink);
      document.removeEventListener('fullscreenchange', onFull);
      clearTimeout(timer.current);
      app.dispose();
      engine.current = null;
    };
  }, [sync, notify, guide.interrupt, tour.stop]);

  const preset = stats?.preset ?? 'solar';
  const scene = scenes.find((p) => p.id === preset)!;
  const tool = tools.find((t) => t.id === settings.tool)!;
  const simulation = engine.current;
  const close = () => setMenu(null);
  const showSun = (day = days) => {
    close();
    setEvolution({ focus: stats?.selected?.name, days: day });
  };
  const rewindNotice = () => notify('Rewind to return to your previous simulation.');
  const closeDiscovery = () => {
    if (discovery?.card && discovery.hash === location.hash) {
      // Highlights have their own page. Fragment-only postcards can also
      // open in the standalone file.
      const home = document.querySelector('base')?.href ?? location.href.split('#')[0];
      history.replaceState(history.state, '', home);
      document.title = 'Orbitona · Interactive Gravity Simulator';
    }
    setDiscovery(undefined);
  };
  const explore = (target: TourTarget) => {
    if (!simulation) return;
    setFinding(false);
    closeDiscovery();
    // Sandboxes keep moving during a search. Never follow a removed object
    // or a different object that reused its ID after loading a snapshot.
    if (target.kind === 'scene' && !simulation.searchBodies?.includes(target.body))
      return notify('That body is no longer in the scene.');
    setEvolution(null);
    tour.stop();
    const checkpoint = simulation.exploreTourTarget(target) || !!visit?.checkpoint;
    // Re-selecting the same destination must also remount the visit and its camera.
    setGalaxy(target.kind === 'visit' ? { ...target, id: ++visitNumber.current, checkpoint } : null);
    setMenu(
      target.kind === 'catalog'
        ? target.detail
          ? { companion: target.detail }
          : target.focus
            ? 'catalog'
            : null
        : null,
    );
    if (checkpoint && target.kind !== 'visit') rewindNotice();
  };
  const openSystems = () => {
    if (!stats?.solarView?.reference) return;
    setMenu('galaxy');
    setGalaxy('systems');
  };
  const openGalaxy = () => {
    if (!stats?.solarView?.reference) return;
    close();
    setGalaxy('paths');
  };
  const toggle = (id: Menu) => setMenu((prev) => (prev === id ? null : id));
  const choose = (id: ScenePresetId) => {
    simulation?.loadPreset(id);
    close();
  };
  const chooseTool = (id: ToolId, build = true) => {
    simulation?.clearSelection();
    change({ tool: id, reverse: false });
    if (build && (id === 'launch' || id === 'orbit'))
      setMenu(menu === 'builder' && settings.tool === id ? null : 'builder');
    else close();
  };
  const watch = () => {
    simulation?.watchSun();
    close();
  };
  const pause = () => {
    if (settings.watchSun && settings.paused && days >= solarEnd - 1) watch();
    else change({ paused: !settings.paused });
  };
  const setSpeed = (timeScale: number) => {
    change({ timeScale, paused: false });
    if (menu !== 'light') close();
  };
  const restore = () => {
    simulation?.rewind();
    close();
  };
  async function copy(value: string, view = false) {
    // An explicit choice takes priority over pending snapshot compression.
    const request = ++shareRequest.current;
    try {
      await navigator.clipboard.writeText(value);
      if (request !== shareRequest.current) return;
      notify(value === appLink ? 'App link copied' : offline ? 'Snapshot code copied' : view ? 'View link copied' : 'Simulation link copied');
    } catch {
      if (request !== shareRequest.current) return;
      setShowAppLink(value === appLink);
      notify('Select and copy the text below');
    }
  }
  async function share() {
    const session = ++shareSession.current;
    const request = ++shareRequest.current;
    if (menu === 'share') return close();
    if (!simulation) return;
    setShowAppLink(false);
    setShareError('');
    setFull(false);
    setShortLink(null);
    setSnapshotLink('');
    setMenu('share');
    try {
      // Both choices must describe the same frame, even during playback.
      const state = simulation.snapshot();
      const view = offline ? null : viewUrl(state, calendar, simulation.centeredOnSubject);
      if (view) {
        setShortLink(view);
        void copy(view, true);
      }
      const value = await shareUrl(state, calendar);
      if (session !== shareSession.current) return;
      setSnapshotLink(value);
      if (!view && shareRequest.current === request) await copy(value);
    } catch (e) {
      if (session === shareSession.current) setShareError((e as Error).message);
    }
  }
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      // Focus can briefly leave a modal when a control becomes disabled.
      if (simulation?.sceneSuspended) return;
      if (e.isComposing) return;
      if (guiding || discovering || comparison || tour.active || e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
      const key = e.key.toLowerCase();
      if (
        key === '/' &&
        simulation &&
        !hide &&
        !aiming &&
        !(e.target instanceof Element && e.target.matches('input,textarea,select,[contenteditable]'))
      ) {
        e.preventDefault();
        openFinder();
        return;
      }
      if (evolution || finding) return;
      if (
        key === 'f' &&
        simulation &&
        !menu &&
        !hide &&
        !aiming &&
        !(e.target instanceof Element && e.target.matches('input,textarea,select,[contenteditable]'))
      ) {
        tour.start();
        return;
      }
      if (galaxy) return;
      if (idle && (key === 'h' || key === 'escape')) return;
      if (key === 'escape') {
        if (hide) setHide(false);
        else if (menu) close();
        else chooseTool('focus');
        return;
      }
      if (e.target instanceof Element && e.target.matches('input,textarea,select,[contenteditable]')) return;
      if (hide && key !== 'h' && key !== ' ') return;
      const hotkey = tools.find((t) => t.shortcut === key);
      if (hotkey) chooseTool(hotkey.id, false);
      if (key === ' ') {
        if (e.target instanceof HTMLButtonElement && e.target.matches(':focus-visible')) return;
        e.preventDefault();
        pause();
      }
      if (key === 'r') choose(preset);
      if (key === 'e') simulation?.triggerCometShower();
      if (key === 'q') simulation?.triggerRogueStar();
      if (key === 'c') simulation?.centerOnBarycenter();
      if (key === 'z') restore();
      if (key === 'g') change({ showGrid: !settings.showGrid });
      if (key === 't') change({ showTrails: !settings.showTrails });
      if (key === 'l') change({ showLabels: !settings.showLabels });
      if (key === 'v') change({ showVectors: !settings.showVectors });
      if (key === 's') setSpeed(settings.timeScale < 0.5 ? 1 : 0.25);
      if (key === 'h') setHide(!hide);
      if (key === '?') toggle('help');
      if (key === '+' || key === '=') simulation?.zoom(0.8);
      if (key === '-') simulation?.zoom(1.25);
    };
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  }, [
    settings,
    preset,
    simulation,
    hide,
    idle,
    menu,
    galaxy,
    guiding,
    discovering,
    comparison,
    tour.active,
    tour.start,
    aiming,
    evolution,
    finding,
  ]);

  const speeds = preset === 'solar' ? (stats?.solarView?.reference ? allSpeeds : solarSpeeds) : regularSpeeds;
  const speedIdx = settings.watchSun ? speeds.length : speeds.indexOf(settings.timeScale);
  const simTime = stats?.simTime ?? todayTDB() / DAYS_PER_UNIT;
  const days = simTime * DAYS_PER_UNIT;
  const stellar = stats?.solarView?.reference && (settings.watchSun || days >= DAYS_PER_GYR / 100);
  async function installApp() {
    if (!install) return;
    try {
      await install.prompt();
      await install.userChoice;
    } catch {
      notify('Use Install in Chrome’s menu.');
    } finally {
      setInstall(null);
    }
  }
  const shared = { settings, change, close };
  const placing = tool.id === 'launch' || tool.id === 'orbit';
  const controls = simulation && { engine: simulation, close, notify };
  const elapsed = stats ? stats.simTime / pace(preset) : 0;
  const touring = tour.active || discovering || !!comparison;
  // The renderer also uses "touring" for experiments and discoveries.
  // Only the actual screensaver should take over the whole display.
  const supported = useSyncExternalStore(watchConnection, canShowBanners);
  const banner = website && supported && !tour.active && !error;
  const dock = !galaxy && !evolution && !touring && !guiding && !finding && menu !== 'star-wars';
  const Comparison = comparison?.kind === 'drop' ? GravityDrop : SizeComparison;
  const selectedWorld = stats?.selected?.solar?.index;
  const experiments = menu === 'experiments';
  const worldTools = (experiments || stats?.solarView) && (
    <>
      <button
        className="light-link size-link"
        aria-label="Compare sizes & spin"
        onClick={(event) => {
          if (!tour.pressed()) {
            compare({ kind: 'size', initial: selectedWorld ?? 3, from: event.currentTarget });
          }
        }}
      >
        <Ruler aria-hidden="true" />
        {experiments ? (
          <span>Compare sizes &amp; spin<small>Match sizes or rotation periods and compare speeds by latitude.</small></span>
        ) : 'Compare sizes & spin'}
        <ChevronRight aria-hidden="true" />
      </button>
      {(experiments || [1, 2, 3, 4, 9].includes(selectedWorld ?? -1)) && (
        <button
          className="light-link drop-link"
          aria-label="Gravity drop"
          onClick={(event) => {
            if (!tour.pressed()) {
              compare({ kind: 'drop', initial: selectedWorld ?? 3, from: event.currentTarget });
            }
          }}
        >
          <ArrowDownToLine aria-hidden="true" />
          {experiments ? (
            <span>Gravity drop<small>Drop or toss a ball on two worlds.</small></span>
          ) : 'Gravity drop'}
          <ChevronRight aria-hidden="true" />
        </button>
      )}
      {stats?.solarView && stats.solarView.bodies.length >= 2 && (
        <LightTimeLink
          describe={experiments}
          km={experiments ? undefined : stats.solarView.bodies.find((b) => b.id === stats.selected?.id)?.earthKm}
          open={() => setMenu('light')}
        />
      )}
    </>
  );
  return (
    <main
      data-banner={banner ? (dock ? 'dock' : 'strip') : undefined}
      className={
        'app' + (evolution ? ' evolving' : touring ? ' touring' : hide ? ' cinema' : idle ? ' idle' : '')
      }
    >
      <div
        className="canvas-host"
        data-tool={settings.tool}
        ref={host}
        inert={touring || !!evolution}
        onPointerDownCapture={galaxy ? undefined : close}
        aria-label="Interactive orbital simulation"
      />
      {error && (
        <div className="error surface">
          <h2>3D view unavailable</h2>
          <p>Enable WebGL 2 and hardware acceleration in your browser, then reload the simulation.</p>
          {website && <FieldGuideLink />}
        </div>
      )}
      {galaxy && simulation && stats?.solarView?.reference && (
        <MilkyWay
          key={visit?.id ?? 'galaxy'}
          initial={typeof galaxy === 'string' ? galaxy : 'sky'}
          initialVisit={visit ?? undefined}
          openFinder={openFinder}
          evolve={setEvolution}
          engine={simulation}
          days={days}
          settings={settings}
          change={change}
          close={() => {
            setGalaxy(null);
            close();
            if (visit?.checkpoint) rewindNotice();
          }}
          idle={idle}
          touring={tour.active || !!evolution}
          keepVisible={(value) => setMenu(value ? 'galaxy' : null)}
        />
      )}
      {stellar &&
        simulation &&
        !galaxy &&
        !menu &&
        !hide &&
        !tour.active &&
        !finding &&
        !evolution &&
        !stats?.selected &&
        tool.id === 'focus' && (
          <SolarTimeline engine={simulation} days={days} watch={settings.watchSun} idle={idle} />
        )}
      <div className="hud" ref={guide.hud} hidden={hide || error || !!galaxy} inert={idle || touring}>
        <header>
          <div className="identity">
            <div className="wordmark">
              <img src="./orbitona.svg" alt="" />
              ORBITONA
            </div>
            <span className="separator" />
            <button
              ref={systemsButton}
              className="scene-select"
              data-guide={`Open the scene menu to try ${scenes.length} simulations, including ${scenes
                .map((s) => s.title)
                .slice(1, 3)
                .join(' and ')}, or visit the fictional Star Wars galaxy.`}
              onClick={() => toggle('scenes')}
              aria-expanded={menu === 'scenes'}
            >
              <span>{scene.title}</span>
              <ChevronDown />
            </button>
          </div>
          <nav aria-label="Simulation options">
            <IconButton
              label="Search objects"
              step={2}
              guide="Search by name, ID or type. Try “dwarf planets” to find Ceres and Pluto, or choose Circumbinary planets under All objects to visit worlds that orbit two stars."
              click={openFinder}
            >
              <Search />
            </IconButton>
            {install && (
              <IconButton
                label="Install Orbitona"
                guide="Install Orbitona on this device for fullscreen launches and offline exploration."
                styleName="install-app"
                click={installApp}
              >
                <Download />
              </IconButton>
            )}
            <IconButton
              label="Experiments"
              step={9}
              guide={`In Compare sizes & spin, choose Spin. Tap the second name, then Closest period to see how closely Mars matches Earth. In Gravity drop, compare Half time and Half height. In Light travel time, send from the Sun to Earth. Tap One way and use the arrival arrows to find the Moon before the Round trip ends.${website ? ' Open the field guide for more experiments.' : ''}`}
              active={experiments}
              click={() => toggle('experiments')}
            >
              <FlaskConical />
            </IconButton>
            <IconButton
              label="View options"
              guide="Choose visible layers, point the camera or change the sky background. The flask opens Experiments."
              active={menu === 'view'}
              click={() => toggle('view')}
            >
              <Layers />
            </IconButton>
            <IconButton
              label="Settings"
              guide="Adjust gravity and collisions under Simulation. Open Preferences for sound and screensaver settings."
              active={menu === 'settings'}
              click={() => toggle('settings')}
            >
              <SlidersHorizontal />
            </IconButton>
            <span className="separator" />
            <IconButton
              label="Save and load"
              step={8}
              guide={
                'Save a snapshot or open Rewind history to browse up to 60 checkpoints. Use Jump to action to find a past moment, then Save copy to keep it without rewinding. ' +
                (offline ? 'Share copies a code for another copy of Orbitona.' : 'Share copies a link to this view.')
              }
              active={menu === 'save'}
              click={() => toggle('save')}
            >
              <Save />
            </IconButton>
            <button
              className="share"
              data-guide={
                offline
                  ? 'Copy a simulation code to paste into Save and load.'
                  : 'Share copies a short Solar System view when available. Choose Exact snapshot for every simulation detail, or Copy app link for just orbitona.com.'
              }
              aria-label="Share"
              aria-expanded={menu === 'share'}
              onClick={share}
            >
              <Share2 />
              <span>Share</span>
            </button>
            <SupportLink placement="header" />
          </nav>
        </header>
        {stats?.disks && tool.id === 'focus' && (
          <GalaxyDisks
            disks={stats.disks}
            hidden={!!menu || !!stats.selected}
            change={(view) => simulation?.setGalaxyView(view)}
          />
        )}
        {stats?.solarView && !menu && tool.id === 'focus' && (
          <nav aria-label="Solar System scale" className="solar-scale surface">
            {stats.solarView.reference && (
              <>
                {' '}
                <button
                  className="galaxy-link"
                  data-guide="In Galactic orbit, tap From center, Orbital speed or Disk height to change the graph. Use the arrows to compare near and far points, speed peaks and lows or disk crossings. In Our sky or Nearby, find Vega and choose Compare to try Sky angle and 3D gap."
                  aria-label="Milky Way"
                  title="Milky Way"
                  onClick={openGalaxy}
                >
                  <GalaxyIcon />
                  <span>Milky Way</span>
                </button>
                <button
                  className="galaxy-link exo-link"
                  data-step={5}
                  data-guide="Visit TRAPPIST-1 e and open Transit. Tap Midpoint and raise Path height to see the dip shorten, then fade. In Multiple stars, visit Kepler-16 and choose Binary, then the 41.08 d orbit. Compare Closest and Farthest to see the stars speed up as they draw together."
                  aria-label="Exoplanets"
                  title="Exoplanets"
                  onClick={openSystems}
                >
                  <Telescope />
                  <span>Exoplanets</span>
                </button>
                <button
                  className="galaxy-link evolution-link"
                  data-step={6}
                  data-guide="Switch Earth to Mercury and tap Orbit contact to see where the growing Sun meets the orbit. Try Venus next. Choose Temperature above the graph and compare Peak radius with Max to find when the Sun is largest and when it’s hottest."
                  aria-label="Stellar evolution"
                  title="Stellar evolution"
                  onClick={() => showSun()}
                >
                  <Sun />
                  <span>Evolution</span>
                </button>
              </>
            )}
            <button
              aria-pressed={!stats.solarView.focus && !stats.solarView.closeUp && !stats.solarView.inner}
              data-guide="Pull back to see the outer planets and return to a wide view of the Sun."
              onClick={() => simulation?.solarRegion(false)}
            >
              Full system
            </button>
            <button
              aria-pressed={!stats.solarView.focus && !stats.solarView.closeUp && stats.solarView.inner}
              data-guide="Zoom in on Mercury, Venus, Earth and Mars to compare their orbits."
              onClick={() => simulation?.solarRegion(true)}
            >
              Inner planets
            </button>
            {stats.solarView.bodies.some((body) => body.index === 0) && (
              <button
                className="solar-center"
                data-guide="Follow the Sun around the Solar System’s center of mass. Choose the 2027–2033 passage and tap Closest to see how near the two centers get."
                aria-label="Solar barycenter"
                title="Solar barycenter"
                aria-pressed={stats.solarView.focus?.group === 0}
                onClick={() => {
                  simulation?.showCatalog({ group: 0, center: true });
                  setMenu('catalog');
                }}
              >
                <Orbit />
                <span>Barycenter</span>
              </button>
            )}
            <button
              data-step={4}
              data-guide="In TNO moons → Orbits, change Catalog order to Longest period. Open 2001 QW322 and choose Play orbit to watch 18 years in about 18 seconds. For Jupiter, try Shared center of mass → Moon balance → Play orbit."
              aria-pressed={!!stats.solarView.focus && stats.solarView.focus.group !== 0}
              onClick={() => {
                if (stats.solarView?.focus?.group === 0) simulation?.solarRegion(false);
                toggle('catalog');
              }}
            >
              Moons &amp; belts
            </button>
            <span className="separator" />
            <button
              title="Change the displayed sizes. Orbital distances always use the same scale."
              data-guide="Switch between enlarged bodies and their true sizes. Orbital distances stay at the same scale."
              aria-label="True sizes"
              aria-pressed={settings.trueSize}
              onClick={() => change({ trueSize: !settings.trueSize })}
            >
              <Maximize />
              <span>{settings.trueSize ? 'True sizes' : 'Enlarged'}</span>
            </button>
          </nav>
        )}
        <nav className="tools surface" aria-label="Interaction tools">
          {tools.map(({ id, title, icon: Icon, shortcut, hint }) => (
            <IconButton
              key={id}
              position="beside"
              label={title + ' (' + shortcut + ')'}
              step={id === 'focus' ? 1 : id === 'launch' ? 7 : undefined}
              guide={
                id === 'launch'
                  ? 'In Orbit Challenge, press and hold near the Sun. Drag toward either target for a circular orbit or past the dashed ring for escape speed. Release to launch. A tap sets the circular velocity for you.'
                  : hint
              }
              active={tool.id === id}
              click={() => chooseTool(id)}
            >
              <Icon />
            </IconButton>
          ))}
          <span className="separator" />
          <IconButton
            position="beside"
            label="Cosmic events"
            guide="Send a comet shower or a passing star through your scene. Rewind to return to the last checkpoint."
            active={menu === 'events'}
            click={() => toggle('events')}
          >
            <Zap />
          </IconButton>
        </nav>
        <nav className="zoom surface" aria-label="Camera controls">
          <IconButton
            position="before"
            label="Zoom in"
            guide="Move closer. You can also scroll up or spread two fingers over the scene."
            click={() => simulation?.zoom(0.78)}
          >
            <Plus />
          </IconButton>
          <IconButton
            position="before"
            label="Zoom out"
            guide="Pull back to see more of the system. You can also scroll down or pinch."
            click={() => simulation?.zoom(1 / 0.78)}
          >
            <Minus />
          </IconButton>
          <span className="separator" />
          <IconButton
            position="before"
            label="Reset view"
            guide="Return to the default camera angle without restarting the simulation."
            click={() => simulation?.setCameraPreset('angled')}
          >
            <Focus />
          </IconButton>
          <IconButton
            position="before"
            label="Start screensaver"
            step={10}
            guide="Choose destinations or your favorite flybys in Settings → Preferences. Swipe to skip or go back. Tap a name to explore. Replay this tour from Controls."
            click={() => {
              close();
              tour.start();
            }}
          >
            <MonitorPlay />
          </IconButton>
          {document.fullscreenEnabled && (fullscreen || !fullscreenWindow.matches) && (
            <IconButton
              position="before"
              guide="Switch between the browser window and a fullscreen view of the simulation."
              toggleLabel
              label={fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
              click={async () => {
                try {
                  if (fullscreen) await document.exitFullscreen();
                  else await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
                } catch {
                  notify('Fullscreen is unavailable');
                }
              }}
            >
              {fullscreen ? <Minimize /> : <Maximize />}
            </IconButton>
          )}
        </nav>
        <footer>
          <div className="readings">
            {days > MAX_DAY && stats?.solarView?.reference ? (
              <span className="future-model">
                {stellar ? (settings.watchSun ? 'Illustrative phase' : 'Stellar model') : futureModel(days)}
              </span>
            ) : (
              <span title="Bodies integrated under mutual gravity. Catalog orbits are displayed separately.">
                <Orbit />
                {stats?.bodies ?? 0} {stats?.bodies === 1 ? 'body' : 'bodies'}
              </span>
            )}
            {preset === 'solar' ? (
              <button
                className="date-button"
                data-guide="Drag through a day or set the hour, minute and second in TDB. Try Moon phases → Distance or open Closest approaches. Choose 2003 → Mars and tap the date on the right to see Mars shrink in 2005. Go to date pauses there. Now returns to the present."
                aria-label="Simulation date"
                aria-description={dateDescription(days)}
                title={stats?.solarView?.moon && phaseLabel(stats.solarView.moon)}
                aria-expanded={menu === 'date'}
                onClick={() => toggle('date')}
              >
                {stats?.solarView?.moon ? <MoonDisc phase={stats.solarView.moon} /> : <Clock3 />}
                <span>{solarDate(simTime)}</span>
                {(settings.paused || settings.timeScale < 0.1) && days < 1e10 && <time>{solarClock(days)}</time>}
                <ChevronDown />
              </button>
            ) : (
              <span title="Elapsed simulation time">
                <Clock3 />
                {elapsedClock(elapsed)}
              </span>
            )}
          </div>
          <nav className="playback surface" aria-label="Time controls">
            <IconButton
              position="above"
              label="Reset system"
              guide="Restart this scene from its initial conditions. Save a snapshot first if you want to keep your changes."
              click={() => choose(preset)}
            >
              <RotateCcw />
            </IconButton>
            <IconButton
              position="above"
              label="Rewind one checkpoint"
              guide="Undo the last saved change, such as a launch or a scene switch. This lights up when a checkpoint is available."
              disabled={!stats?.historyLength}
              click={restore}
            >
              <History />
            </IconButton>
            <span className="separator" />
            <IconButton
              position="above"
              label="Slower"
              guide="Slow playback by one speed setting."
              disabled={speedIdx === 0}
              click={() => setSpeed(speeds[Math.max(0, speedIdx - 1)])}
            >
              <Rewind />
            </IconButton>
            <IconButton
              position="above"
              styleName="play"
              guide="Freeze the simulation to inspect a moment or resume it at the selected speed."
              toggleLabel
              label={settings.paused ? 'Play' : 'Pause'}
              click={pause}
            >
              {settings.paused ? <Play /> : <Pause />}
            </IconButton>
            <IconButton
              position="above"
              label="Faster"
              guide="Advance to the next speed setting."
              disabled={speedIdx >= speeds.length - 1}
              click={() => setSpeed(speeds[Math.min(speeds.length - 1, speedIdx + 1)])}
            >
              <FastForward />
            </IconButton>
            <span className="separator" />
            <button
              className="speed"
              data-step={3}
              data-guide={
                preset === 'solar'
                  ? 'Change the pace of the planets or choose Watch Sun evolve. Compare Min gap with Peak to see how Earth’s orbit widens as the Sun loses mass. Now returns to today.'
                  : 'Choose a playback rate to study a close encounter in slow motion or speed through an orbit.'
              }
              aria-label="Playback speed"
              aria-expanded={menu === 'speed'}
              onClick={() => toggle('speed')}
            >
              {settings.watchSun ? 'Evolution' : speedLabel(settings.timeScale)}
              <ChevronDown />
            </button>
          </nav>
          <div className="shortcuts">
            <button
              className="discover"
              ref={discoveryButton}
              aria-label="Today’s discovery"
              title="Today’s discovery"
              aria-haspopup="dialog"
              data-guide="Discover a different object every day. In Gallery, search for TRAPPIST-1, open a flyby and swipe through the star and its seven planets. Tap the heart to save a favorite or the camera to share a postcard."
              onClick={() => {
                if (!tour.pressed()) setDiscovery({});
              }}
            >
              <Sparkles />
              <span>Today’s discovery</span>
              <span>Discover</span>
            </button>
            <button
              className="help"
              data-guide="Review keyboard shortcuts and camera gestures or replay the guided tour. Tap the scene to wake hidden controls."
              data-updated={guide.updated || undefined}
              aria-label="Controls"
              onClick={() => toggle('help')}
            >
              <Keyboard />
              <span>Controls</span>
              <CircleHelp />
            </button>
          </div>
        </footer>

        {!menu && !stats?.selected && tool.id !== 'focus' && (
          <div className="hint surface">
            {stats?.aim ? (
              <LaunchReadout aim={stats.aim} preset={preset} />
            ) : (
              <>
                {placing && (
                  <button onClick={() => toggle('builder')}>
                    <i className={'mini ' + settings.bodyClass} />
                    <span>{settings.customName || BODY_SPECS[settings.bodyClass].label}</span>
                    <ChevronDown />
                  </button>
                )}
                {tool.id === 'well' || tool.id === 'belt' || tool.id === 'orbit' ? (
                  <>
                    <button
                      className="reverse"
                      aria-pressed={settings.reverse}
                      onClick={() => change({ reverse: !settings.reverse })}
                    >
                      {tool.id === 'well'
                        ? settings.reverse
                          ? 'Repel'
                          : 'Attract'
                        : settings.reverse
                          ? 'Retrograde'
                          : 'Prograde'}
                    </button>
                    <span>
                      {tool.id === 'well' ? (settings.paused ? 'Hold to preview.' : 'Hold to apply force.')
                        : tool.id === 'orbit' ? 'Hold to preview.' : 'Drag to preview the belt.'}
                    </span>
                  </>
                ) : (
                  <span>{tool.hint}</span>
                )}
                <button aria-label="Exit tool" onClick={() => chooseTool('focus')}>
                  <X />
                </button>
              </>
            )}
          </div>
        )}
        {stats?.mission && !menu && (
          <OrbitChallenge mission={stats.mission} paused={settings.paused} retry={() => choose('challenge')} />
        )}
        {(menu === 'catalog' || companion) && simulation && stats?.solarView && (
          <CatalogPanel
            key={companion ? companion.host + '/' + companion.moon.name : 'catalog'}
            initialCompanion={companion}
            compare={(initial, from) => {
              if (!tour.pressed()) compare({ kind: 'size', initial, from });
            }}
            reference={stats.solarView.reference}
            watchSun={settings.watchSun}
            focus={stats.solarView.focus}
            select={(focus) => simulation.showCatalog(focus)}
            close={close}
            hosts={stats.solarView.bodies.map((b) => b.index)}
            days={days}
            center={stats.solarView.center}
            sun={stats.solarView.sun}
            jump={(day) => simulation.goToDay(day)}
            showOrbits={settings.showOrbits}
            enableOrbits={() => change({ showOrbits: true })}
            speed={settings.paused || settings.watchSun ? 0 : settings.timeScale}
            play={(rate) =>
              change({ timeScale: rate, paused: !settings.paused && !settings.watchSun && settings.timeScale === rate })
            }
          />
        )}
        {menu === 'date' && simulation && stats?.solarView && (
          <SolarDate
            engine={simulation}
            days={days}
            reference={stats.solarView.reference}
            close={close}
            evolve={showSun}
            watch={watch}
          />
        )}
        {menu === 'scenes' && (
          <Panel title="Systems" side="scenes" close={close}>
            {scenes.map(({ id, title, icon: Icon, description }) => (
              <button key={id} className="choice" aria-pressed={preset === id} onClick={() => choose(id)}>
                <Icon />
                <span>
                  {title}
                  <small>{description}</small>
                </span>
                {preset === id && <Check />}
              </button>
            ))}
            <button
              className="choice"
              aria-label="Star Wars galaxy"
              aria-haspopup="dialog"
              onClick={() => {
                if (!tour.pressed()) setMenu('star-wars');
              }}
            >
              <GalaxyIcon />
              <span>Star Wars galaxy<small>Track signals on 12 fictional worlds</small></span>
              <ChevronRight />
            </button>
          </Panel>
        )}
        {menu === 'help' && (
          <Panel title="Controls" close={close}>
            <button
              className="choice"
              onClick={() => {
                close();
                guide.replay();
              }}
            >
              <Orbit />
              <span>Replay tour</span>
            </button>
            {guide.updated && (
              <button
                className="choice"
                onClick={() => {
                  close();
                  guide.replay(true);
                }}
              >
                <Sparkles />
                <span>What’s new</span>
              </button>
            )}
            {website && <FieldGuideLink />}
            <SupportLink placement="controls" />
            <Help />
            {website && (
              <a className="choice" href="./privacy/" target="_blank" rel="noopener noreferrer"
                 title="Read the privacy policy in a new tab">
                <ShieldCheck /><span>Privacy policy</span><ExternalLink />
              </a>
            )}
          </Panel>
        )}
        {menu === 'speed' && (
          <Panel title="Speed" side="speeds" close={close}>
            {preset === 'solar' && <p className="note">1× advances {DAYS_PER_SECOND} days per second.</p>}
            {stats?.solarView?.reference && (
              <button className="choice solar-watch" aria-pressed={settings.watchSun} onClick={watch}>
                <Sun />
                Watch Sun evolve
              </button>
            )}
            {speeds.map((speed) => (
              <button
                className="choice"
                key={speed}
                aria-pressed={!settings.watchSun && speed === settings.timeScale}
                onClick={() => setSpeed(speed)}
              >
                {speedLabel(speed)}
                {!settings.watchSun && speed === settings.timeScale && <Check />}
              </button>
            ))}
          </Panel>
        )}
        {menu === 'builder' && (
          <Panel title={tool.title} side="builder" close={close}>
            <Builder {...shared} />
          </Panel>
        )}
        {menu === 'light' && (
          <Panel title="Light travel time" side="light-panel" close={close}>
            <LightTime bodies={stats?.solarView?.bodies ?? []} initial={stats?.selected?.solar?.index} />
          </Panel>
        )}
        {experiments && (
          <Panel title="Experiments" side="experiments" close={close}>
            {worldTools}
            {website && <FieldGuideLink />}
          </Panel>
        )}
        {menu === 'view' && simulation && (
          <ViewOptions
            engine={simulation}
            solarView={stats?.solarView}
            openStars={() => {
              setMenu('galaxy');
              setGalaxy('sky');
            }}
            openCatalog={() => setMenu('catalog')}
            {...shared}
          />
        )}
        {menu === 'settings' && stats && controls && (
          <Settings {...shared} {...controls} stats={stats}>
            <ScreensaverControls tour={tour} onStart={close} />
            {install && (
              <button className="primary" onClick={installApp}>
                <Download />
                Install Orbitona
              </button>
            )}
          </Settings>
        )}
        {menu === 'save' && controls && (
          <Panel title="Save and load" close={close}>
            <Library {...controls} title={scene.title} historyLength={stats?.historyLength ?? 0} />
          </Panel>
        )}
        {menu === 'share' && (
          <Panel title="Share simulation" close={close}>
            {shortLink && (
              <div className="segments" role="group" aria-label="Link type">
                <button aria-pressed={!full} onClick={() => setFull(false)}>Short view</button>
                <button aria-pressed={full} onClick={() => setFull(true)}>Exact snapshot</button>
              </div>
            )}
            <p className="note">
              {offline
                ? 'Send this code to someone with Orbitona. They can paste it into Save and load.'
                : shortLink && !full
                  ? 'Opens paused at this time and camera angle. Orbitona uses its calendar to place the planets.'
                  : 'This longer link saves the full simulation, including exact positions and velocities.'}
            </p>
            {shareError && !link ? <p role="alert">{shareError}</p> : (
              <>
                <input aria-label="Simulation link" value={link} readOnly onFocus={(e) => e.target.select()} />
                <button className="primary" disabled={!link} onClick={() => copy(link, link === shortLink)}>
                  <Copy />
                  {offline ? 'Copy snapshot code' : shortLink && !full ? 'Copy view link' : 'Copy simulation link'}
                </button>
              </>
            )}
            {!offline && (
              <button className="secondary" onClick={() => copy(appLink)}>
                <Orbit />Copy app link
              </button>
            )}
            {showAppLink && (
              <input aria-label="App link" value={appLink} readOnly autoFocus onFocus={(e) => e.target.select()} />
            )}
          </Panel>
        )}
        {menu === 'events' && (
          <Panel title="Cosmic events" side="builder" close={close}>
            <button
              className="choice"
              onClick={() => {
                simulation?.triggerCometShower();
                close();
              }}
            >
              <Sparkles />
              <span>
                Comet shower<small>Send ten comets through the system</small>
              </span>
            </button>
            <button
              className="choice"
              onClick={() => {
                simulation?.triggerRogueStar();
                close();
              }}
            >
              <Star />
              <span>
                Rogue star<small>Launch a star toward the center</small>
              </span>
            </button>
          </Panel>
        )}
        {!menu && stats?.selected && simulation && (
          <Inspector
            body={stats.selected}
            paused={settings.paused}
            pause={pause}
            canRewind={stats.historyLength > 0}
            worldTools={stats.selected.solar?.index !== undefined && worldTools}
            engine={simulation}
            close={() => simulation.clearSelection()}
            catalog={(group) => {
              simulation.showCatalog({ group, ...(group === 0 || group === 3 ? { center: true } : {}) });
              setMenu('catalog');
            }}
          />
        )}
        {toast && (
          <div role="status" className="toast surface">
            {toast}
          </div>
        )}
      </div>
      {guiding && stats && !error && <Guide guide={guide} />}
      {menu === 'star-wars' && simulation && (
        <StarWarsGalaxy
          engine={simulation}
          log={signalLog}
          close={() => {
            close();
            requestAnimationFrame(() => systemsButton.current?.focus({ preventScroll: true }));
          }}
        />
      )}
      {comparison && simulation && (
        <Comparison
          engine={simulation}
          initial={comparison.initial}
          close={() => {
            compare(undefined);
            requestAnimationFrame(() => comparison.from.focus({ preventScroll: true }));
          }}
        />
      )}
      {evolution && simulation && (
        <StellarEvolution
          engine={simulation}
          initial={evolution}
          finding={finding}
          openFinder={openFinder}
          close={() => setEvolution(null)}
          live={
            !galaxy
              ? (age) => {
                  setEvolution(null);
                  simulation.watchSun({ day: ageDay(age), playing: false });
                }
              : undefined
          }
        />
      )}
      {finding && (
        <ObjectFinder scene={simulation?.searchBodies} select={explore} close={() => setFinding(false)} />
      )}
      {discovering && simulation && (
        <Discoveries
          key={discovery.hash}
          card={discovery.card}
          engine={simulation}
          favorites={favoriteFlybys}
          close={() => {
            closeDiscovery();
            requestAnimationFrame(() => discoveryButton.current?.focus({ preventScroll: true }));
          }}
          explore={(subject) => explore(tourTarget(subject))}
        />
      )}
      {tour.queue && simulation && (
        <Screensaver
          engine={simulation}
          queue={tour.queue}
          details={tour.details}
          explore={(subject) => explore(tourTarget(subject))}
          pressed={tour.pressed}
        />
      )}
      {/* The first tap wakes the interface without sending a launch, selection or deletion to the canvas. */}
      {idle && <div className="wake-controls" aria-hidden="true" />}
      {hide && (
        <button className="show-hud icon" aria-label="Show controls" onClick={() => setHide(false)}>
          <Fullscreen />
        </button>
      )}
      {banner && <AppBanner dock={dock} ready={!!stats && preset !== 'challenge' && tool.id === 'focus'} />}
    </main>
  );
}
