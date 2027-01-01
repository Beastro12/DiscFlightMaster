import { batch, computed, effect, signal } from "@preact/signals";
import { discOf } from "../data/discs/own";
import type { AirInput, GroundInput, ThrowInput } from "../physics";
import { treeWords } from "./place";
import {
  answerer,
  type Free,
  LARGE,
  type Pull,
  type PullAnswer,
  type Pulled,
  type PullJob,
  type Spot,
  THERE,
} from "./pull";
import PullWorker from "./pull.worker?worker&inline";
import {
  atRest,
  auto,
  type CameraMode,
  camera,
  holdForChange,
  isOwnThrow,
  ownRun,
  playing,
  preview,
  type Run,
  replay,
  runUp,
  setThrow,
  units,
} from "./store";
import { quantity, show, signed, type Units } from "./units";

/** A landing that is being pulled to another spot. */
export interface Pulling {
  id: number;
  discId: string;
  air: AirInput;
  ground: GroundInput;
  /** the throw before, and where it landed */
  own: ThrowInput;
  from: Spot;
  /** how far it can be pulled, ahead and to each side. The picture holds all of it */
  room: Room;
  /** where it should land */
  to: Spot;
  free: Free;
  /** the throw that is on the field for it */
  found: Pulled;
  /** what the other two numbers could do, worked out when it is let go */
  other: Pulled | null;
  /** it moves, or it was let go and the best throw is still being looked for */
  busy: "moves" | "looks" | null;
}
export interface Room {
  x: readonly [number, number];
  y: readonly [number, number];
}
export const pulling = signal<Pulling | null>(null);
/** Only that it is open. What changes with every move is in `pulling` */
export const isPulling = computed(() => pulling.value !== null);
/** the mouse is over the marker that can be pulled */
export const overMarker = signal(false);

/** the camera to go back to */
let before: CameraMode | null = null;
/** the throw this module set itself. Any other one is a change from elsewhere, and ends the pull */
let mine: ThrowInput | null = null;

/** Every spot round the landing that a changed throw may reach, and never behind the tee. */
function roomOf({ x, y }: Spot): Room {
  const far = Math.hypot(x, y);
  const aside = Math.max(30, 0.35 * far);
  return { x: [Math.min(5, x), x + Math.max(25, 0.25 * far)], y: [y - aside, y + aside] };
}

/** after the last arrow key the spot counts as set */
const SET_MS = 600;

export const mayPull = (): boolean => atRest.peek() && pulling.peek() === null;

/** The marker can be moved from now on. Seen from above, where a metre is the same everywhere. */
export function startPull(): void {
  if (!mayPull()) return;
  const { entry, flight } = ownRun.peek();
  const { throw: own, air, ground, discId, id } = entry;
  const { x, y } = flight.samples[flight.landIndex]!;
  const from = { x, y };
  batch(() => {
    mine = own;
    before = camera.peek();
    camera.value = "above";
    overMarker.value = false;
    pulling.value = {
      id,
      discId,
      air,
      ground,
      own,
      from,
      room: roomOf(from),
      to: from,
      free: "angles",
      found: { throw: own, lands: from, off: 0, steps: 0 },
      other: null,
      busy: null,
    };
  });
}

/** Ends it. The throw keeps what it has. */
export function endPull(): void {
  const p = pulling.peek();
  if (!p) return;
  batch(() => {
    stop();
    pulling.value = null;
    // it ended before the last answer was there
    if (p.busy && !playing.peek()) replay();
    if (before && camera.peek() === "above") camera.value = before;
    before = mine = null;
  });
}
/** Ends it with the throw as it was. */
export function undoPull(): void {
  const p = pulling.peek();
  if (!p) return;
  batch(() => {
    const { own } = p;
    const moved = p.found.throw !== own;
    endPull();
    if (!moved) return;
    setThrow(own);
    replay();
  });
}

/** Another spot while it moves. The line follows as fast as the device can. */
export function pullSpot(to: Spot): void {
  const p = pulling.peek();
  if (!p || playing.peek()) return;
  const { x, y } = p.room;
  const at = { x: Math.min(x[1], Math.max(x[0], to.x)), y: Math.min(y[1], Math.max(y[0], to.y)) };
  if (at.x === p.to.x && at.y === p.to.y) return;
  holdForChange();
  pulling.value = { ...p, to: at, other: null, busy: "moves" };
  ask(true);
}
/** It was let go: now exactly, and looking everywhere for a throw that gets there. */
export function settlePull(): void {
  const p = pulling.peek();
  if (p?.busy !== "moves") return;
  pulling.value = { ...p, busy: "looks" };
  ask(false);
}
let set = 0;
/** One press of an arrow key: a metre, or five, right and down as seen from the tee. */
export function nudgePull(dx: number, dy: number, far: boolean): boolean {
  const p = pulling.peek();
  if (!p) return false;
  const by = far ? 5 : 1;
  pullSpot({ x: p.to.x - by * dy, y: p.to.y - by * dx });
  clearTimeout(set);
  set = window.setTimeout(settlePull, SET_MS);
  return true;
}
/** The other two numbers may change, for the same spot. */
export function setFree(free: Free): void {
  const p = pulling.peek();
  if (!p || p.free === free || playing.peek()) return;
  const found = { throw: p.own, lands: p.from, off: 0, steps: 0 };
  const untouched = p.found.throw === p.own && !p.busy;
  pulling.value = { ...p, free, found, other: null, busy: untouched ? null : "looks" };
  if (untouched) return;
  holdForChange();
  ask(false);
}

// --- the search beside the page ---
type What = "quick" | "settle" | "other";
let doing: What | null = null;
let again = false;
let asked = 0;
let send: ((job: PullJob | null) => void) | null = null;
const otherOf = (free: Free): Free => (free === "angles" ? "power" : "angles");

function worker(): (job: PullJob | null) => void {
  const here = () => answerer(take, 2);
  try {
    const w = new PullWorker();
    w.onmessage = ({ data }: MessageEvent<PullAnswer>) => take(data);
    w.onerror = () => {
      // a browser that refuses workers: in the page, and the question once more
      w.terminate();
      send = here();
      if (doing) put(doing);
    };
    return (job) => {
      w.postMessage(job);
    };
  } catch {
    return here();
  }
}
function put(what: What): void {
  const p = pulling.peek();
  if (!p) return;
  doing = what;
  const { own, air, ground, to, found, discId } = p;
  asked++;
  const q: Pull = { disc: discOf(discId), own, air, ground, units: units.peek() };
  const other = what === "other";
  send ??= worker();
  send({
    q,
    to,
    free: other ? otherOf(p.free) : p.free,
    last: other ? own : found.throw,
    quick: what === "quick",
    id: asked,
  });
}
/** While it moves, one question at a time: the next one goes out with the answer, for the spot it has then. */
function ask(quick: boolean): void {
  if (quick && doing === "quick") again = true;
  else {
    again = false;
    put(quick ? "quick" : "settle");
  }
}
function stop(): void {
  asked++;
  doing = null;
  again = false;
  send?.(null);
}
function take({ id, ...found }: PullAnswer): void {
  if (id !== asked) return;
  const p = pulling.peek();
  const was = doing;
  doing = null;
  // an answer that was already on its way when it ended
  if (!p || !was || playing.peek()) return;
  if (was === "other") {
    pulling.value = { ...p, other: found };
    return;
  }
  batch(() => {
    const { launchDeg, hyzerDeg, aimDeg, speedMs, spinRpm } = found.throw;
    const same = found.throw.speedMs === p.own.speedMs && found.steps === 0;
    setThrow(same ? p.own : { launchDeg, hyzerDeg, aimDeg, speedMs, spinRpm });
    mine = ownRun.peek().entry.throw;
    pulling.value = {
      ...p,
      found: { ...found, throw: same ? p.own : found.throw },
      busy: was === "quick" ? p.busy : null,
    };
    if (was === "settle") replay();
  });
  if (again) {
    again = false;
    put("quick");
  } else if (was === "settle" && !playing.peek()) put("other");
}

/** Any change from elsewhere ends it, and so does the throw itself, unless every change is thrown at once. */
export function watchPull(): () => void {
  const end = effect(() => {
    const p = pulling.value;
    if (!p) return;
    const { entry } = ownRun.value;
    const kept =
      entry.id === p.id &&
      entry.throw === mine &&
      entry.air === p.air &&
      entry.ground === p.ground &&
      entry.discId === p.discId;
    const flies = (playing.value || runUp.value !== 0) && !auto.value;
    if (!kept || flies || !isOwnThrow.value || !preview.value) queueMicrotask(endPull);
  });
  return () => {
    end();
    endPull();
  };
}

// --- in words ---
/** "10 m farther, 4 m further right" */
export function moveWords(from: Spot, to: Spot, u: Units): string {
  const q = quantity("distance", u);
  const size = (d: number) => Math.round(Math.abs(q.toShown(d)));
  const [far, side] = [to.x - from.x, to.y - from.y];
  const parts: string[] = [];
  if (size(far)) parts.push(`${size(far)}\u00a0${q.unit} ${far > 0 ? "farther" : "shorter"}`);
  if (size(side)) parts.push(`${size(side)}\u00a0${q.unit} further ${side > 0 ? "left" : "right"}`);
  return parts.join(", ") || "The same spot";
}
const aimWords = (v: number) =>
  Math.abs(v) < 0.05 ? "straight" : `${Math.abs(v).toFixed(1)}° ${v > 0 ? "right" : "left"}`;
/** What has to change: "launch 5.5 to 7.2°, hyzer 8.5 to 3.6°" */
export function changeWords(own: ThrowInput, t: ThrowInput, free: Free, u: Units): string {
  const angle = (name: string, a: number, b: number) => {
    const [x, y] = [signed(a, 1), signed(b, 1)];
    return x === y ? `${name} stays ${x}°` : `${name} ${x} to ${y}°`;
  };
  if (free === "angles")
    return `${angle("launch", own.launchDeg, t.launchDeg)}, ${angle("hyzer", own.hyzerDeg, t.hyzerDeg)}`;
  const aim = aimWords(t.aimDeg);
  return `aim ${aim}, ${paceWords(own, t, u)}`;
}
function paceWords(own: ThrowInput, t: ThrowInput, u: Units): string {
  const q = quantity("speed", u);
  const more = q.toShown(t.speedMs) - q.toShown(own.speedMs);
  const by = Math.abs(more).toFixed(Math.abs(more) < 10 ? 1 : 0);
  return Number(by) === 0 ? "same power" : `${by}\u00a0${q.unit} ${more > 0 ? "faster" : "slower"}`;
}
/** the last metres on the ground are only worth a word from here on */
const SLIDES = 5;

/** All that there is to say about it, one or two sentences. */
export function pullWords(p: Pulling, run: Run, u: Units, slide: string): string {
  const { from, to, own, found, other, free, busy } = p;
  const moved = moveWords(from, to, u);
  if (moved === "The same spot" && found.steps === 0) return slide;
  const there = found.off <= THERE;
  // the spot is ahead of the answer: then there is nothing to say about it yet
  const behind = Math.abs(Math.hypot(found.lands.x - to.x, found.lands.y - to.y) - found.off) > 3;
  if (behind) return `${moved}\u2026`;
  const also = other !== null && other.off <= THERE;
  const words: string[] = [];
  if (there) words.push(`${moved}: ${changeWords(own, found.throw, free, u)}`);
  else {
    const near = `no nearer than ${show("distance", u, Math.max(1, found.off))}`;
    words.push(
      free === "angles"
        ? `${moved}: at this power launch and hyzer get ${near}`
        : `${moved}: aim and power get ${near}`,
    );
  }
  if (busy) return there || busy === "moves" ? words[0]! : `${words[0]}. Looking further\u2026`;
  if (!there && also)
    words.push(
      `${free === "angles" ? "This does" : "Other angles do"}: ${changeWords(own, other.throw, otherOf(free), u)}`,
    );
  else if (!there)
    words.push(
      other === null
        ? `Trying ${free === "angles" ? "aim and power" : "launch and hyzer"}\u2026`
        : free === "angles"
          ? "Nor do aim and power"
          : "Nor do launch and hyzer",
    );
  else if (also && found.steps > LARGE && other.steps < found.steps / 2)
    words.push(`Less to change: ${changeWords(own, other.throw, otherOf(free), u)}`);
  const tree = treeWords(run.flight, u);
  if (tree) words.push(tree);
  const { samples, landIndex } = run.flight;
  const [land, end] = [samples[landIndex]!, samples[samples.length - 1]!];
  const on = Math.hypot(end.x - land.x, end.y - land.y);
  if (there && on > SLIDES) words.push(`Then ${show("distance", u, on)} on the ground`);
  return words.join(". ");
}
