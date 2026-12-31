import { type AirInput, type Disc, type Flight, type GroundInput, simulate, type ThrowInput } from "../physics";

/**
 * How sure a distance is. Every disc has versions: other settings that follow the same filmed flights equally well. They
 * agree on an ordinary drive and disagree on a very low or a very fast one. What eight of ten of them say is shown next
 * to the number, so nobody reads "105 m" where it can be 87 or 135. Pure calculation, no screen, no stored values.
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
}

/** Coarser than the drawn flight: carry within 2 m of it, a fraction of the ranges. */
const ROUGH = { dt: 3e-3, sampleEvery: 1000 };

/** Where one flight comes down, and how far it goes on from there. */
interface Landing {
  carry: number;
  side: number;
  ground: number;
}
export function landingOf({ samples, landIndex, summary }: Flight): Landing {
  const touch = samples[landIndex]!;
  const end = samples[samples.length - 1]!;
  return { carry: summary.carryM, side: summary.landingY, ground: Math.hypot(end.x - touch.x, end.y - touch.y) };
}

/** The middle eight of ten: the highest and the lowest one in ten are left out. */
function middle(values: number[]): Between {
  const sorted = [...values].sort((a, b) => a - b);
  const out = Math.round(sorted.length / 10);
  return { low: sorted[out]!, high: sorted[sorted.length - 1 - out]! };
}

/** Flies the versions one by one, so a screen stays quick in between. The last value is the answer. */
export function* flyVersions(
  disc: Disc,
  t: ThrowInput,
  air: AirInput,
  ground: GroundInput,
): Generator<undefined, Range> {
  const all: Landing[] = [];
  for (const version of [{}, ...disc.versions]) {
    all.push(landingOf(simulate(t, { ...disc, ...version }, air, { ...ROUGH, ground })));
    yield undefined;
  }
  return {
    carry: middle(all.map((l) => l.carry)),
    side: middle(all.map((l) => l.side)),
    ground: middle(all.map((l) => l.ground)),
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
export function whyWide({ carry }: Range, { summary: s }: Flight, throwsRight: boolean): string | null {
  if (carry.high - carry.low <= WIDE * s.carryM) return null;
  if (s.apexM < 3.5) return "Very low: a small change moves this throw a lot";
  const turned = throwsRight ? -s.landingY : s.landingY;
  if (turned > 0.12 * s.carryM) return "Turns over: a small change moves this throw a lot";
  return "What is known about this disc leaves this throw open";
}
