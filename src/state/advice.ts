import {
  type AirInput,
  basketSpot,
  type Disc,
  type GroundInput,
  LEVEL,
  simulate,
  type ThrowInput,
} from "../physics";

/**
 * "I throw like this. Which one thing should I work on, and what will it do to my shots?"
 *
 * Every step is flown on the disc and on its versions: other settings that follow the same measured flights. What they
 * agree on is known, what they disagree on is shown as a range. Pure calculation, no screen, no stored values.
 */
export type Goal = "farther" | "straighter" | "even";

export const WORK_KEYS = ["speedMs", "spinRpm", "noseDeg", "launchDeg", "hyzerDeg", "wobbleDeg"] as const;
export type WorkKey = (typeof WORK_KEYS)[number];
export type PerKey = Record<WorkKey, number>;

/**
 * What a player reaches in one of four throws, counted from their middle throw. From how much 81 backhand drives of one
 * experienced player varied within a session (P), rounded: standard deviations 2.3 km/h, 35 rpm, 1.4 and 1.3 degrees of
 * nose and launch, 3 of hyzer, 1.2 of wobble. No source was found for how hard each step is to learn.
 */
export const TYPICAL_STEP: PerKey = {
  speedMs: 1.5 / 3.6,
  spinRpm: 25,
  noseDeg: 1,
  launchDeg: 1,
  hyzerDeg: 2,
  wobbleDeg: 1,
};
/** One of four throws is 0.674 standard deviations above the middle of a normal distribution. */
export const QUARTILE = 0.674;

/** These two are set by aiming the throw, not by training a body: the other steps are also flown with them adjusted. */
const ANGLES: readonly WorkKey[] = ["launchDeg", "hyzerDeg"];
/** Both ways are tried. More speed, more spin and less wobble are what players train. */
const BOTH_WAYS: readonly WorkKey[] = ["noseDeg", "launchDeg", "hyzerDeg"];
/**
 * The model shows less than players see of what a wobble costs, see docs/CALCULATIONS.md. So it is never ranked.
 */
const UNKNOWN: readonly WorkKey[] = ["wobbleDeg"];

export interface Effect {
  key: WorkKey;
  /** the step, with its sign */
  by: number;
  /** the values of the throw that change */
  patch: Partial<ThrowInput>;
  /** metres gained by changing only this. The disc first, then its versions */
  alone: number[];
  /** the same when launch and hyzer are best for both the throw before and after. null where that says nothing */
  tuned: number[] | null;
  /** false: the model cannot tell */
  known: boolean;
}

export interface Landing {
  /** ahead and left of the tee, along the target line, metres */
  x: number;
  y: number;
}
export interface Advice {
  goal: Goal;
  effects: Effect[];
  /** farther: launch and hyzer that carry farthest without ending on the turn side, and that carry */
  best: { launchDeg: number; hyzerDeg: number; carryM: number; gain: number[] } | null;
  /** straighter: aim that makes this throw land on the line, degrees. null with wind */
  aimDeg: number | null;
  /** more even: where throws land with this spread, and how far from their middle on average */
  cloud: Landing[];
  scatterM: number;
  /** versions flown so far, and all there are */
  done: number;
  of: number;
}

export interface Question {
  goal: Goal;
  throw: ThrowInput;
  air: AirInput;
  ground: GroundInput;
  /** size of a step for each input, positive */
  step: PerKey;
}

/** coarser than the drawn flight: 0.2 m off in carry and 0.5 m to the side at most, and the same for both throws compared */
const DT = 3e-3;

type Conditions = Pick<Question, "air" | "ground">;
function land(disc: Disc, t: ThrowInput, { air, ground }: Conditions): Landing & { carry: number } {
  const o = { ground, skip: false, dt: DT, sampleEvery: 1000 };
  const { samples, landIndex, summary } = simulate(t, disc, air, o);
  const { x, y } = samples[landIndex]!;
  return { x, y, carry: summary.carryM };
}

/** All discs that count: the disc as set, then its versions. */
const discsOf = (disc: Disc): Disc[] => [disc, ...disc.versions.map((v) => ({ ...disc, ...v }))];

interface Angles {
  launchDeg: number;
  hyzerDeg: number;
}
const LIMIT = { launchDeg: [-10, 30], hyzerDeg: [-25, 45] } as const;

/**
 * Farthest carry over launch and hyzer. A throw that ends on the turn side does not count as better: one that turns over
 * goes far on paper, and a small slip more puts it into the ground.
 */
export function farthest(
  disc: Disc,
  t: ThrowInput,
  { air, ground = LEVEL }: { air: AirInput; ground?: GroundInput },
  from: Angles = t,
  first = 4,
): Angles & { carry: number } {
  const fade = (t.hand === "right") === (t.throwType === "backhand") ? 1 : -1;
  const aim = (t.aimDeg * Math.PI) / 180;
  const seen = new Map<string, { score: number; carry: number }>();
  const score = (a: Angles) => {
    const key = `${a.launchDeg} ${a.hyzerDeg}`;
    let s = seen.get(key);
    if (!s) {
      const { x, y, carry } = land(disc, { ...t, ...a }, { air, ground });
      const side = fade * (x * Math.sin(aim) + y * Math.cos(aim));
      s = { score: carry - 3 * Math.max(0, -side), carry };
      seen.set(key, s);
    }
    return s;
  };
  let at: Angles = { launchDeg: from.launchDeg, hyzerDeg: from.hyzerDeg };
  for (let step = first; step >= 0.5; ) {
    let next = at;
    for (const [i, j] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, 1],
      [-1, -1],
      [1, -1],
      [-1, 1],
    ] as const) {
      const launchDeg = at.launchDeg + i * step;
      const hyzerDeg = at.hyzerDeg + 2 * j * step;
      if (launchDeg < LIMIT.launchDeg[0] || launchDeg > LIMIT.launchDeg[1]) continue;
      if (hyzerDeg < LIMIT.hyzerDeg[0] || hyzerDeg > LIMIT.hyzerDeg[1]) continue;
      if (score({ launchDeg, hyzerDeg }).score > score(next).score) next = { launchDeg, hyzerDeg };
    }
    if (next === at) step /= 2;
    else at = next;
  }
  return { ...at, carry: score(at).carry };
}

/**
 * The same throw, thrown for this place: launch and hyzer that carry farthest here. A throw can have more than one good
 * pair, a low one and a high one, so the search starts from several and the farthest one counts.
 */
export function thrownFor(
  disc: Disc,
  t: ThrowInput,
  air: AirInput,
  ground: GroundInput,
): Angles & { carry: number } {
  const half = (v: number) => Math.round(2 * v) / 2;
  const slope = half((Math.atan(ground.uphillPct / 100) * 180) / Math.PI);
  const starts: Angles[] = [
    { launchDeg: half(t.launchDeg), hyzerDeg: half(t.hyzerDeg) },
    { launchDeg: slope + 5, hyzerDeg: 6 },
    { launchDeg: slope + 12, hyzerDeg: 0 },
  ];
  // what ends on the turn side was pushed back by the search already, so the carry alone decides here
  return starts
    .map((from) => farthest(disc, t, { air, ground }, from))
    .reduce((a, b) => (b.carry > a.carry ? b : a));
}

/** launch above the slope and hyzer that are tried first, degrees: trees leave gaps that a search downhill would miss */
const TRIES = { launch: [-1, 2, 5, 8, 11, 15], hyzer: [-2, 5, 12, 20, 32] } as const;
/** metres a throw that hits a trunk counts as farther away: it came there by luck */
const TRUNK = 8;

/**
 * The same throw at the basket: aim, launch and hyzer that come down nearest to it. For every pair of launch and hyzer
 * the aim is corrected once by what the first try missed, so the curve of the disc is thrown around.
 */
export function atBasket(
  disc: Disc,
  t: ThrowInput,
  air: AirInput,
  ground: GroundInput,
): Angles & { aimDeg: number } {
  const DEG = Math.PI / 180;
  const [bx, by] = basketSpot(ground);
  const line = -Math.atan2(by, bx) / DEG;
  const slope = Math.round(Math.atan(ground.uphillPct / 100) / DEG);
  const o = { ground, skip: false, dt: DT, sampleEvery: 1000 };
  const fly = (a: Angles & { aimDeg: number }, d = disc) => {
    const { samples, landIndex, trees } = simulate({ ...t, ...a }, d, air, o);
    const { x, y } = samples[landIndex]!;
    const luck = trees.some((h) => h.part === "trunk") ? TRUNK : 0;
    return { ...a, away: Math.hypot(x - bx, y - by) + luck, missed: line + Math.atan2(y, x) / DEG };
  };
  const seen = new Map<string, ReturnType<typeof fly>>();
  const best = (a: Angles, aimDeg: number) => {
    const key = `${a.launchDeg} ${a.hyzerDeg}`;
    let s = seen.get(key);
    if (!s) {
      s = fly({ ...a, aimDeg });
      if (Math.abs(s.missed) > 0.1) {
        const turned = Math.min(line + 45, Math.max(line - 45, aimDeg + s.missed));
        const again = fly({ ...a, aimDeg: Math.round(10 * turned) / 10 });
        if (again.away < s.away) s = again;
      }
      seen.set(key, s);
    }
    return s;
  };
  const first = TRIES.launch.flatMap((up) =>
    TRIES.hyzer.map((hyzerDeg) => best({ launchDeg: slope + up, hyzerDeg }, line)),
  );
  first.push(best({ launchDeg: Math.round(t.launchDeg), hyzerDeg: Math.round(t.hyzerDeg) }, line));
  first.sort((a, b) => a.away - b.away);
  const found = first.slice(0, 4).map((start) => {
    let at = start;
    for (let step = 2; step >= 0.5; ) {
      let next = at;
      for (const [i, j] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const a = { launchDeg: at.launchDeg + i * step, hyzerDeg: at.hyzerDeg + 2 * j * step };
        const b = best(a, at.aimDeg);
        if (b.away < next.away) next = b;
      }
      if (next === at) step /= 2;
      else at = next;
    }
    return at;
  });
  if (ground.gapM > 0) {
    // one line between the trees can be luck: the one that is good for most versions of the disc counts
    const discs = discsOf(disc);
    const typical = (a: Angles & { aimDeg: number }) =>
      discs.reduce((sum, d) => sum + Math.min(40, fly(a, d).away), 0) / discs.length;
    const all = [...found, ...first.slice(0, 10)].map((a) => ({ ...a, away: typical(a) }));
    const { launchDeg, hyzerDeg, aimDeg } = all.reduce((a, b) => (b.away < a.away ? b : a));
    return { launchDeg, hyzerDeg, aimDeg };
  }
  // near enough is near enough: then the one most like the throw it was
  const nearest = Math.min(...found.map((f) => f.away));
  const change = (a: Angles) => Math.abs(a.launchDeg - t.launchDeg) + Math.abs(a.hyzerDeg - t.hyzerDeg);
  const { launchDeg, hyzerDeg, aimDeg } = found
    .filter((f) => f.away < nearest + 1.5)
    .reduce((a, b) => (change(b) < change(a) ? b : a));
  return { launchDeg, hyzerDeg, aimDeg };
}

const changed = (t: ThrowInput, key: WorkKey, by: number): Partial<ThrowInput> => ({
  [key]: key === "wobbleDeg" ? Math.max(0, t[key] + by) : t[key] + by,
});

/** Yields after every disc version, so a screen can show the first answer early. */
export function* advise(q: Question, disc: Disc): Generator<Advice, void> {
  const discs = discsOf(disc);
  if (q.goal === "even") yield* even(q, discs);
  else yield* gain(q, discs);
}

function* gain({ goal, throw: t, air, ground, step }: Question, discs: Disc[]): Generator<Advice, void> {
  const here = { air, ground };
  const farther = goal === "farther";
  /** what counts: metres of carry, or metres nearer to the line */
  const worth = (d: Disc, patch: Partial<ThrowInput>) => {
    const p = land(d, { ...t, ...patch }, here);
    return farther ? p.carry : -Math.abs(p.y);
  };
  const own: Angles = { launchDeg: t.launchDeg, hyzerDeg: t.hyzerDeg };
  const first = discs[0]!;
  const now = land(first, t, here);
  const best = farther ? farthest(first, t, here, own, 4) : null;
  const tuned = (d: Disc, patch: Partial<ThrowInput>, from: Angles, by: number) =>
    farthest(d, { ...t, ...patch }, here, from, by);

  const effects = WORK_KEYS.map((key): Effect => {
    const withAngles = farther && !ANGLES.includes(key);
    const size = key === "wobbleDeg" ? -step[key] : step[key];
    const ways = BOTH_WAYS.includes(key) ? [size, -size] : [size];
    const tried = ways.map((by) => {
      const patch = changed(t, key, by);
      return { by, patch, value: withAngles ? tuned(first, patch, best!, 1).carry : worth(first, patch) };
    });
    const { by, patch } = tried.reduce((a, b) => (b.value > a.value ? b : a));
    return { key, by, patch, alone: [], tuned: withAngles ? [] : null, known: !UNKNOWN.includes(key) };
  });
  const wind = air.windMs > 0;
  const aimDeg = farther || wind ? null : t.aimDeg + (Math.atan2(now.y, now.x) * 180) / Math.PI;
  const gained: number[] = [];
  for (const [i, d] of discs.entries()) {
    const before = worth(d, {});
    // one advice for the player, tried on every version
    if (best) gained.push(worth(d, { launchDeg: best.launchDeg, hyzerDeg: best.hyzerDeg }) - before);
    const top = best && (i ? tuned(d, {}, best, 2) : best);
    for (const e of effects) {
      e.alone.push(worth(d, e.patch) - before);
      if (e.tuned && top) e.tuned.push(tuned(d, e.patch, top, 1).carry - top.carry);
    }
    yield {
      goal,
      effects: effects.map((e) => ({ ...e, alone: [...e.alone], tuned: e.tuned && [...e.tuned] })),
      best: best && {
        launchDeg: best.launchDeg,
        hyzerDeg: best.hyzerDeg,
        carryM: best.carry,
        gain: [...gained],
      },
      aimDeg,
      cloud: [],
      scatterM: 0,
      done: i + 1,
      of: discs.length,
    };
  }
}

const CLOUD = 32;
/** Halton numbers: spread evenly, the same every time */
function halton(i: number, base: number): number {
  let [f, r] = [1, 0];
  for (let n = i; n > 0; n = Math.floor(n / base)) {
    f /= base;
    r += f * (n % base);
  }
  return r;
}
/** Two even numbers to one normal one */
const normal = (u: number, v: number): number => Math.sqrt(-2 * Math.log(1 - u)) * Math.cos(2 * Math.PI * v);
const PRIMES = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37];
/** one line per throw: how far each input is off, in standard deviations */
const SLIPS = Array.from({ length: CLOUD }, (_, i) =>
  WORK_KEYS.map((_, k) => normal(halton(i + 20, PRIMES[2 * k]!), halton(i + 20, PRIMES[2 * k + 1]!))),
);

/** Mean distance from the middle of the group. */
function scatter(p: Landing[]): number {
  const x = p.reduce((s, q) => s + q.x, 0) / p.length;
  const y = p.reduce((s, q) => s + q.y, 0) / p.length;
  return p.reduce((s, q) => s + Math.hypot(q.x - x, q.y - y), 0) / p.length;
}

/**
 * How far apart the throws land, and how much closer when one input varies half as much: the same 32 throws every time,
 * with only that input changed. The inputs vary on their own: within two sessions of the owner, 33 throws, nose and
 * launch went together by 0.16, which is nothing for so few. Aim is left out: no numbers were found for it.
 */
function* even({ goal, throw: t, air, ground, step }: Question, discs: Disc[]): Generator<Advice, void> {
  const here = { air, ground };
  const spread = (key: WorkKey) => step[key] / QUARTILE;
  const group = (d: Disc, calm: WorkKey | null) =>
    SLIPS.map((slip) => {
      const patch: Partial<ThrowInput> = {};
      WORK_KEYS.forEach((key, k) => {
        Object.assign(patch, changed(t, key, slip[k]! * spread(key) * (key === calm ? 0.5 : 1)));
      });
      const { x, y } = land(d, { ...t, ...patch }, here);
      return { x, y };
    });
  const effects = WORK_KEYS.map(
    (key): Effect => ({
      key,
      by: spread(key),
      patch: {},
      alone: [],
      tuned: null,
      known: !UNKNOWN.includes(key),
    }),
  );
  let cloud: Landing[] = [];
  let scatterM = 0;
  for (const [i, d] of discs.entries()) {
    const now = group(d, null);
    const wide = scatter(now);
    for (const e of effects) e.alone.push(wide - scatter(group(d, e.key)));
    if (i === 0) [cloud, scatterM] = [now, wide];
    yield {
      goal,
      effects: effects.map((e) => ({ ...e, alone: [...e.alone] })),
      best: null,
      aimDeg: null,
      cloud,
      scatterM,
      done: i + 1,
      of: discs.length,
    };
  }
}

/** What decides the order: with launch and hyzer adjusted where that was flown, otherwise on its own. */
export const deciding = (e: Effect): number[] => e.tuned ?? e.alone;

export interface Span {
  low: number;
  mid: number;
  high: number;
}
export const spanOf = (v: number[]): Span => ({ low: Math.min(...v), mid: v[0]!, high: Math.max(...v) });

/** Smaller than this is not worth a line: the scatter of real throws hides it. */
export const WORTH = 0.5;

/** Biggest gain first, what the model cannot tell last. */
export function ranked(a: Advice): Effect[] {
  return [...a.effects].sort(
    (p, q) => Number(q.known) - Number(p.known) || deciding(q)[0]! - deciding(p)[0]!,
  );
}

export interface Verdict {
  /** the best thing to work on, and others that come out on top too often to be ruled out */
  top: Effect[];
  /** in how many of the discs flown the first of them brings the most */
  wins: number;
  sure: boolean;
}
/** One answer only when it is the same on at least eight of ten disc versions. */
export function verdict(a: Advice): Verdict {
  const list = ranked(a).filter((e) => e.known);
  const wins = new Map<Effect, number>();
  for (let i = 0; i < a.done; i++) {
    const winner = list.reduce((p, q) => (deciding(q)[i]! > deciding(p)[i]! ? q : p));
    if (deciding(winner)[i]! >= WORTH) wins.set(winner, (wins.get(winner) ?? 0) + 1);
  }
  const top = [...wins].sort((p, q) => q[1] - p[1]);
  if (!top.length) return { top: [], wins: 0, sure: true };
  const sure = top[0]![1] >= 0.8 * a.done;
  // the runner-up has to have won at least once
  return { top: (sure ? top.slice(0, 1) : top.slice(0, 2)).map(([e]) => e), wins: top[0]![1], sure };
}
