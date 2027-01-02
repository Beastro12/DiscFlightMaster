// Every disc against flights of that same disc. This is the standard the discs are set to, see docs/DISCS.md.
//
//   STANDARD=<folder> node scripts/run.mjs scripts/standard.ts            how far each disc is off its flights
//   STANDARD=<folder> FIT=1 node scripts/run.mjs scripts/standard.ts      work out the settings and the versions again
//   ... FIT=1 WRITE=1                                                     and write src/data/discs/settings.json
//   DISC=destroyer                                                        only this one
//
// Lift and drag come from the published airflow, times what six measured throws ask for (scripts/measured.ts). Only the
// level of turn and fade is set on the flights below, on where they bend. Those flights are calculated, not measured, and
// the measured throws turn more than they say. So the level is moved by that as well. Why: docs/DISCS.md.
//
// The flights are by The Disc Lab (thedisclab.com): filmed throws of real discs, a flight model fitted to each mold, and
// its flights at 40, 50, 60 and 70 mph. No licence is stated there, so their files are not part of this repository. The
// folder has <disc>-Beginner.json to <disc>-Professional.json, and tern-film-1, -3, -5
// (filmed) with tern-model-* for scripts/measured.ts.
import { readFileSync, writeFileSync } from "node:fs";
import { ALL_DISCS, BAG, fromBag, isSlow } from "../src/data/discs";
import { flyPublishedThrow, PUBLISHED } from "../src/data/validation";
import { type Disc, type DiscVersion, type Flight, simulate, type ThrowInput } from "../src/physics";
import { DEFAULT_AIR, DEFAULT_THROW } from "../src/state/fields";

const folder = process.env.STANDARD;
if (!folder) throw new Error("Set STANDARD to the folder with the flights, see the top of this file");

/** x ahead, y up, z to the right, every 0.1 s, metres */
interface Track {
  x: number[];
  y: number[];
  z: number[];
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

/**
 * Drivers: what six measured throws of two of them ask for on top of the calculated airflow (scripts/measured.ts):
 * lift 1.12 give or take 0.08, drag 1.04 give or take 0.07.
 */
const DRIVER = { lift: 1.12, drag: 1.04 };
/**
 * Thrown drivers are less stable than the flights below say: Tern 0.0043 give or take 0.0010, Wraith 0.0089 give or take
 * 0.0036, the Destroyer's four laser distances 0.001 give or take 0.0025. Two discs of one mold differ by 0.0025 (own
 * judgement). Together 0.0042 give or take 0.0019 for every driver, and for these three what their own throws add.
 * Slow discs keep their level: nobody has measured one in flight, and nothing says that a driver speaks for them.
 */
const LESS = { tern: 0.0043, wraith: 0.0062, destroyer: 0.0023, other: 0.0042 } as const;
const lessOf = (id: string): number => LESS[id as keyof typeof LESS] ?? LESS.other;
/**
 * Other discs the same evidence allows. What is not known is varied, three values each, in an orthogonal table of nine.
 * - roll from spin: 0.002 either way
 * - spin of the throws in the standard: 16, 20, 24 rpm per mph. With it drag, 5 % either way, slow discs 10 %
 * - lift: 8 % either way for drivers, and with it 5 % of drag, as more of both fits the measured throws as well. Slow
 *   discs 5 % less to 15 % more: the one driver with a wind tunnel table and measured throws flies as if it had 21 % more
 *   lift than the tunnel gives
 * - level: 0.0032 either way, from both doubts above. Slow discs up to 0.006 less stable, in case they are like drivers
 */
const L9 = ["000", "011", "022", "101", "112", "120", "202", "210", "221"].map((r, i) => {
  const [a, b, c] = [...r].map(Number) as [number, number, number];
  return { roll: a - 1, spin: b - 1, lift: c - 1, own: [0, 1, 2, 2, 0, 1, 1, 2, 0][i]! - 1 };
});
const round = (v: number, d: number) => Number(v.toFixed(d));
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
  rms: number;
}
/** own table, or those of other golf discs */
function tablesFor(id: string): { table?: string; disc: Disc }[] {
  const row = BAG.find((b) => b.id === id);
  if (!row) return [{ disc: ALL_DISCS[id]! }];
  const slow = isSlow(row);
  const tables = slow ? (row.sizeMm[3]! < 12 ? ["aviar"] : ["buzzz", "roc"]) : ["wraith", "firebird", "roadrunner", "teebird"];
  return tables.map((table) => ({ table, disc: fromBag(row, table, { adjust: ALL_DISCS[table]!.adjust, versions: [] }) }));
}
/** One rule for every disc. Of several tables the one whose turn and fade come closest to the flights of the disc. */
function find(id: string): Found {
  const all = tablesFor(id).map(({ table, disc }): Found => {
    const slow = isSlow(disc);
    // at 60 mph the source has slow discs far longer than the wind tunnel, so their bend is compared up to 50 mph
    const use = slow ? 2 : 3;
    const list = cases(id).slice(0, use);
    // drivers: the filmed Tern asks for the drag of the table it borrows, not for less because of its wider rim
    const lift = slow ? 1 : DRIVER.lift;
    const drag = !slow ? DRIVER.drag : table ? rimDrag(disc) / dragAt0(disc) : 1;
    const { p, rms } = fitLevel(disc, lift, drag, list);
    const keptOut = list.map((c, i) => bend(set(disc, fitLevel(disc, lift, drag, list.filter((_, k) => k !== i)).p), c));
    const less = slow ? 0 : lessOf(id);
    const versions = () =>
      L9.map(({ roll, spin, lift: up, own }) => {
        const d = { ...disc, spinRoll: 0.002 * roll };
        const q: [number, number] = slow
          ? [[0.95, 1, 1.15][up + 1]!, drag * (1 + 0.1 * spin)]
          : [lift * (1 + 0.08 * up), drag * (1 + 0.05 * (spin + up))];
        const level = fitLevel(d, ...q, cases(id, SPIN_PER_MPH + 4 * spin).slice(0, use)).p[2];
        const moved = slow ? [-0.006, -0.0015, 0.003][own + 1]! : 0.0032 * own - less;
        return { adjust: asAdjust([...q, level + moved]), spinRoll: d.spinRoll, pitchDamping: disc.pitchDamping };
      });
    return { ...(table ? { table } : {}), disc, p: [p[0], p[1], p[2] - less], keptOut, versions, rms };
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
  const best = find(id);
  console.log(`  fitted    ${line(set(best.disc, best.p))}   ${three(best.p)}${best.table ? `, table of the ${best.table}` : ""}`);
  console.log(`  kept out  ${best.keptOut.map((v, i) => `${list[i]!.name} ${v.toFixed(1)}`).join(" | ")} (to the side)`);
  found[id] = {
    ...(best.table ? { table: best.table } : {}),
    adjust: asAdjust(best.p),
    versions: best.versions(),
    keptOutM: best.keptOut.map((v) => round(v, 1)),
  };
}
if (process.env.WRITE && process.env.FIT) {
  // WRITE=<file> puts it somewhere else, for several runs side by side
  const real = "src/data/discs/settings.json";
  const file = process.env.WRITE === "1" ? real : process.env.WRITE;
  const old = JSON.parse(readFileSync(real, "utf8")) as { discs: Record<string, unknown> };
  const text = JSON.stringify({ ...old, discs: { ...old.discs, ...found } }, null, 1);
  // short lists and small objects on one line
  writeFileSync(file, `${text.replace(/[[{]\s+([^[\]{}]*?)\s+[\]}]/g, (m) => m.replace(/\s*\n\s*/g, " "))}\n`);
}
if (!process.env.DISC) {
  console.log("\nThree Wraith throws filmed by a drone (Giljarhus 2022), 4.8 m/s tail wind: the Wraith as set");
  const q = PUBLISHED.throws.map((p) => flyPublishedThrow(ALL_DISCS.wraith!, p));
  console.log(`  ${q.map((r) => `${((100 * (r.modelM - r.measuredM)) / r.measuredM).toFixed(0)} %, ${r.missM.toFixed(0)} m apart`).join(" | ")}`);
}
