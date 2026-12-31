// Can flight numbers alone give a flight? Each disc is left out once and predicted from the others:
//  - speed picks the nearest other disc, which lends its airflow;
//  - turn + fade say where a flat throw should land (a line through the other discs), and the level is set to get there.
// Passed when the middle error is at most 8 m in distance and 10 m sideways, and no disc ends on the wrong side.
//   node scripts/run.mjs scripts/flight_numbers.ts
import { DISCS, shortName } from "../src/data/discs";
import { type Disc, simulate, type ThrowInput } from "../src/physics";
import { DEFAULT_AIR, DEFAULT_THROW, STARTER_THROW } from "../src/state/fields";

const MPH = 0.44704;
const discs = Object.values(DISCS);
/** normal speed for a disc of this flight-number speed, mph: as in docs/DISCS.md */
const normal = (d: Disc) => (d.flightNumbers[0]! >= 11 ? 60 : d.flightNumbers[0]! >= 7 ? 55 : d.flightNumbers[0]! >= 4 ? 50 : 45);
const sum = (d: Disc) => d.flightNumbers[2]! + d.flightNumbers[3]!;
const fly = (disc: Disc, t: Partial<ThrowInput>) =>
  simulate({ ...DEFAULT_THROW, ...t }, disc, DEFAULT_AIR, { skip: false }).summary;
const flat = (disc: Disc, mph: number) => {
  const s = fly(disc, { speedMs: mph * MPH });
  return s.landingY / s.carryM;
};
const middle = (list: number[]) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)]!;

function predict(target: Disc): { disc: Disc; from: Disc } {
  const others = discs.filter((d) => d !== target);
  const from = [...others].sort(
    (a, b) => Math.abs(a.flightNumbers[0]! - target.flightNumbers[0]!) - Math.abs(b.flightNumbers[0]! - target.flightNumbers[0]!),
  )[0]!;
  const points = others.map((d) => [sum(d), flat(d, normal(d))] as const);
  const [mx, my] = [0, 1].map((k) => points.reduce((a, p) => a + p[k]!, 0) / points.length) as [number, number];
  const slope =
    points.reduce((a, [x, y]) => a + (x - mx) * (y - my), 0) / points.reduce((a, [x]) => a + (x - mx) ** 2, 0);
  const goal = my + slope * (sum(target) - mx);
  let best = from;
  let miss = Number.POSITIVE_INFINITY;
  for (let c = 0; c <= 0.03; c += 0.0005) {
    const disc = { ...from, massKg: target.massKg, adjust: { ...from.adjust, cmShift: c } };
    const off = Math.abs(flat(disc, normal(target)) - goal);
    if (off < miss) [best, miss] = [disc, off];
  }
  return { disc: best, from };
}

const errors: { far: number; side: number; wrong: boolean }[] = [];
for (const target of discs) {
  const { disc, from } = predict(target);
  console.log(`\n${shortName(target)}, predicted with the airflow of the ${shortName(from)}`);
  for (const [how, t] of [
    ["flat", {}],
    ["as released", STARTER_THROW],
  ] as const)
    for (const dv of [-5, 5]) {
      const speedMs = (normal(target) + dv) * MPH;
      const [real, guess] = [fly(target, { ...t, speedMs }), fly(disc, { ...t, speedMs })];
      const [far, side] = [guess.carryM - real.carryM, guess.landingY - real.landingY];
      const wrong = Math.abs(real.landingY) > 3 && Math.abs(guess.landingY) > 3 && real.landingY * guess.landingY < 0;
      errors.push({ far: Math.abs(far), side: Math.abs(side), wrong });
      console.log(
        `  ${how.padEnd(12)} ${normal(target) + dv} mph: ${real.carryM.toFixed(0)} m, ${real.landingY.toFixed(0)} left` +
          ` | guess ${guess.carryM.toFixed(0)} m, ${guess.landingY.toFixed(0)} left | off ${far.toFixed(0)} and ${side.toFixed(0)} m${wrong ? "  WRONG SIDE" : ""}`,
      );
    }
}
const [far, side] = [middle(errors.map((e) => e.far)), middle(errors.map((e) => e.side))];
const wrong = errors.filter((e) => e.wrong).length;
console.log(`\nmiddle error ${far.toFixed(1)} m in distance, ${side.toFixed(1)} m sideways, ${wrong} on the wrong side`);
console.log(`largest ${Math.max(...errors.map((e) => e.far)).toFixed(0)} and ${Math.max(...errors.map((e) => e.side)).toFixed(0)} m`);
console.log(far <= 8 && side <= 10 && wrong === 0 ? "PASSED" : "NOT PASSED");
