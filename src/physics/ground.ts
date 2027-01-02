import type { Cover, Unsure } from "./types";

/** How one kind of ground answers a disc. */
export interface Surface {
  /** the soil as a spring: N per m2 of contact for each metre pressed in */
  spring: number;
  /** and as a damper: N per m2 of contact for each m/s of pressing in */
  damper: number;
  /** sliding friction of plastic on it */
  friction: number;
  /** what slows a rolling disc besides the soil that gives way, such as bumps: moment as a share of load times radius */
  rolling: number;
  /** what stands or lies on the soil and has to be pushed away: metres deep, kg per m3 */
  layer?: { deep: number; dense: number };
}

/**
 * The ground as a soft layer. Every point of the rim that is in it is pushed out by a spring and a damper, so a touch
 * takes some thousandths to hundredths of a second, and how the disc tips, skips, rolls or loses spin follows from it.
 * Nobody has measured a golf disc on any ground. The turf itself is measured, with golf balls: Haake 1989 on 18 greens,
 * and a test for the R&A on fairways. See docs/CALCULATIONS.md, "The ground".
 */
export const SURFACES: Readonly<Record<Cover, Surface>> = {
  /**
   * Soil: between Haake's soft and his firm green (2.3 and 4.6e7, 4.6 and 9.2e4). Friction: on four filmed golf balls the
   * ground pulled back with 0.5 to 0.65 of what it pushed up, and a sled with golf balls under it needed 0.45 to 0.93.
   * Rolling: calculated. A disc that stands on its edge presses 0.25 mm into this soil, and turf hardly springs back, so
   * it always climbs out of its own dent: the root of depth over diameter, 0.03. Blades: 3 kg of dry matter per m3 in a
   * dense stand, and four fifths of fresh grass is water
   */
  grass: { spring: 3.4e7, damper: 6.9e4, friction: 0.5, rolling: 0.03, layer: { deep: 0.04, dense: 12 } },
  /** Haake's soft green under blades that reach over the disc. Friction: the upper half of the sled's range. Rolling: an estimate */
  long: { spring: 2.3e7, damper: 4.6e4, friction: 0.75, rolling: 0.1, layer: { deep: 0.15, dense: 15 } },
  /**
   * dry earth or gravel. Spring and damper: estimates, about three times a firm green. Friction: smooth plastic sheet on
   * sand slides at 14 to 35 degrees, 0.25 to 0.7. Rolling: a guess at what bumps take
   */
  hard: { spring: 1.5e8, damper: 1.5e5, friction: 0.4, rolling: 0.1 },
  /**
   * loose snow, 150 kg/m3, which gives way and does not spring back. What is under it is frozen and
   * far down. Rolling: calculated as for grass, 1.4 mm deep
   */
  snow: { spring: 2e6, damper: 4e4, friction: 0.5, rolling: 0.08, layer: { deep: 0.1, dense: 150 } },
  /** ice or hard trodden snow: does not give way, so the plastic does. An estimate */
  ice: { spring: 1.5e8, damper: 1.5e5, friction: 0.08, rolling: 0.01 },
};
/** The same ground a little different, see Unsure. */
export const like = (on: Surface, { friction, firm, dense }: Unsure): Surface => ({
  ...on,
  spring: on.spring * firm,
  damper: on.damper * firm,
  friction: on.friction * friction,
  ...(on.layer ? { layer: { ...on.layer, dense: on.layer.dense * dense } } : {}),
});
/** below this the turf only damps (Haake), m */
const SPRING_TO = 0.008;
/** the part of the rim that touches when a disc lies flat, m */
const SOLE = 0.01;
/** places along the rim that is in the ground, where the forces are added up */
const PLACES = 8;
/** the longest step in which a touch is followed, s */
export const TOUCH_STEP = 4e-4;

/**
 * Slows a disc that moves through what stands on the ground: half the density times the area it pushes ahead of it,
 * times the square of the speed.
 */
export function plough(s: Float64Array, height: number, dt: number, b: Body, { layer }: Surface): void {
  if (!layer || height > layer.deep) return;
  const speed = Math.hypot(s[3]!, s[4]!, s[5]!);
  const around = Math.abs(s[12]!) * b.radius;
  if (speed + around < 1e-6) return;
  const tilt = Math.sqrt(Math.max(0, 1 - s[8]! * s[8]!));
  // how much of the disc is in it, measured along the disc from its lowest edge
  const part = Math.min(2 * b.radius, (layer.deep - height) / Math.max(tilt, 1e-6));
  const a = Math.acos(1 - part / b.radius);
  const face = b.radius * b.radius * (a - Math.sin(a) * Math.cos(a));
  const chord = part > b.radius ? 2 * b.radius : 2 * b.radius * Math.sin(a);
  const facing = speed > 1e-6 ? Math.abs(s[3]! * s[6]! + s[4]! * s[7]! + s[5]! * s[8]!) / speed : 0;
  const ahead = face * facing + chord * b.height * Math.sqrt(Math.max(0, 1 - facing * facing));
  const slow = 1 / (1 + ((layer.dense * ahead) / (2 * b.m)) * speed * dt);
  for (const i of [3, 4, 5]) s[i] = s[i]! * slow;
  // round and smooth, so the spin only drags it along with the friction
  const tipping =
    1 / (1 + ((layer.dense * face) / (2 * b.m)) * Math.hypot(s[9]!, s[10]!, s[11]!) * b.radius * dt);
  for (const i of [9, 10, 11]) s[i] = s[i]! * tipping;
}
/** a slower hit on a trunk does not bounce, m/s */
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
 * One short step of the ground pushing back on every part of the rim that is in it (state as in simulate.ts, level
 * ground, `high` is the height of the middle of the disc above it). Changes the speeds only. True while it touches.
 */
export function press(s: Float64Array, high: number, b: Body, on: Surface, h: number): boolean {
  const [nx, ny, nz] = [s[6]!, s[7]!, s[8]!];
  const flat = Math.abs(nz);
  const tilt = Math.sqrt(Math.max(0, 1 - nz * nz));
  // the lower edge. A disc on its edge stands on both, so the change from one to the other is gradual
  const face = (b.height / 2) * Math.max(-1, Math.min(1, 10 * nz));
  const reach = b.radius * tilt;
  const deepest = reach + face * nz - high;
  if (deepest <= 0) return false;
  const tilted = tilt > 1e-6;
  // along the disc to its lowest point, and across that
  const dx = tilted ? (nz * nx) / tilt : 1;
  const dy = tilted ? (nz * ny) / tilt : 0;
  const dz = tilted ? (nz * nz - 1) / tilt : 0;
  const ax = ny * dz - nz * dy;
  const ay = nz * dx - nx * dz;
  const az = nx * dy - ny * dx;
  const arc = deepest >= 2 * reach ? Math.PI : Math.acos(1 - deepest / reach);
  const length = (2 * arc * b.radius) / PLACES;
  const sole = SOLE * flat + b.height * tilt;
  const wedge = tilt * flat > 1e-3 ? 1 / (tilt * flat) : 1e3;
  let area = 0;
  for (let i = 0; i < PLACES / 2; i++) {
    const c = Math.cos((arc * (2 * i + 1)) / PLACES);
    COS[i] = c;
    DEPTH[i] = deepest - reach * (1 - c);
    AREA[i] = length * Math.min(sole, DEPTH[i]! * wedge);
    area += 2 * AREA[i]!;
  }
  // stiff ground would shake in a step this long: the force is the one at the end of the step, not at its start
  const light = b.m * LIGHTEST;
  const calm = 1 / (1 + (h * area * (on.damper + h * on.spring)) / light);
  const ox = s[9]! + s[12]! * nx;
  const oy = s[10]! + s[12]! * ny;
  const oz = s[11]! + s[12]! * nz;
  let [fx, fy, fz, mx, my, mz] = [0, 0, 0, 0, 0, 0];
  for (let i = 0; i < PLACES / 2; i++) {
    const c = b.radius * COS[i]!;
    const side = b.radius * Math.sqrt(Math.max(0, 1 - COS[i]! * COS[i]!));
    const press = on.spring * Math.min(DEPTH[i]!, SPRING_TO);
    // a place and the one opposite it are added first, so that a mirrored throw is the same to the last digit
    let [px, py, pz, qx, qy, qz] = [0, 0, 0, 0, 0, 0];
    for (const q of [side, -side]) {
      const rx = c * dx + q * ax - face * nx;
      const ry = c * dy + q * ay - face * ny;
      const rz = c * dz + q * az - face * nz;
      const uz = s[5]! + ox * ry - oy * rx;
      const up = calm * AREA[i]! * (press - on.damper * uz);
      if (up <= 0) continue;
      const ux = s[3]! + oy * rz - oz * ry;
      const uy = s[4]! + oz * rx - ox * rz;
      const grip = on.friction * up;
      const pull = grip / Math.max(Math.hypot(ux, uy), 0.05, (PLACES * grip * h) / light);
      const [gx, gy] = [-pull * ux, -pull * uy];
      px += gx;
      py += gy;
      pz += up;
      qx += ry * up - rz * gy;
      qy += rz * gx - rx * up;
      qz += rx * gy - ry * gx;
    }
    fx += px;
    fy += py;
    fz += pz;
    mx += qx;
    my += qy;
    mz += qz;
  }
  const resist = (on.rolling * b.radius * fz) / Math.max(Math.hypot(ox, oy, oz), 1);
  mx -= resist * ox;
  my -= resist * oy;
  mz -= resist * oz;
  const along = mx * nx + my * ny + mz * nz;
  s[3] = s[3]! + (fx * h) / b.m;
  s[4] = s[4]! + (fy * h) / b.m;
  s[5] = s[5]! + (fz * h) / b.m;
  s[9] = s[9]! + ((mx - along * nx) * h) / b.It;
  s[10] = s[10]! + ((my - along * ny) * h) / b.It;
  s[11] = s[11]! + ((mz - along * nz) * h) / b.It;
  s[12] = s[12]! + (along * h) / b.Iz;
  return true;
}
/** room for the numbers of each place, used again and again */
const [COS, DEPTH, AREA] = [0, 1, 2].map(() => new Float64Array(PLACES / 2)) as [
  Float64Array,
  Float64Array,
  Float64Array,
];
/** pushed at its edge a disc gives way as easily as one of about a quarter of its mass */
const LIGHTEST = 0.25;

/** How a trunk answers, as in a hit without duration. */
export interface Wall {
  /** share of the closing speed given back at the contact point */
  restitution: number;
  friction: number;
  /** rolling resistance: moment as a share of load times radius */
  rolling: number;
}
/**
 * Applies the impulse of one hit to a state (layout as in simulate.ts). Newton restitution, Coulomb friction:
 * the contact point sticks if friction allows it, otherwise it slides. Returns the impulse, 0 when it is separating.
 * The wall lies under the disc here: the caller turns the state first.
 */
export function collide(s: Float64Array, b: Body, on: Wall): number {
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
