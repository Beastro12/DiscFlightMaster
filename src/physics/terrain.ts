import type { GroundInput } from "./types";

/** What gives the ground its height. */
export type Lie = Omit<GroundInput, "cover" | "basketM" | "basketSideM" | "gapM" | "mandoM" | "mandoSideM">;

/**
 * The shape of the ground: how high it lies at a place, metres above the ground at the tee. x ahead, y left.
 *
 * One hill or valley side: level behind the tee, then the slope ahead, level again from 260 m on. The slope to the
 * side runs through the tee. A raised tee stands on a bank that falls to the field over about twice its height. One
 * hill or valley can lie across the field on top of all that, a wave from foot to foot. The bends are rounded, so the
 * ground has no edges to trip over. The 3D view draws the same function (HEIGHT_GLSL).
 */
export interface Terrain {
  flat: boolean;
  height(x: number, y: number): number;
  /** metres up per metre ahead and per metre to the left */
  slope(x: number, y: number): readonly [ahead: number, left: number];
  /** the same without the bank under the tee and without the hill: what the wind follows everywhere */
  lie(x: number, y: number): readonly [ahead: number, left: number];
  /**
   * What the hill does to wind that crosses it, this high above the ground: share by which it is faster, and metres it
   * rises per metre
   */
  over(x: number, above: number): readonly [faster: number, rises: number];
  /** how far the field lies under the tee here because of the bank */
  below(x: number): number;
}

/** metres: where the slope ahead begins and ends, over what length it bends, how wide the slope to the side is */
export const SHAPE = { bend: 4, end: 260, far: 20, wide: 100, bankFrom: 3, bankLong: 2.2 } as const;

/** 0 before 0, a soft bend over `s`, then a straight line of slope 1 */
const ramp = (u: number, s: number) => (u <= 0 ? 0 : u < s ? (u * u) / (2 * s) : u - s / 2);
const rate = (u: number, s: number) => (u <= 0 ? 0 : u < s ? u / s : 1);

export const LEVEL: GroundInput = {
  cover: "grass",
  uphillPct: 0,
  sidePct: 0,
  teeM: 0,
  hillM: 0,
  hillAtM: 70,
  hillLongM: 60,
  basketM: 0,
  basketSideM: 0,
  gapM: 0,
  mandoM: 0,
  mandoSideM: 0,
};

/**
 * Wind over a ridge, or through a valley with a negative height: the building code ASCE 7-10, figure 26.8-1, open land.
 * Faster by K1 K2 K3, with K1 = 1.45 H / L, K2 = 1 - x / (1.5 L) and K3 = exp(-3 z / L). L is the way from the top to
 * half the height. Beyond H / L = 0.5 the flow comes off the slope: then H / L stays 0.5 and L becomes 2 H. The code is
 * made for gusts. A steady wind may gain more, up to 2 in place of 1.45 (Taylor and Lee 1984, not read at the source).
 * Near the ground the air also follows the slope. That fades with height as above any wave: by e over its length / 2 pi.
 * What is missing: behind a steep hill real air swirls back.
 */
const RIDGE = { most: 1.45, steep: 0.5, reach: 1.5, fade: 3, rise: Math.PI / 2 } as const;
/** the foot of the hill keeps this far from the tee, metres */
const CLEAR = 3;
/** metres from foot to foot, as it is used: a hill close to the tee is shorter */
export const hillLong = ({ hillAtM, hillLongM }: Pick<GroundInput, "hillAtM" | "hillLongM">): number =>
  Math.max(1, Math.min(hillLongM, 2 * (hillAtM - CLEAR)));

const NO_HILL = [0, 0] as const;

export function terrain(lie: Lie): Terrain {
  const { uphillPct, sidePct, teeM, hillM, hillAtM } = lie;
  const [up, side] = [uphillPct / 100, sidePct / 100];
  const { bend, end, far, wide, bankFrom, bankLong } = SHAPE;
  const long = Math.max(1, bankLong * teeM);
  const part = (x: number) => Math.min(1, Math.max(0, (x - bankFrom) / long));
  const below = (x: number) => {
    const f = part(x);
    return teeM * f * f * (3 - 2 * f);
  };
  const length = hillLong(lie);
  /** where on the hill, from -0.5 to 0.5 */
  const on = (x: number) => (x - hillAtM) / length;
  const hill = (x: number) => {
    const u = hillM === 0 ? 1 : on(x);
    return Math.abs(u) < 0.5 ? (hillM / 2) * (1 + Math.cos(2 * Math.PI * u)) : 0;
  };
  const hillSlope = (x: number) => {
    const u = hillM === 0 ? 1 : on(x);
    return Math.abs(u) < 0.5 ? ((-Math.PI * hillM) / length) * Math.sin(2 * Math.PI * u) : 0;
  };
  const size = Math.abs(hillM);
  const steep = Math.min(RIDGE.steep, size / (length / 4));
  const half = steep < RIDGE.steep ? length / 4 : 2 * size;
  const even = (x: number, y: number) =>
    [up * (rate(x, bend) - rate(x - end, far)), side * (1 - rate(Math.abs(y) - wide, far))] as const;
  return {
    flat: up === 0 && side === 0 && teeM === 0 && hillM === 0,
    below,
    lie: even,
    over(x, above) {
      if (hillM === 0) return NO_HILL;
      const near = Math.max(0, 1 - Math.abs(x - hillAtM) / (RIDGE.reach * half));
      const up = Math.max(0, above) / half;
      return [
        Math.sign(hillM) * RIDGE.most * steep * near * Math.exp(-RIDGE.fade * up),
        hillSlope(x) * Math.exp(-RIDGE.rise * up),
      ];
    },
    height: (x, y) =>
      hill(x) +
      up * (ramp(x, bend) - ramp(x - end, far)) +
      side * Math.sign(y) * (Math.abs(y) - ramp(Math.abs(y) - wide, far)) -
      below(x),
    slope(x, y) {
      const [a, b] = even(x, y);
      const f = part(x);
      return [a - (teeM * 6 * f * (1 - f)) / long + hillSlope(x), b];
    },
  };
}

/**
 * The same function for the graphics chip. `land` holds uphill and side slope as shares, and the height of the tee,
 * `hill` the height, the middle and the length of the hill.
 */
export const HEIGHT_GLSL = /* glsl */ `
uniform vec3 land;
uniform vec3 hill;
float landRamp(float u, float s) { return u <= 0.0 ? 0.0 : u < s ? u * u / (2.0 * s) : u - 0.5 * s; }
float landAt(vec2 p) {
  float far = ${SHAPE.far.toFixed(1)};
  float ahead = landRamp(p.x, ${SHAPE.bend.toFixed(1)}) - landRamp(p.x - ${SHAPE.end.toFixed(1)}, far);
  float across = sign(p.y) * (abs(p.y) - landRamp(abs(p.y) - ${SHAPE.wide.toFixed(1)}, far));
  float bank = smoothstep(0.0, 1.0, (p.x - ${SHAPE.bankFrom.toFixed(1)}) / max(1.0, ${SHAPE.bankLong.toFixed(1)} * land.z));
  float on = clamp((p.x - hill.y) / hill.z, -0.5, 0.5);
  float wave = hill.x * (0.5 + 0.5 * cos(6.2831853 * on));
  return land.x * ahead + land.y * across - land.z * bank + wave;
}`;
