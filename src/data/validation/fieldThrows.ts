import type { AirInput, Disc, Hand, ThrowInput, ThrowType } from "../../physics";
import { simulate } from "../../physics";
import { AIR_FIELDS, DEFAULT_AIR, DEFAULT_THROW, type Field, THROW_FIELDS } from "../../state/fields";
import { quantity, type Units } from "../../state/units";
import { type Columns, type CsvTable, headerFactor, readQuantity, type SpeedUnit, speedFactor } from "./csv";

/** The user's own throws: release values from a device, landing point measured by hand. SI units. */

export const MAX_THROWS = 200;
export const MIN_FOR_FIT = 10;
/** longest distance that is accepted as measured, m */
export const MAX_DISTANCE = 400;

export const RELEASE_KEYS = [
  "speedMs",
  "spinRpm",
  "launchDeg",
  "noseDeg",
  "hyzerDeg",
  "wobbleDeg",
] as const satisfies readonly (keyof ThrowInput)[];
export type ReleaseKey = (typeof RELEASE_KEYS)[number];
const KINDS = {
  speedMs: "speed",
  spinRpm: "spin",
  launchDeg: "angle",
  noseDeg: "angle",
  hyzerDeg: "angle",
  wobbleDeg: "angle",
} as const;

export interface FieldThrow {
  id: number;
  label: string;
  /** null when missing or unreadable */
  release: Record<ReleaseKey, number | null>;
  throwType: ThrowType | null;
  hand: Hand | null;
  /** what the file said where it could not be read */
  unread: Partial<Record<ReleaseKey | "throwType" | "hand", string>>;
  /** null when what was typed is not usable */
  windMs: number | null;
  windFromDeg: number;
  /** measured by the user, tee to first ground contact in a straight line */
  distanceM: number | null;
  /** measured by the user, left of the aiming line is positive */
  sideM: number | null;
}

export const releaseField = (key: ReleaseKey): Field => THROW_FIELDS.find((f) => f.key === key)!;
export const windField: Field = AIR_FIELDS.find((f) => f.key === "windMs")!;

// --- from a file to throws ---

export interface Mapping {
  columns: Columns;
  /** used when the file has no such column */
  throwType: ThrowType;
  hand: Hand;
  speedUnit: SpeedUnit | null;
  /** true when the file counts anhyzer as positive */
  anhyzerPositive: boolean;
}

const cleanText = (text: string, max: number): string =>
  Array.from(text)
    .filter((c) => c >= " " && c !== "\u007f")
    .slice(0, max)
    .join("")
    .trim();

function readType(text: string): ThrowType | null {
  const s = text.toLowerCase();
  if (/back|^b$|[rl]?bh\b/.test(s)) return "backhand";
  if (/fore|side ?arm|flick|^f$|[rl]?fh\b/.test(s)) return "forehand";
  return null;
}
function readHand(text: string): Hand | null {
  const s = text.toLowerCase();
  if (/right|^r$|\brh/.test(s)) return "right";
  if (/left|^l$|\blh/.test(s)) return "left";
  return null;
}

/** One row of the file as a throw. Cells that cannot be read are kept as text and flagged, never replaced. */
export function readRow(table: CsvTable, index: number, map: Mapping, id: number): FieldThrow {
  const row = table.rows[index]!;
  const cell = (column: number | null) => (column === null ? "" : (row[column] ?? ""));
  const c = map.columns;
  const t: FieldThrow = {
    id,
    label: cleanText(cell(c.label), 40) || `Row ${index + 1}`,
    release: {
      speedMs: null,
      spinRpm: null,
      launchDeg: null,
      noseDeg: null,
      hyzerDeg: null,
      wobbleDeg: null,
    },
    throwType: c.throwType === null ? map.throwType : readType(cell(c.throwType)),
    // "LHBH" in the type column says the hand too
    hand: c.hand === null ? (readHand(cell(c.throwType)) ?? map.hand) : readHand(cell(c.hand)),
    unread: {},
    windMs: 0,
    windFromDeg: 0,
    distanceM: null,
    sideM: null,
  };
  for (const key of RELEASE_KEYS) {
    const text = cell(c[key]);
    if (text === "") {
      if (key === "wobbleDeg") t.release.wobbleDeg = 0;
      continue;
    }
    const kind = KINDS[key];
    const header = table.headers[c[key]!]!;
    const base =
      kind === "speed"
        ? map.speedUnit
          ? speedFactor(map.speedUnit)
          : Number.NaN
        : headerFactor(kind, header);
    const v = readQuantity(text, kind, base ?? 1, table.delimiter === ";");
    if (v === null || Number.isNaN(v)) t.unread[key] = cleanText(text, 24) || "?";
    else t.release[key] = key === "hyzerDeg" && map.anhyzerPositive && !/hyzer/i.test(text) ? 0 - v : v;
  }
  if (t.throwType === null) t.unread.throwType = cleanText(cell(c.throwType), 24);
  if (t.hand === null) t.unread.hand = cleanText(cell(c.hand), 24);
  return t;
}

// --- checks ---

/** Why the model cannot use this throw, in plain sentences. Empty when it can. */
export function problemsOf(t: FieldThrow, units: Units): string[] {
  const out: string[] = [];
  const range = (f: Field, v: number) => {
    if (v >= f.min - 1e-9 && v <= f.max + 1e-9) return;
    const q = quantity(f.kind, units);
    const n = (x: number) => Number(q.toShown(x).toFixed(1)).toLocaleString("en");
    const unit = q.unit === "°" ? "°" : ` ${q.unit}`;
    out.push(`${f.label} is ${n(v)}${unit}. The model takes ${n(f.min)} to ${n(f.max)}${unit}.`);
  };
  for (const key of RELEASE_KEYS) {
    const f = releaseField(key);
    const v = t.release[key];
    if (v !== null) range(f, v);
    else if (t.unread[key]) out.push(`${f.label} says “${t.unread[key]}”, which cannot be read.`);
    else out.push(`${f.label} is missing.`);
  }
  const words = (name: string, text: string | undefined, choices: string) =>
    out.push(text ? `${name} says “${text}”. It should say ${choices}.` : `${name} is missing.`);
  if (t.throwType === null) words("Throw type", t.unread.throwType, "backhand or forehand");
  if (t.hand === null) words("Hand", t.unread.hand, "right or left");
  if (t.windMs === null) out.push("The wind speed needs correcting.");
  else range(windField, t.windMs);
  if (t.distanceM !== null && t.sideM !== null && Math.abs(t.sideM) > t.distanceM)
    out.push("The side offset is larger than the distance, so one of them is wrong.");
  return out;
}

export interface Launch {
  throw: ThrowInput;
  air: AirInput;
}

/** Engine input for a throw, or null when something is missing or out of range. */
export function toLaunch(t: FieldThrow): Launch | null {
  if (problemsOf(t, "metric").length > 0) return null;
  return {
    throw: {
      ...DEFAULT_THROW,
      ...(t.release as Record<ReleaseKey, number>),
      throwType: t.throwType!,
      hand: t.hand!,
    },
    air: { ...DEFAULT_AIR, windMs: t.windMs!, windFromDeg: t.windFromDeg },
  };
}

// --- prediction and errors ---

export interface Landing {
  carryM: number;
  /** along the aiming line */
  downrangeM: number;
  /** left positive */
  sideM: number;
}
/** Coarser than the simulator's 1 ms. The landing point moves by less than a centimetre (tested). */
const DT = 2e-3;

export function predict(launch: Launch, disc: Disc): Landing {
  const f = simulate(launch.throw, disc, launch.air, { dt: DT, sampleEvery: 1000, skip: false });
  return { carryM: f.summary.carryM, downrangeM: f.samples[f.landIndex]!.x, sideM: f.summary.landingY };
}

export interface Measured {
  distanceM: number;
  sideM: number | null;
}

/** How far the model's landing point is from the real one. Without a side offset only the distance counts. */
export function missOf(p: Landing, m: Measured): number {
  if (m.sideM === null) return Math.abs(p.carryM - m.distanceM);
  const downrange = Math.sqrt(Math.max(0, m.distanceM ** 2 - m.sideM ** 2));
  return Math.hypot(p.downrangeM - downrange, p.sideM - m.sideM);
}

export interface Summary {
  count: number;
  /** model minus measured: positive means the model flies too far */
  meanM: number;
  meanAbsM: number;
  sideCount: number;
  /** model minus measured, left positive */
  sideMeanM: number;
  sideMeanAbsM: number;
}

export function summarise(pairs: readonly { predicted: Landing; measured: Measured }[]): Summary {
  const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0);
  const d = pairs.map((p) => p.predicted.carryM - p.measured.distanceM);
  const s = pairs.flatMap((p) => (p.measured.sideM === null ? [] : [p.predicted.sideM - p.measured.sideM]));
  return {
    count: d.length,
    meanM: mean(d),
    meanAbsM: mean(d.map(Math.abs)),
    sideCount: s.length,
    sideMeanM: mean(s),
    sideMeanAbsM: mean(s.map(Math.abs)),
  };
}

// --- recalibration ---

export type FitThrow = Launch & Measured;
export type Adjust = Disc["adjust"];

export interface FitProgress {
  text: string;
}
export interface FitResult {
  adjust: Adjust;
  before: Adjust;
  /** mean miss at the landing point, m */
  fitted: { count: number; beforeM: number; afterM: number };
  heldBack: { count: number; beforeM: number; afterM: number };
  verdict: "better" | "hardly" | "not";
  liftUsed: boolean;
  /** values that ended on the edge of what is allowed */
  atEdge: (keyof Adjust)[];
}

/** Every third throw is held back: the fit never sees it. */
export function split<T>(all: readonly T[]): { fit: T[]; held: T[] } {
  return { fit: all.filter((_, i) => i % 3 !== 2), held: all.filter((_, i) => i % 3 === 2) };
}

// The search counts in whole steps, so results are round numbers and a setting is never flown twice.
type Point = [cm: number, cd: number, cl: number];
const UNIT = [1e-4, 1e-3, 1e-3] as const;
const LOW: Point = [0, 800, 900];
const HIGH: Point = [250, 1200, 1350]; // lift: three spreads above the 1.13 +- 0.07 found by scripts/tune_wraith.ts
const toAdjust = (p: Point): Adjust => ({
  cmShift: Number((p[0] * UNIT[0]).toFixed(4)),
  cdScale: Number((p[1] * UNIT[1]).toFixed(3)),
  clScale: Number((p[2] * UNIT[2]).toFixed(3)),
});
/** Lift is only changed when that removes at least a tenth of the error and at least 30 cm. */
const LIFT_GAIN = 0.1;
const LIFT_GAIN_M = 0.3;

/**
 * Fits the moment shift and the drag scale to measured landing points, and lift only when it clearly helps.
 * Deterministic: a coarse grid, then smaller and smaller steps from its two best points. The settings in use are one of them if they do well.
 * A generator, so the page can pause between flights and stay responsive. It yields after every flight.
 */
export function* fitSteps(all: readonly FitThrow[], disc: Disc): Generator<FitProgress, FitResult> {
  const { fit, held } = split(all);
  const before = disc.adjust;
  const start: Point = [
    Math.round(before.cmShift / UNIT[0]),
    Math.round(before.cdScale / UNIT[1]),
    Math.round(before.clScale / UNIT[2]),
  ];
  let text = "";
  let tried = 0;

  function* missFor(throws: readonly FitThrow[], adjust: Adjust, limit = Infinity) {
    const d = { ...disc, adjust };
    let sum = 0;
    for (const t of throws) {
      sum += missOf(predict(t, d), t);
      yield { text: `${text} ${tried} settings tried.` };
      if (sum / throws.length > limit) break; // already worse than the best, no need to finish
    }
    return throws.length ? sum / throws.length : 0;
  }

  const seen = new Map<string, { miss: number; whole: boolean }>();
  /** The mean miss, or any value above the limit when the setting is worse than that. */
  function* score(p: Point, limit = Infinity): Generator<FitProgress, number> {
    const key = p.join();
    const old = seen.get(key);
    if (old && (old.whole || old.miss > limit)) return old.miss;
    const miss = yield* missFor(fit, toAdjust(p), limit);
    tried++;
    seen.set(key, { miss, whole: miss <= limit });
    return miss;
  }

  function* refine(from: Point, lift: boolean): Generator<FitProgress, { p: Point; miss: number }> {
    let p = from;
    let miss = yield* score(p);
    const cl = lift ? [0, 1, -1] : [0];
    for (const [a, b, c] of [
      [20, 50, 40],
      [10, 25, 20],
      [5, 12, 10],
      [2, 6, 5],
      [1, 3, 2],
      [1, 1, 1],
    ] as const) {
      for (let moved = true; moved; ) {
        moved = false;
        for (const z of cl)
          for (const y of [0, 1, -1])
            for (const x of [0, 1, -1]) {
              const q: Point = [p[0] + x * a, p[1] + y * b, p[2] + z * c];
              if (q.some((v, i) => v < LOW[i]! || v > HIGH[i]!)) continue;
              const m = yield* score(q, miss);
              if (m < miss - 1e-9) {
                miss = m;
                p = q;
                moved = true;
              }
            }
      }
    }
    return { p, miss };
  }

  text = "Step 1 of 3: looking across the whole range.";
  const grid: { p: Point; miss: number }[] = [{ p: start, miss: yield* score(start) }];
  for (let cm = LOW[0]; cm <= HIGH[0]; cm += 40)
    for (let cd = LOW[1]; cd <= HIGH[1]; cd += 100) {
      const p: Point = [cm, cd, start[2]];
      grid.push({ p, miss: yield* score(p) });
    }
  grid.sort((a, b) => a.miss - b.miss);

  text = "Step 2 of 3: closing in on the best setting.";
  let best = yield* refine(grid[0]!.p, false);
  const second = yield* refine(grid[1]!.p, false);
  if (second.miss < best.miss) best = second;

  text = "Step 3 of 3: checking whether lift needs changing too.";
  let liftUsed = false;
  if (best.miss > LIFT_GAIN_M) {
    const free = yield* refine(best.p, true);
    liftUsed = best.miss - free.miss > LIFT_GAIN_M && free.miss < best.miss * (1 - LIFT_GAIN);
    if (liftUsed) best = free;
  }

  const adjust = toAdjust(best.p);
  const fittedBefore = yield* missFor(fit, before);
  const heldBefore = yield* missFor(held, before);
  const heldAfter = yield* missFor(held, adjust);
  // "Better" needs the gain per held-back throw to stand out from its own scatter. Without this rule, noise alone
  // was called an improvement in 17 to 37 % of simulated sets.
  const gains = held.map(
    (t) => missOf(predict(t, { ...disc, adjust: before }), t) - missOf(predict(t, { ...disc, adjust }), t),
  );
  const gain = gains.reduce((a, b) => a + b, 0) / Math.max(1, gains.length);
  const spread = Math.sqrt(gains.reduce((a, b) => a + (b - gain) ** 2, 0) / Math.max(1, gains.length - 1));
  const clear = gains.length > 2 && gain > (2 * spread) / Math.sqrt(gains.length);
  const edge = (i: number) => best.p[i] === LOW[i] || best.p[i] === HIGH[i];
  return {
    adjust,
    before,
    fitted: { count: fit.length, beforeM: fittedBefore, afterM: best.miss },
    heldBack: { count: held.length, beforeM: heldBefore, afterM: heldAfter },
    verdict: heldAfter >= heldBefore ? "not" : !clear || heldAfter > heldBefore * 0.9 ? "hardly" : "better",
    liftUsed,
    atEdge: (["cmShift", "cdScale", "clScale"] as const).filter((_, i) => edge(i)),
  };
}

/** Runs the whole fit at once. For tests and scripts. */
export function fitNow(all: readonly FitThrow[], disc: Disc): FitResult {
  const steps = fitSteps(all, disc);
  for (;;) {
    const s = steps.next();
    if (s.done) return s.value;
  }
}

/** Text for the disc file in src/data/discs, with the source line every number there needs. */
export function adjustJson(r: FitResult): string {
  const m = (v: number) => `${v.toFixed(1)} m`;
  return JSON.stringify(
    {
      adjust: r.adjust,
      sources: {
        adjust: {
          tag: "INF",
          on: ["Destroyer"],
          text: `Fitted to ${r.fitted.count} field throws. Mean miss at the landing point on ${r.heldBack.count} held-back throws: ${m(r.heldBack.afterM)}, before the fit ${m(r.heldBack.beforeM)}`,
        },
      },
    },
    null,
    2,
  );
}

// --- storage ---

const finite = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Reads what this browser saved. Anything damaged becomes "missing" and is flagged like any other gap. */
export function restore(text: string | null): FieldThrow[] {
  let raw: unknown;
  try {
    raw = JSON.parse(text ?? "[]");
  } catch {
    return [];
  }
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((r): r is Record<string, unknown> => typeof r === "object" && r !== null)
    .slice(0, MAX_THROWS)
    .map((r, i) => {
      const release = (r.release ?? {}) as Record<string, unknown>;
      const unread = (r.unread ?? {}) as Record<string, unknown>;
      const distance = finite(r.distanceM);
      const from = finite(r.windFromDeg) ?? 0;
      const t: FieldThrow = {
        id: i + 1,
        label: cleanText(typeof r.label === "string" ? r.label : "", 40) || `Throw ${i + 1}`,
        release: {
          speedMs: finite(release.speedMs),
          spinRpm: finite(release.spinRpm),
          launchDeg: finite(release.launchDeg),
          noseDeg: finite(release.noseDeg),
          hyzerDeg: finite(release.hyzerDeg),
          wobbleDeg: finite(release.wobbleDeg),
        },
        throwType: r.throwType === "backhand" || r.throwType === "forehand" ? r.throwType : null,
        hand: r.hand === "right" || r.hand === "left" ? r.hand : null,
        unread: {},
        windMs: finite(r.windMs),
        windFromDeg: from >= 0 && from < 360 ? (Math.round(from / 45) * 45) % 360 : 0,
        distanceM: distance !== null && distance >= 1 && distance <= MAX_DISTANCE ? distance : null,
        sideM: finite(r.sideM),
      };
      for (const key of [...RELEASE_KEYS, "throwType", "hand"] as const)
        if (typeof unread[key] === "string") t.unread[key] = cleanText(unread[key], 24);
      return t;
    });
}
