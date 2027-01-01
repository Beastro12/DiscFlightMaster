import type { AirInput, Disc, GroundInput, Hand, ThrowInput, ThrowType } from "../../physics";
import { LEVEL, simulate } from "../../physics";
import {
  AIR_FIELDS,
  DEFAULT_AIR,
  DEFAULT_THROW,
  type Field,
  GROUND_FIELDS,
  STARTER_THROW,
  THROW_FIELDS,
} from "../../state/fields";
import { quantity, type Units } from "../../state/units";
import { DEFAULT_DISC_ID, DISCS, shortName } from "../discs";
import { REACH, type Steps, toAdjust, toSteps, withinReach } from "../discs/own";
import {
  type Columns,
  type CsvTable,
  headerFactor,
  OWN_HEADERS,
  parseNumber,
  readQuantity,
  type SpeedUnit,
  speedFactor,
  unguardCell,
} from "./csv";

/** The user's own throws: release values from a device, landing point measured by hand. SI units. */

export const MAX_THROWS = 200;
export const MIN_FOR_FIT = 10;
/** longest distance that is accepted as measured, m */
export const MAX_DISTANCE = 400;
/** longest time in the air that is accepted, s. The longest drives take about 12 */
export const MAX_AIR_S = 30;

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

const UNREAD_KEYS = [
  ...RELEASE_KEYS,
  "disc",
  "throwType",
  "hand",
  "windFromDeg",
  "temperatureC",
  "uphillPct",
  "distanceM",
  "sideM",
] as const;
type UnreadKey = (typeof UNREAD_KEYS)[number];

export interface FieldThrow {
  id: number;
  label: string;
  /** a key of DISCS; null when missing or not one of ours */
  discId: string | null;
  /** null when missing or unreadable. A missing wobble is not known, and does not stop a throw from counting */
  release: Record<ReleaseKey, number | null>;
  throwType: ThrowType | null;
  hand: Hand | null;
  /** what the file said where it could not be read */
  unread: Partial<Record<UnreadKey, string>>;
  /** null when what was typed is not usable */
  windMs: number | null;
  windFromDeg: number;
  /** null when what was typed is not usable, as for the wind */
  temperatureC: number | null;
  /** slope ahead, uphill is positive */
  uphillPct: number | null;
  /** measured by the user, tee to first ground contact in a straight line */
  distanceM: number | null;
  /** measured by the user, left of the aiming line is positive */
  sideM: number | null;
  /** measured by the user, release to first ground contact, for example on a film. null when not measured */
  airS: number | null;
}

export const releaseField = (key: ReleaseKey): Field => THROW_FIELDS.find((f) => f.key === key)!;
export const windField: Field = AIR_FIELDS.find((f) => f.key === "windMs")!;
export const temperatureField: Field = AIR_FIELDS.find((f) => f.key === "temperatureC")!;
export const slopeField: Field = GROUND_FIELDS.find((f) => f.key === "uphillPct")!;

export const discName = (id: string | null): string => (id === null ? "Unknown disc" : shortName(DISCS[id]!));

/** "Star Destroyer" is a Destroyer. Words before the name are maker and plastic; words after it make another mould. */
export function readDisc(text: string): string | null {
  const s = text
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/\b\d+([.,]\d+)? ?g\b/g, " ")
    .trim();
  return (
    Object.keys(DISCS).find((id) => new RegExp(`(^|[\\s-])${discName(id).toLowerCase()}$`).test(s)) ?? null
  );
}

// --- from a file to throws ---

export interface Mapping {
  columns: Columns;
  /** used when the file has no such column */
  discId: string;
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
  const cell = (column: number | null) => (column === null ? "" : unguardCell(row[column] ?? ""));
  const c = map.columns;
  const t: FieldThrow = {
    id,
    label: cleanText(cell(c.label), 40) || `Row ${index + 1}`,
    discId: c.disc === null ? map.discId : readDisc(cell(c.disc)),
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
    temperatureC: DEFAULT_AIR.temperatureC,
    uphillPct: 0,
    distanceM: null,
    sideM: null,
    airS: null,
  };
  if (t.discId === null) t.unread.disc = cleanText(cell(c.disc), 24);
  for (const key of RELEASE_KEYS) {
    const text = cell(c[key]);
    if (text === "") continue;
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
  readOwnColumns(t, table, cell);
  return t;
}

const airOf = (v: number | null): number | null => (v !== null && v > 0 && v <= MAX_AIR_S ? v : null);

/** What only a file saved here can carry. An empty cell leaves the default. */
function readOwnColumns(t: FieldThrow, table: CsvTable, cell: (column: number | null) => string): void {
  type Key = "windMs" | "windFromDeg" | "temperatureC" | "uphillPct" | "distanceM" | "sideM";
  const read = (key: Key, factor: number, set: (v: number | null) => void) => {
    const at = table.headers.indexOf(OWN_HEADERS[key]);
    const text = at < 0 ? "" : cell(at);
    if (text === "") return;
    const n = parseNumber(text, table.delimiter === ";");
    const v = n && n.unit === "" ? n.value * factor : null;
    if (v === null && key !== "windMs") t.unread[key] = cleanText(text, 24);
    set(v);
  };
  read("windMs", speedFactor("km/h"), (v) => {
    t.windMs = v;
  });
  read("windFromDeg", 1, (v) => {
    // only the eight directions the page offers; anything else is asked for again
    if (v !== null && v >= 0 && v < 360 && v % 45 === 0) t.windFromDeg = v;
    else {
      t.unread.windFromDeg = cleanText(cell(table.headers.indexOf(OWN_HEADERS.windFromDeg)), 24);
      t.windMs = null;
    }
  });
  read("temperatureC", 1, (v) => {
    t.temperatureC = v;
  });
  read("uphillPct", 1, (v) => {
    t.uphillPct = v;
  });
  read("distanceM", 1, (v) => {
    if (v !== null && v >= 1 && v <= MAX_DISTANCE) t.distanceM = v;
    else t.unread.distanceM = cleanText(cell(table.headers.indexOf(OWN_HEADERS.distanceM)), 24);
  });
  read("sideM", 1, (v) => {
    t.sideM = v;
  });
  const at = table.headers.indexOf(OWN_HEADERS.airS);
  t.airS = airOf(at < 0 ? null : (parseNumber(cell(at), table.delimiter === ";")?.value ?? null));
}

// --- checks ---

/** Why the model cannot use this throw, in plain sentences. Empty when it can. */
export function problemsOf(t: FieldThrow, units: Units): string[] {
  const out: string[] = [];
  const range = (f: Field, v: number) => {
    if (v >= f.min - 1e-9 && v <= f.max + 1e-9) return;
    const q = quantity(f.kind, units);
    const n = (x: number) => Number(q.toShown(x).toFixed(1)).toLocaleString("en");
    const unit = q.unit === "°" || q.unit === "%" ? q.unit : ` ${q.unit}`;
    out.push(`${f.label} is ${n(v)}${unit}. The model takes ${n(f.min)} to ${n(f.max)}${unit}.`);
  };
  if (t.discId === null)
    out.push(
      t.unread.disc
        ? `Disc says “${t.unread.disc}”. It should be one of: ${Object.keys(DISCS).map(discName).join(", ")}.`
        : "Disc is missing.",
    );
  for (const key of RELEASE_KEYS) {
    const f = releaseField(key);
    const v = t.release[key];
    if (v !== null) range(f, v);
    else if (t.unread[key]) out.push(`${f.label} says “${t.unread[key]}”, which cannot be read.`);
    else if (key !== "wobbleDeg") out.push(`${f.label} is missing.`);
  }
  const words = (name: string, text: string | undefined, choices: string) =>
    out.push(text ? `${name} says “${text}”. It should say ${choices}.` : `${name} is missing.`);
  if (t.throwType === null) words("Throw type", t.unread.throwType, "backhand or forehand");
  if (t.hand === null) words("Hand", t.unread.hand, "right or left");
  if (t.windMs !== null) range(windField, t.windMs);
  else if (t.unread.windFromDeg)
    out.push(`Wind direction says “${t.unread.windFromDeg}”. Set the wind speed and direction again.`);
  else out.push("The wind speed needs correcting.");
  for (const [f, v, text] of [
    [temperatureField, t.temperatureC, t.unread.temperatureC],
    [slopeField, t.uphillPct, t.unread.uphillPct],
  ] as const) {
    if (v !== null) range(f, v);
    else if (text) out.push(`${f.label} says “${text}”, which cannot be read.`);
    else out.push(`${f.label} needs correcting.`);
  }
  if (t.distanceM !== null && t.sideM !== null && Math.abs(t.sideM) > t.distanceM)
    out.push("The side offset is larger than the distance, so one of them is wrong.");
  return out;
}

export interface Launch {
  discId: string;
  throw: ThrowInput;
  air: AirInput;
  ground: GroundInput;
}

/** Engine input for a throw, or null when something is missing or out of range. */
export function toLaunch(t: FieldThrow): Launch | null {
  if (problemsOf(t, "metric").length > 0) return null;
  return {
    discId: t.discId!,
    throw: {
      ...DEFAULT_THROW,
      ...(t.release as Record<ReleaseKey, number>),
      // not known: that of an ordinary good throw, not the perfect one
      wobbleDeg: t.release.wobbleDeg ?? STARTER_THROW.wobbleDeg,
      throwType: t.throwType!,
      hand: t.hand!,
    },
    air: { ...DEFAULT_AIR, windMs: t.windMs!, windFromDeg: t.windFromDeg, temperatureC: t.temperatureC! },
    ground: { ...LEVEL, uphillPct: t.uphillPct! },
  };
}

// --- prediction and errors ---

export interface Landing {
  carryM: number;
  /** along the aiming line */
  downrangeM: number;
  /** left positive */
  sideM: number;
  /** seconds from release to first ground contact */
  airS: number;
}
/** Coarser than the simulator's 1 ms. The landing point moves by less than a centimetre (tested). */
const DT = 2e-3;

export function predict(launch: Launch, disc: Disc): Landing {
  const { ground } = launch;
  const f = simulate(launch.throw, disc, launch.air, { ground, dt: DT, sampleEvery: 1000, skip: false });
  return {
    carryM: f.summary.carryM,
    downrangeM: f.samples[f.landIndex]!.x,
    sideM: f.summary.landingY,
    airS: f.summary.airTimeS,
  };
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
  const start = toSteps(before);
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
  function* score(p: Steps, limit = Infinity): Generator<FitProgress, number> {
    const key = p.join();
    const old = seen.get(key);
    if (old && (old.whole || old.miss > limit)) return old.miss;
    const miss = yield* missFor(fit, toAdjust(p), limit);
    tried++;
    seen.set(key, { miss, whole: miss <= limit });
    return miss;
  }

  function* refine(from: Steps, lift: boolean): Generator<FitProgress, { p: Steps; miss: number }> {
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
              const q: Steps = [p[0] + x * a, p[1] + y * b, p[2] + z * c];
              if (!withinReach(disc, q)) continue;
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
  const grid: { p: Steps; miss: number }[] = [{ p: start, miss: yield* score(start) }];
  for (let cm = -REACH[0]; cm <= REACH[0]; cm += 50)
    for (let cd = -REACH[1]; cd <= REACH[1]; cd += 100) {
      if (cm === 0 && cd === 0) continue;
      const p: Steps = [start[0] + cm, start[1] + cd, start[2]];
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
  const edge = (i: number) => Math.abs(best.p[i]! - start[i]!) === REACH[i];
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
      // throws saved before there was a choice were all Destroyer throws, at 15 °C on flat ground
      const disc = r.discId === undefined ? DEFAULT_DISC_ID : r.discId;
      const known = typeof disc === "string" && Object.hasOwn(DISCS, disc);
      const t: FieldThrow = {
        id: i + 1,
        discId: known ? (disc as string) : null,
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
        temperatureC: r.temperatureC === undefined ? DEFAULT_AIR.temperatureC : finite(r.temperatureC),
        uphillPct: r.uphillPct === undefined ? 0 : finite(r.uphillPct),
        distanceM: distance !== null && distance >= 1 && distance <= MAX_DISTANCE ? distance : null,
        sideM: finite(r.sideM),
        airS: airOf(finite(r.airS)),
      };
      for (const key of UNREAD_KEYS)
        if (typeof unread[key] === "string") t.unread[key] = cleanText(unread[key], 24);
      if (!known && typeof disc === "string") t.unread.disc = cleanText(disc, 24);
      return t;
    });
}
