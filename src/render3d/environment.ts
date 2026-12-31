import {
  BackSide,
  BoxGeometry,
  BufferAttribute,
  CanvasTexture,
  Color,
  EquirectangularReflectionMapping,
  type Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  Quaternion,
  RepeatWrapping,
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
  marks: -10,
  groundShadow: -5,
  labels: 0,
  paths: 10,
  badges: 80,
  discs: 100,
} as const;

/** Small seeded generator, so the field looks the same on every load and in every exported video. */
function random(seed: number): () => number {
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
  addTrees(root, small);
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

/** One 32 m tile: four mowing bands along the flight direction, with grass noise on top. */
function grassTexture(size: number): CanvasTexture {
  const [canvas, ctx] = makeCanvas(size, size);
  const image = ctx.createImageData(size, size);
  const rnd = random(3);
  const light = [134, 171, 92];
  const dark = [120, 158, 82];
  for (let y = 0; y < size; y++) {
    const band = Math.floor((y / size) * 4) % 2 ? light : dark;
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const n = (rnd() - 0.5) * 26;
      image.data[i] = band[0]! + n;
      image.data[i + 1] = band[1]! + n;
      image.data[i + 2] = band[2]! + n * 0.6;
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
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

/** A hazy tree line. Tall at the sides, only a low far hedge straight ahead, where the flight is watched. */
function addTrees(root: Group, small: boolean): void {
  const rnd = random(23);
  const geometry = new IcosahedronGeometry(1, small ? 1 : 2);
  const position = geometry.getAttribute("position");
  const v = new Vector3();
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i);
    // same bump for the same corner, so the faces stay joined
    const bump = 1 + 0.13 * Math.sin(v.x * 7.1 + v.y * 5.3) * Math.cos(v.z * 6.7 + v.x * 3.1);
    position.setXYZ(i, v.x * bump, v.y * bump, v.z * bump);
  }
  geometry.computeVertexNormals();

  const spots: { x: number; y: number; w: number; h: number }[] = [];
  const count = small ? 260 : 420;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * 2 * Math.PI + (rnd() - 0.5) * 0.02;
    const ahead = Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle)));
    const open = ahead < 0.42;
    const grow = Math.min(1, Math.max(0, (ahead - 0.42) / 0.5));
    const radius = open ? 760 + rnd() * 60 : 430 + (1 - grow) * 200 + rnd() * 70;
    const h = open ? 7 + rnd() * 4 : 8 + grow * 7 + rnd() * 5;
    spots.push({
      x: 60 + Math.cos(angle) * radius,
      y: Math.sin(angle) * radius,
      w: h * (0.55 + rnd() * 0.4) * (open ? 1.5 : 1),
      h,
    });
  }
  const trees = new InstancedMesh(geometry, new MeshLambertMaterial({ color: "#ffffff" }), spots.length);
  const m = new Matrix4();
  const q = new Quaternion();
  const up = new Vector3(0, 0, 1);
  const color = new Color();
  spots.forEach((s, i) => {
    q.setFromAxisAngle(up, rnd() * 6.28);
    m.compose(new Vector3(s.x, s.y, s.h * 0.42), q, new Vector3(s.w, s.w, s.h * 0.58));
    trees.setMatrixAt(i, m);
    trees.setColorAt(i, color.setHSL(0.27 + rnd() * 0.06, 0.3 + rnd() * 0.12, 0.24 + rnd() * 0.08));
  });
  trees.frustumCulled = false;
  root.add(trees);
}
