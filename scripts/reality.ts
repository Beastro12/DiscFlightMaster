// The model against what is known about real discs. Run: node scripts/run.mjs scripts/reality.ts
// Sources and grades: docs/CALCULATIONS.md. "MISMATCH" is a finding to explain, not a test to silence.
import { destroyer } from "../src/data/discs";
import { type AirInput, simulate, type ThrowInput } from "../src/physics";
import { DEFAULT_AIR, DEFAULT_THROW } from "../src/state/fields";

const MPH = 0.44704;
const FT = 0.3048;
const fly = (t: Partial<ThrowInput> & { mph?: number } = {}, a: Partial<AirInput> = {}) => {
  const { mph = 60, ...rest } = t;
  const s = simulate(
    { ...DEFAULT_THROW, speedMs: mph * MPH, ...rest },
    destroyer,
    { ...DEFAULT_AIR, ...a },
    { skip: false },
  ).summary;
  const r = (m: number) => Math.round(m / FT);
  return { carry: r(s.carryM), right: r(s.maxRightM), end: r(s.landingY), high: r(s.apexM), time: s.airTimeS };
};
type F = ReturnType<typeof fly>;
const say = (f: F) => `${f.carry} ft, ${f.right} right, ends ${Math.abs(f.end)} ${f.end < 0 ? "RIGHT" : "left"}, ${f.high} high, ${f.time.toFixed(1)} s`;
let bad = 0;
const check = (what: string, ok: boolean, detail: string) => {
  if (!ok) bad++;
  console.log(`${ok ? "ok      " : "MISMATCH"}  ${what}\n            ${detail}`);
};

const f = Object.fromEntries([45, 50, 55, 60, 65, 70, 75].map((mph) => [mph, fly({ mph })])) as Record<number, F>;
check("50 mph: hardly any turn, clear fade", f[50]!.right < 5 && f[50]!.end > 15, say(f[50]!));
check("60 mph: about 350 ft, slight turn, fades back left", Math.abs(f[60]!.carry - 350) < 15 && f[60]!.end > 10, say(f[60]!));
for (const mph of [65, 70, 75])
  check(`${mph} mph, flat: controlled turn, still fades back`, f[mph]!.end > -15 && f[mph]!.right < 70, say(f[mph]!));
check(
  "faster is farther, 45 to 75 mph",
  [50, 55, 60, 65, 70, 75].every((v) => f[v]!.carry > f[v - 5]!.carry),
  Object.entries(f).map(([v, x]) => `${v}: ${x.carry}`).join(", "),
);
const spin = [900, 1100, 1300].map((spinRpm) => fly({ spinRpm }));
check("more spin: less turn", spin[0]!.right > spin[1]!.right && spin[1]!.right > spin[2]!.right, spin.map(say).join(" | "));
const nose = [-3, 0, 3, 5].map((noseDeg) => fly({ noseDeg }));
check("nose up: higher, shorter, more fade", nose.every((x, i) => i === 0 || (x.high > nose[i - 1]!.high && x.end > nose[i - 1]!.end)) && nose[3]!.carry < nose[1]!.carry, nose.map(say).join(" | "));
const head = fly({}, { windMs: 10 * MPH });
check("10 mph headwind: more turn, but a stable driver holds up", head.right > f[60]!.right && head.end > -60, say(head));
const tail = fly({}, { windMs: 10 * MPH, windFromDeg: 180 });
check("10 mph tailwind: less turn, not much shorter", tail.right <= f[60]!.right && tail.carry > f[60]!.carry - 15, say(tail));
const wob = [0, 2.5, 5, 10].map((wobbleDeg) => fly({ wobbleDeg }));
check("wobble of 10 degrees is really bad: clearly shorter than 2.5", wob[3]!.carry < 0.95 * wob[1]!.carry, wob.map(say).join(" | "));
const hyzer = [-10, 0, 10, 20].map((hyzerDeg) => fly({ hyzerDeg }));
check("more hyzer: lands farther left", hyzer.every((x, i) => i === 0 || x.end > hyzer[i - 1]!.end), hyzer.map(say).join(" | "));
const thin = fly({}, { elevationM: 1600 });
check("high altitude: more stable", thin.right <= f[60]!.right && thin.end >= f[60]!.end, say(thin));
console.log(`\n${bad} mismatch${bad === 1 ? "" : "es"}`);
