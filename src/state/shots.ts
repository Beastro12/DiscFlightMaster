import {
  type AirInput,
  basketSpot,
  type Disc,
  type Flight,
  type GroundInput,
  random,
  type SimOptions,
  simulate,
  type ThrowInput,
} from "../physics";
import { type PerKey, QUARTILE, TYPICAL_STEP, WORK_KEYS } from "./advice";
import { lineOf, type Miss, missOf, type Line as Path, type Spot, seenFrom } from "./lines";
import { mandoBy } from "./place";
import { blown } from "./range";

/**
 * "Same spot, other shot." For a disc and a player: the ways to bring the disc to rest at the basket, one of each kind
 * of line, and how often each of them ends near it when it is thrown the way this player throws. At most with full
 * power. Pure calculation, no screen, no stored values.
 */
export const KINDS = ["hyzer", "straight", "turnover", "flex"] as const;
export type Kind = (typeof KINDS)[number];

/** How much each input varies from throw to throw, one standard deviation. */
export type Spread = PerKey & { aimDeg: number };
/**
 * From the steps in advice.ts: measured drives of one experienced player. For the direction no numbers were found, so
 * it is taken to vary as much as the launch: both are the same slip of the arm, one up and one sideways (INF).
 */
export const TYPICAL_SPREAD: Spread = {
  ...(Object.fromEntries(WORK_KEYS.map((k) => [k, TYPICAL_STEP[k] / QUARTILE])) as PerKey),
  aimDeg: TYPICAL_STEP.launchDeg / QUARTILE,
};

export interface Shot {
  kind: Kind;
  /** the throw as it has to leave the hand */
  throw: ThrowInput;
  /** share of full speed */
  power: number;
  /** metres from the basket at rest, for the throw exactly as planned */
  away: number;
  /** share of throws that come to rest within CIRCLE of the basket */
  chance: number;
  /** half of the throws end closer than this, metres. Infinite when more than half go past the mando on the wrong side */
  middle: number;
  /** share of throws that hit a trunk */
  trees: number;
  /** share of the disc's versions that bring the throw as planned near the basket */
  holds: number;
  /** where the worst throws end */
  misses: Miss[];
  /** the way through the air */
  path: Path;
}
/** metres: the putting circle */
export const CIRCLE = 10;

export interface Situation {
  disc: Disc;
  /** the throw of this player at full power. Launch, hyzer and aim are searched, speed and spin may be less */
  throw: ThrowInput;
  air: AirInput;
  ground: GroundInput;
  spread: Spread;
}

const DEG = Math.PI / 180;
/** coarser than the drawn flight, see range.ts */
export const ROUGH = { dt: 3e-3, sampleEvery: 40 } as const;
/** nobody throws a driver at less than half of their speed and still controls it */
const SOFTEST = 0.5;
/** share of the way through the air. What slides or rolls farther is luck, and no shot anyone plans */
export const FLOWN = 0.7;
/** distance grows with about this power of the speed, for the next guess only */
const GROWS = 1.7;

/** +1 when the disc fades to the left of the thrower: right-hand backhand and left-hand forehand */
const fades = (t: ThrowInput): 1 | -1 => ((t.hand === "right") === (t.throwType === "backhand") ? 1 : -1);

/**
 * What a player would call this line, from the path and not from the release: a throw let go with hyzer that flips up and
 * drifts to the other side is a turnover. All sides are seen from the direction of the release, as a share of the carry.
 */
export function kindOf({ samples, landIndex, summary }: Flight, t: ThrowInput): Kind {
  const way = fades(t);
  const aim = -t.aimDeg * DEG;
  const [c, s] = [Math.cos(aim), Math.sin(aim)];
  let turned = 0;
  let end = 0;
  for (let i = 0; i <= landIndex; i++) {
    const { x, y } = samples[i]!;
    end = (way * (y * c - x * s)) / summary.carryM;
    turned = Math.max(turned, -end);
  }
  const back = end + turned;
  if (turned < 0.03) return end > 0.07 ? "hyzer" : "straight";
  if (turned < 0.06 && Math.abs(end) < 0.06) return "straight";
  return back > 0.35 * turned ? "flex" : "turnover";
}

interface Line extends Pick<Shot, "throw" | "power" | "kind" | "away" | "path"> {
  /** flies most of the way, see FLOWN */
  flown: boolean;
  /** on the right side of the mando */
  round: boolean;
}
const worthOf = (l: Pick<Line, "flown" | "round">): number => 2 * Number(l.round) + Number(l.flown);

export const passes = (ground: GroundInput, flight: Flight): boolean => (mandoBy(ground, flight) ?? 1) > 0;

/** to a tenth, and the same to the left as to the right */
export const tenth = (deg: number): number => (Math.sign(deg) * Math.round(10 * Math.abs(deg))) / 10 + 0;

/** Aim and power that bring this launch and hyzer to rest at the basket, as near as four tries get. */
function solve({ disc, throw: full, air, ground }: Situation, launchDeg: number, hyzerDeg: number): Line {
  const [bx, by] = basketSpot(ground);
  const far = Math.hypot(bx, by);
  const line = -Math.atan2(by, bx) / DEG;
  let power = 1;
  let aimDeg = line;
  let best: Line | null = null;
  for (let i = 0; i < 4; i++) {
    const t: ThrowInput = {
      ...full,
      launchDeg,
      hyzerDeg,
      aimDeg: tenth(aimDeg),
      speedMs: full.speedMs * power,
      spinRpm: full.spinRpm * power,
    };
    const flight = simulate(t, disc, air, { ...ROUGH, ground });
    const { x, y } = flight.samples[flight.samples.length - 1]!;
    const away = Math.hypot(x - bx, y - by);
    const flown = flight.summary.carryM >= FLOWN * flight.summary.totalM;
    const now: Line = {
      throw: t,
      power,
      kind: kindOf(flight, t),
      path: lineOf(flight, t, ground),
      away,
      flown,
      round: passes(ground, flight),
    };
    const more = best ? worthOf(now) - worthOf(best) : 1;
    if (!best || more > 0 || (more === 0 && away < best.away)) best = now;
    if (away < 1.5) break;
    const off = line + Math.atan2(y, x) / DEG;
    aimDeg = Math.min(line + 50, Math.max(line - 50, aimDeg + off));
    power = Math.min(1, Math.max(SOFTEST, power * (far / Math.max(5, Math.hypot(x, y))) ** (1 / GROWS)));
  }
  return best!;
}

const THROWS = 40;
/** for a second look at the shots that are shown, with other throws: the best of many is partly the luckiest one */
const AGAIN = 100;
export type Slip = { version: number; along: number; across: number } & Record<keyof Spread, number>;
/** The same forty throws every time, so that two shots are compared with the same luck. */
function slipsOf(count: number, seed: number): Slip[] {
  const rnd = random(seed);
  const normal = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
  return Array.from({ length: count / 2 }, () => ({
    version: rnd(),
    along: normal(),
    across: normal(),
    aimDeg: normal(),
    ...(Object.fromEntries(WORK_KEYS.map((k) => [k, normal()])) as PerKey),
  })).flatMap((s) => [
    s,
    // each slip also the other way round, so that they cancel out
    Object.fromEntries(
      Object.entries(s).map(([k, v]) => [k, k === "version" ? (v + 0.5) % 1 : -v]),
    ) as unknown as Slip,
  ]);
}
export const SLIPS = slipsOf(THROWS, 2027);
export const FRESH = slipsOf(AGAIN, 7);

/** One throw the way this player throws: everything a little off, the disc and the gust not exactly known. */
export function slipped(
  { disc, air, ground, spread }: Situation,
  planned: ThrowInput,
  power: number,
  slip: Slip,
  options: SimOptions = ROUGH,
) {
  const t = { ...planned };
  // a left-hander has the same luck in the mirror, so that both get the same answer
  const way = planned.hand === "left" ? -1 : 1;
  for (const key of [...WORK_KEYS, "aimDeg"] as const)
    t[key] +=
      slip[key] * spread[key] * (key === "speedMs" || key === "spinRpm" ? power : key === "aimDeg" ? way : 1);
  t.wobbleDeg = Math.abs(t.wobbleDeg);
  const all = [disc, ...disc.versions.map((v) => ({ ...disc, ...v }))];
  const one = all[Math.floor(slip.version * all.length)]!;
  return simulate(t, one, blown(air, slip.along, way * slip.across), { ...options, ground });
}

interface Judged {
  aways: number[];
  spots: Spot[];
  trees: number;
}
function judge(q: Situation, line: Pick<Shot, "throw" | "power">, slips: readonly Slip[]): Judged {
  const [bx, by] = basketSpot(q.ground);
  let trees = 0;
  const spots: Spot[] = [];
  const aways = slips.map((slip) => {
    const flight = slipped(q, line.throw, line.power, slip);
    const { samples, trees: hits } = flight;
    if (hits.some((h) => h.part === "trunk")) trees++;
    spots.push(seenFrom(q.ground, samples[samples.length - 1]!));
    // wherever it lies: that throw did not work
    if (!passes(q.ground, flight)) return Number.POSITIVE_INFINITY;
    const { x, y } = samples[samples.length - 1]!;
    return Math.hypot(x - bx, y - by);
  });
  return { aways, spots, trees: trees / slips.length };
}
/** How often in the circle, and how close half of them end. */
function summed({ aways, spots, trees }: Judged): Pick<Shot, "chance" | "middle" | "trees" | "misses"> {
  const sorted = [...aways].sort((a, b) => a - b);
  const half = sorted.length / 2;
  return {
    chance: aways.filter((a) => a <= CIRCLE).length / aways.length,
    middle: (sorted[half - 1]! + sorted[half]!) / 2,
    trees,
    misses: missOf(spots),
  };
}
/** What is left to do, as a share: 1 at the basket, a half at the edge of the circle. Smooth, so that few throws tell */
const worth = (aways: readonly number[]): number =>
  aways.reduce((s, a) => s + 1 / (1 + (a / CIRCLE) ** 2), 0) / aways.length;

/** launch above the slope and hyzer that are tried, degrees */
export const LAUNCH = [-1, 3, 7, 11, 16] as const;
export const HYZER = [-24, -16, -9, -3, 3, 9, 16, 25, 35] as const;
/**
 * Of each kind, every line that comes near is thrown a few times, and the best of them often. Against 400 throws of each
 * line, over 140 cases, the pick is 0.7 of 100 worse than the best one on average, and 11 at worst. Only four lines, each
 * eight times, lost 2.2 on average and 22 at worst.
 */
const FEW = { throws: 8, best: 2 } as const;

/** The best shot of each kind, best first. Yields between the flights, so that a screen can be drawn. */
export function* findShots(q: Situation): Generator<undefined, Shot[]> {
  const slope = Math.atan(q.ground.uphillPct / 100) / DEG;
  const all: Line[] = [];
  for (const up of LAUNCH)
    for (const hyzer of HYZER) {
      all.push(solve(q, Math.round(slope + up), hyzer));
      yield undefined;
    }
  // past the mando on the wrong side never does
  const round = all.filter((l) => l.round);
  // on ice nothing stops soon, there the sliding ones have to do
  const flown = round.filter((l) => l.flown);
  const lines = flown.length ? flown : round;
  const shots: Shot[] = [];
  for (const kind of KINDS) {
    const nearest = lines.filter((l) => l.kind === kind).sort((a, b) => a.away - b.away);
    if (!nearest.length) continue;
    // all that come near are as good as each other so far
    const tried = [];
    for (const l of nearest.filter((l) => l.away < nearest[0]!.away + 4)) {
      tried.push({ l, score: worth(judge(q, l, SLIPS.slice(0, FEW.throws)).aways) });
      yield undefined;
    }
    const last = [];
    for (const { l } of tried.sort((a, b) => b.score - a.score).slice(0, FEW.best)) {
      const judged = judge(q, l, SLIPS);
      last.push({ l, judged, score: worth(judged.aways) });
      yield undefined;
    }
    const { l, judged } = last.reduce((a, b) => (b.score > a.score ? b : a));
    // how well it holds is worked out for the shots that are shown
    shots.push({ ...l, ...summed(judged), holds: 1 });
  }
  return shots.sort(better);
}
/**
 * The same shot for the flight as it is drawn: that one is calculated in finer steps, and after a skip a small difference
 * grows to metres. So the last bit of aim and power is set on it.
 */
export function steady({ disc, air, ground, throw: full }: Situation, shot: ThrowInput): ThrowInput {
  const [bx, by] = basketSpot(ground);
  let best = shot;
  let nearest = Number.POSITIVE_INFINITY;
  const way = shot.hand === "left" ? -1 : 1;
  for (const turn of [0, -0.7, 0.7, -1.4, 1.4])
    for (const k of [1, 0.985, 1.015, 0.97, 1.03]) {
      const t = {
        ...shot,
        aimDeg: tenth(shot.aimDeg + way * turn),
        speedMs: Math.min(full.speedMs, shot.speedMs * k),
        spinRpm: Math.round(Math.min(full.spinRpm, shot.spinRpm * k)),
      };
      const flight = simulate(t, disc, air, { ground });
      const { x, y } = flight.samples[flight.samples.length - 1]!;
      const away = passes(ground, flight) ? Math.hypot(x - bx, y - by) : Number.POSITIVE_INFINITY;
      // a little nearer is not worth another throw
      if (away < nearest - 0.5) [best, nearest] = [t, away];
      if (nearest < 1) return best;
    }
  return best;
}

/** One shot thrown exactly as it stands, with fresh luck: how good is it in this place? */
export function lookAgain(q: Situation, shot: Shot): Shot {
  const flight = simulate(shot.throw, q.disc, q.air, { ground: q.ground });
  const [bx, by] = basketSpot(q.ground);
  const { x, y } = flight.samples[flight.samples.length - 1]!;
  // rougher than the drawn flight, and a version goes a little shorter or farther: hence half as much again
  const holding = q.disc.versions.filter((v) => {
    const other = simulate(shot.throw, { ...q.disc, ...v }, q.air, { ...ROUGH, ground: q.ground });
    const at = other.samples[other.samples.length - 1]!;
    return passes(q.ground, other) && Math.hypot(at.x - bx, at.y - by) <= 1.5 * CIRCLE;
  }).length;
  return {
    ...shot,
    holds: q.disc.versions.length ? holding / q.disc.versions.length : 1,
    path: lineOf(flight, shot.throw, q.ground),
    kind: kindOf(flight, shot.throw),
    away: Math.hypot(x - bx, y - by),
    ...summed(judge(q, shot, FRESH)),
  };
}
/** The same for a shot that was just found, after the last bit of aim and power. This is what the list shows. */
export const finished = (q: Situation, shot: Shot): Shot => ({
  ...lookAgain(q, { ...shot, throw: steady(q, shot.throw) }),
  // a name that changes between two looks would only confuse
  kind: shot.kind,
});

/** More often in the circle first. Equal: closer in the middle. */
export const better = (a: Shot, b: Shot): number => b.chance - a.chance || a.middle - b.middle;

/** All at once, for a button and for scripts. */
export function shotsAt(q: Situation): Shot[] {
  const search = findShots(q);
  for (;;) {
    const { done, value } = search.next();
    if (done) return value;
  }
}
