import { type AirInput, type Disc, type GroundInput, simulate, type ThrowInput } from "../physics";
import { TYPICAL_STEP } from "./advice";
import { fieldOf } from "./fields";
import { type Kind, quantity, type Units } from "./units";

/**
 * "How do I get it there?" The landing is pulled to another spot, and this finds the smallest change of the throw that
 * lands it there. Many throws can, so two numbers may change and all others stay: launch and hyzer, or aim and speed.
 * With two numbers a spot has one answer nearby. With three it would have many. Pure calculation, no screen.
 */
export type Free = "angles" | "power";

/** ahead and left of the tee, along the target line, metres */
export interface Spot {
  x: number;
  y: number;
}
export interface Pull {
  disc: Disc;
  /** the throw before it was pulled. Changes are counted from here */
  own: ThrowInput;
  air: AirInput;
  ground: GroundInput;
  /** the answer is rounded as these show it */
  units: Units;
}
export interface Pulled {
  throw: ThrowInput;
  /** where it lands */
  lands: Spot;
  /** metres between that and the spot that was asked for */
  off: number;
  /** how much had to change, in typical steps */
  steps: number;
}

/** An answer this near is there. The marker itself is wider, in every view. */
export const THERE = 1;

/** One typical step of each number. For the aim nobody measured it here: two degrees, as for the other big angle. */
const STEP = { ...TYPICAL_STEP, aimDeg: 2 };
const AXES = { angles: ["launchDeg", "hyzerDeg"], power: ["aimDeg", "speedMs"] } as const;
type Axis = (typeof AXES)[Free][number];

/** steps from the own throw, one number for each axis */
type Way = readonly [number, number];

/** As far as the sliders go, and never less than the throw has already. */
function limits(axis: Axis, own: ThrowInput): readonly [number, number] {
  const [low, high] = fieldOf(axis).slide;
  return [
    (Math.min(low, own[axis]) - own[axis]) / STEP[axis],
    (Math.max(high, own[axis]) - own[axis]) / STEP[axis],
  ];
}

const within = (box: readonly (readonly [number, number])[], w: Way): Way =>
  w.map((v, i) => Math.min(box[i]![1], Math.max(box[i]![0], v))) as unknown as Way;

/** Rounded as it is shown, so that the same numbers typed by hand give the same flight. */
const shownAs = (kind: Kind, units: Units, si: number): number => {
  const q = quantity(kind, units);
  return q.toSi(Number(q.toShown(si).toFixed(kind === "spin" ? 0 : 1)) + 0);
};

/** What a number that did not move keeps, to the last digit. `exact`: as it is shown, otherwise with all digits. */
function thrown({ own, units }: Pull, free: Free, way: Way, exact = false): ThrowInput {
  const as = (kind: Kind, v: number) => (exact ? shownAs(kind, units, v) : v);
  const [a, b] = way;
  if (free === "angles")
    return {
      ...own,
      launchDeg: a === 0 ? own.launchDeg : as("angle", own.launchDeg + a * STEP.launchDeg),
      hyzerDeg: b === 0 ? own.hyzerDeg : as("angle", own.hyzerDeg + b * STEP.hyzerDeg),
    };
  const speedMs = b === 0 ? own.speedMs : as("speed", own.speedMs + b * STEP.speedMs);
  return {
    ...own,
    aimDeg: a === 0 ? own.aimDeg : as("angle", own.aimDeg + a * STEP.aimDeg),
    speedMs,
    // a softer throw spins less too, in step with the speed
    spinRpm: b === 0 ? own.spinRpm : as("spin", own.spinRpm * (speedMs / own.speedMs)),
  };
}

/** Coarser than the drawn flight, and up to half a metre beside it: to come near. The last steps are exact. */
const ROUGH = { dt: 3e-3, sampleEvery: 1000 };

/** Where a throw lands first, in the steps of the drawn flight unless it says otherwise. */
export function landsAt(
  { disc, air, ground }: Omit<Pull, "own" | "units">,
  t: ThrowInput,
  rough = false,
): Spot {
  const { samples, landIndex } = simulate(t, disc, air, { ground, skip: false, ...(rough && ROUGH) });
  const { x, y } = samples[landIndex]!;
  return { x, y };
}

/** a step this wide shows the slope of the landing without the noise of the calculation */
const LOOK = 0.25;
/**
 * What one typical step of change may cost, metres beside the spot. Without it the last half metre is bought at any
 * price: a disc that flies as far with more speed as with less got 18 km/h more for it. Where a step moves the landing by
 * 3 m, as it mostly does, this leaves a few centimetres.
 */
const PRICE = 0.15;
/** a search that is not there after this many rounds will not get there from here */
const ROUNDS = 12;

/**
 * From the last answer to the next: a damped Gauss-Newton search for the spot with little change, which also stops well
 * at the nearest spot when the one asked for cannot be reached. Yields after every flight.
 */
function* search(
  q: Pull,
  free: Free,
  to: Spot,
  from: Way,
  rough = true,
  price = PRICE,
): Generator<undefined, { way: Way; off: number }> {
  const box = AXES[free].map((axis) => limits(axis, q.own));
  const inside = (w: Way): Way => within(box, w);
  const miss = (w: Way) => {
    const s = landsAt(q, thrown(q, free, w), rough);
    return [s.x - to.x, s.y - to.y] as const;
  };
  let way = inside(from);
  let m = miss(way);
  yield;
  const cost = (w: Way, missed: readonly [number, number]) =>
    Math.hypot(...missed, price * w[0], price * w[1]);
  let paid = cost(way, m);
  let damp = 0.01;
  for (let i = 0; i < ROUNDS; i++) {
    const slope: (readonly [number, number])[] = [];
    for (const axis of [0, 1] as const) {
      // away from the limit, so that the step is never nothing
      const by = way[axis] + LOOK > box[axis]![1] ? -LOOK : LOOK;
      const next = miss(axis === 0 ? [way[0] + by, way[1]] : [way[0], way[1] + by]);
      yield;
      slope.push([(next[0] - m[0]) / by, (next[1] - m[1]) / by]);
    }
    const [a, b] = slope as [Way, Way];
    const aa = a[0] * a[0] + a[1] * a[1] + price ** 2;
    const bb = b[0] * b[0] + b[1] * b[1] + price ** 2;
    const ab = a[0] * b[0] + a[1] * b[1];
    const am = a[0] * m[0] + a[1] * m[1] + price ** 2 * way[0];
    const bm = b[0] * m[0] + b[1] * m[1] + price ** 2 * way[1];
    let better = false;
    let settled = false;
    for (let tries = 0; tries < 5 && !better; tries++) {
      const extra = damp * (aa + bb) + 1e-9;
      const det = (aa + extra) * (bb + extra) - ab * ab;
      const next = inside([
        way[0] - ((bb + extra) * am - ab * bm) / det,
        way[1] - ((aa + extra) * bm - ab * am) / det,
      ]);
      // so little is left to change that it does not show
      settled = Math.hypot(next[0] - way[0], next[1] - way[1]) < 0.05;
      if (settled) break;
      const there = miss(next);
      yield;
      const now = cost(next, there);
      if (now < paid - 0.01) {
        [way, m, paid] = [next, there, now];
        damp /= 5;
        better = true;
      } else damp = Math.max(damp, 0.002) * 6;
    }
    if (settled || !better) break;
  }
  return { way, off: Math.hypot(...m) };
}

const wayOf = ({ own }: Pull, free: Free, t: ThrowInput): Way =>
  AXES[free].map((axis) => (t[axis] - own[axis]) / STEP[axis]) as unknown as Way;

/** where else to begin, in steps from the own throw, when the way from the last answer ends too early */
const ELSEWHERE: Record<Free, readonly Way[]> = {
  angles: [-4, 0, 5, 10].flatMap((a) => [-8, -3, 3, 9].map((b): Way => [a, b])),
  power: [-10, -3, 4].flatMap((b) => [-5, 0, 5].map((a): Way => [a, b])),
};

/** A change this large, in typical steps, is another kind of shot, and there may be a throw with less for the spot. */
export const LARGE = 5;

/** Another kind of throw has to need this much less to be taken. */
const CLEARLY = 2 / 3;

/** One typed step to each side: near a trunk or the top of a hill the rounded throw can land somewhere else. */
const BESIDE: readonly Way[] = [-0.1, 0, 0.1].flatMap((a) => [-0.1, 0, 0.1].map((b): Way => [a, b]));
/** so many of the throws that were found are flown exactly */
const LOOKED_AT = 4;

/**
 * The throw that lands nearest to the spot. `last` is the answer of the spot before: from there the line does not jump
 * while it is pulled. Only when that way ends too early it looks elsewhere, and takes what is clearly nearer. `quick`:
 * for while the finger moves, up to a metre beside it.
 */
export function* pullTo(
  q: Pull,
  free: Free,
  to: Spot,
  last: ThrowInput = q.own,
  quick = false,
): Generator<undefined, Pulled> {
  const size = (w: Way) => Math.hypot(...w);
  const landed = (way: Way): Pulled => {
    const t = thrown(q, free, way, true);
    const lands = landsAt(q, t);
    return {
      throw: t,
      lands,
      off: Math.hypot(lands.x - to.x, lands.y - to.y),
      steps: size(wayOf(q, free, t)),
    };
  };
  const from = wayOf(q, free, last);
  const first = yield* search(q, free, to, from);
  if (quick) return landed(first.way);
  /** flown exactly, and rounded as it is shown */
  function* exactly(near: Way): Generator<undefined, Pulled> {
    let { way, off } = yield* search(q, free, to, near, false);
    // just out of reach: then the spot is worth any change
    if (off > THERE) ({ way, off } = yield* search(q, free, to, way, false, 0));
    let best = landed(way);
    for (const [a, b] of BESIDE) {
      if (best.off <= THERE) break;
      const [i, j] = AXES[free];
      const beside = landed(
        within([limits(i, q.own), limits(j, q.own)], [way[0] + a / STEP[i], way[1] + b / STEP[j]]),
      );
      yield;
      if (beside.off < best.off) best = beside;
    }
    return best;
  }
  let best = yield* exactly(first.way);
  // the line that was pulled here stays when it is let go, also where another throw would need less
  if (best.off <= THERE && first.off <= THERE && size(from) > 0) return best;
  if (best.off <= THERE / 2 && best.steps <= LARGE) return best;
  const found = [first];
  for (const other of [[0, 0] as Way, ...ELSEWHERE[free]]) found.push(yield* search(q, free, to, other));
  // what gets there with the least change, then what comes nearest
  const rank = (f: { way: Way; off: number }) => (f.off <= THERE ? size(f.way) / 1e3 : f.off);
  found.sort((a, b) => rank(a) - rank(b));
  const seen: Way[] = [first.way];
  for (const { way } of found) {
    if (seen.length > LOOKED_AT) break;
    if (seen.some((w) => Math.hypot(w[0] - way[0], w[1] - way[1]) < 0.5)) continue;
    seen.push(way);
    const other = yield* exactly(way);
    if (
      best.off <= THERE && other.off <= THERE
        ? other.steps < best.steps * CLEARLY
        : other.off < best.off - THERE / 2
    )
      best = other;
  }
  return best;
}

/** All at once, for tests and scripts. */
export function pulled(
  q: Pull,
  free: Free,
  to: Spot,
  last?: ThrowInput,
  quick?: boolean,
): Pulled & { flights: number } {
  const flying = pullTo(q, free, to, last, quick);
  for (let flights = 1; ; flights++) {
    const { done, value } = flying.next();
    if (done) return { ...value, flights };
  }
}

/** What a worker is asked. */
export interface PullJob {
  q: Pull;
  free: Free;
  to: Spot;
  last: ThrowInput;
  quick: boolean;
  /** comes back with the answer: one that was on its way already must not pass for the next one */
  id: number;
}
export type PullAnswer = Pulled & { id: number };
/** Works on the newest question only, `many` flights at a time. In a worker, or in the page between two pictures. */
export function answerer(give: (found: PullAnswer) => void, many: number): (job: PullJob | null) => void {
  let timer: ReturnType<typeof setTimeout>;
  return (job) => {
    clearTimeout(timer);
    if (!job) return;
    const flying = pullTo(job.q, job.free, job.to, job.last, job.quick);
    const go = () => {
      for (let i = 0; i < many; i++) {
        const { done, value } = flying.next();
        if (done) return give({ ...value, id: job.id });
      }
      timer = setTimeout(go);
    };
    timer = setTimeout(go);
  };
}
