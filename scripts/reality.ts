// The model against what is known about real discs. Run: node scripts/run.mjs scripts/reality.ts
// Sources and grades: docs/CALCULATIONS.md. "MISMATCH" is a finding to explain, not a test to silence.
import { destroyer, wraith } from "../src/data/discs";
import { type AirInput, simulate, type ThrowInput } from "../src/physics";
import { DEFAULT_AIR, DEFAULT_THROW, STARTER_THROW } from "../src/state/fields";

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
// Nobody in the owner's 129 measured backhand drives throws flat: 5 to 95 % release with 3 to 13.5 degrees of hyzer (P).
for (const mph of [70, 75]) {
  const h = fly({ mph, hyzerDeg: 5 });
  check(`${mph} mph, 5 degrees hyzer: controlled turn, still fades back`, h.end > -15 && h.right < 70, say(h));
}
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

// Wobble. A film at 120 pictures per second shows 8 pictures of a drive in free flight, from the side: 38.6 wobbles per
// second (37.1 to 40.0). The spin of that throw was not measured, but the same player spins 1,168 to 1,360 rpm.
const rhythm = (spinRpm: number) => {
  const run = simulate({ ...DEFAULT_THROW, spinRpm, wobbleDeg: 5.4 }, destroyer, DEFAULT_AIR, { skip: false, sampleEvery: 1 });
  const tilt = run.samples.slice(0, 250).map((s) => Math.atan2(-s.nx, s.nz));
  const tops = run.samples.slice(1, 249).filter((_, i) => tilt[i + 1]! > tilt[i]! && tilt[i + 1]! >= tilt[i + 2]!);
  return (tops.length - 1) / (tops.at(-1)!.t - tops[0]!.t);
};
const [slow, quick] = [rhythm(1168), rhythm(1360)];
check("wobble rhythm of a filmed drive, 37.1 to 40.0 per second", slow < 40 && quick > 37.1, `${slow.toFixed(1)} to ${quick.toFixed(1)} per second at 1,168 to 1,360 rpm`);

// Lee 2018: a golf driver (Surf, 21.5 cm, 160 g and a 15 g sensor under it), nine throws of 70 to 80 m, about 1,000 rpm.
// It lost 2.6 to 3.1 % of its spin per second. Release speeds are not given: every throw here that flies as far and as long.
const surf = { ...wraith, massKg: 0.175, diameterM: 0.215 };
const loss: number[] = [];
for (let speedMs = 17; speedMs <= 25; speedMs++)
  for (const launchDeg of [8, 11, 14, 17, 20])
    for (const noseDeg of [-2, 2, 6])
      for (const hyzerDeg of [0, 15]) {
        const run = simulate({ ...DEFAULT_THROW, speedMs, launchDeg, noseDeg, hyzerDeg, spinRpm: 1003 }, surf, DEFAULT_AIR, { skip: false });
        const [a, b] = [run.samples[0]!, run.samples[run.landIndex]!];
        const far = Math.hypot(b.x, b.y);
        if (far < 70 || far > 80 || b.t < 3.6 || b.t > 5.3) continue;
        loss.push((200 * (Math.abs(a.spin) - Math.abs(b.spin))) / (Math.abs(a.spin) + Math.abs(b.spin)) / b.t);
      }
loss.sort((a, b) => a - b);
const middle = loss[loss.length >> 1]!;
check(
  "spin loss of a golf driver with a sensor, 2.8 % per second: within a third",
  Math.abs(middle / 2.77 - 1) < 1 / 3,
  `${middle.toFixed(1)} % per second, ${loss[0]!.toFixed(1)} to ${loss.at(-1)!.toFixed(1)} over ${loss.length} throws`,
);

// After landing: no long crawl. A disc on grass is not seen creeping at walking pace for seconds (own judgement).
const crawl = [80, 97, 115].map((kmh) => {
  const run = simulate({ ...STARTER_THROW, speedMs: kmh / 3.6 }, destroyer, DEFAULT_AIR);
  const ground = run.samples.slice(run.landIndex);
  const slowAt = ground.filter((s) => s.speed < 2);
  return { total: ground.at(-1)!.t - ground[0]!.t, slow: slowAt.length ? ground.at(-1)!.t - slowAt[0]!.t : 0 };
});
check("after landing: under 1.5 s at walking pace", crawl.every((c) => c.slow < 1.5), crawl.map((c) => `${c.total.toFixed(1)} s on the ground, ${c.slow.toFixed(1)} s slow`).join(" | "));
console.log(`\n${bad} mismatch${bad === 1 ? "" : "es"}`);
