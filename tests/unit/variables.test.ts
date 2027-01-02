import { describe, expect, it, vi } from "vitest";
import { DISCS, destroyer, fullName, shortName } from "../../src/data/discs";
import {
  baseOf,
  discOf,
  GRAMS,
  isDisc,
  makeOf,
  ownId,
  plainId,
  WORN,
  withMake,
} from "../../src/data/discs/own";
import { LEVEL, shelter, simulate } from "../../src/physics";
import { decode, encode } from "../../src/state/codec";
import { DEFAULT_AIR, DEFAULT_GROUND, STARTER_THROW, speedReading } from "../../src/state/fields";
import { blown, gusty, rangeOf, whyWide } from "../../src/state/range";
import { kindOf } from "../../src/state/shots";

vi.stubGlobal("matchMedia", () => ({ matches: false }));

describe("weight and wear", () => {
  const worn = withMake("destroyer", { grams: 160, worn: 2 });

  it("are part of the disc, so a link carries them", () => {
    const flight = {
      name: "a",
      discId: worn,
      throw: STARTER_THROW,
      air: DEFAULT_AIR,
      ground: DEFAULT_GROUND,
    };
    const back = decode(encode({ units: "metric", flights: [flight] }))!;
    expect(back.problems).toEqual([]);
    expect(back.flights[0]!.discId).toBe(worn);
    expect(makeOf(worn)).toEqual({ grams: 160, worn: 2 });
    expect(discOf(worn).massKg).toBe(0.16);
    expect([plainId(worn), baseOf(worn)]).toEqual(["destroyer", "destroyer"]);
    expect(shortName(discOf(worn))).toBe("Destroyer");
    expect(fullName(discOf(worn))).toBe("Destroyer, 160 g, worn");
  });

  it("go back to the plain disc", () => {
    expect(withMake(worn, makeOf("destroyer"))).toBe("destroyer");
    expect(makeOf("destroyer")).toEqual({ grams: 175, worn: 0 });
  });

  it("also work on a disc set on own throws", () => {
    const own = ownId(destroyer, { ...destroyer.adjust, clScale: destroyer.adjust.clScale + 0.02 });
    const id = withMake(own, { worn: 1 });
    expect(plainId(id)).toBe(own);
    expect(baseOf(id)).toBe("destroyer");
    expect(discOf(id).adjust.clScale).toBe(discOf(own).adjust.clScale);
    expect(fullName(discOf(id))).toBe("My Destroyer, broken in");
  });

  it("are refused when a link holds nonsense", () => {
    for (const bad of [
      "destroyer@",
      "destroyer@160",
      "destroyer@160w",
      "destroyer@160w9",
      "destroyer@160w1.5",
      "destroyer@60w1",
      "destroyer@900w0",
      "destroyer@160w1@160w1",
      "judge@160w1",
      "@160w1",
    ])
      expect(isDisc(bad), bad).toBe(false);
  });

  it("turn a disc more: lighter, and each step of wear", () => {
    const end = (id: string) =>
      simulate({ ...STARTER_THROW, hyzerDeg: 2 }, discOf(id), DEFAULT_AIR).samples.find((p) => p.x >= 40)!.y;
    expect(end(withMake("destroyer", { grams: 150 }))).toBeLessThan(end("destroyer"));
    for (let w = WORN.min; w < WORN.max; w++)
      expect(end(withMake("teebird", { worn: w + 1 }))).toBeLessThan(end(withMake("teebird", { worn: w })));
    for (const grams of [GRAMS.min, GRAMS.max]) expect(isDisc(withMake("roc", { grams }))).toBe(true);
  });
});

describe("the wind", () => {
  it("is weaker between trees, and weakest in a narrow lane", () => {
    const at = (gapM: number) => shelter({ ...LEVEL, gapM });
    expect(at(0)).toBe(1);
    expect(at(4)).toBeGreaterThan(0.25);
    expect(at(4)).toBeLessThan(at(12));
    expect(at(12)).toBeLessThan(at(40));
    expect(at(200)).toBe(1);
  });

  it("comes in gusts that cancel out, and not at all in calm air", () => {
    const wind = { ...DEFAULT_AIR, windMs: 6, windFromDeg: 0 };
    const parts = Array.from({ length: 9 }, (_, i) => [gusty(wind, i, 1), gusty(wind, i, -1)]).flat();
    const along = parts.map((a) => a.windMs * Math.cos((a.windFromDeg * Math.PI) / 180));
    const mean = along.reduce((a, b) => a + b) / along.length;
    const sd = Math.sqrt(along.reduce((a, b) => a + (b - mean) ** 2, 0) / along.length);
    expect(mean).toBeCloseTo(6, 6);
    expect(sd / 6).toBeCloseTo(0.17, 2);
    expect(blown(DEFAULT_AIR, 2, 2)).toEqual(DEFAULT_AIR);
  });

  it("widens the range, and the range says so", () => {
    const calm = rangeOf(destroyer, STARTER_THROW, DEFAULT_AIR, LEVEL);
    const air = { ...DEFAULT_AIR, windMs: 7 };
    const wind = rangeOf(destroyer, STARTER_THROW, air, LEVEL);
    expect(wind.carry.high - wind.carry.low).toBeGreaterThan(calm.carry.high - calm.carry.low);
    // one that does not turn over in this wind
    const zone = DISCS.zone!;
    const t = { ...STARTER_THROW, launchDeg: 9 };
    const why = (windMs: number) => {
      const at = { ...DEFAULT_AIR, windMs };
      const range = rangeOf(zone, t, at, LEVEL);
      return whyWide(range, simulate(t, zone, at, { ground: LEVEL }), true, windMs);
    };
    expect(why(0)).toBeNull();
    expect(why(10)).toBe("Gusts move this throw a lot");
  });
});

it("a speed above every flight the discs are set on is called rough", () => {
  expect(speedReading(31)).toBeUndefined();
  expect(speedReading(34)).toContain("rough");
});

it("lines have the name a player would give them, also mirrored", () => {
  const named = (disc: string, t: Partial<typeof STARTER_THROW>) => {
    const full = { ...STARTER_THROW, noseDeg: 0, launchDeg: 9, ...t };
    return kindOf(simulate(full, DISCS[disc]!, DEFAULT_AIR, { ground: LEVEL }), full);
  };
  expect(named("firebird", { hyzerDeg: 20 })).toBe("hyzer");
  expect(named("firebird", { hyzerDeg: -8, launchDeg: 12 })).toBe("flex");
  expect(named("roadrunner", { hyzerDeg: 0 })).toBe("turnover");
  expect(named("buzzz", { speedMs: 21, spinRpm: 1000, hyzerDeg: 0, launchDeg: 6 })).toBe("straight");
  for (const disc of Object.keys(DISCS))
    for (const hyzerDeg of [-20, 0, 20])
      expect(named(disc, { hyzerDeg, throwType: "forehand", aimDeg: 10 })).toBe(
        named(disc, { hyzerDeg, aimDeg: -10 }),
      );
});
