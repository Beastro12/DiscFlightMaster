import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  DoubleSide,
  EquirectangularReflectionMapping,
  type Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  NoColorSpace,
  RepeatWrapping,
  ShaderMaterial,
  SRGBColorSpace,
  type Texture,
  Vector3,
  Vector4,
} from "three";
import { type Cover, type GroundInput, type Terrain, terrain } from "../physics";
import { HEIGHT_GLSL, hillLong, LEVEL } from "../physics/terrain";
import fairwayUrl from "./assets/fairway.webp";
import floorUrl from "./assets/floor.webp";
import plantsUrl from "./assets/plants.webp";
import roughUrl from "./assets/rough.webp";
import { HAZE_GLSL, makeCanvas, type Pictures, random, SKY_LIGHT, SKY_URL, SUN, SUN_LIGHT } from "./light";

/** The colour of the sky just above the horizon, straight ahead */
export const HAZE = "#b6c1c9";

/** Drawing order. The ground writes no depth, so everything painted on it is layered by these numbers. */
export const ORDER = {
  sky: -30,
  ground: -20,
  plants: -19,
  /** the hills once more, when the plants have left no depth */
  hills: -15,
  marks: -10,
  groundShadow: -5,
  labels: 0,
  paths: 10,
  badges: 80,
  discs: 100,
} as const;

/** The lie of the land and what covers it, for every shader that draws something on it. */
export class Land {
  readonly land = { value: new Vector3() };
  /** height, middle and length of the hill */
  readonly hill = { value: new Vector3(0, 0, 1) };
  /** width of the lane between real trees, 0 for the open fairway */
  readonly lane = { value: 0 };
  /** share of long grass, dry earth, loose snow and ice */
  readonly cover = { value: new Vector4() };
  shape = terrain(LEVEL);
  set(ground: GroundInput): void {
    const { uphillPct, sidePct, teeM, hillM, hillAtM, cover } = ground;
    this.land.value.set(uphillPct / 100, sidePct / 100, teeM);
    this.hill.value.set(hillM, hillAtM, hillLong(ground));
    this.lane.value = ground.gapM;
    const on = (c: Cover) => Number(cover === c);
    this.cover.value.set(on("long"), on("hard"), on("snow"), on("ice"));
    this.shape = terrain(ground);
  }
}

/** What the ground shaders share: where the sun gets through, and how the field differs from place to place. */
interface Field {
  land: Land["land"];
  hill: Land["hill"];
  lane: Land["lane"];
  cover: Land["cover"];
  sky: { value: Texture };
  shade: { value: Texture };
  area: { value: Vector4 };
  patches: { value: Texture };
  lawn: { value: Texture };
  rough: { value: Texture };
  /** what lies under trees: moss, twigs and old leaves */
  litter: { value: Texture };
}

/** Loads the photo of the sky. `arrived` gets the picture for the reflections. */
export function skyTexture(pictures: Pictures, arrived: (image: HTMLImageElement) => void): Texture {
  return pictures.load(SKY_URL, "#9fb4c8", (t) => (t.colorSpace = SRGBColorSpace), arrived);
}

/** A large picture that comes later, and where it goes. */
export interface Large {
  name: string;
  set: (t: Texture) => void;
}

/** Returns the sky dome, which has to be moved with the camera, and the large pictures of the ground. */
export function addEnvironment(
  root: Group,
  pictures: Pictures,
  sky: { value: Texture },
  shade: Texture,
  area: Vector4,
  paint: Vector4,
  land: Land,
  wind: { value: Vector3 },
): { sky: Mesh; large: Large[] } {
  const photo = (url: string, plain: string) =>
    pictures.load(url, plain, (t) => {
      t.colorSpace = SRGBColorSpace;
      t.wrapT = RepeatWrapping;
    });
  const field: Field = {
    land: land.land,
    hill: land.hill,
    lane: land.lane,
    cover: land.cover,
    sky,
    shade: { value: shade },
    area: { value: area },
    patches: { value: patchTexture() },
    lawn: { value: photo(fairwayUrl, "rgb(115 149 51)") },
    rough: { value: photo(roughUrl, "rgb(133 149 71)") },
    litter: { value: photo(floorUrl, "rgb(120 122 88)") },
  };
  const plants = { value: pictures.load(plantsUrl, "rgb(0 0 0 / 0)", (t) => (t.colorSpace = NoColorSpace)) };
  addGround(root, field, paint);
  addTeePad(root, field);
  addPlants(root, field, plants, wind, paint);
  const swap = (to: { value: Texture }) => (t: Texture) => {
    t.wrapS = to.value.wrapS;
    t.wrapT = to.value.wrapT;
    t.anisotropy = to.value.anisotropy;
    to.value.dispose();
    to.value = t;
  };
  return {
    sky: addSky(root, sky),
    large: [
      { name: "fairway-2.ktx2", set: swap(field.lawn) },
      { name: "rough-2.ktx2", set: swap(field.rough) },
      { name: "floor-2.ktx2", set: swap(field.litter) },
      { name: "plants-2.ktx2", set: swap(plants) },
      { name: "sky-2.ktx2", set: swap(sky) },
    ],
  };
}

const SKY_VERTEX = /* glsl */ `
varying vec3 toSky;
varying vec2 vUv;
void main() {
  toSky = position;
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const SKY_FRAGMENT = /* glsl */ `
varying vec3 toSky;
varying vec2 vUv;
${HAZE_GLSL}
void main() {
  vec3 d = normalize(toSky);
  vec3 c = texture2D(sky, vec2(vUv.x, clamp(skyAt(d).y, 0.004, 0.99))).rgb;
  // the photo ends 72 degrees up
  c = mix(c, vec3(0.13, 0.2, 0.38), smoothstep(0.85, 1.0, skyAt(d).y));
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;

function addSky(root: Group, sky: { value: Texture }): Mesh {
  const [around, up] = [64, 20];
  const position: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= up; j++)
    for (let i = 0; i <= around; i++) {
      const [u, el] = [i / around, ((-8 + (98 * j) / up) * Math.PI) / 180];
      const az = (0.5 - u) * 2 * Math.PI;
      position.push(
        1500 * Math.cos(el) * Math.cos(az),
        1500 * Math.cos(el) * Math.sin(az),
        1500 * Math.sin(el),
      );
      uv.push(u, 0);
      if (i < around && j < up) {
        const a = j * (around + 1) + i;
        index.push(a, a + 1, a + around + 2, a, a + around + 2, a + around + 1);
      }
    }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(position), 3));
  g.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(index);
  const dome = new Mesh(
    g,
    new ShaderMaterial({
      vertexShader: SKY_VERTEX,
      fragmentShader: SKY_FRAGMENT,
      uniforms: { sky },
      side: DoubleSide,
      depthWrite: false,
    }),
  );
  dome.renderOrder = ORDER.sky;
  dome.frustumCulled = false;
  root.add(dome);
  return dome;
}

/** Panorama for reflections in glossy plastic. Built per direction: here +z is up, three.js panoramas use +y. */
export function reflections(sky?: HTMLImageElement): CanvasTexture {
  const [w, h] = [256, 128];
  let photo: ImageData | undefined;
  if (sky) {
    const [, ctx] = makeCanvas(w, 64);
    ctx.drawImage(sky, 0, 0, w, 64);
    photo = ctx.getImageData(0, 0, w, 64);
  }
  const [canvas, ctx] = makeCanvas(w, h);
  const image = ctx.createImageData(w, h);
  const [plain, grass] = [
    [150, 178, 210],
    [104, 126, 58],
  ] as const;
  const d = new Vector3();
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      // same mapping as three.js: direction (dx, dy, dz) of this pixel
      const lon = (x / w - 0.5) * 2 * Math.PI;
      const lat = (0.5 - (y + 0.5) / h) * Math.PI;
      d.set(Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon));
      const u = Math.floor((0.5 - Math.atan2(d.y, d.x) / (2 * Math.PI)) * w) % w;
      const v = Math.min(63, Math.floor((1 - (Math.asin(Math.max(0, d.z)) * 180) / Math.PI / 72) * 64));
      const from = (Math.max(0, v) * w + u) * 4;
      const i = (y * w + x) * 4;
      for (let j = 0; j < 3; j++)
        image.data[i + j] = d.z > 0 ? (photo?.data[from + j] ?? plain[j]!) : grass[j]! * (1 + 0.35 * d.z);
      image.data[i + 3] = 255;
    }
  ctx.putImageData(image, 0, 0);
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.mapping = EquirectangularReflectionMapping;
  return t;
}

/** Smooth random hills that repeat at the edges, 0 to 255, a different set in each colour. */
function patchTexture(): CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size, size);
  const image = ctx.createImageData(size, size);
  const rnd = random(3);
  const layer = (cells: number) => {
    const grid = Float32Array.from({ length: cells * cells }, () => rnd() * 2 - 1);
    const at = (a: number, b: number) => grid[(b % cells) * cells + (a % cells)]!;
    const ease = (t: number) => t * t * (3 - 2 * t);
    return (px: number, py: number) => {
      const [x, y] = [(px / size) * cells, (py / size) * cells];
      const [i, j] = [Math.floor(x), Math.floor(y)];
      const [f, g] = [ease(x - i), ease(y - j)];
      const low = at(i, j) + f * (at(i + 1, j) - at(i, j));
      const high = at(i, j + 1) + f * (at(i + 1, j + 1) - at(i, j + 1));
      return low + g * (high - low);
    };
  };
  const sets = [0, 1, 2].map(() => [6, 13, 29, 61].map(layer));
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      sets.forEach((set, c) => {
        const v = set.reduce((sum, f, k) => sum + f(x, y) * 0.62 ** k, 0);
        image.data[i + c] = Math.min(255, Math.max(0, 128 + v * 92));
      });
      image.data[i + 3] = 255;
    }
  ctx.putImageData(image, 0, 0);
  const t = new CanvasTexture(canvas);
  t.colorSpace = NoColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = 2;
  return t;
}

const vec3 = (c: { r: number; g: number; b: number }, k = 1) =>
  `vec3(${[c.r, c.g, c.b].map((v) => (v * k).toFixed(4)).join(", ")})`;

/** The field at a place in metres: how much sun and sky it gets, and what grows there. */
const FIELD_GLSL = /* glsl */ `
${HEIGHT_GLSL}
uniform vec4 cover;
/** how squarely the sun meets the slope here, 1 on level ground */
float sunOn(vec2 p) {
  if (land == vec3(0.0) && hill.x == 0.0) return 1.0;
  vec2 lean = vec2(landAt(p + vec2(0.3, 0.0)) - landAt(p - vec2(0.3, 0.0)), landAt(p + vec2(0.0, 0.3)) - landAt(p - vec2(0.0, 0.3))) / 0.6;
  return max(0.0, dot(normalize(vec3(-lean, 1.0)), ${vec3({ r: SUN.x, g: SUN.y, b: SUN.z })}) / ${SUN.z.toFixed(4)});
}
uniform sampler2D shade;
uniform vec4 area;
uniform sampler2D patches;
/** shade from the sun and from the sky. The map ends somewhere, and its last dots would run on as stripes */
vec2 shadeAt(vec2 p) {
  vec2 edge = min(p - area.xy, area.xy + area.zw - p);
  return texture2D(shade, (p - area.xy) / area.zw).rg * smoothstep(0.0, 12.0, min(edge.x, edge.y));
}
/** light that falls on the ground */
vec3 lightAt(vec2 p) {
  vec2 s = shadeAt(p);
  return ${vec3(SUN_LIGHT, SUN.z)} * (1.0 - s.r) * sunOn(p) + ${vec3(SKY_LIGHT)} * (1.0 - s.g);
}
/** 0 on the mown fairway, 1 in the rough */
uniform float lane;
float roughAt(vec2 p, vec3 far) {
  float wide = 10.5 + 0.1 * max(0.0, p.x) + 4.0 * smoothstep(6.0, -6.0, p.x);
  float waves = 9.0;
  if (lane > 0.0) {
    // between real trees the grass is as wide as the lane, and wider round the tee
    float into = smoothstep(2.0, 16.0, p.x);
    wide = mix(wide, 0.5 * lane, into);
    waves = mix(waves, min(9.0, 0.35 * lane), into);
  }
  float edge = abs(p.y) - wide + (far.r - 0.5) * waves;
  return max(cover.x, max(smoothstep(-0.6, 1.6, edge), smoothstep(238.0, 244.0, p.x + far.g * 8.0)));
}
/** dry earth or snow in place of the grass. Bits of grass come through where there was much of it. */
vec3 covered(vec3 c, vec2 p, vec3 far, vec3 near, float rough) {
  if (cover.y + cover.z + cover.w == 0.0) return c;
  float grain = dot(c, vec3(1.3, 2.4, 1.0));
  vec3 earth = mix(vec3(0.34, 0.235, 0.14), vec3(0.47, 0.36, 0.235), far.g) * (0.5 + 1.1 * grain) * (0.8 + 0.4 * near.g);
  c = mix(c, earth, cover.y * smoothstep(1.25, 0.75, rough * 0.75 + near.r * 0.6));
  float drift = 0.9 + 0.12 * far.g + 0.08 * near.g + 0.05 * grain;
  c = mix(c, vec3(0.62, 0.66, 0.73) * drift, cover.z * (1.0 - 0.18 * rough * smoothstep(0.55, 0.9, near.r)));
  // trodden: greyer, with icy places
  float icy = smoothstep(0.45, 0.62, far.b * 0.6 + near.g * 0.4);
  c = mix(c, mix(vec3(0.56, 0.6, 0.66), vec3(0.4, 0.5, 0.58), icy) * (0.86 + 0.16 * near.r + 0.08 * grain), cover.w);
  return c;
}
/** 1 on the floor of the wood, where crowns shut out the sky and grass gives up */
float woodAt(vec2 p, vec3 near, float rough) {
  float shut = shadeAt(p).g;
  return rough * (1.0 - cover.x) * smoothstep(0.2, 0.5, shut + 0.3 * (near.r - 0.5));
}
/** colour differences from hand size to room size. They are what the eye uses to see speed. */
vec3 variety(vec3 c, vec2 p, vec3 far, vec3 near, float rough) {
  float dry = smoothstep(0.42, 0.95, far.b * 0.55 + near.r * 0.5);
  c = mix(c, vec3(0.3, 0.255, 0.105) * (0.6 + 1.3 * c.g), dry * mix(0.2, 0.5, rough));
  c *= 0.77 + 0.2 * far.g + 0.34 * near.g;
  c = mix(c, vec3(dot(c, vec3(0.3, 0.6, 0.1))), 0.12);
  // the mower went up and down the fairway, 2.4 m wide
  float lane = sin(p.y * 2.618 + sin(p.x * 0.02) * 0.8);
  c *= 1.0 + 0.05 * smoothstep(-0.25, 0.25, lane) * (1.0 - rough) - 0.025;
  return c;
}`;

const GROUND_VERTEX = /* glsl */ `
varying vec3 off;
uniform float sink;
${HEIGHT_GLSL}
void main() {
  vec2 at = cameraPosition.xy + position.xy;
  float high = landAt(at);
  off = vec3(position.xy, high - cameraPosition.z);
  gl_Position = projectionMatrix * viewMatrix * vec4(at, high - sink, 1.0);
}`;
/** The lines sprayed on the field, for everything that grows there as well. */
const PAINT_GLSL = /* glsl */ `
uniform vec4 paint;
/** how much of this pixel lies on a line of 5 cm, never thinner on screen than it can be seen */
float line(float off, float pixel) {
  float half_ = max(0.025, 0.75 * pixel);
  return clamp((half_ - abs(off)) / max(pixel, 0.0001) + 0.5, 0.0, 1.0);
}
/** distance arcs and centre line, sprayed on the grass */
float painted(vec2 p) {
  float r = length(p);
  float pixel = fwidth(r);
  float ring = floor(r / paint.x + 0.5);
  float a = line(r - ring * paint.x, pixel);
  a *= step(0.5, ring) * step(ring * paint.x, paint.y + 1.0) * step(abs(atan(p.y, p.x)), paint.z);
  // far away the arcs would run together into one white band
  a *= 1.0 - smoothstep(0.12, 0.5, pixel / paint.x);
  float middle = line(p.y, fwidth(p.y)) * step(0.4, p.x) * step(p.x, paint.y);
  return max(a, middle);
}`;
const GROUND_FRAGMENT = /* glsl */ `
/** from the point below the camera, in metres */
varying vec3 off;
uniform sampler2D lawn;
uniform sampler2D rough;
uniform sampler2D litter;
${HAZE_GLSL}
${FIELD_GLSL}
${PAINT_GLSL}
void main() {
  vec2 at = cameraPosition.xy + off.xy;
  vec3 to = off;
  float d = length(to);
  vec3 far = texture2D(patches, at / 97.0).rgb;
  vec3 near = texture2D(patches, at.yx / 17.3 + 0.37).rgb;
  float r = roughAt(at, far);
  // the same photo at two sizes and angles, so that the eye finds no repeat
  vec2 turned = vec2(at.x * 0.82 - at.y * 0.57, at.x * 0.57 + at.y * 0.82) / 6.1;
  vec3 a = texture2D(lawn, at / 2.6).rgb * 0.62 + texture2D(lawn, turned).rgb * 0.38;
  vec3 b = texture2D(rough, at / 2.6).rgb * 0.55 + texture2D(rough, turned).rgb * 0.45;
  vec3 c = variety(mix(a * vec3(1.06, 0.87, 1.5), b * vec3(0.84, 0.8, 0.84), r), at, far, near, r) * 0.62;
  vec3 under = texture2D(litter, turned * 1.9).rgb;
  c = mix(c, under * vec3(0.56, 0.6, 0.5) * (0.75 + 0.4 * near.g), woodAt(at, near, r));
  // towards the sun the light comes through the blades
  c *= 1.0 + 0.3 * pow(max(0.0, dot(to / d, ${vec3({ r: SUN.x, g: SUN.y, b: SUN.z })})), 3.0) * (1.0 - cover.z - cover.w);
  c = covered(c, at, far, near, r);
  // white on grass and earth, blue on snow
  vec3 spray = mix(vec3(0.66, 0.68, 0.62) * (0.8 + 0.6 * a.g), vec3(0.05, 0.2, 0.5), cover.z + cover.w);
  c = mix(c, spray, painted(at) * 0.6);
  gl_FragColor = vec4(develop(c * lightAt(at), to / d, d), 1.0);
  #include <colorspace_fragment>
}`;

/**
 * Ground around the point below the camera, in pieces that are small where they are near. A graphics chip rounds
 * places inside a triangle in proportion to its size. On two triangles of 3 km the grass stood still for a few pictures
 * and then jumped 7 cm, which looked as if the ground shook. On a slope the pieces also have to bend with the land while
 * they move with the camera: with pieces of a quarter of their distance the bank of a raised tee jumped up to 6 pixels,
 * with these it stays under half a pixel.
 */
export function groundPieces(): BufferGeometry {
  const around = 160;
  const points = [0, 0, 0];
  const faces: number[] = [];
  let ring = 0;
  for (let r = 0.5; r <= 2400; r *= 1.08, ring++) {
    for (let i = 0; i < around; i++) {
      const a = (i / around) * 2 * Math.PI;
      points.push(r * Math.cos(a), r * Math.sin(a), 0);
      const next = (i + 1) % around;
      const [c, d] = [1 + ring * around + i, 1 + ring * around + next];
      if (ring === 0) faces.push(0, c, d);
      else faces.push(c - around, c, d, c - around, d, d - around);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(points), 3));
  g.setIndex(faces);
  return g;
}

function addGround(root: Group, field: Field, paint: Vector4): void {
  const pieces = groundPieces();
  const ground = new Mesh(
    pieces,
    new ShaderMaterial({
      vertexShader: GROUND_VERTEX,
      fragmentShader: GROUND_FRAGMENT,
      uniforms: { ...field, paint: { value: paint }, sink: { value: 0 } },
      depthWrite: false,
    }),
  );
  ground.renderOrder = ORDER.ground;
  // it moves with the camera, so it is always in view
  ground.frustumCulled = false;
  // Hills hide what is behind them. The ground itself leaves no depth, or it would cut the lines and shadows lying on
  // it. A copy that is never seen, a little lower, does it instead.
  const hill = new Mesh(
    pieces,
    new ShaderMaterial({
      vertexShader: GROUND_VERTEX,
      fragmentShader: "void main() {}",
      uniforms: { land: field.land, hill: field.hill, sink: { value: 0.35 } },
      colorWrite: false,
    }),
  );
  hill.name = "hill";
  hill.visible = false;
  hill.renderOrder = ORDER.ground - 1;
  hill.frustumCulled = false;
  const again = hill.clone();
  again.renderOrder = ORDER.hills;
  root.add(hill, again, ground);
}

/** Concrete, 3.6 by 1.7 m, its front edge just ahead of the release point. */
const PAD_WIDE = 1.7;
export const PAD = { x: -1.5, long: 3.6, wide: PAD_WIDE, high: 0.05 } as const;
/** What a foot stands on at the tee: the pad, level on a hillside too, and the grass around it. */
export function standing(land: Terrain): (x: number, y: number) => number {
  const top = padTop(land);
  const { x: middle, long, wide } = PAD;
  return (x, y) => {
    const beside = Math.max(Math.abs(x - middle) - long / 2, Math.abs(y) - wide / 2);
    const off = Math.min(1, Math.max(0, beside / 0.15));
    return top + (land.height(x, y) - top) * off;
  };
}
/** Height of the top of the pad. The same is in the shader below. */
export const padTop = (land: Terrain): number => PAD.high + (Math.abs(land.slope(0, 0)[1]) * PAD.wide) / 2;
const PAD_VERTEX = /* glsl */ `
varying vec2 at;
varying vec3 facing;
varying vec3 world;
${HEIGHT_GLSL}
void main() {
  at = position.xy;
  facing = normal;
  world = position;
  // level on a hillside too: built up on the low side, down to the ground all round
  if (position.z > 0.0) world.z += abs(land.y) * ${(PAD_WIDE / 2).toFixed(2)};
  else world.z = landAt(at);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(world, 1.0);
}`;
const PAD_FRAGMENT = /* glsl */ `
varying vec2 at;
varying vec3 facing;
varying vec3 world;
uniform sampler2D rough;
${HAZE_GLSL}
${FIELD_GLSL}
void main() {
  vec3 to = world - cameraPosition;
  float d = length(to);
  float grain = texture2D(rough, at * 1.7).g + texture2D(rough, at.yx * 0.43).g;
  float stain = texture2D(patches, at / 7.0).r;
  float worn = 1.0 - smoothstep(0.1, 0.9, length((at - vec2(-0.6, 0.0)) / vec2(1.6, 0.55)));
  vec3 c = vec3(0.4, 0.385, 0.35) * (0.62 + 0.5 * grain) * (0.72 + 0.45 * stain) * (1.0 - 0.2 * worn);
  // the broom lines across that give the foot a hold
  c *= 0.97 + 0.06 * step(0.5, fract(at.x * 22.0)) * (1.0 - smoothstep(4.0, 14.0, d));
  c = mix(c, vec3(0.5, 0.53, 0.58), (cover.z + 0.6 * cover.w) * smoothstep(0.35, 0.6, stain + 0.5 * length((at - vec2(-0.6, 0.0)) / vec2(1.6, 0.8)) - 0.35));
  vec3 light = lightAt(at);
  if (facing.z < 0.5) light *= 0.35 + 0.5 * max(0.0, dot(facing, ${vec3({ r: SUN.x, g: SUN.y, b: SUN.z })}));
  gl_FragColor = vec4(develop(c * light, to / d, d), 1.0);
  #include <colorspace_fragment>
}`;

function addTeePad(root: Group, field: Field): void {
  const { x, long, wide, high } = PAD;
  const [l, r, b, t] = [x - long / 2, x + long / 2, -wide / 2, wide / 2];
  const position: number[] = [];
  const normal: number[] = [];
  const face = (n: number[], corners: number[][]) => {
    for (const k of [0, 1, 2, 0, 2, 3]) {
      position.push(...corners[k]!);
      normal.push(...n);
    }
  };
  const wall = (n: number[], x0: number, y0: number, x1: number, y1: number) =>
    face(n, [
      [x0, y0, 0],
      [x1, y1, 0],
      [x1, y1, high],
      [x0, y0, high],
    ]);
  face(
    [0, 0, 1],
    [
      [l, b, high],
      [r, b, high],
      [r, t, high],
      [l, t, high],
    ],
  );
  wall([0, -1, 0], l, b, r, b);
  wall([1, 0, 0], r, b, r, t);
  wall([0, 1, 0], r, t, l, t);
  wall([-1, 0, 0], l, t, l, b);
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(position), 3));
  g.setAttribute("normal", new BufferAttribute(new Float32Array(normal), 3));
  root.add(
    new Mesh(
      g,
      new ShaderMaterial({ vertexShader: PAD_VERTEX, fragmentShader: PAD_FRAGMENT, uniforms: { ...field } }),
    ),
  );
}

const PLANT_VERTEX = /* glsl */ `
/** place in the patch, a number by chance, and the way it faces */
attribute vec4 spot;
uniform float tile;
/** rows in the picture: where one begins and ends, and its size in metres */
uniform vec4 row;
uniform vec4 other;
/** over the field, m/s, and the time in the flight */
uniform vec3 wind;
uniform sampler2D lawn;
uniform sampler2D rough;
varying vec2 vUv;
varying vec3 tint;
varying vec3 own;
varying vec3 to;
varying float root;
${FIELD_GLSL}
void main() {
  // one patch that stands ahead of the camera and wraps round, so few plants cover the whole field
  vec2 ahead = -vec2(viewMatrix[0][2], viewMatrix[1][2]);
  vec2 middle = cameraPosition.xy + ahead * tile * 0.42;
  vec2 at = spot.xy + tile * floor((middle - spot.xy) / tile + 0.5);
  vec2 rim = abs(at - middle) / (tile * 0.5);
  // most spots have nothing to show: no need to work out what grows there, nor its light
  vec4 seen = projectionMatrix * viewMatrix * vec4(at, landAt(at), 1.0);
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  if (max(rim.x, rim.y) > 1.0 || abs(seen.x) > seen.w + 1.5 || abs(seen.y) > seen.w + 1.5) return;
  vec3 far = textureLod(patches, at / 97.0, 0.0).rgb;
  vec3 near = textureLod(patches, at.yx / 17.3 + 0.37, 0.0).rgb;
  float r = roughAt(at, far);
  float wood = woodAt(at, near, r);
  float chance = fract(spot.z * 7.31);
  vec4 mine = row;
  #if KIND == 0
    float size = (0.8 + 0.4 * chance) * (1.0 - smoothstep(0.15, 0.6, r));
    size *= 1.0 - cover.y * mix(0.5, 1.0, step(0.35, chance));
    size *= 1.0 - cover.z;
  #elif KIND == 1
    float size = (0.6 + 0.4 * chance + 0.4 * far.b) * smoothstep(0.25, 1.0, r) * (1.0 - 0.75 * wood);
    // taller where it is never cut, little on dry earth, under the snow in winter
    size *= 1.0 + 0.35 * cover.x;
    size *= 1.0 - cover.y * mix(0.35, 1.0, step(0.4, chance));
    size *= 1.0 - cover.z;
  #else
    if (spot.z > 0.55) mine = other;
    float size = (0.7 + 0.7 * chance) * smoothstep(0.3, 0.7, wood) * step(0.42, near.g + 0.2 * chance);
    size *= 1.0 - 0.45 * cover.y - cover.z;
  #endif
  size *= 1.0 - cover.w;
  size *= (1.0 - smoothstep(0.75, 1.0, max(rim.x, rim.y))) * (1.0 - smoothstep(14.0, 28.0, cameraPosition.z - landAt(at)));
  // the tee pad is bare
  if (at.x > -3.5 && at.x < 0.5 && abs(at.y) < 1.0) size = 0.0;
  if (size < 0.02) return;
  // leaning a little, so that there is something to see from above as well
  float lean = (chance - 0.5) * 0.9;
  vec2 along = vec2(cos(spot.w), sin(spot.w));
  vec3 up = vec3(vec2(-along.y, along.x) * sin(lean), cos(lean));
  vec3 p = vec3(at, landAt(at) - 0.004) + (vec3(along, 0.0) * position.x * mine.z + up * position.y * mine.w) * size;
  // blades bend with the wind, and a gust runs over the field
  float force = min(1.0, length(wind.xy) * 0.08);
  float gust = 0.55 + 0.45 * sin(wind.z * 3.1 - dot(at, wind.xy + 0.001) / (length(wind.xy) + 0.01) * 0.9 + 3.0 * near.r);
  p.xy += wind.xy / (length(wind.xy) + 0.01) * force * gust * position.y * position.y * mine.w * size * 0.55;
  vec3 light = lightAt(at);
  // the same colour as the ground below, so that it grows out of the photo
  vec3 c = mix(textureLod(lawn, at / 2.6, 6.0).rgb * vec3(1.06, 0.87, 1.5), textureLod(rough, at / 2.6, 6.0).rgb * vec3(0.84, 0.8, 0.84), r);
  c = variety(c, at, far, near, r) * 0.62;
  c = mix(c, vec3(0.3, 0.24, 0.13), 0.7 * cover.y);
  c *= 1.0 + 0.3 * pow(max(0.0, dot(normalize(p - cameraPosition), ${vec3({ r: SUN.x, g: SUN.y, b: SUN.z })})), 3.0);
  tint = c * light;
  own = light;
  // metres above the ground
  root = position.y * mine.w * size;
  float column = floor(spot.z * 3.999);
  vUv = vec2((column + 0.004 + 0.992 * (position.x + 0.5)) / 4.0, mix(mine.x, mine.y, 0.004 + 0.992 * position.y));
  to = p - cameraPosition;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const PLANT_FRAGMENT = /* glsl */ `
uniform sampler2D map;
/** the average of the grass in the picture */
uniform vec3 mean;
varying vec2 vUv;
varying vec3 tint;
varying vec3 own;
varying vec3 to;
varying float root;
${HAZE_GLSL}
${PAINT_GLSL}
void main() {
  vec4 c = texture2D(map, vUv);
  float a = clamp((c.a - 0.35) / max(fwidth(c.a), 0.001) + 0.5, 0.0, 1.0);
  if (a < 0.1) discard;
  c.rgb *= c.rgb;
  #if KIND == 2
    c.rgb *= own * vec3(1.0, 0.92, 1.0) * 2.0;
  #else
    c.rgb = tint * mix(c.rgb / mean, vec3(dot(c.rgb, vec3(0.3, 0.6, 0.1)) / dot(mean, vec3(0.3, 0.6, 0.1))), 0.35);
    // at the root it is the ground itself
    c.rgb = mix(tint * 0.92, c.rgb * (KIND == 0 ? 0.98 : 1.1), smoothstep(0.0, KIND == 0 ? 0.03 : 0.16, root));
    // the spray is on the blades too
    c.rgb = mix(c.rgb, vec3(0.66, 0.68, 0.62) * own, 0.62 * painted(cameraPosition.xy + to.xy));
  #endif
  float d = length(to);
  gl_FragColor = vec4(develop(c.rgb, to / d, d), a);
  #include <colorspace_fragment>
}`;

/** The rows of `plants.webp`, from `scripts/pictures/plants.mjs`: pixels from the top, metres wide and high. */
const ROWS = {
  mown: [0, 128, 0.3, 0.075],
  long: [128, 512, 0.5, 0.5],
  fern: [640, 256, 1, 0.5],
  low: [896, 256, 0.5, 0.25],
} as const;
const PICTURE_HIGH = 1152;
const rowOf = ([top, high, wide, tall]: readonly [number, number, number, number]) =>
  new Vector4(1 - (top + high) / PICTURE_HIGH, 1 - top / PICTURE_HIGH, wide, tall);
/** the average light of the two rows of grass, printed by `prepare.py` */
const MEAN = { mown: new Vector3(0.062, 0.069, 0.015), long: new Vector3(0.061, 0.07, 0.019) };

/**
 * Photographed plants near the camera: short grass on the fairway, long grass in the rough, ferns and low leaves where
 * crowns shut out the sky. Each stands on a card. They hide each other, and nothing else: a disc, a line and a foot stay
 * in front of them.
 */
function addPlants(
  root: Group,
  field: Field,
  map: { value: Texture },
  wind: { value: Vector3 },
  paint: Vector4,
): void {
  const sets = [
    { row: ROWS.mown, other: ROWS.mown, mean: MEAN.mown, count: 26000, tile: 24 },
    { row: ROWS.long, other: ROWS.long, mean: MEAN.long, count: 44000, tile: 56 },
    { row: ROWS.fern, other: ROWS.low, mean: MEAN.long, count: 6000, tile: 80 },
  ];
  const rnd = random(17);
  sets.forEach(({ row, other, mean, count, tile }, kind) => {
    const g = new InstancedBufferGeometry();
    g.setAttribute(
      "position",
      new BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0]), 3),
    );
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const spots = new Float32Array(count * 4);
    for (let i = 0; i < count; i++)
      spots.set([rnd() * tile, rnd() * tile, rnd(), rnd() * 2 * Math.PI], i * 4);
    g.setAttribute("spot", new InstancedBufferAttribute(spots, 4));
    const plants = new Mesh(
      g,
      new ShaderMaterial({
        defines: { KIND: kind },
        vertexShader: PLANT_VERTEX,
        fragmentShader: PLANT_FRAGMENT,
        uniforms: {
          ...field,
          map,
          wind,
          paint: { value: paint },
          mean: { value: mean },
          row: { value: rowOf(row) },
          other: { value: rowOf(other) },
          tile: { value: tile },
        },
        side: DoubleSide,
        alphaToCoverage: true,
      }),
    );
    plants.renderOrder = ORDER.plants + kind;
    plants.name = "plants";
    plants.frustumCulled = false;
    root.add(plants);
    // like the ground: never in front of a line, a disc or a foot
    if (kind === sets.length - 1) plants.onAfterRender = (renderer) => renderer.clearDepth();
  });
}
