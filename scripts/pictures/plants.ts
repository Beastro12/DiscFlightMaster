import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

/** One card: its size in metres and in pixels, and what stands on it. */
export interface Card {
  wide: number;
  high: number;
  w: number;
  h: number;
  /** model and the names of its plants, how many of them, their size, and how far they stand in depth */
  from: { url: string; mask: string; names: string[]; count: number; size: [number, number]; spread: number }[];
  /** height in metres at which the leaves get all the light: below it they stand in each other's shade */
  open: number;
  /** height at which the mower went over it, or 0 */
  cut: number;
}

const LIGHT = new THREE.Vector3(-0.3, 0.72, 0.62).normalize();

/** The mask of the plant that this part belongs to. */
function maskAbove(part: THREE.Object3D): THREE.Texture {
  for (let o: THREE.Object3D | null = part; o; o = o.parent) if (o.userData.mask) return o.userData.mask;
  throw new Error("a plant without a mask");
}

/** Photographs rows of scanned plants from the side. Colour and mask come out as two pictures. */
async function plants(rows: Card[][], width: number) {
  const loader = new GLTFLoader();
  const masks = new Map<string, THREE.Texture>();
  const maskOf = async (url: string) => {
    const t = masks.get(url) ?? (await new THREE.TextureLoader().loadAsync(url));
    t.flipY = false;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    masks.set(url, t);
    return t;
  };
  const models = new Map<string, Promise<THREE.Group>>();
  const load = (url: string) => {
    if (!models.has(url)) models.set(url, loader.loadAsync(url).then((g) => g.scene));
    return models.get(url)!;
  };
  const height = rows.reduce((sum, row) => sum + row[0]!.h, 0);
  const fine = 3;
  const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  const sheet = document.createElement("canvas");
  [sheet.width, sheet.height] = [width, height];
  const context = sheet.getContext("2d")!;
  const colour = context.createImageData(width, height);
  const mask = context.createImageData(width, height);
  let seed = 7;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };

  let top = 0;
  for (const row of rows) {
    let left = 0;
    for (const card of row) {
      const scene = new THREE.Scene();
      for (const { url, mask: cut, names, count, size, spread } of card.from) {
        const model = await load(url);
        const where = await maskOf(cut);
        for (let i = 0; i < count; i++) {
          const found = model.getObjectByName(names[Math.floor(rnd() * names.length)]!);
          if (!found) throw new Error(`${url}: no plant ${names}`);
          const plant = found.clone();
          const k = size[0] + rnd() * (size[1] - size[0]);
          // nothing reaches over the edge, so the card ends in air and not in a straight cut
          const box = new THREE.Box3().setFromObject(found);
          const reach = (k * Math.max(box.max.x - box.min.x, box.max.z - box.min.z)) / 2;
          const room = Math.max(0, card.wide / 2 - reach * 0.9);
          const at = count === 1 ? 0 : (((i + rnd()) / count) * 2 - 1) * room;
          plant.position.set(at, 0, (rnd() - 0.5) * spread);
          plant.rotation.set(0, rnd() * 2 * Math.PI, 0);
          plant.scale.setScalar(k);
          plant.userData.mask = where;
          scene.add(plant);
        }
      }
      scene.traverse((m) => {
        if (!(m instanceof THREE.Mesh)) return;
        const map = (m.material as THREE.MeshStandardMaterial).map!;
        map.anisotropy = 8;
        m.material = new THREE.ShaderMaterial({
          side: THREE.DoubleSide,
          uniforms: { map: { value: map }, mask: { value: maskAbove(m) }, light: { value: LIGHT }, open: { value: card.open }, cut: { value: card.cut } },
          vertexShader: `varying vec2 u; varying vec3 n; varying float up;
            void main() { u = uv; n = mat3(modelMatrix) * normal; vec4 p = modelMatrix * vec4(position, 1.0); up = p.y;
            gl_Position = projectionMatrix * viewMatrix * p; }`,
          fragmentShader: `uniform sampler2D map; uniform sampler2D mask; uniform vec3 light; uniform float open; uniform float cut; varying vec2 u; varying vec3 n; varying float up;
            void main() {
              vec4 c = texture2D(map, u);
              if (texture2D(mask, u).r < 0.4 || (cut > 0.0 && up > cut * (0.9 + 0.2 * fract(n.x * 43.0 + n.z * 17.0)))) discard;
              float k = dot(normalize(n), light);
              // light falls on a leaf or shines through it
              float lit = 0.5 + 0.5 * abs(k);
              c.rgb *= lit * mix(0.28, 1.0, smoothstep(0.0, open, up)) * (k < 0.0 ? vec3(1.06, 1.1, 0.75) : vec3(1.0));
              gl_FragColor = vec4(c.rgb, 1.0);
            }`,
        });
      });
      const { wide, high, w, h } = card;
      const camera = new THREE.OrthographicCamera(-wide / 2, wide / 2, high, 0, 0, 20);
      // a little from above, as a player sees them
      camera.position.set(0, 2.2, 10);
      camera.lookAt(0, 0, 0);
      const target = new THREE.WebGLRenderTarget(w * fine, h * fine, { type: THREE.FloatType });
      renderer.setRenderTarget(target);
      renderer.setClearColor(0, 0);
      renderer.clear();
      renderer.render(scene, camera);
      const out = new Float32Array(w * h * fine * fine * 4);
      renderer.readRenderTargetPixels(target, 0, 0, w * fine, h * fine, out);
      target.dispose();
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const sum = [0, 0, 0, 0];
          for (let j = 0; j < fine; j++)
            for (let i = 0; i < fine; i++) {
              const from = ((y * fine + j) * w * fine + x * fine + i) * 4;
              for (let c = 0; c < 4; c++) sum[c]! += out[from + c]!;
            }
          const to = ((top + h - 1 - y) * width + left + x) * 4;
          for (let c = 0; c < 3; c++) {
            colour.data[to + c] = 255 * Math.sqrt(Math.min(1, sum[3] ? sum[c]! / sum[3] : 0));
            mask.data[to + c] = (255 * sum[3]!) / (fine * fine);
          }
          colour.data[to + 3] = mask.data[to + 3] = 255;
        }
      left += w;
    }
    top += row[0]!.h;
  }
  const png = (data: ImageData) => {
    context.putImageData(data, 0, 0);
    return sheet.toDataURL("image/png");
  };
  return { colour: png(colour), alpha: png(mask) };
}

Object.assign(window, { plants });
