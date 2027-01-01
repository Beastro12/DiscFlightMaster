import { Vector3 } from "three";
import type { Terrain } from "../physics";
import type { OwnMode } from "../state/store";

const DEG = Math.PI / 180;
/** least room between the camera and the grass, metres */
export const OVER_GROUND = 0.5;
/** nearest and farthest from what it looks at, metres */
const [NEAR, FAR] = [0.9, 320];
/** steepest look up and down */
const [UP, DOWN] = [-60 * DEG, 86 * DEG];
/** the part of the field where there is something to see, metres */
const FIELD = { x: [-90, 380], y: [-130, 130] } as const;
/** how far a double tap goes in: this far from the spot, looking down at this angle */
const SPOT = { far: 11, low: 14 * DEG, high: 38 * DEG } as const;
/**
 * A camera that is told to follow from farther away than `most` comes to `far` and looks down at least this much. After a
 * throw the picture is back at the tee and the disc lies 120 m off: at that distance nobody sees it fly.
 */
const CHASE = { most: 15, far: 7, low: 14 * DEG } as const;
/** up to this distance the lens stays wide. Farther away a camera that looks after a disc zooms in, as on television */
const TV_FROM = 18;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * The visitor's own camera: any place above the ground, any direction. It keeps its place until it is moved again, also
 * for the next throw. `eye` is where it stands, `at` is what it looks at and turns round.
 */
export class OwnCamera {
  readonly eye = new Vector3(-12, -6, 4);
  readonly at = new Vector3(10, 0, 1);
  private readonly disc = new Vector3();
  private readonly arm = new Vector3();

  constructor(private land: Terrain) {}

  setLand(land: Terrain): void {
    this.land = land;
    this.stayAbove();
  }

  /**
   * Starts from the picture as it is: same place, same direction. What it will turn round is the disc, or for a camera
   * that stays the ground in the middle of the picture.
   */
  take(mode: OwnMode, eye: Vector3, towards: Vector3, disc: Vector3): void {
    this.eye.copy(eye);
    this.disc.copy(disc);
    if (mode !== "stay") {
      this.at.copy(disc);
      return;
    }
    const way = towards.clone().sub(eye).normalize();
    let far = 6;
    while (far < 90 && eye.z + way.z * far > this.land.height(eye.x + way.x * far, eye.y + way.y * far))
      far += 1;
    this.at.copy(eye).addScaledVector(way, far);
  }

  /** Stands there and looks at that. */
  place(eye: Vector3, at: Vector3): void {
    this.eye.copy(eye);
    this.at.copy(at);
    this.stayAbove();
  }

  /** The disc has moved, or another throw is watched. */
  watch(mode: OwnMode, disc: Vector3): void {
    if (mode === "follow") {
      // the same distance and angle all the way
      this.arm.copy(disc).sub(this.disc);
      this.eye.add(this.arm);
      this.at.add(this.arm);
    } else if (mode === "look") this.at.copy(disc);
    this.disc.copy(disc);
  }
  /** Follow begins near the disc, from the side it was seen from. Farther away is a choice: pinch or wheel. */
  comeNear(): void {
    const { eye, at, arm } = this;
    arm.copy(eye).sub(at);
    const r = arm.length();
    if (r <= CHASE.most) return;
    const az = Math.atan2(arm.y, arm.x);
    const el = clamp(Math.asin(clamp(arm.z / r, -1, 1)), CHASE.low, DOWN);
    eye.set(
      at.x + CHASE.far * Math.cos(el) * Math.cos(az),
      at.y + CHASE.far * Math.cos(el) * Math.sin(az),
      at.z + CHASE.far * Math.sin(el),
    );
    this.stayAbove();
  }
  /** Look and follow turn round the disc. */
  aimAtDisc(): void {
    this.at.copy(this.disc);
  }

  /** Turns round what it looks at, radians. */
  turn(around: number, up: number): void {
    const { eye, at, arm } = this;
    arm.copy(eye).sub(at);
    const r = arm.length();
    const az = Math.atan2(arm.y, arm.x) + around;
    let el = clamp(Math.asin(clamp(arm.z / r, -1, 1)) + up, UP, DOWN);
    const put = () =>
      eye.set(
        at.x + r * Math.cos(el) * Math.cos(az),
        at.y + r * Math.cos(el) * Math.sin(az),
        at.z + r * Math.sin(el),
      );
    put();
    // it comes to rest on the grass instead of going under it
    while (el < DOWN && eye.z < this.land.height(eye.x, eye.y) + OVER_GROUND) {
      el += 0.25 * DEG;
      put();
    }
  }

  /** Nearer below 1, farther above it. A camera that stays goes on forward when it has reached the spot. */
  zoom(by: number, mode: OwnMode): void {
    const { eye, at, arm } = this;
    arm.copy(eye).sub(at);
    const r = arm.length();
    const near = mode === "stay" ? 3 : NEAR;
    const to = clamp(r * by, near, FAR);
    if (mode === "stay" && r * by < near) {
      const on = arm.clone().multiplyScalar((r * by - near) / r);
      on.z = 0;
      at.add(on);
      this.keepInField();
      at.z = Math.max(at.z, this.land.height(at.x, at.y));
    }
    eye.copy(at).addScaledVector(arm, to / r);
    this.stayAbove();
  }

  /** Two fingers: the ground goes along with them. In metres of the picture, right and down. */
  move(right: number, down: number, mode: OwnMode): void {
    const { eye, at, arm } = this;
    arm.copy(eye).sub(at);
    const flat = Math.hypot(arm.x, arm.y) || 1e-6;
    const r = arm.length();
    const [fx, fy] = [-arm.x / flat, -arm.y / flat];
    // the lower the camera, the farther a point of the picture lies on the ground
    const deep = down / Math.max(0.3, Math.abs(arm.z) / r);
    const step = new Vector3(fx * deep - fy * right, fy * deep + fx * right, 0);
    if (mode === "look") {
      eye.add(step);
      this.keepInField();
      this.stayAbove();
      return;
    }
    if (mode === "follow") {
      // the disc stays in the picture
      const off = at.clone().add(step).sub(this.disc);
      if (off.length() > 0.35 * r) off.setLength(0.35 * r);
      step.copy(this.disc).add(off).sub(at);
      at.add(step);
      eye.add(step);
      this.stayAbove();
      return;
    }
    const before = this.land.height(at.x, at.y);
    const from = at.clone();
    at.add(step);
    this.keepInField();
    at.z += this.land.height(at.x, at.y) - before;
    eye.add(at).sub(from);
    this.stayAbove();
  }

  /** A double tap: goes to that spot on the ground and looks at it from the side it was seen from. */
  goTo(spot: Vector3): void {
    const { eye, at, arm } = this;
    arm.copy(eye).sub(spot);
    const az = Math.atan2(arm.y, arm.x);
    const el = clamp(Math.asin(clamp(arm.z / (arm.length() || 1), -1, 1)), SPOT.low, SPOT.high);
    at.copy(spot);
    this.keepInField();
    eye.set(
      at.x + SPOT.far * Math.cos(el) * Math.cos(az),
      at.y + SPOT.far * Math.cos(el) * Math.sin(az),
      at.z + SPOT.far * Math.sin(el),
    );
    this.stayAbove();
  }

  /** Where a line from the camera meets the ground, or null when it goes into the sky. */
  groundAlong(way: Vector3, eye = this.eye, until = 420): Vector3 | null {
    const { land } = this;
    const under = (f: number) => eye.z + way.z * f <= land.height(eye.x + way.x * f, eye.y + way.y * f);
    let last = 0;
    for (let far = 1; far < until; far += far < 40 ? 0.5 : 2) {
      if (under(far)) {
        let to = far;
        for (let i = 0; i < 9; i++) {
          const half = (last + to) / 2;
          if (under(half)) to = half;
          else last = half;
        }
        const f = (last + to) / 2;
        const [gx, gy] = [eye.x + way.x * f, eye.y + way.y * f];
        return new Vector3(gx, gy, land.height(gx, gy));
      }
      last = far;
    }
    return null;
  }

  /** Vertical angle of the lens, degrees. */
  lens(mode: OwnMode, aspect: number): number {
    const wide = aspect < 1.2 ? 56 : 45;
    if (mode !== "look") return wide;
    const far = this.eye.distanceTo(this.at);
    if (far <= TV_FROM) return wide;
    // a disc twice as far away is seen 1.4 times smaller, not half as big
    return Math.max(8, (2 * Math.atan(Math.tan((wide * DEG) / 2) * Math.sqrt(TV_FROM / far))) / DEG);
  }

  private keepInField(): void {
    for (const p of [this.at, this.eye]) {
      p.x = clamp(p.x, FIELD.x[0], FIELD.x[1]);
      p.y = clamp(p.y, FIELD.y[0], FIELD.y[1]);
    }
  }
  private stayAbove(): void {
    const { eye, land } = this;
    eye.z = Math.max(eye.z, land.height(eye.x, eye.y) + OVER_GROUND);
  }
}
