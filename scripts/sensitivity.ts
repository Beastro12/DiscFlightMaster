// What every input does to the flight, one at a time. Run: node scripts/run.mjs scripts/sensitivity.ts
// The table in docs/CALCULATIONS.md comes from here. Ranges: what real throws show, see "Realistic ranges" there.
import { destroyer } from "../src/data/discs";
import { type AirInput, simulate, type ThrowInput } from "../src/physics";
import { DEFAULT_AIR, DEFAULT_THROW } from "../src/state/fields";

type Change = { throw?: Partial<ThrowInput>; air?: Partial<AirInput> };
const fly = (kmh: number, c: Change) =>
  simulate({ ...DEFAULT_THROW, speedMs: kmh / 3.6, ...c.throw }, destroyer, { ...DEFAULT_AIR, ...c.air }).summary;

const turn = (key: keyof ThrowInput, low: number, high: number, unit: string): [string, Change, Change] => [
  `${key.replace("Deg", "").replace("Rpm", "").replace("M", "")} ${low} to ${high}${unit}`,
  { throw: { [key]: low } },
  { throw: { [key]: high } },
];
/** low and high end of what one experienced player throws (5 and 95 % of 129 throws), and of what players throw at all */
const ONE_PLAYER = [
  turn("spinRpm", 1168, 1360, " rpm"),
  turn("launchDeg", 2.4, 9.2, "°"),
  turn("noseDeg", -3.5, 3.1, "°"),
  turn("hyzerDeg", 3, 13.5, "°"),
  turn("wobbleDeg", 2.6, 7.7, "°"),
];
const ALL_PLAYERS: typeof ONE_PLAYER = [
  turn("spinRpm", 750, 1500, " rpm"),
  turn("launchDeg", 0, 15, "°"),
  turn("noseDeg", -5, 5, "°"),
  turn("hyzerDeg", -10, 25, "°"),
  turn("wobbleDeg", 0, 10, "°"),
  turn("heightM", 0.8, 1.6, " m"),
  ["headwind 0 to 5 m/s", {}, { air: { windMs: 5 } }],
  ["tailwind 0 to 5 m/s", {}, { air: { windMs: 5, windFromDeg: 180 } }],
  ["wind from the right 0 to 5 m/s", {}, { air: { windMs: 5, windFromDeg: 90 } }],
  ["elevation 0 to 1600 m", {}, { air: { elevationM: 1600 } }],
  ["temperature 0 to 30 °C", { air: { temperatureC: 0 } }, { air: { temperatureC: 30 } }],
];

const SPEEDS = [80, 100, 115];
const signed = (v: number) => `${v < 0 ? "−" : "+"}${Math.abs(v).toFixed(0)}`;
const side = (v: number) => (Math.abs(v) < 0.5 ? "same line" : `${Math.abs(v).toFixed(0)} m ${v > 0 ? "left" : "right"}`);
const row = ([name, a, b]: (typeof ONE_PLAYER)[number]) =>
  `| ${name} | ${SPEEDS.map((v) => {
    const [p, q] = [fly(v, a), fly(v, b)];
    return `${signed(q.carryM - p.carryM)} m, ${side(q.landingY - p.landingY)}`;
  }).join(" | ")} |`;

const head = `| Change | ${SPEEDS.map((v) => `${v} km/h`).join(" | ")} |\n|---|${SPEEDS.map(() => "---").join("|")}|`;
console.log(`Carry of the standard throw: ${SPEEDS.map((v) => `${v} km/h ${fly(v, {}).carryM.toFixed(0)} m`).join(", ")}\n`);
console.log(`One experienced player, low to high end\n${head}\n${ONE_PLAYER.map(row).join("\n")}\n`);
console.log(`All players, low to high end\n${head}\n${ALL_PLAYERS.map(row).join("\n")}`);
