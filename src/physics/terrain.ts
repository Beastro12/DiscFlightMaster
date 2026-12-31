import type { GroundInput } from "./types";

/**
 * The shape of the ground: how high it lies at a place, metres above the ground at the tee. x ahead, y left.
 *
 * One hill or valley side: level behind the tee, then the slope ahead, level again from 260 m on. The slope to the
 * side runs through the tee. A raised tee stands on a bank that falls to the field over about twice its height. The
 * bends are rounded, so the ground has no edges to trip over. The 3D view draws the same function (HEIGHT_GLSL).
 */
export interface Terrain {
  flat: boolean;
  height(x: number, y: number): number;
  /** metres up per metre ahead and per metre to the left */
  slope(x: number, y: number): readonly [ahead: number, left: number];
  /** the same without the bank under the tee: what the wind follows */
  lie(x: number, y: number): readonly [ahead: number, left: number];
  /** how far the field lies under the tee here because of the bank */
  below(x: number): number;
}

/** metres: where the slope ahead begins and ends, over what length it bends, how wide the slope to the side is */
export const SHAPE = { bend: 4, end: 260, far: 20, wide: 100, bankFrom: 3, bankLong: 2.2 } as const;

/** 0 before 0, a soft bend over `s`, then a straight line of slope 1 */
const ramp = (u: number, s: number) => (u <= 0 ? 0 : u < s ? (u * u) / (2 * s) : u - s / 2);
const rate = (u: number, s: number) => (u <= 0 ? 0 : u < s ? u / s : 1);

export const LEVEL: GroundInput = { cover: "grass", uphillPct: 0, sidePct: 0, teeM: 0 };

export function terrain({ uphillPct, sidePct, teeM }: Omit<GroundInput, "cover">): Terrain {
  const [up, side] = [uphillPct / 100, sidePct / 100];
  const { bend, end, far, wide, bankFrom, bankLong } = SHAPE;
  const long = Math.max(1, bankLong * teeM);
  const part = (x: number) => Math.min(1, Math.max(0, (x - bankFrom) / long));
  const below = (x: number) => {
    const f = part(x);
    return teeM * f * f * (3 - 2 * f);
  };
  const lie = (x: number, y: number) =>
    [up * (rate(x, bend) - rate(x - end, far)), side * (1 - rate(Math.abs(y) - wide, far))] as const;
  return {
    flat: up === 0 && side === 0 && teeM === 0,
    below,
    lie,
    height: (x, y) =>
      up * (ramp(x, bend) - ramp(x - end, far)) +
      side * Math.sign(y) * (Math.abs(y) - ramp(Math.abs(y) - wide, far)) -
      below(x),
    slope(x, y) {
      const [a, b] = lie(x, y);
      const f = part(x);
      return [a - (teeM * 6 * f * (1 - f)) / long, b];
    },
  };
}

/** The same function for the graphics chip. `land` holds uphill and side slope as shares, and the height of the tee. */
export const HEIGHT_GLSL = /* glsl */ `
uniform vec3 land;
float landRamp(float u, float s) { return u <= 0.0 ? 0.0 : u < s ? u * u / (2.0 * s) : u - 0.5 * s; }
float landAt(vec2 p) {
  float far = ${SHAPE.far.toFixed(1)};
  float ahead = landRamp(p.x, ${SHAPE.bend.toFixed(1)}) - landRamp(p.x - ${SHAPE.end.toFixed(1)}, far);
  float across = sign(p.y) * (abs(p.y) - landRamp(abs(p.y) - ${SHAPE.wide.toFixed(1)}, far));
  float bank = smoothstep(0.0, 1.0, (p.x - ${SHAPE.bankFrom.toFixed(1)}) / max(1.0, ${SHAPE.bankLong.toFixed(1)} * land.z));
  return land.x * ahead + land.y * across - land.z * bank;
}`;
