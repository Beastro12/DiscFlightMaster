import { basketSpot, type Flight, type SimOptions, simulate, type ThrowInput } from "../physics";
import { type Line, lineOf } from "./lines";
import {
  FLOWN,
  FRESH,
  HYZER,
  KINDS,
  type Kind,
  kindOf,
  LAUNCH,
  passes,
  ROUGH,
  type Situation,
  SLIPS,
  type Slip,
  slipped,
  tenth,
} from "./shots";

/**
 * "My farthest line." For a disc and a player: the launch, hyzer and aim with which the disc comes to rest farthest from
 * the tee, straight down the line. Not the one perfect throw counts but the middle one of many, thrown the way this
 * player throws: a line that only works when everything is exact is not the farthest line of anybody. Full power. Pure
 * calculation, no screen, no stored values.
 */
export interface Far {
  throw: ThrowInput;
  kind: Kind;
  path: Line;
  /** metres down the line at rest, the middle one of this player's throws */
  middle: number;
  /** half of the throws end between these two */
  low: number;
  high: number;
  /** the throw exactly as planned: metres down the line at rest */
  planned: number;
  /** share of throws that hit a trunk */
  trees: number;
}

const DEG = Math.PI / 180;
/** The line the throw should end on, degrees: to the basket when there is one, otherwise straight ahead. Right is positive */
export function lineTo({ ground }: Pick<Situation, "ground">): number {
  if (ground.basketM === 0) return 0;
  const [x, y] = basketSpot(ground);
  return -Math.atan2(y, x) / DEG + 0;
}
/** how far down that line a flight comes to rest */
function along({ samples }: Flight, line: number): number {
  const { x, y } = samples[samples.length - 1]!;
  return x * Math.cos(line * DEG) - y * Math.sin(line * DEG);
}

/** What rolls on for longer than this is no line anybody plans, see FLOWN, so it is not followed any farther */
const SHORT = { ...ROUGH, mostGround: 1 / FLOWN - 1 + 0.02 } as const;

interface Try {
  throw: ThrowInput;
  flight: Flight;
  metres: number;
  flown: boolean;
  round: boolean;
}
const worth = (t: Try): number => 2 * Number(t.round) + Number(t.flown);
const ahead = (a: Try, b: Try): number => worth(b) - worth(a) || b.metres - a.metres;

/** No wind, no slope, no trees: then a throw aimed elsewhere is the same throw, only turned. */
const even = ({ air, ground: g }: Situation): boolean =>
  air.windMs === 0 && [g.uphillPct, g.sidePct, g.hillM, g.gapM, g.mandoM].every((v) => v === 0);

/** This launch and hyzer, aimed so that it ends on the line, as near as three throws get. */
function aimed(q: Situation, launchDeg: number, hyzerDeg: number, line: number, from = line, times = 3): Try {
  let aimDeg = from;
  let best: Try | null = null;
  for (let i = 0; i < times; i++) {
    const t: ThrowInput = { ...q.throw, launchDeg, hyzerDeg, aimDeg: tenth(aimDeg) };
    const flight = simulate(t, q.disc, q.air, { ...SHORT, ground: q.ground });
    const { x, y } = flight.samples[flight.samples.length - 1]!;
    const off = line + Math.atan2(y, x) / DEG;
    const turned = even(q);
    if (turned) t.aimDeg = tenth(aimDeg + off);
    const now: Try = {
      throw: t,
      flight,
      metres: turned ? Math.hypot(x, y) : along(flight, line),
      flown: flight.summary.carryM >= FLOWN * flight.summary.totalM,
      round: passes(q.ground, flight),
    };
    if (!best || ahead(now, best) < 0) best = now;
    if (turned || Math.abs(off) < 1) break;
    aimDeg = Math.min(line + 50, Math.max(line - 50, aimDeg + off));
  }
  return best!;
}

const LIMIT = { launchDeg: [-10, 30], hyzerDeg: [-30, 45] } as const;
const FEW = 14;
const AROUND = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;
/** From here to the best launch and hyzer near by, to half a degree of launch and one of hyzer. */
function* climb(q: Situation, from: Try, line: number): Generator<undefined, Try> {
  let at = from;
  for (let step = 2; step >= 0.5; ) {
    let next = at;
    for (const [i, j] of AROUND) {
      const launchDeg = at.throw.launchDeg + i * step;
      const hyzerDeg = at.throw.hyzerDeg + 2 * j * step;
      if (launchDeg < LIMIT.launchDeg[0] || launchDeg > LIMIT.launchDeg[1]) continue;
      if (hyzerDeg < LIMIT.hyzerDeg[0] || hyzerDeg > LIMIT.hyzerDeg[1]) continue;
      const there = aimed(q, launchDeg, hyzerDeg, line, at.throw.aimDeg);
      if (ahead(there, next) < 0) next = there;
      yield undefined;
    }
    if (next === at) step /= 2;
    else at = next;
  }
  return at;
}

const share = (sorted: readonly number[], p: number): number => {
  const at = p * (sorted.length - 1);
  const [low, high] = [sorted[Math.floor(at)]!, sorted[Math.ceil(at)]!];
  return low + (high - low) * (at - Math.floor(at));
};
function thrown(
  q: Situation,
  t: ThrowInput,
  line: number,
  slips: readonly Slip[],
  options: SimOptions = ROUGH,
) {
  let trees = 0;
  const metres = slips
    .map((slip) => {
      const flight = slipped(q, t, 1, slip, options);
      if (flight.trees.some((h) => h.part === "trunk")) trees++;
      // past the mando on the wrong side it does not count
      return passes(q.ground, flight) ? along(flight, line) : 0;
    })
    .sort((a, b) => a - b);
  return {
    middle: share(metres, 0.5),
    low: share(metres, 0.25),
    high: share(metres, 0.75),
    trees: trees / slips.length,
  };
}

/** What the climb after the first look has never won, metres. What is farther behind than this cannot catch up */
const HOPE = 10;
/**
 * The farthest line of this disc, or null when none gets anywhere, or not as far as `beat`, which others have reached
 * already. Yields between the flights.
 */
export function* findFarthest(q: Situation, beat = 0): Generator<undefined, Far | null> {
  const line = lineTo(q);
  const slope = Math.atan(q.ground.uphillPct / 100) / DEG;
  const all: Try[] = [];
  for (const up of LAUNCH)
    for (const hyzer of HYZER) {
      all.push(aimed(q, Math.round(slope + up), hyzer, line, line, 2));
      yield undefined;
    }
  const round = all.filter((t) => t.round);
  const flown = round.filter((t) => t.flown);
  const lines = (flown.length ? flown : round).sort(ahead);
  if (!lines.length || lines[0]!.metres + HOPE < beat) return null;
  // the farthest of each kind, because the farthest on paper is often one that forgives nothing
  const starts = KINDS.flatMap((kind) => lines.find((l) => kindOf(l.flight, l.throw) === kind) ?? []);
  let best: { t: ThrowInput; first: number; middle: number } | null = null;
  const judge = (t: ThrowInput) => {
    // a third of the throws tell already when it is hopeless
    const first = thrown(q, t, line, SLIPS.slice(0, FEW), SHORT).middle;
    if (best && first < best.first - 3) return;
    const { middle } = thrown(q, t, line, SLIPS, SHORT);
    if (!best || middle > best.middle) best = { t, first, middle };
  };
  const tops: Try[] = [];
  for (const start of starts.sort(ahead).slice(0, 3)) tops.push(yield* climb(q, start, line));
  for (const top of tops) {
    judge(top.throw);
    yield undefined;
  }
  if (!best) return null;
  // a little lower or with a little more hyzer may forgive more than the top itself
  for (let moved = true; moved; ) {
    const { t } = best as { t: ThrowInput };
    for (const [i, j] of AROUND) {
      const launchDeg = t.launchDeg + 1.5 * i;
      const hyzerDeg = t.hyzerDeg + 4 * j;
      if (launchDeg > LIMIT.launchDeg[1] || hyzerDeg > LIMIT.hyzerDeg[1] || hyzerDeg < LIMIT.hyzerDeg[0])
        continue;
      judge(aimed(q, launchDeg, hyzerDeg, line, t.aimDeg).throw);
      yield undefined;
    }
    moved = (best as { t: ThrowInput }).t !== t;
  }
  const { t } = best as { t: ThrowInput };
  // with other throws than the ones it was chosen by: the best of many is partly the luckiest one
  const flight = simulate(t, q.disc, q.air, { ground: q.ground });
  return {
    throw: t,
    kind: kindOf(flight, t),
    path: lineOf(flight, t, q.ground),
    planned: along(flight, line),
    ...thrown(q, t, line, FRESH),
  };
}
