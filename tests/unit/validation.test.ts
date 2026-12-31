import { describe, expect, it } from "vitest";
import { ALL_DISCS, wraith } from "../../src/data/discs";
import { flyPublishedThrow, PUBLISHED } from "../../src/data/validation";
import type { AirInput, ThrowInput } from "../../src/physics";
import { simulate } from "../../src/physics";
import cross from "../fixtures/crosscheck.json";

describe("three published Wraith throws", () => {
  for (const p of PUBLISHED.throws) {
    it(`throw ${p.id}: carry within 20 % of the measured distance`, () => {
      const r = flyPublishedThrow(wraith, p);
      expect(Math.abs(r.modelM - r.measuredM) / r.measuredM).toBeLessThan(0.2);
    });
  }
});

describe("the lift correction", () => {
  it("brings the three throws closer in distance, time and landing point", () => {
    const { cdScale, clScale } = ALL_DISCS.destroyer!.adjust;
    const fixed = { ...wraith, adjust: { cmShift: 0, cdScale, clScale } };
    for (const p of PUBLISHED.throws) {
      const [old, now] = [flyPublishedThrow(wraith, p), flyPublishedThrow(fixed, p)];
      expect(Math.abs(now.modelM - now.measuredM)).toBeLessThan(0.08 * now.measuredM);
      expect(Math.abs(now.lateS)).toBeLessThan(Math.abs(old.lateS));
      expect(now.missM).toBeLessThan(old.missM);
    }
  });
});

describe("agreement with the separate Python model", () => {
  cross.forEach((c, i) => {
    it(`case ${i} (${c.disc})`, () => {
      const k = { aimDeg: 0, ...c.case } as unknown as ThrowInput & AirInput;
      const f = simulate(k, { ...ALL_DISCS[c.disc]!, adjust: c.adjust }, k, {
        skip: false,
        windProfile: { kind: "uniform" },
      });
      const end = f.samples[f.landIndex]!;
      const range = Math.hypot(c.expect.x, c.expect.y);
      const miss = Math.hypot(end.x - c.expect.x, end.y - c.expect.y);
      expect(miss / range).toBeLessThan(0.005);
      expect(f.summary.airTimeS).toBeCloseTo(c.expect.airTimeS, 2);
      expect(f.summary.apexM).toBeCloseTo(c.expect.apexM, 2);
    });
  });
});

describe("disc files", () => {
  it("give a source for every number", () => {
    for (const d of Object.values(ALL_DISCS))
      for (const key of [
        "massKg",
        "diameterM",
        "heightM",
        "rimWidthM",
        "rimDepthM",
        "inertiaPerMass",
        "aero",
        "adjust",
        "pitchDamping",
        "spinDecay",
        "spinRoll",
        "flightNumbers",
      ])
        expect(d.sources[key]?.text, `${d.id}.${key}`).toBeTruthy();
  });

  // Another golf disc may stand in where the disc itself has no data. Adding one here is a decision: say in
  // docs/DATA_CATALOGUE.md what it gives. Frisbees, Ultimate discs and balls never belong in this list.
  const GOLF_DISCS = [
    ...["Destroyer", "Wraith", "Flick", "Firebird", "Teebird", "Roadrunner"],
    ...["Buzzz", "Roc", "Aviar"],
  ];
  it("name the golf disc behind every number, and nothing but golf discs", () => {
    for (const d of Object.values(ALL_DISCS)) {
      for (const [key, s] of Object.entries({ ...d.sources, table: d.aero.source })) {
        for (const disc of s.on) expect(GOLF_DISCS, `${d.id}.${key}`).toContain(disc);
        // a number no golf disc stands behind is an estimate or unknown, never "checked at the source"
        if (s.on.length === 0) expect(["INF", "UNV"], `${d.id}.${key}`).toContain(s.tag);
      }
      expect(JSON.stringify(d), d.id).not.toMatch(/frisbee|ultimate|football|golf ball/i);
    }
  });

  it("have equally long, ordered tables", () => {
    for (const { aero } of Object.values(ALL_DISCS)) {
      expect(new Set([aero.alphaDeg.length, aero.CL.length, aero.CD.length, aero.CM.length]).size).toBe(1);
      for (let i = 1; i < aero.alphaDeg.length; i++)
        expect(aero.alphaDeg[i]!).toBeGreaterThan(aero.alphaDeg[i - 1]!);
    }
  });
});
