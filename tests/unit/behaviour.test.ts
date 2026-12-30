import { describe, expect, it } from "vitest";
import { destroyer, wraith } from "../../src/data/discs";
import { CALM, FT, fly, MPH, REF } from "./helpers";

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

describe("trends", () => {
  const right = (rpm: number) => fly(destroyer, { spinRpm: rpm, noseDeg: -3 }).summary.maxRightM;
  it("more spin gives less turn", () => {
    expect(right(1500)).toBeLessThan(right(1100));
    expect(right(1100)).toBeLessThan(right(800));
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
    const r = [50, 60, 70].map((mph) => fly(destroyer, { speedMs: mph * MPH }).summary.maxRightM);
    expect(r[1]!).toBeGreaterThan(r[0]!);
    expect(r[2]!).toBeGreaterThan(r[1]!);
  });

  it("a headwind adds turn and a tailwind removes it", () => {
    const calm = fly(destroyer).summary.maxRightM;
    expect(fly(destroyer, {}, { windMs: 4, windFromDeg: 0 }).summary.maxRightM).toBeGreaterThan(calm);
    expect(fly(destroyer, {}, { windMs: 4, windFromDeg: 180 }).summary.maxRightM).toBeLessThan(calm);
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
    const f = fly(destroyer, { wobbleDeg: 10 });
    const clean = fly(destroyer);
    const at = (t: number, x: typeof f) => x.samples.find((s) => s.t >= t)!;
    expect(f.samples[0]!.wobbleDeg).toBeCloseTo(10, 6);
    expect(at(0.2, f).wobbleDeg).toBeLessThan(5);
    expect(at(1, f).wobbleDeg).toBeLessThan(1);
    expect(at(1, f).speed).toBeLessThan(at(1, clean).speed);
  });

  it("spin decays slowly", () => {
    const f = fly(destroyer);
    const kept = f.samples[f.landIndex]!.spin / f.samples[0]!.spin;
    expect(kept).toBeGreaterThan(0.7);
    expect(kept).toBeLessThan(0.98);
  });
});

describe("Destroyer calibration (design target, not a measurement)", () => {
  it("60 mph carries 350 ft within 10 ft, with a normal height and flight time", () => {
    const s = fly(destroyer).summary;
    expect(s.carryM / FT).toBeGreaterThan(340);
    expect(s.carryM / FT).toBeLessThan(360);
    expect(s.apexM / FT).toBeGreaterThan(15);
    expect(s.apexM / FT).toBeLessThan(35);
    expect(s.airTimeS).toBeGreaterThan(6);
    expect(s.airTimeS).toBeLessThan(8);
  });

  it("turns right first, then fades left", () => {
    const s = fly(destroyer).summary;
    expect(s.maxRightM).toBeGreaterThan(1);
    expect(s.landingY).toBeGreaterThan(1);
  });

  it("is more stable than the plain Wraith data", () => {
    expect(fly(destroyer).summary.landingY).toBeGreaterThan(fly(wraith).summary.landingY);
  });
});

describe("skip", () => {
  it("adds ground distance after the carry and comes to rest", () => {
    const f = fly(destroyer, {}, CALM, { skip: true });
    const air = fly(destroyer);
    expect(f.summary.carryM).toBe(air.summary.carryM);
    expect(f.summary.totalM).toBeGreaterThan(f.summary.carryM);
    expect(f.summary.totalM - f.summary.carryM).toBeLessThan(25);
    expect(f.contacts).toBeLessThanOrEqual(3);
    const rest = f.samples[f.samples.length - 1]!;
    expect(rest.speed).toBe(0);
    expect(rest.z).toBe(0);
    for (let i = 1; i < f.samples.length; i++)
      expect(f.samples[i]!.t).toBeGreaterThanOrEqual(f.samples[i - 1]!.t);
  });
});

describe("slide", () => {
  it("slows down steadily and covers the distance its speed says", () => {
    const f = fly(destroyer, { speedMs: 38, launchDeg: 1, noseDeg: -4, hyzerDeg: 25 }, CALM, { skip: true });
    const s = f.samples;
    let i = s.length - 1;
    while (s[i - 1]!.z === 0 && s[i - 1]!.vz === 0) i--;
    let path = 0;
    for (let k = i + 1; k < s.length; k++) {
      expect(s[k]!.speed).toBeLessThan(s[k - 1]!.speed);
      path += ((s[k]!.speed + s[k - 1]!.speed) / 2) * (s[k]!.t - s[k - 1]!.t);
    }
    const drawn = Math.hypot(s[s.length - 1]!.x - s[i]!.x, s[s.length - 1]!.y - s[i]!.y);
    expect(drawn).toBeGreaterThan(5);
    expect(path / drawn).toBeCloseTo(1, 3);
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
