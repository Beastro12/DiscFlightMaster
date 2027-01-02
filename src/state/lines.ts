import { basketSpot, type Flight, type GroundInput, type ThrowInput } from "../physics";
import { show, type Units } from "./units";

/** The line of a shot, and where the bad ones go, in numbers and in words. All seen from the tee to the basket. */
export interface Line {
  /** degrees right of the basket at the start, left negative */
  start: number;
  /** farthest from the straight line to the basket, metres, left positive */
  swing: number;
  /** highest point, metres */
  peak: number;
}
export interface Spot {
  /** metres beyond the basket, short negative */
  past: number;
  /** metres to the left of it */
  left: number;
}
const DEG = Math.PI / 180;

/** Where this point lies, seen from the tee over the basket. */
export function seenFrom(ground: GroundInput, { x, y }: { x: number; y: number }): Spot {
  const [bx, by] = basketSpot(ground);
  const far = Math.hypot(bx, by);
  return { past: (x * bx + y * by) / far - far, left: (bx * y - by * x) / far };
}
export function lineOf({ samples, landIndex, summary }: Flight, t: ThrowInput, ground: GroundInput): Line {
  const [bx, by] = basketSpot(ground);
  let swing = 0;
  for (const s of samples.slice(0, landIndex + 1)) {
    const { left } = seenFrom(ground, s);
    if (Math.abs(left) > Math.abs(swing)) swing = left;
  }
  return { start: t.aimDeg + Math.atan2(by, bx) / DEG, swing, peak: summary.apexM };
}

const side = (left: boolean) => (left ? "left" : "right");
function hyzerWords(deg: number): string {
  const size = Math.abs(deg);
  const name = deg > 0 ? "hyzer" : "anhyzer";
  if (size < 4) return "released flat";
  return size < 12 ? `a little ${name}` : size < 25 ? name : `much ${name}`;
}
/** "Starts 30° right, swings 17 m out, 10 m high, much hyzer" */
export function lineWords({ start, swing, peak }: Line, hyzerDeg: number, u: Units, basket = true): string {
  const turn = Math.round(Math.abs(start));
  return [
    turn < 2
      ? basket
        ? "Starts at the basket"
        : "Starts straight ahead"
      : `Starts ${turn}° ${side(start < 0)}`,
    ...(Math.abs(swing) < 3
      ? []
      : [
          `swings ${show("distance", u, Math.abs(swing))} ${turn < 2 || swing > 0 !== start < 0 ? side(swing > 0) : "out"}`,
        ]),
    `${show("height", u, peak)} high`,
    hyzerWords(hyzerDeg),
  ].join(", ");
}

export type Miss = "short" | "long" | "left" | "right";
/** the share of throws that are looked at: the farthest fifth */
const BAD = 0.2;
/** Where the worst throws end, the usual way first. Two ways when one alone does not tell most of it, none when they go everywhere. */
export function missOf(spots: readonly Spot[]): Miss[] {
  const bad = [...spots]
    .sort((a, b) => Math.hypot(b.past, b.left) - Math.hypot(a.past, a.left))
    .slice(0, Math.max(1, Math.round(BAD * spots.length)));
  const count = new Map<Miss, number>();
  for (const { past, left } of bad) {
    const way: Miss =
      Math.abs(past) > Math.abs(left) ? (past < 0 ? "short" : "long") : left > 0 ? "left" : "right";
    count.set(way, (count.get(way) ?? 0) + 1);
  }
  const [first, second] = [...count].sort((a, b) => b[1] - a[1]);
  if (first![1] >= 0.6 * bad.length) return [first![0]];
  return second && first![1] + second[1] >= 0.8 * bad.length ? [first![0], second[0]] : [];
}
/** "Misses mostly short" */
export const missWords = (ways: readonly Miss[]): string =>
  ways.length === 0
    ? "Misses on all sides"
    : ways.length === 1
      ? `Misses mostly ${ways[0]}`
      : `Misses ${ways[0]} or ${ways[1]}`;
