/**
 * "My farthest line", against a slow search that leaves nothing out, and against what has to be so. Written down before
 * the first run:
 *  1 the quick search is at most 2 m shorter in the middle than the slow one, over twelve discs, arms, winds and places
 *  2 more speed goes farther. Uphill is shorter, downhill farther, head wind shorter
 *  3 a driver is the farthest disc, and a putter the shortest of these
 *  4 the same arm goes farther on ice than on grass, and no farther on snow than on grass
 *  5 a left-hander gets the same line in the mirror
 *  6 a player who varies half as much goes at least as far in the middle, and on the same line the throws end closer
 *    together. First I had expected that of the best line too. It is not so: who is steadier can take a bolder line
 * A minute or two. Ends with an error when one of these does not hold.
 */
import { DISCS } from "../src/data/discs";
import type { AirInput, GroundInput, ThrowInput } from "../src/physics";
import { simulate } from "../src/physics";
import { type Far, findFarthest, lineTo } from "../src/state/far";
import { DEFAULT_AIR, DEFAULT_GROUND, STARTER_THROW } from "../src/state/fields";
import { ROUGH, type Situation, SLIPS, slipped, tenth, TYPICAL_SPREAD } from "../src/state/shots";

const at = (
  id: string,
  ground: Partial<GroundInput> = {},
  air: Partial<AirInput> = {},
  t: Partial<ThrowInput> = {},
  calm = 1,
): Situation => ({
  disc: DISCS[id]!,
  throw: { ...STARTER_THROW, aimDeg: 0, ...t },
  air: { ...DEFAULT_AIR, ...air },
  ground: { ...DEFAULT_GROUND, ...ground },
  spread: Object.fromEntries(Object.entries(TYPICAL_SPREAD).map(([k, v]) => [k, v * calm])) as Situation["spread"],
});
const find = (q: Situation): Far => {
  const search = findFarthest(q);
  for (;;) {
    const { done, value } = search.next();
    if (done) return value!;
  }
};
const middle = (q: Situation, t: ThrowInput): number => {
  const line = (lineTo(q) * Math.PI) / 180;
  const m = SLIPS.map((s) => {
    const { x, y } = slipped(q, t, 1, s).samples.at(-1)!;
    return x * Math.cos(line) - y * Math.sin(line);
  }).sort((a, b) => a - b);
  return (m[m.length / 2 - 1]! + m[m.length / 2]!) / 2;
};
/** every launch in steps of 2 and hyzer in steps of 5, each aimed and thrown forty times */
function slow(q: Situation): { metres: number; t: ThrowInput } {
  const slope = Math.round((Math.atan(q.ground.uphillPct / 100) * 180) / Math.PI);
  let best = { metres: 0, t: q.throw };
  for (let launchDeg = slope - 2; launchDeg <= slope + 24; launchDeg += 2)
    for (let hyzerDeg = -25; hyzerDeg <= 40; hyzerDeg += 5) {
      let t: ThrowInput = { ...q.throw, launchDeg, hyzerDeg, aimDeg: lineTo(q) };
      for (let i = 0; i < 3; i++) {
        const { x, y } = simulate(t, q.disc, q.air, { ...ROUGH, ground: q.ground }).samples.at(-1)!;
        t = { ...t, aimDeg: tenth(t.aimDeg + lineTo(q) + (Math.atan2(y, x) * 180) / Math.PI) };
      }
      const metres = middle(q, t);
      if (metres > best.metres) best = { metres, t };
    }
  return best;
}

let wrong = 0;
const check = (what: string, ok: boolean, seen: string) => {
  if (!ok) wrong++;
  console.log(`${ok ? "ok      " : "MISMATCH"}  ${what}: ${seen}`);
};
const say = (f: Far) =>
  `${f.middle.toFixed(0)} m (half ${f.low.toFixed(0)} to ${f.high.toFixed(0)}), planned ${f.planned.toFixed(0)}, launch ${f.throw.launchDeg.toFixed(1)}, hyzer ${f.throw.hyzerDeg.toFixed(0)}, aim ${f.throw.aimDeg.toFixed(1)}, ${f.kind}`;

const PLACES: [string, Situation][] = [
  ["Destroyer, calm", at("destroyer")],
  ["Firebird, calm", at("firebird")],
  ["Roadrunner, calm", at("roadrunner")],
  ["Buzzz, calm", at("buzzz")],
  ["Aviar, calm", at("aviar")],
  ["Destroyer, head wind 6 m/s", at("destroyer", {}, { windMs: 6, windFromDeg: 0 })],
  ["Teebird, tail wind 6 m/s", at("teebird", {}, { windMs: 6, windFromDeg: 180 })],
  ["Destroyer, wind from the left 6 m/s", at("destroyer", {}, { windMs: 6, windFromDeg: 270 })],
  ["Teebird, uphill 10 %", at("teebird", { uphillPct: 10 })],
  ["Destroyer, between trees 12 m apart", at("destroyer", { gapM: 12 })],
  ["Destroyer, a faster and cleaner arm", at("destroyer", {}, {}, { speedMs: 29, spinRpm: 1300, wobbleDeg: 2.5, noseDeg: 1 })],
  ["Teebird, a faster and cleaner arm", at("teebird", {}, {}, { speedMs: 29, spinRpm: 1300, wobbleDeg: 2.5, noseDeg: 1 })],
];
const quick = process.argv.includes("quick");
// "0-3" compares only these places with the slow search, so that parts can run side by side
const part = process.argv.find((a) => /^\d+-\d+$/.test(a));
const [from, to] = part ? part.split("-").map(Number) : [0, PLACES.length];
const found = new Map<string, Far>();
const t0 = Date.now();
for (const [name, q] of PLACES) found.set(name, find(q));
console.log(`${((Date.now() - t0) / PLACES.length / 1000).toFixed(1)} s for each disc\n`);
for (const [name, q] of PLACES.slice(from, to)) {
  const f = found.get(name)!;
  console.log(`${name.padEnd(36)} ${say(f)}`);
  if (quick) continue;
  const all = slow(q);
  const mine = middle(q, f.throw);
  check("  against the slow search", mine > all.metres - 2, `${mine.toFixed(1)} against ${all.metres.toFixed(1)} m (launch ${all.t.launchDeg}, hyzer ${all.t.hyzerDeg})`);
}
console.log();
const calm = found.get("Destroyer, calm")!;
const far = (q: Situation) => find(q);
const less = (what: string, a: Far, b: Far, by = 0) =>
  check(what, a.middle < b.middle + by, `${a.middle.toFixed(0)} and ${b.middle.toFixed(0)} m`);
less("10 km/h more goes farther", calm, far(at("destroyer", {}, {}, { speedMs: STARTER_THROW.speedMs + 10 / 3.6 })));
less("uphill is shorter", found.get("Teebird, uphill 10 %")!, far(at("teebird")));
less("downhill is farther", far(at("teebird")), far(at("teebird", { uphillPct: -10 })));
less("head wind is shorter", found.get("Destroyer, head wind 6 m/s")!, calm);
const order = ["Destroyer", "Roadrunner", "Buzzz", "Aviar"].map((n) => found.get(`${n}, calm`)!);
less("a putter is the shortest", order[3]!, order[2]!);
less("a midrange goes less far than a driver", order[2]!, order[0]!);
less("grass holds more than ice", calm, far(at("destroyer", { cover: "ice" })));
less("snow lets it go no farther than grass", far(at("destroyer", { cover: "snow" })), calm, 1);
const left = far(at("destroyer", {}, {}, { hand: "left" }));
check("a left-hander gets the mirror", Math.abs(left.middle - calm.middle) < 0.5 && Math.abs(left.throw.aimDeg + calm.throw.aimDeg) < 0.11, say(left));
const steady = far(at("destroyer", {}, {}, {}, 0.5));
check("half the spread: at least as far", steady.middle > calm.middle - 2, say(steady));
const width = (q: Situation) => {
  const m = SLIPS.map((s) => slipped(q, calm.throw, 1, s).samples.at(-1)!.x).sort((a, b) => a - b);
  return m[30]! - m[10]!;
};
const [loose, tight] = [width(at("destroyer")), width(at("destroyer", {}, {}, {}, 0.5))];
check("half the spread on the same line: closer together", tight < loose, `half of them within ${tight.toFixed(0)} m, before ${loose.toFixed(0)} m`);
console.log(`\n${wrong} mismatches`);
process.exitCode = wrong ? 1 : 0;
