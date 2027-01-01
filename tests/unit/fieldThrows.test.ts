import { describe, expect, it } from "vitest";
import { DISCS, destroyer } from "../../src/data/discs";
import { isDisc, ownId } from "../../src/data/discs/own";
import { type CsvTable, guessColumns, parseCsv } from "../../src/data/validation/csv";
import {
  type FieldThrow,
  type FitThrow,
  fitNow,
  fitSteps,
  type Mapping,
  missOf,
  predict,
  problemsOf,
  readDisc,
  readRow,
  restore,
  split,
  summarise,
  toLaunch,
} from "../../src/data/validation/fieldThrows";
import { toOwnCsv } from "../../src/data/validation/ownFile";
import { type Disc, LEVEL } from "../../src/physics";
import { STARTER_THROW } from "../../src/state/fields";
import { CALM, fly, REF } from "./helpers";

// All throws here are made up. The "measured" landings come from the engine with known settings.
const map = (t: CsvTable, extra: Partial<Mapping> = {}): Mapping => ({
  columns: guessColumns(t.headers),
  discId: "destroyer",
  throwType: "backhand",
  hand: "right",
  speedUnit: "mph",
  anhyzerPositive: false,
  ...extra,
});
const HERE = { discId: "destroyer", air: CALM, ground: LEVEL };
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
    expect(b).toMatchObject({ throwType: "forehand", release: { wobbleDeg: null, hyzerDeg: -3 } });
    // not known is not perfect: it counts, flown with the wobble of an ordinary good throw
    expect(problemsOf(b!, "metric")).toEqual([]);
    expect(toLaunch(b!)?.throw.wobbleDeg).toBe(STARTER_THROW.wobbleDeg);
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
    const p = predict({ ...HERE, throw: REF }, destroyer);
    const s = fly(destroyer).summary;
    expect(Math.abs(p.carryM - s.carryM)).toBeLessThan(0.01);
    expect(Math.abs(p.sideM - s.landingY)).toBeLessThan(0.01);
  });

  it("measures the miss at the landing point, or the distance alone without a side offset", () => {
    const p = { carryM: 50, downrangeM: 40, sideM: 30, airS: 4 };
    expect(missOf(p, { distanceM: 50, sideM: -30 })).toBeCloseTo(60, 9);
    expect(missOf(p, { distanceM: 47, sideM: null })).toBeCloseTo(3, 9);
  });

  it("averages with and without sign", () => {
    const l = (carryM: number, sideM: number) => ({ carryM, sideM, downrangeM: 0, airS: 4 });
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
function madeUp(adjust: Disc["adjust"], of: Disc = destroyer): FitThrow[] {
  const disc = { ...of, adjust };
  return Array.from({ length: 10 }, (_, i) => {
    const launch = {
      ...HERE,
      discId: of.id,
      throw: {
        ...REF,
        speedMs: 20 + ((i * 7) % 10) * 0.8,
        spinRpm: 900 + ((i * 3) % 10) * 40,
        launchDeg: 6 + ((i * 5) % 7),
        noseDeg: (i % 4) - 1,
        hyzerDeg: ((i * 3) % 5) * 5 - 5,
      },
    };
    const p = predict(launch, disc);
    return { ...launch, distanceM: p.carryM, sideM: p.sideM };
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
  });

  it("finds the settings of another disc, and names that disc", () => {
    const wraith = DISCS.wraith!;
    const truth = { cmShift: 0.009, cdScale: 1.02, clScale: wraith.adjust.clScale };
    const r = fitNow(madeUp(truth, wraith), wraith);
    expect(Math.abs(r.adjust.cmShift - truth.cmShift)).toBeLessThan(0.001);
    expect(Math.abs(r.adjust.cdScale - truth.cdScale)).toBeLessThan(0.01);
    expect(r.heldBack.afterM).toBeLessThan(0.5);
    expect(r.verdict).toBe("better");
  });

  it("changes lift only when the throws ask for it", () => {
    const r = fitNow(madeUp({ cmShift: 0.018, cdScale: 0.85, clScale: 0.95 }), destroyer);
    expect(r.liftUsed).toBe(true);
    expect(Math.abs(r.adjust.clScale - 0.95)).toBeLessThan(0.02);
    expect(r.heldBack.afterM).toBeLessThan(1);
  });

  it("has room on both sides of every disc, also of those far from the published airflow", () => {
    // the Teebird is set close to zero, the Roc high: limits made for one disc would stop both
    for (const [id, by] of [
      ["teebird", -0.006],
      ["roc", 0.006],
    ] as const) {
      const disc = DISCS[id]!;
      const truth = { ...disc.adjust, cmShift: disc.adjust.cmShift + by };
      const r = fitNow(madeUp(truth, disc), disc);
      expect(r.atEdge, id).toEqual([]);
      expect(Math.abs(r.adjust.cmShift - truth.cmShift), id).toBeLessThan(0.001);
      expect(isDisc(ownId(disc, r.adjust)), id).toBe(true);
    }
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

const ONE = "speed,spin,launch,nose,hyzer\n60,1100,9,0,0\n";

describe("disc, temperature and slope", () => {
  it("reads the disc by name, without maker and plastic", () => {
    expect(
      ["Destroyer", "Star Destroyer", "INNOVA STAR DESTROYER", "Champion Firebird (175 g)", "Z Buzzz"].map(
        readDisc,
      ),
    ).toEqual(["destroyer", "destroyer", "destroyer", "firebird", "buzzz"]);
    expect(["Rhyno", "Buzzz SS", "Roc3", "Teebird3", "Judge", ""].map(readDisc)).toEqual(Array(6).fill(null));
  });

  it("flags a disc that is not ours and does not replace it", () => {
    const rows = read("speed,spin,launch,nose,hyzer,Mold\n60,1100,9,0,0,Rhyno\n60,1100,9,0,0,\n");
    expect(rows[0]).toMatchObject({ discId: null, unread: { disc: "Rhyno" } });
    expect(problemsOf(rows[0]!, "metric")[0]).toContain("Disc says “Rhyno”.");
    expect(problemsOf(rows[1]!, "metric")).toEqual(["Disc is missing."]);
    expect(rows.map(toLaunch)).toEqual([null, null]);
  });

  it("uses one disc for all rows when the file has no column for it", () => {
    expect(read(ONE, { discId: "roc" })[0]!.discId).toBe("roc");
  });

  it("flies the disc, temperature and slope of the throw", () => {
    const t = read(ONE)[0]!;
    const carry = (patch: Partial<FieldThrow>) => {
      const launch = toLaunch({ ...t, ...patch })!;
      return predict(launch, DISCS[launch.discId]!).carryM;
    };
    const flat = carry({});
    expect(carry({ uphillPct: 8 })).toBeLessThan(flat - 1);
    expect(carry({ uphillPct: -8 })).toBeGreaterThan(flat + 1);
    expect(carry({ temperatureC: 35 })).not.toBeCloseTo(flat, 1);
    expect(carry({ discId: "roc" })).not.toBeCloseTo(flat, 0);
    expect(problemsOf({ ...t, uphillPct: 50 }, "metric")).toEqual([
      "Slope ahead is 50%. The model takes -40 to 40%.",
    ]);
    expect(problemsOf({ ...t, temperatureC: null }, "metric")).toEqual(["Temperature needs correcting."]);
  });

  it("reads a throw saved before there was a choice as a Destroyer at 15 °C on flat ground", () => {
    const old =
      '[{"id":1,"label":"Old","release":{"speedMs":26,"spinRpm":1100,"launchDeg":9,"noseDeg":0,"hyzerDeg":0,' +
      '"wobbleDeg":0},"throwType":"backhand","hand":"right","unread":{},"windMs":0,"windFromDeg":0,' +
      '"distanceM":90,"sideM":null}]';
    const [t] = restore(old);
    expect(t).toMatchObject({ discId: "destroyer", temperatureC: 15, uphillPct: 0, distanceM: 90 });
    expect(problemsOf(t!, "metric")).toEqual([]);
    expect(restore('[{"discId":"rhyno"}]')[0]).toMatchObject({ discId: null, unread: { disc: "rhyno" } });
    expect(restore('[{"discId":"toString"}]')[0]!.discId).toBeNull();
  });
});

describe("saving to a file", () => {
  const plain = read(ONE)[0]!;
  const full: FieldThrow[] = [
    {
      ...plain,
      label: 'Hole 3, "long"; windy',
      discId: "wraith",
      throwType: "forehand",
      hand: "left",
      release: { speedMs: 24.123, spinRpm: 987, launchDeg: -2.5, noseDeg: 1.25, hyzerDeg: -11, wobbleDeg: 3 },
      windMs: 4.2,
      windFromDeg: 225,
      temperatureC: -1.111111,
      uphillPct: -7,
      distanceM: 91.44,
      sideM: -6.5,
      airS: 6.4,
    },
    { ...plain, id: 2, label: "=SUM(A1)", distanceM: 80 },
    { ...plain, id: 3, label: "-'quoted", sideM: 3 },
    { ...plain, id: 4, label: "'=already", windMs: 20 },
  ];
  const back = (text: string) => read(text, { speedUnit: "km/h" });
  const same = (got: FieldThrow[], want: FieldThrow[]) => {
    const round = (t: FieldThrow[]) =>
      JSON.parse(JSON.stringify(t, (_, v) => (typeof v === "number" ? Number(v.toFixed(4)) : v)));
    expect(round(got)).toEqual(round(want));
  };

  it("gives the same throws back", () => {
    same(back(toOwnCsv(full)), full);
  });

  it("guards names that a spreadsheet would run as a formula", () => {
    const text = toOwnCsv(full);
    expect(text).toContain("\r\n'=SUM(A1),");
    expect(text).toContain("\r\n'-'quoted,");
    for (const first of ["+1", "@x", "\tx"])
      expect(toOwnCsv([{ ...plain, label: first }])).toContain(`'${first}`);
  });

  it("is also read after a spreadsheet saved it with semicolons and decimal commas", () => {
    const text = toOwnCsv([full[0]!, full[1]!]).replace(/"(?:[^"]|"")*"|,|(?<=\d)\.(?=\d)/g, (m) =>
      m === "," ? ";" : m === "." ? "," : m,
    );
    same(back(text), [full[0]!, full[1]!]);
  });

  it("keeps what could not be used as unusable", () => {
    const bad = read("speed,spin,launch,nose,hyzer,disc,type\nfast,,9,0,0,Rhyno,overhead\n")[0]!;
    const broken: FieldThrow = { ...bad, windMs: null, temperatureC: null, uphillPct: null };
    const [got] = back(toOwnCsv([broken]));
    expect(got).toMatchObject({
      discId: null,
      windMs: null,
      temperatureC: null,
      uphillPct: null,
      release: { speedMs: null, spinRpm: null },
      unread: { disc: "Rhyno", speedMs: "fast", throwType: "overhead" },
    });
    expect(toLaunch(got!)).toBeNull();
  });

  it("takes a distance only under its own column name", () => {
    for (const header of ["Distance (m)", "Measured distance", "measured distance (m)", "Carry (m)"]) {
      const [t] = read(`speed,spin,launch,nose,hyzer,${header}\n60,1100,9,0,0,90\n`);
      expect(t!.distanceM, header).toBeNull();
    }
  });

  it("says what it could not read from the measured columns and the wind", () => {
    const [t] = read(
      "speed,spin,launch,nose,hyzer,Measured distance (m),Wind from (°)\n60,1100,9,0,0,far,100\n",
    );
    expect(t).toMatchObject({ distanceM: null, windMs: null, unread: { distanceM: "far" } });
    expect(problemsOf(t!, "metric")).toEqual([
      "Wind direction says “100”. Set the wind speed and direction again.",
    ]);
  });
});
