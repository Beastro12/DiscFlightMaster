import { type Body, clearance, collide, type Wall } from "./ground";
import type { GroundInput } from "./types";

/** A tree of the field. */
export interface Tree {
  x: number;
  y: number;
  /** metres */
  height: number;
  /** radius of the crown, metres */
  crown: number;
  kind: number;
  mirrored: boolean;
  /** a number of its own from 0 to 1: its shade of green, and which trees are left out on a slow device */
  shade: number;
}

/**
 * The four kinds of tree, as they are in the pictures of the 3D view (src/render3d/trees.ts). Measured in those
 * pictures, seen from 16 sides, so a disc hits what the eye sees: `wide` is width by height of the picture, `trunk` the
 * thickness of the trunk by the height of the tree, `bare` the share of the height without branches, `half` the half
 * width of the crown by the width of the picture at every eighth of the height, and `dense` how much of the crown is
 * filled with leaves.
 */
export const TREE_KINDS = [
  {
    wide: 0.4,
    from: 15,
    to: 23,
    crown: 0.17,
    trunk: 0.0107,
    bare: 0.33,
    half: [0, 0, 0.2, 0.264, 0.296, 0.365, 0.324, 0.251, 0.1],
    dense: 0.7,
  },
  {
    wide: 0.4444,
    from: 12,
    to: 19,
    crown: 0.19,
    trunk: 0.0159,
    bare: 0.28,
    half: [0, 0, 0.1, 0.189, 0.162, 0.373, 0.323, 0.228, 0.1],
    dense: 0.6,
  },
  {
    wide: 1.2941,
    from: 11,
    to: 17,
    crown: 0.52,
    trunk: 0.0392,
    bare: 0.11,
    half: [0, 0.176, 0.249, 0.397, 0.328, 0.383, 0.385, 0.209, 0.05],
    dense: 0.7,
  },
  {
    wide: 1.2857,
    from: 5,
    to: 8,
    crown: 0.4,
    trunk: 0.0339,
    bare: 0.33,
    half: [0, 0.02, 0.05, 0.122, 0.237, 0.329, 0.319, 0.303, 0.1],
    dense: 0.45,
  },
] as const;

/** Random numbers from 0 to 1 that are the same on every device and every visit. */
export function random(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** One tree here, its kind drawn with these chances. */
export function tree(rnd: () => number, x: number, y: number, chances: readonly number[]): Tree {
  let pick = rnd() * chances.reduce((a, b) => a + b, 0);
  let kind = 0;
  while (kind < TREE_KINDS.length - 1 && pick >= chances[kind]!) pick -= chances[kind++]!;
  const k = TREE_KINDS[kind]!;
  const height = k.from + rnd() * (k.to - k.from);
  return { x, y, height, crown: height * k.crown, kind, mirrored: rnd() < 0.5, shade: rnd() };
}

/** Half the width of the crown at this height above the foot, metres. 0 where there are no leaves. */
export function crownAt({ kind, height }: Tree, z: number): number {
  const k = TREE_KINDS[kind]!;
  const share = z / height;
  if (share <= k.bare || share >= 1) return 0;
  const i = Math.floor(share * 8);
  const f = share * 8 - i;
  return (k.half[i]! + f * (k.half[i + 1]! - k.half[i]!)) * k.wide * height;
}
/** Radius of the trunk at this height, thinner towards the top. */
export const trunkAt = ({ kind, height }: Tree, z: number): number =>
  (TREE_KINDS[kind]!.trunk / 2) * height * Math.max(0.15, 1 - z / height);

/** metres: where the lane begins and ends, and how deep the wood beside it is that a disc can fly into */
const LANE = { from: 12, to: 262, deep: 46 } as const;
/** metres between the trees of the wood: 330 to the hectare, like a grown, thinned forest (INF) */
const APART = 5.5;
/** no tree closer to the basket, metres */
const ROUND_BASKET = 4;
/** Without one to throw at, a basket stands here to show the scale: straight ahead, 400 ft. */
const FOR_SCALE_M = 121.9;
/** Where the basket stands that is seen in the field, in the plane. */
export const basketSpot = ({ basketM, basketSideM }: Pick<GroundInput, "basketM" | "basketSideM">) =>
  basketM > 0 ? ([basketM, -basketSideM] as const) : ([FOR_SCALE_M, 0] as const);

/**
 * A wood with a straight lane through it, `gapM` wide between the trunks. Its edge is firs: bare trunks with the crowns
 * above, so a low throw has the whole lane and a high one has less. Always the same trees for the same lane.
 */
function plantWood(gapM: number, [bx, by]: readonly [number, number], winter: boolean): Tree[] {
  const rnd = random(77);
  const out: Tree[] = [];
  const edge = gapM / 2;
  for (const side of [-1, 1])
    for (let x = LANE.from; x < LANE.to; x += APART) {
      const at = (from: number, spread: number) => side * (edge + from + rnd() * spread);
      // the trunk stands beside the lane, not in it
      const first = tree(rnd, x + rnd() * 4, 0, [3, 4]);
      out.push({ ...first, y: side * (edge + trunkAt(first, 0) + rnd() * 2.5) });
      out.push(tree(rnd, x + rnd() * APART, at(4, 4), [4, 4, 0.6, 0.6]));
    }
  for (let x = LANE.from; x < LANE.to; x += APART)
    for (const side of [-1, 1])
      for (let d = 9; d < LANE.deep; d += APART)
        out.push(tree(rnd, x + rnd() * APART, side * (edge + d + rnd() * APART), [5, 4, 3, 0.3]));
  // in winter only firs stand: the pictures of the other trees are in full leaf
  const kinds = winter ? out.map((t, i) => asFir(t, i)) : out;
  return kinds.filter((t) => Math.hypot(t.x - bx, t.y - by) > ROUND_BASKET + trunkAt(t, 0));
}
/** The same tree as a fir, `i` decides which one. */
export function asFir(t: Tree, i: number): Tree {
  if (t.kind < 2) return t;
  const kind = i % 2;
  return { ...t, kind, crown: t.height * TREE_KINDS[kind]!.crown };
}
export const isWinter = (cover: GroundInput["cover"]): boolean => cover === "snow" || cover === "ice";

/** metres, size of the squares in which a tree is looked up */
const SQUARE = 8;
const keyOf = (i: number, j: number) => i * 4096 + j;

/** The trees a disc can meet, quick to ask for the ones near a place. */
export class Wood {
  private readonly squares = new Map<number, Tree[]>();
  constructor(readonly trees: readonly Tree[]) {
    for (const t of trees) {
      let reach = trunkAt(t, 0) + 0.3;
      for (let i = 1; i < 32; i++) reach = Math.max(reach, crownAt(t, (i / 32) * t.height));
      reach += 0.2;
      for (let i = Math.floor((t.x - reach) / SQUARE); i <= Math.floor((t.x + reach) / SQUARE); i++)
        for (let j = Math.floor((t.y - reach) / SQUARE); j <= Math.floor((t.y + reach) / SQUARE); j++) {
          const key = keyOf(i, j);
          const had = this.squares.get(key);
          if (had) had.push(t);
          else this.squares.set(key, [t]);
        }
    }
  }
  near(x: number, y: number): readonly Tree[] {
    return this.squares.get(keyOf(Math.floor(x / SQUARE), Math.floor(y / SQUARE))) ?? NOTHING;
  }
}
const NOTHING: readonly Tree[] = [];

type Lane = Pick<GroundInput, "gapM" | "basketM" | "basketSideM" | "cover">;
const woods = new Map<string, Wood>();
/** The wood of this place, or null where trees are out of the way. */
export function woodOf(lane: Lane): Wood | null {
  const { gapM, cover } = lane;
  if (gapM <= 0) return null;
  const winter = isWinter(cover);
  const basket = basketSpot(lane);
  const key = `${gapM} ${winter} ${basket.join(" ")}`;
  let wood = woods.get(key);
  if (!wood) {
    // a slider passes many widths, and only the last few are needed again
    if (woods.size > 12) woods.clear();
    wood = new Wood(plantWood(gapM, basket, winter));
    woods.set(key, wood);
  }
  return wood;
}

/**
 * **Estimates.** No measurement of a golf disc against a tree was found. Bark: harder than turf, a plastic rim springs
 * back from it with a third of the speed. Leaves, calculated: about 120 g of leaves per m3 of crown have to be pushed
 * aside, which takes 2 % of the speed per metre. Thin twigs take more: a disc meets one about every 2 m and loses a fifth
 * or so. Together 12 %, and 5 to 22 % is possible, which the ranges show. See docs/CALCULATIONS.md.
 */
export const BARK: Wall = { restitution: 0.35, friction: 0.4, rolling: 0 };
/** share of the speed lost per metre in a crown that is all leaves */
export const LEAVES = 0.12;

type State = Float64Array;
type Turn = (s: State, u: readonly [number, number, number], way: 1 | -1) => void;

/** How a disc at `s`, its centre `above` the ground, stands to this trunk: the way out of it, and the gap in metres. */
export function toTrunk(s: State, t: Tree, above: number, { radius, height }: Body) {
  const [dx, dy] = [s[0]! - t.x, s[1]! - t.y];
  const far = Math.hypot(dx, dy) || 1e-9;
  const u = [dx / far, dy / far, 0] as const;
  // the face of the trunk is flat for a disc this close, so it is the same question as with the ground
  const gap = clearance(far - trunkAt(t, above), s[6]! * u[0] + s[7]! * u[1], radius, height);
  return { u, gap };
}

/** Lets the disc bounce off this trunk when it touches it. True when it was hit. */
export function hitTrunk(s: State, t: Tree, above: number, body: Body, turn: Turn): boolean {
  if (above > t.height || above < 0) return false;
  const { u, gap } = toTrunk(s, t, above, body);
  if (gap > 0) return false;
  turn(s, u, 1);
  const push = collide(s, body, BARK);
  turn(s, u, -1);
  s[0] = s[0]! - gap * u[0];
  s[1] = s[1]! - gap * u[1];
  return push > 0;
}

/** Share of the speed lost per metre here, in the leaves of this tree. 0 outside its crown. */
export function leavesAt(s: State, t: Tree, above: number): number {
  const half = crownAt(t, above);
  return half > 0 && Math.hypot(s[0]! - t.x, s[1]! - t.y) < half ? LEAVES * TREE_KINDS[t.kind]!.dense : 0;
}
