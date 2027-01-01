import { batch, computed, effect, signal, untracked } from "@preact/signals";
import { shortName } from "../data/discs";
import { discOf, plainId } from "../data/discs/own";
import type { ThrowInput, ThrowType } from "../physics";
import { bag } from "./bag";
import { cleanName } from "./codec";
import { type Job, work } from "./crew";
import { STARTER_THROW } from "./fields";
import { ownPart } from "./numbers";
import { inOrder, speedOf } from "./order";
import { player } from "./player";
import { CIRCLE, type Kind, type Shot, type Situation } from "./shots";
import ShotsWorker from "./shots.worker?worker&inline";
import {
  activeRun,
  addFlight,
  adjusting,
  type Lined,
  lineUp,
  lineup,
  ownRun,
  pick,
  replay,
  runs,
  tab,
} from "./store";

/** "Same spot, other shot": the best shots for this basket, over the own bag, backhand and forehand. */
export interface Option extends Shot {
  type: ThrowType;
  discId: string;
}
/** as many as there are colours on the field */
export const ROWS = 5;
export const TYPES = ["backhand", "forehand"] as const;
/** null: any */
export const wantType = signal<ThrowType | null>(null);
export const wantKind = signal<Kind | null>(null);

export const nameOf = ({ type, kind }: Pick<Option, "type" | "kind">): string =>
  `${type === "backhand" ? "Backhand" : "Forehand"} ${kind}`;
export const idOf = ({ type, kind, discId }: Pick<Option, "type" | "kind" | "discId">): string =>
  `${type} ${kind} ${discId}`;

/** Neither backhand nor forehand is ticked in "My numbers": then there is nothing to try. */
export const throwsNothing = computed(() => !TYPES.some((type) => player.value[type].used));
/** What is asked: the place, the hand, the own numbers and the discs. */
const asked = computed(() => {
  const { air, ground, discId, throw: t } = ownRun.value.entry;
  // the disc in the hand counts as well, and with its own weight and wear
  const ids = [...new Set([discId, ...bag.value.map((d) => d.id).filter((id) => id !== plainId(discId))])];
  const pairs = ids.flatMap((id) =>
    TYPES.filter((type) => player.value[type].used).map((type) => ({ type, discId: id })),
  );
  // the order does not change the answer, only which disc is tried first
  const set = pairs.map((p) => `${p.discId} ${p.type}`).sort();
  const key = JSON.stringify([air, ground, t.hand, player.value, set]);
  return { key, pairs, air, ground, hand: t.hand };
});
type Asked = typeof asked.value;
function situation(
  { air, ground, hand }: Asked,
  { type, discId }: { type: ThrowType; discId: string },
): Situation {
  const own = player.value[type];
  const full: ThrowInput = { ...STARTER_THROW, ...ownPart(own), throwType: type, hand, aimDeg: 0 };
  return { disc: discOf(discId), throw: full, air, ground, spread: own.spread };
}

/** One worker for each processor but one, at most four. The picture needs the last one. */
const hands = (): number =>
  Math.min(4, Math.max(1, (typeof navigator === "undefined" ? 2 : navigator.hardwareConcurrency || 2) - 1));

/** Gives the jobs to workers, one after the other. Without workers: a few throws between two pictures. */
function crew<J extends Job>(jobs: readonly J[], take: (job: J, found: Shot[]) => void): () => void {
  const queue = [...jobs];
  const stops: (() => void)[] = [];
  const here = () => {
    let timer = 0;
    const next = () => {
      const job = queue.shift();
      if (!job) return;
      const search = work(job);
      const step = () => {
        const { done, value } = search.next();
        if (done) take(job, value);
        timer = window.setTimeout(done ? next : step);
      };
      step();
    };
    timer = window.setTimeout(next);
    stops.push(() => clearTimeout(timer));
  };
  const beside = () => {
    const worker = new ShotsWorker();
    let job: J | undefined;
    const next = () => {
      job = queue.shift();
      if (job) worker.postMessage({ q: job.q, shot: job.shot, asIs: job.asIs } satisfies Job);
      else worker.terminate();
    };
    worker.onmessage = ({ data }: MessageEvent<Shot[]>) => {
      const was = job!;
      next();
      take(was, data);
    };
    worker.onerror = () => {
      worker.terminate();
      if (job) queue.unshift(job);
      here();
    };
    stops.push(() => worker.terminate());
    next();
  };
  try {
    for (let i = Math.min(hands(), queue.length); i > 0; i--) beside();
  } catch {
    here();
  }
  return () => {
    queue.length = 0;
    for (const stop of stops) stop();
  };
}

/** Every shot that was found, for the last few questions, so that going back shows the answer at once. */
const answers = signal(new Map<string, readonly Option[]>());
/** the same shots after the second look */
const looked = signal(new Map<string, ReadonlyMap<string, Option>>());
const KEEP = 12;
const keep = <T>(had: Map<string, T>, key: string, value: T): Map<string, T> =>
  new Map([...[...had].filter(([k]) => k !== key).slice(1 - KEEP), [key, value]]);

/** how far the search is, and what it has found so far */
export const search = signal<{ key: string; done: number; of: number; found: readonly Option[] }>({
  key: "",
  done: 0,
  of: 1,
  found: [],
});

const ordered = (list: readonly Option[]): Option[] =>
  inOrder(list.map((o) => ({ option: o, ...o, speed: speedOf(discOf(o.discId)) }))).map((o) => o.option);

/**
 * Five to show: the best disc of each kind of shot first, so that the list shows different ways to the basket. Places
 * that are left go to the next best ones.
 */
export function choose(all: readonly Option[], type: ThrowType | null, kind: Kind | null): Option[] {
  const near = ordered(all.filter((o) => (!type || o.type === type) && (!kind || o.kind === kind)));
  // what does not even reach the circle as planned is no shot. If nothing does, the nearest ones say how far is missing
  const there = near.filter((o) => o.away <= CIRCLE && o.chance > 0);
  if (!there.length) return [...near].sort((a, b) => a.away - b.away).slice(0, 1);
  const first = [...new Set(there.map(nameOf))].map(
    (name) => ordered(there.filter((o) => nameOf(o) === name))[0]!,
  );
  return ordered([...first, ...there.filter((o) => !first.includes(o))].slice(0, ROWS));
}

const picked = computed(() => {
  const all = answers.value.get(asked.value.key);
  return all ? choose(all, wantType.value, wantKind.value) : null;
});
export interface Shown {
  list: readonly Option[];
  /** true when this is the answer, false while it is worked out */
  sure: boolean;
}
export const shown = computed<Shown>(() => {
  const list = picked.value;
  if (!list) {
    const { key, found } = search.value;
    return {
      list: key === asked.value.key ? choose(found, wantType.value, wantKind.value) : [],
      sure: false,
    };
  }
  const again = looked.value.get(asked.value.key);
  const done = list.map((o) => again?.get(idOf(o)));
  return done.every((o) => o !== undefined) ? { list: ordered(done), sure: true } : { list, sure: false };
});

/** The answer before this one, to say what the change did. */
interface Before {
  key: string;
  chance: ReadonlyMap<string, number>;
}
const last = signal<Before | null>(null);
const former = signal<Before | null>(null);
/** how good this shot was before the last change, or null when it was not in the list */
export const wasOf = (o: Option): number | null => {
  const old = former.value?.key === asked.value.key ? null : former.value;
  return old?.chance.get(idOf(o)) ?? null;
};
/** The selected shot of before, thrown again exactly as it was in the place as it is now. */
export const unchanged = signal<{ key: string; name: string; disc: string; was: number; now: Shot } | null>(
  null,
);
export const unchangedNow = computed(() =>
  unchanged.value?.key === asked.value.key ? unchanged.value : null,
);

/** The shot in front on the field, with the question it answered. */
const selected = signal<{ key: string; option: Option } | null>(null);

const linedOf = (list: readonly Option[]): Lined[] =>
  list.map((o) => ({ key: idOf(o), name: nameOf(o), discId: o.discId, throw: o.throw }));
/** A tap on a shot of the list: it flies in front of the others. */
export function flyOption(i: number): void {
  const { list } = shown.value;
  const key = idOf(list[i]!);
  const at = lineup.value?.shots.findIndex((s) => s.key === key) ?? -1;
  if (at < 0) lineUp(linedOf(list), key);
  else if (at === lineup.value!.front) replay();
  else pick(runs.value[at]!.entry.id);
}

/** On a wide screen: true while this part is open. */
export const choosing = signal(false);
/** The shot in front becomes a throw of one's own, and that one is shown. */
export function keepOption(o: Option): void {
  const { entry } = activeRun.value;
  batch(() => {
    const { speedMs, spinRpm } = player.value[o.type];
    const name = cleanName(`${nameOf(o)}, ${shortName(discOf(o.discId))}`);
    if (!addFlight({ ...entry, name }, { speedMs, spinRpm })) return;
    choosing.value = false;
    tab.value = "throw";
  });
}

const BOTHER_MS = 350;
/** Keeps the list up to date while its part of the page is open. Returns what ends that. */
export function keepSearching(): () => void {
  const finding = effect(() => {
    const question = asked.value;
    const { key, pairs, ground } = question;
    if (adjusting.value || ground.basketM === 0 || answers.peek().has(key)) return;
    if (!pairs.length) {
      answers.value = keep(answers.peek(), key, []);
      return;
    }
    search.value = { key, done: 0, of: Math.max(1, pairs.length), found: [] };
    let stop = () => {};
    const wait = setTimeout(() => {
      // the disc in the hand comes first in the list, so its shots are there first
      stop = crew(
        pairs.map((pair) => ({ ...pair, q: situation(question, pair) })),
        ({ type, discId }, shots) => {
          const { done, of, found } = search.peek();
          const all = [...found, ...shots.map((s) => ({ ...s, type, discId }))];
          batch(() => {
            search.value = { key, done: done + 1, of, found: all };
            if (done + 1 === of) answers.value = keep(answers.peek(), key, all);
          });
        },
      );
    }, BOTHER_MS);
    return () => {
      clearTimeout(wait);
      stop();
    };
  });
  const looking = effect(() => {
    const list = picked.value;
    const question = asked.peek();
    const { key } = question;
    if (!list?.length) return;
    const had = looked.peek().get(key);
    const jobs: (Job & { option: Option; was?: number })[] = list
      .filter((o) => !had?.has(idOf(o)))
      .map((option) => ({ option, shot: option, q: situation(question, option) }));
    // the shot that was selected before the change, as it was
    const front = selected.peek();
    if (front && front.key !== key && unchanged.peek()?.key !== key)
      jobs.push({
        option: front.option,
        shot: front.option,
        asIs: true,
        was: front.option.chance,
        q: situation(question, front.option),
      });
    if (!jobs.length) return;
    return crew(jobs, ({ option, asIs, was }, [now]) => {
      if (asIs)
        unchanged.value = {
          key,
          name: nameOf(option),
          disc: shortName(discOf(option.discId)),
          was: was!,
          now: now!,
        };
      else {
        const next = new Map(looked.peek().get(key));
        next.set(idOf(option), { ...now!, type: option.type, discId: option.discId });
        looked.value = keep(looked.peek(), key, next);
      }
    });
  });
  let drawn = "";
  const drawing = effect(() => {
    const { list, sure } = shown.value;
    const { key } = asked.peek();
    if (!sure) return;
    batch(() => {
      if (last.peek()?.key !== key) {
        former.value = last.peek();
        last.value = { key, chance: new Map() };
      }
      // a filter adds rows to the same answer
      last.value = {
        key,
        chance: new Map([...last.peek()!.chance, ...list.map((o) => [idOf(o), o.chance] as const)]),
      };
    });
    // once for each answer: who has gone back to the own throws is not taken away from them by a new name
    const what = JSON.stringify([key, list.map(idOf)]);
    if (what === drawn) return;
    drawn = what;
    untracked(() => lineUp(linedOf(list)));
  });
  const selecting = effect(() => {
    const { list, sure } = shown.value;
    const front = lineup.value?.shots[lineup.value.front];
    const option = sure && front && list.find((o) => idOf(o) === front.key);
    if (option) selected.value = { key: asked.peek().key, option };
  });
  return () => {
    finding();
    looking();
    drawing();
    selecting();
  };
}
