import { batch, computed, effect, signal, untracked } from "@preact/signals";
import { shortName } from "../data/discs";
import { discOf } from "../data/discs/own";
import type { ThrowType } from "../physics";
import { cleanName } from "./codec";
import type { Job } from "./crew";
import type { Far } from "./far";
import { asked, idOf, keep, nameOf, ROWS, situation } from "./options";
import { speedOf } from "./order";
import { player } from "./player";
import {
  activeRun,
  addFlight,
  adjusting,
  type Lined,
  lineUp,
  lineup,
  pick,
  replay,
  runs,
  tab,
} from "./store";
import { crew } from "./workers";

/** "My farthest line": the line on which each disc of the bag goes farthest here, thrown with the own numbers. */
export interface FarOption extends Far {
  type: ThrowType;
  discId: string;
}

const answers = signal(new Map<string, readonly FarOption[]>());
/** how far the search is, and what it has found so far */
export const farSearch = signal<{ key: string; done: number; of: number; found: readonly FarOption[] }>({
  key: "",
  done: 0,
  of: 1,
  found: [],
});

/** The farthest first. Each disc once, with the throw that brings it farther. */
export function farthestFirst(all: readonly FarOption[]): FarOption[] {
  const sorted = [...all].sort((a, b) => b.middle - a.middle);
  return sorted.filter((o, i) => sorted.findIndex((p) => p.discId === o.discId) === i).slice(0, ROWS);
}

export const farShown = computed<{ list: readonly FarOption[]; sure: boolean }>(() => {
  const { key } = asked.value;
  const all = answers.value.get(key);
  if (all) return { list: farthestFirst(all), sure: true };
  const { key: now, found } = farSearch.value;
  return { list: now === key ? farthestFirst(found) : [], sure: false };
});

const linedOf = (list: readonly FarOption[]): Lined[] =>
  list.map((o) => ({ key: idOf(o), name: nameOf(o), discId: o.discId, throw: o.throw }));
/** the line that was tapped last, and not only put in front because it is the farthest */
const tapped = signal<string | null>(null);
/** A tap on a line of the list: it stands in front of the others. */
export function showFar(i: number): void {
  const { list } = farShown.value;
  const key = idOf(list[i]!);
  tapped.value = key;
  const at = lineup.value?.shots.findIndex((s) => s.key === key) ?? -1;
  if (at < 0) lineUp(linedOf(list), key, "far");
  else if (at === lineup.value!.front) replay();
  else pick(runs.value[at]!.entry.id);
}
/** The line in front becomes a throw of one's own, and that one is shown. */
export function keepFar(o: FarOption): void {
  const { entry } = activeRun.value;
  batch(() => {
    const { speedMs, spinRpm } = player.value[o.type];
    const name = cleanName(`Farthest, ${shortName(discOf(o.discId))}`);
    if (addFlight({ ...entry, name }, { speedMs, spinRpm })) tab.value = "throw";
  });
}

const BOTHER_MS = 350;
/** Keeps the list up to date while its part of the page is open. Returns what ends that. */
export function keepFarthest(): () => void {
  const finding = effect(() => {
    const question = asked.value;
    const { key, pairs } = question;
    if (adjusting.value || answers.peek().has(key)) return;
    if (!pairs.length) {
      answers.value = keep(answers.peek(), key, []);
      return;
    }
    farSearch.value = { key, done: 0, of: pairs.length, found: [] };
    let stop = () => {};
    const wait = setTimeout(() => {
      // fast discs first: what they reach spares most of the work on the slow ones. Backhand before forehand
      const order = [...pairs].sort(
        (a, b) =>
          Number(a.type === "forehand") - Number(b.type === "forehand") ||
          speedOf(discOf(b.discId)) - speedOf(discOf(a.discId)),
      );
      const jobs: (Job & { type: ThrowType; discId: string })[] = order.map((pair) => ({
        ...pair,
        q: situation(question, pair),
      }));
      stop = crew<(typeof jobs)[number], Far>(
        jobs,
        ({ type, discId }, lines) => {
          const { done, of, found } = farSearch.peek();
          const all = [...found, ...lines.map((l) => ({ ...l, type, discId }))];
          batch(() => {
            farSearch.value = { key, done: done + 1, of, found: all };
            if (done + 1 === of) answers.value = keep(answers.peek(), key, all);
          });
        },
        // the last one of the list so far: who is shorter does not get into it
        () => ({ beat: farthestFirst(farSearch.peek().found)[ROWS - 1]?.middle ?? 0 }),
      );
    }, BOTHER_MS);
    return () => {
      clearTimeout(wait);
      stop();
    };
  });
  let drawn = "";
  const drawing = effect(() => {
    const { list, sure } = farShown.value;
    if (!sure) return;
    const what = JSON.stringify([asked.peek().key, list.map(idOf)]);
    if (what === drawn) return;
    drawn = what;
    const front = list.some((o) => idOf(o) === tapped.peek()) ? tapped.peek()! : list[0] && idOf(list[0]);
    untracked(() => lineUp(linedOf(list), front, "far"));
  });
  return () => {
    finding();
    drawing();
  };
}
