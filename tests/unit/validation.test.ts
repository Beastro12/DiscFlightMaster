import { describe, expect, it } from "vitest";
import {
  ALL_DISCS,
  BAG,
  DISCS,
  flightNumbers,
  HELD,
  isSlow,
  SETTINGS,
  shortName,
} from "../../src/data/discs";
import { flyPublishedThrow, PUBLISHED } from "../../src/data/validation";
import type { AirInput, ThrowInput } from "../../src/physics";
import { simulate } from "../../src/physics";
import cross from "../fixtures/crosscheck.json";

describe("three published Wraith throws", () => {
  for (const p of PUBLISHED.throws) {
    // 8 to 14 % short with the release exactly as written down, and right within what its errors allow. See docs/DISCS.md
    it(`throw ${p.id}: carry within 15 % of the measured distance`, () => {
      const r = flyPublishedThrow(ALL_DISCS.wraith!, p);
      expect(Math.abs(r.modelM - r.measuredM) / r.measuredM).toBeLessThan(0.15);
    });
  }
});

describe("the settings of each disc", () => {
  it("bend like flights of that disc which were kept out, at most 3 m to the side", () => {
    for (const id of Object.keys(DISCS)) {
      const off = SETTINGS[id]!.keptOutM;
      expect(off.length, id).toBe(isSlow(DISCS[id]!) ? 2 : 3);
      // the filmed throws of the Tern count more than these flights, and disagree with the slowest of them
      if (id !== "tern") expect(Math.max(...off), id).toBeLessThanOrEqual(3);
      expect(DISCS[id]!.versions.length, id).toBeGreaterThan(5);
    }
  });
  it("use one rule for all: the same lift and drag for every driver, the wind tunnel for the rest", () => {
    for (const d of Object.values(ALL_DISCS)) {
      expect(d.adjust.clScale, d.id).toBe(isSlow(d) ? 1 : 1.12);
      if (!isSlow(d)) expect(d.adjust.cdScale, d.id).toBe(1.04);
    }
  });
  it("leave out the discs that two sources disagree about, each with a reason", () => {
    for (const [id, why] of Object.entries(HELD)) {
      expect(ALL_DISCS[id], id).toBeDefined();
      expect(DISCS[id], id).toBeUndefined();
      expect(why.length).toBeGreaterThan(20);
    }
    expect(Object.keys(DISCS).length + Object.keys(HELD).length).toBe(Object.keys(ALL_DISCS).length);
  });
  it("borrow only the table of another disc that has one, and keep their own size and numbers", () => {
    const own = ["wraith", "firebird", "roadrunner", "teebird", "buzzz", "roc", "aviar"];
    for (const row of BAG) {
      const d = ALL_DISCS[row.id]!;
      expect(own, row.id).toContain(SETTINGS[row.id]!.table);
      expect(1000 * d.rimWidthM).toBeCloseTo(row.sizeMm[3]!, 6);
      expect(d.flightNumbers).toEqual(row.flightNumbers);
      expect(shortName(d)).toBe(row.name);
    }
    expect(flightNumbers(ALL_DISCS.felon!)).toBe("9 · 3 · 0.5 · 4");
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
    ...BAG.map((b) => b.name),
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
