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
/** The disc an own one is made from. For any other id the id itself. */
export const baseOf = (id: string): string => id.split(".")[0]!;

const made = new Map<string, Disc>();
function make(id: string): Disc | null {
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
  if (disc) made.set(id, disc);
  return disc;
}
/** One of the discs of the app, or an own one. Every id that reaches a throw has passed `isDisc`. */
export function discOf(id: string): Disc {
  const disc = Object.hasOwn(DISCS, id) ? DISCS[id]! : find(id);
  if (!disc) throw new Error(`Unknown disc ${id}`);
  return disc;
}
