/**
 * What slope, ground and height do to a throw, next to what is known. Expected before the first run:
 * - PDGA course design: a hole plays 3 times its climb longer, more than that above 10 %.
 * - calm air, level field: nothing changes.
 * - hard ground skips further than grass, long grass and loose snow stop the disc.
 */
import { DISCS } from "../src/data/discs";
import { type Cover, type GroundInput, LEVEL, simulate, SURFACES, type ThrowInput } from "../src/physics";
import { DEFAULT_AIR, STARTER_THROW } from "../src/state/fields";

const disc = DISCS.destroyer!;
const fly = (t: Partial<ThrowInput>, g: Partial<GroundInput> = {}, air = {}, skip = false, d = disc) =>
  simulate({ ...STARTER_THROW, wobbleDeg: 0, ...t }, d, { ...DEFAULT_AIR, ...air }, { ground: { ...LEVEL, ...g }, skip, dt: 2e-3 });
const n = (v: number, d = 0) => v.toFixed(d).padStart(6);

/** the farthest carry along the line when launch and hyzer are chosen for this ground */
function best(g: Partial<GroundInput>, speedMs: number, d = disc) {
  let top = { m: 0, launch: 0, hyzer: 0, side: 0, z: 0 };
  for (let launch = -12; launch <= 24; launch += 1)
    for (let hyzer = 0; hyzer <= 24; hyzer += 3) {
      const s = fly({ launchDeg: launch, hyzerDeg: hyzer, speedMs }, g, {}, false, d).summary;
      const m = Math.sqrt(s.carryM ** 2 - s.landingY ** 2);
      if (m > top.m && s.landingY > 0 && s.landingY < 0.25 * m) top = { m, launch, hyzer, side: s.landingY, z: s.landingZ };
    }
  return top;
}

if (!process.env.SHORT) console.log("SLOPE AHEAD, angles chosen for the slope. Rule: metres lost = factor x climb, factor 3 up to 10 %");
if (!process.env.SHORT) for (const [name, kmh] of [["destroyer", 97], ["destroyer", 80], ["teebird", 90], ["buzzz", 80]] as const) {
  const d = DISCS[name]!;
  const flat = best({}, kmh / 3.6, d);
  console.log(`${name} ${kmh} km/h, level ${n(flat.m)} m, launch ${flat.launch}, hyzer ${flat.hyzer}`);
  for (const uphillPct of [-20, -10, -5, 5, 10, 20]) {
    const b = best({ uphillPct }, kmh / 3.6, d);
    console.log(`  ${n(uphillPct)} %  ${n(b.m)} m  launch ${n(b.launch)}  hyzer ${n(b.hyzer)}  climb ${n(b.z, 1)}  factor ${n((flat.m - b.m) / b.z, 1)}`);
  }
}

console.log("\nSAME THROW, only the ground changes (Destroyer, standard throw)");
for (const [name, g] of [
  ["level", {}],
  ["10 % up", { uphillPct: 10 }],
  ["10 % down", { uphillPct: -10 }],
  ["10 % falls right", { sidePct: 10 }],
  ["10 % falls left", { sidePct: -10 }],
  ["tee 10 m up", { teeM: 10 }],
  ["tee 25 m up", { teeM: 25 }],
] as const) {
  const f = fly({}, g, {}, true);
  const s = f.summary;
  console.log(`${name.padEnd(18)} carry ${n(s.carryM)}  side ${n(s.landingY)}  time ${n(s.airTimeS, 1)}  total ${n(s.totalM)}  ends ${n(f.samples.at(-1)!.t, 1)} s`);
}

console.log("\nON THE GROUND: metres from first touch to rest, middle and range over 40 mixed throws");
for (const cover of Object.keys(SURFACES) as Cover[]) {
  const all: number[] = [];
  const times: number[] = [];
  for (const speedMs of [20, 24, 28])
    for (const hyzerDeg of [-10, 0, 8, 16, 28])
      for (const launchDeg of [3, 7, 12]) {
        const f = fly({ speedMs, hyzerDeg, launchDeg }, { cover }, {}, true);
        const [a, b] = [f.samples[f.landIndex]!, f.samples.at(-1)!];
        all.push(Math.hypot(a.x - b.x, a.y - b.y));
        times.push(b.t - a.t);
      }
  all.sort((a, b) => a - b);
  times.sort((a, b) => a - b);
  console.log(`${cover.padEnd(6)} middle ${n(all[22]!, 1)}  half between ${n(all[11]!, 1)} and ${n(all[33]!, 1)}  most ${n(all[44]!, 1)}   seconds ${n(times[22]!, 1)}`);
}

console.log("\nWIND 5 m/s ON A SLOPE: carry, with and without the slope");
for (const windFromDeg of [0, 180])
  for (const uphillPct of [-10, 0, 10]) {
    const s = fly({}, { uphillPct }, { windMs: 5, windFromDeg }).summary;
    console.log(`${windFromDeg ? "tail" : "head"} ${n(uphillPct)} %  carry ${n(s.carryM)}  side ${n(s.landingY)}`);
  }
