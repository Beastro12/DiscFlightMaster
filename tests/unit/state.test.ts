import { describe, expect, it } from "vitest";
import { DISCS } from "../../src/data/discs";
import { simulate } from "../../src/physics";
import { decode, encode, type Shared } from "../../src/state/codec";
import {
  AIR_FIELDS,
  COVERS,
  DEFAULT_AIR,
  DEFAULT_GROUND,
  DEFAULT_THROW,
  PARTS,
  PLACES,
  placeOf,
  sameLand,
  THROW_FIELDS,
  wobbleReading,
} from "../../src/state/fields";
import { sampleAt } from "../../src/state/sampling";
import { quantity, show, showSide } from "../../src/state/units";

const flight = (name: string) => ({
  name,
  discId: "destroyer",
  throw: {
    ...DEFAULT_THROW,
    hyzerDeg: -7.5,
    aimDeg: 12.5,
    throwType: "forehand" as const,
    hand: "left" as const,
    wobbleDeg: 4,
  },
  air: { ...DEFAULT_AIR, windMs: 3.2, windFromDeg: 135 },
  ground: {
    cover: "snow" as const,
    uphillPct: -7.5,
    sidePct: 12,
    teeM: 3,
    hillM: -6,
    hillAtM: 45,
    hillLongM: 55,
    basketM: 92,
    basketSideM: -8,
    gapM: 14,
    mandoM: 40,
    mandoSideM: 9,
  },
});

describe("share link", () => {
  const shared: Shared = {
    units: "imperial",
    flights: [flight("Tee 1 & ~odd=name# åäö %"), flight("Second")],
  };

  it("gives back the same throws and the same flight", () => {
    const back = decode(`#${encode(shared)}`)!;
    expect(back.problems).toEqual([]);
    expect(back.units).toBe("imperial");
    expect(back.flights).toEqual(shared.flights);
    const [f, g] = [shared.flights[0]!, back.flights[0]!];
    const a = simulate(f.throw, DISCS.destroyer!, f.air, { ground: f.ground });
    const b = simulate(g.throw, DISCS.destroyer!, g.air, { ground: g.ground });
    expect(b).toEqual(a);
  });

  it("keeps odd values such as 60 mph close enough not to move the landing", () => {
    const f = { ...flight("x"), throw: { ...DEFAULT_THROW, speedMs: 63.7 * 0.44704, noseDeg: 1 / 3 } };
    const back = decode(encode({ units: "metric", flights: [f] }))!.flights[0]!;
    const a = simulate(f.throw, DISCS.destroyer!, f.air).summary.carryM;
    const b = simulate(back.throw, DISCS.destroyer!, back.air).summary.carryM;
    expect(Math.abs(a - b)).toBeLessThan(0.01);
  });

  it("limits values that are out of range and says so", () => {
    const text = encode(shared).replace("~26.8224~", "~9999~");
    const d = decode(text)!;
    expect(d.flights[0]!.throw.speedMs).toBe(42);
    expect(d.problems.join(" ")).toMatch(/speed was out of range/);
  });

  it("keeps every place and every kind of ground", () => {
    for (const [cover] of COVERS) {
      const f = { ...flight("x"), ground: { ...DEFAULT_GROUND, cover } };
      expect(decode(encode({ units: "metric", flights: [f] }))!.flights[0]!.ground.cover).toBe(cover);
    }
    for (const p of PLACES) expect(placeOf(p.air, p.ground)?.name).toBe(p.name);
    expect(new Set(PLACES.map((p) => p.name)).size).toBe(PLACES.length);
  });

  it("still reads links from before hill, basket and trees: none of them, and nothing to complain about", () => {
    const d = decode("v=1&u=m&f=Old~destroyer~BRl~26.8224~1100~9~0~4~2~1~3~90~100~20~5~-6~12~3")!;
    expect(d.problems).toEqual([]);
    expect(d.flights[0]!.ground).toEqual({
      ...DEFAULT_GROUND,
      cover: "long",
      uphillPct: -6,
      sidePct: 12,
      teeM: 3,
    });
  });

  it("knows a place again whatever is set for a part that is switched off", () => {
    const off = { ...DEFAULT_GROUND, hillAtM: 99, hillLongM: 33, basketSideM: 12 };
    expect(placeOf(DEFAULT_AIR, off)?.name).toBe(PLACES[0]!.name);
    expect(sameLand(off, DEFAULT_GROUND)).toBe(true);
    for (const part of PARTS)
      expect(sameLand({ ...DEFAULT_GROUND, ...part.first }, DEFAULT_GROUND)).toBe(false);
  });

  it("still reads links from before the slopes: level grass, and nothing to complain about", () => {
    const d = decode("v=1&u=m&f=Old~destroyer~BR~26.8224~1100~9~0~4~2~1~3~90~100~20~5")!;
    expect(d.problems).toEqual([]);
    expect(d.flights[0]!.throw.aimDeg).toBe(5);
    expect(d.flights[0]!.ground).toEqual(DEFAULT_GROUND);
  });

  it("still reads links from before the aim: straight ahead, and nothing to complain about", () => {
    const d = decode("v=1&u=m&f=Old~destroyer~BR~26.8224~1100~9~0~4~2~1~3~90~100~20")!;
    expect(d.problems).toEqual([]);
    expect(d.flights[0]!.throw).toEqual({ ...DEFAULT_THROW, hyzerDeg: 4, wobbleDeg: 2 });
    expect(d.flights[0]!.air).toEqual({ windMs: 3, windFromDeg: 90, elevationM: 100, temperatureC: 20 });
  });

  // Links as they were really sent. Never change one. After a new input, add the link of the day before
  it.each([
    "v=1&u=m&f=x~destroyer~BRg~26.8224~1100~9~0~4~2~1~3~90~100~20~5~8~-3~2",
    "v=1&u=m&f=x~destroyer~BRg~26.8224~1100~9~0~4~2~1~3~90~100~20~5~8~-3~2~6~60~80~95~-4~14",
    "v=1&u=m&f=x~destroyer~BRg~26.8224~1100~9~0~4~2~1~3~90~100~20~5~8~-3~2~6~60~80~95~-4~14~45~-10",
  ])("still reads a link that was sent out: %s", (link) => {
    const d = decode(link)!;
    expect(d.problems).toEqual([]);
    const sent = link.split("~").slice(15).map(Number);
    const all = (g: typeof DEFAULT_GROUND) => [
      ...[g.uphillPct, g.sidePct, g.teeM, g.hillM, g.hillAtM, g.hillLongM],
      ...[g.basketM, g.basketSideM, g.gapM, g.mandoM, g.mandoSideM],
    ];
    // what the link does not know is as on an empty field
    expect(all(d.flights[0]!.ground)).toEqual([...sent, ...all(DEFAULT_GROUND).slice(sent.length)]);
  });

  it("survives broken links", () => {
    expect(decode("#validation")).toBeNull();
    expect(decode("")).toBeNull();
    expect(decode("#v=9&f=a")!.problems).toHaveLength(1);
    for (const bad of ["v=1&f=%E0%A4%A", "v=1&f=a~b", "v=1&f=", "v=1", "v=1&f=x~__proto__~BR~~~~~~~~~~~"]) {
      const d = decode(bad)!;
      for (const f of d.flights) for (const v of Object.values(f.throw)) expect(v).not.toBeNaN();
      if (bad !== "v=1") expect(d.problems.length).toBeGreaterThan(0);
    }
  });

  it("reads five throws at most", () => {
    const text = encode({ units: "metric", flights: [flight("a")] });
    const f = text.slice(text.indexOf("&f="));
    const d = decode(text + f.repeat(6))!;
    expect(d.flights).toHaveLength(5);
    expect(d.problems[0]).toMatch(/holds 7 throws/);
  });
});

describe("wobble scale", () => {
  it("reads the way players judge it", () => {
    expect([1, 2.5, 4, 5, 10].map(wobbleReading)).toEqual([
      "Elite",
      "Great",
      "Good to decent",
      "Bad",
      "Really bad",
    ]);
  });
});

describe("units", () => {
  it("convert there and back", () => {
    for (const u of ["metric", "imperial"] as const)
      for (const f of [...THROW_FIELDS, ...AIR_FIELDS]) {
        const q = quantity(f.kind, u);
        expect(q.toSi(q.toShown(f.max))).toBeCloseTo(f.max, 9);
      }
  });
  it("read well", () => {
    expect(show("speed", "imperial", 26.8224)).toBe("60\u00a0mph");
    expect(show("distance", "imperial", 106.68)).toBe("350\u00a0ft");
    expect(show("height", "metric", -0.001, 1)).toBe("0.0\u00a0m");
    expect(showSide("metric", 0.2)).toBe("on line");
    expect(showSide("metric", -4)).toBe("4\u00a0m right");
  });
});

describe("playback samples", () => {
  const f = simulate(DEFAULT_THROW, DISCS.destroyer!, DEFAULT_AIR);
  it("hold still outside the flight and blend inside", () => {
    expect(sampleAt(f, -1)).toEqual(f.samples[0]);
    expect(sampleAt(f, 999)).toEqual(f.samples[f.samples.length - 1]);
    const a = f.samples[100]!;
    const b = f.samples[101]!;
    expect(sampleAt(f, (a.t + b.t) / 2).x).toBeCloseTo((a.x + b.x) / 2, 9);
    expect(sampleAt(f, b.t).x).toBeCloseTo(b.x, 9);
  });
});
