import { computed, signal } from "@preact/signals";
import { baseOf, discOf, isDisc, plainId } from "../data/discs/own";
import { entries } from "./store";

/** Discs fitted to someone's own throws. The ids hold the settings, so the list is all there is to keep, in this browser. */
const KEY = "discflightmaster.owndiscs.v1";
const MAX = 12;

const isOwnDisc = (id: unknown): id is string =>
  typeof id === "string" && plainId(id) === id && baseOf(id) !== id && isDisc(id);

export function readOwn(text: string | null): string[] {
  try {
    const raw: unknown = JSON.parse(text ?? "[]");
    return Array.isArray(raw) ? [...new Set(raw.filter(isOwnDisc))].slice(0, MAX) : [];
  } catch {
    return [];
  }
}
function load(): string[] {
  try {
    return readOwn(localStorage.getItem(KEY));
  } catch {
    return [];
  }
}

const saved = signal(load());
export const savedDiscs = computed(() => saved.value);
/** false when the browser refused. The disc is there until the page closes. */
function set(next: string[]): boolean {
  saved.value = next;
  try {
    if (next.length) localStorage.setItem(KEY, JSON.stringify(next));
    else localStorage.removeItem(KEY);
    return true;
  } catch {
    return false;
  }
}
/** One per kind of disc: a new fit of the Destroyer takes the place of the one before. */
export const saveDisc = (id: string): boolean =>
  set([id, ...saved.peek().filter((old) => baseOf(old) !== baseOf(id))].slice(0, MAX));
export const forgetDisc = (id: string): boolean => set(saved.peek().filter((old) => old !== id));

/** What the list of discs offers on top: the saved ones and those a shared link brought along. */
export const ownDiscs = computed(() =>
  [
    ...new Set([
      ...saved.value,
      ...entries.value.flatMap((e) => [e.discId, e.start.discId].map(plainId)).filter(isOwnDisc),
    ]),
  ].map(discOf),
);
