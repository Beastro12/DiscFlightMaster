import { batch, computed, effect, signal, untracked } from "@preact/signals";
import { DEFAULT_DISC_ID, shortName } from "../data/discs";
import { discOf, isDisc, type Make, withMake } from "../data/discs/own";
import { type AirInput, type Flight, type GroundInput, simulate, type ThrowInput } from "../physics";
import { canThrow, leadOf } from "../render3d/thrower/timing";
import { thrownFor } from "./advice";
import { type Decoded, decode, encode, MAX_FLIGHTS, type Setup, type SharedFlight, sanitise } from "./codec";
import { DEFAULT_AIR, DEFAULT_GROUND, type Place, plain, STARTER_THROW, withWobble } from "./fields";
import { rememberLook } from "./look";
import { numbers, ownPart, typical } from "./numbers";
import { fromBasket, mandoBy } from "./place";
import { flyVersions, type Range } from "./range";
import { readText, thisTab, whenOthersWrite, writeText } from "./saved";
import { CIRCLE, shotsAt, steady } from "./shots";
import {
  besides,
  EMPTY,
  type Log,
  ON_FIELD,
  type OnField,
  seatOf,
  situation,
  type Thrown,
  withThrow,
} from "./thrown";
import type { Units } from "./units";

const STORAGE_KEY = "discflightmaster.v1";
/** a new name in January 2027: until then "on" was written down for everybody, also who never chose it */
const AUTO_KEY = "discflightmaster.auto.v2";
const WOBBLE_KEY = "discflightmaster.wobble";
const THROWER_KEY = "discflightmaster.thrower";
const PATH_KEY = "discflightmaster.path";
const FIELD_KEY = "discflightmaster.onfield";
/** the throws that were thrown in this tab */
const LOG_KEY = "discflightmaster.thrown";
/** the throws of a link, in the tab that opened it */
const SHARED_KEY = "discflightmaster.shared";
/** where the own throws waited before January 2027 */
const WAITING_KEY = "discflightmaster.v1.mine";

export interface Entry extends SharedFlight {
  id: number;
  /** 0-4, picks colour and line pattern. Stays with the throw when others are removed. */
  slot: number;
  /** its number when it is not the slot: throws one after the other count on past five */
  no?: number;
  visible: boolean;
  /** the values it had when it was made, opened or copied. Reset goes back to them. */
  start: Setup;
}

/** A throw with its computed flight and its drawing style. This is all the views need. */
export interface Run {
  entry: Entry;
  flight: Flight;
  /** the flight with the starting values, or null while nothing has been changed */
  start: Flight | null;
  style: Style;
  /** thrown before the one that is in hand: it lies where it stopped, and does not fly again */
  past?: true;
}

/**
 * Five colours as far apart as possible, also for colour-blind eyes (checked: any two differ by 10 or more, 8 is
 * enough). Never colour alone: each slot also has a number and a dash pattern.
 */
export interface Style {
  /** on white: charts, maps, number badges */
  color: string;
  /** the same hue, bright enough for the 3D field: disc, line and landing number */
  bright: string;
  /** text on `color` */
  ink: string;
  /** SVG dash array, "" is solid */
  dash: string;
}
export const STYLES: readonly Style[] = [
  { color: "#b0081c", bright: "#ff4d38", ink: "#ffffff", dash: "" },
  { color: "#1a46c8", bright: "#3f8cff", ink: "#ffffff", dash: "10 5" },
  { color: "#c97a00", bright: "#ffdc1f", ink: "#16241f", dash: "3 4" },
  { color: "#d84fc8", bright: "#f08ae6", ink: "#16241f", dash: "14 4 3 4" },
  { color: "#129c78", bright: "#74f7f2", ink: "#16241f", dash: "6 3" },
];

/**
 * The first three are ready-made. The others belong to the visitor, from the place they chose: locked, locked but turning
 * after the disc, or flying along with it.
 */
export type OwnMode = "stay" | "look" | "follow";
export const READY_MODES = ["flight", "tee", "close", "side", "above"] as const;
export type CameraMode = (typeof READY_MODES)[number] | OwnMode;
export const isOwn = (m: CameraMode): m is OwnMode => m === "stay" || m === "look" || m === "follow";
export type View = "simulator" | "validation";

export const units = signal<Units>("metric");
export const entries = signal<Entry[]>([]);
export const activeId = signal(0);
export const camera = signal<CameraMode>("flight");
export const view = signal<View>("simulator");
/** The visitor's own throws while a shared link is open, so they can be brought back. */
export const mine = signal<Decoded | null>(null);
/** Auto mode: a new throw, a chosen throw and every changed value fly at once. Off: they wait for the Throw button. */
export const auto = signal(false);
/** True while the settings lie over the picture. */
export const panel = signal(false);
/** The parts of Coach: all that helps to choose a throw, or to get better. */
export const COACH = ["shots", "work", "reach", "mine"] as const;
export type CoachTab = (typeof COACH)[number];
export const isCoach = (t: string): t is CoachTab => COACH.some((c) => c === t);
/** The part of Coach that was open last. */
export const coached = signal<CoachTab>("shots");
export const TABS = ["throw", "disc", "place", ...COACH, "result", "more"] as const;
export type Tab = (typeof TABS)[number];
/** Which part of the settings is open. */
export const tab = signal<Tab>("throw");
export function openTab(t: Tab): void {
  batch(() => {
    tab.value = t;
    if (isCoach(t)) coached.value = t;
    // the other parts are about the own throw. My numbers decide which shots these are, so they stay for them
    if (t !== "shots" && t !== "result" && t !== "mine") lineup.value = null;
    panel.value = true;
  });
}
/** Off: no path before the throw, and no result of any kind until the disc has landed. */
export const preview = signal(true);
/** short messages for the user, shown until dismissed */
export const notices = signal<string[]>([]);

// --- playback: one time value drives every view ---
/** seconds since release */
export const time = signal(0);
export const playing = signal(false);
export const rate = signal(1);
/** seconds until the release, as a negative number, while the thrower runs up. 0 at any other time */
export const runUp = signal(0);
/** the thrower on the tee: wanted, and there */
export const thrower = signal(true);
export const throwerReady = signal(false);
/** a computer without a graphics chip can hardly draw the field: no run-up to wait for */
export const slowDevice = signal(false);
/** True when this throw is thrown by somebody. Extreme ones look quite different, so the disc flies by itself there. */
export const hasThrower = computed(
  () => thrower.value && throwerReady.value && canThrow(activeRun.value.entry.throw),
);

/** true once the 3D field has its photos, or cannot be shown at all */
export const fieldReady = signal(false);

/** true while a slider is held. The 3D view then shows the whole path instead of the part already flown. */
export const adjusting = signal(false);

const same = <T extends object>(a: T, b: T): boolean =>
  (Object.keys(a) as (keyof T)[]).every((k) => a[k] === b[k]);
export const isChanged = ({ throw: t, air, ground, discId, start }: Entry): boolean =>
  discId !== start.discId ||
  !same(t, start.throw) ||
  !same(air, start.air) ||
  !same(plain(ground), plain(start.ground));
/** Kept with the values it was flown with, so that a new name or a hidden throw does not fly again. */
const flown = new WeakMap<ThrowInput, Omit<Setup, "throw"> & { flight: Flight }>();
function fly({ throw: t, air, ground, discId }: Setup): Flight {
  const had = flown.get(t);
  if (had && had.air === air && had.ground === ground && had.discId === discId) return had.flight;
  const flight = simulate(t, discOf(discId), air, { ground });
  flown.set(t, { air, ground, discId, flight });
  return flight;
}

/** A step from "What to work on", flown in place of the selected throw. It changes nothing: any other change ends it. */
export interface Trial {
  /** what was tapped */
  key: string;
  name: string;
  patch: Partial<ThrowInput>;
}
export const trial = signal<Trial | null>(null);

/**
 * Shots for the basket, flown side by side in place of the own throws, in the place of the selected throw. They change
 * nothing either. `front` is the one that is selected among them.
 */
export interface Lined {
  key: string;
  name: string;
  discId: string;
  throw: ThrowInput;
}
export const lineup = signal<{ shots: readonly Lined[]; front: number } | null>(null);

const cache = new WeakMap<Entry, Run>();
/** Every throw with its own values: what the list and the settings show, also while a trial is flown. */
export const ownRuns = computed<Run[]>(() =>
  entries.value.map((entry) => {
    let run = cache.get(entry);
    if (!run) {
      run = {
        entry,
        flight: fly(entry),
        start: isChanged(entry) ? fly(entry.start) : null,
        style: STYLES[entry.slot]!,
      };
      cache.set(entry, run);
    }
    return run;
  }),
);

// --- which throws lie on the field ---
export const onField = signal<OnField>("all");
const log = signal<Log>(EMPTY);

const seated = new WeakMap<Run, Run>();
/** One after the other, each throw gets the next colour and number, and not those of its place in the list. */
function seat(run: Run): Run {
  const { no, slot } = seatOf(log.value, situation(run.entry));
  let mine = seated.get(run);
  if (mine?.entry.no !== no || mine.entry.slot !== slot) {
    mine = { ...run, entry: { ...run.entry, no, slot }, style: STYLES[slot]! };
    seated.set(run, mine);
  }
  return mine;
}
/** The selected throw with its own values, also while a trial is flown. */
export const ownRun = computed(() => {
  const run = ownRuns.value.find((r) => r.entry.id === activeId.value) ?? ownRuns.value[0]!;
  return onField.value === "last" ? seat(run) : run;
});

/** own throws count up from 1 and shots down from -1, so these are neither */
const pastId = (no: number) => -100 - no;
const lying = new WeakMap<Thrown, Run>();
function lies(t: Thrown): Run {
  let run = lying.get(t);
  if (!run) {
    const { throw: how, air, ground, discId, no, slot } = t;
    const setup: Setup = { throw: how, air, ground, discId };
    run = {
      entry: {
        ...setup,
        name: shortName(discOf(discId)),
        id: pastId(no),
        slot,
        no,
        visible: true,
        start: setup,
      },
      flight: fly(setup),
      start: null,
      style: STYLES[slot]!,
      past: true,
    };
    lying.set(t, run);
  }
  return run;
}
let lay: readonly Run[] = [];
/** Thrown before the one in hand, the oldest first. None unless the last five are wanted. */
export const pastRuns = computed<readonly Run[]>(() => {
  const list = onField.value === "last" ? besides(log.value, situation(ownRun.value.entry)).map(lies) : [];
  // the same list as before is the same object, or the picture would be set up anew at every throw
  if (list.length !== lay.length || list.some((r, i) => r !== lay[i])) lay = list;
  return lay;
});
/** Every press of Throw is one more, in every mode: who asks for the last five later gets them too. */
effect(() => {
  if (playing.value)
    untracked(() => {
      if (isOwnThrow.value) log.value = withThrow(log.value, ownRun.value.entry);
    });
});
/** An empty field for the next throws. */
export function clearPast(): void {
  log.value = EMPTY;
}
/** Nothing stays hidden by an eye when somebody says which throws they want to see. */
export function setOnField(to: OnField): void {
  batch(() => {
    showAllThrows();
    onField.value = to;
  });
}
/** Is this throw among those that are kept? */
export const isKept = (e: Setup): boolean => entries.value.some((x) => situation(x) === situation(e));

const trialRun = computed<Run | null>(() => {
  if (!trial.value) return null;
  const { entry, flight, style } = ownRun.value;
  const tried: Entry = {
    ...entry,
    name: trial.value.name,
    throw: { ...entry.throw, ...trial.value.patch },
    start: copyOf(entry),
  };
  return {
    entry: tried,
    flight: fly(tried),
    start: flight,
    style,
  };
});
/** own throws count up from 1, so these can never be one of them */
const linedId = (i: number) => -1 - i;
const linedRuns = computed<Run[] | null>(() => {
  if (!lineup.value) return null;
  const { air, ground } = ownRun.value.entry;
  return lineup.value.shots.map(({ name, discId, throw: t }, i) => {
    const setup: Setup = { throw: t, air, ground, discId };
    return {
      entry: { ...setup, name, id: linedId(i), slot: i, visible: true, start: setup },
      flight: fly(setup),
      start: null,
      style: STYLES[i]!,
    };
  });
});
/** What can be looked at: the shots side by side, the last five, or every throw that is kept. A trial takes the place of the selected one. */
export const runs = computed<Run[]>(() => {
  if (linedRuns.value) return linedRuns.value;
  const t = trialRun.value;
  if (onField.value === "last") return [...pastRuns.value, t ?? ownRun.value];
  return t ? ownRuns.value.map((r) => (r.entry.id === t.entry.id ? t : r)) : ownRuns.value;
});
const frontId = computed(() => (lineup.value ? linedId(lineup.value.front) : activeId.value));
/** What lies on the field. */
export const visibleRuns = computed(() =>
  runs.value.filter((r) => r.entry.id === frontId.value || (onField.value !== "one" && r.entry.visible)),
);
export const activeRun = computed(
  () => runs.value.find((r) => r.entry.id === frontId.value) ?? runs.value[0]!,
);
/** Every flight a picture has to hold: the shown ones and the one the active throw started as. */
export const framed = (list: readonly Run[], active: Run): Flight[] => [
  ...list.map((r) => r.flight),
  ...(active.start ? [active.start] : []),
];
/** end of the longest visible flight, ground time included */
export const duration = computed(() =>
  Math.max(
    0.1,
    ...visibleRuns.value.filter((r) => !r.past).map((r) => r.flight.samples[r.flight.samples.length - 1]!.t),
  ),
);

/** The numbers on the screen are the player's own throw, and not a shot from a list or a step to try. */
export const isOwnThrow = computed(() => !trial.value && !lineup.value);
/**
 * When something may be tried out on the field: not during a flight, where it would be in the way, and not while the
 * result is a secret, which it would give away. Before the throw, or when all have come to rest.
 */
export const atRest = computed(
  () =>
    isOwnThrow.value &&
    preview.value &&
    !playing.value &&
    runUp.value === 0 &&
    (time.value === 0 || time.value >= duration.value),
);

// --- what may be shown while the path before the throw is off ---
const seen = new WeakSet<Flight>();
const news = signal(0);
const see = (list: readonly Run[]) => {
  const fresh = list.filter((r) => !seen.has(r.flight));
  for (const r of fresh) seen.add(r.flight);
  if (fresh.length) news.value = news.peek() + 1;
};
const landsAt = ({ flight }: Run): number => flight.samples[flight.landIndex]!.t;
/** True when the result of this throw may be shown: with the path on always, otherwise from its first landing on. */
export function isOpen(run: Run): boolean {
  void news.value;
  return run.past || preview.value || seen.has(run.flight);
}
/** The throws that the maps and curves may show, or null while the selected one has not landed yet. */
export const shownRuns = computed(() => (isOpen(activeRun.value) ? visibleRuns.value.filter(isOpen) : null));
/** Landed while it was watched. A throw that is changed goes back to the tee first, see `change`. */
effect(() => {
  if (preview.value || adjusting.value) return;
  const t = time.value;
  see(visibleRuns.value.filter((r) => t >= landsAt(r)));
});
/** What was on the screen until now is no secret any more. */
export function setPreview(on: boolean): void {
  if (!on) see(runs.peek());
  preview.value = on;
}
/** A new flight would lie there with its result already at the end of the time line. */
const backToTee = () => {
  if (!preview.peek()) rewind();
};

// --- how sure a distance is ---
const ranges = new WeakMap<Flight, Range>();
const measured = signal(0);
/** What eight of ten versions of the disc say about this throw. null until they have been flown. */
export function rangeOfRun(run: Run): Range | null {
  void measured.value;
  return ranges.get(run.flight) ?? null;
}
/** Flies the versions between two pictures, a few milliseconds at a time, and not while a slider moves. */
function measureRanges(): () => void {
  return effect(() => {
    if (adjusting.value) return;
    const list = runs.value.filter((r) => !ranges.has(r.flight));
    // the selected throw first
    list.sort((a, b) => Number(b.entry.id === frontId.peek()) - Number(a.entry.id === frontId.peek()));
    const flying = list.map((run) => {
      const { throw: t, air, ground, discId } = run.entry;
      return { run, versions: flyVersions(discOf(discId), t, air, ground, run.flight) };
    });
    let timer = 0;
    const work = () => {
      const next = flying[0];
      if (!next) return;
      const { done, value } = next.versions.next();
      if (done) {
        ranges.set(next.run.flight, value);
        flying.shift();
        measured.value = measured.peek() + 1;
      }
      timer = window.setTimeout(work);
    };
    timer = window.setTimeout(work, 30);
    return () => clearTimeout(timer);
  });
}

let nextId = 1;
const copyOf = ({ throw: t, air, ground, discId }: Setup): Setup => ({
  throw: { ...t },
  air: { ...air },
  ground: { ...ground },
  discId,
});
const freeSlot = (list: Entry[]) => STYLES.findIndex((_, i) => !list.some((e) => e.slot === i));

function toEntries(list: SharedFlight[]): Entry[] {
  const out: Entry[] = [];
  for (const f of list.slice(0, MAX_FLIGHTS))
    out.push({ ...f, start: f.start ?? copyOf(f), id: nextId++, slot: freeSlot(out), visible: true });
  return out;
}

const starter = (): SharedFlight[] => [
  {
    name: "Steady hyzer",
    ...copyOf({ discId: DEFAULT_DISC_ID, throw: STARTER_THROW, air: DEFAULT_AIR, ground: DEFAULT_GROUND }),
  },
];

function replaceAll(list: SharedFlight[]): void {
  batch(() => {
    onlyOwn();
    entries.value = toEntries(list.length ? list : starter());
    activeId.value = entries.value[0]!.id;
    placed();
    rewind();
  });
}

/** What is only tried out ends. */
const onlyOwn = () => {
  trial.value = null;
  lineup.value = null;
};
const sameAs = (a: Pick<Setup, "air" | "ground">, b: Pick<Setup, "air" | "ground">) =>
  JSON.stringify([a.air, plain(a.ground)]) === JSON.stringify([b.air, plain(b.ground)]);
/** All throws fly in the same place and wind: one change counts for all. Off: each has its own. */
export const together = signal(true);
const placed = () => {
  together.value = entries.value.every((e) => sameAs(e, entries.value[0]!));
};
/** On: every throw flies where the selected one does. */
export function setTogether(on: boolean): void {
  together.value = on;
  // the places of the others are gone then
  if (on) undoable(() => change(activeId.value, (e) => e, true));
}

/** `elsewhere`: only the place changes. The other throws and the shots side by side then fly there too. */
function change(id: number, patch: (e: Entry) => Entry, elsewhere = false): void {
  batch(() => {
    trial.value = null;
    if (!elsewhere) lineup.value = null;
    backToTee();
    const list = entries.value.map((e) => (e.id === id ? patch(e) : e));
    const { air, ground } = list.find((e) => e.id === id)!;
    entries.value = elsewhere && together.value ? list.map((e) => ({ ...e, air, ground })) : list;
    if (time.value > duration.value) time.value = duration.value;
  });
}

export function setThrow(patch: Partial<ThrowInput>): void {
  change(activeId.value, (e) => ({ ...e, throw: { ...e.throw, ...patch } }));
}
/** A bad wobble brings a bad release along: less speed, nose up, more hyzer. Off: only the wobble changes. */
export const wholeRelease = signal(true);
export function setWobble(wobbleDeg: number): void {
  const { throw: t, start } = ownRun.value.entry;
  setThrow(wholeRelease.value ? withWobble(t, start.throw, wobbleDeg) : { wobbleDeg });
}

/** The throw and the place it was last thrown for, to know whether anything has changed since. */
const thrown = signal("");
export const isThrownForIt = computed(() => thrown.value === situation(ownRun.value.entry));
/** When no line of this disc gets there: what the throw made for this place still misses. */
export const missed = computed<{ away: number; mando: boolean } | null>(() => {
  if (!isThrownForIt.value) return null;
  const { entry, flight } = ownRun.value;
  const to = fromBasket(entry.ground, flight.samples[flight.samples.length - 1]!);
  if (!to) return null;
  const mando = (mandoBy(entry.ground, flight) ?? 0) < 0;
  return to.away > CIRCLE || mando ? { away: to.away, mando } : null;
});
/** Throws that were made softer for a basket, with what they had before: the next search may use that again. */
type Full = Pick<ThrowInput, "speedMs" | "spinRpm">;
const eased = new Map<number, { now: number; full: Full }>();
/** The throw with the speed and spin it had before it was made softer for a basket. */
export function atFullPower({ id, throw: t }: Entry): ThrowInput {
  const before = eased.get(id);
  return before?.now === t.speedMs ? { ...t, ...before.full } : t;
}
/**
 * Launch and hyzer that fly farthest in this place, as a player would throw it. With a basket: the shot that comes to
 * rest near it most often, also with less than full power.
 */
export function throwForIt(): void {
  const { entry } = ownRun.value;
  const { id, air, ground, discId } = entry;
  const disc = discOf(discId);
  const t = atFullPower(entry);
  if (ground.basketM > 0) {
    const q = { disc, throw: t, air, ground, spread: numbers.value[t.throwType].spread };
    // when no line gets round the mando: to the basket, and the words on the field say by how much it is missed
    const there = shotsAt(q)[0] ?? shotsAt({ ...q, ground: { ...ground, mandoM: 0 } })[0]!;
    const found = steady(q, there.throw);
    eased.set(id, { now: found.speedMs, full: { speedMs: t.speedMs, spinRpm: t.spinRpm } });
    setThrow(found);
  } else {
    const { launchDeg, hyzerDeg } = thrownFor(disc, t, air, ground);
    setThrow({ launchDeg, hyzerDeg, speedMs: t.speedMs, spinRpm: t.spinRpm });
  }
  thrown.value = situation(ownRun.value.entry);
}

/** Another weight or wear of the same disc. */
export function setMake(patch: Partial<Make>): void {
  const discId = withMake(ownRun.value.entry.discId, patch);
  if (isDisc(discId)) change(activeId.value, (e) => ({ ...e, discId }));
}
/** Another disc for the same throw. */
export function setDisc(discId: string): void {
  if (isDisc(discId)) change(activeId.value, (e) => ({ ...e, discId }));
}
export function setAir(patch: Partial<AirInput>): void {
  change(activeId.value, (e) => ({ ...e, air: { ...e.air, ...patch } }), true);
}
export function setGround(patch: Partial<GroundInput>): void {
  change(activeId.value, (e) => ({ ...e, ground: { ...e.ground, ...patch } }), true);
}
/** Another place for the same throw: wind, air and ground at once. */
export function setPlace({ air, ground }: Pick<Place, "air" | "ground">): void {
  change(activeId.value, (e) => ({ ...e, air: { ...air }, ground: { ...ground } }), true);
}
export function rename(id: number, name: string): void {
  entries.value = entries.value.map((e) => (e.id === id ? { ...e, name } : e));
}
/** Shows or hides the line of a throw. The selected one keeps its disc, so that there is something to throw. */
export function setVisible(id: number, visible: boolean): void {
  entries.value = entries.value.map((e) => (e.id === id ? { ...e, visible } : e));
}
/** Every line again. */
export function showAllThrows(): void {
  if (entries.value.some((e) => !e.visible))
    entries.value = entries.value.map((e) => ({ ...e, visible: true }));
}
/** Selects this throw and takes the others off the field. */
export function showOnly(id: number): void {
  batch(() => {
    pick(id);
    setOnField("one");
  });
}

/**
 * Adds a copy of the active throw, or the given one, and selects it. `full`: what it has at full power. Returns false
 * when all 5 places are taken.
 */
export function addFlight(from?: SharedFlight, full?: Full): boolean {
  if (entries.value.length >= MAX_FLIGHTS) return false;
  const base = from ?? activeRun.value.entry;
  const entry: Entry = {
    name: from ? from.name : `Throw ${freeSlot(entries.value) + 1}`,
    ...copyOf(base),
    start: copyOf(base),
    id: nextId++,
    slot: freeSlot(entries.value),
    visible: true,
  };
  batch(() => {
    onlyOwn();
    backToTee();
    entries.value = [...entries.value, entry];
    activeId.value = entry.id;
    if (full) eased.set(entry.id, { now: entry.throw.speedMs, full });
    // a throw from elsewhere keeps its own wind
    if (from && together.value) placed();
  });
  return true;
}

/** Puts one of the last five among the throws that are kept. The throw in hand stays the same. */
export function keepThrow({ entry }: Run): void {
  const { throw: t, air, ground, discId, no } = entry;
  const [hand, name] = [activeId.value, `${shortName(discOf(discId))} ${no}`];
  const setup: Setup = { throw: t, air, ground, discId };
  batch(() => {
    if (addFlight({ name, ...setup, start: copyOf(setup) })) activeId.value = hand;
  });
}
/** The button for a new throw: one press adds it, and in auto mode it flies at once. */
export function newThrow(): void {
  if (addFlight()) replay();
}
/** Selects a throw. One that was hidden comes back. In auto mode it flies at once. */
export function pick(id: number): void {
  if (id === frontId.value) return;
  const before = log.value.list.find((t) => pastId(t.no) === id);
  if (before) {
    throwAgain(before);
    return;
  }
  batch(() => {
    if (entries.value.some((e) => e.id === id && !e.visible)) setVisible(id, true);
    trial.value = null;
    backToTee();
    if (id < 0) lineup.value = { ...lineup.value!, front: linedId(id) };
    else {
      lineup.value = null;
      activeId.value = id;
    }
    if (auto.value) replay();
  });
}

/** An earlier throw is in hand again, with its disc, its wind and its place. */
function throwAgain({ throw: t, air, ground, discId }: Thrown): void {
  undoable(() =>
    change(
      activeId.value,
      (e) => ({ ...e, throw: t, air, ground, discId }),
      !sameAs({ air, ground }, ownRun.value.entry),
    ),
  );
  if (auto.value) replay();
}

export function removeFlight(id: number): void {
  if (entries.value.length <= 1) return;
  const i = entries.value.findIndex((e) => e.id === id);
  if (i < 0) return;
  undoable(() =>
    batch(() => {
      onlyOwn();
      backToTee();
      entries.value = entries.value.filter((e) => e.id !== id);
      if (activeId.value === id) activeId.value = entries.value[Math.max(0, i - 1)]!.id;
      if (time.value > duration.value) time.value = duration.value;
    }),
  );
}

/** Flies a step in place of the selected throw, with that throw as the thin line. The same step again ends it. */
export function tryStep(step: Trial | null): void {
  const again = !step || trial.value?.key === step.key;
  batch(() => {
    lineup.value = null;
    trial.value = again ? null : step;
    replay();
  });
}
/** Puts these shots side by side on the field. The selected one stays selected when it is among them. */
export function lineUp(shots: readonly Lined[], wanted?: string): void {
  const was = lineup.peek();
  const front = wanted ?? was?.shots[was.front]?.key;
  batch(() => {
    trial.value = null;
    backToTee();
    lineup.value = shots.length
      ? {
          shots,
          front: Math.max(
            0,
            shots.findIndex((s) => s.key === front),
          ),
        }
      : null;
    replay();
  });
}
export function endLineup(): void {
  if (!lineup.peek()) return;
  batch(() => {
    lineup.value = null;
    replay();
  });
}

// --- back ---

/** One step back for what wipes more than one value. Gone as soon as something else has changed. */
const before = signal<{ list: Entry[]; id: number; after: Entry[] } | null>(null);
export const canUndo = computed(() => before.value !== null && before.value.after === entries.value);
function undoable(act: () => void): void {
  const [list, id] = [entries.peek(), activeId.peek()];
  act();
  before.value = { list, id, after: entries.peek() };
}
export function undo(): void {
  const was = before.peek();
  if (!was || !canUndo.peek()) return;
  batch(() => {
    onlyOwn();
    backToTee();
    entries.value = was.list;
    activeId.value = was.id;
    before.value = null;
    placed();
    if (time.value > duration.value) time.value = duration.value;
  });
}

/** What a reset brings back: first the throw and the disc, and only when those are as they were, the place. */
export const resets = computed<"throw" | "place" | null>(() => {
  const { throw: t, discId, start, air, ground } = ownRun.value.entry;
  const { hand: _, ...now } = t;
  const { hand: __, ...then } = start.throw;
  if (discId !== start.discId || JSON.stringify(now) !== JSON.stringify(then)) return "throw";
  return sameAs({ air, ground }, start) ? null : "place";
});
/** Back to the disc and the values this throw started with. The hand and the place stay. */
export function resetActive(): void {
  const what = resets.value;
  if (!what) return;
  undoable(() =>
    change(
      activeId.value,
      (e) => {
        const { throw: t, air, ground, discId } = copyOf(e.start);
        return what === "place"
          ? { ...e, air, ground }
          : { ...e, discId, throw: { ...t, hand: e.throw.hand } };
      },
      what === "place",
    ),
  );
}
/** The release of a first visit, in this place, with this disc and hand. Counts as a change, so a reset still works. */
export function setStandardThrow(): void {
  undoable(() =>
    change(activeId.value, (e) => {
      const { throwType, hand } = e.throw;
      return { ...e, throw: { ...STARTER_THROW, ...ownPart(typical(throwType)), throwType, hand } };
    }),
  );
}

/** Call while a slider moves. Playing on would hide what the slider does. */
export function holdForChange(): void {
  if (adjusting.value) return;
  batch(() => {
    adjusting.value = true;
    playing.value = false;
    runUp.value = 0;
  });
}
/**
 * Call when a value has been set. In auto mode it throws again, so the change is seen, but not for people who asked
 * for less motion. Without auto mode the new path is shown and waits for the Throw button.
 */
export function replay(): void {
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  batch(() => {
    adjusting.value = false;
    if (!auto.value) return rewind();
    if (calm) return;
    runUp.value = time.value = 0;
    playing.value = true;
  });
}
/** From the first step on. In auto mode, and for people who asked for less motion, from the release on. */
function fromTee(): void {
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  time.value = 0;
  runUp.value =
    hasThrower.value && !auto.value && !slowDevice.value && !calm ? -leadOf(activeRun.value.entry.throw) : 0;
}

export function seek(t: number): void {
  batch(() => {
    adjusting.value = false;
    runUp.value = 0;
    time.value = Math.min(duration.value, Math.max(0, t));
  });
}
/** A button that says "throw" throws, also when nothing flies by itself. */
export function throwNow(): void {
  batch(() => {
    adjusting.value = false;
    fromTee();
    playing.value = true;
  });
}
export function rewind(): void {
  playing.value = false;
  runUp.value = time.value = 0;
}
export function togglePlay(): void {
  batch(() => {
    // whoever presses Throw is done with aiming: nothing that waited for the aim may stop this throw
    adjusting.value = false;
    const ended = time.value >= duration.value;
    if (!playing.value && (ended || (time.value === 0 && runUp.value === 0))) fromTee();
    playing.value = !playing.value;
  });
}

const snapshot = () => ({
  units: units.value,
  flights: entries.value.map(({ name, discId, throw: t, air, ground, start }) => ({
    name,
    discId,
    throw: t,
    air,
    ground,
    start,
  })),
});
export const shareHash = computed(() => encode(snapshot()));

function load(d: Pick<Decoded, "flights" | "units" | "problems">): void {
  units.value = d.units;
  replaceAll(d.flights);
  notices.value = [...new Set(d.problems)];
}

/** Opens a link that is already in the address bar. Returns true when it was one of ours. */
export function openHash(hash: string): boolean {
  if (hash === "#validation") {
    view.value = "validation";
    return false;
  }
  const d = decode(hash);
  if (!d) return false;
  view.value = "simulator";
  try {
    // the link must not win again after a reload, when the visitor has changed something
    history.replaceState(null, "", location.pathname + location.search);
  } catch {
    // some embedded frames refuse history changes
  }
  if (d.flights.length === 0) {
    // nothing readable: keep what is there and only explain
    if (entries.value.length === 0) load(ownStored() ?? { flights: [], units: d.units, problems: [] });
    notices.value = [...new Set(d.problems)];
    return true;
  }
  batch(() => {
    mine.value = ownStored();
    told.value = false;
    load(d);
  });
  return true;
}

/** The line that says whose throws these are has been closed. */
export const told = signal(false);

/** Reads the throws of this tab again after a reload. They count on from there. */
function readLog(): Log {
  const text = readText(LOG_KEY, thisTab);
  const list = readFlights(text)?.flights ?? [];
  return list.reduce<Log>(withThrow, EMPTY);
}

/** Leaves the shared throws and brings the visitor's own back. */
export function backToMine(): void {
  const own = ownStored() ?? mine.value;
  if (!own) return;
  batch(() => {
    mine.value = null;
    load({ ...own, problems: [] });
  });
  writeText(SHARED_KEY, null, thisTab);
}
/** Keeps the shared throws in place of the visitor's own. */
export function keepShared(): void {
  mine.value = null;
  writeText(SHARED_KEY, null, thisTab);
}

const ownStored = (): Decoded | null => readFlights(readText(STORAGE_KEY));
function readFlights(text: string | null): Decoded | null {
  if (!text) return null;
  try {
    const raw = JSON.parse(text) as { units?: unknown; flights?: unknown };
    if (!Array.isArray(raw.flights) || raw.flights.length === 0) return null;
    const problems: string[] = [];
    const flights = raw.flights.slice(0, MAX_FLIGHTS).map((f, i): SharedFlight => {
      const now = sanitise(f, i, problems);
      const before = (f as { start?: object } | null)?.start;
      if (!before) return now;
      // before discs could be chosen the start did not name one: then it is the disc of the throw
      return { ...now, start: copyOf(sanitise({ discId: now.discId, ...before }, i, [])) };
    });
    return { flights, units: raw.units === "imperial" ? "imperial" : "metric", problems };
  } catch {
    return null;
  }
}

/** Link first, then what this browser saved, then the starter throw. Afterwards every change is saved. */
export function start(): void {
  putBack();
  if (!openHash(location.hash)) {
    const [own, shared] = [ownStored(), readFlights(readText(SHARED_KEY, thisTab))];
    if (shared) mine.value = own;
    const first = shared ?? own;
    if (first) load(first);
    else replaceAll([]);
  }
  auto.value = readText(AUTO_KEY) === "on";
  wholeRelease.value = readText(WOBBLE_KEY) !== "alone";
  preview.value = readText(PATH_KEY) !== "off";
  onField.value = ON_FIELD.find((f) => f === readText(FIELD_KEY)) ?? "all";
  log.value = readLog();
  effect(() => void writeText(FIELD_KEY, onField.value));
  effect(() => void writeText(LOG_KEY, JSON.stringify({ flights: log.value.list }), thisTab));
  thrower.value = readText(THROWER_KEY) !== "off";
  rememberLook();
  effect(() => void writeText(THROWER_KEY, thrower.value ? "on" : "off"));
  effect(() => void writeText(AUTO_KEY, auto.value ? "on" : "off"));
  effect(() => void writeText(WOBBLE_KEY, wholeRelease.value ? "whole" : "alone"));
  effect(() => void writeText(PATH_KEY, preview.value ? "on" : "off"));
  measureRanges();
  addEventListener("hashchange", () => {
    if (location.hash === "" || location.hash === "#") view.value = "simulator";
    else openHash(location.hash);
  });
  // a friend's throws stay in this tab and never take the place of the own ones
  let known = readText(STORAGE_KEY);
  effect(() => {
    const text = JSON.stringify(snapshot());
    if (mine.value) writeText(SHARED_KEY, text, thisTab);
    else if (text !== known && writeText(STORAGE_KEY, text)) known = text;
  });
  whenOthersWrite(() => {
    const text = readText(STORAGE_KEY);
    const now = text === known ? null : readFlights(text);
    if (!now) return;
    known = text;
    if (mine.peek()) mine.value = now;
    else load(now);
  });
}

/** Until January 2027 a friend's throws took the place of the own ones, which waited under another name. */
function putBack(): void {
  const own = readText(WAITING_KEY);
  if (own === null) return;
  const shared = readText(STORAGE_KEY);
  if (readFlights(own)) {
    if (!writeText(STORAGE_KEY, own)) return;
    writeText(SHARED_KEY, shared, thisTab);
  }
  writeText(WAITING_KEY, null);
}

// --- the clock ---
/**
 * Seconds of flight for this many milliseconds between two pictures. Real time however slow the device is: fewer
 * pictures, never slow motion. Only while the page was hidden does the flight wait. The browser says so itself. The
 * length of the gap does not tell: a machine that needs over a second per picture looked hidden and stood still.
 */
export const clockStep = (gapMs: number, hidden: boolean): number => (hidden ? 0 : Math.max(0, gapMs) / 1000);

if (typeof requestAnimationFrame !== "undefined") {
  effect(() => {
    if (!playing.value) return;
    let last = performance.now();
    let hidden = document.hidden;
    const onVisibility = () => {
      hidden ||= document.hidden;
    };
    document.addEventListener("visibilitychange", onVisibility);
    let frame = requestAnimationFrame(function tick(now) {
      // sent away during the run-up: the disc leaves at once
      const before = hasThrower.peek() ? runUp.peek() : 0;
      const t = time.peek() + before + clockStep(now - last, hidden) * rate.peek();
      last = now;
      hidden = document.hidden;
      if (t >= duration.peek()) {
        batch(() => {
          time.value = duration.peek();
          playing.value = false;
        });
        return;
      }
      batch(() => {
        runUp.value = Math.min(0, t);
        time.value = Math.max(0, t);
      });
      frame = requestAnimationFrame(tick);
    });
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  });
}
