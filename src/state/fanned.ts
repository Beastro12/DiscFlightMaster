import { computed, effect, signal } from "@preact/signals";
import { discOf } from "../data/discs/own";
import { type FanKey, type FanThrow, type Flown, fanWords, openFan } from "./fan";
import {
  adjusting,
  duration,
  lineup,
  ownRun,
  playing,
  preview,
  type Run,
  runUp,
  time,
  trial,
  units,
  wholeRelease,
} from "./store";

/** The number the pointer rests on, or the finger holds. */
export const pointed = signal<FanKey | null>(null);

export interface Fan {
  key: FanKey;
  /** the throw it belongs to */
  run: Run;
  /** flown so far */
  blades: readonly Flown[];
  /** the whole of it in words, once all have been flown */
  words: string | null;
}
export const fan = signal<Fan | null>(null);

/** The numbers on the screen are the player's own throw, and not a shot from a list or a step to try. */
export const isOwnThrow = computed(() => !trial.value && !lineup.value);
/**
 * Not during a flight, where it would be in the way, and not while the result is a secret, which it would give away.
 * Before the throw, or when all have come to rest.
 */
const mayOpen = computed(
  () =>
    isOwnThrow.value &&
    preview.value &&
    !playing.value &&
    !adjusting.value &&
    runUp.value === 0 &&
    (time.value === 0 || time.value >= duration.value),
);

/**
 * Flies the fan for the number that is pointed at, one throw at a time so that the page can draw and
 * listen in between, and not one per picture: where a picture takes half a second, that would be four of them.
 * Returns the clean-up.
 */
export function watchFan(): () => void {
  return effect(() => {
    const key = pointed.value;
    const run = ownRun.value;
    const u = units.value;
    const whole = wholeRelease.value;
    fan.value = null;
    if (!key || !mayOpen.value) return;
    const { throw: t, air, ground, discId, start } = run.entry;
    const q: FanThrow = { throw: t, air, ground, start: start.throw, whole };
    const flying = openFan(key, q, discOf(discId), run.flight);
    const blades: Flown[] = [];
    let waits: ReturnType<typeof setTimeout>;
    const next = () => {
      const { value } = flying.next();
      if (value) blades.push(value);
      fan.value = { key, run, blades: [...blades], words: value ? null : fanWords(key, blades, q, u) };
      if (value) waits = setTimeout(next);
    };
    waits = setTimeout(next);
    return () => clearTimeout(waits);
  });
}
