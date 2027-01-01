import type { Cover } from "./types";

/** How one kind of ground answers a disc. */
export interface Surface {
  /** share of the closing speed given back at the contact point */
  restitution: number;
  /** Coulomb friction */
  friction: number;
  /** rolling resistance: moment as a share of load times radius */
  rolling: number;
  /** a loose layer the disc ploughs through: metres deep, and the share of speed lost per metre */
  layer?: { deep: number; plough: number };
}

/**
 * Contact with the ground, as a rigid-body collision at the lowest point of the edge. How the disc tips, skips, rolls
 * or loses spin follows from the impulse. **All of these numbers are estimates:** no measurement of a golf disc on any
 * ground was found. What they lean on is in docs/CALCULATIONS.md. They act only after the first touch.
 */
export const SURFACES: Readonly<Record<Cover, Surface>> = {
  /**
   * rolling: set so that a good roller goes as far as a good throw through the air. In the distance contest of the 2002
   * Pro Worlds 36 players averaged 115 m, 14 of them with rollers. A football on good grass: 0.09 to 0.25
   */
  grass: { restitution: 0.25, friction: 0.5, rolling: 0.2 },
  /** gives way and holds the rim. Ploughing: a guess, a tenth of snow */
  long: { restitution: 0.1, friction: 0.8, rolling: 0.45, layer: { deep: 0.15, plough: 0.16 } },
  /**
   * dry earth or gravel. Friction: smooth plastic sheet on sand slides at 14 to 35 degrees, 0.25 to 0.7. Rolling: easier
   * than on grass, a roller goes about 12 % farther than through the air. Rough: nobody has measured it
   */
  hard: { restitution: 0.45, friction: 0.4, rolling: 0.15 },
  /** loose snow. Ploughing calculated: 150 kg/m3 pushed away by the front of a disc, 21 by 1.8 cm, of 175 g */
  snow: { restitution: 0, friction: 0.5, rolling: 0.8, layer: { deep: 0.1, plough: 1.6 } },
  /** ice or hard trodden snow */
  ice: { restitution: 0.4, friction: 0.08, rolling: 0.03 },
};
/** Slows a disc that moves through a loose layer: a drag that grows with the square of the speed. */
export function plough(
  s: Float64Array,
  height: number,
  dt: number,
  radius: number,
  { layer }: Surface,
): void {
  if (!layer || height > layer.deep) return;
  const speed = Math.hypot(s[3]!, s[4]!, s[5]!) + Math.abs(s[12]!) * radius * 0.5;
  const keep = 1 / (1 + layer.plough * speed * dt);
  for (const i of [3, 4, 5, 9, 10, 11, 12]) s[i] = s[i]! * keep;
}
/** a slower hit does not bounce, m/s */
const SOFT_BELOW = 0.35;

/** Height of the lowest point of a tilted disc above the ground. nz is the vertical part of the unit normal. */
export function clearance(z: number, nz: number, radius: number, height: number): number {
  return z - radius * Math.sqrt(Math.max(0, 1 - nz * nz)) - (height / 2) * Math.abs(nz);
}

export interface Body {
  m: number;
  It: number;
  Iz: number;
  radius: number;
  height: number;
}

type V3 = [number, number, number];
const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * Applies the impulse of one contact to a state (layout as in simulate.ts). Newton restitution, Coulomb friction:
 * the contact point sticks if friction allows it, otherwise it slides. Returns the impulse, 0 when it is separating.
 * The ground is level here: on a slope the caller turns the state first.
 */
export function collide(s: Float64Array, b: Body, on: Surface = SURFACES.grass): number {
  const n: V3 = [s[6]!, s[7]!, s[8]!];
  const tilt = Math.sqrt(Math.max(0, 1 - n[2] * n[2]));
  // from the centre to the lowest point: down along the disc to the edge, then to its lower face
  const low = tilt > 1e-6 ? b.radius / tilt : 0;
  const face = (n[2] >= 0 ? -1 : 1) * (b.height / 2);
  const r: V3 = [
    low * n[2] * n[0] + face * n[0],
    low * n[2] * n[1] + face * n[1],
    low * (n[2] * n[2] - 1) + face * n[2],
  ];
  const spin = s[12]!;
  const omega: V3 = [s[9]! + spin * n[0], s[10]! + spin * n[1], s[11]! + spin * n[2]];
  const turn = cross(omega, r);
  const u: V3 = [s[3]! + turn[0], s[4]! + turn[1], s[5]! + turn[2]];
  if (u[2] >= 0) return 0;

  // velocity change of the contact point per unit impulse
  const respond = (j: V3): V3 => {
    const L = cross(r, j);
    const along = dot(L, n);
    const w: V3 = [0, 1, 2].map((i) => (L[i]! - along * n[i]!) / b.It + (along * n[i]!) / b.Iz) as V3;
    const c = cross(w, r);
    return [j[0] / b.m + c[0], j[1] / b.m + c[1], j[2] / b.m + c[2]];
  };
  const cx = respond([1, 0, 0]);
  const cy = respond([0, 1, 0]);
  const cz = respond([0, 0, 1]);
  const e = -u[2] > SOFT_BELOW ? on.restitution : 0;
  const want: V3 = [-u[0], -u[1], -(1 + e) * u[2]];
  const det = dot(cx, cross(cy, cz));
  let j: V3 = [
    dot(want, cross(cy, cz)) / det,
    dot(cx, cross(want, cz)) / det,
    dot(cx, cross(cy, want)) / det,
  ];
  const side = Math.hypot(j[0], j[1]);
  if (j[2] <= 0 || side > on.friction * j[2]) {
    const slip = Math.hypot(u[0], u[1]);
    if (slip < 1e-9) return 0;
    const dir: V3 = [(-on.friction * u[0]) / slip, (-on.friction * u[1]) / slip, 1];
    const lift = cx[2] * dir[0] + cy[2] * dir[1] + cz[2];
    // friction that would press the disc into the ground harder and harder: leave friction out of this instant
    j = lift > 0.1 * cz[2] ? (dir.map((d) => (d * want[2]) / lift) as V3) : [0, 0, want[2] / cz[2]];
  }
  s[3] = s[3]! + j[0] / b.m;
  s[4] = s[4]! + j[1] / b.m;
  s[5] = s[5]! + j[2] / b.m;
  const L = cross(r, j);
  // rolling resistance: the ground gives way ahead of the contact, a moment against whatever rotation there is
  const turning = Math.hypot(omega[0], omega[1], omega[2]);
  const drag = turning > 1e-9 ? (on.rolling * b.radius * j[2]) / turning : 0;
  const along = dot(L, n);
  const loseW = Math.min(1, drag / b.It);
  for (let i = 0; i < 3; i++) s[9 + i] = s[9 + i]! * (1 - loseW) + (L[i]! - along * n[i]!) / b.It;
  s[12] = spin * (1 - Math.min(1, drag / b.Iz)) + along / b.Iz;
  return j[2];
}
