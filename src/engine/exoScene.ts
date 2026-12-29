import { LAST_DAY, PlaybackClock } from './calendar';
import { type ExoGravity, placeGravityCenters } from './exoGravity';
import type { VisitEvolution, VisitEpoch } from './exoEvolution';
import { GravityTrails } from './gravityTrails';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  componentStyle,
  stellarLuminosity,
  makePlanet,
  makeStar,
  type ExoArt,
  type StarLight,
} from './exoArt';
import { hostPosition, orbitPoint, orbitPosition, type ExoOrbit, type KeplerPath } from './exoDynamics';
import { SYSTEM_EPOCH_JD, AU_PER_LY, TravelSky, type Destination } from './stellarTravel';
import type { Planet } from './exoplanets';
import type { SkyMode } from './sky';

import { componentLabel, type Group, type Scope, type VisitSystem } from './multipleSystems';

export type FocusBody = Planet | string | null;
export type VisitOptions = {
  to: Destination;
  from?: Destination;
  system: VisitSystem;
  gravity?: ExoGravity;
  evolution?: VisitEvolution;
  scope?: Scope;
  offset?: number; // elapsed preview days, including zero at the start
  centers: boolean;
  days: number;
  focus: FocusBody;
  labels: boolean;
  trueSize: boolean;
  lines: boolean;
  rate: number;
  paused: boolean;
  reduce: boolean;
  choose: (focus: FocusBody) => void;
  sync: (days: number, remaining: number, limited: boolean) => void;
};
type Body = {
  art: ExoArt;
  orbit?: ExoOrbit;
  lost?: boolean;
  group?: Group;
  focus: Exclude<FocusBody, null>;
  label: HTMLSpanElement;
  path?: THREE.LineLoop<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  windPath?: KeplerPath | null;
  radius: number | null;
  position: THREE.Vector3;
};
const sunAU = 695700 / 149597870.7;
const earthAU = 6378.1 / 149597870.7;
const colors = ['#70c8fa', '#ffaf81', '#7edbd0', '#dcadff', '#e4d396', '#94b1ff', '#f5a3ba', '#9ed497'];
const ease = (v: number) => v * v * (3 - 2 * v);
const normalized = (t: number) => Math.min(1, Math.max(0, t));

function makePath(o: KeplerPath, color: string, scale = 1) {
  const points = Array.from({ length: 384 }, (_, i) => orbitPoint(o, i / 384).multiplyScalar(scale));
  return new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints(points),
    new THREE.LineBasicMaterial({
      color,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      toneMapped: false,
    }),
  );
}

export class ExoScene {
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(34, 1, 0.001, 10);
  private controls: OrbitControls;
  private sky: TravelSky;
  private labels = document.createElement('div');
  private bodies: Body[] = [];
  private star?: ReturnType<typeof makeStar>;
  private epoch?: VisitEpoch;
  private tracks: { line: ReturnType<typeof makePath>; group: Group; kind: Scope['kind']; radius: number }[] =
    [];
  private lights: StarLight[] = [];
  private centerMark = document.createElement('div');
  private lastScope?: Scope;
  private previewing = false;
  private clock = new PlaybackClock();
  private history?: GravityTrails;
  private limitedUntil = 0;
  private origin = new THREE.Vector3();
  private host = new THREE.Vector3();
  private start = 0;
  private last = 0;
  private sent = 0;
  private width = 0;
  private height = 0;
  private lastFocus: FocusBody | undefined;
  private frameRadius: number;
  private approach = true;
  private spots: { x: number; y: number; r: number; body: Body }[] = [];
  private down?: { x: number; y: number; id: number };
  private listeners = new AbortController();
  private view?: {
    start: number;
    begin: THREE.Vector3;
    offset: THREE.Vector3;
    end: THREE.Vector3;
    duration: number;
  };
  private direction = new THREE.Vector3();
  private target = new THREE.Vector3();
  private targetOffset = new THREE.Vector3();

  constructor(
    private canvas: HTMLCanvasElement,
    public options: VisitOptions,
    private skyMode: SkyMode,
  ) {
    this.scene.background = new THREE.Color(0);
    this.sky = new TravelSky(options.to, options.from);
    this.sky.field.visible = skyMode !== 'Off';
    this.scene.add(this.sky.field);
    this.frameRadius = Math.max(
      ...options.system.orbits.map((o) => o.axis * (1 + o.ecc)),
      (options.to.host.radius ?? 1) * sunAU * 2,
    );
    this.labels.className = 'exo-labels';
    this.labels.setAttribute('aria-hidden', 'true');
    canvas.after(this.labels);
    this.centerMark.className = 'mass-center';
    this.centerMark.hidden = true;
    this.labels.append(this.centerMark);
    const hierarchy = options.system.hierarchy;
    const add = (
      focus: Body['focus'],
      art: ExoArt,
      radius: number | null,
      orbit?: ExoOrbit,
      group?: Group,
    ) => {
      const label = document.createElement('span');
      const color =
        typeof focus === 'string'
          ? ['#ffd396', '#a6d9ff', '#ff967d', '#e5bbff'][this.bodies.length]
          : colors[(this.bodies.length - (hierarchy?.data.stars.length ?? 1)) % colors.length];
      label.textContent =
        typeof focus === 'string'
          ? focus === 'star'
            ? options.to.host.name
            : componentLabel(hierarchy!.data, focus)
          : hierarchy
            ? focus.name.split(' ').at(-1)!
            : focus.name.replace(options.to.host.name + ' ', '');
      label.style.color = color;
      label.hidden = true;
      this.labels.appendChild(label);
      const path = orbit ? makePath(orbit, color) : undefined;
      if (path) {
        this.scene.add(path);
        if (group && orbit)
          this.tracks.push({ line: path, group, kind: 'planets', radius: orbit.axis * (1 + orbit.ecc) });
      }
      this.scene.add(art.group);
      this.bodies.push({ focus, art, position: art.group.position, radius, label, path, orbit, group });
    };
    const h = options.system.host;
    if (hierarchy) {
      const { data, groups } = hierarchy;
      for (const star of data.stars) {
        const g = groups.get(star.name)!;
        add(
          star.name,
          makeStar(componentStyle(star)),
          star.radius ? star.radius * sunAU : null,
          undefined,
          g,
        );
        this.lights.push({ position: g.anchor, luminosity: stellarLuminosity(star) });
      }
      for (const { group, path, scale } of hierarchy.tracks) {
        const line = makePath(path, scale < 0 ? '#ffc574' : '#91d9ff', scale);
        line.material.opacity = 0.76;
        this.scene.add(line);
        this.tracks.push({ line, group, kind: 'pair', radius: Math.abs(scale) * path.axis * (1 + path.ecc) });
      }
    } else {
      this.star = makeStar(h);
      add('star', this.star, h.radius ? h.radius * sunAU : null);
    }
    for (const p of h.planets)
      add(
        p,
        makePlanet(p),
        p.radius ? p.radius * earthAU : null,
        options.system.orbits.find((o) => o.planet === p),
        hierarchy?.parent.get(p),
      );
    this.camera.position.set(0, 0, 1);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enablePan = false;
    this.controls.rotateSpeed = 0.56;
    this.controls.addEventListener('start', () => {
      this.view = undefined;
    });
    const binding = { signal: this.listeners.signal };
    canvas.addEventListener(
      'pointerdown',
      (e) => {
        this.down =
          e.isPrimary && e.button === 0 ? { x: e.clientX, y: e.clientY, id: e.pointerId } : undefined;
      },
      binding,
    );
    canvas.addEventListener(
      'pointermove',
      (e) => {
        if (this.down && Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) > 6)
          this.down = undefined;
      },
      binding,
    );
    canvas.addEventListener(
      'pointercancel',
      () => {
        this.down = undefined;
      },
      binding,
    );
    canvas.addEventListener(
      'pointerup',
      (e) => {
        const start = this.down;
        this.down = undefined;
        if (!start || start.id !== e.pointerId || this.approach) return;
        const bounds = canvas.getBoundingClientRect();
        const point = this.spots
          .map((s) => ({ ...s, d: Math.hypot(e.clientX - bounds.left - s.x, e.clientY - bounds.top - s.y) }))
          .filter((s) => s.d <= Math.max(16, s.r))
          .sort((a, b) => a.d - b.d)[0];
        if (point) this.options.choose(point.body.focus);
      },
      binding,
    );
  }

  skip() {
    if (!this.approach) return;
    this.approach = false;
    this.lastFocus = undefined;
  }
  reset() {
    this.lastFocus = undefined;
  }

  // Fit the preview above its readout without touching a visitor's
  // rotation or dolly distance. Always calculate the base framing at 1×.
  private viewport(focus: Body | undefined, previewing: boolean) {
    this.previewing = previewing;
    const w = this.width,
      h = this.height;
    const phone = w < 760,
      landscape = h < 520;
    const details = !!focus && !phone && !landscape;
    const tall = this.options.system.hierarchy && !focus && phone && !landscape;
    const freeW = w - (details ? 308 : 0);
    const freeH = Math.max(h * 0.36, h - (landscape ? 154 : tall ? 438 : phone ? 320 : 280));
    let y = landscape ? 18 : tall ? -24 : phone ? 24 : 30;
    this.camera.zoom = 1;
    if (previewing && (landscape || tall)) {
      const available = h - (landscape ? 186 : 438);
      this.camera.zoom = Math.min(1, Math.max(80, available) / freeH);
      y = landscape ? 26 : -6;
    }
    this.camera.setViewOffset(w, h, details ? 154 : 0, y, w, h);
    return { freeW, freeH };
  }

  private frame(now: number, focus: Body | undefined, snap: boolean) {
    const h = this.height;
    const multiple = this.options.system.hierarchy;
    const { freeW, freeH } = this.viewport(focus, false);
    const focal = 0.5 * h * this.camera.projectionMatrix.elements[5];
    // Fit the actual inclined paths to both screen dimensions. A spherical
    // bound wastes much of the screen on compact, nearly coplanar systems.
    const alignment = new THREE.Vector3(0.19, 0.83, 1).normalize();
    // Keep a highly inclined pair from opening edge-on. Rotate the
    // observer, preserving the mutual inclinations and sky coordinates.
    const scope = this.options.scope;
    const guide = scope
      ? scope.kind === 'pair'
        ? scope.group.path
        : scope.group.orbits[0]
      : multiple?.root.path;
    if (guide) {
      const normal = guide.p.clone().cross(guide.q).normalize();
      if (normal.dot(alignment) < 0) normal.negate();
      if (normal.dot(alignment) < 0.76)
        alignment.projectOnPlane(normal).setLength(0.6).addScaledVector(normal, 0.8);
    }
    const inverse = new THREE.Matrix4().lookAt(alignment, new THREE.Vector3(), this.camera.up).transpose();
    const point = new THREE.Vector3();
    if (this.tracks.length) {
      this.frameRadius = Math.max(
        ...this.tracks
          .filter((t) => !scope || (t.group === scope.group && t.kind === scope.kind))
          .map((t) => t.radius),
      );
    }
    let overview = this.frameRadius * 1.6;
    if (this.epoch) {
      // When the last orbit disappears, fit the star itself on narrow phones.
      overview = Math.max(
        overview,
        (this.physicalRadius(this.bodies[0]) * focal) / (0.28 * Math.min(freeW, freeH)),
      );
    }
    const paths = this.tracks.length
      ? this.tracks
          .filter((t) => !scope || (t.group === scope.group && t.kind === scope.kind))
          .map((t) => t.line)
      : this.bodies.map((b) => (b.lost || b.windPath === null ? undefined : b.path));
    const frameCenter = scope
      ? scope.kind === 'pair'
        ? scope.group.anchor
        : scope.group.center
      : new THREE.Vector3();
    const includePoint = () => {
      point.sub(frameCenter).applyMatrix4(inverse);
      overview = Math.max(
        overview,
        point.z + 2.26 * focal * Math.max(Math.abs(point.x) / freeW, Math.abs(point.y) / freeH),
      );
    };
    for (const path of paths) {
      if (!path) continue;
      const track = path.geometry.getAttribute('position');
      for (let i = 0; i < track.count; i++) {
        point.fromBufferAttribute(track, i).multiply(path.scale).add(path.position);
        includePoint();
      }
    }
    // Escaping planets have a position but no closed orbit to frame.
    for (const body of this.bodies) {
      if (body.lost || body.windPath !== null) continue;
      point.copy(body.position);
      includePoint();
    }
    const rad = focus ? this.physicalRadius(focus) : 0;
    const dist = focus
      ? Math.max(
          rad * 2.8,
          (rad * focal) / (Math.min(freeW, freeH) * (typeof focus.focus === 'string' ? 0.27 : 0.355)),
        )
      : overview;
    if (focus?.orbit) {
      const sun = focus.group?.star
        ? focus.group.anchor
        : focus.group
          ? this.lights.reduce((a, b) =>
              a.luminosity / a.position.distanceToSquared(focus.position) >
              b.luminosity / b.position.distanceToSquared(focus.position)
                ? a
                : b,
            ).position
          : this.host;
      const toward = sun.clone().sub(focus.position).normalize();
      const side = new THREE.Vector3(0, 1, 0).cross(toward);
      if (side.lengthSq() < 0.01) side.set(1, 0, 0);
      alignment.copy(toward).multiplyScalar(0.52).addScaledVector(side.normalize(), 0.84).normalize();
    }
    this.controls.minDistance = focus ? rad * 1.23 : Math.max(1e-10, overview * 0.00002);
    this.controls.maxDistance = Math.max(dist * 8, overview * 8);
    const end = alignment.multiplyScalar(dist);
    this.view = {
      start: now,
      begin: this.controls.target.clone(),
      offset: this.camera.position.clone().sub(this.controls.target),
      end,
      duration: snap || this.options.reduce ? 0 : 650,
    };
    this.lastScope = this.options.scope;
    this.lastFocus = this.options.focus;
    this.targetOffset.copy(end);
  }

  private physicalRadius(b: Body) {
    // A missing size in a close-up is an illustration. Never let a wide
    // companion's orbital scale determine the size of a planet.
    return b.radius ?? (typeof b.focus === 'string' ? sunAU : earthAU);
  }

  private updateStar(epoch?: VisitEpoch) {
    if (!this.star || (!epoch && !this.epoch)) return;
    const primary = this.bodies[0];
    const opt = this.options;
    const oldRadius = this.physicalRadius(primary);
    const oldFrame = this.frameRadius;
    const sample = epoch?.star;
    const previous = this.epoch;
    this.epoch = epoch;
    const radius = sample?.radius ?? opt.system.host.radius;
    primary.radius = radius ? radius * sunAU : null;
    if (!sample) this.star.resetSurface();
    else if (sample.age !== previous?.star.age)
      this.star.setSurface(sample.temperature, sample.radius, sample.stage === 'White dwarf');
    const r = this.physicalRadius(primary);
    this.frameRadius = r * (epoch ? 4 : 2);
    for (const body of this.bodies) {
      if (!body.orbit) continue;
      const state = epoch?.planets.get(body.orbit.planet);
      body.lost = !!state?.unavailable;
      const path = state?.path;
      const line = body.path!;
      if (body.windPath !== path) {
        body.windPath = path;
        // A wind can change both the eccentricity and the direction of
        // periapsis. Restore the original geometry when seeking backwards.
        if (path !== null) {
          const vertices = line.geometry.getAttribute('position');
          const point = new THREE.Vector3();
          for (let i = 0; i < vertices.count; i++) {
            orbitPoint(path ?? body.orbit, i / vertices.count, point);
            vertices.setXYZ(i, point.x, point.y, point.z);
          }
          vertices.needsUpdate = true;
          line.geometry.computeBoundingSphere();
        }
      }
      line.scale.setScalar(path ? 1 : (state?.scale ?? 1));
      if (!body.lost) {
        const extent = state
          ? state.axis === null
            ? state.relative.length()
            : state.axis * (1 + state.ecc)
          : body.orbit.axis * (1 + body.orbit.ecc);
        this.frameRadius = Math.max(this.frameRadius, extent);
      } else if (opt.focus === body.focus) {
        // Return to the system immediately, before the camera can fly into the star.
        opt.focus = null;
        opt.choose(null);
        this.reset();
      }
    }
    if ((previous?.active === 0) !== (epoch?.active === 0) && !opt.focus) this.reset();
    // Follow changing distances without snapping the user's viewing angle.
    const factor = opt.focus === 'star' ? r / oldRadius : !opt.focus ? this.frameRadius / oldFrame : 1;
    if (factor !== 1 && this.lastFocus === opt.focus) {
      const target = this.controls.target;
      this.camera.position.sub(target).multiplyScalar(factor).add(target);
      this.controls.minDistance *= factor;
      this.controls.maxDistance *= factor;
      this.targetOffset.multiplyScalar(factor);
      this.view?.end.multiplyScalar(factor);
    }
    if (!opt.focus)
      this.controls.minDistance = epoch
        ? Math.max(1.23 * r, epoch.host.length() + r)
        : Math.max(1e-10, this.targetOffset.length() * 0.00002);
  }

  resume(now: number) {
    if (!this.last) return;
    const paused = now - this.last;
    this.start += paused;
    if (this.view) this.view.start += paused;
    this.last = now;
  }

  render(renderer: THREE.WebGLRenderer, now: number) {
    const opt = this.options;
    if (!this.start) this.start = now;
    const { gravity, scope, system } = opt;
    if (this.history?.gravity !== gravity || (this.history && this.history.scope !== scope)) {
      this.history?.dispose();
      this.limitedUntil = 0;
      this.history = gravity
        ? new GravityTrails(
            gravity,
            system,
            scope,
            new Map(this.bodies.map((b) => [b.focus, b.label.style.color])),
          )
        : undefined;
      if (this.history) for (const { line } of this.history.trails.values()) this.scene.add(line);
    }
    if (this.last && !opt.paused && !this.approach) {
      const delta = (Math.max(0, now - this.last) * opt.rate) / 1000;
      if (gravity) {
        const target = Math.min(SYSTEM_EPOCH_JD + LAST_DAY, this.clock.advance(gravity.jd, delta));
        const actual = gravity.advance(target, 4, this.history?.sample);
        if (actual < target) this.limitedUntil = now + 750;
        opt.days = actual - SYSTEM_EPOCH_JD;
      } else opt.days = Math.min(LAST_DAY, this.clock.advance(opt.days, delta));
    }
    this.last = now;
    const jd = SYSTEM_EPOCH_JD + opt.days;
    const { hierarchy } = system;
    const epoch = !gravity && !hierarchy ? opt.evolution?.(opt.days) : undefined;
    this.updateStar(epoch);
    if (gravity) {
      if (hierarchy) placeGravityCenters(system, gravity);
      else this.host.copy(gravity.byKey.get('star')!.position);
    } else if (hierarchy) hierarchy.update(jd, opt.offset);
    else if (epoch) this.host.copy(epoch.host);
    else hostPosition(system, jd, this.host);
    const center = scope
      ? scope.kind === 'pair'
        ? scope.group.anchor
        : scope.group.center
      : (hierarchy?.root.center ?? (gravity ? this.origin : undefined));
    for (const track of this.tracks) {
      track.line.position.copy(track.group.anchor);
      track.line.visible =
        !gravity &&
        opt.lines &&
        !opt.focus &&
        (!scope || (track.group === scope.group && track.kind === scope.kind));
    }
    const focus = this.bodies.find((b) => b.focus === opt.focus);
    const isolated = !!focus && !focus.orbit && typeof focus.focus !== 'string';
    for (const body of this.bodies) {
      const anchor = body.group?.anchor ?? this.host;
      const integrated = gravity?.byKey.get(body.focus);
      const state = body.orbit && epoch?.planets.get(body.orbit.planet);
      if (integrated) body.position.copy(integrated.position);
      else if (state) body.position.copy(state.relative).add(anchor);
      else if (body.orbit) orbitPosition(body.orbit, jd, body.position, opt.offset).add(anchor);
      else body.position.copy(anchor);
      if (body.path && !hierarchy) {
        body.path.position.copy(this.host);
        body.path.visible = !body.lost && body.windPath !== null && !gravity && opt.lines && !focus;
      }
    }
    const w = this.canvas.clientWidth,
      h = this.canvas.clientHeight;
    if (!w || !h) return;
    const resized = this.width !== w || this.height !== h;
    this.width = w;
    this.height = h;
    const changed = this.lastFocus !== opt.focus || this.lastScope !== scope;
    if (changed || resized) this.frame(now, focus, resized || this.lastFocus === undefined);
    const previewing = opt.offset !== undefined;
    if (this.previewing !== previewing) this.viewport(focus, previewing);
    if (focus) this.target.copy(focus.position);
    else if (center) this.target.copy(center);
    else this.target.set(0, 0, 0);
    const camera = this.camera;
    const arrival = this.targetOffset.length();
    const route = (this.sky.distance ?? 0) * AU_PER_LY;
    let remaining = 0;
    if (this.approach && !opt.reduce && route > arrival) {
      const phase = normalized((now - this.start) / 2450);
      const settle = ease(normalized((phase - 0.57) / 0.43));
      const distance = route * Math.pow(arrival / route, ease(phase));
      remaining = normalized((distance - arrival) / (route - arrival));
      this.controls.target.copy(this.target);
      camera.position
        .copy(this.sky.approach)
        .lerp(this.targetOffset.clone().normalize(), settle)
        .normalize()
        .multiplyScalar(distance)
        .add(this.target);
      camera.lookAt(this.target);
      this.approach = phase < 1;
      this.view = undefined;
    } else {
      this.approach = false;
      if (this.view) {
        const v = this.view;
        const t = v.duration ? ease(normalized((now - v.start) / v.duration)) : 1;
        this.controls.target
          .copy(v.begin)
          .lerp(this.target, v.end.length() < v.offset.length() ? 1 - (1 - t) ** 6 : t ** 6);
        const d = v.end.length() * Math.pow(v.offset.length() / v.end.length(), 1 - t);
        const ray = v.offset.clone().normalize().lerp(v.end.clone().normalize(), t).normalize();
        camera.position.copy(this.controls.target).addScaledVector(ray, d);
        if (t === 1) this.view = undefined;
      } else if (focus || scope) {
        camera.position.sub(this.controls.target).add(this.target);
        this.controls.target.copy(this.target);
      }
      this.controls.update();
    }
    this.controls.enabled = !this.approach;
    camera.updateMatrixWorld();
    const distance = this.controls.getDistance();
    camera.near = Math.max(1e-12, distance * 0.0001);
    camera.far = Math.max(distance * 3, this.frameRadius * 4 + distance);
    camera.updateProjectionMatrix();
    this.sky.update(camera, remaining, this.approach || this.skyMode === 'Rotating');
    const focal = 0.5 * h * camera.projectionMatrix.elements[5];
    this.spots = [];
    const labels: { x: number; y: number; size: number }[] = [];
    const maxRadius = hierarchy ? Math.max(...hierarchy.data.stars.map((s) => s.radius ?? s.mass)) : 1;
    for (const b of this.bodies) {
      b.label.hidden = true;
      const active = b === focus;
      const star = typeof b.focus === 'string';
      const node = b.art.group;
      node.visible = isolated ? active : star || (!!b.orbit && !b.lost);
      if (!focus && scope && b.group) {
        if (scope.kind === 'planets') node.visible = node.visible && scope.group === b.group;
        else
          node.visible =
            star && !!scope.group.children?.some((g) => g === b.group || g.children?.includes(b.group!));
      }
      if (!node.visible) continue;
      const p = b.position.clone().project(camera);
      const z = -b.position.clone().applyMatrix4(camera.matrixWorldInverse).z;
      let minPixels = star ? Math.min(20, w * 0.032) : Math.min(8, w * 0.014);
      if (!focus && !scope && b.orbit && b.group?.star && !opt.trueSize) {
        // The local planetary orbits of a wide pair can be subpixel at
        // system scale. Leave them to the local view until zoom resolves them.
        const spacing = (b.orbit.axis * focal) / Math.max(z, 1e-12);
        if (spacing < 2) {
          node.visible = false;
          continue;
        }
        minPixels = Math.min(minPixels, Math.max(2, spacing * 0.25));
      }
      if (star && hierarchy && b.group?.star) {
        const s = b.group.star;
        minPixels = Math.min(17, w * 0.03) * Math.max(0.4, ((s.radius ?? s.mass) / maxRadius) ** 0.4);
        const parent = hierarchy.tracks.find((t) => t.child === b.group)!;
        const spacing = (parent.path.axis * focal) / Math.max(z, 1e-12);
        const unresolved = spacing < 6 && parent.group !== hierarchy.root;
        if (!scope && !focus && !opt.trueSize && unresolved && parent.scale > 0) {
          node.visible = false;
          continue;
        }
        if (!scope && !focus && !unresolved) minPixels = Math.min(minPixels, Math.max(3, spacing * 0.32));
        const caption = componentLabel(hierarchy.data, !scope && unresolved ? parent.group.name : s.name);
        if (b.label.textContent !== caption) b.label.textContent = caption;
      }
      const enlarged = !focus && !opt.trueSize;
      const radius = Math.max(
        b.radius ?? (active ? this.physicalRadius(b) : 0),
        enlarged ? (minPixels * Math.min(z, arrival)) / focal : 0,
        // Keep the destination visible as an unresolved point during flight.
        this.approach && star && !opt.trueSize ? (z * (1.5 + 3 * (1 - remaining))) / focal : 0,
      );
      node.visible = radius > 0;
      node.scale.setScalar(radius);
      if (node.visible) {
        this.direction.copy(b.group?.anchor ?? this.host).sub(b.position);
        if (this.direction.lengthSq() < 1e-28) this.direction.set(-0.6, 0.3, 0.75);
        b.art.update(
          opt.reduce ? 0 : now * 0.001,
          this.direction.normalize(),
          hierarchy && !isolated ? this.lights : undefined,
        );
      }
      if (z <= 0 || Math.abs(p.x) > 1 || Math.abs(p.y) > 1 || Math.abs(p.z) > 1) continue;
      const x = ((p.x + 1) * w) / 2,
        cy = ((1 - p.y) * h) / 2,
        r = Math.max(1, (radius * focal) / z);
      this.spots.push({ x, y: cy, r, body: b });
    }
    if (this.history)
      for (const body of this.bodies) {
        const trail = this.history.trails.get(body.focus);
        if (trail) {
          trail.line.visible = opt.lines && !focus && body.art.group.visible;
          if (trail.line.visible) trail.draw(center);
        }
      }
    const marker = this.centerMark;
    marker.hidden = !center || !!focus || this.approach || !opt.centers;
    if (center && !marker.hidden) {
      const p = center.clone().project(camera);
      const x = ((p.x + 1) * w) / 2,
        y = ((1 - p.y) * h) / 2;
      marker.style.transform = 'translate(' + x + 'px,' + y + 'px) translate(-50%,-50%)';
      labels.push({ x, y, size: 8 });
    }
    if (opt.labels && !focus && !this.approach)
      for (const { body: b, x, y: cy, r } of this.spots) {
        if (b.focus === 'star') continue;
        const size = b.label.textContent!.length * 3.7 + 7;
        for (const sign of [-1, 1]) {
          const y = cy + sign * (r + 15);
          if (
            x < size ||
            x > w - size ||
            y < 78 ||
            y > h - (this.previewing ? (h < 520 ? 114 : w < 760 ? 212 : 156) : 86) ||
            labels.some((q) => Math.abs(x - q.x) < size + q.size && Math.abs(y - q.y) < 19) ||
            this.spots.some(
              (q) => q.body !== b && Math.abs(x - q.x) < size + q.r && Math.abs(y - q.y) < q.r + 10,
            )
          )
            continue;
          labels.push({ x, y, size });
          b.label.hidden = false;
          b.label.style.transform =
            'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) translate(-50%,-50%)';
          break;
        }
      }
    renderer.render(this.scene, camera);
    if (
      now - this.sent > 70 ||
      changed ||
      resized ||
      (remaining === 0 && this.sent < this.start + 2450 && now >= this.start + 2450)
    ) {
      this.sent = now;
      opt.sync(opt.days, remaining, now < this.limitedUntil);
    }
  }
  dispose() {
    this.listeners.abort();
    this.controls.dispose();
    this.canvas.style.touchAction = 'none';
    this.labels.remove();
    this.sky.dispose();
    this.history?.dispose();
    for (const track of this.tracks)
      if (track.kind === 'pair') {
        track.line.geometry.dispose();
        track.line.material.dispose();
      }
    for (const b of this.bodies) {
      b.art.dispose();
      if (b.path) {
        b.path.geometry.dispose();
        b.path.material.dispose();
      }
    }
  }
}
