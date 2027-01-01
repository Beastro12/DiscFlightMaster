import { describe, expect, it } from "vitest";
import { DISCS, destroyer } from "../../src/data/discs";
import {
  type Cover,
  type GroundInput,
  LEVEL,
  SURFACES,
  simulate,
  type ThrowInput,
  terrain,
} from "../../src/physics";
import { HEIGHT_GLSL, hillLong } from "../../src/physics/terrain";
import { farthest } from "../../src/state/advice";
import { STARTER_THROW } from "../../src/state/fields";
import { CALM } from "./helpers";

const fly = (t: Partial<ThrowInput>, g: Partial<GroundInput>, air = {}) =>
  simulate({ ...STARTER_THROW, ...t }, destroyer, { ...CALM, ...air }, { ground: { ...LEVEL, ...g } });
const LANDS: Partial<GroundInput>[] = [
  { uphillPct: 12 },
  { uphillPct: -12 },
  { sidePct: 15 },
  { sidePct: -15, uphillPct: 6 },
  { teeM: 15 },
  { teeM: 30, uphillPct: -8, sidePct: 10 },
  { hillM: 8, hillAtM: 60, hillLongM: 70 },
  { hillM: -12, hillAtM: 50, hillLongM: 90, uphillPct: 4 },
  // longer than the room in front of it: it has to end before the tee
  { hillM: 10, hillAtM: 20, hillLongM: 150, sidePct: 8 },
];

describe("the end of the calculation", () => {
  it("is not taken for the end of the slide on a slope of ice", () => {
    const end = (g: Partial<GroundInput>) => fly({ speedMs: 24 }, g);
    expect(end({}).ended).toBe(true);
    const ice = end({ cover: "ice", uphillPct: -10 });
    expect([ice.landed, ice.ended]).toEqual([true, false]);
  });
});

describe("the lie of the land", () => {
  it("is level at the tee, and smooth: no steps and no kinks", () => {
    for (const g of LANDS) {
      const land = terrain({ ...LEVEL, ...g });
      expect(land.height(0, 0)).toBeCloseTo(0, 9);
      for (let x = -40; x < 320; x += 0.5)
        for (const y of [-120, -30, 0, 45, 99.9]) {
          const [a, b] = land.slope(x, y);
          expect(land.height(x + 0.01, y) - land.height(x, y)).toBeCloseTo(0.01 * a, 3);
          expect(land.height(x, y + 0.01) - land.height(x, y)).toBeCloseTo(0.01 * b, 3);
        }
    }
  });

  it("goes the way the numbers say: up ahead, down to the right, down from the tee", () => {
    expect(terrain({ ...LEVEL, uphillPct: 10 }).height(100, 0)).toBeCloseTo(10, 0);
    expect(terrain({ ...LEVEL, sidePct: 10 }).height(100, -20)).toBeCloseTo(-2, 6);
    expect(terrain({ ...LEVEL, teeM: 15 }).height(100, 0)).toBeCloseTo(-15, 6);
  });

  it("is drawn by the graphics chip exactly as it is flown over", () => {
    // the few words of GLSL in this function, as JavaScript
    const body = HEIGHT_GLSL.replace(/uniform vec3 \w+;/g, "")
      .replace(
        /^float (\w+)\((.*?)\)/gm,
        (_, name, args) => `function ${name}(${args.replace(/\b(float|vec2) /g, "")})`,
      )
      .replace(/\bfloat (\w+) =/g, "const $1 =");
    const words = {
      max: Math.max,
      abs: Math.abs,
      sign: Math.sign,
      cos: Math.cos,
      clamp: (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)),
      smoothstep: (a: number, b: number, v: number) => {
        const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
        return t * t * (3 - 2 * t);
      },
    };
    for (const g of LANDS) {
      const ground = { ...LEVEL, ...g };
      const land = { x: ground.uphillPct / 100, y: ground.sidePct / 100, z: ground.teeM };
      const hill = { x: ground.hillM, y: ground.hillAtM, z: hillLong(ground) };
      const landAt = new Function("land", "hill", ...Object.keys(words), `${body}; return landAt;`)(
        land,
        hill,
        ...Object.values(words),
      ) as (p: { x: number; y: number }) => number;
      const flown = terrain(ground);
      for (let x = -60; x < 400; x += 7.3)
        for (let y = -150; y < 150; y += 11.9) expect(landAt({ x, y })).toBeCloseTo(flown.height(x, y), 6);
    }
  });
});

describe("a hill or a valley", () => {
  const MIXED: Partial<ThrowInput>[] = [
    {},
    { launchDeg: 10 },
    { launchDeg: 14, hyzerDeg: 20 },
    { speedMs: 22 },
  ];

  it("a valley in front of a level landing changes next to nothing in calm air", () => {
    for (const t of MIXED) {
      const level = fly(t, {}).summary.carryM;
      const over = fly(t, { hillM: -10, hillAtM: 40, hillLongM: 60 }).summary.carryM;
      expect(Math.abs(over - level)).toBeLessThan(2);
    }
  });

  it("a hill higher than the path stops the disc on its near side, and a low one is flown over", () => {
    const high = fly({}, { hillM: 12, hillAtM: 60, hillLongM: 60 });
    expect(high.summary.landingZ).toBeGreaterThan(2);
    expect(high.summary.carryM).toBeLessThan(60);
    expect(fly({}, { hillM: 2, hillAtM: 60, hillLongM: 60 }).summary.carryM).toBeCloseTo(
      fly({}, {}).summary.carryM,
      1,
    );
  });

  it("wind is faster over the top and slower in a valley, near the ground only, and the same far away", () => {
    const top = terrain({ ...LEVEL, hillM: 10, hillAtM: 60, hillLongM: 100 });
    const [low] = top.over(60, 0);
    // building code: 1.45 H / L, with half the height reached 25 m from the top
    expect(low).toBeCloseTo((1.45 * 10) / 25, 6);
    expect(top.over(60, 15)[0]).toBeLessThan(0.3 * low);
    expect(top.over(140, 0)[0]).toBe(0);
    expect(terrain({ ...LEVEL, hillM: -10, hillAtM: 60, hillLongM: 100 }).over(60, 0)[0]).toBeCloseTo(
      -low,
      6,
    );
    // however steep, never more than H / L = 0.5 gives
    expect(terrain({ ...LEVEL, hillM: 25, hillAtM: 60, hillLongM: 30 }).over(60, 0)[0]).toBeCloseTo(0.725, 6);
  });
});

describe("throws over it", () => {
  it("level ground changes nothing at all", () => {
    const plain = simulate(STARTER_THROW, destroyer, { ...CALM, windMs: 4, windFromDeg: 40 });
    expect(fly({}, {}, { windMs: 4, windFromDeg: 40 })).toEqual(plain);
  });

  it("a slope to the right for a right hand is one to the left for a left hand", () => {
    const right = fly({}, { sidePct: 12, uphillPct: -5, teeM: 4 });
    const left = fly({ hand: "left" }, { sidePct: -12, uphillPct: -5, teeM: 4 });
    expect(left.samples.length).toBe(right.samples.length);
    expect(left.summary.landingY).toBeCloseTo(-right.summary.landingY, 6);
    expect(left.samples.at(-1)!.x).toBeCloseTo(right.samples.at(-1)!.x, 6);
  });

  it("the disc lands on the ground, never flies through it, and stops on it", () => {
    for (const g of LANDS) {
      const land = terrain({ ...LEVEL, ...g });
      const f = fly({}, g);
      for (const s of f.samples) expect(s.z - land.height(s.x, s.y)).toBeGreaterThan(-0.02);
      const [touch, end] = [f.samples[f.landIndex]!, f.samples.at(-1)!];
      expect(touch.z - land.height(touch.x, touch.y)).toBeLessThan(0.15);
      expect(end.speed).toBe(0);
      expect(f.summary.landingZ).toBeCloseTo(land.height(touch.x, touch.y), 1);
    }
  });

  it("a slope plays about three times its climb, as course designers count", () => {
    const from = { ...STARTER_THROW, wobbleDeg: 0 };
    for (const id of ["destroyer", "teebird"]) {
      const disc = DISCS[id]!;
      const level = farthest(disc, from, { air: CALM });
      for (const uphillPct of [-8, 8]) {
        const ground = { ...LEVEL, uphillPct };
        const b = farthest(
          disc,
          { ...from, launchDeg: from.launchDeg + uphillPct / 2 },
          { air: CALM, ground },
        );
        const t = { ...from, launchDeg: b.launchDeg, hyzerDeg: b.hyzerDeg };
        const { landingZ } = simulate(t, disc, CALM, { ground, skip: false }).summary;
        const factor = (level.carry - b.carry) / landingZ;
        expect(factor, `${id} ${uphillPct}`).toBeGreaterThan(2);
        expect(factor, `${id} ${uphillPct}`).toBeLessThan(4);
      }
    }
  });
});

describe("what it lands on", () => {
  const covers = Object.keys(SURFACES) as Cover[];
  const slide = (cover: Cover) => {
    const f = fly({}, { cover });
    const [a, b] = [f.samples[f.landIndex]!, f.samples.at(-1)!];
    return Math.hypot(b.x - a.x, b.y - a.y);
  };
  it("does not change the flight, only what comes after: snow stops a disc, ice does not", () => {
    const far = covers.map((cover) => fly({}, { cover }).summary.carryM);
    expect(Math.max(...far) - Math.min(...far)).toBeLessThan(1);
    const order: Cover[] = ["snow", "long", "grass", "hard", "ice"];
    const m = order.map(slide);
    for (let i = 1; i < m.length; i++) expect(m[i]!, order[i]).toBeGreaterThan(m[i - 1]!);
    expect(m[0]).toBeLessThan(3);
  });

  // steeper than about 8 % a disc on ice slides on for good, as it should
  it("every ordinary throw comes to rest on every ground, also on gentle slopes", () => {
    for (const cover of covers)
      for (let k = 0; k < 14; k++) {
        const r = (j: number) => Math.abs(Math.sin(k * 7.13 + j * 3.77));
        const f = fly(
          { speedMs: 15 + 18 * r(1), hyzerDeg: 60 * r(2) - 25, launchDeg: 18 * r(3), noseDeg: 8 * r(4) - 4 },
          { cover, uphillPct: 8 * r(5) - 4, sidePct: 8 * r(6) - 4 },
        );
        expect(f.samples.at(-1)!.speed, `${cover} ${k}`).toBe(0);
      }
  });
});
