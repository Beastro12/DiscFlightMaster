/**
 * The six throws of golf discs whose whole path was measured: three of a Tern (film, The Disc Lab) and three of a Wraith
 * (drone, Giljarhus 2022). Which lift, drag and level of turn and fade do they ask for, when every release may be off by
 * as much as its measurement is? Everything else in the project is calculated, so this is what the discs are checked on.
 *
 *   STANDARD=<folder> node scripts/run.mjs scripts/measured.ts              the fit, and each throw predicted by the others
 *   ... EXTRA=1                                                            is a force missing? Each candidate added once
 *
 * The Tern files are not ours to publish, see scripts/standard.ts. Results: docs/DISCS.md, "Ten measured throws".
 */
import { readFileSync } from "node:fs";
import { ALL_DISCS } from "../src/data/discs";
import { PUBLISHED } from "../src/data/validation";
import { type Disc, simulate } from "../src/physics";
import { DEFAULT_AIR, DEFAULT_THROW } from "../src/state/fields";
const dir = process.env.STANDARD!;
const DEG = 180 / Math.PI;
const read = (n: string) => JSON.parse(readFileSync(`${dir}/${n}.json`, "utf8"));
const sl = (a: number[]) => (-11 * a[0]! + 18 * a[1]! - 9 * a[2]! + 2 * a[3]!) / 0.6;
interface Shot { disc: "tern" | "wraith"; name: string; r: any; air: any; opt: any; yaw: number; pts: { t: number; p: (number | null)[] }[]; sig: number[] }
const shots: Shot[] = [];
for (const n of [1, 3, 5]) {
  const m = read(`tern-model-${n}`), f = read(`tern-film-${n}`);
  const v = [sl(m.x), sl(m.y), sl(m.z)] as number[]; const speedMs = Math.hypot(...v);
  const [a, b, c, w] = [m.rotx[0], m.roty[0], m.rotz[0], m.rotw[0]];
  const up = [2 * (a * b - w * c), 1 - 2 * (a * a + c * c), 2 * (b * c + w * a)];
  const launchDeg = Math.atan2(v[1]!, Math.hypot(v[0]!, v[2]!)) * DEG; const hyzerDeg = -Math.asin(up[2]!) * DEG;
  const pts = []; for (let i = 3; i < f.x.length; i += 3) pts.push({ t: i * 0.1, p: [f.x[i], -f.z[i], f.y[i]] });
  shots.push({ disc: "tern", name: `T${n}`, r: { speedMs, spinRpm: 20 * speedMs / 0.44704, launchDeg, noseDeg: Math.atan2(-up[0]!, up[1]!) * DEG - launchDeg, hyzerDeg, heightM: 1.5 }, air: { ...DEFAULT_AIR, elevationM: 0, temperatureC: 21 }, opt: {}, yaw: 0, pts, sig: [0.3, 1, 1, 2, 1] });
}
for (const p of PUBLISHED.throws) {
  const pts = []; for (let i = 8; i < p.t.length; i += 9) pts.push({ t: p.t[i]!, p: [p.x[i]! - p.x[0]!, p.y[i]! - p.y[0]!, null] });
  shots.push({ disc: "wraith", name: `W${p.id}`, r: { speedMs: p.speedMs, spinRpm: p.spinRadS * 60 / 2 / Math.PI, launchDeg: p.launchDeg, noseDeg: p.noseDeg, hyzerDeg: p.hyzerDeg, heightM: PUBLISHED.releaseHeightM }, air: { windMs: PUBLISHED.tailwindMs, windFromDeg: 180 + p.yawDeg, elevationM: 0, temperatureC: 15 }, opt: { windProfile: PUBLISHED.windProfile }, yaw: p.yawDeg, pts: [...pts, { t: p.touchdownS, p: [null, null, 0.1] as any }], sig: [0.6, 2, 2, 5, 2] });
}
/** what is searched: name, start, how far it may reasonably be off */
type G = { k: string; at: number; w: number };
/**
 * One lift and one drag for both discs, on top of the published airflow. The level of each disc counts from the one its
 * flat flights by The Disc Lab ask for, which moves with lift.
 */
const TUNNEL = process.env.TUNNEL ? (JSON.parse(readFileSync(process.env.TUNNEL, "utf8")) as Disc["aero"]) : null;
const BASE: G[] = [
  { k: "lift", at: 1, w: 0.15 },
  { k: "drag", at: 1, w: 0.1 },
  { k: "off_tern", at: 0, w: 0.01 },
  { k: "off_wraith", at: 0, w: 0.01 },
  { k: "wind", at: 0, w: 1 },
];
const FLAT: Record<string, number> = { tern: -0.0089, wraith: 0.0137 };
const levelOf = (id: string, lift: number) => FLAT[id]! + 0.0155 * (lift - 1.06);
const EXTRA: Record<string, G[]> = {
  none: [], slope: [{ k: "slope", at: 0, w: 0.5 }], induced: [{ k: "induced", at: 0, w: 0.5 }], roll: [{ k: "roll", at: 0, w: 0.006 }], liftslope: [{ k: "cla", at: 0, w: 0.3 }], damp: [{ k: "damp", at: 0, w: 2 }],
};
const table = (d: Disc, g: Record<string, number>, s: string): Disc => {
  const A = d.aero; const at = (v: number[], x: number) => { let i = A.alphaDeg.findIndex((a) => a >= x); if (i < 1) i = 1; const f = (x - A.alphaDeg[i - 1]!) / (A.alphaDeg[i]! - A.alphaDeg[i - 1]!); return v[i - 1]! + f * (v[i]! - v[i - 1]!); };
  const cm4 = at(A.CM, 4), cl0 = at(A.CL, 0), cd0 = Math.min(...A.CD.slice(0, 40));
  return { ...d, aero: { ...A, CM: A.CM.map((v) => cm4 + (v - cm4) * (1 + (g.slope ?? 0))), CD: A.CD.map((v) => cd0 + (v - cd0) * (1 + (g.induced ?? 0))), CL: A.CL.map((v) => cl0 + (v - cl0) * (1 + (g.cla ?? 0))) },
    spinRoll: g.roll ?? 0, pitchDamping: d.pitchDamping * Math.exp(g.damp ?? 0), adjust: { clScale: g.lift!, cdScale: g.drag!, cmShift: levelOf(s, g.lift!) + g[`off_${s}`]! } };
};
const PT = 1; // metres a path may be off
function resid(list: Shot[], g: Record<string, number>, loc: number[][], raw = false): number[] {
  const out: number[] = [];
  const D = { tern: table(ALL_DISCS.tern!, g, "tern"), wraith: table(TUNNEL ? { ...ALL_DISCS.wraith!, aero: TUNNEL } : ALL_DISCS.wraith!, g, "wraith") };
  list.forEach((s, k) => {
    const e = loc[k]!;
    const air = s.disc === "wraith" ? { ...s.air, windMs: s.air.windMs + g.wind! } : s.air;
    const f = simulate({ ...DEFAULT_THROW, wobbleDeg: 0, ...s.r, speedMs: s.r.speedMs + e[0]! * s.sig[0]!, launchDeg: s.r.launchDeg + e[1]! * s.sig[1]!, noseDeg: s.r.noseDeg + e[2]! * s.sig[2]!, hyzerDeg: s.r.hyzerDeg + e[3]! * s.sig[3]! }, D[s.disc], air, { skip: false, dt: 4e-3, sampleEvery: 4, ...s.opt });
    const yaw = (s.yaw + e[4]! * s.sig[4]!) / DEG, c = Math.cos(yaw), q = Math.sin(yaw); const S = f.samples; let j = 0;
    const w = Math.sqrt(8 / s.pts.length); // points of one path are not independent: count about 8
    for (const p of s.pts) {
      const last = S.at(-1)!;
      if (p.p[0] === null) { out.push(raw ? (last.t - p.t) : (last.t - p.t) / 0.15); continue; }
      while (j < S.length - 2 && S[j + 1]!.t < p.t) j++;
      const a = S[j]!, b = S[j + 1]!; const u = Math.min(1, (p.t - a.t) / (b.t - a.t)); const x = a.x + u * (b.x - a.x), y = a.y + u * (b.y - a.y), z = a.z + u * (b.z - a.z);
      const m = [x * c - y * q, x * q + y * c, z];
      p.p.forEach((v, i) => { if (v !== null) out.push(raw ? m[i]! - v : (w * (m[i]! - v)) / PT); });
    }
  });
  return out;
}
function solve(A: number[][], b: number[]) { const n = b.length, m = A.map((r, i) => [...r, b[i]!]); for (let i = 0; i < n; i++) { let t = i; for (let k = i + 1; k < n; k++) if (Math.abs(m[k]![i]!) > Math.abs(m[t]![i]!)) t = k; [m[i], m[t]] = [m[t]!, m[i]!]; for (let k = 0; k < n; k++) if (k !== i) { const f = m[k]![i]! / m[i]![i]!; for (let j = i; j <= n; j++) m[k]![j]! -= f * m[i]![j]!; } } return m.map((r, i) => r[n]! / r[i]!); }
function fit(list: Shot[], G: G[], fixed?: Record<string, number>, start?: number[]) {
  const ng = fixed ? 0 : G.length; const n = ng + 5 * list.length;
  const un = (v: number[]) => ({ g: fixed ?? Object.fromEntries(G.map((q, i) => [q.k, q.at + v[i]! * q.w])), loc: list.map((_, k) => v.slice(ng + 5 * k, ng + 5 * k + 5)) });
  const res = (v: number[]) => { const { g, loc } = un(v); return [...resid(list, g, loc), ...v]; };
  const ss = (r: number[]) => r.reduce((s, q) => s + q * q, 0);
  let v = start ?? Array(n).fill(0), r = res(v), e = ss(r), damp = 0.1;
  for (let it = 0; it < 30; it++) {
    const J = v.map((_: number, i: number) => { const q = [...v]; q[i] += 0.02; return res(q).map((x, k) => (x - r[k]!) / 0.02); });
    const A = J.map((a: number[]) => J.map((b: number[]) => a.reduce((s, x, i) => s + x * b[i]!, 0))); const b = J.map((a: number[]) => -a.reduce((s, x, i) => s + x * r[i]!, 0));
    let ok = false;
    for (let k = 0; k < 7 && !ok; k++) { const d = solve(A.map((row: number[], i: number) => row.map((x, j) => (i === j ? x * (1 + damp) : x))), b); const q = v.map((x: number, i: number) => x + d[i]!); const rr = res(q), f = ss(rr); if (f < e) { ok = e - f > 0.02; v = q; r = rr; e = f; damp /= 4; break; } damp *= 5; }
    if (!ok) break;
  }
  return { ...un(v), e, v };
}
const say = (g: Record<string, number>) => Object.entries(g).map(([k, v]) => `${k} ${v.toFixed(k.startsWith("off") || k === "roll" ? 4 : 2)}`).join(", ");
const far = (s: Shot, g: Record<string, number>, loc: number[]) => {
  const r = resid([s], g, [loc], true);
  return Math.sqrt(r.reduce((q, x) => q + x * x, 0) / s.pts.length);
};
const NONE = [0, 0, 0, 0, 0];
if (process.env.EXTRA) {
  for (const [name, more] of Object.entries(EXTRA)) {
    const a = fit(shots, [...BASE, ...more]);
    console.log(`${name.padEnd(10)} misfit ${a.e.toFixed(1)}   ${say(a.g)}`);
  }
} else {
  const a = fit(shots, BASE);
  console.log(`All six: ${say(a.g)}`);
  console.log(`  metres off along the path: ${shots.map((s, k) => `${s.name} ${far(s, a.g, a.loc[k]!).toFixed(1)}`).join(", ")}`);
  console.log(`  releases moved, in units of their own error: at most ${Math.max(...a.loc.flat().map(Math.abs)).toFixed(1)}`);
  // each of the numbers: how much worse when it is held a little lower and higher
  for (const { k, w } of BASE.slice(0, 4)) {
    const h = 0.5 * w;
    const held = (v: number) => fit(shots, BASE.map((g) => (g.k === k ? { ...g, at: v, w: 1e-5 } : g))).e;
    const bend = (held(a.g[k]! - h) + held(a.g[k]! + h) - 2 * a.e) / (h * h);
    console.log(`  ${k}: ${a.g[k]!.toFixed(4)} give or take ${Math.sqrt(2 / Math.max(bend, 1e-9)).toFixed(4)}`);
  }
  console.log("Each throw predicted from the other five, with its release exactly as written down:");
  shots.forEach((s, k) => {
    const others = shots.filter((_, i) => i !== k);
    const b = fit(others, BASE);
    const old = ALL_DISCS[s.disc]!.adjust;
    const now = { ...b.g, lift: old.clScale, drag: old.cdScale, [`off_${s.disc}`]: old.cmShift - levelOf(s.disc, old.clScale) };
    console.log(`  ${s.name}: ${far(s, b.g, NONE).toFixed(1)} m off along the path, with the disc as the app has it ${far(s, now, NONE).toFixed(1)} m`);
  });
}
