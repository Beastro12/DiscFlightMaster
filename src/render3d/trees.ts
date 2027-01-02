import {
  BufferAttribute,
  Color,
  CustomBlending,
  DoubleSide,
  type Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  MaxEquation,
  Mesh,
  NoColorSpace,
  OneFactor,
  OrthographicCamera,
  Scene,
  ShaderMaterial,
  type Texture,
  Vector2,
  Vector3,
  Vector4,
  type WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import {
  asFir,
  type Flight,
  type GroundInput,
  LEVEL,
  random,
  type Terrain,
  TREE_KINDS,
  type Tree,
  tree,
  woodOf,
} from "../physics";
import { HEIGHT_GLSL } from "../physics/terrain";
import { sampleAt } from "../state/sampling";
import broad from "./assets/broad.webp";
import firA from "./assets/fir-a.webp";
import firB from "./assets/fir-b.webp";
import small from "./assets/small.webp";
import type { Land, Large } from "./environment";
import { HAZE_GLSL, type Pictures, SUN } from "./light";

/**
 * Trees are photographs of detailed models, taken from 16 sides with sun, sky and their own shadows
 * (scripts/pictures). A model has up to four million triangles, its picture sixteen. `gain` brings kinds with dark
 * leaves to the brightness of a lit wood, `outline` is the widest half of the tree from foot to top, so that clear
 * corners are not drawn. Sizes are in TREE_KINDS, in the same order, because a disc can hit what is seen here.
 */
const KINDS = [
  {
    url: firA,
    large: "fir-a-2.ktx2",
    cols: 8,
    gain: 1.85,
    outline: [0.11, 0.141, 0.414, 0.445, 0.458, 0.476, 0.476, 0.418, 0.32],
  },
  {
    url: firB,
    large: "fir-b-2.ktx2",
    cols: 8,
    gain: 1.85,
    outline: [0.128, 0.159, 0.311, 0.445, 0.5, 0.5, 0.5, 0.441, 0.329],
  },
  {
    url: broad,
    large: "broad-2.ktx2",
    cols: 4,
    gain: 2.9,
    outline: [0.264, 0.323, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.303],
  },
  {
    url: small,
    large: "small-2.ktx2",
    cols: 4,
    gain: 1.45,
    outline: [0.036, 0.053, 0.209, 0.327, 0.466, 0.5, 0.5, 0.486, 0.435],
  },
] as const;
const VIEWS = 16;

/** Half the width of the open fairway at this distance from the tee, metres. */
export const fairway = (x: number): number => 13 + 0.1 * Math.max(0, x);

/**
 * Trees along the fairway, close enough to rush past. The front row on each side is evenly spaced: with chance alone
 * there were stretches with nothing to show the speed. Behind it the wood gets denser. Same places on every load.
 */
export function fairwaySpots(): Tree[] {
  const rnd = random(41);
  const out: Tree[] = [];
  const gap = 5;
  for (const side of [-1, 1])
    for (let x = 8; x < 250; x += gap) {
      const at = (from: number, spread: number) => side * (fairway(x) + from + rnd() * spread);
      out.push(tree(rnd, x + rnd() * gap * 0.6, at(0, 6), [3, 4, 1.2, 3]));
      out.push(tree(rnd, x + rnd() * gap, at(11, 9), [4, 4, 2, 1]));
      out.push(tree(rnd, x + rnd() * gap, at(21, 12), [4, 3, 3, 0.5]));
    }
  return out;
}

/** The wood behind the fairway trees and all round the field, thick enough that nothing shows through. */
export function woodSpots(): Tree[] {
  const rnd = random(23);
  const out: Tree[] = [];
  const step = 8.5;
  for (let x = -110; x < 380; x += step)
    for (let y = -130; y < 130; y += step) {
      const [px, py] = [x + rnd() * step, y + rnd() * step];
      // open around the tee and behind it, closed at the far end
      const open = px < 8 ? 19 + 0.4 * Math.max(0, 8 - px) : px < 262 ? fairway(px) + 33 : 0;
      const deep = Math.abs(py) - open;
      // what stands far inside a wood is never seen
      if (deep < 0 || deep > 42 || px > 330 || (px < -70 && deep > 30)) continue;
      out.push(tree(rnd, px, py, [5, 4, 3, 0.3]));
    }
  // Three closed lines behind, mostly low crowns, so that no gap shows bare land to the horizon.
  for (const [long, wide] of [
    [262, 130],
    [292, 162],
    [330, 205],
  ] as const) {
    const count = Math.round((Math.PI * (long + wide)) / 6);
    for (let i = 0; i < count; i++) {
      const [a, far] = [((i + rnd()) / count) * 2 * Math.PI, 0.98 + rnd() * 0.06];
      out.push(tree(rnd, 120 + Math.cos(a) * long * far, Math.sin(a) * wide * far, [2, 3, 5, 3]));
    }
  }
  return out;
}

/** Where a disc can hit the trees only they stand. Behind them, and round the tee, the wood of every other place goes on. */
const outside = (gapM: number) => (t: Tree) => t.x < 8 || t.x > 265 || Math.abs(t.y) > gapM / 2 + 54;

/** An eye and what it looks at: the line between them has to stay open. */
export type Sight = readonly [eye: Vector3, disc: Vector3];

/**
 * The trees that are not in the way: none that a disc would hit or a camera would fly through, and none between an
 * eye and the disc. For trees that are only scenery: a disc must never be seen passing through one.
 */
export function outOfTheWay(
  spots: readonly Tree[],
  flights: readonly Flight[],
  sights: readonly Sight[],
  land?: Terrain,
): Tree[] {
  const path: [number, number][] = [];
  for (const { samples } of flights)
    for (let i = 0; i < samples.length; i += 25) path.push([samples[i]!.x, samples[i]!.y]);
  // most trees of the wood are far from everything that happens: a box around it all saves the long comparison
  const [low, high] = [
    [1e9, 1e9],
    [-1e9, -1e9],
  ] as [[number, number], [number, number]];
  for (const [x, y] of [...path, ...sights.flatMap((s) => s.map((p) => [p.x, p.y] as const))]) {
    low[0] = Math.min(low[0], x);
    low[1] = Math.min(low[1], y);
    high[0] = Math.max(high[0], x);
    high[1] = Math.max(high[1], y);
  }
  const far = (t: Tree) => {
    const room = t.crown + 2.5;
    return t.x < low[0] - room || t.x > high[0] + room || t.y < low[1] - room || t.y > high[1] + room;
  };
  return spots.filter(
    (t) =>
      far(t) ||
      (path.every(([x, y]) => Math.hypot(t.x - x, t.y - y) > t.crown + 2.5) &&
        sights.every(([e, d]) => {
          const [dx, dy] = [d.x - e.x, d.y - e.y];
          const f = Math.min(
            1,
            Math.max(0, ((t.x - e.x) * dx + (t.y - e.y) * dy) / (dx * dx + dy * dy || 1)),
          );
          const above = e.z + f * (d.z - e.z) > t.height + (land?.height(t.x, t.y) ?? 0) + 0.5;
          return above || Math.hypot(e.x + f * dx - t.x, e.y + f * dy - t.y) > t.crown + 0.6;
        })),
  );
}

/**
 * For a look from the side or from above: trees between the eye and a flight are left out, real ones too, as in a
 * drawing that is cut open. Only a tree the disc has hit stays.
 */
export function cutOpen(
  spots: readonly Tree[],
  flights: readonly Flight[],
  sights: readonly Sight[],
  land?: Terrain,
): Tree[] {
  if (!sights.length) return [...spots];
  const hits = flights.flatMap((f) => f.trees.filter((h) => h.part === "trunk").map((h) => sampleAt(f, h.t)));
  const hit = (t: Tree) => hits.some((h) => Math.hypot(t.x - h.x, t.y - h.y) < 1);
  return spots.filter((t) => hit(t) || !outOfSight(t, sights, land));
}
const outOfSight = (t: Tree, sights: readonly Sight[], land?: Terrain) =>
  outOfTheWay([t], [], sights, land).length === 0;

/** Finds the picture of the tree for a view from azimuth `a`. A mirrored tree is mirrored in the plane of the sun, so that its light stays right. */
const VIEW_GLSL = /* glsl */ `
const float SUN_AT = ${Math.atan2(SUN.y, SUN.x).toFixed(5)};
uniform vec2 cells;
float viewOf(float a, float flip) {
  return fract((flip < 0.0 ? 2.0 * SUN_AT - a : a) / 6.2831853) * ${VIEWS}.0;
}
vec2 cell(float view, vec2 at) {
  view = mod(view, ${VIEWS}.0);
  float row = floor(view / cells.x);
  return vec2(view - row * cells.x + at.x, cells.y - 1.0 - row + at.y) / cells;
}`;

const VERTEX = /* glsl */ `
attribute vec4 tree;
attribute vec2 look;
uniform float wide;
/** over the field, m/s, and the time in the flight */
uniform vec3 wind;
${HEIGHT_GLSL}
varying vec2 at;
varying vec3 toTree;
varying float view;
varying float tint;
varying float high;
${VIEW_GLSL}
void main() {
  vec2 d = cameraPosition.xy - tree.xy;
  float a = atan(d.y, d.x);
  view = viewOf(a, look.x);
  at = vec2(look.x < 0.0 ? 1.0 - uv.x : uv.x, uv.y);
  tint = look.y;
  high = tree.z;
  // the card turns with the camera but always stands upright
  vec3 p = vec3(tree.xy + vec2(-sin(a), cos(a)) * (uv.x - 0.5) * wide * tree.z, landAt(tree.xy) + (uv.y - 0.012) * tree.z);
  // the crown leans with the wind and swings once in three to five seconds, as tall firs do. The force grows with the square
  float swing = sin(wind.z * 28.0 / (6.0 + tree.z) + tree.x * 0.13 + tree.y * 0.21);
  p.xy += wind.xy * length(wind.xy) * (0.003 + 0.002 * swing) * uv.y * uv.y * min(1.5, tree.z / 15.0);
  toTree = p - cameraPosition;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

const FRAGMENT = /* glsl */ `
uniform sampler2D map;
uniform vec4 cover;
uniform float gain;
/** how much finer this picture is than the small one */
uniform float fine;
uniform vec3 wind;
/** the disc that is watched, and how near a tree may come to the camera before it gives way: from and to, metres */
uniform vec3 disc;
uniform vec2 near;
varying vec2 at;
varying vec3 toTree;
varying float view;
varying float tint;
varying float high;
${VIEW_GLSL}
${HAZE_GLSL}
void main() {
  float first = floor(view);
  // one picture most of the way, and a short blend to the next
  float f = smoothstep(0.32, 0.68, view - first);
  vec2 inside = clamp(at, 0.004, 0.996);
  // twigs tremble, a few centimetres at most
  float stir = min(1.0, 0.1 * length(wind.xy)) * smoothstep(0.1, 0.4, at.y);
  vec2 leaf = at * vec2(23.0, 31.0) + high;
  inside += stir * 0.0011 * sin(wind.z * vec2(7.0, 9.0) + leaf.yx + 2.0 * sin(leaf));
  // the cell jumps from view to view, the size of a pixel does not
  vec2 dx = dFdx(at) / cells;
  vec2 dy = dFdy(at) / cells;
  vec4 a = vec4(0.0);
  vec4 b = vec4(0.0);
  if (f < 1.0) a = textureGrad(map, cell(first, inside), dx, dy);
  if (f > 0.0) b = textureGrad(map, cell(first + 1.0, inside), dx, dy);
  float alpha = mix(a.a, b.a, f);
  vec3 c = (a.rgb * a.a * (1.0 - f) + b.rgb * b.a * f) / max(alpha, 0.001);
  // small pictures of leaves average to a half clear veil, so they are made denser with distance
  vec2 size = vec2(textureSize(map, 0));
  float lod = max(0.0, 0.5 * log2(max(dot(dx * size, dx * size), dot(dy * size, dy * size))) - log2(fine));
  alpha *= 1.0 + 0.28 * lod;
  alpha = (alpha - 0.45) / max(fwidth(alpha), 0.0001) + 0.5;
  // the foot fades into the grass it stands in
  float foot = (at.y - 0.012) * high;
  alpha = clamp(alpha, 0.0, 1.0) * smoothstep(0.0, 0.32, foot);
  float far = length(toTree);
  // a tree the camera is about to touch gives way
  alpha *= smoothstep(near.x, near.y, far);
  // and one that stands before the disc is opened round it, so that the disc is always in sight
  vec3 toDisc = disc - cameraPosition;
  float away = length(toDisc);
  float along = dot(toTree, toDisc) / away;
  if (along > 0.0 && along < away - 0.5) alpha *= smoothstep(0.6, 1.0, length(toTree * (away / along) - toDisc) / (0.5 + 0.035 * away));
  if (alpha < 0.05) discard;
  // the pictures hold the square root of the light
  vec3 light = gain * c * c * mix(vec3(0.86, 0.92, 0.9), vec3(1.24, 1.13, 0.95), tint);
  light *= mix(vec3(0.5, 0.62, 0.4), vec3(1.0), smoothstep(0.0, 0.7, foot));
  // frost on what faces the light
  light = mix(light, vec3(0.5, 0.55, 0.62), (cover.z + 0.5 * cover.w) * smoothstep(0.02, 0.2, light.g) * (0.25 + 0.4 * at.y));
  gl_FragColor = vec4(develop(light, toTree / far, far), alpha);
  #include <colorspace_fragment>
}`;

/** The same picture lying on the ground, as the sun throws it. Red is lost sun, green lost sky. */
const SHADE_VERTEX = /* glsl */ `
attribute vec4 tree;
attribute vec2 look;
uniform float wide;
varying vec2 at;
varying float view;
varying float flip;
${VIEW_GLSL}
const vec2 AWAY = vec2(${(-SUN.x / Math.hypot(SUN.x, SUN.y)).toFixed(5)}, ${(-SUN.y / Math.hypot(SUN.x, SUN.y)).toFixed(5)});
const float LONG = ${(Math.hypot(SUN.x, SUN.y) / SUN.z).toFixed(5)};
void main() {
  view = floor(viewOf(SUN_AT, 1.0) + 0.5);
  flip = look.x;
  at = uv;
  vec2 across = vec2(-sin(SUN_AT), cos(SUN_AT));
  // a crown is as deep as it is wide, so its shade reaches further than that of a flat card
  vec2 p = tree.xy + across * (uv.x - 0.5) * wide * tree.z + AWAY * uv.y * tree.z * LONG;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 0.0, 1.0);
}`;
const SHADE_FRAGMENT = /* glsl */ `
uniform sampler2D map;
varying vec2 at;
varying float view;
varying float flip;
${VIEW_GLSL}
void main() {
  vec2 inside = vec2(flip < 0.0 ? 1.0 - at.x : at.x, at.y);
  float a = 0.0;
  // light comes through on its way through a deep crown at slightly different places
  for (int i = -1; i <= 1; i++)
    a = max(a, texture2D(map, cell(view + float(i), clamp(inside, 0.01, 0.99))).a * (i == 0 ? 1.0 : 0.85));
  gl_FragColor = vec4(a * 0.94, 0.0, 0.0, 1.0);
}`;
const UNDER_VERTEX = /* glsl */ `
attribute vec4 tree;
varying vec2 at;
varying float crown;
void main() {
  crown = tree.w;
  at = vec2(sign(uv.x - 0.5), uv.y * 2.0 - 1.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(tree.xy + at * tree.w * 1.7, 0.0, 1.0);
}`;
const UNDER_FRAGMENT = /* glsl */ `
varying vec2 at;
varying float crown;
void main() {
  float r = length(at);
  // where the trunk meets the ground it is darkest
  float trunk = 0.92 * (1.0 - smoothstep(0.1, 0.9, r * crown * 1.7));
  gl_FragColor = vec4(0.0, max(trunk, 0.7 * (1.0 - smoothstep(0.1, 1.0, r))), 0.0, 1.0);
}`;

/** What the picture of a tree depends on besides the tree. */
interface View {
  disc: { value: Vector3 };
  near: { value: Vector2 };
  wind: { value: Vector3 };
}
/** Scenery gives way early. Trees that count stay in sight: in a tunnel they pass a few metres from the camera. */
const NEAR = { scenery: [1.5, 5], real: [0.5, 1.6] } as const;

/** One kind of tree: all of its trees are one draw call. */
class Kind {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  readonly shade: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly tree: InstancedBufferAttribute;
  private readonly look: InstancedBufferAttribute;

  constructor(
    kind: (typeof KINDS)[number],
    wide: number,
    map: Texture,
    sky: { value: Texture },
    room: number,
    land: Land,
    view: View,
  ) {
    const g = new InstancedBufferGeometry();
    const { outline } = kind;
    const top = outline.length - 1;
    const uv = outline.flatMap((half, i) => [0.5 - half, i / top, 0.5 + half, i / top]);
    g.setAttribute("position", new BufferAttribute(new Float32Array(outline.length * 6), 3));
    g.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
    g.setIndex(outline.slice(1).flatMap((_, i) => [0, 1, 3, 0, 3, 2].map((k) => k + 2 * i)));
    this.tree = new InstancedBufferAttribute(new Float32Array(room * 4), 4);
    this.look = new InstancedBufferAttribute(new Float32Array(room * 2), 2);
    g.setAttribute("tree", this.tree);
    g.setAttribute("look", this.look);
    const uniforms = {
      map: { value: map },
      sky,
      land: land.land,
      hill: land.hill,
      cover: land.cover,
      wide: { value: wide },
      gain: { value: kind.gain },
      disc: view.disc,
      near: view.near,
      wind: view.wind,
      fine: { value: 1 },
      cells: { value: [kind.cols, VIEWS / kind.cols] },
    };
    this.mesh = new Mesh(
      g,
      new ShaderMaterial({
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        uniforms,
        side: DoubleSide,
        alphaToCoverage: true,
      }),
    );
    this.shade = new Mesh(g, shadeMaterial(SHADE_VERTEX, SHADE_FRAGMENT, uniforms));
    this.mesh.frustumCulled = this.shade.frustumCulled = false;
  }

  /** Puts the large photograph in the place of the small one. */
  sharpen(map: Texture): void {
    const { uniforms } = this.mesh.material; // the shade has the same
    const small = uniforms.map!.value as Texture;
    const [to, from] = [map, small].map((t) => (t.image as { width: number }).width) as [number, number];
    uniforms.fine!.value = to / from;
    uniforms.map!.value = map;
    small.dispose();
  }

  fill(spots: readonly Tree[]): void {
    spots.forEach((s, i) => {
      this.tree.setXYZW(i, s.x, s.y, s.height, s.crown);
      this.look.setXY(i, s.mirrored ? -1 : 1, s.shade);
    });
    this.mesh.geometry.instanceCount = spots.length;
    this.tree.needsUpdate = this.look.needsUpdate = true;
  }
}

const shadeMaterial = (vertexShader: string, fragmentShader: string, uniforms = {}): ShaderMaterial =>
  new ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms,
    side: DoubleSide,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    // where two trees shade the same spot it is not darker than under one
    blending: CustomBlending,
    blendEquation: MaxEquation,
    blendSrc: OneFactor,
    blendDst: OneFactor,
  });

/** The part of the field that the map of shade covers: x from, y from, width, height, metres */
export const SHADE_AREA = new Vector4(-60, -90, 360, 180);

/**
 * All trees of the field, and the shade they throw. As scenery the ones along the fairway make room for the flights shown.
 * Real ones are the trees of the flight itself: they stay where they are.
 */
export class Trees {
  /** map of the shade on the ground, for everything that lies or stands on it */
  readonly shade: WebGLRenderTarget;
  private readonly spots: Tree[];
  private readonly wood: Tree[];
  private open: Tree[] = [];
  private readonly kinds: Kind[];
  private readonly under: Mesh<InstancedBufferGeometry, ShaderMaterial>[];
  private readonly shadeScene = new Scene();
  private readonly above: OrthographicCamera;
  private standing: Tree[] = [];
  private thinned = false;
  private winter = false;
  private real: readonly Tree[] | null = null;
  private gap = 0;
  private readonly view: View = {
    disc: { value: new Vector3() },
    near: { value: new Vector2(...NEAR.scenery) },
    wind: { value: new Vector3() },
  };
  private stale = true;

  constructor(
    root: Group,
    pictures: Pictures,
    sky: { value: Texture },
    private readonly land: Land,
  ) {
    this.spots = fairwaySpots();
    this.wood = woodSpots();
    this.open = this.wood;
    const room = Math.max(this.spots.length, woodOf({ ...LEVEL, gapM: 1 })!.trees.length) + this.wood.length;
    this.kinds = KINDS.map((kind, i) => {
      const map = pictures.load(kind.url, "rgb(0 0 0 / 0)", (t) => {
        t.colorSpace = NoColorSpace;
        t.anisotropy = 1; // the cards always face the camera
      });
      return new Kind(kind, TREE_KINDS[i]!.wide, map, sky, room, land, this.view);
    });
    for (const k of this.kinds) root.add(k.mesh);

    const size = 2048;
    this.shade = new WebGLRenderTarget(size, size / 2, {
      depthBuffer: false,
      generateMipmaps: true,
      minFilter: LinearMipmapLinearFilter,
      magFilter: LinearFilter,
      anisotropy: 8,
    });
    const { x, y, z: w, w: h } = SHADE_AREA;
    this.above = new OrthographicCamera(x, x + w, y + h, y, 0, 2);
    this.above.position.z = 1;
    const underMaterial = shadeMaterial(UNDER_VERTEX, UNDER_FRAGMENT);
    this.under = this.kinds.map((k) => new Mesh(k.mesh.geometry, underMaterial));
    for (const m of this.under) m.frustumCulled = false;
    this.shadeScene.add(...this.kinds.map((k) => k.shade), ...this.under);
  }

  /** Real trees, or null for scenery. */
  setWood(ground: GroundInput): void {
    const real = woodOf(ground)?.trees ?? null;
    if (real === this.real) return;
    this.real = real;
    this.gap = ground.gapM;
    const [from, to] = NEAR[real ? "real" : "scenery"];
    this.view.near.value.set(from, to);
    this.standing = this.open = [];
  }

  /** The disc that has to stay in sight. */
  watch(disc: Vector3): void {
    this.view.disc.value.copy(disc);
  }

  /** The wind over the field, m/s, where it blows to, at this moment of the flight. */
  blow(x: number, y: number, time: number): void {
    this.view.wind.value.set(x, y, time);
  }

  /** The wind as the shaders want it: for everything else that moves with it. */
  get wind(): { value: Vector3 } {
    return this.view.wind;
  }

  /** The large photographs, for when the field stands. */
  get large(): Large[] {
    return this.kinds.map((k, i) => ({ name: KINDS[i]!.large, set: (t) => k.sharpen(t) }));
  }

  /** Fewer trees in the wood. The ones along the fairway stay: they show the speed, and real ones can be hit. */
  thin(on: boolean): void {
    this.thinned = on;
    this.fill();
  }

  /** In winter only firs stand: the pictures of the other trees are in full leaf. */
  setWinter(on: boolean): void {
    if (on === this.winter) return;
    this.winter = on;
    this.fill();
  }

  /** `over` are the looks of a camera that shows all throws from the side or from above. */
  arrange(flights: readonly Flight[], sights: readonly Sight[], over: readonly Sight[] = []): void {
    const same = (a: Tree[], b: Tree[]) => a.length === b.length && a.every((s, i) => s === b[i]);
    const { real } = this;
    const all = [...sights, ...over];
    const now = real
      ? cutOpen(real, flights, over, this.land.shape)
      : outOfTheWay(this.spots, flights, all, this.land.shape);
    // a throw that is aimed far to the side goes into the wood
    const scenery = real ? this.wood.filter(outside(this.gap)) : this.wood;
    const wood = outOfTheWay(scenery, flights, real ? over : all, this.land.shape);
    if (same(now, this.standing) && same(wood, this.open)) return;
    this.standing = now;
    this.open = wood;
    this.fill();
  }

  /** The shade has to be drawn again: pictures have arrived or the graphics memory was lost. */
  invalidate(): void {
    this.stale = true;
  }

  /** Draws the map of shade when the trees have changed. */
  update(renderer: WebGLRenderer): void {
    if (!this.stale) return;
    this.stale = false;
    const [color, alpha] = [renderer.getClearColor(new Color()), renderer.getClearAlpha()];
    renderer.setClearColor(0, 1);
    renderer.setRenderTarget(this.shade);
    renderer.render(this.shadeScene, this.above);
    renderer.setRenderTarget(null);
    renderer.setClearColor(color, alpha);
  }

  dispose(): void {
    this.shade.dispose();
    for (const k of this.kinds) {
      k.shade.material.dispose();
      (k.mesh.material.uniforms.map!.value as Texture).dispose();
    }
    this.under[0]!.material.dispose();
  }

  private fill(): void {
    const wood = this.thinned ? this.open.filter((s) => s.shade < 0.5) : this.open;
    const all = [...this.standing, ...wood];
    // nearest first as seen from the tee, so that hidden trees cost little
    all.sort((a, b) => a.x - b.x);
    const leafless = this.winter ? all.map(asFir) : all;
    for (const [i, k] of this.kinds.entries()) k.fill(leafless.filter((s) => s.kind === i));
    this.stale = true;
  }
}
