import { describe, expect, it } from "vitest";
import { destroyer } from "../../src/data/discs";
import { type CsvTable, guessColumns, parseCsv } from "../../src/data/validation/csv";
import {
  adjustJson,
  type FieldThrow,
  type FitThrow,
  fitNow,
  fitSteps,
  type Mapping,
  missOf,
  predict,
  problemsOf,
  readRow,
  restore,
  split,
  summarise,
  toLaunch,
} from "../../src/data/validation/fieldThrows";
import type { Disc } from "../../src/physics";
import { CALM, fly, REF } from "./helpers";

// All throws here are made up. The "measured" landings come from the engine with known settings.
const map = (t: CsvTable, extra: Partial<Mapping> = {}): Mapping => ({
  columns: guessColumns(t.headers),
  throwType: "backhand",
  hand: "right",
  speedUnit: "mph",
  anhyzerPositive: false,
  ...extra,
});
const read = (text: string, extra: Partial<Mapping> = {}): FieldThrow[] => {
  const t = parseCsv(text) as CsvTable;
  return t.rows.map((_, i) => readRow(t, i, map(t, extra), i + 1));
};

describe("rows of a file", () => {
  it("become throws in SI units", () => {
    const [a, b] = read(
      "name,speed,spin,launch,nose,hyzer,wobble,type\nOne,60,1100,9,0,5,2,RHBH\nTwo,95 km/h,1000,8,1,-3,,Forehand\n",
    );
    expect(a!.release.speedMs).toBeCloseTo(26.8224, 6);
    expect(a).toMatchObject({ label: "One", throwType: "backhand", hand: "right", distanceM: null });
    expect(b!.release.speedMs).toBeCloseTo(26.3889, 3);
    expect(b).toMatchObject({ throwType: "forehand", release: { wobbleDeg: 0, hyzerDeg: -3 } });
    expect(toLaunch(a!)?.throw.hyzerDeg).toBe(5);
  });

  it("flips the hyzer sign on request, but not where the cell says which way", () => {
    const rows = read("speed,spin,launch,nose,hyzer\n60,1100,9,0,5\n60,1100,9,0,5 hyzer\n", {
      anhyzerPositive: true,
    });
    expect(rows.map((r) => r.release.hyzerDeg)).toEqual([-5, 5]);
  });

  it("are flagged in words and never repaired", () => {
    const rows = read(
      "speed,spin,launch,nose,hyzer,type\nfast,1100,9,0,0,bh\n60,9000,9,0,0,bh\n60,,9,0,0,overhead\n",
    );
    expect(problemsOf(rows[0]!, "metric")).toEqual(["Speed says “fast”, which cannot be read."]);
    expect(problemsOf(rows[1]!, "metric")).toEqual(["Spin is 9,000 rpm. The model takes 100 to 2,500 rpm."]);
    expect(problemsOf(rows[2]!, "metric")).toEqual([
      "Spin is missing.",
      "Throw type says “overhead”. It should say backhand or forehand.",
    ]);
    expect(rows.map(toLaunch)).toEqual([null, null, null]);
    expect(rows[1]!.release.spinRpm).toBe(9000);
  });

  it("need a side offset that fits inside the distance", () => {
    const t = { ...read("speed,spin,launch,nose,hyzer\n60,1100,9,0,0\n")[0]!, distanceM: 50, sideM: -60 };
    expect(problemsOf(t, "imperial")[0]).toContain("side offset");
  });
});

describe("prediction and errors", () => {
  it("lands where the simulator lands, within a centimetre", () => {
    const p = predict({ throw: REF, air: CALM }, destroyer);
    const s = fly(destroyer).summary;
    expect(Math.abs(p.carryM - s.carryM)).toBeLessThan(0.01);
    expect(Math.abs(p.sideM - s.landingY)).toBeLessThan(0.01);
  });

  it("measures the miss at the landing point, or the distance alone without a side offset", () => {
    const p = { carryM: 50, downrangeM: 40, sideM: 30 };
    expect(missOf(p, { distanceM: 50, sideM: -30 })).toBeCloseTo(60, 9);
    expect(missOf(p, { distanceM: 47, sideM: null })).toBeCloseTo(3, 9);
  });

  it("averages with and without sign", () => {
    const l = (carryM: number, sideM: number) => ({ carryM, sideM, downrangeM: 0 });
    const s = summarise([
      { predicted: l(100, 5), measured: { distanceM: 90, sideM: 1 } },
      { predicted: l(80, 0), measured: { distanceM: 100, sideM: null } },
    ]);
    expect(s).toEqual({
      count: 2,
      meanM: -5,
      meanAbsM: 15,
      sideCount: 1,
      sideMeanM: 4,
      sideMeanAbsM: 4,
    });
    expect(summarise([]).meanM).toBe(0);
  });
});

/** Ten varied throws, landed by the engine with the given settings. */
function madeUp(adjust: Disc["adjust"], shift = 0): FitThrow[] {
  const disc = { ...destroyer, adjust };
  return Array.from({ length: 10 }, (_, i) => {
    const launch = {
      throw: {
        ...REF,
        speedMs: 20 + ((i * 7) % 10) * 0.8,
        spinRpm: 900 + ((i * 3) % 10) * 40,
        launchDeg: 6 + ((i * 5) % 7),
        noseDeg: (i % 4) - 1,
        hyzerDeg: ((i * 3) % 5) * 5 - 5,
      },
      air: CALM,
    };
    const p = predict(launch, disc);
    return { ...launch, distanceM: p.carryM + shift, sideM: p.sideM };
  });
}

describe("fitting the model", () => {
  it("holds back every third throw", () => {
    expect(split([1, 2, 3, 4, 5, 6, 7])).toEqual({ fit: [1, 2, 4, 5, 7], held: [3, 6] });
  });

  it("recovers a known moment shift and drag scale", () => {
    const r = fitNow(
      madeUp({ cmShift: 0.0053, cdScale: 0.913, clScale: destroyer.adjust.clScale }),
      destroyer,
    );
    expect(r.adjust.cmShift).toBeCloseTo(0.0053, 3);
    expect(Math.abs(r.adjust.cdScale - 0.913)).toBeLessThan(0.01);
    expect(r.adjust.clScale).toBe(destroyer.adjust.clScale);
    expect(r.liftUsed).toBe(false);
    expect(r.heldBack.afterM).toBeLessThan(0.5);
    expect(r.heldBack.afterM).toBeLessThan(r.heldBack.beforeM);
    expect(r).toMatchObject({ verdict: "better", atEdge: [], fitted: { count: 7 }, heldBack: { count: 3 } });
    expect(JSON.parse(adjustJson(r)).adjust).toEqual(r.adjust);
  });

  it("changes lift only when the throws ask for it", () => {
    const r = fitNow(madeUp({ cmShift: 0.018, cdScale: 0.85, clScale: 0.95 }), destroyer);
    expect(r.liftUsed).toBe(true);
    expect(Math.abs(r.adjust.clScale - 0.95)).toBeLessThan(0.02);
    expect(r.heldBack.afterM).toBeLessThan(1);
  });

  it("allows the settings in use, with room on both sides", () => {
    expect(fitNow(madeUp(destroyer.adjust), destroyer).atEdge).toEqual([]);
  });

  it("keeps the current settings when they are already right, and says so", () => {
    const r = fitNow(madeUp(destroyer.adjust), destroyer);
    expect(r.adjust).toEqual(destroyer.adjust);
    expect(r.verdict).toBe("not");
  });

  it("gives the same answer twice and pauses after every flight", () => {
    const all = madeUp({ cmShift: 0.01, cdScale: 1, clScale: 1 }).slice(0, 3);
    let flights = 0;
    const steps = fitSteps(all, destroyer);
    let s = steps.next();
    while (!s.done) {
      flights++;
      s = steps.next();
    }
    expect(flights).toBeGreaterThan(60);
    expect(s.value).toEqual(fitNow(all, destroyer));
  });
});

describe("saved throws", () => {
  it("come back as they were", () => {
    const t = {
      ...read("speed,spin,launch,nose,hyzer\n60,x,9,0,0\n")[0]!,
      distanceM: 90,
      sideM: -4,
      windFromDeg: 90,
    };
    expect(restore(JSON.stringify([t]))).toEqual([t]);
  });

  it("survive damage without inventing values", () => {
    expect(restore("{oops")).toEqual([]);
    expect(restore(null)).toEqual([]);
    expect(restore('{"a":1}')).toEqual([]);
    const [t] = restore('[{"release":{"speedMs":"26"},"distanceM":-5,"windFromDeg":1e9,"hand":"both"}, 7]');
    expect(t).toMatchObject({ distanceM: null, windFromDeg: 0, windMs: null, hand: null });
    expect(problemsOf(t!, "metric")).toContain("Speed is missing.");
    expect(toLaunch(t!)).toBeNull();
  });
});
