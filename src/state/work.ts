import { computed, effect, signal } from "@preact/signals";
import { discOf } from "../data/discs/own";
import type { GroundInput, ThrowInput } from "../physics";
import {
  type Advice,
  advise,
  type Goal,
  type PerKey,
  QUARTILE,
  type Question,
  TYPICAL_STEP,
  WORK_KEYS,
} from "./advice";
import AdviseWorker from "./advise.worker?worker&inline";
import { plain } from "./fields";
import { numbers } from "./numbers";
import { adjusting, ownRun } from "./store";

/** What the visitor wants from the next throws. */
export const goal = signal<Goal>("farther");
/** versions of the disc that are flown for the answer being worked on, and all there are */
export const progress = signal({ done: 0, of: 1 });

/** Hill, trees and basket are left out: one throw that meets a tree says nothing about what to train. */
const open = (g: GroundInput): GroundInput => plain({ ...g, hillM: 0, basketM: 0, gapM: 0, mandoM: 0 });

/** How much this player's own throws vary, as a step. For "More even", which is about nothing else. */
const ownStep = ({ throwType }: ThrowInput): PerKey => {
  const { spread } = numbers.value[throwType];
  return Object.fromEntries(WORK_KEYS.map((key) => [key, spread[key] * QUARTILE])) as PerKey;
};

const asked = computed(() => {
  const { throw: t, air, ground, discId } = ownRun.value.entry;
  const step = goal.value === "even" ? ownStep(t) : TYPICAL_STEP;
  const question: Question = { goal: goal.value, throw: t, air, ground: open(ground), step };
  return { question, disc: discOf(discId), key: JSON.stringify([question, discId]) };
});

/** The last answers, so that going back to a goal or a throw shows its answer at once. */
const answers = signal(new Map<string, Advice>());
const KEEP = 30;
/** The answer for the selected throw. null while it is worked out. */
export const advice = computed(() => answers.value.get(asked.value.key) ?? null);

const BOTHER_MS = 250;
/** Keeps the answer up to date while its part of the page is open. Returns what ends that. */
export function keepAdvising(): () => void {
  return effect(() => {
    const { question, disc, key } = asked.value;
    if (adjusting.value || answers.peek().has(key)) return;
    progress.value = { done: 0, of: disc.versions.length + 1 };
    let stop = () => {};
    const take = (a: Advice) => {
      progress.value = { done: a.done, of: a.of };
      if (a.done < a.of) return;
      stop();
      answers.value = new Map([...[...answers.peek()].slice(1 - KEEP), [key, a]]);
    };
    /** without a worker: a few throws between two pictures */
    const here = () => {
      const flying = advise(question, disc);
      let timer = 0;
      const step = () => {
        const { done, value } = flying.next();
        if (done) return;
        timer = window.setTimeout(step);
        if (value) take(value);
      };
      step();
      stop = () => clearTimeout(timer);
    };
    const beside = () => {
      try {
        const worker = new AdviseWorker();
        stop = () => worker.terminate();
        worker.onmessage = ({ data }: MessageEvent<Advice>) => take(data);
        worker.onerror = () => {
          stop();
          here();
        };
        worker.postMessage({ question, disc });
      } catch {
        here();
      }
    };
    const wait = setTimeout(beside, BOTHER_MS);
    return () => {
      clearTimeout(wait);
      stop();
    };
  });
}
