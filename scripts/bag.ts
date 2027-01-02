/**
 * Every disc against what it was not set on.
 *
 * Can fail: how far a disc is off, to the side, on a flight of its own that was kept out of its settings. Not the Tern,
 * whose real throws were filmed and count more than those calculated flights.
 *
 * Worth a look only, because both are opinion, not measurement:
 * 1. Side: where a flat throw ends, as a share of its distance, against the flight numbers of the maker. What a point of
 *    turn or fade is worth is worked out from all the other discs, so a disc never judges itself.
 * 2. Distance: each kind of disc against the Destroyer at the same speed, as players see it (docs/DISCS.md). Each disc
 *    with the launch and hyzer that suit it, because that is how players come to their distances.
 * Run: node scripts/run.mjs scripts/bag.ts
 */
import { ALL_DISCS, DISCS, flightNumbers, SETTINGS } from "../src/data/discs";
import { type Disc, LEVEL, simulate } from "../src/physics";
import { thrownFor } from "../src/state/advice";
import { DEFAULT_AIR, DEFAULT_THROW } from "../src/state/fields";

const MPH = 0.44704;
const all = Object.values(ALL_DISCS);
const flat = (d: Disc, mph: number) => {
  const t = { ...DEFAULT_THROW, speedMs: mph * MPH, spinRpm: 20 * mph, launchDeg: 10, noseDeg: 0, hyzerDeg: 0, wobbleDeg: 0, heightM: 1.5 };
  const { carryM, landingY } = simulate(t, d, DEFAULT_AIR, { skip: false, dt: 3e-3, sampleEvery: 1000, ground: LEVEL }).summary;
  return { carry: carryM, right: (-100 * landingY) / carryM };
};
/** least squares of y on the columns of X, each row with its weight */
function squares(X: number[][], y: number[], w: number[]): number[] {
  const n = X[0]!.length;
  const sum = (f: (r: number[], k: number) => number) => X.reduce((s, r, k) => s + w[k]! * f(r, k), 0);
  const m = Array.from({ length: n }, (_, i) => [...Array.from({ length: n }, (_, j) => sum((r) => r[i]! * r[j]!)), sum((r, k) => r[i]! * y[k]!)]);
  for (let i = 0; i < n; i++)
    for (let k = 0; k < n; k++)
      if (k !== i) {
        const f = m[k]![i]! / m[i]![i]!;
        m[k] = m[k]!.map((v, j) => v - f * m[i]![j]!);
      }
  return m.map((r, i) => r[n]! / r[i]!);
}
/** The smallest sum of distances, not of squares: a disc with wrong flights in the list must not bend the yardstick. */
function solve(X: number[][], y: number[]): number[] {
  let w = y.map(() => 1);
  let c = squares(X, y, w);
  for (let i = 0; i < 50; i++) {
    w = X.map((r, k) => 1 / Math.max(0.5, Math.abs(y[k]! - dot(r, c))));
    c = squares(X, y, w);
  }
  return c;
}
const dot = (a: number[], b: number[]) => a.reduce((s, v, i) => s + v * b[i]!, 0);
const row = ({ flightNumbers: [speed, , turn, fade] }: Disc) => [1, turn!, fade!, speed!];

const SPEEDS = [50, 60] as const;
const seen = all.map((d) => ({ d, at: SPEEDS.map((v) => flat(d, v)) }));
/** how far each disc is from what its numbers say, in % of the distance, positive: too far right */
const off = SPEEDS.map((_, s) =>
  seen.map((_, i) => {
    const rest = seen.filter((_, k) => k !== i);
    return seen[i]!.at[s]!.right - dot(solve(rest.map((r) => row(r.d)), rest.map((r) => r.at[s]!.right)), row(seen[i]!.d));
  }),
);
for (const [s, mph] of SPEEDS.entries()) {
  const c = solve(seen.map((r) => row(r.d)), seen.map((r) => r.at[s]!.right));
  const rms = Math.sqrt(off[s]!.reduce((a, v) => a + v * v, 0) / all.length);
  console.log(`${mph} mph, flat: % of the distance to the right = ${c[0]!.toFixed(0)} ${c.slice(1).map((v, i) => `${v < 0 ? "-" : "+"} ${Math.abs(v).toFixed(1)} ${["turn", "fade", "speed"][i]}`).join(" ")}. A disc left out: ${rms.toFixed(0)} off`);
}
/** % of the distance, mean of both speeds: 15 m to the side at 100 m */
const SIDE = 15;
/** share of the Destroyer's distance at 60 mph: what players report, and a little more at both ends */
const FAR = { distance: [0.85, 1.12], fairway: [0.75, 1.02], midrange: [0.6, 0.88], putter: [0.5, 0.78] } as const;
/** as far as it goes at 60 mph with its own best launch and hyzer */
const far60 = (d: Disc) => {
  const t = { ...DEFAULT_THROW, speedMs: 60 * MPH, spinRpm: 1200, noseDeg: 0, wobbleDeg: 0 };
  return simulate({ ...t, ...thrownFor(d, t, DEFAULT_AIR, LEVEL) }, d, DEFAULT_AIR, { skip: false, ground: LEVEL }).summary.carryM;
};
const base = far60(ALL_DISCS.destroyer!);
let bad = 0;
console.log("\ndisc           numbers            50 mph        60 mph        off at 50, 60   of the Destroyer   kept out");
for (const [i, { d, at }] of seen.entries()) {
  const side = (off[0]![i]! + off[1]![i]!) / 2;
  const far = far60(d) / base;
  const [low, high] = FAR[d.type];
  const kept = SETTINGS[d.id]!.keptOutM;
  const off3 = d.id !== "tern" && kept.some((v) => v > 3);
  const why = [
    Math.abs(side) > SIDE && `${Math.abs(side).toFixed(0)} % too far ${side > 0 ? "right" : "left"} for its numbers`,
    (far < low || far > high) && "distance",
    off3 && "its own flights",
  ].filter(Boolean);
  const shown = d.id in DISCS;
  if (shown && off3) bad++;
  const cell = (a: { carry: number; right: number }) => `${a.carry.toFixed(0).padStart(4)} m ${a.right.toFixed(0).padStart(4)} %`;
  console.log(
    `${d.id.padEnd(13)} ${flightNumbers(d).padEnd(18)} ${at.map(cell).join("   ")}   ${off.map((o) => o[i]!.toFixed(0).padStart(4)).join(" ")}          ${(100 * far).toFixed(0).padStart(3)} %             ${kept.map((v) => v.toFixed(1)).join(" ")}   ${shown ? "shown" : "held back"}${shown && off3 ? "   MISMATCH" : ""}${why.length ? `   look: ${why.join(", ")}` : ""}`,
  );
}
console.log(`\n${Object.keys(DISCS).length} of ${all.length} shown. MISMATCHES: ${bad}`);
if (bad) process.exitCode = 1;
