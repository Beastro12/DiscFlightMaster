import { Vector3 } from "three";
import { type Flight, LEVEL, type Sample, type Terrain, terrain } from "../physics";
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
const FLAT = terrain(LEVEL);
/** the least room between a camera that follows a disc and the ground under it, metres */
const OVER_GROUND = 1.1;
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

/** Where the flight camera starts: a step behind the thrower, on the line of the throw, metres */
const WAIT = 3.4;
const EYE_LEVEL = 1.9;
/** With a thrower it stands back and to the side on which the disc leaves, so that his back does not hide it */
const BEHIND_HIM = 6.2;
const ASIDE = 1.15;
/** From back there it stays nearer at first, by this share, or the disc is too small to see on a phone */
const CHASING = 0.65;
/** How far behind the disc it flies: when the disc is slow or lies on the grass, and how much more at full speed */
const NEAR = 6;
const MORE = 11;
/** disc speeds between which that distance grows, m/s */
const SLOW = 9;
const FAST = 27;

/**
 * How high a camera that follows the disc flies: `clear` metres above it, at every moment. So the disc is seen from
 * above and never stands against the sky. The camera looks ahead by as much as the spring lags behind. On a slope it
 * also keeps clear of the ground at `under`, which can lie higher than the disc.
 */
function above(
  flight: Flight,
  from: number,
  quick: number,
): (t: number, clear: number, under: number) => number {
  const height = new Chase(from, quick);
  height.v = Math.max(0, during(flight, 0).vz);
  return (t, clear, under) => height.to(Math.max(during(flight, t + 2 / quick).z + clear, under));
}

/**
 * The moment a tree turned the disc round, and the way it flew until then. From there on a camera behind the disc would
 * have to fly through the disc or swing round with it, so it stays and watches.
 */
function thrownBack({ trees, samples, landIndex }: Flight): Sample | null {
  for (const hit of trees) {
    if (hit.part !== "trunk" || hit.t > samples[landIndex]!.t) continue;
    const i = samples.findIndex((s) => s.t >= hit.t);
    const [a, b] = [samples[Math.max(0, i - 1)]!, samples[Math.min(samples.length - 1, i + 2)]!];
    if (a.vx * b.vx + a.vy * b.vy < 0.7 * Math.hypot(a.vx, a.vy) * Math.hypot(b.vx, b.vy)) return a;
  }
  return null;
}

/**
 * Flight: starts on the line of the throw at eye level, flies after the disc along the same path and above it, falls
 * behind while the disc is fast, catches up while it slows down, stops short of the landing and looks down at the
 * disc. One move, no cuts.
 */
export function flightFilm(
  flight: Flight,
  aspect: number,
  land: Terrain = FLAT,
  /** the side of the thrower on which the disc leaves, 1 is left. 0 without a thrower */
  side: -1 | 0 | 1 = 0,
): Film {
  const lens = aspect < 1.2 ? 56 : 50;
  const touch = flight.samples[flight.landIndex]!;
  // The way over the ground. After the landing only while the disc still goes about the same way: one that rolls in
  // a curl must not drag the camera round.
  const way: { x: number; y: number; at: number; t: number }[] = [];
  const back = thrownBack(flight);
  const last = flight.samples.length - 1;
  for (let i = 0; i <= last; i = i < last ? Math.min(last, i + 8) : last + 1) {
    const s = flight.samples[i]!;
    if (back && s.t > back.t) break;
    if (s.t > touch.t) {
      const straight = (s.vx * touch.vx + s.vy * touch.vy) / (Math.hypot(touch.vx, touch.vy) || 1);
      if (straight < 0.7 * Math.hypot(s.vx, s.vy)) break;
    }
    const p = way[way.length - 1];
    way.push({ x: s.x, y: s.y, at: p ? p.at + Math.hypot(s.x - p.x, s.y - p.y) : 0, t: s.t });
  }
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
  /** Where on the way the camera should be. Asked for later and later times only. */
  let next = 0;
  const place = (t: number): number => {
    while (next < way.length - 2 && way[next + 1]!.t < t) next++;
    const [a, b] = [way[next]!, way[next + 1]!];
    const flown = a.at + clamp((t - a.t) / (b.t - a.t || 1), 0, 1) * (b.at - a.at);
    const far = NEAR + MORE * clamp((during(flight, t).speed - SLOW) / (FAST - SLOW), 0, 1);
    // it waits behind the thrower until the disc is well ahead
    if (side) return Math.max(-BEHIND_HIM, flown - far * (CHASING + (1 - CHASING) * clamp(t / 4, 0, 1)));
    const opening = clamp(t / 2.2, 0, 1);
    return flown - WAIT - (far - WAIT) * opening * opening * (3 - 2 * opening);
  };
  // It starts with a cut, so it already moves with the disc. Every spring looks ahead by as much as it lags behind.
  const from = during(flight, 0);
  const speed = Math.hypot(from.vx, from.vy);
  const wait = side ? BEHIND_HIM : WAIT;
  const along = new Chase(-wait, 5);
  along.v = side ? 0 : speed;
  const [ax, ay] = [-Math.sin(start) * ASIDE * side, Math.cos(start) * ASIDE * side];
  // the camera cuts the corners of the way a little
  const [x0, y0] = pointAt(-wait);
  const [x, y] = [new Chase(x0 + ax, 6), new Chase(y0 + ay, 6)];
  x.v = along.v * Math.cos(start);
  y.v = along.v * Math.sin(start);
  const rise = above(flight, EYE_LEVEL, 3.5);
  // on him first, then on the disc
  const az = new Chase(start - side * Math.atan(ASIDE / (BEHIND_HIM - 0.8)), 5);
  const el = new Chase((side ? -9 : -7) * DEG, 4.5);
  return record(endOf(flight) + SETTLE, (t) => {
    along.to(place(t + 2 / 5));
    const [gx, gy] = pointAt(along.x + along.v / 3);
    const still = clamp(1 - (along.x + wait) / 25, 0, 1);
    x.to(gx + ax * still);
    y.to(gy + ay * still);
    // higher for the landing, to look down on it
    const falling = clamp(1 - (touch.t - t) / 1.6, 0, 1);
    const up = rise(t, 2 + falling, land.height(x.x, y.x) + OVER_GROUND);
    const s = during(flight, t + 0.12);
    const [dx, dy] = [s.x - x.x, s.y - y.x];
    const flat = Math.hypot(dx, dy);
    const turn = Math.atan2(dy, dx) - az.x;
    az.to(az.x + Math.atan2(Math.sin(turn), Math.cos(turn)));
    const disc = Math.atan2(s.z - up, flat);
    // the disc in the middle in the air and a little below it on the ground, the horizon in sight as far as possible
    const low = 0.07 * falling;
    const level = Math.max(disc + low * lens * DEG, -0.36 * lens * DEG);
    const goal = Math.min(level, disc + 0.4 * lens * DEG);
    const e = el.to(goal);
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

/** Close: right behind the disc and above it, all the way. Rises and falls with it, so it aims at the disc as it is. */
export function closeFilm(flight: Flight, aspect: number, land: Terrain = FLAT): Film {
  const tall = aspect < 1.2;
  const lens = tall ? 66 : 58;
  // near enough to see the stamp turn, the wobble and the tilt
  const base = tall ? 1.4 : 1.15;
  const clear = tall ? 0.75 : 0.64;
  const touch = flight.samples[flight.landIndex]!;
  const quick = 7;
  const s0 = during(flight, 0);
  const early = during(flight, 0.35);
  const heading = new Chase(Math.atan2(early.y - s0.y, early.x - s0.x), 1.8);
  const x = new Chase(s0.x, quick);
  const y = new Chase(s0.y, quick);
  x.v = s0.vx;
  y.v = s0.vy;
  const rise = above(flight, s0.z + clear, quick);
  const straightUntil = thrownBack(flight)?.t ?? touch.t;
  const el = new Chase(Math.atan2(-clear, base) + 0.02 * lens * DEG, 8);
  return record(endOf(flight), (t) => {
    const ahead = during(flight, t + 1.85 / quick);
    // a disc that rolls in a curl would swing the camera round, so the direction stays as it was at landing
    const s = during(flight, Math.min(t + 0.3, straightUntil));
    const h = heading.to(Math.hypot(s.vx, s.vy) > 1 ? Math.atan2(s.vy, s.vx) : heading.x);
    const [px, py] = [x.to(ahead.x), y.to(ahead.y)];
    const up = rise(t, clear, land.height(px - Math.cos(h) * base, py - Math.sin(h) * base) + 0.3);
    const disc = Math.atan2(during(flight, t).z - up, base);
    const e = el.to(disc + 0.02 * lens * DEG);
    const [c, n] = [Math.cos(h), Math.sin(h)];
    const position = new Vector3(px - c * base, py - n * base, up);
    return {
      position,
      target: new Vector3(c * Math.cos(e), n * Math.cos(e), Math.sin(e)).multiplyScalar(20).add(position),
      fov: lens,
    };
  });
}

/**
 * How many times larger than life a disc is drawn when it would be `real` pixels wide. Its true 21.1 cm in every view
 * that follows it: big things look slow. Only in the wide picture from the tee, where a true disc is about one pixel,
 * a dot of four stays visible.
 */
export const enlarge = (real: number): number => Math.max(1, 4 / real);
