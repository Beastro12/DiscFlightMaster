/**
 * "What should I work on?" for seven typical players, next to what players know. Without a goal all three, about a minute:
 *   node scripts/run.mjs scripts/advice.ts [farther|straighter|even]
 *
 * Expected before the first run:
 * - farther: speed, for everyone. Nobody throws far without it. Someone who throws high and with hyzer gains more from
 *   better angles first, without any training.
 * - straighter: a lower nose, a lower throw or less hyzer for a disc that fades off the line. Never more speed.
 * - more even: the nose, from 60 mph on. The nose decides how far a fast disc climbs.
 * - spin and wobble are never the one thing. Wobble is not ranked at all: the model shows less than players see.
 * Ends with an error when one of these does not hold.
 */
import { DISCS } from "../src/data/discs";
import { LEVEL, type ThrowInput } from "../src/physics";
import {
  type Advice,
  advise,
  deciding,
  FIELD_SPEED,
  type Goal,
  holds,
  middleOf,
  ranked,
  TYPICAL_STEP,
  verdict,
} from "../src/state/advice";
import { DEFAULT_AIR, STARTER_THROW } from "../src/state/fields";

const MPH = 0.44704;
const PLAYERS: readonly (readonly [name: string, disc: string, t: Partial<ThrowInput>])[] = [
  ["beginner, 40 mph", "teebird", { speedMs: 40 * MPH, spinRpm: 700, noseDeg: 4, launchDeg: 10, hyzerDeg: 5, wobbleDeg: 6 }],
  ["beginner, 45 mph", "destroyer", { speedMs: 45 * MPH, spinRpm: 850, noseDeg: 3, launchDeg: 9, hyzerDeg: 8, wobbleDeg: 5 }],
  ["club player, 52 mph", "wraith", { speedMs: 52 * MPH, spinRpm: 1000, noseDeg: 1.5, launchDeg: 8, hyzerDeg: 8, wobbleDeg: 4 }],
  ["the app's first throw", "destroyer", {}],
  ["60 mph, nose down", "destroyer", { noseDeg: -2, launchDeg: 9, hyzerDeg: 12 }],
  ["forehand, 55 mph", "firebird", { speedMs: 55 * MPH, spinRpm: 900, throwType: "forehand", noseDeg: 0, launchDeg: 7, hyzerDeg: 5 }],
  ["fast arm, 70 mph", "destroyer", { speedMs: 70 * MPH, spinRpm: 1400, noseDeg: -2, launchDeg: 9, hyzerDeg: 15, wobbleDeg: 3 }],
];
const fails: string[] = [];
const must = (ok: boolean, what: string) => ok || fails.push(what);
const n = (v: number) => v.toFixed(1).padStart(6);

function answer(goal: Goal, disc: string, t: Partial<ThrowInput>): Advice {
  const q = { goal, throw: { ...STARTER_THROW, ...t }, air: DEFAULT_AIR, ground: LEVEL, step: TYPICAL_STEP };
  let last: Advice | null = null;
  for (const a of advise(q, DISCS[disc]!)) last = a ?? last;
  return last!;
}

const asked = process.argv.slice(2).find((a) => ["farther", "straighter", "even"].includes(a)) as Goal | undefined;
for (const goal of asked ? [asked] : (["farther", "straighter", "even"] as const)) {
  console.log(`\n${goal.toUpperCase()}`);
  for (const [name, disc, t] of PLAYERS) {
    const a = answer(goal, disc, t);
    const { top, wins, tries } = verdict(a);
    const keys = top.map((e) => e.key);
    const best = a.best && middleOf(a.best.gain);
    console.log(
      `  ${name} (${disc}): ${top.map((e) => `${e.key} ${e.by > 0 ? "+" : "\u2212"}`).join(" or ") || "nothing is sure"}, ${wins} of ${tries}` +
        (best ? `. Other angles ${a.best!.launchDeg}/${a.best!.hyzerDeg}: ${n(best.low)} to ${n(best.high)} m` : ""),
    );
    for (const e of ranked(a)) {
      const { low, high } = middleOf(deciding(e, goal));
      console.log(`      ${e.key.padEnd(10)} ${n(low)} to ${n(high)} m ${holds(deciding(e, goal)) ? "" : " not sure"}`);
    }
    const who = `${goal}, ${name}`;
    must(!keys.includes("spinRpm") && !keys.includes("wobbleDeg"), `${who}: spin or wobble is the answer`);
    if (goal === "farther") {
      must(keys.join() === "speedMs", `${who}: not speed`);
      const speed = a.effects.find((e) => e.key === "speedMs")!;
      const { low, high } = middleOf(deciding(speed, goal));
      must(Math.abs(low - FIELD_SPEED * speed.by) < 0.1 && high > low, `${who}: speed is not shown as a range`);
      if (name.startsWith("beginner")) must(best!.low > 4, `${who}: better angles bring a beginner nothing`);
    }
    if (goal === "straighter") {
      must(!keys.includes("speedMs"), `${who}: speed`);
      for (const e of top) must(e.by < 0, `${who}: ${e.key} up`);
    }
    const fast = (t.speedMs ?? STARTER_THROW.speedMs) > 58 * MPH;
    if (goal === "even" && fast) must(keys.join() === "noseDeg", `${who}: not the nose`);
  }
}
console.log(`\n${fails.length} not as expected`);
for (const f of fails) console.log(`  ${f}`);
if (fails.length) process.exitCode = 1;
