import { GRAMS, WORN } from "../data/discs/own";
import { type AirInput, type Cover, type GroundInput, hillLong, LEVEL, type ThrowInput } from "../physics";
import type { Kind } from "./units";

/** Every number a user can set. SI units. `min` and `max` are what is allowed: controls, links and storage use them. */
export interface Field {
  key: string;
  label: string;
  hint: string;
  /** the hint says more than the name does, so it is shown where there is little room too */
  telling?: boolean;
  kind: Kind;
  min: number;
  max: number;
  /** What the slider covers: throws that players really make. Anything else that is allowed can be typed. */
  slide: readonly [number, number];
  /** slider step in the shown unit */
  step: number;
  digits: number;
}

const KMH = 1 / 3.6;

/**
 * Slider ends. Speed: the fastest throw reported is 144 km/h (UNV). Spin: forehands from about 500 rpm, hard throwers
 * report up to 2,000 (UNV). Launch, nose and hyzer: about three times the spread of an experienced player's drives,
 * measured with a sensor, plus room for spike hyzers and anhyzers. Wobble: a player's opinion that 10 degrees is really
 * bad and more is not seen. It sets only the slider range.
 */
export const THROW_FIELDS = [
  {
    key: "speedMs",
    label: "Speed",
    hint: "Disc speed at release",
    kind: "speed",
    min: 5,
    max: 42,
    slide: [50 * KMH, 145 * KMH],
    step: 1,
    digits: 1,
  },
  {
    key: "spinRpm",
    label: "Spin",
    hint: "How fast the disc rotates",
    kind: "spin",
    min: 100,
    max: 2500,
    slide: [400, 2000],
    step: 10,
    digits: 0,
  },
  {
    key: "launchDeg",
    label: "Launch",
    hint: "Aim up or down: flight path above the horizon",
    kind: "angle",
    min: -10,
    max: 45,
    slide: [-5, 25],
    step: 0.5,
    digits: 1,
  },
  {
    key: "aimDeg",
    label: "Aim",
    hint: "Aim left (negative) or right of the target line",
    kind: "angle",
    min: -90,
    max: 90,
    slide: [-30, 30],
    step: 1,
    digits: 1,
  },
  {
    key: "noseDeg",
    label: "Nose",
    hint: "Disc tilt against the flight path. Nose up is positive",
    kind: "angle",
    min: -15,
    max: 20,
    slide: [-8, 10],
    step: 0.5,
    digits: 1,
  },
  {
    key: "hyzerDeg",
    label: "Hyzer",
    hint: "Outer edge down is positive. Negative is anhyzer",
    kind: "angle",
    min: -60,
    max: 80,
    slide: [-30, 50],
    step: 1,
    digits: 1,
  },
  {
    key: "wobbleDeg",
    label: "Wobble",
    hint: "Size of the wobble at release",
    kind: "angle",
    min: 0,
    max: 12,
    slide: [0, 10],
    step: 0.1,
    digits: 1,
  },
  {
    key: "heightM",
    label: "Release height",
    hint: "Height of the disc at release",
    kind: "height",
    min: 0.2,
    max: 3,
    slide: [0.5, 2],
    step: 0.1,
    digits: 1,
  },
] as const satisfies readonly Field[];

export const AIR_FIELDS = [
  {
    key: "windMs",
    label: "Wind speed",
    hint: "At head height. A weather app says about 1.4 times as much",
    telling: true,
    kind: "speed",
    min: 0,
    max: 20,
    slide: [0, 50 * KMH],
    step: 1,
    digits: 1,
  },
  {
    key: "windFromDeg",
    label: "Wind from",
    hint: "0° headwind, 90° from the right, 180° tailwind, 270° from the left",
    kind: "angle",
    min: 0,
    max: 359,
    slide: [0, 355],
    step: 5,
    digits: 0,
  },
  {
    key: "elevationM",
    label: "Elevation",
    hint: "Higher ground has thinner air",
    kind: "height",
    min: -400,
    max: 4500,
    slide: [0, 3000],
    step: 50,
    digits: 0,
  },
  {
    key: "temperatureC",
    label: "Temperature",
    hint: "Cold air is thicker. What you feel in the cold is mostly your arm and a stiff disc",
    kind: "temperature",
    min: -30,
    max: 50,
    slide: [-10, 40],
    step: 1,
    digits: 0,
  },
] as const satisfies readonly Field[];

/**
 * Slopes: 10 % is already steep for a hole (PDGA course design), ski hills reach 25 to 30 %. A raised tee: about
 * three times a house at most. Basket: a putt to the longest holes, about 250 m and more. Gap: wooded fairways are 4.6
 * to 12 m wide (PDGA course design).
 */
export const GROUND_FIELDS = [
  {
    key: "uphillPct",
    label: "Slope ahead",
    hint: "Level. Uphill is positive, downhill negative",
    kind: "slope",
    min: -40,
    max: 40,
    slide: [-25, 25],
    step: 1,
    digits: 0,
  },
  {
    key: "sidePct",
    label: "Slope to the side",
    hint: "Level. Falling to the right is positive",
    kind: "slope",
    min: -40,
    max: 40,
    slide: [-25, 25],
    step: 1,
    digits: 0,
  },
  {
    key: "teeM",
    label: "Raised tee",
    hint: "Height of the tee above the field",
    kind: "height",
    min: 0,
    max: 60,
    slide: [0, 30],
    step: 1,
    digits: 0,
  },
  {
    key: "hillM",
    label: "Hill height",
    hint: "From its foot to the top. A valley is negative",
    kind: "height",
    min: -30,
    max: 30,
    slide: [-15, 15],
    step: 1,
    digits: 0,
  },
  {
    key: "hillAtM",
    label: "Hill at",
    hint: "From the tee to the middle of it",
    kind: "distance",
    min: 10,
    max: 250,
    slide: [20, 150],
    step: 5,
    digits: 0,
  },
  {
    key: "hillLongM",
    label: "Hill length",
    hint: "From foot to foot",
    kind: "distance",
    min: 15,
    max: 250,
    slide: [20, 150],
    step: 5,
    digits: 0,
  },
  {
    key: "basketM",
    label: "Basket at",
    hint: "From the tee, along the target line",
    kind: "distance",
    min: 0,
    max: 300,
    slide: [10, 200],
    step: 1,
    digits: 0,
  },
  {
    key: "basketSideM",
    label: "Basket aside",
    hint: "Right of the target line is positive",
    kind: "distance",
    min: -80,
    max: 80,
    slide: [-40, 40],
    step: 1,
    digits: 0,
  },
  {
    key: "gapM",
    label: "Gap in the trees",
    hint: "From trunk to trunk",
    kind: "distance",
    min: 0,
    max: 60,
    slide: [4, 30],
    step: 1,
    digits: 0,
  },
  {
    key: "mandoM",
    label: "Mando at",
    hint: "From the tee, along the target line",
    kind: "distance",
    min: 0,
    max: 200,
    slide: [10, 120],
    step: 1,
    digits: 0,
  },
  {
    key: "mandoSideM",
    label: "Mando aside",
    hint: "Right of the target line is positive",
    kind: "distance",
    min: -40,
    max: 40,
    slide: [-25, 25],
    step: 1,
    digits: 0,
  },
] as const satisfies readonly Field[];

/** The one in the hand. Discs are sold from about 150 g up to what the PDGA allows, 175 to 180 g. */
export const MAKE_FIELDS = [
  {
    key: "grams",
    label: "Weight",
    hint: "Written under the disc. Light ones turn more",
    kind: "weight",
    min: GRAMS.min,
    max: GRAMS.max,
    slide: [145, 180],
    step: 1,
    digits: 0,
  },
  {
    key: "worn",
    label: "Wear",
    hint: "One step is about one point of turn",
    kind: "steps",
    min: WORN.min,
    max: WORN.max,
    slide: [WORN.min, WORN.max],
    step: 1,
    digits: 0,
  },
] as const satisfies readonly Field[];

export type GroundKey = (typeof GROUND_FIELDS)[number]["key"];
export type ThrowKey = (typeof THROW_FIELDS)[number]["key"];
export type AirKey = (typeof AIR_FIELDS)[number]["key"];

/** The field with this key, whichever list it is in. */
export const fieldOf = (key: ThrowKey | AirKey | GroundKey): Field =>
  [...THROW_FIELDS, ...AIR_FIELDS, ...GROUND_FIELDS].find((f) => f.key === key)!;

export const clampTo = (f: Field, v: number): number => Math.min(f.max, Math.max(f.min, v));

/** Reference throw for tests and documents: 60 mph, flat, nose in line with the flight path, no wobble. */
export const DEFAULT_THROW: ThrowInput = {
  speedMs: 26.8224,
  spinRpm: 1100,
  launchDeg: 9,
  aimDeg: 0,
  noseDeg: 0,
  hyzerDeg: 0,
  wobbleDeg: 0,
  throwType: "backhand",
  hand: "right",
  heightM: 1,
};
/** Standard throw, what a visitor sees first: rounded medians of 129 sensor-measured backhand drives of one player. */
export const STARTER_THROW: ThrowInput = {
  ...DEFAULT_THROW,
  speedMs: 97 * KMH,
  spinRpm: 1270,
  launchDeg: 5.5,
  noseDeg: 0.5,
  hyzerDeg: 8.5,
  wobbleDeg: 4.5,
};
/** Forehands spin much slower: 730-790 rpm measured for the same player (P). */
export const TYPICAL_SPIN = { backhand: 1270, forehand: 750 } as const;

export const DEFAULT_AIR: AirInput = { windMs: 0, windFromDeg: 0, elevationM: 0, temperatureC: 15 };
export const DEFAULT_GROUND = LEVEL;

/** What the disc lands on. The letter stands in share links, so it never changes. */
export const COVERS: readonly (readonly [cover: Cover, letter: string, name: string, hint: string])[] = [
  ["grass", "g", "Short grass", "Skips and rolls a little"],
  ["long", "l", "Long grass", "Stops soon"],
  ["hard", "h", "Hard, dry ground", "Skips and rolls far"],
  ["snow", "s", "Loose snow", "Stops where it lands"],
  ["ice", "i", "Ice, trodden snow", "Slides a long way"],
];
export const coverName = (cover: Cover): string => COVERS.find(([c]) => c === cover)![2];

/** Everything around a throw at once: a start to change things from. */
export interface Place {
  name: string;
  air: AirInput;
  ground: GroundInput;
}
const place = (name: string, ground: Partial<GroundInput>, air: Partial<AirInput> = {}): Place => ({
  name,
  air: { ...DEFAULT_AIR, ...air },
  ground: { ...LEVEL, ...ground },
});
export const PLACES: readonly Place[] = [
  place("Open field, calm", {}),
  place("Field, headwind", {}, { windMs: 18 * KMH }),
  place("Field, tailwind", {}, { windMs: 18 * KMH, windFromDeg: 180 }),
  place("Uphill", { uphillPct: 8 }),
  place("Downhill", { uphillPct: -8 }),
  place("Raised tee", { teeM: 15 }),
  place("Over a valley", { hillM: -10, hillAtM: 55, hillLongM: 80, basketM: 105 }),
  place("Over a hill", { hillM: 5, hillAtM: 50, hillLongM: 60, basketM: 100 }),
  place("Uphill basket", { uphillPct: 10, basketM: 85 }),
  place("Tunnel shot", { gapM: 6, basketM: 80 }),
  place("Wooded hole", { gapM: 12, basketM: 105 }),
  place("Left round the mando", { basketM: 85, mandoM: 50, mandoSideM: -12 }),
  place("Right round the mando", { basketM: 85, mandoM: 50, mandoSideM: 12 }),
  place("Along a hillside", { sidePct: 12, cover: "long" }),
  place("High mountains", { uphillPct: -8, cover: "hard" }, { elevationM: 2500, temperatureC: 12 }),
  place("Hot, dry summer", { cover: "hard" }, { temperatureC: 35 }),
  place("Winter, loose snow", { cover: "snow" }, { temperatureC: -8 }),
  place("Winter, trodden snow", { cover: "ice" }, { temperatureC: -8 }),
];
const like = <T extends object>(a: T, b: T) => (Object.keys(a) as (keyof T)[]).every((k) => a[k] === b[k]);
/**
 * The same ground with what is switched off at its normal value: where a hill would be says nothing when there is none.
 */
export const plain = (g: GroundInput): GroundInput => ({
  ...g,
  ...(g.hillM === 0 ? { hillAtM: LEVEL.hillAtM, hillLongM: LEVEL.hillLongM } : {}),
  ...(g.basketM === 0 ? { basketSideM: 0 } : {}),
  ...(g.mandoM === 0 ? { mandoSideM: 0 } : {}),
});
/** True when nothing but the cover differs: the same field holds both throws. */
export const sameLand = (a: GroundInput, b: GroundInput): boolean =>
  like({ ...plain(a), cover: "grass" }, { ...plain(b), cover: "grass" });
/**
 * What can stand on the ground. Each is there when its first number is not 0, `first` is what it starts with when it is
 * switched on.
 */
export const PARTS = [
  {
    name: "Basket",
    says: "A basket to throw at. Tells how far from it the disc stops",
    keys: ["basketM", "basketSideM"],
    first: { basketM: 90, basketSideM: 0 },
  },
  {
    name: "Hill",
    says: "A hill or a valley across the whole field",
    keys: ["hillM", "hillAtM", "hillLongM"],
    first: { hillM: 5, hillAtM: 50, hillLongM: 60 },
  },
  {
    name: "Trees",
    says: "A lane through a wood. The trees stop the disc",
    keys: ["gapM"],
    first: { gapM: 10 },
  },
  {
    name: "Mando",
    says: "A post that the disc has to go round, on the side of the arrow",
    keys: ["mandoM", "mandoSideM"],
    first: { mandoM: 45, mandoSideM: -10 },
  },
] as const satisfies readonly {
  name: string;
  says: string;
  keys: readonly GroundKey[];
  first: Partial<GroundInput>;
}[];
/** The lie of the whole field: always asked for. */
export const LIE_KEYS = ["uphillPct", "sidePct", "teeM"] as const satisfies readonly GroundKey[];
/** The place with exactly this air and ground, if there is one. Without wind its direction means nothing. */
export const placeOf = (air: AirInput, ground: GroundInput): Place | undefined => {
  const same = air.windMs === 0 ? { ...air, windFromDeg: 0 } : air;
  return PLACES.find((p) => like(p.air, same) && like(p.ground, plain(ground)));
};

/** A slope as an angle, degrees. */
export const slopeDeg = (pct: number): number => (Math.atan(pct / 100) * 180) / Math.PI;

export function uphillReading(pct: number): string | undefined {
  if (pct === 0) return undefined;
  const size = Math.abs(pct);
  const word = size < 4 ? "Gentle" : size <= 10 ? "Clear" : size <= 18 ? "Steep" : "Like a ski hill";
  return `${word}, ${slopeDeg(size).toFixed(1)}° ${pct > 0 ? "up" : "down"}`;
}
/** How steep the steepest part of the hill is, in words and degrees. */
export function hillReading(g: GroundInput): string | undefined {
  if (g.hillM === 0) return undefined;
  const pct = (Math.PI * Math.abs(g.hillM) * 100) / hillLong(g);
  return `${g.hillM > 0 ? "Hill" : "Valley"}, ${slopeDeg(pct).toFixed(0)}° where it is steepest`;
}
/** Wooded fairways are 4.6 to 12 m wide (PDGA course design). */
export function gapReading(m: number): string | undefined {
  if (m === 0) return undefined;
  return m < 6
    ? "Tight tunnel"
    : m <= 12
      ? "Usual for a wooded hole"
      : m <= 20
        ? "Wide for a wooded hole"
        : "Open";
}
/** Which way round: on the outer side, so that the line has to bend. */
export const mandoLeft = ({ mandoSideM }: Pick<GroundInput, "mandoSideM">): boolean => mandoSideM < 0;
/** A post behind the basket is not in the way of any shot at it. */
export const mandoCounts = ({ mandoM, basketM }: Pick<GroundInput, "mandoM" | "basketM">): boolean =>
  mandoM > 0 && (basketM === 0 || mandoM < basketM);
export const mandoReading = (g: GroundInput): string | undefined =>
  g.mandoM === 0
    ? undefined
    : mandoCounts(g)
      ? `The disc has to pass it on the ${mandoLeft(g) ? "left" : "right"}`
      : "Behind the basket, so it does not count";
export function sideReading(pct: number): string | undefined {
  return pct === 0
    ? undefined
    : `Falls to the ${pct > 0 ? "right" : "left"}, ${slopeDeg(Math.abs(pct)).toFixed(1)}°`;
}

/**
 * What comes along with one degree more wobble in real throws: averages within a session, from 129 sensor-measured
 * backhand drives of one experienced player, wobble 2 to 9 degrees. Speed falls, the nose comes up, more hyzer, lower
 * launch. Spin does not change. A weak link, and one player: see "What a bad wobble costs" in docs/CALCULATIONS.md.
 */
export const WITH_WOBBLE = { speedMs: -0.36 / 3.6, noseDeg: 0.47, hyzerDeg: 0.87, launchDeg: -0.26 } as const;

/** The release with this much wobble and what comes along with it. `start` is what the throw began as. */
export function withWobble(t: ThrowInput, start: ThrowInput, wobbleDeg: number): Partial<ThrowInput> {
  const patch: Partial<ThrowInput> = { wobbleDeg };
  for (const key of Object.keys(WITH_WOBBLE) as (keyof typeof WITH_WOBBLE)[]) {
    const v = clampTo(fieldOf(key), t[key] + WITH_WOBBLE[key] * (wobbleDeg - t.wobbleDeg));
    // moving back gives the value of before again, without the last rounding error
    patch[key] = Math.abs(v - start[key]) < 1e-6 ? start[key] : v;
  }
  return patch;
}

/** What a wobble angle means to a player. Opinion of a player. It picks a word on the screen and changes no flight. */
export function wobbleReading(deg: number): string {
  if (deg < 2) return "Elite";
  if (deg <= 3) return "Great";
  if (deg < 5) return "Good to decent";
  if (deg < 10) return "Bad";
  return "Really bad";
}

/**
 * Backhand and forehand spin are judged separately. The limits are opinion (one player and a coach), with measured
 * spins of Immonen 2016 (golf disc, VER) beside them. The beginner end is from Koch 2024, thrown with a midrange (UNV).
 * They pick a word on the screen and change no flight.
 */
export function spinReading(rpm: number, type: ThrowInput["throwType"]): string {
  if (type === "forehand")
    return rpm < 700 ? "Low for a forehand" : rpm < 1000 ? "Typical forehand" : "High for a forehand";
  if (rpm < 800) return "Beginner range";
  if (rpm < 1050) return "Fair";
  if (rpm < 1250) return "Good";
  return rpm < 1450 ? "Very good" : "Exceptional";
}

/** Which way the throw starts, in words. */
export function aimReading(deg: number): string {
  if (deg === 0) return "Straight at the target line";
  return `Starts ${deg > 0 ? "right" : "left"} of the target line`;
}

/** Opinion of a coach: about +1 to -6 degrees is solid. It picks words on the screen and changes no flight. */
/** mph 70: the fastest flight the discs are set on. */
const FASTEST = 70 * 0.44704;
export const speedReading = (v: number): string | undefined =>
  v > FASTEST + 0.1 ? "Faster than any flight the discs are set on: a rough answer" : undefined;

export function noseReading(deg: number): string {
  if (deg > 3) return "Nose up: climbs, stalls, falls short";
  if (deg > 1) return "Slightly nose up";
  return deg >= -6 ? "Solid range" : "Very nose down";
}
