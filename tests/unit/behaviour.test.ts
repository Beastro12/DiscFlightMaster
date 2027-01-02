import { describe, expect, it } from "vitest";
import { destroyer } from "../../src/data/discs";
import { collide, press, SURFACES } from "../../src/physics/ground";
import { BARK } from "../../src/physics/trees";
import { STARTER_THROW } from "../../src/state/fields";
import { CALM, fly, MPH, REF } from "./helpers";

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

describe("same input, same flight", () => {
  it("is deterministic", () => {
    const t = { wobbleDeg: 6, hyzerDeg: 7 };
    expect(fly(destroyer, t, {}, { skip: true })).toEqual(fly(destroyer, t, {}, { skip: true }));
  });

  it("mirrors hands and throw types exactly", () => {
    const t = { hyzerDeg: 10, wobbleDeg: 5, noseDeg: 2 };
    const wind = { windMs: 4, windFromDeg: 70 };
    const mirrored = { windMs: 4, windFromDeg: -70 };
    const o = { skip: true };
    const rhbh = fly(destroyer, t, wind, o);
    const lhbh = fly(destroyer, { ...t, hand: "left" }, mirrored, o);
    const rhfh = fly(destroyer, { ...t, throwType: "forehand" }, mirrored, o);
    const lhfh = fly(destroyer, { ...t, hand: "left", throwType: "forehand" }, wind, o);
    expect(lhfh).toEqual(rhbh);
    expect(rhfh).toEqual(lhbh);
    rhbh.samples.forEach((s, i) => {
      const q = lhbh.samples[i]!;
      expect(q.x).toBe(s.x);
      expect(q.y + s.y).toBe(0);
      expect(q.z).toBe(s.z);
      expect(q.spin + s.spin).toBe(0);
    });
  });
});

describe("aim", () => {
  const t = { hyzerDeg: 10, wobbleDeg: 5, noseDeg: 2 };
  it("turns the whole flight and changes nothing else", () => {
    const straight = fly(destroyer, t, {}, { skip: true });
    const right = fly(destroyer, { ...t, aimDeg: 25 }, {}, { skip: true });
    const [c, s] = [Math.cos((25 * Math.PI) / 180), Math.sin((25 * Math.PI) / 180)];
    expect(right.samples.length).toBe(straight.samples.length);
    for (let i = 0; i < straight.samples.length; i += 50) {
      const [a, b] = [straight.samples[i]!, right.samples[i]!];
      expect(b.x).toBeCloseTo(a.x * c + a.y * s, 6);
      expect(b.y).toBeCloseTo(a.y * c - a.x * s, 6);
      expect(b.z).toBeCloseTo(a.z, 6);
    }
    expect(right.summary.carryM).toBeCloseTo(straight.summary.carryM, 6);
    expect(right.samples[20]!.y).toBeLessThan(0);
  });
  it("leaves the wind with the field: aiming 90 degrees right turns a wind from the right into a headwind", () => {
    const head = fly(destroyer, t, { windMs: 5, windFromDeg: 0 });
    const aimed = fly(destroyer, { ...t, aimDeg: 90 }, { windMs: 5, windFromDeg: 90 });
    expect(aimed.summary.carryM).toBeCloseTo(head.summary.carryM, 6);
    expect(aimed.summary.apexM).toBeCloseTo(head.summary.apexM, 6);
  });
});

describe("trends", () => {
  // with a little hyzer and on the way: a disc that has turned over dives, and its landing hides what made it turn
  const hyzerDeg = 6;
  const out40 = (t: Parameters<typeof fly>[1], air = {}) =>
    fly(destroyer, { hyzerDeg, ...t }, air).samples.find((p) => p.x >= 40)!.y;
  const end = (spinRpm: number) => out40({ spinRpm });
  it("more spin gives less turn", () => {
    expect(end(1500)).toBeGreaterThan(end(1100));
    expect(end(1100)).toBeGreaterThan(end(800));
  });

  it("more nose-up gives more drag, a higher and shorter flight", () => {
    const runs = [0, 2, 4, 6].map((noseDeg) => fly(destroyer, { noseDeg }));
    const loss = runs.map((f) => REF.speedMs - f.samples.find((s) => s.t >= 0.5)!.speed);
    for (let i = 1; i < runs.length; i++) {
      expect(loss[i]!).toBeGreaterThan(loss[i - 1]!);
      expect(runs[i]!.summary.apexM).toBeGreaterThan(runs[i - 1]!.summary.apexM);
      expect(runs[i]!.summary.carryM).toBeLessThan(runs[i - 1]!.summary.carryM);
    }
  });

  it("more speed gives more turn", () => {
    const left = [50, 60, 70].map((mph) => out40({ speedMs: mph * MPH }));
    expect(left[1]!).toBeLessThan(left[0]!);
    expect(left[2]!).toBeLessThan(left[1]!);
  });

  it("a headwind adds turn and a tailwind removes it", () => {
    const calm = out40({});
    expect(out40({}, { windMs: 4, windFromDeg: 0 })).toBeLessThan(calm);
    expect(out40({}, { windMs: 4, windFromDeg: 180 })).toBeGreaterThan(calm);
  });

  it("wind from the left pushes the disc right", () => {
    const calm = fly(destroyer).summary.landingY;
    expect(fly(destroyer, {}, { windMs: 4, windFromDeg: 270 }).summary.landingY).toBeLessThan(calm);
  });

  it("thin air slows the disc less and turns it less", () => {
    const low = fly(destroyer);
    const high = fly(destroyer, {}, { elevationM: 2500 });
    const speedAt = (f: typeof low) => f.samples.find((s) => s.t >= 2)!.speed;
    expect(speedAt(high)).toBeGreaterThan(speedAt(low));
    expect(high.summary.maxRightM).toBeLessThan(low.summary.maxRightM);
  });

  it("wobble dies out and costs speed", () => {
    const f = fly(destroyer, { wobbleDeg: 10, hyzerDeg });
    const clean = fly(destroyer, { hyzerDeg });
    const at = (t: number, x: typeof f) => x.samples.find((s) => s.t >= t)!;
    expect(f.samples[0]!.wobbleDeg).toBeCloseTo(10, 6);
    expect(at(0.15, f).wobbleDeg).toBeGreaterThan(3);
    expect(at(1.5, f).wobbleDeg).toBeLessThan(1.5);
    expect(out40({ wobbleDeg: 10 })).toBeLessThan(out40({}) - 0.1);
    expect(fly(destroyer, { wobbleDeg: 20, hyzerDeg }).summary.carryM).toBeLessThan(
      0.97 * clean.summary.carryM,
    );
    expect(at(1, f).speed).toBeLessThan(at(1, clean).speed);
  });

  it("spin decays slowly", () => {
    const f = fly(destroyer);
    const kept = f.samples[f.landIndex]!.spin / f.samples[0]!.spin;
    expect(kept).toBeGreaterThan(0.7);
    expect(kept).toBeLessThan(0.98);
  });
});

// What four Destroyers did at a laser range finder, and throws like the filmed ones. See docs/DISCS.md
describe("Destroyer behaviour", () => {
  it("fades when thrown slowly and turns over when thrown fast, both flat", () => {
    const flat = (mph: number) =>
      fly(destroyer, { speedMs: mph * MPH, spinRpm: 20 * mph, launchDeg: 10, heightM: 1.5 }).summary;
    for (const mph of [40, 50]) expect(flat(mph).landingY).toBeGreaterThan(3);
    expect(flat(70).landingY).toBeLessThan(-25);
  });

  it("99 km/h with hyzer goes about as far as the laser says, 122 to 125 m in a light headwind", () => {
    const s = fly(
      destroyer,
      { ...STARTER_THROW, speedMs: 99 / 3.6, launchDeg: 9, noseDeg: 0, hyzerDeg: 12 },
      { windMs: 1, windFromDeg: 0 },
      { skip: true },
    ).summary;
    expect(s.totalM).toBeGreaterThan(112);
    expect(s.totalM).toBeLessThan(136);
    expect(s.airTimeS).toBeGreaterThan(5);
    // three measured throws of 89 to 106 m hung 5.6 to 6.1 s, a second longer than the model
    expect(s.airTimeS).toBeLessThan(9.5);
  });

  it("where a wobble starts in its cone hardly matters", () => {
    const ends = [0, 60, 120, 180, 240, 300].map(
      (wobbleStartDeg) => fly(destroyer, { wobbleDeg: 5 }, CALM, { wobbleStartDeg }).summary.landingY,
    );
    expect(Math.max(...ends) - Math.min(...ends)).toBeLessThan(2);
  });
});

describe("ground", () => {
  const energy = (d: typeof destroyer, q: { speed: number; z: number; spin: number }) =>
    d.massKg * (q.speed ** 2 / 2 + 9.81 * q.z) + (d.massKg * d.inertiaPerMass.axial * q.spin ** 2) / 2;

  it("does not change the carry, adds ground distance and comes to rest", () => {
    const f = fly(destroyer, {}, CALM, { skip: true });
    expect(f.summary.carryM).toBeCloseTo(fly(destroyer).summary.carryM, 9);
    expect(f.summary.totalM).toBeGreaterThan(f.summary.carryM);
    expect(f.samples.at(-1)!.speed).toBe(0);
    expect(f.samples.at(-1)!.nz).toBeCloseTo(1, 9);
  });

  it("an upside-down landing stays upside down", () => {
    const f = fly(destroyer, { speedMs: 35.8, noseDeg: -5, hyzerDeg: -40 }, CALM, { skip: true });
    expect(f.samples[f.landIndex]!.nz).toBeLessThan(0);
    expect(f.samples.at(-1)!.nz).toBeCloseTo(-1, 9);
  });

  it("a hit on a trunk never adds energy and pushes the disc away", () => {
    const { massKg: m, inertiaPerMass: i, diameterM, heightM } = destroyer;
    const body = { m, It: m * i.transverse, Iz: m * i.axial, radius: diameterM / 2, height: heightM };
    const total = (s: Float64Array) =>
      (m * (s[3]! ** 2 + s[4]! ** 2 + s[5]! ** 2) +
        body.It * (s[9]! ** 2 + s[10]! ** 2 + s[11]! ** 2) +
        body.Iz * s[12]! ** 2) /
      2;
    for (let k = 0; k < 400; k++) {
      const r = (j: number) => Math.sin(k * 12.9898 + j * 78.233);
      const tilt = Math.abs(r(1)) * 1.5;
      const az = r(2) * 3;
      const n = [Math.sin(tilt) * Math.cos(az), Math.sin(tilt) * Math.sin(az), Math.cos(tilt)];
      const side = [-Math.sin(az), Math.cos(az), 0].map((v) => v * r(3) * 20);
      const s = Float64Array.from([
        0,
        0,
        0.1,
        r(4) * 25,
        r(5) * 25,
        -Math.abs(r(6)) * 10,
        ...n,
        ...side,
        r(7) * 150,
        0,
      ]);
      const before = total(s);
      const push = collide(s, body, BARK);
      expect(push).toBeGreaterThanOrEqual(0);
      expect(total(s)).toBeLessThanOrEqual(before + 1e-9);
    }
  });

  it("a touch of the soft ground never adds energy, on any cover", () => {
    const { massKg: m, inertiaPerMass: i, diameterM, heightM } = destroyer;
    const body = { m, It: m * i.transverse, Iz: m * i.axial, radius: diameterM / 2, height: heightM };
    const moving = (s: Float64Array) =>
      (m * (s[3]! ** 2 + s[4]! ** 2 + s[5]! ** 2) +
        body.It * (s[9]! ** 2 + s[10]! ** 2 + s[11]! ** 2) +
        body.Iz * s[12]! ** 2) /
      2;
    for (const on of Object.values(SURFACES))
      for (let k = 0; k < 60; k++) {
        const r = (j: number) => Math.sin(k * 12.9898 + j * 78.233);
        const tilt = Math.abs(r(1)) * 1.5;
        const az = r(2) * 3;
        const n = [Math.sin(tilt) * Math.cos(az), Math.sin(tilt) * Math.sin(az), Math.cos(tilt)];
        const low = body.radius * Math.sin(tilt) + (body.height / 2) * Math.cos(tilt);
        const v = [r(4) * 25, r(5) * 25, -1 - Math.abs(r(6)) * 8];
        const s = Float64Array.from([0, 0, low + 0.002, ...v, ...n, 0, 0, 0, r(7) * 150, 0]);
        const before = moving(s);
        let touched = false;
        // followed from just above the ground until it is off it again. The ground gives back no more than it took
        for (let j = 0; j < 400; j++) {
          const h = 1e-4;
          touched = press(s, s[2]!, body, on, h) || touched;
          for (const a of [0, 1, 2]) s[a] = s[a]! + s[a + 3]! * h;
          const w = [s[9]!, s[10]!, s[11]!];
          const q = [s[6]!, s[7]!, s[8]!];
          const turned = [0, 1, 2].map(
            (a) => q[a]! + h * (w[(a + 1) % 3]! * q[(a + 2) % 3]! - w[(a + 2) % 3]! * q[(a + 1) % 3]!),
          );
          const size = Math.hypot(...turned);
          for (const a of [0, 1, 2]) s[6 + a] = turned[a]! / size;
        }
        expect(touched).toBe(true);
        expect(moving(s)).toBeLessThan(before * 1.0001);
      }
  });

  it("takes some thousandths of a second, and sinks in by millimetres", () => {
    const f = fly(destroyer, { hyzerDeg: 25 }, CALM, { skip: true, dt: 1e-4, sampleEvery: 1 });
    const after = f.samples.slice(f.landIndex, f.landIndex + 1000);
    const low = after.map(
      (q) => q.z - (destroyer.diameterM / 2) * Math.sqrt(1 - q.nz * q.nz) - (destroyer.heightM / 2) * q.nz,
    );
    const out = low.findIndex((v, i) => i > 3 && v > 0);
    expect(out).toBeGreaterThan(20);
    expect(out).toBeLessThan(400);
    expect(Math.min(...low)).toBeLessThan(-0.002);
    expect(Math.min(...low)).toBeGreaterThan(-0.04);
  });

  it("every ordinary throw comes to rest", () => {
    for (let k = 0; k < 60; k++) {
      const r = (j: number) => Math.abs(Math.sin(k * 7.13 + j * 3.77));
      const f = fly(
        destroyer,
        {
          speedMs: 15 + 18 * r(1),
          hyzerDeg: 60 * r(2) - 25,
          launchDeg: 18 * r(3),
          noseDeg: 8 * r(4) - 4,
          spinRpm: 600 + 900 * r(5),
        },
        CALM,
        { skip: true },
      );
      const end = f.samples.at(-1)!;
      expect(end.speed).toBe(0);
      expect(energy(destroyer, end)).toBeLessThan(energy(destroyer, f.samples[0]!));
    }
  });
});

describe("extreme inputs", () => {
  it("always gives finite numbers", () => {
    for (const speedMs of [0.1, 5, 45])
      for (const noseDeg of [-30, 0, 30])
        for (const hyzerDeg of [-90, 0, 90])
          for (const spinRpm of [0, 100, 3000]) {
            const f = fly(
              destroyer,
              { speedMs, noseDeg, hyzerDeg, spinRpm, launchDeg: 60, wobbleDeg: 25 },
              { windMs: 20, windFromDeg: 180 },
              { skip: true },
            );
            const last = f.samples[f.samples.length - 1]!;
            expect(
              Number.isFinite(last.x + last.y + last.z + last.spin + mean([last.nx, last.ny, last.nz])),
            ).toBe(true);
          }
  });
});
