/**
 * Every variable of the app: does it move the flight the right way, and by a size that holds up against a source? What is
 * expected stands first and was written down before the run. Ends with an error when one does not hold.
 * Run: node scripts/run.mjs scripts/variables.ts
 */
import { DISCS } from "../src/data/discs";
import { discOf, withMake } from "../src/data/discs/own";
import { type AirInput, type Disc, type GroundInput, LEVEL, simulate, type ThrowInput } from "../src/physics";
import { thrownFor } from "../src/state/advice";
import { DEFAULT_AIR, STARTER_THROW } from "../src/state/fields";
import { rangeOf } from "../src/state/range";

const MPH = 0.44704;
const FT = 0.3048;
const all = Object.values(DISCS);
const some = ["destroyer", "teebird", "buzzz"].map((id) => DISCS[id]!);
/** a drive as it is thrown: a little hyzer, nose near the path */
const drive = (mph: number, t: Partial<ThrowInput> = {}): ThrowInput => ({
  ...STARTER_THROW,
  speedMs: mph * MPH,
  spinRpm: 21 * mph,
  launchDeg: 9,
  noseDeg: 0,
  hyzerDeg: 8,
  wobbleDeg: 0,
  ...t,
});
const fly = (d: Disc, t: ThrowInput, a: Partial<AirInput> = {}, g: Partial<GroundInput> = {}) => {
  const f = simulate(t, d, { ...DEFAULT_AIR, ...a }, { dt: 2e-3, sampleEvery: 1000, ground: { ...LEVEL, ...g } });
  const { carryM: carry, totalM: total, landingY: left, apexM: high, maxRightM: turned } = f.summary;
  const [touch, rest] = [f.samples[f.landIndex]!, f.samples.at(-1)!];
  const ran = Math.hypot(rest.x - touch.x, rest.y - touch.y);
  return { carry, total, left, high, turned, ran };
};
let bad = 0;
const check = (name: string, expected: string, ok: boolean, got: string) => {
  if (!ok) bad++;
  console.log(`${ok ? "ok      " : "MISMATCH"}  ${name}: ${expected}\n            ${got}`);
};
const m = (v: number) => `${v > 0 ? "+" : ""}${v.toFixed(0)}`;
const list = (ds: readonly Disc[], f: (d: Disc) => string) => ds.map((d) => `${d.id} ${f(d)}`).join(", ");
const every = (ds: readonly Disc[], f: (d: Disc) => boolean) => ds.every(f);
/** farthest throw in calm air, over launch and hyzer */
const top = (d: Disc, mph: number) => thrownFor(d, drive(mph), DEFAULT_AIR, LEVEL).carry;

// --- the throw
const perMph = [50, 60, 70].map((v) => top(DISCS.destroyer!, v) / FT / v);
check(
  "Speed",
  "5.5 to 8 ft of distance per mph with a distance driver (players, UNV)",
  perMph.every((v) => v > 5.5 && v < 8),
  perMph.map((v) => v.toFixed(1)).join(", "),
);
// On the way, not at the landing: a disc that turns over and dives ends at the same slant with any spin, only farther out
const out40 = (d: Disc, t: Partial<ThrowInput>, mph = 60) =>
  simulate(drive(mph, t), d, DEFAULT_AIR, { dt: 2e-3, sampleEvery: 5, ground: LEVEL }).samples.find((p) => p.x >= 40)!.y;
const spun = (d: Disc) => out40(d, { spinRpm: 1500 }) - out40(d, { spinRpm: 1000 });
// a Firebird does not turn. Spin holds back its fade, so there it goes the other way
const turns = all.filter((d) => fly(d, drive(60, { hyzerDeg: 0 })).turned > 1);
check("Spin", "more spin, less turn: a disc that turns is further left 40 m out", turns.length > 15 && every(turns, (d) => spun(d) > 0), list(turns, (d) => spun(d).toFixed(1)));
const nosed = (d: Disc) => {
  const [a, b] = [fly(d, drive(60)), fly(d, drive(60, { noseDeg: 3 }))];
  return { carry: (b.carry - a.carry) / 3, left: (b.left - a.left) / 3, high: b.high - a.high };
};
check(
  "Nose",
  "each degree up costs 1 to 8 m, climbs more and fades more",
  every(some, (d) => nosed(d).carry < -1 && nosed(d).carry > -8 && nosed(d).left > 0 && nosed(d).high > 0),
  list(some, (d) => `${nosed(d).carry.toFixed(1)} m, ${m(nosed(d).left)} left`),
);
check(
  "Launch",
  "5 degrees more climb higher, and a drive that starts almost level flies farther with 4 more",
  every(all, (d) => fly(d, drive(50, { launchDeg: 9 })).high > fly(d, drive(50, { launchDeg: 4 })).high + 1) &&
    every(some, (d) => fly(d, drive(50, { launchDeg: 6 })).carry > fly(d, drive(50, { launchDeg: 2 })).carry),
  list(some, (d) => m(fly(d, drive(50, { launchDeg: 6 })).carry - fly(d, drive(50, { launchDeg: 2 })).carry)),
);
// how far off the line on the way, 40 m out: a steep throw also drops sooner, so where it lands says something else
const bent = (d: Disc) =>
  [-10, 0, 10, 20, 30].map((hyzerDeg) => out40(d, { hyzerDeg }, 50));
check(
  "Hyzer",
  "each step of it bends the throw further left, 40 m out",
  every(all, (d) => bent(d).every((v, i, a) => i === 0 || v > a[i - 1]!)),
  list(some, (d) => bent(d).map((v) => v.toFixed(1)).join(" ")),
);
const raised = (d: Disc) => fly(d, drive(55, { heightM: 2 })).carry - fly(d, drive(55, { heightM: 1 })).carry;
check("Release height", "1 m higher, 0.5 to 7 m farther", every(some, (d) => raised(d) > 0.5 && raised(d) < 7), list(some, (d) => m(raised(d))));
const turnedBy = (d: Disc) => {
  const [a, b] = [fly(d, drive(55)), fly(d, drive(55, { aimDeg: 20 }))];
  return Math.abs(a.carry - b.carry);
};
check("Aim", "turns the throw and changes nothing else in calm air", every(all, (d) => turnedBy(d) < 0.01), "same carry");
const mirror = (d: Disc) => {
  const wind = { windMs: 4, windFromDeg: 60 };
  const [a, b] = [fly(d, drive(55), wind), fly(d, drive(55, { throwType: "forehand" }), { ...wind, windFromDeg: 300 })];
  return Math.abs(a.carry - b.carry) + Math.abs(a.left + b.left);
};
check("Hand and throw type", "a forehand is the exact mirror of a backhand with the same numbers", every(all, (d) => mirror(d) < 0.01), "same");

// --- the air
const blow = (d: Disc, windFromDeg: number, t: Partial<ThrowInput> = {}) => {
  const [calm, wind] = [fly(d, drive(55, t)), fly(d, drive(55, t), { windMs: 4, windFromDeg })];
  return { carry: wind.carry - calm.carry, left: wind.left - calm.left, high: wind.high - calm.high };
};
const stable = ["destroyer", "teebird", "firebird"].map((id) => DISCS[id]!);
// Discraft's words are about the turn, before the fade. A flat throw shows it. Left out: the Firebird does not turn, and
// the Roadrunner turns so much that it dives
const turners = ["destroyer", "wraith", "teebird", "buzzz", "roc"].map((id) => DISCS[id]!);
const turning = (d: Disc, a: Partial<AirInput>) => fly(d, drive(55, { hyzerDeg: 0 }), a).turned;
const against = (d: Disc, a: Partial<AirInput>) => list([d], (x) => `${turning(x, {}).toFixed(1)} to ${turning(x, a).toFixed(1)} m right`);
check("Headwind", "a flat throw turns further right (Discraft, players)", every(turners, (d) => turning(d, { windMs: 4 }) > turning(d, {})), turners.map((d) => against(d, { windMs: 4 })).join(", "));
check("Tailwind", "the disc turns less and drops sooner: flies lower", every(stable, (d) => blow(d, 180).high < 0), list(stable, (d) => `${m(blow(d, 180).carry)} m, ${m(blow(d, 180).left)} left`));
check("Wind from the right", "pushes left, and lifts a throw with hyzer", every(all, (d) => blow(d, 90, { hyzerDeg: 15 }).left > 0), list(stable, (d) => m(blow(d, 90, { hyzerDeg: 15 }).left)));
check("Wind from the left", "pushes right", every(all, (d) => blow(d, 270, { hyzerDeg: 15 }).left < 0), list(stable, (d) => m(blow(d, 270, { hyzerDeg: 15 }).left)));
const wide = (d: Disc, windMs: number) => {
  const { low, high } = rangeOf(d, drive(60), { ...DEFAULT_AIR, windMs }, LEVEL).carry;
  return high - low;
};
check("Gusts", "the ranges grow with the wind, over three discs together", some.reduce((v, d) => v + wide(d, 6) - wide(d, 0), 0) > 6, list(some, (d) => `${wide(d, 0).toFixed(0)} m calm, ${wide(d, 6).toFixed(0)} m in 6 m/s`));
const thin = { elevationM: 1600 };
const farther = (d: Disc) => fly(d, drive(60), thin).carry - fly(d, drive(60)).carry;
check("Elevation", "1,600 m: turns less (players agree), distance within 8 m (they do not)", every(turners, (d) => turning(d, thin) < turning(d, {}) && Math.abs(farther(d)) < 8), turners.map((d) => `${against(d, thin)}, ${m(farther(d))} m`).join(", "));
const cold = (d: Disc) => fly(d, drive(55), { temperatureC: -10 }).carry - fly(d, drive(55), { temperatureC: 25 }).carry;
check("Temperature", "the air alone moves an ordinary drive by less than 6 m", every(some, (d) => Math.abs(cold(d)) < 6), list(some, (d) => m(cold(d))));

// --- the disc in the hand
const light = (d: Disc) => discOf(withMake(d.id, { grams: 150 }));
/** how far 5 m/s of side wind has moved it 40 m out: at the landing a disc that has turned over hides it */
const moved = (d: Disc, windFromDeg: number) => {
  const at = (a: AirInput) => simulate(drive(55), d, a, { dt: 2e-3, sampleEvery: 5, ground: LEVEL }).samples.find((p) => p.x >= 40)!.y;
  return Math.abs(at({ ...DEFAULT_AIR, windMs: 5, windFromDeg }) - at(DEFAULT_AIR));
};
const lost = (d: Disc) => out40(light(d), {}) - out40(d, {});
check("Weight", "150 g is further right than 175 g 40 m out, and a side wind has moved it more", every(some, (d) => lost(d) < 0 && moved(light(d), 90) > moved(d, 90)), list(some, (d) => `${lost(d).toFixed(1)} left, moved ${moved(d, 90).toFixed(1)} and ${moved(light(d), 90).toFixed(1)} m by 5 m/s`));
const worn = (d: Disc) =>
  [-1, 0, 1, 2].map((w) => {
    const { carry, left } = fly(discOf(withMake(d.id, { worn: w })), drive(50, { hyzerDeg: 0 }));
    return (100 * left) / carry;
  });
const steps = (d: Disc) => worn(d).slice(1).map((v, i) => worn(d)[i]! - v);
const middle = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)]!;
const step = middle(all.flatMap(steps));
// the direction on the way, as for the spin: a disc that lies on its side already cannot end further out
const wornOut = (d: Disc) => [-1, 0, 1, 2].map((w) => out40(discOf(withMake(d.id, { worn: w })), { hyzerDeg: 0 }));
check("Wear", "a flat throw is further right 40 m out with each step, and ends further right, at 50 mph in the middle by one point of turn: 5 to 15 % of the distance", step > 5 && step < 15 && all.every((d) => wornOut(d).every((v, i, a) => i === 0 || v < a[i - 1]!)), `middle ${step.toFixed(0)} %. ${list(all, (d) => worn(d).map(m).join(" "))} % left`);

// --- the place
const sloped = (d: Disc, uphillPct: number) => fly(d, drive(55), {}, { uphillPct }).carry;
check("Slope ahead", "uphill shorter, downhill farther", every(all, (d) => sloped(d, 8) < sloped(d, 0) && sloped(d, 0) < sloped(d, -8)), list(some, (d) => [8, 0, -8].map((p) => sloped(d, p).toFixed(0)).join(" ")));
const ran = (d: Disc, cover: GroundInput["cover"]) => {
  // the middle of several throws: one skip says little
  const v = [4, 6, 8, 10, 12].map((hyzerDeg) => {
    const f = fly(d, drive(55, { hyzerDeg, launchDeg: 6 }), {}, { cover });
    return f.ran;
  });
  return v.sort((a, b) => a - b)[2]!;
};
check("Ground", "snow stops it, long grass soon, ice lets it slide farthest", every(some, (d) => ran(d, "snow") < ran(d, "long") && ran(d, "long") < ran(d, "ice") && ran(d, "grass") < ran(d, "ice")), list(some, (d) => (["snow", "long", "grass", "hard", "ice"] as const).map((c) => ran(d, c).toFixed(0)).join(" ")));
const rolled = (d: Disc, cover: GroundInput["cover"]) =>
  Math.max(...[3, 9, 15].flatMap((launchDeg) => [-30, -40, -50, -60, -70].map((hyzerDeg) => fly(d, drive(60, { launchDeg, hyzerDeg, wobbleDeg: 3 }), {}, { cover }).total)));
// drivers only: nobody threw a midrange in that contest
const contest = ["destroyer", "wraith", "teebird"].map((id) => DISCS[id]!);
const rollers = (cover: GroundInput["cover"]) => contest.map((d) => rolled(d, cover) / top(d, 60));
// nobody wrote down the ground of that contest, so it has to lie between our short grass and our hard ground
check("Rollers, short grass and hard ground", "as far as through the air lies between the two, and grass takes no more than a third (Pro Worlds 2002, VER)", rollers("grass").every((v, i) => v > 0.67 && v < 1 && rollers("hard")[i]! > 1), rollers("grass").map((v) => `${(100 * v).toFixed(0)} %`).join(", "));
check("Rollers on hard ground", "somewhat farther than on grass (Innova, UNV)", rollers("hard").every((v, i) => v > rollers("grass")[i]! && v < 1.4), rollers("hard").map((v) => `${(100 * v).toFixed(0)} %`).join(", "));
const lane = (d: Disc, gapM: number) => {
  const t = drive(55, { launchDeg: 4, hyzerDeg: 2 });
  const [calm, wind] = [fly(d, t, {}, { gapM }), fly(d, t, { windMs: 5 }, { gapM })];
  return Math.abs(wind.left - calm.left) + Math.abs(wind.carry - calm.carry);
};
const outside = (d: Disc) => {
  const t = drive(55, { launchDeg: 4, hyzerDeg: 2 });
  const [calm, wind] = [fly(d, t), fly(d, t, { windMs: 5 })];
  return Math.abs(wind.left - calm.left) + Math.abs(wind.carry - calm.carry);
};
check("Wind between trees", "moves a throw in a wide lane less than on the open field (fire services' tables)", every(some, (d) => lane(d, 40) < outside(d)), list(some, (d) => `${lane(d, 40).toFixed(0)} m against ${outside(d).toFixed(0)}`));

console.log(`\n${bad} ${bad === 1 ? "mismatch" : "mismatches"}`);
if (bad) process.exitCode = 1;
