import { PerspectiveCamera, Vector3 } from "three";
import { type Flight, LEVEL, type Sample, type Terrain, terrain } from "../physics";
import type { Viewpoint } from "../state/look";
import { sampleAt } from "../state/sampling";
import { type CameraMode, isOwn, type Run } from "../state/store";
import { closeFilm, type Film, flightFilm, type Shot } from "./film";
import { frameBox, type Room, seeAll } from "./frame";
import { OVER_GROUND, OwnCamera } from "./own";
import type { Sight } from "./trees";

const DEG = Math.PI / 180;
/** Tee view and overview: high behind the tee, for the whole flight in one picture */
const EYE = new Vector3(-24, 0, 7.5);
/** seconds for a camera move to cover about two thirds of the way */
const EASE_S = 0.28;
/** the same for stepping back to the overview after the disc has come to rest */
const STEP_BACK_S = 0.7;
/** how long the flight camera stays with the disc at rest */
const LOOK_S = 2.2;
/** With a basket: how long it watches the disc at rest before the cut to the next throw, and how long that one stays */
const CUT_S = 1.3;
const LIE_S = 2.9;
/** The next throw as the player sees it: this far behind the disc, at this height, looking down by this much */
const LIE = { behind: 4, up: 1.75, down: 9 * DEG, lens: 50, tall: 62 } as const;
/** the tee view widens in steps of this angle */
const STEP = 4 * DEG;
/** room for the camera buttons above the highest flight, css pixels */
const HEADROOM_PX = 68;
/** how far a finger turns the camera, radians per css pixel */
const TURN = 0.0062;
/** Side looks down a little, so that the grass shows where a disc lands. Above is not quite straight down: trees and hills keep their shape */
const LOOKS = { side: { az: 90, down: 7 }, above: { az: 0, down: 72 } } as const;
/** Fit never looks along the grass, where one line hides the other, and never straight down */
const [FIT_LOW, FIT_HIGH] = [18 * DEG, 80 * DEG];
/** room at the sides, css pixels */
const MARGIN_PX = 26;
/** seconds for the picture to slide aside when the settings open */
const SLIDE_S = 0.07;

type Pose = ReturnType<typeof seeAll>;
const shot = (): Shot => ({ position: new Vector3(), target: new Vector3(), fov: 45 });
const sightsOf = (eye: Vector3, flights: readonly Flight[]): Sight[] =>
  flights.flatMap(({ samples }) =>
    samples.filter((_, i) => i % 40 === 0).map((s): Sight => [eye, new Vector3(s.x, s.y, s.z)]),
  );
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Parts of the picture that lie under something else, css pixels. */
export interface Covered {
  left: number;
  right: number;
  below: number;
  /** height of the strip of buttons at the lower edge of the free part: a camera that frames throws keeps them above it */
  low?: number;
  /** too small to move the picture for, but no sign is put behind them */
  buttons: readonly Box[];
}
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type Place = Pick<Sample, "x" | "y" | "z">;

/** The thrower, for the cameras. */
export interface Onlooker {
  /** seconds before the release as a negative number, or after it */
  time: number;
  /** his hips */
  at: Vector3;
  /** the side on which the disc leaves him, 1 is left */
  side: -1 | 1;
}
/** Close: the throw from the side, until this long after the release, this far away, at this height */
const WATCH = { until: 0.32, far: 4.3, up: 1.45, lens: 40, tall: 52 } as const;

/** What there is to see: the plan before a throw, the disc on its way, or everything at rest. */
export type Phase = "plan" | "flight" | "rest";

/**
 * All cameras in one. Each mode has an exact pose for a given time. When the mode or the flights change, the
 * difference to the old pose is kept and faded out, so moves are smooth but the camera never lags behind the disc.
 * The throw itself starts with a cut, as on television: a camera that is still travelling would hide the speed.
 */
export class CameraRig {
  readonly camera = new PerspectiveCamera(45, 1, 0.1, 3000);
  private readonly now = shot();
  private readonly want = shot();
  private readonly offset = shot();
  private mode: CameraMode = "flight";
  private phase: Phase = "plan";
  /** seconds since the disc came to rest, for the flight camera */
  private rested = 0;
  private easing = false;
  private ease = EASE_S;
  /** camera moves of the flights in view, made when first needed */
  private films: { flight?: Film; close?: Film; of?: Flight } = {};
  /** share of the picture height kept free at the top */
  private headroom = 0.12;
  /** share of the picture width and height that is free */
  private open = 1;
  private openHigh = 1;
  private low = 12;
  private width = 1;
  private height = 1;
  /** how far the middle of the free part is from the middle of the picture, css pixels, now and wanted */
  private readonly slide = { x: 0, y: 0, toX: 0, toY: 0 };
  private started = false;
  private land: Terrain = terrain(LEVEL);
  /** higher behind a raised tee, to look over its edge */
  readonly eye = EYE.clone();
  private frame = { azimuth: 0, elevation: 0, fov: 40 };
  private readonly own = new OwnCamera(this.land);
  private readonly disc = new Vector3();

  constructor() {
    this.camera.up.set(0, 0, 1);
  }

  /** The strips at the edges lie under numbers or settings. The scene is centred in the rest. */
  setSize(width: number, height: number, { left, right, below, low = 12 }: Covered): void {
    const same = this.width === width && this.height === height;
    this.camera.aspect = width / height;
    this.width = width;
    this.height = height;
    this.open = (width - left - right) / width;
    this.openHigh = (height - below) / height;
    this.low = Math.min(low, 0.25 * (height - below));
    const { slide } = this;
    slide.toX = (right - left) / 2;
    slide.toY = below / 2;
    // a new window size is a new picture, but settings that open push the old one aside
    if (!same || !this.started) Object.assign(slide, { x: slide.toX, y: slide.toY });
    this.headroom = Math.min(0.3, HEADROOM_PX / height);
    this.films = {};
  }

  // --- the visitor's own camera ---
  /** Turns by css pixels. */
  turn(dx: number, dy: number): void {
    this.own.turn(-dx * TURN, dy * TURN);
  }
  move(dx: number, dy: number): void {
    if (!isOwn(this.mode)) return;
    const perPixel =
      (2 * Math.tan((this.camera.fov * DEG) / 2) * this.own.eye.distanceTo(this.own.at)) / this.height;
    this.own.move(dx * perPixel, dy * perPixel, this.mode);
  }
  zoom(by: number): void {
    if (isOwn(this.mode)) this.own.zoom(by, this.mode);
  }
  get viewpoint(): Viewpoint {
    const own = isOwn(this.mode);
    const { eye, at } = own ? this.own : { eye: this.now.position, at: this.now.target };
    return { eye: eye.toArray(), at: at.toArray() };
  }
  set viewpoint({ eye, at }: Viewpoint) {
    this.hold();
    this.own.place(new Vector3(...eye), new Vector3(...at));
  }
  /** Goes back, looking the way it looks, until everything that is shown is in the picture. */
  showAll(): void {
    this.hold();
    const way = this.now.target.clone().sub(this.now.position).normalize();
    const az = Math.atan2(way.y, way.x);
    const down = clamp(-Math.asin(clamp(way.z, -1, 1)), FIT_LOW, FIT_HIGH);
    const points = this.paths.flat();
    points.push({ x: 0, y: 0, z: this.land.height(0, 0) + 1 });
    const { eye, at } = seeAll(points, az, down, this.room());
    this.own.place(eye, at);
  }
  /** The free part of the picture for a camera that frames throws, as tangents from the middle of it. */
  private room(): Room {
    const fov = this.own.lens("stay", this.camera.aspect * this.open);
    const half = Math.tan((fov * DEG) / 2);
    const perPixel = (2 * half) / this.height;
    const high = half * this.openHigh;
    return {
      fov,
      side: Math.max(0.4 * half * this.open, half * this.camera.aspect * this.open - MARGIN_PX * perPixel),
      top: Math.max(0.3 * high, high - Math.min(HEADROOM_PX, 0.3 * this.height) * perPixel),
      bottom: Math.max(0.3 * high, high - this.low * perPixel),
    };
  }
  private wayTo(x: number, y: number): Vector3 {
    return new Vector3((2 * x) / this.width - 1, 1 - (2 * y) / this.height, 0.5)
      .unproject(this.camera)
      .sub(this.camera.position)
      .normalize();
  }
  /** The ground under this point of the picture as it is drawn now, whatever the camera. null for the sky. */
  groundAt(x: number, y: number): Vector3 | null {
    return this.own.groundAlong(this.wayTo(x, y), this.camera.position, 1500);
  }
  /** Goes to the place on the ground under this point of the picture. False when there is only sky. */
  goTo(x: number, y: number): boolean {
    const spot = this.own.groundAlong(this.wayTo(x, y));
    if (!spot) return false;
    this.hold();
    this.own.goTo(spot);
    return true;
  }

  /** Starting the flight is a cut. After it the camera stays with the disc for a moment, then steps back. */
  setPhase(phase: Phase): void {
    if (phase === this.phase) return;
    this.phase = phase;
    this.rested = 0;
    if (this.mode === "follow" || this.mode === "look") {
      // back to the tee with the disc
      if (phase === "plan") this.hold(STEP_BACK_S);
      else if (phase === "flight") this.easing = this.reanchor = false;
      return;
    }
    if (this.mode !== "flight") return;
    if (phase === "plan") this.hold(STEP_BACK_S);
    else if (phase === "flight") this.easing = this.reanchor = false;
  }

  /** true for the still overview */
  get resting(): boolean {
    if (this.mode === "flight")
      return this.phase === "plan" || (this.phase === "rest" && this.rested >= this.look);
    return this.mode === "tee" || this.mode === "side" || this.mode === "above";
  }
  private side: -1 | 0 | 1 = 0;
  private basket: readonly [number, number] | null = null;
  /** seconds the flight camera stays after the disc has come to rest */
  private get look(): number {
    return this.basket ? CUT_S + LIE_S : LOOK_S;
  }
  /** What is left: from behind the disc at rest to the basket. null when there is none, or the disc lies at it. */
  private lie({ samples }: Flight): Shot | null {
    if (!this.basket) return null;
    const { x, y } = samples[samples.length - 1]!;
    const [dx, dy] = [this.basket[0] - x, this.basket[1] - y];
    const far = Math.hypot(dx, dy);
    if (far < 1) return null;
    const [cx, cy] = [dx / far, dy / far];
    const [px, py] = [x - LIE.behind * cx, y - LIE.behind * cy];
    const foot = this.land.height(x, y);
    const position = new Vector3(px, py, Math.max(this.land.height(px, py) + 1.2, foot + LIE.up));
    // on a slope the basket stands higher or lower than straight ahead
    const rise = Math.atan2(this.land.height(...this.basket) + 1 - position.z, far + LIE.behind);
    const down = clamp(rise / 2, -12 * DEG, 12 * DEG) - LIE.down;
    return {
      position,
      target: new Vector3(Math.cos(down) * cx, Math.cos(down) * cy, Math.sin(down))
        .multiplyScalar(20)
        .add(position),
      fov: this.camera.aspect * this.open < 1.2 ? LIE.tall : LIE.lens,
    };
  }

  /** The ground to fly over, and the basket to throw at. The films of the flights depend on it. */
  setLand(land: Terrain, basket: readonly [number, number] | null = null): void {
    this.land = land;
    this.basket = basket;
    this.own.setLand(land);
    this.eye.z = EYE.z + 0.2 * land.below(1000);
    this.films = {};
  }

  /** What a camera looks at that shows all throws from the side or from above. */
  overviewSights(flights: readonly Flight[]): Sight[] {
    const { mode } = this;
    return mode === "side" || mode === "above" ? sightsOf(this.pose(mode).eye, flights) : [];
  }

  /** What the moving cameras look at during the active flight, so that no tree stands in between. */
  sights(active: Flight, all: readonly Flight[]): Sight[] {
    const out: Sight[] = this.mode === "stay" ? sightsOf(this.own.eye.clone(), all) : [];
    for (const mode of ["flight", "close"] as const) {
      const film = this.film(mode, active);
      for (let i = 0; i < active.samples.length; i += 30) {
        const s = active.samples[i]!;
        out.push([film(s.t).position.clone(), new Vector3(s.x, s.y, s.z)]);
      }
    }
    const lie = this.lie(active);
    if (lie && this.basket) {
      const end = active.samples[active.samples.length - 1]!;
      const [x, y] = this.basket;
      out.push([lie.position, new Vector3(end.x, end.y, end.z)]);
      out.push([lie.position, new Vector3(x, y, this.land.height(x, y) + 1)]);
    }
    if (!isOwn(this.mode)) return out;
    const { eye } = this.own;
    for (let i = 0; i < active.samples.length; i += 30) {
      const s = active.samples[i]!;
      const disc = new Vector3(s.x, s.y, s.z);
      out.push([this.mode === "follow" ? eye.clone().sub(this.disc).add(disc) : eye.clone(), disc]);
    }
    return out;
  }

  /**
   * Switches mode. The visitor's own camera starts from the picture as it is, and keeps its place when it changes between
   * stay, look and follow. True when it was another one.
   */
  setMode(mode: CameraMode, active: Run, time: number): boolean {
    if (mode === this.mode) return false;
    if (isOwn(mode)) {
      const { x, y, z } = sampleAt(active.flight, time);
      this.disc.set(x, y, z);
      if (!isOwn(this.mode)) {
        this.own.take(mode, this.started ? this.now.position : this.eye, this.now.target, this.disc);
        // from a camera that frames all throws it goes on turning round the middle of them
        if (mode === "stay" && (this.mode === "side" || this.mode === "above"))
          this.own.place(this.now.position, this.now.target);
      } else {
        this.own.watch("stay", this.disc);
        if (mode !== "stay") this.own.aimAtDisc();
      }
      if (mode === "follow") this.own.comeNear();
    }
    this.mode = mode;
    this.rested = 0;
    this.hold();
    return true;
  }

  /** Keeps the picture where it is for now and lets it glide to the new pose. */
  hold(ease = EASE_S): void {
    this.easing = this.started;
    this.ease = ease;
    this.offset.position.copy(this.now.position);
    this.offset.target.copy(this.now.target);
    this.offset.fov = this.now.fov;
    this.reanchor = true;
  }
  private reanchor = false;

  /** everything that is shown, for the cameras that frame it */
  private paths: readonly (readonly Place[])[] = [];
  private poses: { side?: Pose; above?: Pose } = {};
  /** the way the throws go, degrees: in steps, and it stays until they go quite another way */
  private along = 0;
  private pose(mode: "side" | "above"): Pose {
    const known = this.poses[mode];
    if (known) return known;
    const { points, along } = frameBox(this.paths, this.along, this.land);
    this.along = along;
    const { az, down } = LOOKS[mode];
    const pose = seeAll(points, (along + az) * DEG, down * DEG, this.room());
    this.poses[mode] = pose;
    return pose;
  }

  /** Works out an overview that holds all the given flights. It changes in steps, so small changes keep the picture. */
  fit(flights: readonly (readonly Place[])[]): void {
    this.films = {};
    this.paths = flights;
    this.poses = {};
    let left = 0;
    let right = 0;
    let low = Math.atan2(-this.eye.z, -this.eye.x);
    let high = low;
    for (const flight of flights)
      for (const s of flight) {
        const ahead = Math.max(3, s.x - this.eye.x);
        const az = Math.atan2(s.y, ahead);
        const el = Math.atan2(s.z - this.eye.z, Math.hypot(ahead, s.y));
        left = Math.max(left, az);
        right = Math.min(right, az);
        low = Math.min(low, el);
        high = Math.max(high, el);
      }
    left = Math.ceil(left / STEP) * STEP;
    right = Math.floor(right / STEP) * STEP;
    low = Math.floor(low / STEP) * STEP - 2 * DEG; // some grass below the tee pad
    high = Math.ceil(high / STEP) * STEP;
    high = Math.max(high + ((high - low) * this.headroom) / (1 - this.headroom), high + 3 * DEG, 5 * DEG);
    const wide =
      2 * Math.atan(Math.tan(((left - right) / 2) * 1.2 + 2 * DEG) / (this.camera.aspect * this.open));
    const tall = 2 * Math.atan(Math.tan((high - low) / 2) / this.openHigh);
    const need = Math.max(tall, wide) / DEG;
    const fov = clamp(need, 20, 72);
    this.frame = { azimuth: (left + right) / 2, elevation: (high + low) / 2, fov };
  }

  /** Sets the camera for this moment. Returns true while a move is still running. */
  update(active: Run, time: number, dt: number, smooth: boolean, him: Onlooker | null = null): boolean {
    const side = him?.side ?? 0;
    if (side !== this.side) this.films = {};
    this.side = side;
    const waiting = this.mode === "flight" && this.phase === "rest" && this.rested < this.look;
    if (waiting) {
      this.rested = smooth ? this.rested + dt : this.look;
      if (this.rested >= this.look) this.hold(STEP_BACK_S);
    }
    const lie = this.phase === "rest" && this.rested >= CUT_S ? this.lie(active.flight) : null;
    if (this.mode === "side" || this.mode === "above") {
      const { eye, at, fov } = this.pose(this.mode);
      this.want.position.copy(eye);
      this.want.target.copy(at);
      this.want.fov = fov;
    } else if (this.resting) this.overview();
    else if (lie && this.mode === "flight") {
      this.want.position.copy(lie.position);
      this.want.target.copy(lie.target);
      this.want.fov = lie.fov;
    } else if (this.mode === "close" && him && him.time < WATCH.until) {
      const { at } = him;
      const way = -active.entry.throw.aimDeg * DEG;
      const [x, y] = [-Math.sin(way) * him.side * WATCH.far, Math.cos(way) * him.side * WATCH.far];
      this.want.position.set(at.x + x, at.y + y, this.land.height(0, 0) + WATCH.up);
      this.want.target.set(at.x, at.y, this.land.height(0, 0) + 1);
      this.want.fov = this.camera.aspect * this.open < 1.2 ? WATCH.tall : WATCH.lens;
    } else if (this.mode === "flight" || this.mode === "close") {
      const { position, target, fov } = this.film(this.mode, active.flight)(time + this.rested);
      this.want.position.copy(position);
      this.want.target.copy(target);
      this.want.fov = fov;
    } else if (isOwn(this.mode)) {
      const { own, disc } = this;
      const { x, y, z } = sampleAt(active.flight, time);
      own.watch(this.mode, disc.set(x, y, z));
      this.want.position.copy(own.eye);
      this.want.target.copy(own.at);
      this.want.fov = own.lens(this.mode, this.camera.aspect * this.open);
    }

    if (this.reanchor) {
      this.offset.position.sub(this.want.position);
      this.offset.target.sub(this.want.target);
      this.offset.fov -= this.want.fov;
      this.reanchor = false;
    }
    if (!smooth || !this.started) this.easing = false;
    if (this.easing) {
      const keep = Math.exp(-dt / this.ease);
      this.offset.position.multiplyScalar(keep);
      this.offset.target.multiplyScalar(keep);
      this.offset.fov *= keep;
      this.easing =
        this.offset.position.length() + this.offset.target.length() > 0.02 ||
        Math.abs(this.offset.fov) > 0.02;
    }
    this.started = true;
    const sliding = this.slideOver(dt, smooth);

    const { now, want, offset } = this;
    now.position.copy(want.position);
    now.target.copy(want.target);
    now.fov = want.fov;
    if (this.easing) {
      now.position.add(offset.position);
      now.target.add(offset.target);
      now.fov += offset.fov;
    }
    now.position.z = Math.max(this.land.height(now.position.x, now.position.y) + OVER_GROUND, now.position.z);

    this.camera.position.copy(now.position);
    this.camera.fov = now.fov;
    this.camera.lookAt(now.target);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
    return this.easing || waiting || sliding;
  }

  /** Moves the picture aside for what opens over it. True while it is on its way. */
  private slideOver(dt: number, smooth: boolean): boolean {
    const { slide, width, height } = this;
    const keep = smooth ? Math.exp(-dt / SLIDE_S) : 0;
    slide.x = slide.toX + (slide.x - slide.toX) * keep;
    slide.y = slide.toY + (slide.y - slide.toY) * keep;
    const far = Math.abs(slide.x - slide.toX) + Math.abs(slide.y - slide.toY);
    if (far < 0.5) Object.assign(slide, { x: slide.toX, y: slide.toY });
    this.camera.setViewOffset(width, height, slide.x, slide.y, width, height);
    return far >= 0.5;
  }

  private overview(): void {
    const { azimuth, elevation, fov } = this.frame;
    this.want.position.copy(this.eye);
    this.want.target
      .set(
        Math.cos(elevation) * Math.cos(azimuth),
        Math.cos(elevation) * Math.sin(azimuth),
        Math.sin(elevation),
      )
      .multiplyScalar(60)
      .add(this.eye);
    this.want.fov = fov;
  }

  private film(mode: "flight" | "close", active: Flight): Film {
    if (this.films.of !== active) this.films = { of: active };
    const aspect = this.camera.aspect * this.open;
    this.films[mode] ??=
      mode === "flight"
        ? flightFilm(active, aspect, this.land, this.side)
        : closeFilm(active, aspect, this.land);
    return this.films[mode];
  }
}
