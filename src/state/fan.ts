import {
  type AirInput,
  type Disc,
  type Flight,
  type GroundInput,
  simulate,
  type ThrowInput,
} from "../physics";
import { TYPICAL_STEP, type WorkKey } from "./advice";
import { clampTo, fieldOf, withWobble } from "./fields";
import { show, sideSpan, spanInWords, type Units } from "./units";

/**
 * "What does this one number do?" The selected throw, flown again with this number lower and higher and all else the
 * same. How far it opens is measured: three steps of what one of four throws reaches are two standard deviations, so
 * about 19 of 20 throws of an experienced player stay inside. Pure calculation, no screen, no stored values.
 */
export type FanKey = WorkKey | "wind";
/** steps to each side */
const STEPS = 3;
/** With no wind there is nothing to turn. This much is a light breeze at head height, 14 km/h. */
export const BREEZE = 4;
const SIDES = 8;

export interface FanThrow {
  throw: ThrowInput;
  air: AirInput;
  ground: GroundInput;
  /** what the throw began as */
  start: ThrowInput;
  /** a wobble brings the rest of a bad release along */
  whole: boolean;
}
/** One throw of the fan. */
export interface Blade {
  /** the changed number, SI. For the wind where it comes from, degrees */
  value: number;
  throw: ThrowInput;
  air: AirInput;
  /** the throw as it is */
  mine: boolean;
}

/** All throws of a fan, lowest value first. */
export function blades(key: FanKey, q: FanThrow): Blade[] {
  const { throw: t, air } = q;
  if (key === "wind") {
    const windMs = air.windMs || BREEZE;
    const mine: Blade = { value: air.windFromDeg, throw: t, air, mine: true };
    const round = Array.from({ length: SIDES }, (_, i) => (360 / SIDES) * i)
      .filter((from) => air.windMs === 0 || from !== air.windFromDeg)
      .map((value): Blade => ({ value, throw: t, air: { ...air, windMs, windFromDeg: value }, mine: false }));
    return [...round, mine].sort((a, b) => a.value - b.value);
  }
  const field = fieldOf(key);
  const list: Blade[] = [];
  for (let i = -STEPS; i <= STEPS; i++) {
    const value = i === 0 ? t[key] : clampTo(field, t[key] + i * TYPICAL_STEP[key]);
    // at the end of what is possible several steps end at the same value
    if (i !== 0 && (value === t[key] || list.some((b) => b.value === value))) continue;
    const patch = key === "wobbleDeg" && q.whole ? withWobble(t, q.start, value) : { [key]: value };
    list.push({ value, throw: i === 0 ? t : { ...t, ...patch }, air, mine: i === 0 });
  }
  return list;
}

export interface Flown extends Blade {
  flight: Flight;
}
/**
 * Flies them one by one, from the throw itself outwards, so that a screen stays quick in between. In the same steps as
 * the drawn flight: the slider set to the same value says the same distance.
 */
export function* openFan(key: FanKey, q: FanThrow, disc: Disc, own: Flight): Generator<Flown> {
  const list = blades(key, q);
  const middle = list.findIndex((b) => b.mine);
  const away = (b: Blade) => Math.abs(list.indexOf(b) - middle);
  for (const b of [...list].sort((a, c) => away(a) - away(c)))
    yield { ...b, flight: b.mine ? own : simulate(b.throw, disc, b.air, { ground: q.ground }) };
}

const between = (v: readonly number[]) => ({ low: Math.min(...v), high: Math.max(...v) });
/** What stands at the end of a line: its number, or the degrees the wind comes from, and how far it goes. */
export function bladeWords(
  key: FanKey,
  { value, flight }: Flown,
  u: Units,
): [what: string | number, far: string] {
  const f = key === "wind" ? null : fieldOf(key);
  return [f ? show(f.kind, u, value, f.digits) : value, show("distance", u, flight.summary.carryM)];
}

/** Less than this is less than the eye sees on the field, metres of carry and to the side. */
const NOTHING = { carry: 1.5, side: 5 };

/** The whole fan in one or two sentences. */
export function fanWords(key: FanKey, list: readonly Flown[], q: FanThrow, u: Units): string {
  const carry = between(list.map((b) => b.flight.summary.carryM));
  const side = between(list.map((b) => b.flight.summary.landingY));
  const ends = between(list.map((b) => b.value));
  const result = `${spanInWords("distance", u, carry)}, ${sideSpan(u, side)}`;
  if (key === "wind") {
    const strong = show("speed", u, q.air.windMs || BREEZE);
    return q.air.windMs === 0
      ? `No wind is set. ${strong} from eight sides would make it ${result}`
      : `Wind ${strong} from eight sides, all else the same: ${result}`;
  }
  const f = fieldOf(key);
  const [low, high] = [ends.low, ends.high].map((v) => show(f.kind, u, v, f.digits)) as [string, string];
  const along = key === "wobbleDeg" && q.whole ? "with the rest of a bad release" : "all else the same";
  const little = carry.high - carry.low < NOTHING.carry && side.high - side.low < NOTHING.side;
  const after =
    key === "wobbleDeg"
      ? ". Real throws lose more than the model shows"
      : little
        ? ". Next to no difference"
        : "";
  return `${f.label} ${f.kind === "angle" ? low : low.split("\u00a0")[0]} to ${high}, ${along}: ${result}${after}`;
}
