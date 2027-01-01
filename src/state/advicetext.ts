import type { ThrowInput } from "../physics";
import type { Effect, Goal, WorkKey } from "./advice";
import { fieldOf } from "./fields";
import { quantity, show, signed, type Units } from "./units";

/** The words of "What to work on". Short, and as a player says them. */
export const GOALS: readonly (readonly [Goal, string])[] = [
  ["farther", "Farther"],
  ["straighter", "Straighter"],
  ["even", "More even"],
];

const MORE: Record<WorkKey, readonly [more: string, less: string, even: string]> = {
  speedMs: ["More speed", "Less speed", "Steadier speed"],
  spinRpm: ["More spin", "Less spin", "Steadier spin"],
  noseDeg: ["Nose higher", "Nose lower", "Steadier nose"],
  launchDeg: ["Throw higher", "Throw lower", "Steadier height"],
  hyzerDeg: ["More hyzer", "Less hyzer", "Steadier hyzer"],
  wobbleDeg: ["More wobble", "Less wobble", "Steadier wobble"],
};

/** "Less hyzer", or "More anhyzer" for a disc that is already level or beyond. */
export function titleOf(e: Effect, t: ThrowInput, goal: Goal): string {
  const [more, less, even] = MORE[e.key];
  if (goal === "even") return even;
  if (e.key === "hyzerDeg" && (e.by < 0 ? t.hyzerDeg <= 0 : t.hyzerDeg < 0))
    return e.by < 0 ? "More anhyzer" : "Less anhyzer";
  return e.by > 0 ? more : less;
}

/** "97.0 to 98.5 km/h", or for more even throws "within 1.1 km/h instead of 2.2". */
export function stepOf(e: Effect, t: ThrowInput, goal: Goal, u: Units): string {
  const f = fieldOf(e.key);
  const q = quantity(f.kind, u);
  const unit = q.unit === "°" ? "°" : `\u00a0${q.unit}`;
  const text = (si: number) => signed(q.toShown(si), f.digits);
  if (goal === "even") return `\u00b1${text(e.by / 2)}${unit} instead of \u00b1${text(e.by)}${unit}`;
  const to = e.patch[e.key] ?? t[e.key] + e.by;
  return `${text(t[e.key])}${unit === "°" ? "°" : ""} to ${text(to)}${unit}`;
}

const WAYS: Record<Goal, readonly [good: string, bad: string]> = {
  farther: ["farther", "shorter"],
  straighter: ["nearer to the line", "further off the line"],
  even: ["closer together", "further apart"],
};
/** "2 to 3 m farther", "up to 3 m farther", "2 m shorter to 3 m farther", "Under 1 m". */
export function gainOf({ low, high }: { low: number; high: number }, goal: Goal, u: Units): string {
  const [good, bad] = WAYS[goal];
  const q = quantity("distance", u);
  const [a, b] = [low, high].map((v) => Math.round(q.toShown(v)) + 0) as [number, number];
  const size = (v: number) => `${Math.abs(v)}\u00a0${q.unit}`;
  if (a === 0 && b === 0) return "Next to nothing";
  if (a < 0 && b > 0) return `${size(a)} ${bad} to ${size(b)} ${good}`;
  const way = b > 0 ? good : bad;
  const [from, to] = b > 0 ? [a, b] : [-b, -a];
  if (from === to) return `${size(to)} ${way}`;
  return from === 0 ? `Up to ${size(to)} ${way}` : `${from} to ${size(to)} ${way}`;
}

/** "launch 5.5°, hyzer −10.0°" */
export const anglesOf = (a: { launchDeg: number; hyzerDeg: number }, u: Units): string =>
  `launch ${show("angle", u, a.launchDeg, 1)}, hyzer ${show("angle", u, a.hyzerDeg, 1)}`;
/** "straight", "8.0° right" */
export const aimWords = (deg: number, u: Units): string =>
  deg === 0 ? "straight" : `${show("angle", u, Math.abs(deg), 1)} ${deg > 0 ? "right" : "left"}`;
