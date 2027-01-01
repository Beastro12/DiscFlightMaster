// Every disc against flights of that same disc. This is the standard the discs are set to, see docs/DISCS.md.
//
//   STANDARD=<folder> node scripts/run.mjs scripts/standard.ts            how far each disc is off its flights
//   STANDARD=<folder> FIT=1 node scripts/run.mjs scripts/standard.ts      work out the settings and the versions again
//   ... FIT=1 WRITE=1                                                     and write src/data/discs/settings.json
//   DISC=destroyer                                                        only this one
//
// Fast discs: lift, drag and level are set on all four flights. A disc without an airflow table of its own takes the one,
// out of four, that predicts its kept-out flights best.
// Slow discs (midranges, putters): lift from the wind tunnel, drag from the width of the rim, and only the level of turn
// and fade is set on the flights, on where they bend at 40 and 50 mph. Why: docs/DISCS.md, "Slow discs".
//
// The flights are by The Disc Lab (thedisclab.com): filmed throws of real discs, a flight model fitted to each mold, and
// its flights at 40, 50, 60 and 70 mph. No licence is stated there, so their files are not part of this repository. The
// folder has <disc>-Beginner.json to <disc>-Professional.json, and tern-film-1, -3, -5 (filmed) with tern-model-*.
import { readFileSync, writeFileSync } from "node:fs";
import { ALL_DISCS, BAG, fromBag, isSlow } from "../src/data/discs";
import { flyPublishedThrow, PUBLISHED } from "../src/data/validation";
import { type Disc, type DiscVersion, type Flight, simulate, type ThrowInput } from "../src/physics";
import { DEFAULT_AIR, DEFAULT_THROW } from "../src/state/fields";

const folder = process.env.STANDARD;
if (!folder) throw new Error("Set STANDARD to the folder with the flights, see the top of this file");

/** x ahead, y up, z to the right, every 0.1 s, metres. The rest is the attitude of the disc. */
interface Track {
  x: number[];
  y: number[];
  z: number[];
  rotx?: number[];
  roty?: number[];
  rotz?: number[];
  rotw?: number[];
}
const read = (name: string) => JSON.parse(readFileSync(`${folder}/${name}.json`, "utf8")) as Track;

const MPH = 0.44704;
const LEVELS = { Beginner: 40, Intermediate: 50, Advanced: 60, Professional: 70 };
/** Not published. The owner's drives have 21 rpm per mph, Immonen's backhands 16 to 23. */
const SPIN_PER_MPH = 20;
/** sea level and 70 degrees Fahrenheit, as their ratings say */
const AIR = { ...DEFAULT_AIR, elevationM: 0, temperatureC: 21 };

export interface Case {
  name: string;
  release: Partial<ThrowInput>;
  track: Track;
}
/** Thrown flat, nose level, 10 degrees up from 1.5 m: read from the first points and the first attitude. */
const cases = (id: string, spin = SPIN_PER_MPH): Case[] =>
  Object.entries(LEVELS).map(([level, mph]) => ({
    name: `${mph} mph`,
    release: { speedMs: mph * MPH, spinRpm: spin * mph, launchDeg: 10, noseDeg: 0, hyzerDeg: 0 },
    track: read(`${id}-${level}`),
  }));

/** speed at the first point from the first four, third order */
const slope = (a: number[]) => (-11 * a[0]! + 18 * a[1]! - 9 * a[2]! + 2 * a[3]!) / 0.6;
const DEG = 180 / Math.PI;
/** The three filmed throws. Release values: from their own model of the same throw, which starts with the film. */
const film = (): Case[] =>
  [1, 3, 5].map((n) => {
    const m = read(`tern-model-${n}`) as Required<Track>;
    const [vx, vy, vz] = [slope(m.x), slope(m.y), slope(m.z)];
    const speedMs = Math.hypot(vx, vy, vz);
    const [a, b, c, w] = [m.rotx[0]!, m.roty[0]!, m.rotz[0]!, m.rotw[0]!];
    const up = [2 * (a * b - w * c), 1 - 2 * (a * a + c * c), 2 * (b * c + w * a)];
    const launchDeg = Math.atan2(vy, Math.hypot(vx, vz)) * DEG;
    const hyzerDeg = -Math.asin(up[2]!) * DEG;
    return {
      name: `${(speedMs / MPH).toFixed(0)} mph, hyzer ${hyzerDeg.toFixed(0)}`,
      release: {
        speedMs,
        spinRpm: (SPIN_PER_MPH * speedMs) / MPH,
        launchDeg,
        noseDeg: Math.atan2(-up[0]!, up[1]!) * DEG - launchDeg,
        hyzerDeg,
      },
      track: read(`tern-film-${n}`),
    };
  });

type Three = [lift: number, drag: number, level: number];
const set = (d: Disc, [clScale, cdScale, cmShift]: Three): Disc => ({ ...d, adjust: { clScale, cdScale, cmShift } });
const fly = (d: Disc, c: Case): Flight =>
  simulate({ ...DEFAULT_THROW, wobbleDeg: 0, heightM: c.track.y[0]!, ...c.release }, d, AIR, {
    skip: false,
    dt: 4e-3,
    sampleEvery: 1,
  });
/** Where the disc is at the times of the track. After landing it stays where it landed. */
function gaps(d: Disc, c: Case): number[] {
  const { samples, landIndex } = fly(d, c);
  const out: number[] = [];
  let j = 0;
  for (let i = 0; i < c.track.x.length; i++) {
    const t = 0.1 * i;
    while (j < landIndex && samples[j]!.t < t) j++;
    const [b, a] = [samples[j]!, samples[Math.max(0, j - 1)]!];
    const k = b.t > a.t ? Math.min(1, (t - a.t) / (b.t - a.t)) : 1;
    const at = (p: "x" | "y" | "z") => a[p] + k * (b[p] - a[p]);
    out.push(at("x") - c.track.x[i]!, at("y") + c.track.z[i]!, at("z") - c.track.y[i]!);
  }
  const n = Math.sqrt(c.track.x.length);
  return out.map((v) => v / n);
}
const size = (v: number[]) => Math.sqrt(v.reduce((s, q) => s + q * q, 0));
/** metres apart along the whole path, root mean square */
const apart = (d: Disc, c: Case) => size(gaps(d, c));

/** Least squares over all flights, each counted the same. Damped Gauss-Newton from several starts. */
function fit(d: Disc, list: Case[], starts: Three[] = [[1.1, 1, 0.01], [1, 1, 0], [1.2, 1, 0.02]]): { p: Three; rms: number } {
  const res = (p: Three) => list.flatMap((c) => gaps(set(d, p), c));
  const step: Three = [0.01, 0.01, 0.0002];
  let best = { p: starts[0]!, e: Number.POSITIVE_INFINITY };
  for (const start of starts) {
    let p = start;
    let r = res(p);
    let e = size(r);
    let damp = 0.01;
    for (let n = 0; n < 25; n++) {
      const J = step.map((h, k) => res(p.map((v, i) => (i === k ? v + h : v)) as Three).map((v, i) => v - r[i]!));
      const A = J.map((a) => J.map((b) => a.reduce((s, v, i) => s + v * b[i]!, 0)));
      const g = J.map((a) => -a.reduce((s, v, i) => s + v * r[i]!, 0));
      let moved = false;
      for (let tries = 0; tries < 6 && !moved; tries++) {
        const dp = solve3(A.map((row, i) => row.map((v, j) => (i === j ? v * (1 + damp) + 1e-12 : v))), g);
        const q = p.map((v, i) => v + dp[i]! * step[i]!) as Three;
        if (q[0] > 0.5 && q[0] < 2 && q[1] > 0.4 && q[1] < 2) {
          const s = res(q);
          const f = size(s);
          if (f < e) {
            moved = e - f > 1e-4;
            [p, r, e] = [q, s, f];
            damp /= 5;
            if (!moved) break;
            continue;
          }
        }
        damp *= 6;
      }
      if (!moved) break;
    }
    if (e < best.e) best = { p, e };
  }
  return { p: best.p, rms: best.e / Math.sqrt(list.length) };
}
function solve3(A: number[][], b: number[]): number[] {
  const m = A.map((r, i) => [...r, b[i]!]);
  for (let i = 0; i < 3; i++) {
    let top = i;
    for (let k = i + 1; k < 3; k++) if (Math.abs(m[k]![i]!) > Math.abs(m[top]![i]!)) top = k;
    [m[i], m[top]] = [m[top]!, m[i]!];
    for (let k = 0; k < 3; k++)
      if (k !== i) {
        const f = m[k]![i]! / m[i]![i]!;
        m[k] = m[k]!.map((v, j) => v - f * m[i]![j]!);
      }
  }
  return m.map((r, i) => r[3]! / r[i]!);
}

/**
 * Other discs that follow the same flights. What is not known is varied, three values each, in an orthogonal table of
 * nine (L9), and lift, drag and level are worked out again each time.
 * - roll from spin: 0.002 either way. With 0.004 the filmed throws and every disc fit worse, see ROLL=1
 * - spin of the throws in the standard: 16, 20, 24 rpm per mph
 * - damping: a factor of 1.6 either way
 * - one disc against another of the same mold: 0.0025 in the level. Own judgement, half of what separates the
 *   Destroyer from the Wraith. The owner's four Destroyers have three different stabilities.
 */
const L9 = ["000", "011", "022", "101", "112", "120", "202", "210", "221"].map((r, i) => {
  const [a, b, c] = [...r].map(Number) as [number, number, number];
  return { roll: a - 1, spin: b - 1, damp: c - 1, own: [0, 1, 2, 2, 0, 1, 1, 2, 0][i]! - 1 };
});
const round = (v: number, d: number) => Number(v.toFixed(d));
function versions(disc: Disc, start: Three): DiscVersion[] {
  return L9.map(({ roll, spin, damp, own }) => {
    const d = { ...disc, spinRoll: 0.002 * roll, pitchDamping: round(disc.pitchDamping * 1.6 ** damp, 3) };
    const { p, rms } = fit(d, cases(disc.id, SPIN_PER_MPH + 4 * spin), [start]);
    console.log(`    roll ${d.spinRoll}, ${SPIN_PER_MPH + 4 * spin} rpm per mph, damping ${d.pitchDamping}: ${three(p)}, ${rms.toFixed(1)} m`);
    const adjust = { cmShift: round(p[2] + 0.0025 * own, 4), cdScale: round(p[1], 3), clScale: round(p[0], 3) };
    return { adjust, spinRoll: d.spinRoll, pitchDamping: d.pitchDamping };
  });
}

const three = (p: Three) => `lift ${p[0].toFixed(3)} drag ${p[1].toFixed(3)} level ${p[2].toFixed(4)}`;
const asAdjust = (p: Three) => ({ cmShift: round(p[2], 4), cdScale: round(p[1], 3), clScale: round(p[0], 3) });
const land = (d: Disc, c: Case) => {
  const f = fly(d, c);
  const e = f.samples[f.landIndex]!;
  return `${e.x.toFixed(0)}/${(-e.y).toFixed(0)}`;
};

// --- slow discs
/** Drag at 0 degrees from the width of the rim: seven tables, each left out once, at most 13 % off (build_discs.py). */
const rimDrag = (d: Disc) => 0.011 + 0.0654 / (100 * d.rimWidthM);
const dragAt0 = ({ aero: { alphaDeg, CD } }: Disc) => {
  const k = alphaDeg.findIndex((a) => a >= 0);
  const f = alphaDeg[k] === 0 ? 1 : -alphaDeg[k - 1]! / (alphaDeg[k]! - alphaDeg[k - 1]!);
  return CD[k - 1]! + f * (CD[k]! - CD[k - 1]!);
};
/** Metres to the side between flight and standard, compared at the same distance from the tee, every 2 m. */
function bendGaps(d: Disc, c: Case): number[] {
  const { samples, landIndex } = fly(d, c);
  const end = Math.min(samples[landIndex]!.x, c.track.x.at(-1)!);
  const out: number[] = [];
  let [i, j] = [1, 1];
  for (let x = 2; x <= end; x += 2) {
    while (i < landIndex && samples[i]!.x < x) i++;
    while (j < c.track.x.length - 1 && c.track.x[j]! < x) j++;
    const [a, b] = [samples[i - 1]!, samples[i]!];
    const mine = a.y + ((x - a.x) / (b.x - a.x || 1)) * (b.y - a.y);
    const [p, q] = [c.track.x[j - 1]!, c.track.x[j]!];
    const theirs = -(c.track.z[j - 1]! + ((x - p) / (q - p || 1)) * (c.track.z[j]! - c.track.z[j - 1]!));
    out.push(mine - theirs);
  }
  return out.map((v) => v / Math.sqrt(out.length));
}
const bend = (d: Disc, c: Case) => size(bendGaps(d, c));
/** The level that bends like the flights, with lift and drag given. */
function fitLevel(d: Disc, lift: number, drag: number, list: Case[]): { p: Three; rms: number } {
  const e = (level: number) => size(list.flatMap((c) => bendGaps(set(d, [lift, drag, level]), c)));
  let [at, best, step] = [0, Number.POSITIVE_INFINITY, 0.004];
  for (let v = -0.02; v <= 0.05; v += step) if (e(v) < best) [at, best] = [v, e(v)];
  while (step > 5e-5) {
    step /= 2;
    for (const v of [at - step, at + step]) if (e(v) < best) [at, best] = [v, e(v)];
  }
  return { p: [lift, drag, at], rms: best / Math.sqrt(list.length) };
}

interface Found {
  table?: string;
  p: Three;
  keptOut: number[];
  versions: () => DiscVersion[];
  disc: Disc;
}
/** own table, or the best of those of other golf discs */
function tablesFor(id: string): { table?: string; disc: Disc }[] {
  const row = BAG.find((b) => b.id === id);
  if (!row) return [{ disc: ALL_DISCS[id]! }];
  const slow = isSlow(row);
  const tables = slow ? (row.sizeMm[3]! < 12 ? ["aviar"] : ["buzzz", "roc"]) : ["wraith", "firebird", "roadrunner", "teebird"];
  return tables.map((table) => ({ table, disc: fromBag(row, table, { adjust: ALL_DISCS[table]!.adjust, versions: [] }) }));
}
function findFast(id: string, list: Case[]): Found {
  const all = tablesFor(id).map(({ table, disc }) => {
    const { p } = fit(disc, list);
    const keptOut = list.map((c, i) => apart(set(disc, fit(disc, list.filter((_, k) => k !== i), [p]).p), c));
    return { ...(table ? { table } : {}), disc, p, keptOut, versions: () => versions(disc, p) };
  });
  const miss = ({ keptOut: [a, b, c, d] }: Found) => a! + b! + c! + d! / 2;
  return all.reduce((a, b) => (miss(b) < miss(a) ? b : a));
}
function findSlow(id: string, list: Case[]): Found {
  const few = list.slice(0, 2);
  const all = tablesFor(id).map(({ table, disc }) => {
    const drag = table ? rimDrag(disc) / dragAt0(disc) : 1;
    const { p, rms } = fitLevel(disc, 1, drag, few);
    const keptOut = few.map((c, i) => bend(set(disc, fitLevel(disc, 1, drag, few.filter((_, k) => k !== i)).p), c));
    const others = () =>
      L9.map(({ roll, spin, damp, own }) => {
        const d = { ...disc, spinRoll: 0.002 * roll, pitchDamping: round(disc.pitchDamping * 1.6 ** damp, 3) };
        // drag: a tenth either way, as the rule for it is off
        const q = fitLevel(d, 1, drag * (1 + 0.1 * spin), cases(id, SPIN_PER_MPH + 4 * spin).slice(0, 2)).p;
        return { adjust: asAdjust([q[0], q[1], q[2] + 0.0025 * own]), spinRoll: d.spinRoll, pitchDamping: d.pitchDamping };
      });
    return { ...(table ? { table } : {}), disc, p, keptOut, versions: others, rms };
  });
  return all.reduce((a, b) => (b.rms < a.rms ? b : a));
}

const wanted = [...new Set([...Object.keys(ALL_DISCS), ...BAG.map((b) => b.id)])].filter((id) => !process.env.DISC || process.env.DISC.split(",").includes(id));
const found: Record<string, unknown> = {};
console.log("Metres ahead / to the right at landing, then metres apart along the whole path\n");
for (const id of wanted) {
  const list = cases(id);
  const line = (d: Disc) => list.map((c) => `${c.name} ${land(d, c)}, ${apart(d, c).toFixed(1)}`).join(" | ");
  console.log(`${id}\n  standard  ${list.map((c) => `${c.name} ${c.track.x.at(-1)!.toFixed(0)}/${c.track.z.at(-1)!.toFixed(0)}`).join(" | ")}`);
  if (ALL_DISCS[id]) console.log(`  as set    ${line(ALL_DISCS[id]!)}`);
  if (!process.env.FIT) continue;
  const slow = isSlow(tablesFor(id)[0]!.disc);
  const best = (slow ? findSlow : findFast)(id, list);
  console.log(`  fitted    ${line(set(best.disc, best.p))}   ${three(best.p)}${best.table ? `, table of the ${best.table}` : ""}`);
  console.log(`  kept out  ${best.keptOut.map((v, i) => `${list[i]!.name} ${v.toFixed(1)}`).join(" | ")}${slow ? " (to the side)" : ""}`);
  found[id] = {
    ...(best.table ? { table: best.table } : {}),
    adjust: asAdjust(best.p),
    versions: best.versions(),
    keptOutM: best.keptOut.map((v) => round(v, 1)),
  };
}
if (process.env.WRITE && process.env.FIT) {
  const file = "src/data/discs/settings.json";
  const old = JSON.parse(readFileSync(file, "utf8")) as { discs: Record<string, unknown> };
  const text = JSON.stringify({ ...old, discs: { ...old.discs, ...found } }, null, 1);
  // short lists and small objects on one line
  writeFileSync(file, `${text.replace(/[[{]\s+([^[\]{}]*?)\s+[\]}]/g, (m) => m.replace(/\s*\n\s*/g, " "))}\n`);
}
if (!process.env.DISC && process.env.FIT) {
  console.log("\nThree filmed throws of a Tern: the engine against film. Each kept out once.");
  const list = film();
  for (const table of ["wraith", "destroyer"]) {
    const d = ALL_DISCS[table]!;
    const best = fit(d, list);
    const out = list.map((c, i) => `${c.name}: ${apart(set(d, best.p), c).toFixed(1)}, kept out ${apart(set(d, fit(d, list.filter((_, k) => k !== i)).p), c).toFixed(1)}`);
    console.log(`  ${table} table  ${out.join(" | ")}   ${three(best.p)}`);
  }
}
if (process.env.ROLL) {
  // Which roll from spin does the film allow? Lift, drag and level are worked out again for each value.
  console.log("\nRoll from spin, metres apart on the three filmed throws (lift, drag, level)");
  for (const table of ["wraith", "roadrunner"])
    for (const spinRoll of [-0.004, -0.002, -0.001, 0, 0.001, 0.002, 0.004]) {
      const { p, rms } = fit({ ...ALL_DISCS[table]!, spinRoll }, film());
      console.log(`  ${table.padEnd(10)} ${String(spinRoll).padStart(6)}: ${rms.toFixed(2)} m   ${three(p)}`);
    }
}
if (!process.env.DISC) {
  console.log("\nThree Wraith throws filmed by a drone (Giljarhus 2022), 4.8 m/s tail wind: the Wraith as set");
  const q = PUBLISHED.throws.map((p) => flyPublishedThrow(ALL_DISCS.wraith!, p));
  console.log(`  ${q.map((r) => `${((100 * (r.modelM - r.measuredM)) / r.measuredM).toFixed(0)} %, ${r.missM.toFixed(0)} m apart`).join(" | ")}`);
}
