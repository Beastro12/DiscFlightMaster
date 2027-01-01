import type { Sample } from "../physics";

/** Pure helpers for the 2D views: axis ticks, thinning, scales and label placement. No DOM, no state. */

/** A point in screen pixels. */
export type Pt = readonly [number, number];
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

// --- axis ticks ---

/** Smallest round step (1, 2 or 5 times a power of ten) that is at least `min`. */
export function niceStep(min: number): number {
  if (!(min > 0) || !Number.isFinite(min)) return 1;
  const power = 10 ** Math.floor(Math.log10(min));
  for (const k of [1, 2, 5]) if (k * power >= min * (1 - 1e-9)) return k * power;
  return 10 * power;
}

/** Every multiple of `step` from `from` to `to`, ends included. */
export function ticks(from: number, to: number, step: number): number[] {
  const out: number[] = [];
  const last = Math.floor(to / step + 1e-9);
  // a tick is a product, not a running sum, so 0.1 + 0.2 errors cannot build up
  for (let i = Math.ceil(from / step - 1e-9); i <= last; i++) out.push(Number((i * step).toPrecision(12)));
  return out;
}

export function tickText(value: number, step: number): string {
  const digits = Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
  const text = value.toFixed(digits);
  return text.replace("-", "\u2212");
}

/** Axis from zero to the first round tick at or above `max`, with at most `count` steps. */
export function zeroAxis(max: number, count: number): { top: number; step: number } {
  const step = niceStep(Math.max(max, 1e-6) / count);
  return { step, top: Math.max(1, Math.ceil(max / step - 1e-9)) * step };
}

// --- thinning ---

/**
 * Indices of about `target` samples spread evenly in time. Always keeps the first, the peak before the landing,
 * the landing, the last and every low point between two hops, so no corner is cut.
 */
export function thin(samples: readonly Sample[], landIndex: number, target = 300): number[] {
  const last = samples.length - 1;
  const keep = new Set<number>([0, last, Math.min(landIndex, last)]);
  const stride = Math.max(1, Math.ceil(last / target));
  for (let i = 0; i < last; i += stride) keep.add(i);
  let apex = 0;
  for (let i = 1; i <= last; i++) {
    const z = samples[i]!.z;
    if (i <= landIndex && z > samples[apex]!.z) apex = i;
    if (i > landIndex && i < last && z < samples[i - 1]!.z && z < samples[i + 1]!.z) keep.add(i);
  }
  keep.add(apex);
  return [...keep].sort((a, b) => a - b);
}

// --- lines that can be drawn up to a moment ---

export interface Line {
  t: number[];
  pts: Pt[];
  d: string;
  /** length of `d` up to and including each point */
  cut: number[];
}

const px = (v: number) => String(Math.round(v * 10) / 10);

export function makeLine(t: number[], pts: Pt[]): Line {
  let d = "";
  const cut = pts.map(([x, y], i) => {
    d += `${i === 0 ? "M" : "L"}${px(x)} ${px(y)}`;
    return d.length;
  });
  return { t, pts, d, cut };
}

/** Last point at or before `t`, and where the disc is at `t`. Holds still outside the line. */
function locate(line: Line, t: number): { i: number; at: Pt } {
  const n = line.t.length - 1;
  if (n < 0 || t <= line.t[0]!) return { i: 0, at: line.pts[0]! };
  if (t >= line.t[n]!) return { i: n, at: line.pts[n]! };
  let lo = 0;
  let hi = n;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (line.t[mid]! <= t) lo = mid;
    else hi = mid;
  }
  const f = (t - line.t[lo]!) / (line.t[hi]! - line.t[lo]! || 1);
  const [ax, ay] = line.pts[lo]!;
  const [bx, by] = line.pts[hi]!;
  return { i: lo, at: [ax + f * (bx - ax), ay + f * (by - ay)] };
}

export const pointAt = (line: Line, t: number): Pt => locate(line, t).at;

/** Path text for the part of the line up to `t`. Empty before the line starts. */
export function pathUntil(line: Line, t: number): string {
  if (line.pts.length === 0 || t <= line.t[0]!) return "";
  if (t >= line.t[line.t.length - 1]!) return line.d;
  const { i, at } = locate(line, t);
  return `${line.d.slice(0, line.cut[i])}L${px(at[0])} ${px(at[1])}`;
}

// --- scales ---

/** Extent of all shown flights, metres. The tee is always inside. */
export interface Extent {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  /** lowest point, 0 or less */
  z0: number;
  z1: number;
}

export function extentOf(flights: readonly { samples: readonly Pick<Sample, "x" | "y" | "z">[] }[]): Extent {
  const e: Extent = { x0: 0, x1: 0, y0: 0, y1: 0, z0: 0, z1: 0 };
  for (const f of flights)
    for (const s of f.samples) {
      e.x0 = Math.min(e.x0, s.x);
      e.x1 = Math.max(e.x1, s.x);
      e.y0 = Math.min(e.y0, s.y);
      e.y1 = Math.max(e.y1, s.y);
      e.z0 = Math.min(e.z0, s.z);
      e.z1 = Math.max(e.z1, s.z);
    }
  return e;
}

/** Turns metres into pixels: `[ox + x * sx, oy - v * sv]`, where v is sideways or up. */
export interface Scale {
  ox: number;
  oy: number;
  sx: number;
  sv: number;
}
export const toPx = (s: Scale, x: number, v: number): Pt => [s.ox + x * s.sx, s.oy - v * s.sv];

/**
 * The pictures cover 100, 150, 200 m and so on. A picture that zooms to fit every flight draws them all equally
 * long. With steps, a longer throw is a longer line, and the scale only jumps when a flight leaves the picture.
 */
const RANGE_M = 50;
const HEIGHTS_M = [10, 15, 20, 30, 45, 60, 90, 130];
/** next whole multiple of `by`, at least `least` */
const upTo = (v: number, by: number, least = 0) => Math.max(least, Math.ceil(v / by - 1e-9) * by);
const rangeOf = (e: Extent) => ({
  behind: upTo(-e.x0, RANGE_M / 2),
  ahead: upTo(e.x1, RANGE_M, 2 * RANGE_M),
});

/** A true map: one scale for both directions, the tee line across the middle, left side of the thrower up. */
export function mapScale(e: Extent, box: Box, pad: { x0: number; x1: number; y: number }): Scale {
  const w = Math.max(1, box.right - box.left - pad.x0 - pad.x1);
  const h = Math.max(1, box.bottom - box.top - 2 * pad.y);
  const aside = Math.max(e.y1, -e.y0);
  let { behind, ahead } = rangeOf(e);
  // far to the side of a wide, low picture needs a longer range too
  while ((aside * w) / (behind + ahead) > h / 2) ahead += RANGE_M;
  const s = w / (behind + ahead);
  return { ox: box.left + pad.x0 + behind * s, oy: (box.top + box.bottom) / 2, sx: s, sv: s };
}

const MAX_STRETCH = 5;

/**
 * Side view with level ground on the bottom edge, or the lowest place of a slope. Height is stretched by a whole number, only as much as the
 * highest flight needs to fill about half of the picture, and never more than 5 times.
 */
export function sideScale(
  e: Extent,
  box: Box,
  pad: { x0: number; x1: number; top: number },
): Scale & { stretch: number } {
  const w = Math.max(1, box.right - box.left - pad.x0 - pad.x1);
  const h = Math.max(1, box.bottom - box.top - pad.top);
  const tall = e.z1 - e.z0;
  const z = HEIGHTS_M.find((m) => m >= tall) ?? tall;
  const { behind, ahead } = rangeOf(e);
  const s = Math.min(w / (behind + ahead), h / z);
  const fits = Math.floor(h / (z * s) + 1e-9);
  const wanted = Math.ceil((0.5 * h) / (z * s) - 1e-9);
  const stretch = Math.max(1, Math.min(wanted, fits, MAX_STRETCH));
  return {
    ox: box.left + pad.x0 + behind * s,
    oy: box.bottom + e.z0 * s * stretch,
    sx: s,
    sv: s * stretch,
    stretch,
  };
}

// --- label placement ---

/** Diameter of a number tag plus air. Two tags are never closer than this if there is any room. */
export const TAG_GAP = 22;
const CLEAR = 24;

function every(points: readonly Pt[], max: number): Pt[] {
  const stride = Math.max(1, Math.ceil(points.length / max));
  return points.filter((_, i) => i % stride === 0 || i === points.length - 1);
}
function nearest(p: Pt, others: readonly Pt[]): number {
  let best = Number.POSITIVE_INFINITY;
  for (const [x, y] of others) best = Math.min(best, (p[0] - x) ** 2 + (p[1] - y) ** 2);
  return Math.sqrt(best);
}
const crowding = (p: Pt, taken: readonly Pt[]) => 1000 * Math.max(0, TAG_GAP - nearest(p, taken));

/**
 * One spot on each line for its number: away from the other lines and from the spots already taken,
 * otherwise as close as possible to the share `prefer` of the line.
 */
export function placeOnLines(lines: readonly Pt[][], prefer: number, taken: readonly Pt[] = []): Pt[] {
  const used = [...taken];
  const dense = lines.map((l) => every(l, 120));
  return lines.map((line, own) => {
    const others = dense.flatMap((l, i) => (i === own ? [] : l));
    let best = line[0]!;
    let bestCost = Number.POSITIVE_INFINITY;
    const spots = every(line, 60);
    spots.forEach((p, i) => {
      const share = i / Math.max(1, spots.length - 1);
      if (share < 0.1 && spots.length > 1) return;
      const cost =
        crowding(p, used) + Math.max(0, CLEAR - nearest(p, others)) + 20 * Math.abs(share - prefer);
      if (cost < bestCost) {
        best = p;
        bestCost = cost;
      }
    });
    used.push(best);
    return best;
  });
}

/** One spot beside each point: close, inside the box, off the lines and off the other spots. */
export function placeBeside(points: readonly Pt[], lines: readonly Pt[][], box: Box): Pt[] {
  const used: Pt[] = [];
  const busy = lines.flatMap((l) => every(l, 120));
  return points.map(([x, y], own) => {
    const taken = [...points.filter((_, i) => i !== own), ...used];
    let best: Pt = [x, y];
    let bestCost = Number.POSITIVE_INFINITY;
    for (const radius of [18, 28, 40, 54])
      for (let a = 0; a < 16; a++) {
        const p: Pt = [x + radius * Math.cos((a * Math.PI) / 8), y - radius * Math.sin((a * Math.PI) / 8)];
        const out =
          Math.max(0, box.left + 10 - p[0], p[0] - box.right + 10) +
          Math.max(0, box.top + 10 - p[1], p[1] - box.bottom + 10);
        const cost =
          1000 * out + crowding(p, taken) + 3 * Math.max(0, 15 - nearest(p, busy)) + (radius - 18) * 0.8;
        if (cost < bestCost - 1e-6) {
          best = p;
          bestCost = cost;
        }
      }
    used.push(best);
    return best;
  });
}
