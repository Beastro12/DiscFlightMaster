import { beforeAll, describe, expect, it, vi } from "vitest";
import { DISCS } from "../../src/data/discs";
import { type Flight, simulate, type ThrowInput } from "../../src/physics";
import { type Far, findFarthest, lineTo } from "../../src/state/far";
import { type FarOption, farthestFirst } from "../../src/state/farthest";
import { DEFAULT_AIR, DEFAULT_GROUND, STARTER_THROW } from "../../src/state/fields";
import { ROWS } from "../../src/state/options";
import { type Situation, TYPICAL_SPREAD } from "../../src/state/shots";
import * as store from "../../src/state/store";
import { REF } from "./helpers";

vi.stubGlobal("matchMedia", () => ({ matches: false }));

const DEG = Math.PI / 180;
const q: Situation = {
  disc: DISCS.teebird!,
  throw: STARTER_THROW,
  air: DEFAULT_AIR,
  ground: DEFAULT_GROUND,
  spread: TYPICAL_SPREAD,
};
const withBasket: Situation = { ...q, ground: { ...DEFAULT_GROUND, basketM: 80, basketSideM: 30 } };
const lefty: Situation = { ...q, throw: { ...q.throw, hand: "left" } };
const faster: Situation = { ...q, throw: { ...q.throw, speedMs: q.throw.speedMs * 1.15 } };

function search(s: Situation, beat = 0): Far | null {
  const run = findFarthest(s, beat);
  for (;;) {
    const { done, value } = run.next();
    if (done) return value;
  }
}
/** metres beside the line at rest, and the direction in which the disc lies, right is positive */
function rest(s: Situation, t: ThrowInput) {
  const { samples } = simulate(t, s.disc, s.air, { ground: s.ground });
  const { x, y } = samples[samples.length - 1]!;
  const line = lineTo(s) * DEG;
  return {
    off: x * Math.sin(line) + y * Math.cos(line),
    along: x * Math.cos(line) - y * Math.sin(line),
    bearing: -Math.atan2(y, x) / DEG,
  };
}

describe("the line to throw along", () => {
  it("is straight ahead without a basket, and to the basket with one, right positive", () => {
    expect(lineTo(q)).toBe(0);
    expect(lineTo({ ground: { ...DEFAULT_GROUND, basketM: 40, basketSideM: 40 } })).toBeCloseTo(45);
    expect(lineTo({ ground: { ...DEFAULT_GROUND, basketM: 40, basketSideM: -40 } })).toBeCloseTo(-45);
  });
});

describe("my farthest line", () => {
  let right: Far;
  let left: Far;
  beforeAll(() => {
    right = search(q)!;
    left = search(lefty)!;
  }, 100_000);

  it("ends on the line when thrown as planned, and says how far that is", () => {
    const at = rest(q, right.throw);
    expect(Math.abs(at.off)).toBeLessThan(3);
    expect(right.planned).toBeCloseTo(at.along, 1);
    expect(right.throw.speedMs).toBe(q.throw.speedMs);
    expect(right.throw.spinRpm).toBe(q.throw.spinRpm);
  });
  it("gives the half of the throws around the middle one", () => {
    expect(right.low).toBeLessThanOrEqual(right.middle);
    expect(right.middle).toBeLessThanOrEqual(right.high);
    expect(right.middle).toBeGreaterThan(30);
    expect(right.trees).toBe(0);
  });
  it("is the mirror for a left-hander", () => {
    expect(Math.sign(left.throw.aimDeg)).toBe(-Math.sign(right.throw.aimDeg) || 0);
    expect(left.throw.aimDeg).toBeCloseTo(-right.throw.aimDeg, 5);
    expect(left.throw.launchDeg).toBe(right.throw.launchDeg);
    expect(left.throw.hyzerDeg).toBe(right.throw.hyzerDeg);
    for (const key of ["middle", "low", "high", "planned"] as const)
      expect(Math.abs(left[key] - right[key])).toBeLessThan(0.5);
  });
  it("is the same when asked again", () => {
    expect(search(q)).toEqual(right);
  }, 100_000);
  it("is farther with more speed", () => {
    expect(search(faster)!.middle).toBeGreaterThan(right.middle);
  }, 100_000);
  it("goes to the basket when there is one to the side", () => {
    const far = search(withBasket)!;
    const to = lineTo(withBasket);
    expect(to).toBeGreaterThan(15);
    const at = rest(withBasket, far.throw);
    expect(Math.abs(at.off)).toBeLessThan(3);
    expect(Math.abs(at.bearing - to)).toBeLessThan(3);
    expect(far.planned).toBeCloseTo(at.along, 1);
  }, 100_000);
  it("is not looked for when others are out of reach", () => {
    expect(search(q, 1000)).toBeNull();
  }, 100_000);
});

describe("the list of farthest lines", () => {
  const option = (discId: string, middle: number, type: FarOption["type"] = "backhand"): FarOption => ({
    discId,
    type,
    middle,
    low: middle - 5,
    high: middle + 5,
    planned: middle,
    trees: 0,
    kind: "hyzer",
    path: { start: 0, swing: 0, peak: 5 },
    throw: STARTER_THROW,
  });
  it("has the farthest first, each disc once with its better throw, and no more than fit", () => {
    const discs = ["aviar", "buzzz", "roc", "teebird", "firebird", "destroyer", "wraith"];
    const all = discs.flatMap((id, i) => [
      option(id, 60 + 5 * i, "forehand"),
      option(id, 62 + 5 * i - (i % 2) * 4),
    ]);
    const was = [...all];
    const list = farthestFirst(all);
    expect(list).toHaveLength(ROWS);
    expect(list.map((o) => o.discId)).toEqual([...discs].reverse().slice(0, ROWS));
    for (const o of list)
      expect(o.middle).toBe(Math.max(...all.filter((p) => p.discId === o.discId).map((p) => p.middle)));
    expect(all).toEqual(was);
    expect(farthestFirst([])).toEqual([]);
  });
});

describe("no farther over the ground than this", () => {
  const disc = DISCS.teebird!;
  const ice = { ...DEFAULT_GROUND, cover: "ice" as const };
  const fly = (t: Partial<ThrowInput>, ground = DEFAULT_GROUND, mostGround?: number) =>
    simulate({ ...REF, ...t }, disc, DEFAULT_AIR, {
      ground,
      ...(mostGround === undefined ? {} : { mostGround }),
    });
  /** metres from the first touch to where it is now, as a share of the way to that touch */
  const share = ({ samples, landIndex }: Flight, i = samples.length - 1) => {
    const from = samples[landIndex]!;
    const at = samples[i]!;
    return Math.hypot(at.x - from.x, at.y - from.y) / Math.hypot(from.x, from.y);
  };
  it("ends a throw that slides on at about that share", () => {
    const t = { launchDeg: 3 };
    const full = fly(t, ice);
    const most = share(full) / 2;
    expect(most).toBeGreaterThan(0.05);
    const cut = fly(t, ice, most);
    expect(cut.samples.length).toBeLessThan(full.samples.length);
    expect(share(cut)).toBeGreaterThan(most);
    expect(share(cut)).toBeLessThan(most + 0.02);
    // up to there it is the same flight
    const n = cut.samples.length - 1;
    expect(cut.samples.slice(0, n)).toEqual(full.samples.slice(0, n));
  });
  it("changes nothing for a throw that stays under it", () => {
    for (const ground of [DEFAULT_GROUND, ice]) {
      const full = fly({}, ground);
      const most = Math.max(
        ...full.samples.slice(full.landIndex).map((_, i) => share(full, full.landIndex + i)),
      );
      expect(fly({}, ground, most + 0.05)).toEqual(full);
    }
  });
});

describe("a line-up goes with its part of Coach", () => {
  const line = ["teebird", "buzzz"].map((discId) => ({
    key: discId,
    name: discId,
    discId,
    throw: STARTER_THROW,
  }));
  const open = (from: "shots" | "far", to: store.Tab) => {
    store.openHash("#v=1&u=m&f=Test~destroyer~BR~26~1100~9~0~0~0~1~0~0~0~15");
    store.openTab(from);
    store.lineUp(line, "teebird", from);
    store.openTab(to);
    return store.lineup.value;
  };
  it("is gone when another part with its own list opens, and stays for the result and my numbers", () => {
    expect(open("far", "shots")).toBeNull();
    expect(open("shots", "far")).toBeNull();
    for (const from of ["far", "shots"] as const) {
      for (const to of [from, "mine", "result"] as const) expect(open(from, to)?.from).toBe(from);
      for (const to of ["throw", "disc", "place", "work", "reach", "more"] as const)
        expect(open(from, to)).toBeNull();
    }
  });
});
