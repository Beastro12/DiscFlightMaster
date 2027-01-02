// The law of soft ground on a known answer: golf balls that were shot at real greens and filmed.
//
//   node scripts/run.mjs scripts/turf.ts
//
// Haake 1989 (thesis, Aston): a green answers as a spring and a damper on the area that is pressed in, and only the
// upper 8 mm spring back. The ground under our discs follows the same law (src/physics/ground.ts), with grass between his
// soft and his firm green. This tests the law and the turf. It says nothing about discs.
import { SURFACES } from "../src/physics";

const BALL = { m: 0.0459, r: 0.02134 };
/** N/m3 and Ns/m3: his numbers are per kilogram of ball */
const GREENS = { firm: [1e9 * BALL.m, 2e6 * BALL.m], soft: [0.5e9 * BALL.m, 1e6 * BALL.m] } as const;
const SPRINGS_TO = 0.008;

/** Straight down at this speed: speed back, depth, and how long it touches */
function drop([spring, damper]: readonly [number, number], v0: number) {
  const h = 1e-6;
  let [y, v, t, deepest] = [0, v0, 0, 0];
  for (;;) {
    const area = Math.PI * (y < BALL.r ? (2 * BALL.r - y) * y : BALL.r ** 2);
    const force = area * (spring * Math.min(y, SPRINGS_TO) + damper * v);
    if (force < 0 || t > 0.05) return { back: -v, mm: deepest * 1000, ms: t * 1000 };
    v -= (force / BALL.m) * h;
    y += v * h;
    t += h;
    deepest = Math.max(deepest, y);
  }
}

let bad = 0;
const check = (what: string, ok: boolean, detail: string) => {
  if (!ok) bad++;
  console.log(`${ok ? "ok       " : "MISMATCH "} ${what}\n            ${detail}`);
};
const [firm, soft] = [drop(GREENS.firm, 19), drop(GREENS.soft, 19)];
const say = (d: ReturnType<typeof drop>) => `${d.back.toFixed(1)} m/s back, ${d.mm.toFixed(0)} mm deep, ${d.ms.toFixed(1)} ms`;
check("19 m/s on a firm green: he measured at most about 3.5 m/s back", Math.abs(firm.back - 3.5) < 0.5, say(firm));
check("filmed balls went 7 to 12 mm deep, on greens between firm and soft", firm.mm < 20 && soft.mm > 7, `firm ${say(firm)} | soft ${say(soft)}`);
console.log(`known gap the law makes the touch too short: ${firm.ms.toFixed(1)} and ${soft.ms.toFixed(1)} ms, he filmed 6 to 9`);
const { spring, damper } = SURFACES.grass;
check("our short grass lies between his soft and his firm green", spring > GREENS.soft[0] && spring < GREENS.firm[0] && damper > GREENS.soft[1] && damper < GREENS.firm[1], `${spring.toExponential(1)} N/m3, ${damper.toExponential(1)} Ns/m3`);
console.log(`\n${bad} ${bad === 1 ? "mismatch" : "mismatches"}`);
if (bad) process.exitCode = 1;
