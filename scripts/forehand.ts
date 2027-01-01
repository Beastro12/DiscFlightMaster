import { writeFileSync } from "node:fs";
import { Vector3 } from "three";

/**
 * Writes the body of a right-hand forehand, `src/render3d/thrower/forehand.json`, in the same form as the filmed
 * backhand. No film of one was there, so this is drawn by hand: cross step, right foot, left foot, release as in the
 * Kookmin study of two players (docs/CALCULATIONS.md). x to the target, y left, z up, metres, seconds before release.
 * Run: node scripts/run.mjs scripts/forehand.ts
 */
type P3 = readonly [number, number, number];
const v = ([x, y, z]: P3) => new Vector3(x, y, z);
const DEG = Math.PI / 180;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** A value that passes through its keys without a kink and without overshooting them. */
function track(keys: readonly (readonly [number, ...number[]])[]): (t: number) => number[] {
  const width = keys[0]!.length - 1;
  const slope = (i: number, k: number): number => {
    const [a, b, c] = [keys[i - 1], keys[i]!, keys[i + 1]];
    if (!a || !c) return 0;
    const [l, r] = [(b[k]! - a[k]!) / (b[0] - a[0]), (c[k]! - b[k]!) / (c[0] - b[0])];
    return l * r <= 0 ? 0 : (2 * l * r) / (l + r);
  };
  return (t) => {
    const at = clamp(t, keys[0]![0], keys[keys.length - 1]![0]);
    let i = 0;
    while (i < keys.length - 2 && keys[i + 1]![0] <= at) i++;
    const [a, b] = [keys[i]!, keys[i + 1]!];
    const h = b[0] - a[0];
    const f = (at - a[0]) / h;
    return Array.from({ length: width }, (_, n) => {
      const k = n + 1;
      return (
        a[k]! * (1 + 2 * f) * (1 - f) ** 2 +
        b[k]! * f * f * (3 - 2 * f) +
        h * (slope(i, k) * f * (1 - f) ** 2 - slope(i + 1, k) * f * f * (1 - f))
      );
    });
  };
}

// where the hips are, and the way hips and chest face: degrees to the left of the target
const hips = track([
  [-1.76, -2.5, 0, 0.99],
  [-1.5, -2.42, 0, 0.97],
  [-1.1, -1.95, 0, 0.92],
  [-0.72, -1.3, 0, 0.87],
  [-0.4, -0.84, 0, 0.87],
  [-0.17, -0.45, 0, 0.85],
  [0, -0.24, 0.02, 0.88],
  [0.2, -0.08, 0.03, 0.94],
  [0.6, 0.18, 0.02, 0.95],
  [1.4, 0.27, 0, 0.985],
]);
const hipTurn = track([
  [-1.76, -25],
  [-1.2, -35],
  [-0.72, -62],
  [-0.3, -60],
  [-0.17, -38],
  [-0.06, 0],
  [0, 14],
  [0.12, 30],
  [0.5, 38],
  [1.4, 12],
]);
const chestTurn = track([
  [-1.76, -25],
  [-1.2, -40],
  [-0.72, -72],
  [-0.24, -88],
  [-0.13, -62],
  [-0.06, -22],
  [0, 12],
  [0.1, 42],
  [0.45, 55],
  [1.4, 14],
]);
/** how far the shoulders are ahead and to the left of the hips */
const lean = track([
  [-1.76, 0.03, 0],
  [-1.1, 0.04, 0],
  [-0.6, -0.05, -0.02],
  [-0.22, -0.11, -0.03],
  [0, 0.02, -0.12],
  [0.2, 0.13, -0.08],
  [0.6, 0.1, -0.01],
  [1.4, 0.03, 0],
]);
// hands from the middle of the shoulders, in the frame of the chest: ahead, left, up. Then where the elbow points
const right = track([
  [-1.76, 0.3, -0.14, -0.34],
  [-1.1, 0.24, -0.26, -0.3],
  [-0.62, 0.14, -0.52, -0.16],
  [-0.24, 0.1, -0.64, -0.12],
  [-0.1, -0.02, -0.5, -0.24],
  [-0.045, 0.09, -0.5, -0.27],
  [0, 0.34, -0.44, -0.28],
  [0.045, 0.45, -0.22, -0.22],
  [0.15, 0.42, 0.0, -0.24],
  [0.4, 0.42, 0.04, -0.3],
  [0.75, 0.28, -0.12, -0.45],
  [1.4, 0.13, -0.24, -0.5],
]);
const elbow = track([
  [-1.76, -0.3, -0.5, -0.8],
  [-0.62, -0.1, -0.3, -1],
  [-0.24, 0, -0.1, -1],
  [-0.1, 0.8, 0, -0.7],
  [-0.045, 0.7, 0, -0.8],
  [0, 0.2, -0.3, -1],
  [0.1, 0, -0.4, -1],
  [0.4, 0, -0.4, -1],
  [1.4, -0.6, -0.2, -0.8],
]);
const left = track([
  [-1.76, 0.24, 0.1, -0.36],
  [-1.1, 0.16, 0.34, -0.36],
  [-0.62, 0.16, 0.5, -0.2],
  [-0.24, 0.14, 0.56, -0.16],
  [-0.06, 0.24, 0.4, -0.28],
  [0.05, 0.16, 0.42, -0.38],
  [0.4, 0, 0.36, -0.47],
  [1.4, 0.08, 0.25, -0.5],
]);
// ankles, and the way the foot points: degrees to the left and up
const footR = track([
  [-1.76, -2.58, -0.14, 0.1, -30, 0],
  [-1.24, -2.58, -0.14, 0.1, -30, 0],
  [-1.1, -2.45, -0.13, 0.19, -30, -45],
  [-0.9, -1.75, -0.03, 0.22, -50, -15],
  [-0.72, -1.14, 0.03, 0.1, -72, 0],
  [-0.3, -1.14, 0.03, 0.1, -72, 0],
  [-0.12, -1.07, 0, 0.17, -55, -30],
  [0.05, -0.86, -0.04, 0.24, -20, -60],
  [0.3, -0.25, -0.12, 0.3, 0, -40],
  [0.55, 0.42, -0.14, 0.14, 5, 5],
  [0.65, 0.46, -0.14, 0.1, 5, 0],
  [1.4, 0.46, -0.14, 0.1, 5, 0],
]);
const footL = track([
  [-1.76, -2.42, 0.13, 0.1, -25, 0],
  [-1.62, -2.42, 0.13, 0.1, -25, 0],
  [-1.42, -2.1, 0.12, 0.19, -25, -10],
  [-1.22, -1.78, 0.1, 0.1, -40, 0],
  [-0.78, -1.78, 0.1, 0.1, -40, 0],
  [-0.64, -1.6, 0.12, 0.2, -45, -45],
  [-0.4, -0.75, 0.16, 0.2, -38, -5],
  [-0.17, 0.02, 0.15, 0.1, -25, 0],
  [1.4, 0.02, 0.15, 0.1, -25, 0],
]);

/** Two bones from a to b with the joint towards `to`. */
function bend(a: Vector3, b: Vector3, one: number, two: number, to: Vector3): [Vector3, Vector3] {
  const way = b.clone().sub(a);
  const far = Math.min(way.length(), 0.995 * (one + two));
  way.normalize();
  const out = to.clone().addScaledVector(way, -to.dot(way)).normalize();
  const along = (one * one + far * far - two * two) / (2 * far);
  const aside = Math.sqrt(Math.max(0, one * one - along * along));
  return [a.clone().addScaledVector(way, along).addScaledVector(out, aside), a.clone().addScaledVector(way, far)];
}

const turned = (x: number, y: number, z: number, deg: number) =>
  v([x, y, z]).applyAxisAngle(new Vector3(0, 0, 1), deg * DEG);
const joints = "n sR sL eR eL wR wL hR hL kR kL aR aL tR tL".split(" ");

function body(t: number): Vector3[] {
  const hip = v(hips(t) as unknown as P3);
  const [hy, cy] = [hipTurn(t)[0]!, chestTurn(t)[0]!];
  const [lx, ly] = lean(t) as [number, number];
  const chest = hip.clone().add(v([lx, ly, Math.sqrt(0.25 - lx * lx - ly * ly)]));
  const out: Record<string, Vector3> = { n: chest.clone().add(v([lx * 0.35 + 0.03, ly * 0.2, 0.24])) };
  const frame = (k: readonly number[]) => turned(k[0]!, k[1]!, k[2]!, cy);
  for (const [s, side, hand, point] of [
    ["R", -1, right(t), elbow(t)],
    ["L", 1, left(t), [-0.6, 0.15, -0.8]],
  ] as const) {
    out[`h${s}`] = hip.clone().add(turned(0, 0.113 * side, 0, hy));
    out[`s${s}`] = chest.clone().add(turned(0, 0.1925 * side, 0, cy));
    const [e, w] = bend(out[`s${s}`]!, chest.clone().add(frame(hand)), 0.27, 0.273, frame(point));
    out[`e${s}`] = e;
    out[`w${s}`] = w;
    const [x, y, z, yaw, up] = (s === "R" ? footR(t) : footL(t)) as [number, number, number, number, number];
    const ahead = turned(1, 0, 0, yaw);
    const [k, a] = bend(out[`h${s}`]!, v([x, y, z]), 0.462, 0.453, ahead.clone().add(v([0, 0, 0.3])));
    out[`k${s}`] = k;
    out[`a${s}`] = a;
    out[`t${s}`] = a
      .clone()
      .addScaledVector(ahead, 0.165 * Math.cos(up * DEG))
      .add(v([0, 0, -0.07 * Math.cos(up * DEG) + 0.165 * Math.sin(up * DEG)]));
  }
  return joints.map((j) => out[j]!);
}

const times = new Set<number>();
for (let t = -1.76; t < -0.1; t += 0.04) times.add(Math.round(t * 1000));
for (let i = -12; i <= 12; i++) times.add(Math.round((i * 1000) / 120));
for (let t = 0.1; t < 1.4; t += 0.055) times.add(Math.round(t * 1000));
const ms = [...times].sort((a, b) => a - b);
writeFileSync(
  new URL("../src/render3d/thrower/forehand.json", import.meta.url),
  JSON.stringify({
    joints,
    ms,
    mm: ms.map((t) => body(t / 1000).flatMap((p) => p.toArray().map((n) => Math.round(n * 1000)))),
    look: ms.map(() => 0),
    nod: ms.map(() => -4),
  }),
);
