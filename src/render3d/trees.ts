import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  type Group,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  Quaternion,
  SRGBColorSpace,
  Vector3,
} from "three";
import type { Flight } from "../physics";
import { makeCanvas, ORDER, random } from "./environment";

/** A place where a tree can stand. */
export interface Spot {
  x: number;
  y: number;
  /** metres */
  height: number;
  /** radius of the crown, metres */
  crown: number;
  turn: number;
  shade: number;
}

/** Half the width of the open fairway at this distance from the tee, metres. */
export const fairway = (x: number): number => 12 + 0.07 * Math.max(0, x);

/**
 * Trees along the fairway, close enough to rush past. Two rows on each side, the front one evenly spaced: with chance
 * alone there were stretches with nothing to show the speed. Same places on every load.
 */
export function fairwaySpots(small: boolean): Spot[] {
  const rnd = random(41);
  const out: Spot[] = [];
  const add = (x: number, y: number) => {
    const height = 8 + rnd() * 7;
    const crown = height * (0.28 + rnd() * 0.1);
    out.push({ x, y, height, crown, turn: rnd() * 6.28, shade: rnd() });
  };
  const gap = small ? 7.5 : 6;
  for (const side of [-1, 1])
    for (let x = 8; x < 250; x += gap) {
      add(x + rnd() * gap * 0.6, side * (fairway(x) + rnd() * 6));
      add(x + rnd() * gap, side * (fairway(x) + 13 + rnd() * 9));
      if (rnd() < 0.7) add(x + rnd() * gap, side * (fairway(x) + 25 + rnd() * 20));
    }
  return out;
}

/** The edge of the field, a closed line of trees behind everything. */
function edgeSpots(small: boolean): Spot[] {
  const rnd = random(23);
  const count = small ? 210 : 330;
  return Array.from({ length: count }, (_, k) => {
    // round the field twice, so that half of them still go all the way round
    const i = k * 2 < count ? k * 2 : ((k * 2) % count) | 1;
    const angle = ((i + rnd() * 0.7) / count) * 2 * Math.PI;
    const out = 1 + rnd() * 0.09;
    const height = 10 + rnd() * 7;
    return {
      x: 120 + Math.cos(angle) * 215 * out,
      y: Math.sin(angle) * 135 * out,
      height,
      crown: height * (0.3 + rnd() * 0.1),
      turn: rnd() * 6.28,
      shade: rnd(),
    };
  });
}

/**
 * The trees that are not in the way: none that a disc would hit or a camera would fly through, and none between an
 * eye and a disc. The simulator has no collisions, so a disc must never be seen passing through a tree.
 */
export function outOfTheWay(
  spots: readonly Spot[],
  flights: readonly Flight[],
  eyes: readonly Vector3[],
): Spot[] {
  const path: [number, number, number][] = [];
  for (const { samples } of flights)
    for (let i = 0; i < samples.length; i += 25) path.push([samples[i]!.x, samples[i]!.y, samples[i]!.z]);
  return spots.filter((t) =>
    path.every(([x, y, z]) => {
      if (Math.hypot(t.x - x, t.y - y) < t.crown + 2.5) return false;
      return eyes.every((e) => {
        const [dx, dy] = [x - e.x, y - e.y];
        const f = Math.min(1, Math.max(0, ((t.x - e.x) * dx + (t.y - e.y) * dy) / (dx * dx + dy * dy || 1)));
        const above = e.z + f * (z - e.z) > t.height + 0.5;
        return above || Math.hypot(e.x + f * dx - t.x, e.y + f * dy - t.y) > t.crown + 0.6;
      });
    }),
  );
}

/** Leaves on a clear background. The lower left corner is plain bark. */
function leafTexture(): CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size, size);
  const rnd = random(5);
  for (let i = 0; i < 420; i++) {
    const a = rnd() * 6.28;
    const r = size * 0.45 * Math.sqrt(rnd());
    const light = 150 + rnd() * 105;
    ctx.save();
    ctx.translate(size / 2 + Math.cos(a) * r, size / 2 + Math.sin(a) * r);
    ctx.rotate(rnd() * 6.28);
    ctx.fillStyle = `rgb(${light} ${light} ${light * 0.86})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, 11 + rnd() * 6, 5 + rnd() * 3, 0, 0, 6.28);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, size - 12, 12, 12);
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/**
 * One tree, one metre high with a crown of radius one: a trunk and cards of leaves around a lumpy crown. Normals point
 * away from the middle of the crown, so it is lit as one round thing.
 */
function treeGeometry(cards: number, seed: number): BufferGeometry {
  const rnd = random(seed);
  const [position, normal, uv, color, index]: number[][] = [[], [], [], [], []] as never;
  const corner = (p: Vector3, n: Vector3, u: number, v: number, c: readonly number[]) => {
    position!.push(p.x, p.y, p.z);
    normal!.push(n.x, n.y, n.z);
    uv!.push(u, v);
    color!.push(...c);
  };
  const quad = () => {
    const i = position!.length / 3 - 4;
    index!.push(i, i + 1, i + 2, i, i + 2, i + 3);
  };
  // trunk: six sides, up into the crown
  const bark = [0.33, 0.26, 0.2];
  for (let k = 0; k < 6; k++) {
    const [a, b] = [(k / 6) * 6.2832, ((k + 1) / 6) * 6.2832];
    for (const [angle, z, r] of [
      [a, 0, 0.085],
      [b, 0, 0.085],
      [b, 0.5, 0.05],
      [a, 0.5, 0.05],
    ] as const) {
      const n = new Vector3(Math.cos(angle), Math.sin(angle), 0);
      corner(new Vector3(n.x * r, n.y * r, z), n, 0.015, 0.015, bark);
    }
    quad();
  }
  const lumps = Array.from({ length: 7 }, (_, i) => {
    const a = i * 2.4 + rnd();
    const r = i === 0 ? 0 : 0.5;
    return { at: new Vector3(Math.cos(a) * r, Math.sin(a) * r, 0.5 + rnd() * 0.3), size: 0.5 + rnd() * 0.12 };
  });
  lumps[0]!.at.z = 0.78;
  const middle = new Vector3(0, 0, 0.55);
  for (let i = 0; i < cards; i++) {
    const lump = lumps[i % lumps.length]!;
    const out = new Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.42).normalize();
    const p = lump.at.clone().add(out.clone().multiply(new Vector3(lump.size, lump.size, 0.2)));
    const taper = 1 - 0.55 * Math.max(0, (p.z - 0.6) / 0.4);
    p.x *= taper;
    p.y *= taper;
    p.z = Math.min(0.97, Math.max(0.24, p.z));
    const n = p
      .clone()
      .sub(middle)
      .multiply(new Vector3(1, 1, 2.6))
      .normalize();
    // dark inside and below, bright on top
    const light = 0.42 + 0.58 * Math.min(1, Math.max(0, (p.z - 0.25) / 0.6)) * (0.8 + 0.2 * rnd());
    const side = new Vector3(rnd() - 0.5, rnd() - 0.5, (rnd() - 0.5) * 0.4).normalize();
    side.z *= 0.28; // a tree is about four times as high as its crown is wide from the middle
    const up = new Vector3().crossVectors(side, new Vector3(rnd() - 0.5, rnd() - 0.5, 0.25)).normalize();
    const s = 0.3 + rnd() * 0.16;
    for (const [u, v] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ] as const) {
      const q = p
        .clone()
        .addScaledVector(side, (u * 2 - 1) * s)
        .add(new Vector3(up.x, up.y, up.z * 0.28).multiplyScalar((v * 2 - 1) * s));
      corner(q, n, 0.05 + u * 0.93, 0.05 + v * 0.93, [light * 0.62, light * 0.8, light * 0.36]);
    }
    quad();
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(position!), 3));
  g.setAttribute("normal", new BufferAttribute(new Float32Array(normal!), 3));
  g.setAttribute("uv", new BufferAttribute(new Float32Array(uv!), 2));
  g.setAttribute("color", new BufferAttribute(new Float32Array(color!), 3));
  g.setIndex(index!);
  return g;
}

function leafMaterial(map: CanvasTexture): MeshLambertMaterial {
  const m = new MeshLambertMaterial({ map, vertexColors: true, alphaTest: 0.42, side: 2 });
  // both sides of a leaf card are lit alike: the crown is one round thing, not a pile of plates
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <normal_fragment_begin>",
      "vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;",
    );
  };
  return m;
}

/** Soft, ragged spot of shade under a tree. */
function shadeTexture(): CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  const rnd = random(9);
  for (let i = 0; i < 90; i++) {
    const a = rnd() * 6.28;
    const r = 40 * Math.sqrt(rnd());
    const [x, y, s] = [64 + Math.cos(a) * r, 64 + Math.sin(a) * r, 8 + rnd() * 12];
    const g = ctx.createRadialGradient(x, y, 0, x, y, s);
    g.addColorStop(0, "rgb(20 40 14 / 0.2)");
    g.addColorStop(1, "rgb(20 40 14 / 0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - s, y - s, 2 * s, 2 * s);
  }
  return new CanvasTexture(canvas);
}

/** All trees of the field. The ones along the fairway make room for the flights shown. */
export class Trees {
  private readonly spots: Spot[];
  private readonly near: InstancedMesh[];
  private readonly shade: InstancedMesh;
  private readonly edge: InstancedMesh;

  constructor(root: Group, small: boolean) {
    const material = leafMaterial(leafTexture());
    this.spots = fairwaySpots(small);
    const shapes = [1, 2, 3].map((seed) => treeGeometry(small ? 80 : 130, seed));
    this.near = shapes.map((g) => new InstancedMesh(g, material, this.spots.length));
    const flat = new PlaneGeometry(2, 2);
    this.shade = new InstancedMesh(
      flat,
      new MeshBasicMaterial({ map: shadeTexture(), transparent: true, depthWrite: false }),
      this.spots.length,
    );
    this.shade.renderOrder = ORDER.groundShadow - 1;
    const edge = edgeSpots(small);
    this.edge = new InstancedMesh(treeGeometry(small ? 34 : 46, 7), material, edge.length);
    fill([this.edge], edge);
    for (const m of [...this.near, this.shade, this.edge]) {
      m.frustumCulled = false;
      root.add(m);
    }
  }

  /** Half the trees at the edge. The ones along the fairway stay: they show the speed. */
  thin(): void {
    this.edge.count = Math.floor(this.edge.count / 2);
  }

  /** The trees along the fairway can be left out, for a look from above or from the side that they would block. */
  showFairway(on: boolean): void {
    for (const m of [...this.near, this.shade]) m.visible = on;
  }

  arrange(flights: readonly Flight[], eyes: readonly Vector3[]): void {
    const spots = outOfTheWay(this.spots, flights, eyes);
    fill(this.near, spots);
    const m = new Matrix4();
    // the sun stands at (-40, -60, 90), so shade falls ahead and to the left
    spots.forEach((s, i) => {
      const reach = s.height * 0.55;
      m.makeRotationZ(0.98).scale(new Vector3(s.crown * 1.5, s.crown * 1.15, 1));
      m.setPosition(s.x + reach * 0.44, s.y + reach * 0.66, 0.015);
      this.shade.setMatrixAt(i, m);
    });
    this.shade.count = spots.length;
    this.shade.instanceMatrix.needsUpdate = true;
  }
}

function fill(meshes: readonly InstancedMesh[], spots: readonly Spot[]): void {
  const counts = meshes.map(() => 0);
  const m = new Matrix4();
  const q = new Quaternion();
  const up = new Vector3(0, 0, 1);
  const color = new Color();
  for (const s of spots) {
    const k = Math.floor(s.shade * 997) % meshes.length;
    q.setFromAxisAngle(up, s.turn);
    m.compose(new Vector3(s.x, s.y, 0), q, new Vector3(s.crown, s.crown, s.height));
    meshes[k]!.setMatrixAt(counts[k]!, m);
    meshes[k]!.setColorAt(
      counts[k]!,
      color.setHSL(0.17 + s.shade * 0.12, 0.3, 0.72 + ((s.shade * 7) % 1) * 0.2),
    );
    counts[k]!++;
  }
  meshes.forEach((mesh, k) => {
    mesh.count = counts[k]!;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });
}
