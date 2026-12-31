import { Vector3 } from "three";
import type { Flight, Sample } from "../physics";
import { sampleAt } from "../state/sampling";

export interface Shot {
  position: Vector3;
  target: Vector3;
  /** vertical, degrees */
  fov: number;
}
/** The camera at any moment of the flight, at the exact time asked for. */
export type Film = (time: number) => Shot;

const DEG = Math.PI / 180;
const DT = 1 / 120;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Someone who chases a moving goal and does not overshoot: a critically damped spring. */
class Chase {
  v = 0;
  constructor(
    public x: number,
    /** how quick, 1/s */
    private readonly w: number,
  ) {}
  to(goal: number): number {
    this.v += (this.w * this.w * (goal - this.x) - 2 * this.w * this.v) * DT;
    this.x += this.v * DT;
    return this.x;
  }
}

/** The whole camera move is worked out once per flight, so scrubbing shows the same picture as playing. */
function record(seconds: number, shoot: (t: number) => Shot): Film {
  const shots: Shot[] = [];
  for (let i = 0; i * DT <= seconds + DT; i++) shots.push(shoot(i * DT));
  const out: Shot = { position: new Vector3(), target: new Vector3(), fov: 45 };
  return (time) => {
    const at = clamp(time / DT, 0, shots.length - 1);
    const a = shots[Math.floor(at)]!;
    const b = shots[Math.ceil(at)]!;
    const f = at - Math.floor(at);
    out.position.lerpVectors(a.position, b.position, f);
    out.target.lerpVectors(a.target, b.target, f);
    out.fov = a.fov + f * (b.fov - a.fov);
    return out;
  };
}

const endOf = (f: Flight): number => f.samples[f.samples.length - 1]!.t;
const during = (f: Flight, t: number): Sample => sampleAt(f, clamp(t, 0, endOf(f)));

/**
 * Where the person with the camera stands: behind the tee and well to the side where the disc lands. A disc that flies
 * straight away from the eye seems to stand still, and of eight places tried this one had the least of that.
 */
export const operatorEye = (flight: Flight): Vector3 =>
  new Vector3(-8, flight.samples[flight.landIndex]!.y > 0 ? 8 : -8, 2.4);

/**
 * Tee: someone stands behind the thrower, turns with the disc and zooms in slowly. The zoom makes up for only part of
 * the distance. A disc that kept its size in the picture would seem to hang in the air.
 */
export function teeFilm(active: Flight, all: readonly Flight[], aspect: number): Film {
  const eye = operatorEye(active);
  const flights = all.includes(active) ? all : [active, ...all];
  const wider = aspect < 1.2 ? 1.25 : 1;
  const goal = (t: number) => {
    let [left, right, low, high, near] = [-9, 9, 9, -9, 999];
    for (const f of flights) {
      const s = during(f, t);
      const flat = Math.hypot(s.x - eye.x, s.y - eye.y);
      const az = Math.atan2(s.y - eye.y, s.x - eye.x);
      left = Math.max(left, az);
      right = Math.min(right, az);
      high = Math.max(high, Math.atan2(s.z - eye.z, flat));
      // the grass under the disc: without it a disc only seems to float
      low = Math.min(low, Math.atan2(-eye.z, flat));
      near = Math.min(near, flat);
    }
    const zoom = 48 * wider * Math.sqrt(8 / Math.max(8, near));
    const wide = (2 * Math.atan(Math.tan((left - right) / 2) / aspect)) / DEG;
    const fov = clamp(Math.max(zoom, ((high - low) / DEG) * 1.25, wide * 1.4), 13, 62);
    return { az: (left + right) / 2, el: clamp((high + low) / 2, high - 0.36 * fov * DEG, high), fov };
  };
  const quick = 7;
  const first = goal(0);
  const az = new Chase(first.az, quick);
  const el = new Chase(first.el, 4);
  const fov = new Chase(first.fov, 3);
  return record(Math.max(...flights.map(endOf)), (t) => {
    // a good operator knows where the disc will be, so aim ahead by most of the delay
    const a = az.to(goal(t + 1.7 / quick).az);
    const later = goal(t + 0.4);
    const e = el.to(later.el);
    const target = new Vector3(Math.cos(e) * Math.cos(a), Math.cos(e) * Math.sin(a), Math.sin(e));
    return { position: eye, target: target.multiplyScalar(60).add(eye), fov: fov.to(later.fov) };
  });
}

/** Height of the follow camera over the grass, metres. Low, because the ground then rushes by. */
const LOW = 3.2;

/**
 * Follow: a low camera some way behind the disc. The disc climbs and sinks in the picture, the camera hardly does.
 * Only for high throws does it rise a little, or the ground would leave the picture.
 */
export function followFilm(flight: Flight, aspect: number): Film {
  const tall = aspect < 1.2;
  const lens = tall ? 66 : 58;
  const base = tall ? 9 : 7.5;
  const land = flight.samples[flight.landIndex]!;
  const quick = 5;
  const s0 = during(flight, 0);
  const early = during(flight, 0.35);
  const heading = new Chase(Math.atan2(early.y - s0.y, early.x - s0.x), 1.8);
  const x = new Chase(s0.x, quick);
  const y = new Chase(s0.y, quick);
  x.v = s0.vx;
  y.v = s0.vy;
  const climb = (z: number) => LOW + 0.22 * Math.max(0, z - 6);
  const height = new Chase(LOW, 1.4);
  const back = new Chase(base, 1.4);
  const el = new Chase(-6 * DEG, 3);
  return record(endOf(flight), (t) => {
    const ahead = during(flight, t + 1.85 / quick);
    // a disc that rolls in a curl would swing the camera round, so the direction stays as it was at landing
    const s = during(flight, Math.min(t + 0.3, land.t));
    const h = heading.to(Math.hypot(s.vx, s.vy) > 1 ? Math.atan2(s.vy, s.vx) : heading.x);
    const [px, py] = [x.to(ahead.x), y.to(ahead.y)];
    const soon = during(flight, t + 0.9).z;
    const up = height.to(climb(soon));
    const b = back.to(Math.max(base, 1.6 * (soon - climb(soon))));
    const disc = Math.atan2(during(flight, t + 0.35).z - up, b);
    const e = el.to(Math.max(-8 * DEG, disc - 0.3 * lens * DEG));
    const [c, n] = [Math.cos(h), Math.sin(h)];
    const position = new Vector3(px - c * b, py - n * b, up);
    return {
      position,
      target: new Vector3(c * Math.cos(e), n * Math.cos(e), Math.sin(e)).multiplyScalar(20).add(position),
      fov: lens,
    };
  });
}

/**
 * How many times larger than life a disc is drawn when it would be `real` pixels wide. Never more than twice: big
 * things look slow. Only in a wide picture, where a true disc is under two pixels, a dot of four stays visible.
 */
export const enlarge = (real: number): number => Math.max(1, Math.min(2, 9 / real), 4 / real);
