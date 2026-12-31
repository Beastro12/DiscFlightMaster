import {
  BackSide,
  BoxGeometry,
  BufferAttribute,
  CanvasTexture,
  DoubleSide,
  EquirectangularReflectionMapping,
  type Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  RepeatWrapping,
  ShaderMaterial,
  SphereGeometry,
  SRGBColorSpace,
  Vector3,
} from "three";

export const HAZE = "#d6e7ec";
const SKY_TOP = "#5f9fd0";
const SKY_MID = "#a9d0e6";

/** Drawing order. The ground writes no depth, so everything painted on it is layered by these numbers. */
export const ORDER = {
  sky: -30,
  ground: -20,
  tufts: -15,
  marks: -10,
  groundShadow: -5,
  labels: 0,
  paths: 10,
  badges: 80,
  discs: 100,
} as const;

/** Small seeded generator, so the field looks the same on every load and in every exported video. */
export function random(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas is not available");
  return [canvas, ctx];
}

function texture(canvas: HTMLCanvasElement): CanvasTexture {
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** Returns the sky dome. It has to be moved with the camera so the haze stays on the horizon. */
export function addEnvironment(root: Group, small: boolean): Mesh {
  addGround(root, small);
  addTeePad(root);
  addTufts(root, small);
  return addSky(root, small);
}

function addSky(root: Group, small: boolean): Mesh {
  const w = small ? 1024 : 2048;
  const h = w / 2;
  const [canvas, ctx] = makeCanvas(w, h);
  const g = ctx.createLinearGradient(0, 0, 0, h / 2);
  g.addColorStop(0, SKY_TOP);
  g.addColorStop(0.75, SKY_MID);
  g.addColorStop(0.92, "#c0dcea");
  g.addColorStop(0.99, HAZE);
  g.addColorStop(1, HAZE);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // thin, flat fair-weather clouds between 5 and 27 degrees up
  const rnd = random(7);
  for (let c = 0; c < 17; c++) {
    const cx = rnd() * w;
    const cy = h * (0.5 - (5 + rnd() * 22) / 180);
    const length = w * (0.02 + rnd() * 0.05);
    for (let i = 0; i < 26; i++) {
      const x = cx + (rnd() + rnd() - 1) * length;
      const r = w * (0.004 + rnd() * 0.009);
      const y = cy + (rnd() - 0.5) * r * 0.8;
      for (const shift of [-w, 0, w]) {
        const puff = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
        puff.addColorStop(0, "rgb(255 255 255 / 0.2)");
        puff.addColorStop(1, "rgb(255 255 255 / 0)");
        ctx.save();
        ctx.translate(x + shift, y);
        ctx.scale(2.2, 0.5);
        ctx.fillStyle = puff;
        ctx.fillRect(-r, -r, 2 * r, 2 * r);
        ctx.restore();
      }
    }
  }

  const sky = new Mesh(
    new SphereGeometry(1500, 48, 24).rotateX(Math.PI / 2),
    new MeshBasicMaterial({ map: texture(canvas), side: BackSide, fog: false, depthWrite: false }),
  );
  sky.renderOrder = ORDER.sky;
  sky.frustumCulled = false;
  root.add(sky);
  return sky;
}

/** Small panorama for reflections. Built per direction, because here +z is up and three.js panoramas use +y. */
export function reflections(): CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 128);
  const image = ctx.createImageData(256, 128);
  const c = (hex: string) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
  const [high, haze, grass] = [c(SKY_TOP), c("#eef6f8"), c("#5f8040")] as [number[], number[], number[]];
  const sun = new Vector3(-40, -60, 90).normalize();
  const d = new Vector3();
  for (let y = 0; y < 128; y++)
    for (let x = 0; x < 256; x++) {
      // same mapping as three.js: direction (dx, dy, dz) of this pixel
      const lon = (x / 256 - 0.5) * 2 * Math.PI;
      const lat = (0.5 - (y + 0.5) / 128) * Math.PI;
      d.set(Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon));
      const up = d.z;
      const k = Math.min(1, Math.max(0, up) ** 0.55 * 1.15);
      const glow = Math.max(0, d.dot(sun)) ** 60;
      const i = (y * 256 + x) * 4;
      for (let j = 0; j < 3; j++) {
        const base = up > 0 ? haze[j]! + (high[j]! - haze[j]!) * k : grass[j]! * (1 + 0.5 * up);
        image.data[i + j] = Math.min(255, base + 255 * glow);
      }
      image.data[i + 3] = 255;
    }
  ctx.putImageData(image, 0, 0);
  const t = texture(canvas);
  t.mapping = EquirectangularReflectionMapping;
  return t;
}

/** Smooth random hills that repeat at the edges, -1 to 1. `cells` is how many fit in one tile. */
function patches(rnd: () => number, cells: number): (u: number, v: number) => number {
  const grid = Float32Array.from({ length: cells * cells }, () => rnd() * 2 - 1);
  const ease = (t: number) => t * t * (3 - 2 * t);
  return (u, v) => {
    const [x, y] = [u * cells, v * cells];
    const [i, j] = [Math.floor(x), Math.floor(y)];
    const [f, g] = [ease(x - i), ease(y - j)];
    const at = (a: number, b: number) => grid[((b + cells) % cells) * cells + ((a + cells) % cells)]!;
    const low = at(i, j) + f * (at(i + 1, j) - at(i, j));
    const high = at(i, j + 1) + f * (at(i + 1, j + 1) - at(i, j + 1));
    return low + g * (high - low);
  };
}

/**
 * One 32 m tile of a real field, not a lawn: worn and lush spots from hand size to room size. They are what the eye
 * uses to see speed, so the ground must never be one even colour. Mown in squares of 4 m.
 */
function grassTexture(size: number): CanvasTexture {
  const [canvas, ctx] = makeCanvas(size, size);
  const rnd = random(3);
  // the spots are drawn small and stretched, the grain comes on top: sixteen times less work at the start
  const coarse = size / 4;
  const [spots, small] = makeCanvas(coarse, coarse);
  const image = small.createImageData(coarse, coarse);
  const layers = [
    [patches(rnd, 9), 0.34],
    [patches(rnd, 27), 0.34],
    [patches(rnd, 80), 0.3],
    [patches(rnd, 180), 0.3],
  ] as const;
  const worn = patches(rnd, 21);
  const lush = [96, 130, 58];
  const dry = [150, 158, 88];
  const bare = [166, 148, 104];
  for (let y = 0; y < coarse; y++)
    for (let x = 0; x < coarse; x++) {
      const [u, v] = [x / coarse, y / coarse];
      let k = 0.45 + ((Math.floor(u * 8) + Math.floor(v * 8)) % 2 ? 0.07 : -0.07);
      for (const [f, strength] of layers) k += f(u, v) * strength;
      k = Math.min(1, Math.max(0, k));
      const b = Math.min(1, Math.max(0, (worn(u, v) - 0.62) * 2.4)) * 0.6;
      const i = (y * coarse + x) * 4;
      for (let c = 0; c < 3; c++) {
        const grass = lush[c]! + (dry[c]! - lush[c]!) * k;
        image.data[i + c] = grass + (bare[c]! - grass) * b;
      }
      image.data[i + 3] = 255;
    }
  small.putImageData(image, 0, 0);
  ctx.drawImage(spots, 0, 0, size, size);

  const [grain, dots] = makeCanvas(256, 256);
  const noise = dots.createImageData(256, 256);
  for (let i = 0; i < noise.data.length; i += 4) {
    noise.data.fill(rnd() < 0.5 ? 0 : 255, i, i + 3);
    noise.data[i + 3] = rnd() * 34;
  }
  dots.putImageData(noise, 0, 0);
  ctx.fillStyle = ctx.createPattern(grain, "repeat")!;
  ctx.fillRect(0, 0, size, size);
  // tufts: short strokes, so the ground close to the camera does not look like static
  ctx.lineCap = "round";
  ctx.lineWidth = size / 900;
  for (let i = 0; i < size * 14; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const a = rnd() * Math.PI * 2;
    const l = size * (0.002 + rnd() * 0.004);
    ctx.strokeStyle = rnd() < 0.5 ? "rgb(74 112 48 / 0.3)" : "rgb(178 205 122 / 0.28)";
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    ctx.stroke();
  }
  const t = texture(canvas);
  t.wrapS = RepeatWrapping;
  t.wrapT = RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

function addGround(root: Group, small: boolean): void {
  const size = 3072;
  const cells = small ? 96 : 160;
  const map = grassTexture(small ? 1024 : 2048);
  map.repeat.set(size / 32, size / 32);
  const geometry = new PlaneGeometry(size, size, cells, cells);

  // slow light and dark patches hide that the texture repeats
  const position = geometry.getAttribute("position");
  const colors = new Float32Array(position.count * 3);
  const rnd = random(11);
  const waves = Array.from({ length: 7 }, () => ({
    kx: (rnd() - 0.5) * 0.09,
    ky: (rnd() - 0.5) * 0.09,
    p: rnd() * 6.28,
  }));
  for (let i = 0; i < position.count; i++) {
    let v = 0;
    for (const w of waves) v += Math.sin(position.getX(i) * w.kx + position.getY(i) * w.ky + w.p);
    const shade = 0.95 + 0.018 * v;
    colors.set([shade, shade, shade * 0.98], i * 3);
  }
  geometry.setAttribute("color", new BufferAttribute(colors, 3));

  const ground = new Mesh(geometry, new MeshBasicMaterial({ map, vertexColors: true, depthWrite: false }));
  ground.renderOrder = ORDER.ground;
  root.add(ground);
}

function addTeePad(root: Group): void {
  const pad = new Mesh(
    new BoxGeometry(3.6, 1.7, 0.06),
    new MeshLambertMaterial({ color: "#b9bab4", emissive: "#2a2a28" }),
  );
  // the front edge sits just ahead of the release point
  pad.position.set(-1.5, 0, 0.03);
  root.add(pad);
}

const TUFT_VERTEX = /* glsl */ `
attribute vec4 spot;
uniform float tile;
varying vec2 vUv;
varying float vShade;
void main() {
  // one patch of grass that moves along with the camera and wraps round, so few tufts cover the whole field
  vec2 at = spot.xy + tile * floor((cameraPosition.xy - spot.xy) / tile + 0.5);
  float far = length(at - cameraPosition.xy) / (tile * 0.5);
  float size = spot.z * (1.0 - smoothstep(0.55, 0.98, far));
  // the tee pad is bare
  if (at.x > -3.5 && at.x < 0.5 && abs(at.y) < 1.05) size = 0.0;
  vec4 p = modelViewMatrix * vec4(vec3(at, 0.0) + position * size, 1.0);
  vUv = uv;
  vShade = spot.w;
  gl_Position = projectionMatrix * p;
}`;
const TUFT_FRAGMENT = /* glsl */ `
uniform sampler2D map;
varying vec2 vUv;
varying float vShade;
void main() {
  if (texture2D(map, vUv).a < 0.4) discard;
  vec3 low = vec3(0.09, 0.16, 0.035);
  vec3 high = mix(vec3(0.24, 0.37, 0.09), vec3(0.46, 0.47, 0.17), vShade);
  gl_FragColor = vec4(mix(low, high, vUv.y), 1.0);
  #include <colorspace_fragment>
}`;

/** Standing grass near the camera: blades that rush by when the camera is low. */
function addTufts(root: Group, small: boolean): void {
  const [canvas, ctx] = makeCanvas(64, 64);
  const rnd = random(17);
  ctx.strokeStyle = "#fff";
  ctx.lineCap = "round";
  for (let i = 0; i < 15; i++) {
    const x = 8 + rnd() * 48;
    ctx.lineWidth = 2 + rnd() * 2.5;
    ctx.beginPath();
    ctx.moveTo(x, 64);
    ctx.quadraticCurveTo(x, 34, x + (rnd() - 0.5) * 30, 6 + rnd() * 26);
    ctx.stroke();
  }
  const count = small ? 5000 : 14000;
  const tile = small ? 30 : 44;
  const g = new InstancedBufferGeometry();
  const [w, h] = [0.85, 1];
  g.setAttribute(
    "position",
    new BufferAttribute(
      new Float32Array([-w, 0, 0, w, 0, 0, w, 0, h, -w, 0, h, 0, -w, 0, 0, w, 0, 0, w, h, 0, -w, h]),
      3,
    ),
  );
  g.setAttribute(
    "uv",
    new BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1]), 2),
  );
  g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  const spots = new Float32Array(count * 4);
  for (let i = 0; i < count; i++)
    spots.set([rnd() * tile, rnd() * tile, 0.07 + rnd() * 0.09, rnd() ** 2], i * 4);
  g.setAttribute("spot", new InstancedBufferAttribute(spots, 4));
  const tufts = new Mesh(
    g,
    new ShaderMaterial({
      vertexShader: TUFT_VERTEX,
      fragmentShader: TUFT_FRAGMENT,
      uniforms: { map: { value: new CanvasTexture(canvas) }, tile: { value: tile } },
      side: DoubleSide,
      // like the ground: never in front of a line, a disc or a foot
      depthWrite: false,
    }),
  );
  tufts.renderOrder = ORDER.tufts;
  tufts.name = "tufts";
  tufts.frustumCulled = false;
  root.add(tufts);
}
