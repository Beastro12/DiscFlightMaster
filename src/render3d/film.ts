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

/** Seconds the camera moves on after the disc has come to rest, so that it brakes softly. */
export const SETTLE = 1.2;

const endOf = (f: Flight): number => f.samples[f.samples.length - 1]!.t;
const during = (f: Flight, t: number): Sample => sampleAt(f, clamp(t, 0, endOf(f)));

/** Where the flight camera waits: a step behind the thrower, on the line of the throw, metres */
const WAIT = 3.4;
const EYE_LEVEL = 1.9;
/** How far short of the landing it stops */
const SHORT = 7;
/** Seconds the camera waits before it goes after the disc, and how eagerly it does so */
const WAKE = 0.2;
const EAGER = 2.6;

/**
 * Flight: the camera of the best disc golf games and simulators, measured from films of HYZR and True Disc Golf. It
 * waits on the line at eye level, flies after the disc along the same path, falls behind while the disc is fast,
 * catches up while it slows down, stops short of the landing and looks down at the disc. One move, no cuts.
 */
export function flightFilm(flight: Flight, aspect: number): Film {
  const lens = aspect < 1.2 ? 62 : 50;
  const land = flight.samples[flight.landIndex]!;
  // The way over the ground. After the landing only while the disc still goes about the same way: one that rolls in
  // a curl must not drag the camera round.
  const way: { x: number; y: number; at: number }[] = [];
  const last = flight.samples.length - 1;
  let until = land.t;
  for (let i = 0; i <= last; i = i < last ? Math.min(last, i + 8) : last + 1) {
    const s = flight.samples[i]!;
    if (s.t > land.t) {
      const straight = (s.vx * land.vx + s.vy * land.vy) / (Math.hypot(land.vx, land.vy) || 1);
      if (straight < 0.7 * Math.hypot(s.vx, s.vy)) break;
      until = s.t;
    }
    const p = way[way.length - 1];
    way.push({ x: s.x, y: s.y, at: p ? p.at + Math.hypot(s.x - p.x, s.y - p.y) : 0 });
  }
  const long = way[way.length - 1]!.at;
  const [first, second] = [way[0]!, way[Math.min(way.length - 1, 6)]!];
  const start = Math.atan2(second.y - first.y, second.x - first.x);
  let near = 0;
  const pointAt = (at: number): [number, number] => {
    if (at <= 0) return [first.x + at * Math.cos(start), first.y + at * Math.sin(start)];
    while (near < way.length - 2 && way[near + 1]!.at < at) near++;
    while (near > 0 && way[near]!.at > at) near--;
    const [a, b] = [way[near]!, way[near + 1]!];
    const f = clamp((at - a.at) / (b.at - a.at || 1), 0, 1);
    return [a.x + f * (b.x - a.x), a.y + f * (b.y - a.y)];
  };
  let flown = 0;
  let from = during(flight, 0);
  const along = new Chase(-WAIT, EAGER);
  // the camera cuts the corners of the way a little
  const [x0, y0] = pointAt(-WAIT);
  const [x, y] = [new Chase(x0, 6), new Chase(y0, 6)];
  const height = new Chase(EYE_LEVEL, 1.6);
  const az = new Chase(start, 5);
  const el = new Chase(-4 * DEG, 4.5);
  return record(endOf(flight) + SETTLE, (t) => {
    const seen = during(flight, clamp(t - WAKE, 0, until));
    flown += Math.hypot(seen.x - from.x, seen.y - from.y);
    from = seen;
    const gap = WAIT + (SHORT - WAIT) * clamp(t / 1.2, 0, 1);
    along.to(Math.max(-WAIT, Math.min(flown, long) - gap));
    const [gx, gy] = pointAt(along.x);
    x.to(gx);
    y.to(gy);
    // a little higher for the landing, to look down on it, and for a very high throw
    const falling = clamp(1 - (land.t - t) / 1.6, 0, 1);
    const up = height.to(2.6 + 0.6 * falling + 0.25 * Math.max(0, during(flight, t + 0.6).z - 7));
    const s = during(flight, t + 0.12);
    const [dx, dy] = [s.x - x.x, s.y - y.x];
    const flat = Math.hypot(dx, dy);
    const turn = Math.atan2(dy, dx) - az.x;
    az.to(az.x + Math.atan2(Math.sin(turn), Math.cos(turn)));
    const disc = Math.atan2(s.z - up, flat);
    // the disc a little above the middle in the air and a little below it on the ground, the horizon always in sight
    const place = 0.1 - 0.17 * falling;
    const level = clamp(disc - place * lens * DEG, -0.36 * lens * DEG, 0.1 * lens * DEG);
    const goal = clamp(level, disc - 0.36 * lens * DEG, disc + 0.4 * lens * DEG);
    const e = el.to(t < 0.25 ? -4 * DEG : goal);
    const position = new Vector3(x.x, y.x, up);
    return {
      position,
      target: new Vector3(Math.cos(e) * Math.cos(az.x), Math.cos(e) * Math.sin(az.x), Math.sin(e))
        .multiplyScalar(20)
        .add(position),
      fov: lens,
    };
  });
}

/** Height of the close camera over the grass, metres. Low, because the ground then rushes by. */
const LOW = 3.2;

/**
 * Close: a low camera some way behind the disc. The disc climbs and sinks in the picture, the camera hardly does.
 * Only for high throws does it rise a little, or the ground would leave the picture.
 */
export function closeFilm(flight: Flight, aspect: number): Film {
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
