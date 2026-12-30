// Which settings of the Destroyer hit the 60 mph / 350 ft target, and what do they do elsewhere?
// Run: node scripts/run.mjs scripts/calibrate.ts
import { destroyer, wraith } from "../src/data/discs";
import { flyPublishedThrow, PUBLISHED } from "../src/data/validation";
import { type Disc, simulate } from "../src/physics";

const MPH = 0.44704;
const FT = 0.3048;
const air = { windMs: 0, windFromDeg: 0, elevationM: 0, temperatureC: 15 };
const set = (cmShift: number, cdScale: number, clScale: number): Disc => ({
  ...destroyer,
  adjust: { cmShift, cdScale, clScale },
});
const fly = (d: Disc, mph: number, extra = {}) =>
  simulate(
    {
      speedMs: mph * MPH,
      spinRpm: 1100,
      launchDeg: 9,
      noseDeg: 0,
      hyzerDeg: 0,
      wobbleDeg: 0,
      throwType: "backhand",
      hand: "right",
      heightM: 1,
      ...extra,
    },
    d,
    air,
    { skip: false },
  ).summary;
const ft = (m: number) => Math.round(m / FT);

/** Angle of attack where the pitching moment is zero. */
function trim(d: Disc): number {
  const { alphaDeg: a, CM } = d.aero;
  for (let i = 1; i < a.length; i++) {
    const p = CM[i - 1]! + d.adjust.cmShift;
    const q = CM[i]! + d.adjust.cmShift;
    if (a[i - 1]! > -10 && p < 0 && q >= 0) return a[i - 1]! + ((a[i]! - a[i - 1]!) * -p) / (q - p);
  }
  return Number.NaN;
}
const rms = (d: Disc) => {
  const r = PUBLISHED.throws.map((p) => flyPublishedThrow({ ...d, id: "x" }, p).rmsM);
  return Math.sqrt(r.reduce((s, x) => s + x * x, 0) / r.length);
};
const line = (d: Disc) => {
  const s = [50, 60, 70].map((v) => fly(d, v));
  return `${s.map((x) => `${ft(x.carryM)} (R${ft(x.maxRightM)}, end ${x.landingY >= 0 ? "L" : "R"}${Math.abs(ft(x.landingY))})`).join(" | ")} | trim ${trim(d).toFixed(1)} | 3 throws rms ${rms(d).toFixed(1)} m`;
};

console.log("carry ft at 50 | 60 | 70 mph, flat release");
console.log("plain Wraith          ", line(wraith));
console.log("Destroyer in use      ", line(destroyer));
console.log("\nsettings with 340-360 ft at 60 mph, right turn first, left finish:");
for (const cdScale of [0.85, 0.925, 1, 1.075, 1.15])
  for (const clScale of [0.9, 1, 1.1])
    for (const cmShift of [0.003, 0.006, 0.009, 0.012, 0.015]) {
      const d = set(cmShift, cdScale, clScale);
      const s = fly(d, 60);
      const ok = s.carryM / FT > 340 && s.carryM / FT < 360 && s.maxRightM > 0.5 && s.landingY > 0.5;
      if (ok) console.log(`shift ${cmShift.toFixed(3)} drag x${cdScale} lift x${clScale}:`, line(d));
    }
