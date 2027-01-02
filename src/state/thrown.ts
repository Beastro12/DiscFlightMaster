import { shortName } from "../data/discs";
import { discOf } from "../data/discs/own";
import { MAX_FLIGHTS, type Setup } from "./codec";
import { AIR_FIELDS, type Field, GROUND_FIELDS, THROW_FIELDS } from "./fields";
import { show, type Units } from "./units";

/** The throws that were thrown, one after the other, so that the last five can lie on the field. */

/** One throw at a time, the last five that were thrown, or every throw that is kept. */
export const ON_FIELD = ["one", "last", "all"] as const;
export type OnField = (typeof ON_FIELD)[number];

/** Everything that decides a flight, as text: two throws with the same text are the same throw. */
export const situation = ({ throw: t, air, ground, discId }: Setup) =>
  JSON.stringify([t, air, ground, discId]);

/** The number a throw has on the field, in the lists and in words. */
export const numberOf = ({ no, slot }: { no?: number; slot: number }): number => no ?? slot + 1;

export interface Thrown extends Setup {
  key: string;
  /** counts up from 1, and is its number on the field */
  no: number;
  /** 0-4, picks colour and line pattern. It keeps both for as long as it lies there */
  slot: number;
}
export interface Log {
  list: readonly Thrown[];
  /** how many were thrown so far */
  count: number;
}
export const EMPTY: Log = { list: [], count: 0 };

/** The number and the colour of this throw: its own when it was thrown before, or else the next ones. */
export function seatOf({ list, count }: Log, key: string): Pick<Thrown, "no" | "slot"> {
  const was = list.find((t) => t.key === key);
  if (was) return { no: was.no, slot: was.slot };
  const free = Array.from({ length: MAX_FLIGHTS }, (_, i) => i).find((i) => !list.some((t) => t.slot === i));
  return { no: count + 1, slot: free ?? list[0]!.slot };
}
/** Writes down one more throw. The same one again is the last one again, and the oldest leaves when there are five. */
export function withThrow(log: Log, { throw: t, air, ground, discId }: Setup): Log {
  const key = situation({ throw: t, air, ground, discId });
  if (log.list.at(-1)?.key === key) return log;
  const others = log.list.filter((x) => x.key !== key);
  const now = { throw: t, air, ground, discId, key, ...seatOf(log, key) };
  return { list: [...others, now].slice(-MAX_FLIGHTS), count: Math.max(log.count, now.no) };
}
/** Those that lie beside this throw: four at the most, in the order they were thrown. */
export const besides = ({ list }: Log, key: string): Thrown[] =>
  list
    .filter((t) => t.key !== key)
    .slice(1 - MAX_FLIGHTS)
    .sort((a, b) => a.no - b.no);

const SEEN = 2;
/** What is different from another throw: "Buzzz, nose 3°". The disc first, then the release, then the place. */
export function changeWords(from: Setup, to: Setup, u: Units): string {
  const changed = <T extends object>(fields: readonly Field[], a: T, b: T) =>
    fields
      .filter((f) => a[f.key as keyof T] !== b[f.key as keyof T])
      .map((f) => {
        const value = show(f.kind, u, Number(b[f.key as keyof T]), f.digits);
        return `${f.label.toLowerCase()} ${value.replace(/\.0+(?!\d)/, "")}`;
      });
  const all = [
    ...(from.discId === to.discId ? [] : [shortName(discOf(to.discId))]),
    ...(from.throw.throwType === to.throw.throwType ? [] : [to.throw.throwType]),
    ...(from.throw.hand === to.throw.hand ? [] : [`${to.throw.hand} hand`]),
    ...changed(THROW_FIELDS, from.throw, to.throw),
    ...changed(AIR_FIELDS, from.air, to.air),
    ...changed(GROUND_FIELDS, from.ground, to.ground),
    ...(from.ground.cover === to.ground.cover ? [] : ["other ground"]),
  ];
  const text =
    all.length > SEEN ? `${all.slice(0, SEEN).join(", ")}, ${all.length - SEEN} more` : all.join(", ");
  return text && text[0]!.toUpperCase() + text.slice(1);
}
