// Where the error of a flight comes from, and how many measured throws would shrink it. The tables in
// docs/ACCURACY.md come from here. Run: node scripts/run.mjs scripts/accuracy.ts
// Linear: every unknown is moved a little up and down, all else kept. Good for ordinary throws, not for a turn-over.
import { destroyer } from "../src/data/discs";
import { type AirInput, type Disc, simulate, type ThrowInput } from "../src/physics";
import { DEFAULT_AIR, DEFAULT_THROW } from "../src/state/fields";

type Row = number[];
interface Unknown {
  name: string;
  /** one standard deviation: about two thirds of the time the truth is this close */
  sigma: number;
  shift(by: number): { disc?: Disc; throw?: Partial<ThrowInput>; air?: Partial<AirInput> };
}

const { alphaDeg } = destroyer.aero;
const zero = alphaDeg.indexOf(0);
/** changes a curve only where a disc in flight works, not in a stall */
const bend = (key: "CL" | "CD" | "CM", level: number, slope: number): Disc => {
  const base = destroyer.aero[key];
  const curve = base.map((v, i) =>
    Math.abs(alphaDeg[i]!) <= 20 ? v + level + (v - base[zero]!) * slope : v,
  );
  return { ...destroyer, aero: { ...destroyer.aero, [key]: curve } };
};
const base: ThrowInput = { ...DEFAULT_THROW };

// how far the sources disagree, docs/CALCULATIONS.md; for the moment also how much moulds of one name differ
const DISC: Unknown[] = [
  { name: "lift, level", sigma: 0.025, shift: (d) => ({ disc: bend("CL", d, 0) }) },
  { name: "lift, growth with angle", sigma: 0.06, shift: (d) => ({ disc: bend("CL", 0, d) }) },
  { name: "drag, level", sigma: 0.007, shift: (d) => ({ disc: bend("CD", d, 0) }) },
  { name: "drag, growth with angle", sigma: 0.1, shift: (d) => ({ disc: bend("CD", 0, d) }) },
  { name: "turn and fade, level", sigma: 0.005, shift: (d) => ({ disc: bend("CM", d, 0) }) },
  // between drivers: 0.006 per degree for the Wraith, 0.008 for the Flick
  { name: "turn and fade, growth with angle", sigma: 0.25, shift: (d) => ({ disc: bend("CM", 0, d) }) },
  // own airflow calculation: from 0.0027 at 0° to −0.0004 at 10° nose up. As one number for a drive about 0.002
  { name: "roll from spin", sigma: 0.002, shift: (d) => ({ disc: { ...destroyer, spinRoll: d } }) },
  {
    name: "damping of the tilt",
    sigma: 0.3,
    shift: (d) => ({ disc: { ...destroyer, pitchDamping: destroyer.pitchDamping * (1 + d) } }),
  },
  {
    name: "spin loss",
    sigma: 0.25,
    shift: (d) => ({ disc: { ...destroyer, spinDecay: destroyer.spinDecay * (1 + d) } }),
  },
  {
    name: "how heavily it turns",
    sigma: 0.05,
    shift: (d) => ({
      disc: {
        ...destroyer,
        inertiaPerMass: {
          axial: destroyer.inertiaPerMass.axial * (1 + d),
          transverse: destroyer.inertiaPerMass.transverse * (1 + d),
        },
      },
    }),
  },
  { name: "weight, 2 g", sigma: 0.002, shift: (d) => ({ disc: { ...destroyer, massKg: destroyer.massKg + d } }) },
];
/** what is not known exactly about one throw. Assumed: no accuracy of a release sensor is published (UNV) */
const release = (key: keyof ThrowInput, name: string, sigma: number): Unknown => ({
  name,
  sigma,
  shift: (d) => ({ throw: { [key]: d } }),
});
const THROW: Unknown[] = [
  release("speedMs", "speed, 0.4 m/s", 0.4),
  release("noseDeg", "nose, 1°", 1),
  release("launchDeg", "launch, 1°", 1),
  release("hyzerDeg", "hyzer, 1.5°", 1.5),
  release("spinRpm", "spin, 30 rpm", 30),
  release("wobbleDeg", "wobble, 1°", 1),
  { name: "wind along the throw, 0.5 m/s", sigma: 0.5, shift: (d) => ({ air: { windMs: d } }) },
  { name: "wind across, 0.5 m/s", sigma: 0.5, shift: (d) => ({ air: { windMs: d, windFromDeg: 90 } }) },
];

/** landing distance, landing side, time in the air, peak height, and where it is halfway */
function see(thrown: ThrowInput, change: ReturnType<Unknown["shift"]> = {}): Row {
  const own = { ...thrown };
  for (const [k, v] of Object.entries(change.throw ?? {})) (own as unknown as Record<string, number>)[k]! += v as number;
  const { summary, samples, landIndex } = simulate(own, change.disc ?? destroyer, { ...DEFAULT_AIR, ...change.air });
  const land = samples[landIndex]!;
  const mid = samples[Math.round(landIndex / 2)]!;
  return [land.x, land.y, land.t, summary.apexM, mid.x, mid.y];
}
/** change of everything seen, per standard deviation of one unknown */
const effect = (thrown: ThrowInput, u: Unknown): Row => {
  const step = 0.4 * u.sigma;
  const [a, b] = [see(thrown, u.shift(step)), see(thrown, u.shift(-step))];
  return a.map((v, i) => (v - b[i]!) / 0.8);
};

const signed = (v: number, digits = 1) => `${v < 0 ? "−" : "+"}${Math.abs(v).toFixed(digits)}`;
const speeds = [80, 97, 105].map((v) => v / 3.6);
const total = (rows: Row[], i: number) => Math.hypot(...rows.map((r) => r[i]!));
for (const [title, list] of [
  ["The disc", DISC],
  ["The throw and the air", THROW],
] as const) {
  console.log(`\n${title}\n| Not known exactly | ${speeds.map((v) => `${(v * 3.6).toFixed(0)} km/h`).join(" | ")} |\n|---|---|---|---|`);
  const all = list.map((u) => speeds.map((speedMs) => effect({ ...base, speedMs }, u)));
  list.forEach((u, i) => {
    console.log(`| ${u.name} | ${all[i]!.map((r) => `${signed(r[0]!)} m, ${Math.abs(r[1]!).toFixed(1)} m sideways`).join(" | ")} |`);
  });
  console.log(`| **together** | ${speeds.map((_, k) => `**${total(all.map((r) => r[k]!), 0).toFixed(0)} m, ${total(all.map((r) => r[k]!), 1).toFixed(0)} m sideways**`).join(" | ")} |`);
}

/** solves a x = b for a symmetric positive matrix, b with several columns */
function solve(a: Row[], b: Row[]): Row[] {
  const m = a.map((r, i) => [...r, ...b[i]!]);
  const n = a.length;
  for (let i = 0; i < n; i++) {
    for (let k = i + 1; k < n; k++) {
      const f = m[k]![i]! / m[i]![i]!;
      for (let j = i; j < m[k]!.length; j++) m[k]![j]! -= f * m[i]![j]!;
    }
  }
  const x = b.map((r) => r.map(() => 0));
  for (let i = n - 1; i >= 0; i--)
    for (let c = 0; c < b[0]!.length; c++) {
      let v = m[i]![n + c]!;
      for (let k = i + 1; k < n; k++) v -= m[i]![k]! * x[k]![c]!;
      x[i]![c] = v / m[i]![i]!;
    }
  return x;
}

/** throws a player can make on one evening: speeds, hyzers and noses spread over the ordinary range */
const variety: ThrowInput[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => ({
  ...base,
  speedMs: [22, 24, 25.5, 27, 28.5][i % 5]!,
  hyzerDeg: [5, 18, 10, 14, 8, 22, 6, 12, 16, 9][i]!,
  noseDeg: [0, 2, -1, 1, 3, 0, 2, -2, 1, 0][i]!,
  launchDeg: [6, 8, 10, 5, 7, 9, 4, 8, 6, 11][i]!,
}));
const same = variety.map(() => base);
const KITS: [string, { seen: number; error: number }[]][] = [
  ["laser: distance", [{ seen: 0, error: 0.5 }]],
  ["laser: distance and side", [{ seen: 0, error: 0.5 }, { seen: 1, error: 1 }]],
  ["the same and the time in the air from film", [{ seen: 0, error: 0.5 }, { seen: 1, error: 1 }, { seen: 2, error: 0.05 }]],
  [
    "the same and the path from film",
    [{ seen: 0, error: 0.5 }, { seen: 1, error: 1 }, { seen: 2, error: 0.05 }, { seen: 3, error: 0.5 }, { seen: 4, error: 1.5 }, { seen: 5, error: 1 }],
  ],
];
/** what is learned about the disc from ten throws, as a matrix over its unknowns, each in its own sigma */
function learned(throws: ThrowInput[], kit: { seen: number; error: number }[]): Row[] {
  const n = DISC.length;
  const out = DISC.map(() => new Array<number>(n).fill(0));
  for (const t of throws) {
    const j = DISC.map((u) => effect(t, u));
    const r = THROW.map((u) => effect(t, u));
    // the throw itself is not known exactly either: that blurs what is seen
    const blur = kit.map((a, p) =>
      kit.map((b, q) => r.reduce((s, e) => s + e[a.seen]! * e[b.seen]!, 0) + (p === q ? a.error ** 2 : 0)),
    );
    const w = solve(blur, kit.map((k) => j.map((e) => e[k.seen]!)));
    for (let a = 0; a < n; a++)
      for (let b = 0; b < n; b++) out[a]![b]! += kit.reduce((s, k, p) => s + j[a]![k.seen]! * w[p]![b]!, 0);
  }
  return out;
}
const goal = speeds.map((speedMs) => DISC.map((u) => effect({ ...base, speedMs }, u)));
/** error of a new throw that comes from the disc alone, mean over the three speeds */
function left(info: Row[], times: number): [number, number] {
  const m = info.map((r, i) => r.map((v, k) => v * times + (i === k ? 1 : 0)));
  const at = (i: number) =>
    goal.reduce((s, g) => {
      const x = solve(m, g.map((e) => [e[i]!]));
      return s + Math.sqrt(g.reduce((sum, e, k) => sum + e[i]! * x[k]![0]!, 0)) / goal.length;
    }, 0);
  return [at(0), at(1)];
}
console.log("\nError of a new throw that is left in the disc, distance / side\n| Measured | now | 10 throws | 20 | 40 | 40, all alike |\n|---|---|---|---|---|---|");
for (const [name, kit] of KITS) {
  const [mixed, alike] = [learned(variety, kit), learned(same, kit)];
  const cell = ([a, b]: [number, number]) => `${a.toFixed(1)} / ${b.toFixed(1)} m`;
  console.log(`| ${name} | ${cell(left(mixed, 0))} | ${[1, 2, 4].map((k) => cell(left(mixed, k))).join(" | ")} | ${cell(left(alike, 4))} |`);
}
