import {
  type AirInput,
  type Disc,
  type Flight,
  type GroundInput,
  GUST,
  LEVEL,
  simulate,
  type ThrowInput,
  type Unsure,
} from "../physics";
import { fromBasket, treeMet } from "./place";

/**
 * How sure a distance is. Every disc has versions: other settings that follow the same filmed flights equally well. They
 * agree on an ordinary drive and disagree on a very low or a very fast one. Wind comes in gusts, so with wind every
 * version also meets another gust. What eight of ten of them say is shown next to the number, so nobody reads "105 m"
 * where it can be 87 or 135. Pure calculation, no screen, no stored values.
 */
export interface Between {
  low: number;
  high: number;
}
export interface Range {
  /** metres of carry */
  carry: Between;
  /** landing to the side, left positive */
  side: Between;
  /** metres on the ground, from the first touch to the end */
  ground: Between;
  /** where it lies in the end: metres from the tee, and to the side, left positive */
  lies: Between;
  liesSide: Between;
  /** metres from the basket when it has come to rest. null when there is none to throw at */
  left: Between | null;
  /** how many of the versions meet a tree, and how many there are */
  hit: number;
  of: number;
}

/** Coarser than the drawn flight: carry within 2 m of it, a fraction of the ranges. */
const ROUGH = { dt: 3e-3, sampleEvery: 1000 };

/** Where one flight comes down, and how far it goes on from there. */
interface Landing {
  carry: number;
  side: number;
  ground: number;
  lies: number;
  liesSide: number;
  left: number | null;
  hit: boolean;
}
export function landingOf(flight: Flight, place: GroundInput = LEVEL): Landing {
  const { samples, landIndex, summary } = flight;
  const touch = samples[landIndex]!;
  const end = samples[samples.length - 1]!;
  return {
    carry: summary.carryM,
    side: summary.landingY,
    ground: Math.hypot(end.x - touch.x, end.y - touch.y),
    lies: Math.hypot(end.x, end.y),
    liesSide: end.y,
    left: fromBasket(place, end)?.away ?? null,
    hit: treeMet(flight) !== null,
  };
}

/**
 * The middle eight of ten: the highest and the lowest one in ten are left out. The first value is the throw that is
 * shown, and a range that does not hold it would contradict the number beside it, as when only that one meets a tree.
 */
function middle(values: number[]): Between {
  const sorted = [...values].sort((a, b) => a - b);
  const out = Math.round(sorted.length / 10);
  const shown = values[0]!;
  return { low: Math.min(shown, sorted[out]!), high: Math.max(shown, sorted[sorted.length - 1 - out]!) };
}

/**
 * Nine gusts, each also the other way round, that stand for all: how far off along the wind and across it, in standard
 * deviations. Spread evenly over directions and sizes.
 */
const GUSTS = [
  [1.2, 0],
  [1.81, 0.66],
  [1.07, 0.9],
  [0.82, 1.41],
  [0.06, 0.34],
  [-0.14, 0.81],
  [-1.23, 2.12],
  [-0.78, 0.65],
  [-0.58, 0.21],
] as const;
/**
 * The ground and the leaves of each version. Friction 0.7 to 1.4 times: golf balls on turf had 0.45 to 0.93 under a sled
 * and 0.5 to 0.65 in flight. Firm 0.6 to 1.6 times: the softest to the firmest green and fairway of two studies. Dense 0.5
 * to 1.8 times: nobody has measured what blades and leaves take from a disc. Every pair of values comes up once.
 */
const GROUNDS: readonly Unsure[] = [0, 1, 2].flatMap((f) =>
  [0, 1, 2].map((g) => ({
    friction: [0.7, 1, 1.4][f]!,
    firm: [0.6, 1, 1.6][g]!,
    dense: [1, 0.5, 1.8][(f + g) % 3]!,
  })),
);
/** The same wind in one of these gusts, or in its opposite (way -1). */
export function gusty(air: AirInput, i: number, way: 1 | -1): AirInput {
  const [along, across] = GUSTS[i % GUSTS.length]!;
  return blown(air, way * along, way * across);
}
/** The wind when it is this many standard deviations off, along itself and across. */
export function blown(air: AirInput, along: number, across: number): AirInput {
  if (air.windMs === 0) return air;
  const [u, v] = [1 + GUST.along * along, GUST.across * across];
  return {
    ...air,
    windMs: air.windMs * Math.hypot(u, v),
    windFromDeg: (air.windFromDeg + (Math.atan2(v, u) * 180) / Math.PI + 360) % 360,
  };
}

/**
 * Flies the versions one by one, so a screen stays quick in between. The last value is the answer. `shown` is the
 * flight of the disc itself when it has been flown already.
 */
export function* flyVersions(
  disc: Disc,
  t: ThrowInput,
  air: AirInput,
  ground: GroundInput,
  shown: Flight = simulate(t, disc, air, { ground }),
): Generator<undefined, Range> {
  const all = [landingOf(shown, ground)];
  // with wind twice, so that every version meets a gust and its opposite
  const ways = air.windMs > 0 ? ([1, -1] as const) : ([1] as const);
  for (const way of ways)
    for (const [i, version] of disc.versions.entries()) {
      const wind = gusty(air, i, way);
      all.push(
        landingOf(
          simulate(t, { ...disc, ...version }, wind, {
            ...ROUGH,
            ground,
            unsure: GROUNDS[i % GROUNDS.length]!,
          }),
          ground,
        ),
      );
      yield undefined;
    }
  return {
    carry: middle(all.map((l) => l.carry)),
    side: middle(all.map((l) => l.side)),
    ground: middle(all.map((l) => l.ground)),
    lies: middle(all.map((l) => l.lies)),
    liesSide: middle(all.map((l) => l.liesSide)),
    left: ground.basketM > 0 ? middle(all.map((l) => l.left!)) : null,
    hit: all.filter((l) => l.hit).length,
    of: all.length,
  };
}

export function rangeOf(disc: Disc, t: ThrowInput, air: AirInput, ground: GroundInput): Range {
  const flying = flyVersions(disc, t, air, ground);
  for (;;) {
    const next = flying.next();
    if (next.done) return next.value;
  }
}

/** A range this wide, as a share of the distance, needs a word of explanation. */
const WIDE = 0.25;
/**
 * Why the versions disagree. Tried on 260 mixed throws: of the 50 with a wide range all but two stayed under 3.5 m or
 * turned over.
 */
export function whyWide(
  { carry, hit, of }: Range,
  { summary: s }: Flight,
  throwsRight: boolean,
  windMs = 0,
): string | null {
  if (carry.high - carry.low <= WIDE * s.carryM) return null;
  if (hit > 0)
    return hit < of
      ? "Close to the trees: a small change decides if it meets one"
      : "Flies into the trees: a small change decides which one it meets";
  if (s.apexM < 3.5) return "Very low: a small change moves this throw a lot";
  const turned = throwsRight ? -s.landingY : s.landingY;
  if (turned > 0.12 * s.carryM) return "Turns over: a small change moves this throw a lot";
  if (windMs >= 3) return "Gusts move this throw a lot";
  return "What is known about this disc leaves this throw open";
}
