import { computed, effect, signal } from "@preact/signals";
import { DISCS } from "../../data/discs";
import {
  type FieldThrow,
  type FitThrow,
  type Landing,
  type Launch,
  MAX_THROWS,
  predict,
  restore,
  toLaunch,
} from "../../data/validation/fieldThrows";
import { kept } from "../../state/saved";

/** The user's own throws. Kept in this browser only. */
const KEY = "discflightmaster.field.v1";

const { value: list, change } = kept<FieldThrow[]>(KEY, restore, (all) =>
  all.length ? JSON.stringify(all) : null,
);
export const fieldThrows = computed(() => list.value);
/** What is open on the page of own throws. Elsewhere a button can lead straight to the table. */
export type FieldPanel = "table" | "import" | "clear" | null;
export const fieldPanel = signal<FieldPanel>(null);
/** true when the browser refused to save */
export const saveFailed = signal(false);

function set(next: (now: FieldThrow[]) => FieldThrow[]): void {
  saveFailed.value = !change(next);
}

/** Adds as many as fit and returns that number. */
export function addThrows(more: FieldThrow[]): number {
  let added = 0;
  set((now) => {
    const first = Math.max(0, ...now.map((t) => t.id)) + 1;
    const fit = more.slice(0, Math.max(0, MAX_THROWS - now.length));
    added = fit.length;
    return [...now, ...fit.map((t, i) => ({ ...t, id: first + i }))];
  });
  return added;
}
export function changeThrow(id: number, patch: Partial<FieldThrow>): void {
  set((now) => now.map((t) => (t.id === id ? { ...t, ...patch } : t)));
}
export function removeThrow(id: number): void {
  set((now) => now.filter((t) => t.id !== id));
}
export function removeAll(): void {
  set(() => []);
}

export interface Checked {
  t: FieldThrow;
  /** null when the throw has a problem */
  predicted: Landing | null;
}

// A flight is only computed again when its own inputs change. The work is cut into short slices, because 200
// flights in one go would freeze the page for seconds on a slow phone.
const landings = signal<ReadonlyMap<string, Landing>>(new Map());
const SLICE_MS = 12;
effect(() => {
  const wanted = new Map<string, Launch>();
  for (const t of list.value) {
    const launch = toLaunch(t);
    if (launch) wanted.set(JSON.stringify(launch), launch);
  }
  let stop = false;
  const next = new Map([...landings.peek()].filter(([key]) => wanted.has(key)));
  const todo = [...wanted].filter(([key]) => !next.has(key));
  const work = () => {
    if (stop) return;
    const until = performance.now() + SLICE_MS;
    while (todo.length && performance.now() < until) {
      const [key, launch] = todo.shift()!;
      next.set(key, predict(launch, DISCS[launch.discId]!));
    }
    landings.value = new Map(next);
    if (todo.length) setTimeout(work);
  };
  work();
  return () => {
    stop = true;
  };
});
export const checked = computed<Checked[]>(() =>
  list.value.map((t) => {
    const launch = toLaunch(t);
    return { t, predicted: launch ? (landings.value.get(JSON.stringify(launch)) ?? null) : null };
  }),
);

/** Throws that count: readable release values and a measured distance. */
export const counted = computed(() =>
  checked.value.flatMap(({ t, predicted }) =>
    predicted && t.distanceM !== null
      ? [{ t, predicted, measured: { distanceM: t.distanceM, sideM: t.sideM } }]
      : [],
  ),
);

export const forFit = computed<FitThrow[]>(() =>
  counted.value.map(({ t, measured }) => ({ ...toLaunch(t)!, ...measured })),
);
