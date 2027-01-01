import { computed } from "@preact/signals";
import { baseOf, discOf, isDisc, plainId } from "../data/discs/own";
import { kept } from "./saved";
import { entries } from "./store";

/** Discs fitted to someone's own throws. The ids hold the settings, so the list is all there is to keep, in this browser. */
const KEY = "discflightmaster.owndiscs.v1";
const MAX = 12;

const isOwnDisc = (id: unknown): id is string =>
  typeof id === "string" && plainId(id) === id && baseOf(id) !== id && isDisc(id);

/** All that is stored, also what this version cannot fly: it stays, because another version may. */
function readAll(text: string | null): string[] {
  try {
    const raw: unknown = JSON.parse(text ?? "[]");
    return Array.isArray(raw) ? [...new Set(raw.filter((id) => typeof id === "string"))] : [];
  } catch {
    return [];
  }
}
export const readOwn = (text: string | null): string[] => readAll(text).filter(isOwnDisc).slice(0, MAX);

const { value: saved, change } = kept(KEY, readAll, (list) => (list.length ? JSON.stringify(list) : null));
export const savedDiscs = computed(() => saved.value.filter(isOwnDisc).slice(0, MAX));
/** One per kind of disc: a new fit of the Destroyer takes the place of the one before. False: only until the page closes. */
export const saveDisc = (id: string): boolean =>
  change((now) => {
    const others = now.filter((old) => old !== id);
    return [
      ...[id, ...others.filter((old) => isOwnDisc(old) && baseOf(old) !== baseOf(id))].slice(0, MAX),
      ...others.filter((old) => !isOwnDisc(old)).slice(0, MAX),
    ];
  });
export const forgetDisc = (id: string): boolean => change((now) => now.filter((old) => old !== id));

/** What the list of discs offers on top: the saved ones and those a shared link brought along. */
export const ownDiscs = computed(() =>
  [
    ...new Set([
      ...savedDiscs.value,
      ...entries.value.flatMap((e) => [e.discId, e.start.discId].map(plainId)).filter(isOwnDisc),
    ]),
  ].map(discOf),
);
