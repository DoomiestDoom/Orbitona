import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type {
  BodyClass,
  CatalogFocus,
  CameraPreset,
  EngineSettings,
  EngineStats,
  GalaxyView,
  ScenePresetId,
  SelectedBodyInfo,
} from '../types';
import { createBodyArt, updateBodyArt, updateSunArt, disposeBodyArt, solarSpin } from './bodyArt';
import { defaults } from '../types';
import { populate, framing, pace, resizeOverview } from './presets';
import { captureSnapshot, RewindBuffer, type Checkpoint, type Snapshot } from './snapshots';
import { Sky, OrbitOverlay, type SkyMode } from './sky';
import { previewDrop } from './orbitDrop';
import { advanceMission, completed, missionReading, startMission } from './orbitChallenge';
import { BeltGuide, DRAG_SPEED, DropGuide, LaunchGuide, TAP_RADIUS, WellGuide } from './launchGuide';
import { beltCapacity, beltSeeds, planBelt } from './asteroidBelt';
import { addWellAcceleration, strongestWellEffect, wellStrength } from './gravityWell';
import { inspectorPrimary, nudgeVelocity, speedPreview } from './inspector';
import { ExoScene, type VisitOptions } from './exoScene';
import { DiscoveryScene, TourScene, type TourOverlay } from './tourScene';
import type { TourQueue } from './tourQueue';
import { SizeScene } from './sizeScene';
import type { SceneBody, TourTarget } from './tourTarget';
import { FlightView } from './flightView';
import { GalaxyField } from './galaxyField';
import { advanceDisk, distantGroups, encodeGalaxyState } from './galaxy';
import { HdrOutput } from './hdr';
import type { EvolutionScene } from './evolutionScene';
import type { FlightOptions } from './flightPaths';
import { SoundEngine } from './sound';
import {
  bounce,
  circularVelocity,
  describeOrbit,
  forecast,
  gravity,
  integrate,
  integrateSolar,
  SOLAR_STEP,
  merge,
  touching,
} from './physics';

import { BASE_G, DAYS_PER_UNIT, solarRadius, KM_PER_UNIT, SUN_MASS } from './solar';
import { systemFraming, systemViewport } from './tnoView';
import { catalogFit, SolarCatalog } from './solarCatalog';
import { alignSolarFrame, massCenter } from './solarCenter';
import { solarReadings } from './lightTime';
import { moonAt, moonMonth, moonPhase } from './moonPhase';
import { PlanetPaths } from './planetPaths';
import { PlanetCalendar, PlaybackClock, validDay, LAST_DAY, MAX_DAY, REAL_TIME, todayTDB } from './calendar';
import { setFuture } from './solarFuture';
import { SOLAR_DATA } from './solarData';
import { advanceSun, solarEnd, solarSample, FUTURE_ANCHOR_END, isEngulfed } from './liveSun';
import { solarFrame } from './solarRotation';
import epochFile from './planetEpochs.bin?url&inline';
const sunRadius = SOLAR_DATA[0].radiusKm / KM_PER_UNIT;
export const calendar = new PlanetCalendar(
  Uint8Array.from(atob(epochFile.slice(epochFile.indexOf(',') + 1)), (c) => c.charCodeAt(0)),
);
const MAX_BODIES = 185;
const MAX_TRAIL_POINTS = 260;
const trailPeriodsDays = [4333, 88, 225, 365, 687, 4333, 10759, 30689, 60182, 27];
const GRID_SIZE = 160;
const GRID_SEGMENTS = 68;
const PREDICT_STEPS = 170;

export interface BodyBlueprint {
  mass: number;
  radius: number;
  label: string;
}

export const BODY_SPECS: Record<BodyClass, BodyBlueprint> = {
  asteroid: { mass: 0.12, radius: 0.28, label: 'Asteroid' },
  moon: { mass: 0.45, radius: 0.42, label: 'Moon' },
  planet: { mass: 3.2, radius: 0.82, label: 'Planet' },
  giant: { mass: 20, radius: 1.42, label: 'Gas Giant' },
  star: { mass: 420, radius: 2.55, label: 'Star' },
  blackhole: { mass: 1150, radius: 1.95, label: 'Black Hole' },
};

export interface CelestialBody {
  galaxyIndex?: 0 | 1;
  solarIndex?: number;
  displayRadius: number;
  initialRadius: number;
  paletteIdx?: number;
  starVariant?: number;
  hasRings?: boolean;
  id: number;
  name: string;
  bodyClass: BodyClass;
  color: string;
  mass: number;
  radius: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  acc: THREE.Vector3;
  spinSpeed: number;
  group: THREE.Group;
  coreMesh: THREE.Mesh;
  trailLine: THREE.Line;
  trailPos: Float32Array;
  trailCol: Float32Array;
  trailPoints: THREE.Vector3[];
  lastTrailPos: THREE.Vector3;
  age: number;
  isComet?: boolean;
  tailMesh?: THREE.Mesh;
}

interface ShockwaveFX {
  mesh: THREE.Mesh;
  age: number;
  maxAge: number;
  maxScale: number;
}

interface SparkFX {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
}

const PLANET_NAMES = [
  'Aurelia',
  'Kepler',
  'Hyperion',
  'Lyra',
  'Vesper',
  'Orpheus',
  'Calypso',
  'Nereid',
  'Thalassa',
  'Zephyr',
  'Oberon',
  'Titania',
  'Elysium',
  'Nova',
  'Solara',
  'Draco',
  'Cygnus',
  'Altair',
  'Ceres',
  'Vesta',
  'Pallas',
  'Callisto',
  'Europa',
  'Enceladus',
];

function bodyFit(aspect: number) {
  return Math.max(1, 0.85 / aspect);
}

export class OrbitalEngine {
  private container: HTMLElement;
  private viewSize = new ResizeObserver(() => {
    // Entering or leaving screensaver changes the available space even when
    // the browser window stays put. Never reframe twice on a window resize.
    const canvas = this.renderer.domElement;
    if (this.container.clientWidth !== canvas.clientWidth || this.container.clientHeight !== canvas.clientHeight)
      this.onResize();
  });
  private renderer: THREE.WebGLRenderer;
  readonly hdr: HdrOutput;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;

  public sound = new SoundEngine();
  public timelineFrame: { top: number; bottom: number; left: number; right: number } | null = null;

  private bodies: CelestialBody[] = [];
  // Keep the ten reference particles in ephemeris order for date changes
  // and snapshots. Render, pick and simulate only surviving bodies.
  private referenceSet?: CelestialBody[];
  private nextId = 1;
  private nameCounter = 0;
  private currentPreset: ScenePresetId = 'solar';

  private settings = { ...defaults };
  private reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private history = new RewindBuffer();
  private checkpointTime = 0;
  private buildingScene = false;
  private mission = startMission([]);
  private dragStart = new THREE.Vector2();
  private activePointer: number | null = null;
  private touches = new Set<number>();
  private sky: Sky;
  private galaxy?: GalaxyField;
  private flight?: FlightView;
  private visit?: ExoScene;
  private tour?: TourScene | DiscoveryScene;
  private sizeComparison?: SizeScene;
  private evolution?: EvolutionScene;
  private overlay: OrbitOverlay;
  private approachInstant?: number;
  private catalog: SolarCatalog;
  private catalogFocus: CatalogFocus | null = null;
  private reference = false;

  // Spacetime gravity-well grid (clean quad-only LineSegments)
  private gridMesh: THREE.LineSegments;
  private gridGeo: THREE.BufferGeometry;
  private gridBaseXZ: Float32Array;
  private gridRadialFade: Float32Array;

  // Velocity & Force vector lines
  private velVectorLines: THREE.LineSegments;
  private accVectorLines: THREE.LineSegments;

  // Interactive pointer & aiming helpers
  private raycaster = new THREE.Raycaster();
  private pointerNDC = new THREE.Vector2();
  private orbitalPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private pointerDown = false;
  private pointerShift = false;
  private aimStart = new THREE.Vector3();
  private aimCurrent = new THREE.Vector3();
  private aim: EngineStats['aim'] = null;

  private ghostSphere: THREE.Mesh;
  private launchGuide: LaunchGuide;
  private predictLine: THREE.Line;
  private predictPosArray = new Float32Array(PREDICT_STEPS * 3);
  private dropGuide: DropGuide;
  private beltGuide: BeltGuide;
  private beltPattern: ReturnType<typeof beltSeeds> = [];
  private wellGuide: WellGuide;
  private well: 'preview' | 'applied' | null = null;
  private wellPos = new THREE.Vector3();
  private selectionRing: THREE.Mesh;

  // Camera follow & transitions
  private selectedBodyId: number | null = null;
  // Keep the framing mode stable even if a resize crosses the close-up distance.
  private bodyView = false;
  private lastTrackedPos = new THREE.Vector3();
  private camLerpTarget: { pos: THREE.Vector3; look: THREE.Vector3 } | null = null;
  private shakeIntensity = 0;

  // FX
  private shockwaves: ShockwaveFX[] = [];
  private sparks: SparkFX[] = [];
  private shockwaveGeo = new THREE.RingGeometry(0.7, 1.0, 40);
  private sparkGeo = new THREE.SphereGeometry(0.18, 6, 6);

  // Loop & stats
  private rafId = 0;
  private lastFrameTime = performance.now();
  private suspendedAt?: number;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private currentFps = 60;
  private simTime = 0;
  private clock = new PlaybackClock();
  private mergers = 0;
  private lastNote: string | null = null;
  private eventBanner: string | null = null;
  private eventSeq = 0;
  private lastStatsPush = 0;
  private onStats: (stats: EngineStats) => void;
  private onSettingsSync?: (patch: Partial<EngineSettings>) => void;

  constructor(
    container: HTMLElement,
    onStats: (stats: EngineStats) => void,
    onSettingsSync?: (patch: Partial<EngineSettings>) => void,
    openCatalog?: (visible?: boolean) => void,
  ) {
    this.container = container;
    this.onStats = onStats;
    this.onSettingsSync = onSettingsSync;

    // 1. Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    container.appendChild(this.renderer.domElement);
    this.hdr = new HdrOutput(this.renderer.domElement);

    // 2. Deep-Space Scene
    this.scene = new THREE.Scene();
    this.sky = new Sky(this.scene);

    // 3. Camera & OrbitControls
    const aspect = container.clientWidth / Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(31, aspect, 0.1, 1800);
    this.camera.position.set(0, 42, 54);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.reduceMotion;
    this.controls.addEventListener('start', () => {
      this.camLerpTarget = null;
    });
    this.controls.dampingFactor = 0.07;
    this.controls.minDistance = 6;
    this.controls.maxDistance = 600;
    this.controls.minPolarAngle = 0.03;
    this.controls.maxPolarAngle = Math.PI - 0.04;
    this.controls.mouseButtons = {
      LEFT: THREE.MOUSE.ROTATE,
      MIDDLE: THREE.MOUSE.PAN,
      RIGHT: THREE.MOUSE.ROTATE,
    };

    this.catalog = new SolarCatalog(this.scene, container, (focus) => {
      this.showCatalog(focus);
      openCatalog?.();
    });
    this.overlay = new OrbitOverlay(this.scene, container, (id) => {
      if (this.catalogFocus?.center) openCatalog?.(false);
      this.select(id);
    });

    // 6. Dynamic 3D Spacetime Curvature Grid (diagonal-free quad fabric with radial edge fade)
    const vertsPerSide = GRID_SEGMENTS + 1;
    const count = vertsPerSide * vertsPerSide;
    const gridPositions = new Float32Array(count * 3);
    const gridColors = new Float32Array(count * 3);
    this.gridBaseXZ = new Float32Array(count * 2);
    this.gridRadialFade = new Float32Array(count);

    const halfGrid = GRID_SIZE / 2;
    const cellStep = GRID_SIZE / GRID_SEGMENTS;
    let vIdx = 0;
    for (let iz = 0; iz < vertsPerSide; iz++) {
      const z = -halfGrid + iz * cellStep;
      for (let ix = 0; ix < vertsPerSide; ix++) {
        const x = -halfGrid + ix * cellStep;
        gridPositions[vIdx * 3] = x;
        gridPositions[vIdx * 3 + 1] = -4.2;
        gridPositions[vIdx * 3 + 2] = z;
        this.gridBaseXZ[vIdx * 2] = x;
        this.gridBaseXZ[vIdx * 2 + 1] = z;
        const rNorm = Math.hypot(x, z) / (halfGrid * 0.96);
        this.gridRadialFade[vIdx] = rNorm >= 1 ? 0 : Math.pow(1 - rNorm * rNorm, 1.5);
        vIdx++;
      }
    }

    const lineIndices: number[] = [];
    for (let iz = 0; iz < vertsPerSide; iz++) {
      for (let ix = 0; ix < vertsPerSide; ix++) {
        const a = iz * vertsPerSide + ix;
        if (ix < GRID_SEGMENTS) {
          lineIndices.push(a, a + 1);
        }
        if (iz < GRID_SEGMENTS) {
          lineIndices.push(a, a + vertsPerSide);
        }
      }
    }

    this.gridGeo = new THREE.BufferGeometry();
    this.gridGeo.setAttribute('position', new THREE.BufferAttribute(gridPositions, 3));
    this.gridGeo.setAttribute('color', new THREE.BufferAttribute(gridColors, 3));
    this.gridGeo.setIndex(lineIndices);

    const gridMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.44,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.gridMesh = new THREE.LineSegments(this.gridGeo, gridMat);
    this.scene.add(this.gridMesh);
    this.gridMesh.visible = this.settings.showGrid;

    // 7. Velocity & Gravity Vector Overlay Buffers
    const maxVecVerts = MAX_BODIES * 2;
    const velGeo = new THREE.BufferGeometry();
    velGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(maxVecVerts * 3), 3));
    velGeo.setDrawRange(0, 0);
    this.velVectorLines = new THREE.LineSegments(
      velGeo,
      new THREE.LineBasicMaterial({ color: '#ffd7a5', transparent: true, opacity: 0.85 }),
    );
    this.velVectorLines.frustumCulled = false;
    this.scene.add(this.velVectorLines);

    const accGeo = new THREE.BufferGeometry();
    accGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(maxVecVerts * 3), 3));
    accGeo.setDrawRange(0, 0);
    this.accVectorLines = new THREE.LineSegments(
      accGeo,
      new THREE.LineBasicMaterial({ color: '#FFB703', transparent: true, opacity: 0.85 }),
    );
    this.accVectorLines.frustumCulled = false;
    this.scene.add(this.accVectorLines);
    this.velVectorLines.visible = this.accVectorLines.visible = false;

    // 8. Interactive Visual Helpers
    this.ghostSphere = new THREE.Mesh(
      new THREE.SphereGeometry(1, 20, 20),
      new THREE.MeshBasicMaterial({
        color: '#ffd7a5',
        transparent: true,
        opacity: 0.45,
        wireframe: true,
      }),
    );
    this.ghostSphere.visible = false;
    this.scene.add(this.ghostSphere);

    this.launchGuide = new LaunchGuide(container);

    const predGeo = new THREE.BufferGeometry();
    predGeo.setAttribute('position', new THREE.BufferAttribute(this.predictPosArray, 3));
    predGeo.setDrawRange(0, 0);
    this.predictLine = new THREE.Line(
      predGeo,
      new THREE.LineBasicMaterial({
        color: '#10B981',
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.predictLine.visible = false;
    this.predictLine.frustumCulled = false;
    this.scene.add(this.predictLine);

    this.dropGuide = new DropGuide(container);
    this.beltGuide = new BeltGuide(container);
    this.wellGuide = new WellGuide(container);

    // Selection reticle ring
    this.selectionRing = new THREE.Mesh(
      new THREE.RingGeometry(1.29, 1.34, 96),
      new THREE.MeshBasicMaterial({
        color: '#ffd7a5',
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.selectionRing.visible = false;
    this.scene.add(this.selectionRing);

    // 9. Bind events
    this.bindEvents();

    // 10. Open at the current instant without adding the reference epoch to rewind.
    this.loadPreset('solar', false);
    const now = todayTDB();
    if (validDay(now)) this.applySolarDay(now, true);
    if (this.reduceMotion) {
      this.updateSettings({ paused: true });
      this.onSettingsSync?.({ paused: true });
    }

    // 11. Start simulation loop
    this.lastFrameTime = performance.now();
    this.loop();
  }

  // A centered view can follow the reconstructed planet or moon. Preserve
  // the absolute target if the sender panned away or is still flying in.
  public get centeredOnSubject() {
    // OrbitControls normalizes its target on update. Ignore roundoff far
    // below a screen pixel so a stationary close-up stays centered.
    return (this.selectedBodyId !== null || !!this.catalogFocus) &&
      this.controls.target.distanceTo(this.lastTrackedPos) <= this.controls.getDistance() * 1e-6;
  }

  public snapshot() {
    return captureSnapshot({
      preset: this.currentPreset,
      catalog: this.catalogFocus ?? undefined,
      galaxyState: this.galaxy ? encodeGalaxyState(this.galaxy.state) : undefined,
      galaxyView: this.galaxy?.view,
      reference: this.currentPreset === 'solar' ? this.reference : undefined,
      settings: this.settings,
      simTime: this.simTime,
      mergers: this.mergers,
      nextId: this.nextId,
      nameCounter: this.nameCounter,
      selectedBodyId: this.selectedBodyId,
      position: this.camera.position,
      target: this.controls.target,
      bodies: this.referenceSet ?? this.bodies,
      mission: this.currentPreset === 'challenge' ? this.mission : undefined,
    });
  }

  private checkpoint(action?: string) {
    this.history.record(this.snapshot(), action);
    this.checkpointTime = performance.now();
  }

  public get checkpoints() {
    return this.history.checkpoints;
  }

  public rewind(checkpoint?: Checkpoint) {
    const previous = checkpoint ? this.history.rewindTo(checkpoint) : this.history.rewind();
    if (!previous) return false;
    this.restore(previous, true);
    return true;
  }

  public restore(state: Snapshot & { centered?: true }, rewinding = false) {
    if (!rewinding) this.checkpoint('loading a simulation');
    this.resetScene();
    this.currentPreset = state.preset;
    this.updateSettings({ ...state.settings, paused: true });
    this.onSettingsSync?.(this.settings);
    this.buildingScene = true;
    for (const saved of state.bodies) {
      this.nextId = saved.id;
      const body = this.spawnBody(
        saved.bodyClass,
        new THREE.Vector3(...saved.pos),
        new THREE.Vector3(...saved.vel),
        state.reference && saved.solarIndex === 0 ? { ...saved, radius: sunRadius } : saved,
      );
      body.age = saved.age;
      body.spinSpeed = saved.spinSpeed;
      body.coreMesh.rotation.y = saved.rotation;
      if (state.selectedBodyId === saved.id) {
        this.selectedBodyId = saved.id;
        this.lastTrackedPos.copy(body.pos);
      }
    }
    this.buildingScene = false;
    this.nextId = state.nextId;
    this.nameCounter = state.nameCounter;
    this.mergers = state.mergers;
    this.simTime = state.simTime;
    if (state.galaxyState) {
      this.galaxy = new GalaxyField(this.scene, BASE_G * this.settings.gravityG, state.galaxyState);
      if (state.galaxyView) this.galaxy.view = state.galaxyView;
    }
    this.reference = state.reference ?? false;
    if (this.reference && this.simTime * DAYS_PER_UNIT > MAX_DAY)
      this.placeReference(this.simTime * DAYS_PER_UNIT);
    else this.computeAccelerations();
    if (state.catalog) {
      const target = this.catalog.target(
        state.catalog,
        this.bodies,
        this.simTime * DAYS_PER_UNIT,
        this.camera.aspect,
        this.reference,
        this.settings.watchSun,
      );
      if (target) {
        this.catalogFocus = state.catalog;
        this.lastTrackedPos.copy(target.look);
      }
    }
    if (this.currentPreset === 'challenge') {
      const saved = state.mission;
      this.mission = saved && (saved.target !== null || completed(saved))
        ? { ...saved }
        : startMission(this.bodies);
    }
    this.aimCamera();
    if (this.catalogFocus) this.controls.minDistance = 1e-10;
    this.camera.position.fromArray(state.position);
    this.controls.target.fromArray(state.target);
    if (state.centered && (this.selectedBodyId !== null || this.catalogFocus)) {
      this.controls.target.copy(this.lastTrackedPos);
      this.camera.position.add(this.controls.target);
    }
    this.bodyView = this.currentPreset === 'solar' && this.controls.getDistance() < 5;
    this.controls.update();
  }

  private editSolar() {
    if (!this.reference) return;
    this.reference = false;
    this.releaseHidden();
    if (this.settings.timeScale > 5) {
      this.settings.timeScale = 1;
      this.onSettingsSync?.({ timeScale: 1 });
    }
  }

  private releaseHidden() {
    if (this.referenceSet) {
      for (const b of this.referenceSet) if (!this.bodies.includes(b)) this.removeBody(b);
      this.referenceSet = undefined;
    }
    if (this.settings.watchSun) {
      this.settings.watchSun = false;
      this.onSettingsSync?.({ watchSun: false });
    }
  }

  private placeReference(day: number, announce = false) {
    const all = this.referenceSet ?? this.bodies;
    const sun = all[0];
    const sample = day > FUTURE_ANCHOR_END ? solarSample(day) : null;
    sun.mass = SUN_MASS;
    sun.radius = sunRadius * (sample?.radius ?? 1);
    updateSunArt(sun.group, sample);
    if (day > MAX_DAY) setFuture(all, day, this.settings.watchSun);
    else calendar.set(all, day);

    if (!this.referenceSet && !all.some((b) => isEngulfed(b.solarIndex!, day))) return;
    const active = all.filter((b) => !isEngulfed(b.solarIndex!, day));
    if (active.length === this.bodies.length) return;
    const lost = this.bodies.filter((b) => !active.includes(b));
    this.referenceSet = active.length === all.length ? undefined : all;
    this.bodies = active;
    for (const b of all) {
      if (active.includes(b)) {
        if (!this.flight) b.group.visible = true;
      } else {
        b.group.visible = b.trailLine.visible = false;
        this.overlay.remove(b.id);
      }
    }
    if (lost.some((b) => b.id === this.selectedBodyId)) this.solarRegion(true);
    if (announce && lost.length) this.pushEvent('Sun engulfed ' + lost.map((b) => b.name).join(' and '));
  }

  // This is the same simulation and calendar. Only the pace and the
  // visual orbital phases are compressed to keep brief events readable.
  public watchSun({
    day,
    playing = true,
    checkpoint = true,
    reframe = true,
  }: {
    day?: number;
    playing?: boolean;
    checkpoint?: boolean;
    reframe?: boolean;
  } = {}) {
    if (!this.reference) return;
    if (checkpoint) this.checkpoint('Watch Sun');
    const current = this.simTime * DAYS_PER_UNIT;
    const start = day ?? (current >= solarEnd - 1 || current < 0 ? todayTDB() : current);
    const changes = { watchSun: true, paused: !playing, tool: 'focus' } as const;
    this.updateSettings(changes);
    this.onSettingsSync?.(changes);
    this.seekReference(THREE.MathUtils.clamp(start, 0, solarEnd));
    if (reframe) this.solarRegion(true);
  }

  public moonMonth(day: number) {
    return moonMonth(calendar, day);
  }

  public previewMoon(day: number) {
    return moonAt(calendar, day);
  }

  public previewPaths() {
    return new PlanetPaths(calendar);
  }

  public goToApproach(day: number, index: number) {
    if (!validDay(day) || day > MAX_DAY || ![1, 2, 4, 5, 6, 7, 8].includes(index)) return;
    this.goToDay(day);
    this.clearSelection();
    this.approachInstant = this.simTime;
    const earth = this.bodies.find((b) => b.solarIndex === 3)!;
    const planet = this.bodies.find((b) => b.solarIndex === index)!;
    // View across the Earth–planet line, with Earth on the left. Fit the
    // pair together even on a narrow phone, keeping the actual positions.
    const line = planet.pos.clone().sub(earth.pos);
    const span = Math.min(0.55 * this.camera.aspect, 0.9);
    const distance = line.length() / (2 * span * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)));
    const offset = new THREE.Vector3(-line.z, line.length() * 1.5, line.x).setLength(distance);
    this.controls.target.copy(earth.pos).lerp(planet.pos, 0.5);
    this.camera.position.copy(this.controls.target).add(offset);
    this.controls.update();
  }

  private liveMoon() {
    const day = this.simTime * DAYS_PER_UNIT;
    if (!this.reference || !validDay(day) || day > MAX_DAY) return;
    const position = (index: number) => this.bodies.find((b) => b.solarIndex === index)?.pos;
    const sun = position(0);
    const earth = position(3);
    const moon = position(9);
    if (sun && earth && moon) return moonPhase(sun, earth, moon);
  }

  public goToDay(day: number, live = false) {
    if (!validDay(day)) return;
    this.checkpoint('date change');
    if (!this.reference) this.loadPreset('solar', false);
    this.applySolarDay(day, live);
  }

  private applySolarDay(day: number, live: boolean) {
    const changes = { paused: !live, watchSun: false, timeScale: live ? REAL_TIME : this.settings.timeScale };
    this.updateSettings(changes);
    this.onSettingsSync?.(changes);
    this.seekReference(day);
  }

  private seekReference(day: number) {
    this.placeReference(day);
    this.simTime = day / DAYS_PER_UNIT;
    for (const b of this.bodies) {
      b.coreMesh.rotation.y = solarFrame(b.solarIndex!).meridian + ((b.spinSpeed * day) % (2 * Math.PI));
      b.trailPoints = [b.pos.clone()];
      b.lastTrailPos.copy(b.pos);
    }
    this.lastFrameTime = performance.now();
    this.lastStatsPush = 0;
  }

  public showCatalog(focus: CatalogFocus | null) {
    if (!focus) return this.solarRegion(false);
    if (this.settings.watchSun && focus.group === 0) this.applySolarDay(this.simTime * DAYS_PER_UNIT, false);
    if (focus.group === 0 && this.catalogFocus?.group === 0) {
      // Reopening the panel preserves both the saved interval and the camera.
      if (focus.sunYears !== undefined) this.catalogFocus = focus;
      return;
    }
    this.clearSelection();
    const target = this.catalog.target(
      focus,
      this.bodies,
      this.simTime * DAYS_PER_UNIT,
      this.camera.aspect,
      this.reference,
      this.settings.watchSun,
    );
    if (!target) return;
    const changes =
      focus.group === 'main'
        ? { mainBelt: true }
        : focus.group === 'kuiper'
          ? { kuiperBelt: true, ...(focus.system ? { showMoons: true } : {}) }
          : focus.group === 0
            ? {}
            : { showMoons: true };
    this.updateSettings(changes);
    this.onSettingsSync?.(changes);
    this.catalogFocus = focus;
    this.lastTrackedPos.copy(target.look);
    this.camLerpTarget = { pos: target.offset.add(target.look), look: target.look };
  }

  public updateSettings(patch: Partial<EngineSettings>) {
    if (patch.gravityG !== undefined && patch.gravityG !== this.settings.gravityG) this.editSolar();
    if (this.settings.watchSun && patch.timeScale !== undefined && patch.watchSun === undefined) {
      this.settings.watchSun = false;
      this.onSettingsSync?.({ watchSun: false });
      if (this.reference) this.seekReference(this.simTime * DAYS_PER_UNIT);
    }
    if (
      this.catalogFocus &&
      (this.catalogFocus.group === 'main'
        ? patch.mainBelt === false
        : this.catalogFocus.group === 'kuiper'
          ? patch.kuiperBelt === false || (this.catalogFocus.system && patch.showMoons === false)
          : this.catalogFocus.group !== 0 && patch.showMoons === false)
    )
      this.clearSelection();
    if (
      (this.settings.tool === 'orbit' || this.well) &&
      patch.reverse !== undefined && patch.reverse !== this.settings.reverse
    ) {
      this.pointerShift = !this.pointerShift;
    }
    this.settings = { ...this.settings, ...patch };
    if (patch.showGrid !== undefined) {
      this.gridMesh.visible = patch.showGrid;
    }
    if (patch.showTrails !== undefined) {
      for (const b of this.bodies) {
        b.trailLine.visible = patch.showTrails;
      }
    }
    if (patch.showVectors !== undefined) {
      this.velVectorLines.visible = patch.showVectors;
      this.accVectorLines.visible = patch.showVectors;
    }
    if (patch.soundEnabled !== undefined) {
      this.sound.setEnabled(patch.soundEnabled);
    }
    if (patch.soundPatch !== undefined) {
      this.sound.setPatch(patch.soundPatch);
    }
    if (patch.gravityG !== undefined) this.computeAccelerations();
    if (patch.tool !== undefined) {
      const navigating = patch.tool === 'focus';
      this.controls.mouseButtons.LEFT = navigating ? THREE.MOUSE.ROTATE : null;
      this.controls.touches.ONE = navigating ? THREE.TOUCH.ROTATE : null;
      this.activePointer = null;
      this.pointerDown = false;
      const applied = this.well === 'applied';
      this.well = null;
      if (applied) this.computeAccelerations();
      this.wellGuide.hide();
      this.ghostSphere.visible = false;
      this.launchGuide.hide();
      this.predictLine.visible = false;
      this.dropGuide.hide();
      this.beltGuide.hide();
      this.beltPattern = [];
      this.aim = null;
    }
  }

  public setCameraPreset(preset: CameraPreset) {
    this.clearSelection();
    const look = this.computeBarycenter();
    this.camLerpTarget = { pos: framing(this.currentPreset, this.camera.aspect, preset).add(look), look };
  }

  public setGalaxyView(view: GalaxyView) {
    if (this.galaxy) this.galaxy.view = view;
  }

  public solarRegion(inner: boolean) {
    this.clearSelection();
    const look = this.bodies.find((b) => b.solarIndex === 0)?.pos.clone() ?? this.computeBarycenter();
    const offset = this.solarOffset(inner);
    this.camLerpTarget = { pos: look.clone().add(offset), look };
  }

  private solarOffset(inner: boolean) {
    const offset = framing('solar', this.camera.aspect, inner ? 'inner' : 'angled');
    if (!this.reference) return offset;
    if (!inner) return offset.multiplyScalar(SUN_MASS / this.bodies[0].mass);
    if (this.settings.watchSun) {
      // Both inner planets reach perihelion near -Z. A side-on view
      // keeps them visible against the stellar limb just before contact.
      const length = offset.length() * 1.48;
      return offset.set(1, 0.8, -0.3).setLength(length);
    }
    return offset.multiplyScalar(Math.sqrt(SUN_MASS / this.bodies[0].mass));
  }

  public lunarView() {
    this.showCatalog({ group: 3, center: true });
  }

  get skyMode() {
    return this.sky.mode;
  }
  set skyMode(mode: SkyMode) {
    this.sky.mode = mode;
  }

  public startTour(queue: TourQueue, overlay: TourOverlay) {
    this.showPreview(new TourScene(queue, overlay));
  }

  public startDiscovery() {
    const scene = new DiscoveryScene(this.renderer);
    this.showPreview(scene);
    return scene;
  }

  public startSizeComparison() {
    const scene = new SizeScene();
    this.showPreview(scene);
    return scene;
  }

  public get sceneSuspended() {
    return this.suspendedAt !== undefined;
  }

  // Gravity drop and the rewind picker cover the orbital scene. Freeze it
  // without changing play state or counting time spent in either dialog.
  public setSceneSuspended(active: boolean) {
    const now = performance.now();
    if (active) this.suspendedAt = now;
    else if (this.suspendedAt !== undefined) {
      // A restore resets the timer while the picker is still open.
      this.checkpointTime = Math.min(now, this.checkpointTime + (now - this.suspendedAt));
      this.suspendedAt = undefined;
    }
    this.lastFrameTime = now;
  }

  private showPreview(scene: TourScene | DiscoveryScene | SizeScene) {
    // A comparison can cover a discovery. Keep its flyby, textures and
    // clock alive without advancing the simulation beneath either view.
    if (scene instanceof SizeScene) this.sizeComparison = scene;
    else this.tour = scene;
    this.clearDropHover();
    this.controls.enabled = false;
    this.flight?.suspend(true);
  }

  public setEvolution(scene?: EvolutionScene) {
    this.evolution = scene;
    // The overlay intercepts pointer input. Leave the live orbit, camera,
    // gravity integrator and current date in place while previewing ages.
    this.lastFrameTime = performance.now();
    if (!scene) this.visit?.resume(this.lastFrameTime);
  }

  public stepTour(direction: -1 | 1) {
    if (this.tour instanceof TourScene) this.tour.step(direction);
  }

  public endTour() {
    if (!this.tour) return;
    this.tour.dispose();
    this.tour = undefined;
    this.resumeAfterPreview();
  }

  public endSizeComparison() {
    if (!this.sizeComparison) return;
    this.sizeComparison.dispose();
    this.sizeComparison = undefined;
    this.tour?.resetTime();
    this.resumeAfterPreview();
  }

  private resumeAfterPreview() {
    if (this.tour || this.sizeComparison) return;
    this.controls.enabled = !this.flight;
    this.flight?.suspend(!!this.visit);
    this.lastFrameTime = performance.now();
    this.visit?.resume(this.lastFrameTime);
  }

  public get isReference() {
    return this.reference;
  }

  // The unedited reference bodies are already covered by the object catalog.
  public get searchBodies(): readonly SceneBody[] | undefined {
    return this.reference ? undefined : this.bodies;
  }

  public exploreTourTarget(target: TourTarget) {
    this.endTour();
    this.setFlight(null);
    // The native catalogs require the reference Solar System. A date jump
    // records the sandbox before rebuilding it, so Rewind can bring it back.
    const checkpoint = target.kind !== 'scene' && !this.reference;
    if (checkpoint) this.goToDay(todayTDB());
    if (target.kind === 'body' && this.reference && isEngulfed(target.index, this.simTime * DAYS_PER_UNIT)) {
      this.goToDay(todayTDB());
      this.pushEvent(SOLAR_DATA[target.index].name + ' was engulfed. Showing today. Rewind to return.');
    }
    this.lastStatsPush = 0;
    if (target.kind === 'visit') return checkpoint;

    const settings = { tool: 'focus', reverse: false, paused: true } as const;
    this.updateSettings(settings);
    this.onSettingsSync?.(settings);
    if (target.kind === 'catalog') this.showCatalog(target.focus);
    else {
      const body = this.bodies.find((b) =>
        target.kind === 'scene' ? b === target.body : b.solarIndex === target.index,
      );
      if (body) {
        this.select(body.id);
        this.focusSelected();
      }
    }
    // Arrive directly without interpolating from the old scene's camera.
    if (this.camLerpTarget) {
      this.camera.position.copy(this.camLerpTarget.pos);
      this.controls.target.copy(this.camLerpTarget.look);
      this.camLerpTarget = null;
    }
    return checkpoint;
  }

  public startVisit(options: VisitOptions) {
    this.flight?.suspend(true);
    this.visit = new ExoScene(this.renderer.domElement, options, this.skyMode);
    return this.visit;
  }

  public endVisit() {
    if (!this.visit) return;
    this.visit.dispose();
    this.visit = undefined;
    this.flight?.suspend(false);
  }

  public setFlight(options: FlightOptions | null) {
    if (!options) {
      this.endVisit();
      if (!this.flight) return;
      this.flight.dispose(this.bodies);
      this.flight = undefined;
      this.controls.enabled = true;
      this.gridMesh.visible = this.settings.showGrid;
      this.velVectorLines.visible = this.accVectorLines.visible = this.settings.showVectors;
    } else if (this.reference) {
      if (this.settings.watchSun) this.applySolarDay(this.simTime * DAYS_PER_UNIT, false);
      if (this.flight) this.flight.configure(options);
      else {
        this.solarRegion(false);
        this.catalog.hide();
        this.updateSettings({ tool: this.settings.tool });
        this.controls.enabled = false;
        this.gridMesh.visible = this.velVectorLines.visible = this.accVectorLines.visible = false;
        this.flight = new FlightView(this.scene, this.renderer.domElement, calendar, options);
      }
      // A direct link may mount the child visit before this parent view.
      if (this.visit) this.flight.suspend(true);
    }
  }

  public resetFlight() {
    this.flight?.reset();
  }

  public zoom(factor: number) {
    const look = this.controls.target;
    const offset = this.camera.position.clone().sub(look);
    offset.setLength(
      THREE.MathUtils.clamp(offset.length() * factor, this.controls.minDistance, this.controls.maxDistance),
    );
    this.camera.position.copy(look).add(offset);
    this.camLerpTarget = null;
    this.controls.update();
  }

  public select(id: number) {
    const body = this.bodies.find((b) => b.id === id);
    if (!body) return;
    this.approachInstant = undefined;
    this.catalogFocus = null;
    this.selectedBodyId = id;
    this.bodyView = this.currentPreset === 'solar' && this.controls.getDistance() < 5;
    this.lastTrackedPos.copy(body.pos);
    const offset = this.camera.position.clone().sub(this.controls.target);
    this.camLerpTarget = { pos: body.pos.clone().add(offset), look: body.pos.clone() };
    this.sound.playUiClick(1.18);
  }

  public focusSelected() {
    const body = this.bodies.find((b) => b.id === this.selectedBodyId);
    if (!body) return;
    const offset = this.camera.position.clone().sub(this.controls.target).normalize();
    if (body.solarIndex !== undefined) {
      // Give a first-time viewer a lit hemisphere and an oblique view of
      // Saturn's rings. Move only the camera, preserving the actual phase.
      const sun = this.bodies.find((b) => b.solarIndex === 0);
      if (sun && sun !== body) {
        const light = sun.pos.clone().sub(body.pos).normalize();
        if (offset.dot(light) < 0.2) offset.addScaledVector(light, 1.3).normalize();
      }
      if (body.solarIndex === 6) {
        const pole = solarFrame(6).axis;
        const elevation = pole.dot(offset);
        if (Math.abs(elevation) < 0.4)
          offset.addScaledVector(pole, (elevation < 0 ? -0.52 : 0.52) - elevation);
      }
      this.bodyView = true;
      offset.setLength(body.radius * (body.hasRings ? 16 : 10) * bodyFit(this.camera.aspect));
    } else if (body.galaxyIndex !== undefined) {
      offset.setLength(0.6 * framing('galaxy', this.camera.aspect).length());
    } else offset.setLength(Math.max(7, body.radius * 10));
    this.camLerpTarget = { pos: body.pos.clone().add(offset), look: body.pos.clone() };
  }

  public centerOnBarycenter() {
    this.clearSelection();
    const center = this.computeBarycenter();
    const offset = this.camera.position.clone().sub(this.controls.target);
    this.camLerpTarget = {
      pos: center.clone().add(offset),
      look: center,
    };
    this.sound.playUiClick(1.1);
  }

  public clearAll() {
    this.checkpoint('clearing the scene');
    this.editSolar();
    this.resetScene();
  }

  private resetScene() {
    this.setFlight(null);
    this.galaxy?.dispose();
    this.galaxy = undefined;
    this.reference = false;
    this.releaseHidden();
    this.catalog.hide();
    this.clearSelection();
    for (const b of [...this.bodies]) this.removeBody(b);
    this.updateFX(10);
    this.updateSettings({ tool: this.settings.tool });
    this.shakeIntensity = 0;
    this.camLerpTarget = null;
    this.simTime = this.mergers = 0;
    this.mission = startMission([]);
    this.nextId = 1;
    this.nameCounter = 0;
    this.lastNote = null;
    this.checkpointTime = performance.now();
  }

  private removeBody(body: CelestialBody) {
    this.editSolar();
    const idx = this.bodies.indexOf(body);
    if (idx !== -1) this.bodies.splice(idx, 1);
    this.scene.remove(body.group);
    this.scene.remove(body.trailLine);
    body.trailLine.geometry.dispose();
    (body.trailLine.material as THREE.Material).dispose();
    disposeBodyArt(body.group);
    this.overlay.remove(body.id);
    if (this.selectedBodyId === body.id) {
      this.selectedBodyId = null;
      this.selectionRing.visible = false;
    }
  }

  public deleteSelectedBody() {
    if (this.selectedBodyId === null) return;
    const b = this.bodies.find((x) => x.id === this.selectedBodyId);
    if (!b) return;
    this.checkpoint('body removal');
    this.spawnShockwave(b.pos, b.color, b.radius * 3.5);
    this.removeBody(b);
    this.sound.playUiClick(0.75);
  }

  public nudgeSelectedVelocity(factor: 1.1 | 0.9) {
    if (this.selectedBodyId === null) return;
    const b = this.bodies.find((x) => x.id === this.selectedBodyId);
    if (!b) return;
    // Recompute at the instant of the edit, even if the clock is running.
    let primary = this.currentPreset === 'solar'
      ? inspectorPrimary(b, this.bodies)
      : this.findDominantAttractor(b.pos, b.id);
    if (this.currentPreset !== 'solar' && primary && primary.mass <= b.mass) primary = null;
    const velocity = nudgeVelocity(b, primary, factor);
    if (velocity.equals(b.vel)) return;
    this.checkpoint(factor > 1 ? 'speed increase' : 'braking');
    this.editSolar();
    b.vel.copy(velocity);
    this.lastStatsPush = 0;
    this.spawnShockwave(b.pos, factor > 1 ? '#10B981' : '#FF5E7E', b.radius * 2.5);
    this.sound.playUiClick(factor > 1 ? 1.25 : 0.85);
  }

  public clearSelection() {
    this.approachInstant = undefined;
    this.bodyView = false;
    this.catalogFocus = null;
    this.selectedBodyId = null;
    this.camLerpTarget = null;
    this.selectionRing.visible = false;
  }

  private generateName(bodyClass: BodyClass): string {
    if (bodyClass === 'blackhole') return `Sagittarius-${this.nextId}`;
    if (bodyClass === 'star') {
      const stars = ['Helios', 'Vega', 'Sirius', 'Altair', 'Rigel', 'Antares', 'Polaris', 'Arcturus'];
      return stars[this.nameCounter++ % stars.length];
    }
    if (bodyClass === 'asteroid') return `Ast-${100 + this.nextId}`;
    if (bodyClass === 'moon') return `Luna-${this.nextId}`;
    return PLANET_NAMES[this.nameCounter++ % PLANET_NAMES.length];
  }

  // Preview and release must agree on which bodies survive at capacity.
  private recycledBody() {
    if (this.bodies.length < MAX_BODIES) return;
    return this.bodies.find((b) => b.bodyClass === 'asteroid') ??
      this.bodies.find((b) => b.bodyClass === 'moon') ??
      this.bodies[0];
  }

  public spawnBody(
    bodyClass: BodyClass,
    pos: THREE.Vector3,
    vel: THREE.Vector3,
    opts?: {
      name?: string;
      solarIndex?: number;
      galaxyIndex?: 0 | 1;
      mass?: number;
      radius?: number;
      color?: string;
      starVariant?: number;
      paletteIdx?: number;
      hasRings?: boolean;
      isComet?: boolean;
    },
  ): CelestialBody {
    if (!this.buildingScene) this.editSolar();
    const victim = this.recycledBody();
    if (victim) this.removeBody(victim);

    const spec = BODY_SPECS[bodyClass];
    const mass = opts?.mass ?? spec.mass;
    const radius = opts?.radius ?? spec.radius;
    const name = opts?.name ?? this.generateName(bodyClass);
    const seed = this.nextId * 37;

    const hasRings = opts?.hasRings ?? (bodyClass === 'giant' && seed % 3 !== 0);
    const { group, coreMesh, tailMesh, accentColor } = createBodyArt(bodyClass, radius, seed, {
      ...opts,
      name,
      hasRings,
    });
    group.position.copy(pos);
    this.scene.add(group);

    // Orbital trail buffer
    const trailPos = new Float32Array(MAX_TRAIL_POINTS * 3);
    const trailCol = new Float32Array(MAX_TRAIL_POINTS * 3);
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
    trailGeo.setAttribute('color', new THREE.BufferAttribute(trailCol, 3));
    trailGeo.setDrawRange(0, 0);

    const trailLine = new THREE.Line(
      trailGeo,
      new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: opts?.galaxyIndex !== undefined ? 0.09 : bodyClass === 'asteroid' ? 0.42 : 0.82,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    trailLine.frustumCulled = false;
    trailLine.visible = this.settings.showTrails;
    this.scene.add(trailLine);

    const body: CelestialBody = {
      id: this.nextId++,
      solarIndex: opts?.solarIndex,
      galaxyIndex: opts?.galaxyIndex,
      initialRadius: radius,
      displayRadius: radius,
      name,
      bodyClass,
      color: accentColor,
      mass,
      radius,
      pos: pos.clone(),
      vel: vel.clone(),
      acc: new THREE.Vector3(),
      spinSpeed:
        opts?.galaxyIndex !== undefined
          ? 0
          : opts?.solarIndex !== undefined
            ? solarSpin(opts.solarIndex)
            : (Math.random() > 0.5 ? 1 : -1) * (0.35 + Math.random() * 0.9),
      group,
      coreMesh,
      trailLine,
      trailPos,
      trailCol,
      trailPoints: [pos.clone()],
      lastTrailPos: pos.clone(),
      age: 0,
      isComet: opts?.isComet,
      paletteIdx: opts?.paletteIdx,
      starVariant: opts?.starVariant,
      hasRings,
      tailMesh,
    };

    this.bodies.push(body);
    if (!this.buildingScene) this.computeAccelerations();
    return body;
  }

  /** Find the strongest gravitational attractor at a given position */
  private findDominantAttractor(pos: THREE.Vector3, excludeId?: number): CelestialBody | null {
    let best: CelestialBody | null = null;
    let bestPull = 0;
    for (const b of this.bodies) {
      if (b.id === excludeId) continue;
      const distSq = Math.max(1.5, pos.distanceToSquared(b.pos));
      const pull = b.mass / distSq;
      if (pull > bestPull) {
        bestPull = pull;
        best = b;
      }
    }
    return best;
  }

  /** Compute exact circular orbital velocity vector around an attractor */
  private computeCircularVelocity(
    pos: THREE.Vector3,
    attractor: CelestialBody,
    retrograde = false,
  ): THREE.Vector3 {
    const mass = this.settings.customMass ?? BODY_SPECS[this.settings.bodyClass].mass;
    return circularVelocity(
      pos,
      attractor,
      mass,
      BASE_G * this.settings.gravityG,
      this.currentPreset === 'solar' ? !retrograde : retrograde,
    );
  }

  private computeBarycenter(): THREE.Vector3 {
    return this.reference ? new THREE.Vector3() : massCenter(this.bodies);
  }

  // ==================== PRESET SCENARIOS ====================

  public loadPreset(preset: ScenePresetId, playSound = true) {
    if (playSound) this.checkpoint(preset === this.currentPreset ? 'reset' : 'scene change');
    this.currentPreset = preset;
    this.resetScene();

    if (preset !== 'solar' && (this.settings.timeScale < 0.1 || this.settings.timeScale > 5)) {
      this.settings.timeScale = 1;
      this.onSettingsSync?.({ timeScale: 1 });
    }
    // Ensure non-zero gravity when switching presets
    if (preset === 'solar' || this.settings.gravityG < 0.1) {
      this.settings.gravityG = 1.0;
      this.onSettingsSync?.({ gravityG: 1.0 });
    }
    const G = BASE_G * this.settings.gravityG;

    this.buildingScene = true;
    populate(preset, G, this.spawnBody.bind(this));
    if (preset === 'galaxy') this.galaxy = new GalaxyField(this.scene, G);
    this.reference = preset === 'solar';
    this.buildingScene = false;
    this.aimCamera();
    this.camera.position.copy(framing(preset, this.camera.aspect));
    this.controls.target.set(0, 0, 0);
    this.controls.update();
    const tool: EngineSettings['tool'] = preset === 'challenge' ? 'launch' : 'focus';
    const initial =
      preset === 'challenge'
        ? {
            tool,
            reverse: false,
            bodyClass: 'planet' as const,
            customMass: null,
            customRadius: null,
            customName: '',
          }
        : { tool };
    this.updateSettings(initial);
    this.onSettingsSync?.(initial);
    this.computeAccelerations();
    if (playSound) {
      this.sound.playPresetChime();
    }
  }

  // ==================== COSMIC TRIGGERS ====================

  public triggerCometShower(count = 10) {
    this.checkpoint('comet shower');
    const center = this.computeBarycenter();
    const dominant = this.findDominantAttractor(center);
    const G = BASE_G * Math.max(0.2, this.settings.gravityG);
    const M = dominant ? dominant.mass : 400;

    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 42 + Math.random() * 14;
      const y = (Math.random() - 0.5) * 10;
      const pos = center.clone().add(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
      // Grazing inward elliptical/parabolic trajectory
      const toCenter = center.clone().sub(pos).normalize();
      const tangent = new THREE.Vector3(-toCenter.z, 0, toCenter.x).normalize();
      const spd = Math.sqrt((G * M) / r) * (0.72 + Math.random() * 0.32);
      const vel = tangent
        .multiplyScalar(spd * (Math.random() > 0.3 ? 1 : -1))
        .addScaledVector(toCenter, spd * 0.48);

      this.spawnBody('moon', pos, vel, {
        name: `Comet-${this.nextId}`,
        mass: 0.16,
        radius: 0.32,
        isComet: true,
      });
    }
    this.pushEvent('Comet shower inbound');
    this.sound.playPresetChime();
  }

  public triggerRogueStar() {
    this.checkpoint('rogue star');
    const center = this.computeBarycenter();
    const a = Math.random() * Math.PI * 2;
    const r = 56;
    const pos = center
      .clone()
      .add(new THREE.Vector3(Math.cos(a) * r, (Math.random() - 0.5) * 5, Math.sin(a) * r));
    const aimPoint = center
      .clone()
      .add(new THREE.Vector3((Math.random() - 0.5) * 14, 0, (Math.random() - 0.5) * 14));
    const dir = aimPoint.sub(pos).normalize();
    const vel = dir.multiplyScalar(22);

    const rogue = this.spawnBody('star', pos, vel, {
      name: `Rogue-${this.nextId}`,
      mass: 320,
      radius: 2.05,
      starVariant: 1,
    });
    this.spawnShockwave(rogue.pos, '#38BDF8', 10);
    this.pushEvent(`${rogue.name} is approaching`);
    this.sound.playLaunch(0.95);
  }

  private detonateSupernova(body: CelestialBody) {
    const origin = body.pos.clone();
    const baseVel = body.vel.clone();
    const burstColor = body.color;
    const radius = body.radius;
    const mass = body.mass;

    this.spawnShockwave(origin, '#FFFFFF', radius * 9.5);
    this.spawnShockwave(origin, burstColor, radius * 14);
    this.spawnSparks(origin, burstColor, 26, 1.8);
    this.shakeIntensity = Math.min(1.4, 0.45 + Math.log10(Math.max(2, mass)) * 0.3);

    // Perturb nearby bodies outward with radiation pressure
    for (const other of this.bodies) {
      if (other.id === body.id) continue;
      const diff = other.pos.clone().sub(origin);
      const dist = Math.max(2.5, diff.length());
      if (dist < 42) {
        const push = (1 - dist / 42) * Math.min(18, 4 + Math.sqrt(mass) * 0.45);
        other.vel.addScaledVector(diff.normalize(), push);
      }
    }

    this.removeBody(body);

    // Spawn luminous ejecta fragments
    const fragCount = body.bodyClass === 'star' || body.bodyClass === 'blackhole' ? 14 : 8;
    const fragClass: BodyClass = body.bodyClass === 'star' ? 'moon' : 'asteroid';
    for (let i = 0; i < fragCount; i++) {
      const theta = (i / fragCount) * Math.PI * 2 + Math.random() * 0.3;
      const phi = (Math.random() - 0.5) * 0.65;
      const dir = new THREE.Vector3(
        Math.cos(theta) * Math.cos(phi),
        Math.sin(phi),
        Math.sin(theta) * Math.cos(phi),
      );
      const fPos = origin.clone().addScaledVector(dir, radius + 1.1);
      const fVel = baseVel.clone().addScaledVector(dir, 9 + Math.random() * 10);
      this.spawnBody(fragClass, fPos, fVel, {
        color: i % 2 === 0 ? burstColor : '#FFE5B4',
        mass: Math.max(0.08, mass / (fragCount * 6)),
        radius: 0.24 + Math.random() * 0.14,
        isComet: body.bodyClass === 'star' && i % 3 === 0,
      });
    }

    this.pushEvent(`${body.name} went supernova`);
    this.sound.playSupernova();
  }

  private currentBelt() {
    return planBelt(
      this.aimStart,
      this.aimCurrent,
      this.findDominantAttractor(this.aimStart),
      this.beltPattern,
      this.settings.gravityG,
      this.currentPreset === 'solar',
      this.pointerShift,
    );
  }

  private updateBeltPreview() {
    const belt = this.currentBelt();
    const capacity = beltCapacity(this.bodies, MAX_BODIES);
    this.beltGuide.update(this.camera, belt, capacity.count);
    this.aim = {
      state: 'belt',
      anchor: belt.anchor,
      inner: belt.inner,
      outer: belt.outer,
      reverse: this.pointerShift,
      ...capacity,
    };
  }

  private spawnAsteroidBelt() {
    const { center, radius, rocks } = this.currentBelt();
    for (const rock of rocks) {
      this.spawnBody('asteroid', rock.pos, rock.vel, {
        color: rock.color,
        mass: 0.08,
        radius: rock.radius,
      });
    }
    this.spawnShockwave(center, '#A855F7', radius * 1.25);
    this.pushEvent('Asteroid belt formed');
    this.sound.playPresetChime();
  }

  // ==================== N-BODY GRAVITY INTEGRATOR ====================

  private computeAccelerations() {
    gravity(this.bodies, BASE_G * this.settings.gravityG);
    if (this.well === 'applied') addWellAcceleration(this.bodies, this.wellPos, this.pointerShift);
  }

  private stepPhysics(dt: number) {
    if (dt <= 0 || (!this.bodies.length && !this.galaxy)) return;
    // Keep the step small at high warp without paying for eight updates when
    // the user slows the simulation to inspect a close approach.
    const solar = this.currentPreset === 'solar';
    const step = solar ? integrateSolar : integrate;
    const substeps = solar ? Math.ceil(dt / SOLAR_STEP) : Math.min(24, Math.ceil(dt * 480));
    const h = dt / substeps;
    const refresh = () => this.computeAccelerations();
    // Account for changes made between frames (including paused edits).
    this.resolveCollisions();
    refresh();
    for (let s = 0; s < substeps; s++) {
      if (this.galaxy)
        advanceDisk(
          this.galaxy.state,
          this.bodies,
          h,
          BASE_G * this.settings.gravityG,
          this.well === 'applied' ? this.wellPos : undefined,
          wellStrength(this.pointerShift),
        );
      step(this.bodies, h, refresh, BASE_G * this.settings.gravityG);
      if (this.resolveCollisions()) refresh();
      if (this.currentPreset === 'challenge' && advanceMission(this.mission, this.bodies, s * h, h)) {
        this.sound.playPresetChime();
      }
    }
  }

  private resolveCollisions() {
    const mode = this.settings.collisionMode;
    let changed = false;
    for (let i = 0; i < this.bodies.length; i++) {
      const a = this.bodies[i];
      for (let j = i + 1; j < this.bodies.length; j++) {
        const b = this.bodies[j];
        if (!touching(a, b)) continue;

        if (mode === 'bounce') {
          const speed = bounce(a, b);
          changed = true;
          if (speed > 0.35) {
            const impactPos = a.pos.clone().lerp(b.pos, 0.5);
            this.spawnSparks(impactPos, a.color, 6, 0.65);
            const note = this.sound.playCosmicNote(
              Math.min(1, Math.log10(Math.max(1, a.mass + b.mass)) / 3),
              Math.min(1, speed / 18),
            );
            if (note) {
              this.lastNote = note;
            }
          }
          continue;
        }

        // Determine heavier survivor vs smaller absorbed body
        const survivor = a.mass >= b.mass ? a : b;
        const absorbed = a.mass >= b.mass ? b : a;
        const relSpeed = a.vel.distanceTo(b.vel);

        const fragments = Math.min(5, MAX_BODIES - this.bodies.length + 1);
        if (mode === 'shatter' && absorbed.bodyClass !== 'asteroid' && relSpeed > 6 && fragments >= 2) {
          const hitPos = absorbed.pos.clone();
          const hitColor = absorbed.color;
          const hitVel = absorbed.vel.clone();
          this.removeBody(absorbed);
          this.spawnShockwave(hitPos, hitColor, absorbed.radius * 4.5);
          this.spawnSparks(hitPos, hitColor, 14, 1.2);
          // Equal masses in a symmetric spray conserve the lost body's momentum.
          const phase = Math.random() * Math.PI * 2;
          const tilt = Math.random() - 0.5;
          const kick = Math.min(12, relSpeed * 0.55);
          const mass = absorbed.mass / fragments;
          const radius = absorbed.radius / Math.cbrt(fragments);
          for (let k = 0; k < fragments; k++) {
            const angle = phase + (2 * Math.PI * k) / fragments;
            const dir = new THREE.Vector3(
              Math.cos(angle),
              Math.sin(angle) * Math.sin(tilt),
              Math.sin(angle) * Math.cos(tilt),
            );
            this.spawnBody(
              'asteroid',
              hitPos.clone().addScaledVector(dir, absorbed.radius + 0.6),
              hitVel.clone().addScaledVector(dir, kick),
              { color: hitColor, mass, radius },
            );
          }
          const note = this.sound.playMerger(Math.min(1, Math.log10(Math.max(1, survivor.mass)) / 3));
          this.lastNote = note;
          this.mergers++;
          return true;
        }

        const impactPos = absorbed.pos.clone();
        const absorbedColor = absorbed.color;
        const wasSelected = this.selectedBodyId === absorbed.id;
        const previousRadius = survivor.radius;
        merge(survivor, absorbed);
        survivor.group.scale.multiplyScalar(survivor.radius / previousRadius);
        survivor.displayRadius = survivor.radius;

        this.removeBody(absorbed);
        if (wasSelected) this.selectedBodyId = survivor.id;

        this.mergers++;
        // Coalescing galactic nuclei leave a continuous stellar remnant.
        if (survivor.galaxyIndex !== undefined && absorbed.galaxyIndex !== undefined) return true;
        this.spawnShockwave(impactPos, absorbedColor, Math.max(2.5, absorbed.radius * 4.2));
        this.spawnSparks(impactPos, absorbedColor, 12, 1.0);
        if (absorbed.mass >= 2) {
          this.shakeIntensity = Math.min(0.8, this.shakeIntensity + 0.25);
        }

        const massNorm = Math.min(1, Math.log10(Math.max(1, survivor.mass)) / 3.1);
        const note = this.sound.playMerger(massNorm);
        this.lastNote = note;

        // Stellar Evolution on extreme accretion!
        if (survivor.bodyClass === 'giant' && survivor.mass >= 180) {
          this.evolveBody(survivor, 'star', 'A new star ignited');
        } else if (
          survivor.bodyClass === 'star' &&
          survivor.galaxyIndex === undefined &&
          survivor.mass >= 960
        ) {
          this.evolveBody(survivor, 'blackhole', 'A star collapsed into a black hole');
        }

        return true; // the array changed, re-evaluate on the next substep
      }
    }
    return changed;
  }

  private evolveBody(oldBody: CelestialBody, nextClass: BodyClass, banner: string) {
    const pos = oldBody.pos.clone();
    const vel = oldBody.vel.clone();
    const mass = oldBody.mass;
    const name = oldBody.name;
    const wasSelected = this.selectedBodyId === oldBody.id;

    this.removeBody(oldBody);
    const evolved = this.spawnBody(nextClass, pos, vel, {
      name,
      mass,
      radius: BODY_SPECS[nextClass].radius,
    });
    if (wasSelected) this.selectedBodyId = evolved.id;

    this.spawnShockwave(pos, '#FFFFFF', 14);
    this.spawnShockwave(pos, evolved.color, 20);
    this.shakeIntensity = 0.9;
    this.pushEvent(banner);
    this.sound.playSupernova();
  }

  // ==================== TRAJECTORY PREDICTION ====================

  private dropVelocity(primary: CelestialBody | null) {
    return primary
      ? this.computeCircularVelocity(this.aimStart, primary, this.pointerShift)
      : new THREE.Vector3();
  }

  private updateDropPreview() {
    // A zoom changes the point under a stationary cursor. Once pressed,
    // keep the chosen position in space until the user drags again.
    if (!this.pointerDown) {
      const point = this.raycastOrbitalPlane();
      if (!point) return this.clearDropHover();
      this.aimStart.copy(point);
    }
    const primary = this.findDominantAttractor(this.aimStart);
    const radius = this.settings.customRadius ?? BODY_SPECS[this.settings.bodyClass].radius;
    const preview = previewDrop(
      this.bodies,
      primary,
      this.aimStart,
      this.dropVelocity(primary),
      radius,
      this.pointerShift,
      this.recycledBody(),
    );
    this.ghostSphere.visible = true;
    this.ghostSphere.position.copy(this.aimStart);
    this.ghostSphere.scale.setScalar(radius);
    this.dropGuide.update(this.camera, this.aimStart, preview);
    // Hover leaves the builder, direction and exit buttons available.
    if (this.pointerDown) this.aim = preview.readout;
  }

  private updateSlingshotPrediction() {
    const startPos = this.aimStart;
    const dominant = this.findDominantAttractor(startPos);
    const initVel = this.getLaunchVelocity(dominant);

    const spec = BODY_SPECS[this.settings.bodyClass];
    const mass = this.settings.customMass ?? spec.mass;
    const radius = this.settings.customRadius ?? spec.radius;
    this.ghostSphere.visible = true;
    this.ghostSphere.position.copy(startPos);
    this.ghostSphere.scale.setScalar(radius);

    const G = BASE_G * this.settings.gravityG;
    const launch = { mass, radius, pos: startPos, vel: initVel };
    const { count, impact } = forecast(
      this.bodies,
      launch,
      this.predictPosArray,
      G,
      this.settings.collisionMode,
    );
    const orbit = dominant && describeOrbit(startPos, initVel, mass, dominant, G);
    // The forecast uses the scene frame. Compare speeds and draw the drag
    // vector in the same moving frame used to construct the launch velocity.
    const relative = dominant ? initVel.clone().sub(dominant.vel) : initVel;
    // A one-point forecast starts in contact. There is no clear launch here.
    const reference =
      orbit && count > 1
        ? { circularSpeed: orbit.circularSpeed, escapeSpeed: orbit.escapeSpeed }
        : undefined;
    this.aim = {
      state: impact ? 'impact' : (orbit?.state ?? 'free'),
      speed: relative.length(),
      relativeTo: dominant?.name,
      reference,
    };
    this.launchGuide.update(this.camera, startPos, relative, dominant?.pos, reference, this.placementLimit);
    const colorHex = {
      circular: '#10B981',
      elliptical: '#FFB703',
      escape: '#38BDF8',
      impact: '#FF5E7E',
      free: '#D3DBE9',
    }[this.aim.state];

    (this.predictLine.material as THREE.LineBasicMaterial).color.set(colorHex);
    const predAttr = this.predictLine.geometry.attributes.position as THREE.BufferAttribute;
    predAttr.needsUpdate = true;
    this.predictLine.geometry.setDrawRange(0, count);
    this.predictLine.visible = true;
  }

  private getLaunchVelocity(dominant = this.findDominantAttractor(this.aimStart)): THREE.Vector3 {
    const dragVec = this.aimCurrent.clone().sub(this.aimStart);
    if (dragVec.length() < TAP_RADIUS && dominant) {
      return this.computeCircularVelocity(this.aimStart, dominant, this.pointerShift);
    }
    const vel = dragVec.multiplyScalar(DRAG_SPEED);
    if (dominant) vel.add(dominant.vel);
    return vel;
  }

  // ==================== SPACETIME GRID & VISUAL UPDATES ====================

  private updateSpacetimeGrid() {
    if (!this.settings.showGrid) return;

    const posAttr = this.gridGeo.attributes.position as THREE.BufferAttribute;
    const colAttr = this.gridGeo.attributes.color as THREE.BufferAttribute;
    const count = posAttr.count;
    const gScale = this.settings.gravityG;

    for (let i = 0; i < count; i++) {
      const x = this.gridBaseXZ[i * 2];
      const z = this.gridBaseXZ[i * 2 + 1];

      let potential = 0;
      for (let bIdx = 0; bIdx < this.bodies.length; bIdx++) {
        const b = this.bodies[bIdx];
        if (b.mass < 0.6) continue; // skip tiny asteroids for speed
        const dx = x - b.pos.x;
        const dz = z - b.pos.z;
        const dist = Math.sqrt(dx * dx + dz * dz + 14);
        potential += (b.mass * gScale) / dist;
      }
      if (this.well) {
        const dx = x - this.wellPos.x;
        const dz = z - this.wellPos.z;
        const dist = Math.sqrt(dx * dx + dz * dz + 10);
        const sign = this.pointerShift ? -1 : 1;
        potential += (sign * 720) / dist;
      }

      const norm = 1 - Math.exp(-Math.abs(potential) * 0.015);
      const depth = (potential >= 0 ? -1 : 1) * norm * 16.5;
      posAttr.setY(i, -4.2 + depth);

      // Heatmap color: deep space blue -> cyan -> violet -> solar gold
      let r: number, g: number, b: number;
      if (potential < 0) {
        // Repulsor magenta-cyan peak
        r = 0.25 + norm * 0.75;
        g = 0.25 + norm * 0.2;
        b = 0.65 + norm * 0.35;
      } else if (norm < 0.45) {
        const t = norm / 0.45;
        r = 0.08 + t * 0.06;
        g = 0.24 + t * 0.56;
        b = 0.48 + t * 0.5;
      } else {
        const t = (norm - 0.45) / 0.55;
        r = 0.14 + t * 0.86;
        g = 0.8 - t * 0.15;
        b = 0.98 - t * 0.78;
      }
      const fade = this.gridRadialFade[i];
      colAttr.setXYZ(i, r * fade, g * fade, b * fade);
    }

    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
  }

  private updateTrailsAndMeshes(dt: number, spinDt: number) {
    const maxLen = Math.min(MAX_TRAIL_POINTS, this.settings.trailLength);
    const tmpColor = new THREE.Color();

    for (const b of this.bodies) {
      b.age += dt;
      b.group.position.copy(b.pos);
      b.coreMesh.rotation.y =
        (b.coreMesh.rotation.y + b.spinSpeed * spinDt * (b.solarIndex === undefined ? 1 : DAYS_PER_UNIT)) %
        (2 * Math.PI);

      // Orient comet tail away from nearest star (or trailing velocity)
      if (b.isComet && b.tailMesh) {
        const star = this.bodies.find((s) => s.bodyClass === 'star' || s.bodyClass === 'blackhole');
        if (star) {
          const away = b.pos.clone().sub(star.pos).normalize();
          b.tailMesh.lookAt(b.pos.clone().add(away));
        } else if (b.vel.lengthSq() > 0.1) {
          b.tailMesh.lookAt(b.pos.clone().sub(b.vel));
        }
      }

      // Sparse frames at extreme speeds would join unrelated phases with
      // chords through the Sun. Start a fresh trail when sampling resumes.
      if (
        this.reference &&
        !this.settings.watchSun &&
        b.solarIndex !== undefined &&
        dt * DAYS_PER_UNIT > trailPeriodsDays[b.solarIndex] / 12
      )
        b.trailPoints.length = 0;
      // Record trail vertex when moved enough
      if (!this.settings.paused && b.pos.distanceToSquared(b.lastTrailPos) > 0.18) {
        b.trailPoints.push(b.pos.clone());
        b.lastTrailPos.copy(b.pos);
        if (b.trailPoints.length > MAX_TRAIL_POINTS) {
          b.trailPoints.shift();
        }
      }

      if (this.settings.showTrails) {
        const pts = b.trailPoints;
        const startIdx = Math.max(0, pts.length - maxLen);
        const count = pts.length - startIdx;
        tmpColor.set(b.color);

        for (let i = 0; i < count; i++) {
          const p = pts[startIdx + i];
          b.trailPos[i * 3] = p.x;
          b.trailPos[i * 3 + 1] = p.y;
          b.trailPos[i * 3 + 2] = p.z;

          const fade = Math.pow(i / Math.max(1, count - 1), 1.75);
          b.trailCol[i * 3] = tmpColor.r * fade;
          b.trailCol[i * 3 + 1] = tmpColor.g * fade;
          b.trailCol[i * 3 + 2] = tmpColor.b * fade;
        }
        // Attach exact current position as trail head
        if (count > 0 && count < MAX_TRAIL_POINTS) {
          b.trailPos[count * 3] = b.pos.x;
          b.trailPos[count * 3 + 1] = b.pos.y;
          b.trailPos[count * 3 + 2] = b.pos.z;
          b.trailCol[count * 3] = tmpColor.r;
          b.trailCol[count * 3 + 1] = tmpColor.g;
          b.trailCol[count * 3 + 2] = tmpColor.b;
          b.trailLine.geometry.setDrawRange(0, count + 1);
        } else {
          b.trailLine.geometry.setDrawRange(0, count);
        }
        (b.trailLine.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
        (b.trailLine.geometry.attributes.color as THREE.BufferAttribute).needsUpdate = true;
      }
    }

    // Update live Velocity & Force Vector Lines
    if (this.settings.showVectors) {
      const vAttr = this.velVectorLines.geometry.attributes.position as THREE.BufferAttribute;
      const aAttr = this.accVectorLines.geometry.attributes.position as THREE.BufferAttribute;
      // A held, paused well can move or reverse between physics steps.
      // Preview the combined vectors without writing into the integrator.
      const preview = this.settings.paused && this.well
        ? this.bodies.map(({ pos, vel, mass, radius, solarIndex, galaxyIndex }) => ({
            pos, vel, mass, radius, solarIndex, galaxyIndex, acc: new THREE.Vector3(),
          }))
        : null;
      if (preview) {
        gravity(preview, BASE_G * this.settings.gravityG);
        addWellAcceleration(preview, this.wellPos, this.pointerShift);
      }
      const count = Math.min(MAX_BODIES, this.bodies.length);
      for (let i = 0; i < count; i++) {
        const b = this.bodies[i];
        const vScale = 0.24;
        vAttr.setXYZ(i * 2, b.pos.x, b.pos.y, b.pos.z);
        vAttr.setXYZ(
          i * 2 + 1,
          b.pos.x + b.vel.x * vScale,
          b.pos.y + b.vel.y * vScale,
          b.pos.z + b.vel.z * vScale,
        );

        const acc = preview ? preview[i].acc : b.acc;
        const aLen = acc.length();
        const aDraw = Math.min(7, Math.log1p(aLen) * 1.4);
        const ax = aLen > 0.01 ? (acc.x / aLen) * aDraw : 0;
        const ay = aLen > 0.01 ? (acc.y / aLen) * aDraw : 0;
        const az = aLen > 0.01 ? (acc.z / aLen) * aDraw : 0;
        aAttr.setXYZ(i * 2, b.pos.x, b.pos.y, b.pos.z);
        aAttr.setXYZ(i * 2 + 1, b.pos.x + ax, b.pos.y + ay, b.pos.z + az);
      }
      vAttr.needsUpdate = true;
      aAttr.needsUpdate = true;
      this.velVectorLines.geometry.setDrawRange(0, count * 2);
      this.accVectorLines.geometry.setDrawRange(0, count * 2);
    }
  }

  // ==================== VISUAL FX ====================

  private spawnShockwave(pos: THREE.Vector3, colorHex: string, maxScale: number) {
    const mesh = new THREE.Mesh(
      this.shockwaveGeo,
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    mesh.position.copy(pos);
    mesh.rotation.x = -Math.PI / 2;
    mesh.scale.setScalar(0.3);
    this.scene.add(mesh);
    this.shockwaves.push({ mesh, age: 0, maxAge: 0.65, maxScale });
  }

  private spawnSparks(pos: THREE.Vector3, colorHex: string, count: number, speedMult = 1) {
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(
        this.sparkGeo,
        new THREE.MeshBasicMaterial({
          color: i % 3 === 0 ? '#FFFFFF' : colorHex,
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending,
        }),
      );
      mesh.position.copy(pos);
      const dir = new THREE.Vector3(
        Math.random() - 0.5,
        Math.random() - 0.5,
        Math.random() - 0.5,
      ).normalize();
      const vel = dir.multiplyScalar((5 + Math.random() * 11) * speedMult);
      this.scene.add(mesh);
      this.sparks.push({ mesh, vel, age: 0, maxAge: 0.55 + Math.random() * 0.4 });
    }
  }

  private updateFX(dt: number) {
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.age += dt;
      const t = sw.age / sw.maxAge;
      if (t >= 1) {
        this.scene.remove(sw.mesh);
        (sw.mesh.material as THREE.Material).dispose();
        this.shockwaves.splice(i, 1);
      } else {
        const ease = 1 - Math.pow(1 - t, 3);
        sw.mesh.scale.setScalar(0.3 + ease * sw.maxScale);
        (sw.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.85;
      }
    }

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.age += dt;
      const t = sp.age / sp.maxAge;
      if (t >= 1) {
        this.scene.remove(sp.mesh);
        (sp.mesh.material as THREE.Material).dispose();
        this.sparks.splice(i, 1);
      } else {
        sp.mesh.position.addScaledVector(sp.vel, dt);
        sp.vel.multiplyScalar(0.96);
        sp.mesh.scale.setScalar(Math.max(0.05, 1 - t));
        (sp.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - t;
      }
    }
  }

  private pushEvent(text: string) {
    this.eventBanner = text;
    this.eventSeq++;
  }

  // ==================== POINTER & INTERACTION ====================

  private updatePointerNDC(e: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private get placementLimit() {
    return this.currentPreset === 'solar' ? 1500 : 130;
  }

  private raycastOrbitalPlane(): THREE.Vector3 | null {
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);
    // Keep orbital plane aligned with selected body's Y if following one
    const selected =
      this.selectedBodyId !== null ? this.bodies.find((b) => b.id === this.selectedBodyId) : null;
    this.orbitalPlane.constant = selected ? -selected.pos.y : 0;
    const hit = new THREE.Vector3();
    const ok = this.raycaster.ray.intersectPlane(this.orbitalPlane, hit);
    if (!ok) return null;
    // Clamp to reasonable sandbox bounds
    const limit = this.placementLimit;
    if (hit.length() > limit) hit.setLength(limit);
    return hit;
  }

  private raycastBody(): CelestialBody | null {
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);
    const meshes = this.bodies.map((b) => b.coreMesh);
    const hits = this.raycaster.intersectObjects(meshes, false);
    if (hits.length > 0) {
      const hitMesh = hits[0].object;
      return this.bodies.find((b) => b.coreMesh === hitMesh) ?? null;
    }
    // Generous proximity pick for small fast-moving planets!
    let closest: CelestialBody | null = null;
    let bestDist = Infinity;
    for (const b of this.bodies) {
      const distToRay = this.raycaster.ray.distanceToPoint(b.pos);
      const tolerance = b.solarIndex === undefined ? 1.3 : this.camera.position.distanceTo(b.pos) * 0.009;
      const pickRadius = Math.max(tolerance, b.displayRadius * 1.4);
      if (distToRay < pickRadius && distToRay < bestDist) {
        bestDist = distToRay;
        closest = b;
      }
    }
    return closest;
  }

  private onPointerDown = (e: PointerEvent) => {
    if (this.flight || e.button !== 0) return;
    if (e.pointerType === 'touch') {
      this.touches.add(e.pointerId);
      if (this.touches.size > 1) {
        this.updateSettings({ tool: this.settings.tool });
        return;
      }
    }
    this.activePointer = e.pointerId;
    this.dragStart.set(e.clientX, e.clientY);
    this.sound.unlock();
    this.camLerpTarget = null;
    this.pointerDown = true;
    this.pointerShift = e.shiftKey !== this.settings.reverse;
    this.updatePointerNDC(e);

    const tool = this.settings.tool;

    if (tool === 'focus' || tool === 'nova') return;

    const pt = this.raycastOrbitalPlane();
    if (!pt) {
      this.activePointer = null;
      this.pointerDown = false;
      return;
    }

    if (tool === 'launch') {
      this.aimStart.copy(pt);
      this.aimCurrent.copy(pt);
    } else if (tool === 'orbit') {
      this.aimStart.copy(pt);
    } else if (tool === 'well') {
      this.well = 'preview';
      this.wellPos.copy(pt);
    } else if (tool === 'belt') {
      const dominant = this.findDominantAttractor(pt);
      const anchor = dominant && dominant.pos.distanceTo(pt) < 8 ? dominant.pos : pt;
      this.aimStart.copy(anchor);
      this.aimCurrent.copy(pt);
      this.beltPattern = beltSeeds();
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    if (this.flight) return;
    if (this.touches.size > 1 || (this.activePointer !== null && e.pointerId !== this.activePointer)) return;
    if (!this.pointerDown && e.target !== this.renderer.domElement) {
      this.clearDropHover();
      return;
    }
    this.updatePointerNDC(e);
    this.pointerShift = e.shiftKey !== this.settings.reverse;
    if (!this.pointerDown && this.settings.tool === 'orbit') {
      this.ghostSphere.visible = true;
      return;
    }
    const pt = this.raycastOrbitalPlane();
    if (!pt) return this.clearDropHover();

    const tool = this.settings.tool;

    if (tool === 'launch' && this.pointerDown) {
      this.aimCurrent.copy(pt);
    } else if (tool === 'orbit') {
      this.aimStart.copy(pt);
    } else if (tool === 'well' && this.pointerDown) {
      this.wellPos.copy(pt);
    } else if (tool === 'belt' && this.pointerDown) {
      this.aimCurrent.copy(pt);
    }
  };

  private clearDropHover = () => {
    if (this.settings.tool === 'orbit' && !this.pointerDown) {
      this.dropGuide.hide();
      this.ghostSphere.visible = false;
    }
  };

  private onDirectionKey = (e: KeyboardEvent) => {
    const tool = this.settings.tool;
    if (e.key === 'Shift' && (tool === 'orbit' || this.well || (tool === 'belt' && this.pointerDown))) {
      this.pointerShift = e.shiftKey !== this.settings.reverse;
    }
  };

  private onBlur = () => {
    this.touches.clear();
    this.updateSettings({ tool: this.settings.tool });
  };

  private onPointerCancel = (e: PointerEvent) => {
    this.touches.delete(e.pointerId);
    if (e.pointerId === this.activePointer) this.updateSettings({ tool: this.settings.tool });
  };

  private onPointerUp = (e: PointerEvent) => {
    this.touches.delete(e.pointerId);
    if (e.button !== 0 || !this.pointerDown || e.pointerId !== this.activePointer) return;
    this.activePointer = null;
    this.pointerDown = false;
    const { tool, bodyClass, customMass, customRadius, customName } = this.settings;
    if (tool === 'focus' || tool === 'nova') {
      if (Math.hypot(e.clientX - this.dragStart.x, e.clientY - this.dragStart.y) > 6) return;
      this.updatePointerNDC(e);
      const hit = this.raycastBody();
      if (tool === 'focus') {
        if (hit) this.select(hit.id);
        else this.clearSelection();
      } else if (hit) {
        this.checkpoint('supernova');
        this.detonateSupernova(hit);
      }
      return;
    }
    if (tool === 'launch' || tool === 'orbit') {
      this.checkpoint(tool === 'launch' ? 'launch' : 'orbit drop');
      const primary = this.findDominantAttractor(this.aimStart);
      const vel = tool === 'launch' ? this.getLaunchVelocity(primary) : this.dropVelocity(primary);
      const created = this.spawnBody(bodyClass, this.aimStart, vel, {
        mass: customMass ?? undefined,
        radius: customRadius ?? undefined,
        name: customName.trim() || undefined,
      });
      if (this.currentPreset === 'challenge' && bodyClass === 'planet' && !completed(this.mission)) {
        this.mission = startMission(this.bodies, created);
      }
      this.spawnShockwave(this.aimStart, created.color, created.radius * 3.5);
      if (tool === 'launch') this.sound.playLaunch(Math.min(1, vel.length() / 35));
      else {
        this.lastNote = this.sound.playCosmicNote(Math.min(1, Math.log10(Math.max(1, created.mass)) / 3));
      }
    } else if (tool === 'belt') {
      this.checkpoint('asteroid belt');
      this.spawnAsteroidBelt();
    }
    this.updateSettings({ tool });
  };

  private onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private aimCamera() {
    const solar = this.currentPreset === 'solar';
    this.controls.minDistance = solar ? 0.0005 : 6;
    // Allow the full orbit of a distant object such as Sedna to fit in portrait.
    this.controls.maxDistance = solar ? 250000 : 700;
    this.camera.far = solar ? 320000 : 1800;
    this.camera.clearViewOffset();
    this.camera.near = 0.1;
    this.camera.updateProjectionMatrix();
  }

  private onResize = () => {
    this.clearDropHover();
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (!w || !h) return;
    const from = this.camera.aspect;
    const to = w / h;
    const focus = this.catalogFocus;
    // Resize about each point of interest, including the destination of an
    // unfinished camera move. Use the same fit as when the view was opened.
    const resize = (pos: THREE.Vector3, look: THREE.Vector3) => {
      const offset = pos.sub(look);
      if (focus?.system || focus?.center || focus?.group === 0) {
        offset.multiplyScalar(systemFraming(to) / systemFraming(from));
      } else if (focus) {
        const close = !!focus.closeUp;
        offset.multiplyScalar(catalogFit(to, close) / catalogFit(from, close));
      } else if (this.bodyView) {
        offset.multiplyScalar(bodyFit(to) / bodyFit(from));
      } else resizeOverview(offset, this.currentPreset, from, to);
      pos.add(look);
    };
    resize(this.camera.position, this.controls.target);
    if (this.camLerpTarget) resize(this.camLerpTarget.pos, this.camLerpTarget.look);
    // ResizeObserver will measure the timeline again when visible.
    this.timelineFrame = null;
    this.camera.aspect = to;
    this.camera.clearViewOffset();
    this.renderer.setSize(w, h);
  };

  private bindEvents() {
    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', this.onPointerDown);
    el.addEventListener('pointerleave', this.clearDropHover);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointercancel', this.onPointerCancel);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('keydown', this.onDirectionKey);
    window.addEventListener('keyup', this.onDirectionKey);
    el.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('resize', this.onResize);
    this.viewSize.observe(this.container);
  }

  // ==================== TELEMETRY COMPUTATION ====================

  private computeSelectedTelemetry(): SelectedBodyInfo | null {
    if (this.selectedBodyId === null) return null;
    const b = this.bodies.find((x) => x.id === this.selectedBodyId);
    if (!b) return null;

    const G = BASE_G * this.settings.gravityG;
    const primary = inspectorPrimary(b, this.bodies);
    const orbit = primary && describeOrbit(b.pos, b.vel, b.mass, primary, G);
    let orbitState: SelectedBodyInfo['orbitState'] = G > 0 && !primary ? 'Primary' : 'Free';
    if (orbit) {
      orbitState =
        orbit.state === 'escape' ? 'Hyperbolic' : orbit.state === 'circular' ? 'Circular' : 'Elliptical';
    }

    let galactic: SelectedBodyInfo['galactic'];
    if (b.galaxyIndex !== undefined) {
      const other = this.bodies.find((c) => c !== b && c.galaxyIndex !== undefined);
      galactic = null;
      if (other) {
        const delta = other.pos.clone().sub(b.pos);
        galactic = {
          separation: delta.length(),
          radialSpeed: other.vel.clone().sub(b.vel).dot(delta.normalize()),
        };
      }
    }

    return {
      id: b.id,
      name: b.name,
      galactic,
      bodyClass: b.bodyClass,
      color: b.color,
      mass: b.mass,
      radius: b.radius,
      speed: this.currentPreset === 'solar' && primary ? b.vel.distanceTo(primary.vel) : b.vel.length(),
      solar:
        this.currentPreset === 'solar'
          ? {
              index: b.solarIndex,
              periodDays: orbit?.period ? orbit.period * DAYS_PER_UNIT : null,
              inclination: orbit?.inclination ?? null,
              preview: speedPreview(b, primary, G, orbit),
            }
          : undefined,
      distFromPrimary: primary ? b.pos.distanceTo(primary.pos) : null,
      primaryName: primary?.name ?? null,
      eccentricity: orbit?.eccentricity ?? null,
      orbitState,
    };
  }

  // ==================== MAIN ANIMATION LOOP ====================

  private loop = () => {
    this.rafId = requestAnimationFrame(this.loop);

    const now = performance.now();
    const elapsed = (now - this.lastFrameTime) / 1000;
    const rawDt = Math.min(0.05, Math.max(0.001, elapsed));
    this.lastFrameTime = now;
    if (this.sceneSuspended) return;
    // The Galactic map has its own million-year clock. Leave the calendar
    // and the WebGL scene untouched until the user returns to them.
    const map = this.flight?.options.tab === 'orbit' || this.flight?.options.tab === 'nearby';
    const preview = this.sizeComparison ?? this.tour;
    if (!preview && !this.visit && !this.evolution && map) return;

    // Separate successive multisampled frames. On ANGLE a clear batched
    // with the previous frame can intermittently drop a disk or its halo.
    this.renderer.getContext().flush();
    if (this.evolution) {
      this.evolution.render(this.renderer, now);
      this.hdr.present();
      return;
    }
    if (preview) {
      preview.render(this.renderer, now);
      this.hdr.present();
      return;
    }
    if (this.visit) {
      this.visit.render(this.renderer, now);
      this.hdr.present();
      return;
    }

    // FPS tracking
    this.fpsAccum += elapsed;
    this.fpsFrames++;
    if (this.fpsAccum >= 0.45) {
      this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }

    // Let the inner planets breathe. The sandbox presets run at a quicker pace.
    const solar = this.currentPreset === 'solar';
    const playing = !this.settings.paused && this.flight?.options.tab !== 'sky';
    // A paused hold is only a preview. Commit once, before
    // choosing the first step, so edited solar scenes use the sandbox speed cap.
    if (
      playing && this.well === 'preview' && (this.bodies.length || this.galaxy) &&
      (!solar || this.simTime < LAST_DAY / DAYS_PER_UNIT)
    ) {
      this.checkpoint('gravity well');
      this.editSolar();
      this.well = 'applied';
    }
    const wallTime = solar && this.reference ? Math.max(elapsed, 0) : rawDt;
    let simDt = playing ? wallTime * this.settings.timeScale * pace(this.currentPreset) : 0;
    if (simDt) {
      if (now - this.checkpointTime > 1000 && !this.pointerDown) this.checkpoint();
      const oldDay = this.simTime * DAYS_PER_UNIT;
      const watch = this.reference && this.settings.watchSun;
      const next = watch
        ? advanceSun(oldDay, wallTime) / DAYS_PER_UNIT
        : this.clock.advance(this.simTime, simDt);
      const limit = (watch ? solarEnd : LAST_DAY) / DAYS_PER_UNIT;
      const newTime = solar ? Math.min(next, limit) : next;
      if (watch) simDt = newTime - this.simTime;
      if (solar && next >= limit) {
        simDt = newTime - this.simTime;
        this.settings.paused = true;
        this.onSettingsSync?.({ paused: true });
        this.pushEvent(watch ? 'End of the solar track' : 'Reached the numeric precision limit');
      }
      const newDay = newTime * DAYS_PER_UNIT;
      if (this.reference && newDay > MAX_DAY) this.placeReference(newDay, true);
      else if (
        this.reference &&
        (calendar.anchor(oldDay) !== calendar.anchor(newDay) || simDt * DAYS_PER_UNIT > 32)
      )
        calendar.set(this.bodies, newDay);
      else this.stepPhysics(simDt);
      this.simTime = newTime;
    }
    if (this.reference) alignSolarFrame(this.bodies, this.simTime * DAYS_PER_UNIT);
    // The demonstration also compresses spin to keep surface features readable.
    this.updateTrailsAndMeshes(
      simDt,
      this.settings.watchSun && simDt > 0 ? (Math.min(wallTime, 0.12) * 0.08) / DAYS_PER_UNIT : simDt,
    );
    updateBodyArt(this.bodies, this.simTime);
    this.updateSpacetimeGrid();
    this.updateFX(rawDt);

    // Track focused/selected body smoothly
    if (this.selectedBodyId !== null) {
      const tracked = this.bodies.find((b) => b.id === this.selectedBodyId);
      if (tracked) {
        const delta = tracked.pos.clone().sub(this.lastTrackedPos);
        this.camera.position.add(delta);
        this.controls.target.add(delta);
        this.camLerpTarget?.pos.add(delta);
        this.camLerpTarget?.look.add(delta);
        this.lastTrackedPos.copy(tracked.pos);

        const distance = this.camera.position.distanceTo(tracked.pos);
        this.selectionRing.visible =
          tracked.displayRadius < distance * (tracked.solarIndex === undefined ? 0.035 : 0.015);
        this.selectionRing.position.copy(tracked.pos);
        const ringRadius = Math.max(tracked.displayRadius, distance * 0.005);
        this.selectionRing.scale.setScalar(ringRadius * (1.12 + Math.sin(now * 0.003) * 0.03));
      } else {
        this.selectedBodyId = null;
        this.selectionRing.visible = false;
      }
    }

    if (this.catalogFocus) {
      const target = this.catalog.target(
        this.catalogFocus,
        this.bodies,
        this.simTime * DAYS_PER_UNIT,
        this.camera.aspect,
        this.reference,
        this.settings.watchSun,
      );
      if (target) {
        const delta = target.look.clone().sub(this.lastTrackedPos);
        this.camera.position.add(delta);
        this.controls.target.add(delta);
        this.camLerpTarget?.pos.add(delta);
        this.camLerpTarget?.look.add(delta);
        this.lastTrackedPos.copy(target.look);
        this.controls.minDistance = target.min;
      } else this.clearSelection();
    } else if (this.currentPreset === 'solar') {
      const tracked = this.bodies.find((body) => body.id === this.selectedBodyId);
      this.controls.minDistance = tracked ? tracked.radius * 1.3 : 0.0005;
    }

    // Smooth camera preset transition
    if (this.camLerpTarget) {
      const fade =
        this.reduceMotion ||
        this.catalogFocus?.closeUp ||
        this.catalogFocus?.system ||
        this.catalogFocus?.center
          ? 1
          : 1 - Math.exp(-rawDt * (this.catalogFocus ? 14 : 7.5));
      this.camera.position.lerp(this.camLerpTarget.pos, fade);
      this.controls.target.lerp(this.camLerpTarget.look, fade);
      const { pos, look } = this.camLerpTarget;
      const tolerance = Math.min(0.25, pos.distanceTo(look) * 0.002);
      if (
        this.camera.position.distanceTo(pos) < tolerance &&
        this.controls.target.distanceTo(look) < tolerance
      ) {
        this.camera.position.copy(pos);
        this.controls.target.copy(look);
        this.camLerpTarget = null;
      }
    }

    // Keep a freely zoomed overview outside an expanding photosphere.
    if (
      this.reference &&
      !this.catalogFocus &&
      this.selectedBodyId === null &&
      this.bodies[0].radius > sunRadius
    ) {
      const sun = this.bodies[0];
      const offset = this.camera.position.clone().sub(sun.pos);
      if (offset.length() < sun.radius * 1.25)
        this.camera.position.copy(sun.pos).add(offset.setLength(sun.radius * 1.25));
    }

    // Camera shake
    if (!this.reduceMotion && this.shakeIntensity > 0.01) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeIntensity;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeIntensity;
      this.shakeIntensity *= 0.88;
    }

    this.controls.update();
    const localView =
      this.catalogFocus?.system || this.catalogFocus?.closeUp || typeof this.catalogFocus?.group === 'number';
    if (this.currentPreset === 'solar') {
      // Keep enough depth precision to focus on a true-scale Mercury and
      // still frame Neptune's entire orbit in the overview.
      this.camera.near = this.controls.getDistance() * 0.002;
    }
    if (this.currentPreset === 'solar' || this.galaxy) {
      // Leave room for the inspector when following a body on a phone.
      const width = this.container.clientWidth,
        height = this.container.clientHeight;
      const viewport =
        (this.catalogFocus?.system || this.catalogFocus?.center) && systemViewport(this.container);
      if (viewport && viewport.panel) {
        const { left, right, phone } = viewport;
        this.camera.setViewOffset(
          width,
          height,
          (width - left - right) / 2,
          phone ? height * 0.18 : 0,
          width,
          height,
        );
      } else if (
        (this.selectedBodyId !== null ||
          (this.catalogFocus && !this.catalogFocus.system && !this.catalogFocus.center)) &&
        width <= 680 &&
        height > width
      ) {
        this.camera.setViewOffset(width, height, 0, height * 0.13, width, height);
      } else if (this.timelineFrame && !this.catalogFocus && this.selectedBodyId === null) {
        // Fit the inner orbits above or beside the timeline. Only change
        // the projection, preserving camera, zoom and target in saves.
        const { top, bottom, left, right } = this.timelineFrame;
        const span = Math.min(width / 1.45, height);
        const available = Math.min((right - left) / 0.9, (bottom - top) / 0.68);
        const scale = THREE.MathUtils.clamp(available / span, 0.2, 1);
        const w = width * scale,
          h = height * scale;
        this.camera.setViewOffset(w, h, (w - left - right) / 2, (h - top - bottom) / 2, width, height);
      } else if (this.camera.view?.enabled) this.camera.clearViewOffset();
      else this.camera.updateProjectionMatrix();
    }
    if (this.currentPreset === 'solar') {
      const range = this.controls.getDistance();
      for (const b of this.bodies) {
        if (b.solarIndex === undefined) continue;
        b.displayRadius =
          this.settings.trueSize || this.catalogFocus?.group === 0
            ? b.radius
            : solarRadius(b.solarIndex, b.radius, this.camera.position.distanceTo(b.pos), this.camera.aspect);
        const sun = this.bodies[0];
        if (this.reference && b === sun && (this.settings.watchSun || sun.radius < sunRadius)) {
          // Keep even a white dwarf visible when enlarged. Ease the disk
          // down as it contracts, and always draw at least its true size.
          const marker = 1.2 * (sun.radius / sunRadius) ** 0.25;
          b.displayRadius = Math.max(sun.radius, Math.min(b.displayRadius, marker));
        }
        if (this.reference && sun.radius > sunRadius * 10 && b !== sun) {
          // Fade the size exaggeration near the photosphere. A magnified
          // disk should not poke through the star before physical contact.
          const gap = b.pos.distanceTo(sun.pos) - sun.radius;
          b.displayRadius = Math.max(b.radius, Math.min(b.displayRadius, gap * 0.6));
        }
        b.group.scale.setScalar(b.displayRadius / b.initialRadius);
        b.trailLine.visible = this.settings.showTrails && range > 2 && !localView;
      }
    }
    if (this.flight) this.flight.update(this.bodies, this.simTime * DAYS_PER_UNIT);
    else if (solar)
      this.catalog.update(
        this.bodies,
        this.simTime * DAYS_PER_UNIT,
        this.catalogFocus,
        this.camera,
        this.controls.getDistance(),
        this.settings,
        this.reference,
      );
    this.selectionRing.quaternion.copy(this.camera.quaternion);
    const camera = this.flight?.camera ?? this.camera;
    this.galaxy?.update(this.bodies, this.renderer.domElement.height);
    this.sky.update(camera, !!this.flight, undefined, !!this.galaxy);
    this.overlay.update(
      this.bodies,
      this.camera,
      this.flight || this.catalogFocus?.group === 0
        ? { ...this.settings, showOrbits: false, showLabels: false }
        : localView
          ? { ...this.settings, showOrbits: false }
          : this.settings,
      this.selectedBodyId,
      BASE_G * this.settings.gravityG,
      this.approachInstant === this.simTime,
      this.timelineFrame,
    );
    // Use the updated camera matrices and the current moving attractor.
    if (this.pointerDown && this.settings.tool === 'launch') this.updateSlingshotPrediction();
    if (this.pointerDown && this.settings.tool === 'belt') this.updateBeltPreview();
    if (this.settings.tool === 'orbit' && (this.pointerDown || this.ghostSphere.visible)) this.updateDropPreview();
    if (this.well) {
      const effect = strongestWellEffect(this.bodies, this.wellPos);
      this.wellGuide.update(this.camera, this.wellPos, this.pointerShift, effect?.body.group.position);
      this.aim = {
        state: 'well',
        reverse: this.pointerShift,
        active: this.well === 'applied' && !this.settings.paused,
        peak: effect && { name: effect.body.name, distance: effect.distance, acceleration: effect.acceleration },
      };
    }
    this.renderer.render(this.scene, camera);
    this.hdr.present();

    // Push stats to HUD at ~14Hz
    if (now - this.lastStatsPush > 72) {
      this.lastStatsPush = now;
      this.onStats({
        bodies: this.bodies.length,
        historyLength: this.history.length,
        disks: this.galaxy && {
          view: this.galaxy.view,
          distant: this.galaxy.view === 'starlight' ? null : distantGroups(this.galaxy.state, this.bodies),
        },
        solarView:
          this.currentPreset === 'solar'
            ? {
                reference: this.reference,
                focus: this.catalogFocus,
                center: this.catalog.centerStats,
                sun: this.catalog.sunStats,
                inner: this.controls.getDistance() < framing('solar', this.camera.aspect).length() * 0.25,
                closeUp: this.controls.getDistance() < 5,
                bodies: solarReadings(this.bodies),
                moon: this.liveMoon(),
              }
            : undefined,
        preset: this.currentPreset,
        mission:
          this.currentPreset === 'challenge'
            ? missionReading(this.mission, this.bodies, BASE_G * this.settings.gravityG)
            : null,
        fps: this.currentFps,
        simTime: this.simTime,
        mergers: this.mergers,
        lastNote: this.lastNote,
        eventBanner: this.eventBanner,
        eventSeq: this.eventSeq,
        aim: this.aim,
        selected: this.computeSelectedTelemetry(),
      });
    }
  };

  public dispose() {
    this.endSizeComparison();
    this.endTour();
    this.setFlight(null);
    cancelAnimationFrame(this.rafId);
    const el = this.renderer.domElement;
    el.removeEventListener('pointerdown', this.onPointerDown);
    el.removeEventListener('pointerleave', this.clearDropHover);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointercancel', this.onPointerCancel);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('keydown', this.onDirectionKey);
    window.removeEventListener('keyup', this.onDirectionKey);
    el.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('resize', this.onResize);
    this.viewSize.disconnect();
    this.resetScene();
    this.overlay.dispose();
    this.launchGuide.dispose();
    this.dropGuide.dispose();
    this.beltGuide.dispose();
    this.wellGuide.dispose();
    this.catalog.dispose();
    this.sky.dispose();
    this.sound.dispose();
    this.controls.dispose();
    this.shockwaveGeo.dispose();
    this.sparkGeo.dispose();
    this.scene.traverse((object) => {
      if (object instanceof THREE.Mesh || object instanceof THREE.Line) {
        object.geometry.dispose();
        object.material.dispose();
      }
    });
    this.hdr.dispose();
    this.renderer.dispose();
    if (el.parentElement) {
      el.parentElement.removeChild(el);
    }
  }
}
