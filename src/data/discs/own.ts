import type { Adjust, Disc } from "../../physics";
import { DISCS, shortName } from "./index";

/**
 * A disc with settings from someone's own measured throws. Its id says everything, "destroyer.108.939.1086": the disc it
 * is made from, then moment shift, drag and lift in whole steps. So a link carries it, and nothing has to be looked up.
 */
export type Steps = [cm: number, cd: number, cl: number];
const UNIT: Steps = [1e-4, 1e-3, 1e-3];
/**
 * How far a disc may be moved from the one it is made from: about as far as the versions lie apart that fit the same
 * flights, see settings.json. A fit searches between these, and a link may not leave them.
 */
export const REACH: Steps = [150, 200, 200];

export const toAdjust = (p: Steps): Adjust => ({
  cmShift: Number((p[0] * UNIT[0]).toFixed(4)),
  cdScale: Number((p[1] * UNIT[1]).toFixed(3)),
  clScale: Number((p[2] * UNIT[2]).toFixed(3)),
});
export const toSteps = (a: Adjust): Steps => [
  Math.round(a.cmShift / UNIT[0]),
  Math.round(a.cdScale / UNIT[1]),
  Math.round(a.clScale / UNIT[2]),
];

export const withinReach = (base: Disc, p: Steps): boolean =>
  toSteps(base.adjust).every((v, i) => Math.abs(p[i]! - v) <= REACH[i]!);

export const ownId = (base: Disc, adjust: Adjust): string => [base.id, ...toSteps(adjust)].join(".");
/** The disc an own one is made from. For any other id the id itself, without weight and wear. */
export const baseOf = (id: string): string => plainId(id).split(".")[0]!;

/**
 * The one in the hand: its weight, and how worn it is. Also in the id, "destroyer@160w2", so a link carries it. An id
 * without it is the disc as filmed.
 */
export interface Make {
  grams: number;
  /** steps of WEAR: worn is positive, a more stable run is negative */
  worn: number;
}
/** What is made and allowed. A disc may weigh 8.3 g per cm of its width (PDGA), about 175 to 180 g. */
export const GRAMS = { min: 120, max: 200 } as const;
export const WORN = { min: -2, max: 3 } as const;
/**
 * One step of wear in the level of turn and fade: roughly one point of turn. Over 24 discs one point more turn on the
 * stamp goes with about 10 % of the distance further to that side, thrown flat at 60 mph, and this step does that in the
 * middle of our discs (INF). One that is close to turning over moves more, a stable one less. That a disc turns more when
 * it is worn is agreed (UNV). How much after how many rounds has not been measured.
 */
export const WEAR = 0.0015;

export const plainId = (id: string): string => id.split("@")[0]!;
const MAKE = /^(\d{3})w(-?\d)$/;
function makeIn(id: string): Make | null {
  const [, grams, worn] = MAKE.exec(id.slice(plainId(id).length + 1)) ?? [];
  if (grams === undefined) return null;
  const make = { grams: Number(grams), worn: Number(worn) };
  const fits = (v: number, { min, max }: { min: number; max: number }) => v >= min && v <= max;
  return fits(make.grams, GRAMS) && fits(make.worn, WORN) ? make : null;
}
const gramsOf = (disc: Disc): number => Math.round(disc.massKg * 1000);
/** Weight and wear of the disc with this id. */
export const makeOf = (id: string): Make => makeIn(id) ?? { grams: gramsOf(discOf(id)), worn: 0 };
/** The same disc with another weight or wear. */
export function withMake(id: string, change: Partial<Make>): string {
  const { grams, worn } = { ...makeOf(id), ...change };
  const plain = plainId(id);
  if (worn === 0 && grams === gramsOf(discOf(plain))) return plain;
  return `${plain}@${Math.round(grams)}w${Math.round(worn)}`;
}
/** In words: "more stable", "worn", "very worn". */
export const wornWord = (worn: number): string =>
  worn === 0
    ? "as filmed"
    : worn < 0
      ? "more stable"
      : worn === 1
        ? "broken in"
        : worn === 2
          ? "worn"
          : "very worn";

function remake(plain: Disc, id: string, { grams, worn }: Make): Disc {
  const moved = (a: Adjust): Adjust => ({ ...a, cmShift: a.cmShift - WEAR * worn });
  const says = [...(grams === gramsOf(plain) ? [] : [`${grams} g`]), ...(worn ? [wornWord(worn)] : [])];
  return {
    ...plain,
    id,
    name: [plain.name.replace(/ \(.*/, ""), ...says].join(", "),
    massKg: grams / 1000,
    adjust: moved(plain.adjust),
    versions: plain.versions.map((v) => ({ ...v, adjust: moved(v.adjust) })),
  };
}

const made = new Map<string, Disc>();
function make(id: string): Disc | null {
  if (id.includes("@")) {
    const [plain, how] = [plainId(id), makeIn(id)];
    return how && isDisc(plain) ? remake(discOf(plain), id, how) : null;
  }
  const [name, ...numbers] = id.split(".");
  const steps = numbers.map(Number) as Steps;
  if (!Object.hasOwn(DISCS, name!) || numbers.length !== 3) return null;
  const base = DISCS[name!]!;
  if (!numbers.every((n) => /^-?\d{1,4}$/.test(n)) || !withinReach(base, steps)) return null;
  const adjust = toAdjust(steps);
  const moved = (v: Adjust): Adjust => ({
    cmShift: v.cmShift + adjust.cmShift - base.adjust.cmShift,
    cdScale: (v.cdScale * adjust.cdScale) / base.adjust.cdScale,
    clScale: (v.clScale * adjust.clScale) / base.adjust.clScale,
  });
  return {
    ...base,
    id,
    kind: "own",
    name: `My ${shortName(base)}`,
    note: `A ${shortName(base)} with its own lift, drag and turn, set on measured throws on the page “How accurate is it?”. Size, weight and airflow are those of the ${shortName(base)}.`,
    adjust,
    // what is not known about the disc is as wide as for the one it is made from
    versions: base.versions.map((v) => ({ ...v, adjust: moved(v.adjust) })),
    sources: {
      ...base.sources,
      adjust: { tag: "INF", on: [shortName(base)], text: "Fitted in this app to throws measured by hand" },
    },
  };
}

export const isDisc = (id: string): boolean => Object.hasOwn(DISCS, id) || find(id) !== null;
function find(id: string): Disc | null {
  const old = made.get(id);
  if (old) return old;
  const disc = make(id);
  if (!disc) return null;
  // a slider passes many weights, and only the last ones are needed again
  if (made.size > 400) made.clear();
  made.set(id, disc);
  return disc;
}
/** One of the discs of the app, or an own one. Every id that reaches a throw has passed `isDisc`. */
export function discOf(id: string): Disc {
  const disc = Object.hasOwn(DISCS, id) ? DISCS[id]! : find(id);
  if (!disc) throw new Error(`Unknown disc ${id}`);
  return disc;
}
