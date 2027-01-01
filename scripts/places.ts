/**
 * Hill, valley, trees and basket: what they do to a throw, next to what was expected before the first run:
 * - a valley in front of a level landing changes the carry by less than 2 m in calm air; a hill higher than the path
 *   stops the disc on its near side.
 * - a trunk hit in the middle sends the disc back, one that is grazed turns it by less than 30 degrees, and never does a
 *   hit give energy.
 * - the narrower the gap, the more throws hit. None goes through a trunk, none hangs in a tree.
 * About half a minute. Ends with an error when one of these does not hold.
 */
import { DISCS } from "../src/data/discs";
import { type Flight, type GroundInput, LEVEL, simulate, type ThrowInput, trunkAt, type Tree, woodOf } from "../src/physics";
import { Wood } from "../src/physics/trees";
import { DEFAULT_AIR, PLACES, STARTER_THROW } from "../src/state/fields";
import { basketWords, fromBasket, mandoBy, mandoWords, treeMet, treeWords } from "../src/state/place";
import { shotsAt, steady, TYPICAL_SPREAD } from "../src/state/shots";

const disc = DISCS.destroyer!;
const n = (v: number, d = 0, w = 6) => v.toFixed(d).padStart(w);
const fails: string[] = [];
const must = (ok: boolean, what: string) => ok || fails.push(what);
const fly = (t: Partial<ThrowInput> = {}, g: Partial<GroundInput> = {}, air = {}) =>
  simulate({ ...STARTER_THROW, ...t }, disc, { ...DEFAULT_AIR, ...air }, { ground: { ...LEVEL, ...g }, dt: 2e-3 });

console.log("HILL AND VALLEY, calm air, standard throw. Carry, and the height it lands at");
const level = fly().summary;
console.log(`  none            ${n(level.carryM)} m`);
for (const [hillM, hillAtM] of [[-10, 50], [-15, 80], [3, 60], [6, 60], [10, 60], [10, 110]] as const) {
  const s = fly({}, { hillM, hillAtM, hillLongM: 70 }).summary;
  console.log(`  ${n(hillM)} m at ${n(hillAtM, 0, 3)} m ${n(s.carryM)} m, ${n(s.landingZ, 1, 4)} m high`);
  if (hillAtM === 50) must(Math.abs(s.carryM - level.carryM) < 2, "a valley changes the carry");
  if (hillM === 10 && hillAtM === 60) must(s.carryM < 60, "a hill does not stop the disc");
}

console.log("\nWIND OVER A HILL of 6 m at 60 m, 80 m long. Carry and side, next to the same wind on a level field");
for (const [name, windFromDeg] of [["head", 0], ["tail", 180], ["side", 90]] as const)
  for (const windMs of [3, 6]) {
    const t = { launchDeg: 11 };
    const a = fly(t, {}, { windMs, windFromDeg }).summary;
    const b = fly(t, { hillM: 6, hillAtM: 60, hillLongM: 80 }, { windMs, windFromDeg }).summary;
    console.log(
      `  ${name} ${windMs} m/s  level ${n(a.carryM)} m, ${n(a.landingY)} left   hill ${n(b.carryM)} m, ${n(b.landingY)} left`,
    );
  }

console.log("\nONE TRUNK 20 m ahead, hit this far from its middle (share of the reach). Turned, and speed before and after");
const one: Tree = { x: 20, y: 0, height: 18, crown: 3, kind: 0, mirrored: false, shade: 0 };
const flat = { wobbleDeg: 0, hyzerDeg: 0, launchDeg: 3 };
const against = (trees: Tree[], t: Partial<ThrowInput> = flat) =>
  simulate({ ...STARTER_THROW, ...t }, disc, DEFAULT_AIR, { wood: new Wood(trees) });
const free = against([]);
const there = free.samples.find((s) => s.x >= one.x)!;
const reach = trunkAt(one, there.z) + disc.diameterM / 2;
const around = (f: Flight) => {
  const i = f.samples.findIndex((s) => s.t > f.trees[0]!.t);
  return [f.samples[i - 2]!, f.samples[i + 2]!] as const;
};
const energy = (s: { speed: number; spin: number }) => s.speed ** 2 + disc.inertiaPerMass.axial * s.spin ** 2;
for (const off of [-0.97, -0.8, -0.5, -0.2, 0, 0.2, 0.5, 0.8, 0.97, 1.1]) {
  const f = against([{ ...one, y: there.y + off * reach }]);
  if (!f.trees.length) {
    console.log(`  ${n(off, 2)}  missed, carry ${n(f.summary.carryM)} m`);
    must(Math.abs(off) > 1, "a trunk in the way is missed");
    continue;
  }
  const [a, b] = around(f);
  const turned = (Math.acos((a.vx * b.vx + a.vy * b.vy + a.vz * b.vz) / (a.speed * b.speed)) * 180) / Math.PI;
  console.log(
    `  ${n(off, 2)}  ${n(turned)} deg  ${n(a.speed, 1)} to ${n(b.speed, 1)} m/s  carry ${n(f.summary.carryM)} m, ${n(f.summary.landingY)} left`,
  );
  must(energy(b) < energy(a), `a hit at ${off} gives energy`);
  if (Math.abs(off) < 0.1) must(turned > 120, "a hit in the middle does not send it back");
  if (Math.abs(off) > 0.95) must(turned < 30, "a graze turns it too much");
}

console.log("\nONE CROWN 50 m ahead, in the middle of the path");
const drive = { launchDeg: 9 };
const open = against([], drive);
const at50 = open.samples.find((s) => s.x >= 50)!;
for (const [name, kind, height] of [["fir", 0, 19], ["broad tree", 2, 14]] as const) {
  const f = against([{ ...one, x: 50, y: at50.y + 0.9, kind, height }], drive);
  const hit = f.trees[0];
  console.log(
    `  ${name.padEnd(11)} ${hit ? `${hit.part}, ${n(hit.before, 1)} to ${n(hit.after, 1)} m/s` : "missed"}, carry ${n(f.summary.carryM)} m instead of ${n(open.summary.carryM)}`,
  );
}

console.log("\n300 MIXED THROWS through lanes of these widths: met a trunk, only leaves, nothing. Median carry");
const r = (k: number, j: number) => {
  const v = Math.sin(k * 12.9898 + j * 78.233) * 43758.5453;
  return v - Math.floor(v);
};
const ids = Object.keys(DISCS);
let before = 1e9;
for (const gapM of [4, 8, 15, 30]) {
  const wood = woodOf({ ...LEVEL, gapM })!;
  const count = { trunk: 0, leaves: 0, nothing: 0 };
  const carries: number[] = [];
  for (let k = 0; k < 300; k++) {
    const t: ThrowInput = {
      ...STARTER_THROW,
      speedMs: 18 + 14 * r(k, 1),
      launchDeg: 12 * r(k, 2) - 1,
      hyzerDeg: 40 * r(k, 3) - 12,
      aimDeg: 16 * r(k, 4) - 6,
      noseDeg: 6 * r(k, 5) - 3,
      wobbleDeg: 7 * r(k, 6),
      throwType: k % 4 ? "backhand" : "forehand",
    };
    const f = simulate(t, DISCS[ids[k % ids.length]!]!, DEFAULT_AIR, { ground: { ...LEVEL, gapM }, dt: 2e-3 });
    count[treeMet(f)?.part ?? "nothing"]++;
    carries.push(f.summary.carryM);
    must(f.samples.at(-1)!.speed === 0, `throw ${k} at ${gapM} m does not come to rest`);
    for (const s of f.samples)
      for (const tree of wood.near(s.x, s.y))
        must(Math.hypot(s.x - tree.x, s.y - tree.y) > trunkAt(tree, s.z), `throw ${k} at ${gapM} m is inside a trunk`);
  }
  carries.sort((a, b) => a - b);
  console.log(
    `  ${n(gapM, 0, 3)} m  trunk ${n(count.trunk, 0, 3)}  leaves ${n(count.leaves, 0, 3)}  nothing ${n(count.nothing, 0, 3)}  carry ${n(carries[150]!)} m`,
  );
  must(count.trunk <= before, "a wider lane is hit more often");
  before = count.trunk;
}

console.log("\nTHROWN FOR THE PLACE, at most the standard speed. Expected: at rest within 5 m, in woods within 12");
// A mando asks for one kind of line, and not every disc flies it: there one of the three has to, and the others may not
for (const p of PLACES.filter((q) => q.ground.basketM > 0)) {
  const there: number[] = [];
  for (const id of ["destroyer", "teebird", "buzzz"]) {
    const q = { disc: DISCS[id]!, throw: STARTER_THROW, air: p.air, ground: p.ground, spread: TYPICAL_SPREAD };
    const shot = shotsAt(q)[0]!;
    const t = steady(q, shot.throw);
    const f = simulate(t, DISCS[id]!, p.air, { ground: p.ground });
    const words = [treeWords(f, "metric"), mandoWords(p.ground, f, "metric"), basketWords(p.ground, f, "metric")].filter(Boolean).join(". ");
    console.log(
      `  ${p.name.padEnd(14)} ${id.padEnd(10)} ${shot.kind.padEnd(8)} ${n(100 * shot.power, 0, 3)} %  launch ${n(t.launchDeg, 1, 5)}  hyzer ${n(t.hyzerDeg, 1, 5)}  aim ${n(t.aimDeg, 1, 5)}  ${n(10 * shot.chance, 1, 4)} of 10  ${words}`,
    );
    const away = fromBasket(p.ground, f.samples.at(-1)!)!.away;
    if (p.ground.mandoM) there.push(mandoBy(p.ground, f)! > 0 ? away : Number.POSITIVE_INFINITY);
    else
      must(
        away < (p.ground.gapM ? 12 : 5) || shot.power === 1,
        `${p.name}, ${id}: at rest ${away.toFixed(0)} m away`,
      );
  }
  must(!there.length || Math.min(...there) < 5, `${p.name}: none of the three discs gets round it`);
}

console.log(`\n${fails.length} not as expected`);
for (const f of new Set(fails)) console.log(`  ${f}`);
if (fails.length) process.exitCode = 1;
