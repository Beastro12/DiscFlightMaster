/**
 * Contact with grass, as a rigid-body collision at the lowest point of the edge. How the disc tips, skips, rolls or
 * loses spin follows from the impulse. Bounce and friction are assumptions: no measurements of golf discs on grass
 * were found. Rolling comes from footballs on real pitches, see docs/CALCULATIONS.md.
 */
export const GROUND = {
  /** share of the closing speed given back at the contact point */
  restitution: 0.25,
  /** Coulomb friction */
  friction: 0.5,
  /**
   * Rolling resistance: moment as a share of load times radius. A football, as wide as a disc, rolls 4 to 10 m on good
   * natural grass. That is 0.09 to 0.25. The thin rim of a disc will not roll easier, so the middle is a low estimate.
   */
  rolling: 0.15,
  /** a slower hit does not bounce, m/s */
  softBelow: 0.35,
} as const;

/** Height of the lowest point of a tilted disc above the ground. nz is the vertical part of the unit normal. */
export function clearance(z: number, nz: number, radius: number, height: number): number {
  return z - radius * Math.sqrt(Math.max(0, 1 - nz * nz)) - (height / 2) * Math.abs(nz);
}

interface Body {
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
 */
export function collide(s: Float64Array, b: Body): number {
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
  const e = -u[2] > GROUND.softBelow ? GROUND.restitution : 0;
  const want: V3 = [-u[0], -u[1], -(1 + e) * u[2]];
  const det = dot(cx, cross(cy, cz));
  let j: V3 = [
    dot(want, cross(cy, cz)) / det,
    dot(cx, cross(want, cz)) / det,
    dot(cx, cross(cy, want)) / det,
  ];
  const side = Math.hypot(j[0], j[1]);
  if (j[2] <= 0 || side > GROUND.friction * j[2]) {
    const slip = Math.hypot(u[0], u[1]);
    if (slip < 1e-9) return 0;
    const dir: V3 = [(-GROUND.friction * u[0]) / slip, (-GROUND.friction * u[1]) / slip, 1];
    const lift = cx[2] * dir[0] + cy[2] * dir[1] + cz[2];
    // friction that would press the disc into the ground harder and harder: leave friction out of this instant
    j = lift > 0.1 * cz[2] ? (dir.map((d) => (d * want[2]) / lift) as V3) : [0, 0, want[2] / cz[2]];
  }
  s[3] = s[3]! + j[0] / b.m;
  s[4] = s[4]! + j[1] / b.m;
  s[5] = s[5]! + j[2] / b.m;
  const L = cross(r, j);
  // rolling resistance: the grass gives way ahead of the contact, a moment against whatever rotation there is
  const turning = Math.hypot(omega[0], omega[1], omega[2]);
  const drag = turning > 1e-9 ? (GROUND.rolling * b.radius * j[2]) / turning : 0;
  const along = dot(L, n);
  const loseW = Math.min(1, drag / b.It);
  for (let i = 0; i < 3; i++) s[9 + i] = s[9 + i]! * (1 - loseW) + (L[i]! - along * n[i]!) / b.It;
  s[12] = spin * (1 - Math.min(1, drag / b.Iz)) + along / b.Iz;
  return j[2];
}
