import { describe, expect, it } from "vitest";
import { destroyer } from "../../src/data/discs";
import { LEVEL, simulate } from "../../src/physics";
import { Wood } from "../../src/physics/trees";
import { STARTER_THROW } from "../../src/state/fields";
import { CALM } from "./helpers";

const G = 9.81;
/**
 * Where the disc is after a while, without what gravity did, seen along the ground. On a long slope the air runs along
 * the ground as it does on a level field. So the same throw, turned with the slope, has to feel the same air and be at
 * the same place.
 */
function afterAir(slope: { uphillPct?: number; sidePct?: number }, windFromDeg: number, windMs = 8, t = 0.3) {
  const [up, left] = [slope.uphillPct ?? 0, slope.sidePct ?? 0].map((pct) => Math.atan(pct / 100)) as [
    number,
    number,
  ];
  const f = simulate(
    {
      ...{ ...STARTER_THROW, wobbleDeg: 0 },
      launchDeg: up ? 5 + (up * 180) / Math.PI : 0,
      // ground that rises to the left tilts a right-hand backhand towards anhyzer
      hyzerDeg: (-left * 180) / Math.PI,
    },
    destroyer,
    { ...CALM, windMs, windFromDeg },
    { ground: { ...LEVEL, ...slope } },
  );
  const [a, b] = [f.samples[0]!, f.samples.find((s) => s.t >= t - 1e-9)!];
  const [x, y, z] = [b.x - a.x, b.y - a.y, b.z - a.z + 0.5 * G * (b.t - a.t) ** 2];
  const [c, s] = [Math.cos(up + left), Math.sin(up + left)];
  // one of the two slopes is zero
  return up ? { along: x * c + z * s, off: z * c - x * s } : { along: y * c + z * s, off: z * c - y * s };
}

describe("wind over the ground", () => {
  it("runs along a side slope as along a level field", () => {
    for (const from of [90, 270])
      for (const sidePct of [-15, 15]) {
        const [level, sloped] = [afterAir({}, from), afterAir({ sidePct }, from)];
        expect(Math.abs(sloped.off - level.off)).toBeLessThan(0.02);
        expect(Math.abs(sloped.along - level.along)).toBeLessThan(0.02);
      }
  });
  it("against the throw: presses the disc down when it comes down a slope, lifts it when it comes up one", () => {
    // thrown along the slope. Air that stayed level would give 69, 69 and 63 m
    const [uphill, level, downhill] = [15, 0, -15].map(
      (uphillPct) =>
        simulate(
          { ...STARTER_THROW, speedMs: 27, launchDeg: 5.5 + (Math.atan(uphillPct / 100) * 180) / Math.PI },
          destroyer,
          { ...CALM, windMs: 8, windFromDeg: 0 },
          { ground: { ...LEVEL, uphillPct } },
        ).summary.carryM,
    ) as [number, number, number];
    expect(uphill).toBeLessThan(level - 5);
    expect(downhill).toBeGreaterThan(level);
  });
});

describe("a crown of leaves", () => {
  it("takes about a quarter of the speed of a drive, and a quarter to a third of its distance", () => {
    const t = { ...STARTER_THROW, wobbleDeg: 0, launchDeg: 10 };
    const free = simulate(t, destroyer, CALM);
    const y = free.samples.find((s) => s.x >= 30)!.y + 1.5;
    const tree = { x: 30, y, height: 18, crown: 3, kind: 0, mirrored: false, shade: 0 };
    const f = simulate(t, destroyer, CALM, { wood: new Wood([tree]) });
    expect(f.trees).toHaveLength(1);
    const { part, before, after } = f.trees[0]!;
    expect(part).toBe("leaves");
    expect(after / before).toBeGreaterThan(0.7);
    expect(after / before).toBeLessThan(0.78);
    expect(f.summary.carryM / free.summary.carryM).toBeGreaterThan(0.67);
    expect(f.summary.carryM / free.summary.carryM).toBeLessThan(0.77);
  });
});
