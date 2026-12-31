// Every disc against its known behaviour. The limits are written in docs/DISCS.md and were set before any run.
//   node scripts/run.mjs scripts/discs.ts          judge the discs as they are
//   SCAN=1 node scripts/run.mjs scripts/discs.ts   which level of turn and fade each disc allows
import { ALL_DISCS } from "../src/data/discs";
import { type Disc, simulate, type ThrowInput } from "../src/physics";
import { DEFAULT_AIR, DEFAULT_THROW, STARTER_THROW } from "../src/state/fields";

const MPH = 0.44704;
const FT = 0.3048;
const discs = ALL_DISCS;

/** Two ways to throw. "Flat" is what reviews say; the other is how drives really leave the hand. */
const RELEASES = {
  flat: { noseDeg: 0, launchDeg: 9, hyzerDeg: 0, spinRpm: 1100, wobbleDeg: 0 },
  // medians of 129 measured backhand drives of an experienced player (P)
  "as released": {
    noseDeg: STARTER_THROW.noseDeg,
    launchDeg: STARTER_THROW.launchDeg,
    hyzerDeg: STARTER_THROW.hyzerDeg,
    spinRpm: STARTER_THROW.spinRpm,
    wobbleDeg: STARTER_THROW.wobbleDeg,
  },
} as const;
type Release = keyof typeof RELEASES;

/** One throw without wind. Sideways in percent of the distance. */
function fly(disc: Disc, how: Release, mph: number, t: Partial<ThrowInput> = {}) {
  const throwInput = { ...DEFAULT_THROW, ...RELEASES[how], speedMs: mph * MPH, ...t };
  const s = simulate(throwInput, disc, DEFAULT_AIR, { skip: false }).summary;
  return { ft: s.carryM / FT, right: (100 * s.maxRightM) / s.carryM, left: (100 * s.landingY) / s.carryM };
}
type F = ReturnType<typeof fly>;
const say = (f: F) =>
  `${f.ft.toFixed(0)} ft, ${f.right.toFixed(1)} % right, ends ${Math.abs(f.left).toFixed(1)} % ${f.left < 0 ? "RIGHT" : "left"}`;

type Limit = { mph: number; ft: [number, number]; right: [number, number]; left: [number, number] };
const LIMITS: Record<string, Limit> = {
  wraith: { mph: 60, ft: [300, 400], right: [1, 10], left: [3, 20] },
  firebird: { mph: 55, ft: [250, 350], right: [0, 1], left: [15, 99] },
  teebird: { mph: 55, ft: [250, 350], right: [0, 3], left: [3, 15] },
  roadrunner: { mph: 55, ft: [250, 350], right: [8, 99], left: [-99, 3] },
  buzzz: { mph: 50, ft: [200, 300], right: [0, 5], left: [-5, 12] },
  roc: { mph: 50, ft: [200, 300], right: [0, 2], left: [8, 20] },
  aviar: { mph: 45, ft: [150, 250], right: [0, 4], left: [0, 12] },
};
const within = (v: number, [a, b]: [number, number]) => v >= a && v <= b;

function judge(id: string, disc: Disc, how: Release) {
  const L = LIMITS[id]!;
  const f = fly(disc, how, L.mph);
  const slow = fly(disc, how, L.mph - 10);
  const out: [string, boolean, string][] = [
    [`distance at ${L.mph} mph, ${L.ft.join(" to ")} ft`, within(f.ft, L.ft), say(f)],
    [`turn at ${L.mph} mph, ${L.right.join(" to ")} %`, within(f.right, L.right), say(f)],
    [`landing at ${L.mph} mph, ${L.left.join(" to ")} % left`, within(f.left, L.left), say(f)],
    ["10 mph slower turns less", slow.right <= f.right + 0.05, say(slow)],
  ];
  if (id === "roadrunner") {
    const hyzer = fly(disc, how, 55, { hyzerDeg: 15 });
    const soft = fly(disc, how, 45);
    out.push(["15 degrees of hyzer stands up, ends within 12 %", Math.abs(hyzer.left) <= 12, say(hyzer)]);
    out.push(["45 mph: at most 8 % right, 3 % right to 10 % left", soft.right <= 8 && within(soft.left, [-3, 10]), say(soft)]);
  }
  return out;
}

const shifted = (d: Disc, cmShift: number): Disc => ({ ...d, adjust: { ...d.adjust, cmShift } });
const hows = Object.keys(RELEASES) as Release[];

if (process.env.SCAN) {
  // how many checks fail at each level, 0 is good
  const levels = Array.from({ length: 13 }, (_, i) => -0.005 + 0.0025 * i);
  for (const how of hows) {
    console.log(`\n${how}: checks that fail, for each level of turn and fade`);
    console.log("            now   " + levels.map((c) => (1000 * c).toFixed(1).padStart(6)).join("") + "   (x 0.001)");
    for (const id of Object.keys(LIMITS)) {
      const d = discs[id]!;
      const row = levels.map((c) => judge(id, shifted(d, c), how).filter((r) => !r[1]).length);
      console.log(`${id.padEnd(11)} ${(1000 * d.adjust.cmShift).toFixed(1).padStart(4)}  ` + row.map((n) => String(n || "-").padStart(6)).join(""));
    }
  }
} else {
  let bad = 0;
  for (const id of Object.keys(LIMITS))
    for (const how of hows) {
      console.log(`\n${discs[id]!.name}, ${how}, level ${discs[id]!.adjust.cmShift}`);
      for (const [what, ok, detail] of judge(id, discs[id]!, how)) {
        if (!ok) bad++;
        console.log(`${ok ? "ok      " : "MISMATCH"}  ${what.padEnd(52)} ${detail}`);
      }
    }
  console.log(`\n${bad} mismatches`);
}
