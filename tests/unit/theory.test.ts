import { describe, expect, it } from "vitest";
import { destroyer } from "../../src/data/discs";
import { airDensity } from "../../src/physics";
import { fly, noAero } from "./helpers";

describe("engine against theory", () => {
  it("matches the vacuum range formula", () => {
    const v = 20;
    const a = (15 * Math.PI) / 180;
    const h = 1;
    const vz = v * Math.sin(a);
    const T = (vz + Math.sqrt(vz * vz + 2 * 9.81 * h)) / 9.81;
    // a point, so that the edge does not touch early
    const point = { ...noAero(destroyer), diameterM: 1e-9, heightM: 0 };
    const f = fly(point, { speedMs: v, launchDeg: 15, heightM: h });
    expect(f.summary.airTimeS).toBeCloseTo(T, 4);
    expect(f.summary.carryM).toBeCloseTo(v * Math.cos(a) * T, 3);
  });

  it("keeps the disc axis and spin fixed without torque", () => {
    const f = fly(noAero(destroyer), { hyzerDeg: 20 });
    const a = f.samples[0]!;
    const b = f.samples[f.landIndex]!;
    expect(b.nx).toBeCloseTo(a.nx, 10);
    expect(b.ny).toBeCloseTo(a.ny, 10);
    expect(b.spin).toBeCloseTo(a.spin, 10);
  });

  it("wobbles at the free nutation frequency (Iz/It) spin / cos(angle)", () => {
    const f = fly(noAero(destroyer), { wobbleDeg: 8, launchDeg: 40 }, {}, { sampleEvery: 1 });
    // count sign changes of the sideways tilt around its mean of 0
    let first = -1;
    let last = -1;
    let n = 0;
    for (let i = 1; i <= f.landIndex; i++) {
      const p = f.samples[i - 1]!;
      const q = f.samples[i]!;
      if (p.ny <= 0 && q.ny > 0) {
        const t = p.t + ((q.t - p.t) * -p.ny) / (q.ny - p.ny);
        if (first < 0) first = t;
        else n++;
        last = t;
      }
    }
    const { axial, transverse } = destroyer.inertiaPerMass;
    const expected = ((axial / transverse) * (1100 / 60)) / Math.cos((8 * Math.PI) / 180);
    expect(n / (last - first)).toBeCloseTo(expected, 1);
    // Without damping the angle stays put, apart from RK4's own loss of (h w)^6 / 144 per step.
    // At 1 ms that is about 0.3 % over 3 s; halving the step must shrink it at least 25 times.
    const loss = 8 - f.samples[f.landIndex]!.wobbleDeg;
    expect(loss).toBeLessThan(0.04);
    const fine = fly(noAero(destroyer), { wobbleDeg: 8, launchDeg: 40 }, {}, { dt: 5e-4 });
    expect(8 - fine.samples[fine.landIndex]!.wobbleDeg).toBeLessThan(loss / 25);
  });

  it("precesses at torque / (Iz spin) under a steady pitching moment", () => {
    // constant CM, no other forces: compare the early turn rate of the normal with gyroscope theory
    const base = noAero(destroyer);
    const CM = 0.01;
    const d = { ...base, aero: { ...base.aero, CM: base.aero.alphaDeg.map(() => CM) }, pitchDamping: -0.35 };
    const v = 25;
    const f = fly(d, { speedMs: v, launchDeg: 0, heightM: 60 }, {}, { gravity: 0, maxTimeS: 1.2 });
    const q = 0.5 * airDensity(0, 15) * v * v;
    const torque = ((q * Math.PI * d.diameterM ** 2) / 4) * d.diameterM * CM;
    const rate = torque / (d.massKg * d.inertiaPerMass.axial * ((1100 * 2 * Math.PI) / 60));
    const at = (t: number) => f.samples.find((s) => s.t >= t)!;
    const a = at(0.8);
    const b = at(1.1);
    const measured = Math.abs(Math.asin(b.ny) - Math.asin(a.ny)) / (b.t - a.t);
    expect(measured / rate).toBeGreaterThan(0.98);
    expect(measured / rate).toBeLessThan(1.02);
  });

  it("does not depend on the step size", () => {
    for (const wobbleDeg of [0, 10]) {
      const a = fly(destroyer, { wobbleDeg }).summary;
      const b = fly(destroyer, { wobbleDeg }, {}, { dt: 5e-4, sampleEvery: 20 }).summary;
      expect(Math.abs(a.carryM - b.carryM)).toBeLessThan(0.01);
      expect(Math.abs(a.landingY - b.landingY)).toBeLessThan(0.01);
    }
  });

  it("uses standard air density", () => {
    expect(airDensity(0, 15)).toBeCloseTo(1.225, 3);
    expect(airDensity(1609, 15)).toBeLessThan(1.03);
    expect(airDensity(0, 35)).toBeLessThan(airDensity(0, 0));
  });
});
