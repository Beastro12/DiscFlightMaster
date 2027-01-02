import type { ThrowInput, ThrowType } from "../physics";
import { WORK_KEYS } from "./advice";
import { clampTo, type Field, fieldOf, STARTER_THROW, TYPICAL_SPIN } from "./fields";
import { kept } from "./saved";
import { type Spread, TYPICAL_SPREAD } from "./shots";

/**
 * "My numbers": what this player throws, backhand and forehand, and how much it varies from throw to throw. The shots
 * are searched with them, and one tap throws them. Kept in this browser.
 */
const KEY = "discflightmaster.numbers.v1";

/** what belongs to the player. Launch, hyzer and aim belong to the shot, so there only the spread does */
export const OWN_KEYS = ["speedMs", "spinRpm", "noseDeg", "wobbleDeg", "heightM"] as const;
export type OwnKey = (typeof OWN_KEYS)[number];
export const SPREAD_KEYS = [...WORK_KEYS, "aimDeg"] as const satisfies readonly (keyof Spread)[];

export type Mine = Pick<ThrowInput, OwnKey> & {
  spread: Spread;
  /** false: this player does not throw that way, so no shot is searched for it */
  used: boolean;
  /** false: nobody has entered these, they are the ones of `typical`. See `player` for what is used then */
  own: boolean;
};
export type Numbers = Record<ThrowType, Mine>;

/**
 * Before anything is entered: the middle of one player's sensor-measured drives. Forehand: 0.91 of the speed of a
 * backhand, measured on 21 competitive players (Kallio and Merelä 2025, VER: 110 to 119 km/h, 83 to 93), with the
 * slower spin of the same experienced player.
 */
const FOREHAND_SPEED = 0.91;
/** What a speed of one type is worth in the other, to a tenth of a km/h. */
export const speedAs = (type: ThrowType, otherMs: number): number =>
  Math.round((type === "forehand" ? otherMs * FOREHAND_SPEED : otherMs / FOREHAND_SPEED) * 36) / 36;
export function typical(type: ThrowType): Mine {
  const { speedMs, noseDeg, wobbleDeg, heightM } = STARTER_THROW;
  return {
    speedMs: type === "backhand" ? speedMs : speedAs(type, speedMs),
    spinRpm: TYPICAL_SPIN[type],
    noseDeg,
    wobbleDeg,
    heightM,
    spread: { ...TYPICAL_SPREAD },
    used: true,
    own: false,
  };
}

/** The most that two throws of one player can differ and still be called the same throw: a tenth of what a slider covers. */
export const mostSpread = ({ slide: [low, high] }: Field): number => (high - low) / 10;

const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
function readMine(raw: unknown, type: ThrowType): Mine {
  const given = (typeof raw === "object" && raw !== null ? raw : {}) as Partial<Record<keyof Mine, unknown>>;
  const spread = (typeof given.spread === "object" && given.spread !== null ? given.spread : {}) as Partial<
    Record<keyof Spread, unknown>
  >;
  const out = typical(type);
  for (const key of OWN_KEYS) {
    const v = given[key];
    if (isNumber(v)) out[key] = clampTo(fieldOf(key), v);
  }
  for (const key of SPREAD_KEYS) {
    const v = spread[key];
    if (isNumber(v)) out.spread[key] = Math.min(mostSpread(fieldOf(key)), Math.max(0, v));
  }
  out.used = given.used !== false;
  // saved before this was written down: own when they are not the first ones
  const first = typical(type);
  out.own = typeof given.own === "boolean" ? given.own : OWN_KEYS.some((key) => out[key] !== first[key]);
  return out;
}
export function readNumbers(text: string | null): Numbers {
  let raw: Partial<Record<ThrowType, unknown>> = {};
  try {
    raw = (JSON.parse(text ?? "{}") as typeof raw | null) ?? {};
  } catch {
    // not ours: the typical ones
  }
  return { backhand: readMine(raw.backhand, "backhand"), forehand: readMine(raw.forehand, "forehand") };
}

const { value, change } = kept(KEY, readNumbers, (all) => JSON.stringify(all));
export const numbers = value;
export function setNumbers(type: ThrowType, patch: Partial<Mine>): void {
  change((now) => ({ ...now, [type]: { ...now[type], ...patch } }));
}
export function setSpread(type: ThrowType, patch: Partial<Spread>): void {
  change((now) => ({ ...now, [type]: { ...now[type], spread: { ...now[type].spread, ...patch } } }));
}

/** the part of a throw that is the player's */
export const ownPart = (from: Pick<ThrowInput, OwnKey>): Pick<ThrowInput, OwnKey> =>
  Object.fromEntries(OWN_KEYS.map((k) => [k, from[k]])) as Pick<ThrowInput, OwnKey>;
/** true when this throw has the numbers that are kept for its type, or the first ones when none are */
export const hasKept = (t: ThrowInput): boolean =>
  OWN_KEYS.every((k) => t[k] === numbers.value[t.throwType][k]);
/** the same, and somebody has entered them */
export const isMine = (t: ThrowInput): boolean => numbers.value[t.throwType].own && hasKept(t);

/** false: the spread is the one of `typical` */
export const ownSpread = (type: ThrowType): boolean =>
  SPREAD_KEYS.some((key) => numbers.value[type].spread[key] !== TYPICAL_SPREAD[key]);

const middle = (sorted: readonly number[]): number =>
  (sorted[Math.floor((sorted.length - 1) / 2)]! + sorted[Math.ceil((sorted.length - 1) / 2)]!) / 2;
/** least throws that say something about how much they vary */
export const ENOUGH = 8;
/**
 * From measured throws: the middle one, and the spread as the middle distance from it, which one bad throw cannot pull
 * away (times 1.48, as for a normal distribution).
 */
export function fromThrows(
  list: readonly Partial<Record<(typeof WORK_KEYS)[number], number | null>>[],
  type: ThrowType,
): Mine | null {
  const out = { ...numbers.value[type], spread: { ...numbers.value[type].spread }, own: true };
  for (const key of WORK_KEYS) {
    const v = list
      .map((t) => t[key])
      .filter(isNumber)
      .sort((a, b) => a - b);
    if (v.length < ENOUGH) {
      if (key === "speedMs") return null;
      continue;
    }
    const mid = middle(v);
    const off = v.map((x) => Math.abs(x - mid)).sort((a, b) => a - b);
    out.spread[key] = Math.min(mostSpread(fieldOf(key)), 1.48 * middle(off));
    if (key !== "launchDeg" && key !== "hyzerDeg") out[key] = clampTo(fieldOf(key), mid);
  }
  return out;
}
