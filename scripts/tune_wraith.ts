// Lift and drag that fit the three measured Wraith throws, with the stated uncertainty of the release values.
// Run: node scripts/run.mjs scripts/tune_wraith.ts
//
// Nine numbers are compared: landing point (x, y) and flight time of each throw. How far each may be off because the
// release and wind are only known roughly is calculated by flying 200 varied copies. Wind errors are shared by the
// three throws, release errors are not.
import { wraith } from "../src/data/discs";
import { flyPublishedThrow, PUBLISHED, type PublishedThrow } from "../src/data/validation";
import { type Disc, simulate } from "../src/physics";

const set = (clScale: number, cdScale: number, cmShift = 0, spinRoll = 0): Disc => ({
  ...wraith,
  spinRoll,
  adjust: { clScale, cdScale, cmShift },
});

let seed = 7;
const uniform = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const normal = () => Math.sqrt(-2 * Math.log(uniform())) * Math.cos(2 * Math.PI * uniform());

interface Shift { speed: number; hyzer: number; launch: number; nose: number; yaw: number }
const NONE: Shift = { speed: 0, hyzer: 0, launch: 0, nose: 0, yaw: 0 };
/** landing x, y in the measuring frame and flight time */
function land(d: Disc, p: PublishedThrow, s: Shift, wind: number, windTurn: number): number[] {
  const yaw = p.yawDeg + s.yaw;
  const f = simulate(
    {
      speedMs: p.speedMs + s.speed,
      spinRpm: (p.spinRadS * 60) / (2 * Math.PI),
      launchDeg: p.launchDeg + s.launch,
      noseDeg: p.noseDeg + s.nose,
      hyzerDeg: p.hyzerDeg + s.hyzer,
      wobbleDeg: 0,
      throwType: "backhand",
      hand: "right",
      heightM: PUBLISHED.releaseHeightM,
    },
    d,
    { windMs: PUBLISHED.tailwindMs + wind, windFromDeg: 180 + yaw + windTurn, elevationM: 0, temperatureC: 15 },
    { skip: false, windProfile: PUBLISHED.windProfile as never },
  );
  const e = f.samples[f.landIndex]!;
  const a = (yaw * Math.PI) / 180;
  return [e.x * Math.cos(a) - e.y * Math.sin(a), e.x * Math.sin(a) + e.y * Math.cos(a), e.t];
}
const all = (d: Disc, s: Shift[], wind = 0, turn = 0) => PUBLISHED.throws.flatMap((p, i) => land(d, p, s[i]!, wind, turn));
const measured = PUBLISHED.throws.flatMap((p) => [p.x.at(-1)!, p.y.at(-1)!, p.touchdownS]);

/** Covariance of the nine numbers from the stated input uncertainty, plus 0.5 m and 0.1 s for reading the tracks. */
function covariance(d: Disc, n = 200): number[][] {
  const runs = Array.from({ length: n }, () =>
    all(
      d,
      PUBLISHED.throws.map(() => ({ speed: 0.6 * normal(), hyzer: 5 * normal(), launch: 2 * normal(), nose: 2 * normal(), yaw: 2 * normal() })),
      normal(),
      2 * normal(),
    ),
  );
  const mean = measured.map((_, i) => runs.reduce((s, r) => s + r[i]!, 0) / n);
  return mean.map((mi, i) =>
    mean.map((mj, j) => runs.reduce((s, r) => s + (r[i]! - mi) * (r[j]! - mj), 0) / (n - 1) + (i === j ? (i % 3 === 2 ? 0.01 : 0.25) : 0)),
  );
}
/** solves A x = b */
function solve(A: number[][], b: number[]): number[] {
  const m = A.map((r, i) => [...r, b[i]!]);
  for (let i = 0; i < m.length; i++) {
    let p = i;
    for (let k = i + 1; k < m.length; k++) if (Math.abs(m[k]![i]!) > Math.abs(m[p]![i]!)) p = k;
    [m[i], m[p]] = [m[p]!, m[i]!];
    for (let k = 0; k < m.length; k++) {
      if (k === i) continue;
      const f = m[k]![i]! / m[i]![i]!;
      for (let j = i; j <= m.length; j++) m[k]![j] = m[k]![j]! - f * m[i]![j]!;
    }
  }
  return m.map((r, i) => r[m.length]! / r[i]!);
}
const none = PUBLISHED.throws.map(() => NONE);
const line = (cl: number, cd: number, cm = 0) => {
  const d = set(cl, cd, cm);
  const r = PUBLISHED.throws.map((p) => flyPublishedThrow(d, p));
  return r.map((q) => `${((100 * (q.modelM - q.measuredM)) / q.measuredM).toFixed(0).padStart(4)} % ${q.lateS.toFixed(1).padStart(4)} s ${q.missM.toFixed(0).padStart(2)} m`).join(" | ");
};

const C = covariance(set(1.1, 1));
console.log("one-sigma from the release and wind alone:", C.map((r, i) => Math.sqrt(r[i]!).toFixed(1)).join(" "));
for (const cm of [0]) {
  const grid: { cl: number; cd: number; chi: number }[] = [];
  for (let cl = 0.9; cl <= 1.5001; cl += 0.05)
    for (let cd = 0.7; cd <= 1.3001; cd += 0.1) {
      const e = all(set(cl, cd, cm), none).map((v, i) => v - measured[i]!);
      const w = solve(C, e);
      grid.push({ cl, cd, chi: e.reduce((s, v, i) => s + v * w[i]!, 0) });
    }
  grid.sort((a, b) => a.chi - b.chi);
  const best = grid[0]!;
  const at = (cl: number, cd: number) => grid.find((g) => Math.abs(g.cl - cl) < 1e-6 && Math.abs(g.cd - cd) < 1e-6)!.chi;
  const near = grid.filter((g) => g.chi < best.chi + 2.3);
  const span = (k: "cl" | "cd") => `${Math.min(...near.map((g) => g[k])).toFixed(2)}-${Math.max(...near.map((g) => g[k])).toFixed(2)}`;
  console.log(`\nmoment ${cm}: best lift x${best.cl.toFixed(3)} drag x${best.cd.toFixed(2)}, chi2 ${best.chi.toFixed(1)} (9 numbers), 68 % range lift ${span("cl")} drag ${span("cd")}`);
  console.log("   unchanged chi2", at(1, 1).toFixed(1), "| lift only", Array.from({ length: 7 }, (_, i) => 1 + i * 0.05).map((l) => `${l.toFixed(3)}:${at(l, 1).toFixed(1)}`).join(" "));
  // The throws alone leave a long valley (more lift with more drag). The second source is the published table itself:
  // it differs from the wind tunnel by about 10 % in lift and drag at flying angles, so that is how far it is trusted.
  const prior = grid.map((g) => ({ ...g, chi: g.chi + ((g.cl - 1) / 0.1) ** 2 + ((g.cd - 1) / 0.1) ** 2 }));
  const low = Math.min(...prior.map((g) => g.chi));
  const W = prior.map((g) => Math.exp((low - g.chi) / 2));
  const sum = W.reduce((a, b) => a + b, 0);
  const avg = (k: "cl" | "cd") => prior.reduce((s, g, i) => s + g[k] * W[i]!, 0) / sum;
  const sd = (k: "cl" | "cd") => Math.sqrt(prior.reduce((s, g, i) => s + (g[k] - avg(k)) ** 2 * W[i]!, 0) / sum);
  console.log(`   with the table trusted to 10 %: lift x${avg("cl").toFixed(3)} +- ${sd("cl").toFixed(3)}, drag x${avg("cd").toFixed(3)} +- ${sd("cd").toFixed(3)}`);
  console.log("   best ", line(best.cl, best.cd, cm));
}
console.log("\n             distance, time, landing points apart");
for (const [cl, cd] of [[1, 1], [1.1, 1], [1.15, 1], [1.2, 1], [1.1, 0.9], [1.13, 1], [1.15, 0.9], [1.2, 1.1], [1.25, 1.1], [1.3, 1.2]] as const)
  console.log(`lift ${cl} drag ${cd}: ${line(cl, cd)}`);

// Which roll from spin do the three throws allow? Same covariance for every value, so that the chi2 values compare.
// A Frisbee in a wind tunnel has about +0.002 to +0.01, see "Roll from spin" in docs/CALCULATIONS.md.
console.log("\nroll from spin: chi2 with the best lift and drag, table trusted to 10 %");
for (const roll of [-0.01, -0.0075, -0.005, -0.0025, 0, 0.0025, 0.005, 0.0075]) {
  let best = { chi: Number.POSITIVE_INFINITY, cl: 0, cd: 0 };
  for (const cl of [1, 1.05, 1.1, 1.15, 1.2])
    for (const cd of [0.9, 1, 1.1]) {
      const e = all(set(cl, cd, 0, roll), none).map((v, i) => v - measured[i]!);
      const w = solve(C, e);
      const chi = e.reduce((s, v, i) => s + v * w[i]!, 0) + ((cl - 1) / 0.1) ** 2 + ((cd - 1) / 0.1) ** 2;
      if (chi < best.chi) best = { chi, cl, cd };
    }
  console.log(`  ${roll.toFixed(4).padStart(7)}: ${best.chi.toFixed(1).padStart(5)}  (lift x${best.cl}, drag x${best.cd})`);
}
