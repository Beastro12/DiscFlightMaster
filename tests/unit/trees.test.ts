import { describe, expect, it } from "vitest";
import { destroyer } from "../../src/data/discs";
import {
  type Flight,
  type GroundInput,
  LEVEL,
  simulate,
  type ThrowInput,
  type Tree,
  woodOf,
} from "../../src/physics";
import { crownAt, TREE_KINDS, trunkAt, Wood } from "../../src/physics/trees";
import { shotsAt, steady, TYPICAL_SPREAD } from "../../src/state/shots";
import { STARTER_THROW } from "../../src/state/fields";
import { basketWords, fromBasket, hitsBasket, treeMet, treeWords } from "../../src/state/place";
import { rangeOf, whyWide } from "../../src/state/range";
import { CALM } from "./helpers";

const ONE: Tree = { x: 20, y: 0, height: 18, crown: 3, kind: 0, mirrored: false, shade: 0 };
const FLAT: Partial<ThrowInput> = { wobbleDeg: 0, hyzerDeg: 0, launchDeg: 3 };
const fly = (t: Partial<ThrowInput>, trees: Tree[]) =>
  simulate({ ...STARTER_THROW, ...t }, destroyer, CALM, { wood: new Wood(trees) });
/** A throw that meets one trunk, so many metres to the left of the middle of the disc. */
function at(off: number) {
  const free = fly(FLAT, []);
  const there = free.samples.find((s) => s.x >= ONE.x)!;
  return { free, f: fly(FLAT, [{ ...ONE, y: there.y + off }]) };
}
/** degrees between the way it flew before and after the first hit */
function turned(f: Flight): number {
  const i = f.samples.findIndex((s) => s.t > f.trees[0]!.t);
  const [a, b] = [f.samples[i - 2]!, f.samples[i + 2]!];
  return (Math.acos((a.vx * b.vx + a.vy * b.vy + a.vz * b.vz) / (a.speed * b.speed)) * 180) / Math.PI;
}
const energy = (f: Flight, i: number) => {
  const s = f.samples[i]!;
  const { axial } = destroyer.inertiaPerMass;
  return 0.5 * s.speed ** 2 + 0.5 * axial * s.spin ** 2;
};
const r = (k: number, j: number) => {
  const v = Math.sin(k * 12.9898 + j * 78.233) * 43758.5453;
  return v - Math.floor(v);
};

describe("one trunk", () => {
  const reach = trunkAt(ONE, 1.6) + destroyer.diameterM / 2;

  it("sends the disc back when it is hit in the middle, and slower", () => {
    const { f } = at(0);
    expect(turned(f)).toBeGreaterThan(120);
    expect(f.trees[0]!.after).toBeLessThan(0.6 * f.trees[0]!.before);
    expect(f.summary.carryM).toBeLessThan(ONE.x);
  });

  it("turns it a little when it only grazes, and it flies on", () => {
    for (const side of [-1, 1]) {
      const { f } = at(side * 0.96 * reach);
      expect(f.trees).toHaveLength(1);
      expect(turned(f)).toBeLessThan(30);
      expect(f.summary.carryM).toBeGreaterThan(ONE.x + 10);
    }
  });

  it("does nothing to a disc that misses it", () => {
    const { free, f } = at(1.15 * reach);
    expect(f).toEqual(free);
  });

  it("never gives energy, wherever it is hit", () => {
    for (let off = -0.95; off <= 0.95; off += 0.1) {
      const { f } = at(off * reach);
      const i = f.samples.findIndex((s) => s.t > f.trees[0]!.t);
      expect(energy(f, i + 1), `${off.toFixed(2)}`).toBeLessThan(energy(f, i - 2));
    }
  });
});

describe("leaves", () => {
  it("let the disc through, and it comes down much shorter", () => {
    const t = { launchDeg: 9 };
    const free = fly(t, []);
    const there = free.samples.find((s) => s.x >= 50)!;
    const fir = { ...ONE, x: 50, y: there.y + 1, height: 19 };
    expect(crownAt(fir, there.z)).toBeGreaterThan(1.5);
    const f = fly(t, [fir]);
    expect(f.trees.map((h) => h.part)).toEqual(["leaves"]);
    expect(f.trees[0]!.after).toBeLessThan(0.8 * f.trees[0]!.before);
    expect(f.summary.carryM).toBeGreaterThan(55);
    expect(f.summary.carryM).toBeLessThan(0.85 * free.summary.carryM);
  });
});

describe("the lane", () => {
  const ground = (g: Partial<GroundInput>): GroundInput => ({ ...LEVEL, ...g });

  it("is as wide as it says between the trunks, and keeps clear of the basket", () => {
    for (const gapM of [4, 10, 25])
      for (const cover of ["grass", "snow"] as const) {
        const { trees } = woodOf(ground({ gapM, cover, basketM: 90, basketSideM: 9 }))!;
        const gap = Math.min(...trees.map((t) => Math.abs(t.y) - trunkAt(t, 0)));
        expect(2 * gap).toBeGreaterThanOrEqual(gapM - 1e-9);
        expect(2 * gap).toBeLessThan(gapM + 1);
        for (const t of trees) expect(Math.hypot(t.x - 90, t.y + 9)).toBeGreaterThan(4);
        // the pictures of the other kinds are in full leaf
        if (cover === "snow") expect(trees.every((t) => t.kind < 2)).toBe(true);
      }
  });

  it("is not there when the trees are out of the way", () => {
    expect(woodOf(LEVEL)).toBeNull();
  });

  it("stops more throws the narrower it is. None goes through a trunk, none hangs in a tree", () => {
    const hits = [5, 12, 28].map((gapM) => {
      const wood = woodOf(ground({ gapM }))!;
      let hit = 0;
      for (let k = 0; k < 100; k++) {
        const t: ThrowInput = {
          ...STARTER_THROW,
          speedMs: 18 + 14 * r(k, 1),
          launchDeg: 12 * r(k, 2) - 1,
          hyzerDeg: 40 * r(k, 3) - 12,
          aimDeg: 16 * r(k, 4) - 6,
          noseDeg: 6 * r(k, 5) - 3,
          wobbleDeg: 7 * r(k, 6),
        };
        const f = simulate(t, destroyer, CALM, { ground: ground({ gapM }), dt: 2e-3 });
        expect(f.samples.at(-1)!.speed, `${gapM} ${k}`).toBe(0);
        // one check per flight: an expect for each of a million places takes longer than all the flights
        let clear = Infinity;
        for (const s of f.samples)
          for (const tree of wood.near(s.x, s.y))
            clear = Math.min(clear, Math.hypot(s.x - tree.x, s.y - tree.y) - trunkAt(tree, s.z));
        expect(clear, `${gapM} ${k}`).toBeGreaterThan(0);
        if (treeMet(f)) hit++;
      }
      return hit;
    });
    expect(hits[0]).toBeGreaterThan(hits[1]!);
    expect(hits[1]).toBeGreaterThan(hits[2]!);
  });

  it("is made of the kinds of tree there are pictures of, each narrower at the top than in the middle", () => {
    for (const [kind, k] of TREE_KINDS.entries()) {
      const t = { ...ONE, kind, height: k.from };
      expect(crownAt(t, 0.02 * t.height)).toBe(0);
      expect(crownAt(t, 0.97 * t.height)).toBeLessThan(crownAt(t, 0.65 * t.height));
      expect(trunkAt(t, 1)).toBeGreaterThan(trunkAt(t, 0.8 * t.height));
    }
  });

  it("a range says why it is wide", () => {
    const g = ground({ gapM: 6 });
    const tries = Array.from({ length: 12 }, (_, i) => ({ ...STARTER_THROW, hyzerDeg: 2 + 2 * i }));
    const why = tries.map((t) => {
      const range = rangeOf(destroyer, t, CALM, g);
      const { carryM } = simulate(t, destroyer, CALM, { ground: g }).summary;
      expect(carryM).toBeGreaterThanOrEqual(range.carry.low);
      expect(carryM).toBeLessThanOrEqual(range.carry.high);
      return range.hit > 0 && range.hit < range.of
        ? whyWide(range, simulate(t, destroyer, CALM, { ground: g }), true)
        : null;
    });
    expect(why.some((w) => w?.includes("Close to the trees"))).toBe(true);
  }, 30_000);
});

describe("the basket", () => {
  const g: GroundInput = { ...LEVEL, basketM: 100 };

  it("is measured from the tee: short or past, left or right", () => {
    expect(fromBasket(g, { x: 86, y: 3 })).toEqual({ short: 14, left: 3, away: Math.hypot(14, 3) });
    expect(fromBasket(LEVEL, { x: 86, y: 3 })).toBeNull();
    // 30 m to the right of the line: one that flies past it on the far side is past, not short
    const aside = fromBasket({ ...g, basketSideM: 30 }, { x: 110, y: -33 })!;
    expect(aside.short).toBeCloseTo(100.1 * 0 - (Math.hypot(110, 33) - Math.hypot(100, 30)), 1);
    expect(Math.abs(aside.left)).toBeLessThan(0.1);
  });

  it("is told in words", () => {
    const at = (x: number, y: number) => {
      const f = simulate(STARTER_THROW, destroyer, CALM);
      const samples = [
        { ...f.samples[0]!, x: x - 0.1, y, z: 0.01 },
        { ...f.samples[0]!, x, y, z: 0.01 },
      ];
      return basketWords(g, { ...f, samples, landIndex: 1 }, "metric");
    };
    expect(at(86, 3)).toBe("Stops 14\u00a0m short, 3\u00a0m left of the basket");
    expect(at(105, 0.1)).toBe("Stops 5\u00a0m past the basket");
    expect(at(95, 0.1)).toBe("Stops 5\u00a0m short of the basket");
    expect(at(100.2, -6)).toBe("Stops 6\u00a0m right of the basket");
    expect(at(100.2, 0.2)).toBe("Stops at the basket");
    expect(basketWords(LEVEL, simulate(STARTER_THROW, destroyer, CALM), "metric")).toBeNull();
  });

  it("is hit by a throw through the chains, and not by one above them", () => {
    const f = simulate({ ...STARTER_THROW, launchDeg: 1, hyzerDeg: 4 }, destroyer, CALM);
    const low = f.samples.find((s) => s.x > 20 && s.z < 1.3)!;
    const near = { ...LEVEL, basketM: low.x, basketSideM: -low.y };
    expect(hitsBasket(near, f)).toBe(true);
    expect(basketWords(near, f, "metric")).toBe("Hits the basket");
    const top = f.samples.reduce((a, b) => (b.z > a.z ? b : a));
    const over = simulate({ ...STARTER_THROW, launchDeg: 12 }, destroyer, CALM);
    expect(hitsBasket({ ...LEVEL, basketM: top.x, basketSideM: -top.y }, over)).toBe(false);
  });

  it("can be thrown at: the disc comes to rest near it, to either side, uphill, and softer when it is near", () => {
    for (const ground of [
      g,
      { ...g, basketM: 60 },
      { ...g, basketM: 90, basketSideM: 25 },
      { ...g, basketM: 90, basketSideM: -25 },
      { ...g, uphillPct: 8, basketM: 80 },
    ]) {
      const q = { disc: destroyer, throw: STARTER_THROW, air: CALM, ground, spread: TYPICAL_SPREAD };
      const shots = shotsAt(q);
      const t = steady(q, shots[0]!.throw);
      const f = simulate(t, destroyer, CALM, { ground });
      expect(fromBasket(ground, f.samples.at(-1)!)!.away, JSON.stringify(ground)).toBeLessThan(3);
      expect(t.speedMs).toBeLessThanOrEqual(STARTER_THROW.speedMs);
      if (ground.basketM === 60) expect(t.speedMs).toBeLessThan(0.85 * STARTER_THROW.speedMs);
      expect(new Set(shots.map((s) => s.kind)).size).toBe(shots.length);
      for (const s of shots) expect(s.chance).toBeLessThanOrEqual(shots[0]!.chance);
    }
  }, 60_000);

  it("names the tree that was met", () => {
    const { f } = at(0);
    expect(treeWords(f, "metric")).toBe("Hit a tree after 20\u00a0m");
    expect(treeWords(fly(FLAT, []), "metric")).toBeNull();
  });
});
