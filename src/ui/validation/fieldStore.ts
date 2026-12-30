import { computed, signal } from "@preact/signals";
import { destroyer } from "../../data/discs";
import {
  type FieldThrow,
  type FitThrow,
  type Landing,
  MAX_THROWS,
  predict,
  restore,
  toLaunch,
} from "../../data/validation/fieldThrows";

/** The user's own throws. Kept in this browser only. */
const KEY = "discflightmaster.field.v1";

function load(): FieldThrow[] {
  try {
    return restore(localStorage.getItem(KEY));
  } catch {
    return [];
  }
}

const list = signal<FieldThrow[]>(load());
export const fieldThrows = computed(() => list.value);
/** true when the browser refused to save */
export const saveFailed = signal(false);

function set(next: FieldThrow[]): void {
  list.value = next;
  try {
    if (next.length) localStorage.setItem(KEY, JSON.stringify(next));
    else localStorage.removeItem(KEY);
    saveFailed.value = false;
  } catch {
    saveFailed.value = true;
  }
}

export const nextId = (): number => Math.max(0, ...list.value.map((t) => t.id)) + 1;

/** Adds as many as fit and returns that number. */
export function addThrows(more: FieldThrow[]): number {
  const room = Math.max(0, MAX_THROWS - list.value.length);
  const first = nextId();
  set([...list.value, ...more.slice(0, room).map((t, i) => ({ ...t, id: first + i }))]);
  return Math.min(room, more.length);
}
export function changeThrow(id: number, patch: Partial<FieldThrow>): void {
  set(list.value.map((t) => (t.id === id ? { ...t, ...patch } : t)));
}
export function removeThrow(id: number): void {
  set(list.value.filter((t) => t.id !== id));
}
export function removeAll(): void {
  set([]);
}

export interface Checked {
  t: FieldThrow;
  /** null when the throw has a problem */
  predicted: Landing | null;
}

// a flight is only computed again when its own inputs change
let cache = new Map<string, Landing>();
export const checked = computed<Checked[]>(() => {
  const used = new Map<string, Landing>();
  const out = list.value.map((t) => {
    const launch = toLaunch(t);
    if (!launch) return { t, predicted: null };
    const key = JSON.stringify(launch);
    const predicted = cache.get(key) ?? used.get(key) ?? predict(launch, destroyer);
    used.set(key, predicted);
    return { t, predicted };
  });
  cache = used;
  return out;
});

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
