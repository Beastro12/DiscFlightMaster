import { flightNumbers } from "../data/discs";
import type { Disc } from "../physics";
import type { Shot } from "./shots";

/**
 * Which shot to name first, and with which word. The chances are far above what players manage on a course, and two
 * shots change places when the disc is a little different than assumed: of pairs less than ten of a hundred apart that
 * is nearly a toss. So the list speaks in order and words, not in numbers.
 */
export const EQUAL = 0.1;
/** a shot that fails more often than it works is not safe */
const SAFE = 0.5;

export interface Ranked extends Pick<Shot, "chance" | "holds" | "power" | "throw"> {
  speed: number;
}
/** the speed a disc is made for, the first of its flight numbers */
export const speedOf = (disc: Disc): number => Number(flightNumbers(disc).split(" ")[0]);

/** most versions of the disc end near the basket with the same throw */
const HOLDS = 0.8;
/** among shots that are as good as each other: what does not hang on the exact disc, then the slower disc, then less power, then the flatter throw */
const calmer = (a: Ranked, b: Ranked): number =>
  Number(b.holds >= HOLDS) - Number(a.holds >= HOLDS) ||
  a.speed - b.speed ||
  Math.round(20 * a.power) - Math.round(20 * b.power) ||
  Math.abs(a.throw.hyzerDeg) - Math.abs(b.throw.hyzerDeg);

export function inOrder<T extends Ranked>(list: readonly T[]): T[] {
  const top = Math.max(0, ...list.map((s) => s.chance));
  const equal = list.filter((s) => s.chance >= top - EQUAL).sort(calmer);
  const rest = list.filter((s) => !equal.includes(s)).sort((a, b) => b.chance - a.chance);
  return [...equal, ...rest];
}
export type Grade = "Best here" | "About equal" | "Less likely" | "Long shot";
/** One word for each shot of a list that is in order. */
export function gradesOf(list: readonly Pick<Shot, "chance">[]): Grade[] {
  const top = Math.max(0, ...list.map((s) => s.chance));
  return list.map((s, i) =>
    s.chance >= top - EQUAL
      ? i === 0
        ? "Best here"
        : "About equal"
      : s.chance >= top / 2
        ? "Less likely"
        : "Long shot",
  );
}
export const noneSafe = (list: readonly Pick<Shot, "chance">[]): boolean =>
  list.every((s) => s.chance < SAFE);

/** What a change did to a shot. Nothing below two steps: a hundred throws are not that sure. */
export function changed(
  was: number,
  now: number,
): "More likely than before" | "Less likely than before" | null {
  return Math.abs(now - was) < 2 * EQUAL - 1e-9
    ? null
    : now > was
      ? "More likely than before"
      : "Less likely than before";
}
