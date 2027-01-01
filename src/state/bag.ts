import { computed, signal } from "@preact/signals";
import { ALL_DISCS, DISCS, flightNumbers, HELD } from "../data/discs";
import type { Disc } from "../physics";

/** The discs the visitor carries: on top of the list, and the ones the shots are searched with. Kept in this browser. */
const KEY = "discflightmaster.bag.v1";
/** one or two of each kind, from very stable to one that turns */
const FIRST = ["destroyer", "firebird", "teebird", "leopard", "roadrunner", "buzzz", "roc", "zone", "aviar"];

const known = (ids: readonly unknown[]): string[] => [
  ...new Set(ids.filter((id): id is string => typeof id === "string" && Object.hasOwn(DISCS, id))),
];
export function readBag(text: string | null): string[] {
  try {
    const raw: unknown = JSON.parse(text ?? "null");
    if (Array.isArray(raw)) return known(raw);
  } catch {
    // not ours: start with the first bag
  }
  return known(FIRST);
}
function load(): string[] {
  try {
    return readBag(localStorage.getItem(KEY));
  } catch {
    return readBag(null);
  }
}

const ids = signal(load());
/** in the order of the list: fast discs first */
export const bag = computed<Disc[]>(() => Object.values(DISCS).filter((d) => ids.value.includes(d.id)));
export const inBag = (id: string): boolean => ids.value.includes(id);
export function toggleBag(id: string): void {
  ids.value = inBag(id) ? ids.value.filter((other) => other !== id) : known([...ids.value, id]);
  try {
    localStorage.setItem(KEY, JSON.stringify(ids.value));
  } catch {
    // private mode: the bag lasts until the page closes
  }
}

/** Worked out, but not to be chosen. Shown with the reason to who looks for one. */
export const HELD_DISCS: readonly Disc[] = Object.keys(HELD).map((id) => ALL_DISCS[id]!);

/** Every word has to be in the name, the maker or the numbers: "innova 9", "fire". */
export function findDiscs(
  words: string,
  type: Disc["type"] | null,
  list: readonly Disc[] = Object.values(DISCS),
): Disc[] {
  const wanted = words.toLowerCase().split(/\s+/).filter(Boolean);
  return list.filter((d) => {
    const text =
      `${d.name} ${flightNumbers(d).replaceAll("\u2212", "-").replaceAll(" \u00b7 ", " ")}`.toLowerCase();
    return (!type || d.type === type) && wanted.every((w) => text.includes(w));
  });
}
