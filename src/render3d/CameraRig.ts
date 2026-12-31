import { PerspectiveCamera, Vector3 } from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { type Flight, LEVEL, type Terrain, terrain } from "../physics";
import type { CameraMode, Run } from "../state/store";
import { closeFilm, type Film, flightFilm, type Shot } from "./film";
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
const MIN_HEIGHT = 0.5;
/** the tee view widens in steps of this angle */
const STEP = 4 * DEG;
/** room for the camera buttons above the highest flight, css pixels */
const HEADROOM_PX = 68;

const shot = (): Shot => ({ position: new Vector3(), target: new Vector3(), fov: 45 });
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Parts of the picture that lie under something else, css pixels. */
export interface Covered {
  left: number;
  below: number;
  /** too small to move the picture for, but no sign is put behind them */
  buttons: readonly Box[];
}
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** What there is to see: the plan before a throw, the disc on its way, or everything at rest. */
export type Phase = "plan" | "flight" | "rest";

/**
 * Four cameras in one. Each mode has an exact pose for a given time. When the mode or the flights change, the
 * difference to the old pose is kept and faded out, so moves are smooth but the camera never lags behind the disc.
 * The throw itself starts with a cut, as on television: a camera that is still travelling would hide the speed.
 */
export class CameraRig {
  readonly camera = new PerspectiveCamera(45, 1, 0.1, 3000);
  private readonly orbitCamera = new PerspectiveCamera(45, 1, 0.1, 3000);
  private readonly orbit: OrbitControls;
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
  private started = false;
  private land: Terrain = terrain(LEVEL);
  /** higher behind a raised tee, to look over its edge */
  readonly eye = EYE.clone();
  private frame = { azimuth: 0, elevation: 0, fov: 40 };

  constructor(
    private readonly canvas: HTMLCanvasElement,
    onChange: () => void,
  ) {
    this.camera.up.set(0, 0, 1);
    this.orbitCamera.up.set(0, 0, 1); // read once by OrbitControls, so it has to be set first
    this.orbit = new OrbitControls(this.orbitCamera, canvas);
    this.orbit.screenSpacePanning = false;
    this.orbit.minDistance = 0.6;
    this.orbit.maxDistance = 320;
    this.orbit.maxPolarAngle = 88 * DEG;
    this.orbit.disconnect();
    this.orbit.addEventListener("change", onChange);
    canvas.style.touchAction = "pan-y";
  }

  /** `left` and `below` are the strips at those edges that lie under numbers. The scene is centred in the rest. */
  setSize(width: number, height: number, { left, below }: Covered): void {
    this.camera.aspect = width / height;
    this.open = (width - left) / width;
    this.openHigh = (height - below) / height;
    this.camera.setViewOffset(width, height, -left / 2, below / 2, width, height);
    this.headroom = Math.min(0.3, HEADROOM_PX / height);
    this.films = {};
  }

  /** Starting the flight is a cut. After it the camera stays with the disc for a moment, then steps back. */
  setPhase(phase: Phase): void {
    if (phase === this.phase) return;
    this.phase = phase;
    this.rested = 0;
    if (this.mode !== "flight") return;
    if (phase === "plan") this.hold(STEP_BACK_S);
    else if (phase === "flight") this.easing = this.reanchor = false;
  }

  /** true for the still overview */
  get resting(): boolean {
    if (this.mode === "flight")
      return this.phase === "plan" || (this.phase === "rest" && this.rested >= LOOK_S);
    return this.mode === "tee";
  }

  /** The ground to fly over. The films of the flights depend on it. */
  setLand(land: Terrain): void {
    this.land = land;
    this.eye.z = EYE.z + 0.2 * land.below(1000);
    this.films = {};
  }

  /** What the moving cameras look at during the active flight, so that no tree stands in between. */
  sights(active: Flight): Sight[] {
    const out: Sight[] = [];
    for (const mode of ["flight", "close"] as const) {
      const film = this.film(mode, active);
      for (let i = 0; i < active.samples.length; i += 30) {
        const s = active.samples[i]!;
        out.push([film(s.t).position.clone(), new Vector3(s.x, s.y, s.z)]);
      }
    }
    return out;
  }

  /** Switches mode. The orbit camera always starts afresh, aimed at the middle of the flight. */
  setMode(mode: CameraMode, active: Run): void {
    if (mode === this.mode) return;
    if (mode === "free") {
      this.startOrbit(active.flight);
      this.orbit.connect(this.canvas);
    } else if (this.mode === "free") {
      this.orbit.disconnect();
      this.canvas.style.touchAction = "pan-y";
    }
    this.mode = mode;
    this.rested = 0;
    this.hold();
  }

  /** Turns or zooms the free camera, for the keyboard. Angles in radians, zoom as a factor. */
  nudge(around: number, up: number, zoom: number): void {
    const arm = this.orbitCamera.position.clone().sub(this.orbit.target);
    const flat = Math.hypot(arm.x, arm.y);
    const azimuth = Math.atan2(arm.y, arm.x) + around;
    const height = clamp(Math.atan2(arm.z, flat) + up, 2 * DEG, 85 * DEG);
    const r = clamp(arm.length() * zoom, this.orbit.minDistance, this.orbit.maxDistance);
    arm.set(Math.cos(height) * Math.cos(azimuth), Math.cos(height) * Math.sin(azimuth), Math.sin(height));
    this.orbitCamera.position.copy(this.orbit.target).addScaledVector(arm, r);
    this.orbit.update();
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

  /** Works out an overview that holds all the given flights. It changes in steps, so small changes keep the picture. */
  fit(flights: readonly Flight[]): void {
    this.films = {};
    let left = 0;
    let right = 0;
    let low = Math.atan2(-this.eye.z, -this.eye.x);
    let high = low;
    for (const flight of flights) {
      const step = Math.max(1, Math.floor(flight.samples.length / 150));
      for (let i = 0; i < flight.samples.length; i += step) {
        const s = flight.samples[i]!;
        const ahead = Math.max(3, s.x - this.eye.x);
        const az = Math.atan2(s.y, ahead);
        const el = Math.atan2(s.z - this.eye.z, Math.hypot(ahead, s.y));
        left = Math.max(left, az);
        right = Math.min(right, az);
        low = Math.min(low, el);
        high = Math.max(high, el);
      }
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
  update(active: Run, time: number, dt: number, smooth: boolean): boolean {
    const waiting = this.mode === "flight" && this.phase === "rest" && this.rested < LOOK_S;
    if (waiting) {
      this.rested = smooth ? this.rested + dt : LOOK_S;
      if (this.rested >= LOOK_S) this.hold(STEP_BACK_S);
    }
    if (this.resting) this.overview();
    else if (this.mode === "flight" || this.mode === "close") {
      const { position, target, fov } = this.film(this.mode, active.flight)(time + this.rested);
      this.want.position.copy(position);
      this.want.target.copy(target);
      this.want.fov = fov;
    } else {
      this.want.position.copy(this.orbitCamera.position);
      this.want.target.copy(this.orbit.target);
      this.want.fov = this.orbitCamera.fov;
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

    const { now, want, offset } = this;
    now.position.copy(want.position);
    now.target.copy(want.target);
    now.fov = want.fov;
    if (this.easing) {
      now.position.add(offset.position);
      now.target.add(offset.target);
      now.fov += offset.fov;
    }
    now.position.z = Math.max(
      this.land.height(now.position.x, now.position.y) + MIN_HEIGHT,
      now.position.z,
    );

    this.camera.position.copy(now.position);
    this.camera.fov = now.fov;
    this.camera.lookAt(now.target);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
    return this.easing || waiting;
  }

  dispose(): void {
    this.orbit.dispose();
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
    this.films[mode] ??= mode === "flight" ? flightFilm(active, aspect, this.land) : closeFilm(active, aspect, this.land);
    return this.films[mode];
  }

  private startOrbit(flight: Flight): void {
    const { samples, landIndex } = flight;
    const end = samples[samples.length - 1]!;
    const middle = samples[landIndex >> 1]!;
    const size = Math.max(20, Math.hypot(end.x, end.y));
    const d = (size * 0.9) / Math.min(1, this.camera.aspect / 1.7);
    const side = samples[landIndex]!.y > 0 ? -1 : 1;
    const [x, y] = [end.x / 2, end.y / 2];
    const ground = this.land.height(x, y);
    this.orbit.target.set(x, y, (ground + middle.z) / 2);
    this.orbitCamera.position.set(x - d * 0.55, y + side * d * 0.75, ground + d * 0.34);
    this.orbitCamera.fov = 42;
    this.orbit.update();
  }
}
