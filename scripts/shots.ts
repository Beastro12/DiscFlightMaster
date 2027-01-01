/**
 * "Same spot, other shot": situations on a course, and what an experienced player would expect there. Written down
 * before the first run:
 *  1 close and calm (60 m): a slow disc does it. A midrange or putter is named first, with less than full power
 *  2 far and calm (105 m): a driver, the putter is out of it
 *  3 too far (170 m): nothing gets there
 *  4 the farther the basket, the less often a throw ends near it
 *  5 head wind: less often than in calm air, and the disc of choice is as stable or more so
 *  6 tail wind: the disc of choice is as understable as against the wind, or more so
 *  7 strong wind from the side: less often than in calm air, from both sides
 *  8 a lane of 10 m between trees: less often than in the open, and trunks are hit
 *  9 a lane with the basket round the corner to the left: a shot that ends to the left, so a backhand hyzer or a
 *    forehand turnover. To the right the other way round. This is the textbook use of both (Innova, UDisc, see docs)
 * 10 uphill needs more power or another disc, downhill less
 * 11 a left-hander sees the same place in the mirror: the same shots in the same words
 * 12 a player who varies half as much ends near it more often, everywhere
 * 13 the wind turns from head to tail: the shot of before, thrown unchanged, is worse than the new answer
 * 14 round a post that stands 12 m left of the line, and back to the basket: the line bends to the right. So a backhand
 *    turnover or a forehand hyzer. Round one on the right side the other way round. Not easier than without the post
 * About two minutes. Ends with an error when one of these does not hold.
 */
import { spawn } from "node:child_process";
import { DISCS, flightNumbers } from "../src/data/discs";
import type { AirInput, GroundInput, ThrowType } from "../src/physics";
import { DEFAULT_AIR, DEFAULT_GROUND, STARTER_THROW } from "../src/state/fields";
import { lineWords, missWords } from "../src/state/lines";
import { ownPart, typical } from "../src/state/numbers";
import { gradesOf, inOrder, speedOf } from "../src/state/order";
import { better, finished, lookAgain, type Shot, shotsAt, type Situation } from "../src/state/shots";

const BAG = ["destroyer", "firebird", "teebird", "roadrunner", "buzzz", "aviar"];
interface Case { ground?: Partial<GroundInput>; air?: Partial<AirInput>; left?: boolean; calm?: number }
const CASES: Record<string, Case> = {
  "40 m": { ground: { basketM: 40 } },
  "60 m": { ground: { basketM: 60 } },
  "80 m": { ground: { basketM: 80 } },
  "105 m": { ground: { basketM: 105 } },
  "170 m": { ground: { basketM: 170 } },
  "80 m, head wind": { ground: { basketM: 80 }, air: { windMs: 6, windFromDeg: 0 } },
  "80 m, tail wind": { ground: { basketM: 80 }, air: { windMs: 6, windFromDeg: 180 } },
  "80 m, from the right": { ground: { basketM: 80 }, air: { windMs: 6, windFromDeg: 90 } },
  "80 m, from the left": { ground: { basketM: 80 }, air: { windMs: 6, windFromDeg: 270 } },
  "80 m, lane": { ground: { basketM: 80, gapM: 10 } },
  "corner left": { ground: { basketM: 80, basketSideM: -20, gapM: 12 } },
  "corner right": { ground: { basketM: 80, basketSideM: 20, gapM: 12 } },
  "left round the mando": { ground: { basketM: 80, mandoM: 45, mandoSideM: -12 } },
  "right round the mando": { ground: { basketM: 80, mandoM: 45, mandoSideM: 12 } },
  "80 m, uphill": { ground: { basketM: 80, uphillPct: 10 } },
  "80 m, downhill": { ground: { basketM: 80, uphillPct: -10 } },
  "left-hander, from the left": { ground: { basketM: 80 }, air: { windMs: 6, windFromDeg: 270 }, left: true },
  "80 m, steadier": { ground: { basketM: 80 }, calm: 0.5 },
  "105 m, steadier": { ground: { basketM: 105 }, calm: 0.5 },
};
type Option = Shot & { type: ThrowType; id: string };
const situation = ({ ground, air, left, calm = 1 }: Case, type: ThrowType, id: string): Situation => {
  const own = typical(type);
  return {
    disc: DISCS[id]!,
    throw: { ...STARTER_THROW, ...ownPart(own), throwType: type, hand: left ? "left" : "right", aimDeg: 0 },
    air: { ...DEFAULT_AIR, ...air },
    ground: { ...DEFAULT_GROUND, ...ground },
    spread: Object.fromEntries(Object.entries(own.spread).map(([k, v]) => [k, v * calm])) as Situation["spread"],
  };
};
/** the best of each kind and throw type, as the app lists them, and the best of each disc */
function work(name: string): Option[] {
  const all = BAG.flatMap((id) =>
    (["backhand", "forehand"] as const).flatMap((type) => {
      const q = situation(CASES[name]!, type, id);
      return shotsAt(q).map((s): Option => ({ ...s, type, id }));
    }),
  ).sort(better);
  const first = all.filter(
    (o, i) => all.findIndex((p) => p.type === o.type && p.kind === o.kind) === i || all.findIndex((p) => p.id === o.id) === i,
  );
  return first.map((o) => ({ ...finished(situation(CASES[name]!, o.type, o.id), o), type: o.type, id: o.id })).sort(better);
}

const PART = "--part";
const part = process.argv.indexOf(PART);
if (part > 0) {
  const names = JSON.parse(process.argv[part + 1]!) as string[];
  process.stdout.write(JSON.stringify(names.map((n) => [n, work(n)])));
} else {
  const names = Object.keys(CASES);
  const RUNNERS = 4;
  const parts = await Promise.all(
    Array.from(
      { length: RUNNERS },
      (_, i) =>
        new Promise<[string, Option[]][]>((done, fail) => {
          const mine = names.filter((_, k) => k % RUNNERS === i);
          const child = spawn(process.execPath, ["scripts/run.mjs", "scripts/shots.ts", PART, JSON.stringify(mine)]);
          let text = "";
          child.stdout.on("data", (d) => (text += d));
          child.stderr.on("data", (d) => process.stderr.write(d));
          child.on("close", (code) => (code ? fail(new Error(`part ${i} ended with ${code}`)) : done(JSON.parse(text))));
        }),
    ),
  );
  judge(new Map(parts.flat()));
}

function judge(found: Map<string, Option[]>): void {
  const fails: string[] = [];
  const must = (ok: boolean, what: string) => ok || fails.push(what);
  const at = (name: string) => found.get(name)!;
  const best = (name: string) => at(name)[0]!;
  const pct = (v: number) => `${Math.round(100 * v)}`.padStart(3);
  /** the order of the app */
  const named = (name: string) =>
    inOrder(at(name).filter((o) => o.away <= 10).map((o) => ({ ...o, speed: speedOf(DISCS[o.id]!) })));
  for (const [name] of found) {
    console.log(`\n${name}`);
    const list = named(name).slice(0, 6);
    const grades = gradesOf(list);
    for (const [i, o] of list.entries())
      console.log(
        `  ${pct(o.chance)} of 100  ${`${o.type} ${o.kind}`.padEnd(19)} ${o.id.padEnd(11)}${pct(o.power)} % power, launch ${o.throw.launchDeg.toFixed(0).padStart(2)}, hyzer ${o.throw.hyzerDeg.toFixed(0).padStart(3)}, as planned ${o.away.toFixed(0)} m away${o.trees > 0 ? `, ${pct(o.trees)} hit a trunk` : ""}\n      ${grades[i]}: ${lineWords(o.path, o.throw.hyzerDeg, "metric")}. ${missWords(o.misses)}. Holds over ${pct(o.holds)} % of the disc versions`,
      );
  }
  const numbers = (id: string) => flightNumbers(DISCS[id]!).replaceAll("\u2212", "-").split(" \u00b7 ").map(Number);
  const speed = (o: Option) => numbers(o.id)[0]!;
  /** turn and fade together: high is stable */
  const stable = (o: Option) => numbers(o.id)[2]! + numbers(o.id)[3]!;
  /** the shots that are nearly as good as the best one */
  const top = (name: string, within = 0.1) => at(name).filter((o) => o.chance >= best(name).chance - within);
  const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;

  must(best("60 m").chance >= 0.7, "1: 60 m in calm air should be easy");
for (const n of ["40 m", "60 m"]) {
    const [o] = named(n);
    must(speed(o!) <= 5 && o!.power < 0.95, `1: ${n} in calm air names the ${o!.id} first, ${pct(o!.power)} % power`);
  }
  must(speed(best("105 m")) >= 7, "2: 105 m is no driver shot");
  must(at("105 m").filter((o) => o.id === "aviar").every((o) => o.chance < best("105 m").chance / 2), "2: a putter at 105 m");
  must(at("170 m").every((o) => o.away > 10), "3: 170 m is in reach");
  const far = ["40 m", "60 m", "80 m", "105 m"].map((n) => best(n).chance);
  must(far.every((c, i) => i === 0 || c < far[i - 1]! + 0.04), `4: farther is not harder: ${far.map(pct)}`);
  must(far[0]! - far[3]! > 0.15, "4: distance hardly matters");
  for (const wind of ["head wind", "tail wind", "from the right", "from the left"])
    must(best(`80 m, ${wind}`).chance < best("80 m").chance + 0.04, `5-7: easier with ${wind}`);
  const [head, tail] = ["80 m, head wind", "80 m, tail wind"].map((n) => mean(top(n).map(stable))) as [number, number];
  console.log(`\nturn and fade of the best discs: head wind ${head.toFixed(1)}, calm ${mean(top("80 m").map(stable)).toFixed(1)}, tail wind ${tail.toFixed(1)}`);
  must(head >= mean(top("80 m").map(stable)) - 0.5, "5: less stable discs against the wind");
  must(tail <= head + 0.5, "6: more stable discs with the wind than against it");
  must(best("80 m, lane").chance < best("80 m").chance, "8: a lane is no harder than the open field");
  must(at("80 m, lane").some((o) => o.trees > 0), "8: nobody hits a tree in the lane");
  const left = (o: Option) => (o.type === "backhand") === (o.kind === "hyzer");
  must(left(best("corner left")), "9: round the corner to the left");
  must(!left(best("corner right")), "9: round the corner to the right");
  must(!left(best("left round the mando")), "14: left round the mando");
  must(left(best("right round the mando")), "14: right round the mando");
  // the natural line of the best shot may go round the post by itself. Then it is as easy, within the luck of 100 throws
  for (const n of ["left", "right"]) must(best(`${n} round the mando`).chance < best("80 m").chance + 0.04, `14: easier ${n} round the mando`);
  // the same disc for the same kind of shot
  for (const [name, more] of [["80 m, uphill", 1], ["80 m, downhill", -1]] as const) {
    const changes = at(name).flatMap((o) => {
      const flat = at("80 m").find((p) => p.id === o.id && p.type === o.type && p.kind === o.kind);
      return flat ? [o.power - flat.power] : [];
    });
    console.log(`${name}: ${pct(mean(changes))} % more power than on the level, over ${changes.length} shots that are in both lists`);
    must(changes.length > 2 && more * mean(changes) > 0.03, `10: power ${name}`);
  }
  const mirrored = (text: string) => text.replace(/left|right/g, (w) => (w === "left" ? "right" : "left"));
  const told = (n: string) =>
    named(n).map((o) => `${o.type} ${o.kind} ${o.id} ${o.chance}: ${lineWords(o.path, o.throw.hyzerDeg, "metric")}. ${missWords(o.misses)}`);
  const [right, lefty] = [told("80 m, from the right"), told("left-hander, from the left")];
  for (const [k, text] of right.entries()) must(mirrored(text) === lefty[k], `11: ${text} | ${lefty[k]}`);
  for (const n of ["80 m", "105 m"])
    must(best(`${n}, steadier`).chance > best(n).chance, `12: steadier does not help at ${n}`);
  const was = best("80 m, head wind");
  const now = lookAgain(situation(CASES["80 m, tail wind"]!, was.type, was.id), was);
  console.log(`the best shot of the head wind, thrown unchanged in the tail wind: ${pct(now.chance)}, the best one there ${pct(best("80 m, tail wind").chance)}`);
  must(now.chance < best("80 m, tail wind").chance - 0.1, "13: the old shot is as good in the new wind");

  console.log(`\nMISMATCHES: ${fails.length}`);
  for (const f of fails) console.log(`  ${f}`);
  if (fails.length) process.exit(1);
}
