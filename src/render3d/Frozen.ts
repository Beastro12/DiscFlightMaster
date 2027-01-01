import {
  BackSide,
  BufferAttribute,
  Color,
  Group,
  InstancedMesh,
  type Material,
  Matrix4,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type PerspectiveCamera,
  Quaternion,
  Vector3,
} from "three";
import type { Sample } from "../physics";
import { sampleAt } from "../state/sampling";
import type { Run } from "../state/store";
import { type DiscGeometry, plainDisc } from "./disc";
import { ORDER } from "./environment";

/** seconds between two of them */
export const EVERY = 0.5;
/** width in css pixels on a large screen: true to size a disc at 100 m would be one dot */
const WIDE = 36;
/** dark edge, css pixels */
const EDGE = 1.4;
/** the longest flights stay in the air for less than this many half seconds */
const MOST = 48;

interface Seen {
  camera: PerspectiveCamera;
  /** metres per css pixel, one metre away */
  perPixel: number;
  width: number;
  height: number;
  thick: number;
}

/**
 * The disc of the selected throw at every half second, with its true tilt, drawn larger than life. So you see it turn
 * over and fade, not only the curve that comes of it. Where two would cover each other the later one is left out.
 */
export class Frozen {
  private readonly group = new Group();
  private pair: Pair | null = null;
  private of = "";
  private readonly at = new Vector3();
  private readonly seen = new Vector3();
  private readonly normal = new Vector3();
  private readonly turn = new Quaternion();
  private readonly size = new Vector3();
  private readonly matrix = new Matrix4();

  constructor(root: Group) {
    root.add(this.group);
  }

  /** `until` is the moment up to which they stand there. `busy` is where the flying disc is drawn. */
  show(
    run: Run | null,
    until: number,
    shapeOf: (discId: string) => DiscGeometry,
    view: Seen,
    busy?: Vector3,
  ): void {
    if (!run) {
      this.group.visible = false;
      return;
    }
    const { discId } = run.entry;
    const shape = shapeOf(discId);
    const { size } = shape;
    const [mesh, edge] = this.make(`${discId} ${run.style.bright}`, shape, run.style.bright);
    const { camera, perPixel, width, height, thick } = view;
    const wide = WIDE * thick;
    const onScreen = (p: Vector3): [number, number] => {
      this.seen.copy(p).project(camera);
      return this.seen.z > 1
        ? [Number.NaN, Number.NaN]
        : [((this.seen.x + 1) / 2) * width, ((1 - this.seen.y) / 2) * height];
    };
    const { samples, landIndex } = run.flight;
    const lands = samples[landIndex]!.t;
    const flying = busy ? onScreen(busy) : null;
    const near = ([a, b]: [number, number], [x, y]: [number, number]) => Math.hypot(x - a, y - b) < wide;
    const all: { s: Sample; spot: [number, number] }[] = [];
    for (let t = EVERY; t < lands && all.length < MOST; t += EVERY) {
      const s = sampleAt(run.flight, t);
      all.push({ s, spot: onScreen(this.at.set(s.x, s.y, s.z)) });
    }
    const every = stride(
      all.map((a) => a.spot),
      1.35 * wide,
    );
    let last: [number, number] | null = null;
    let n = 0;
    for (let i = every - 1; i < all.length; i += every) {
      const { s, spot } = all[i]!;
      if (s.t > until + 1e-6) break;
      if (!Number.isFinite(spot[0]) || (last && near(last, spot))) continue;
      last = spot;
      this.at.set(s.x, s.y, s.z);
      // the flying one passes: only this one makes room, or the rest would jump to other moments
      if (flying && near(flying, spot)) continue;
      const pixel = perPixel * Math.max(0.5, this.at.distanceTo(camera.position));
      const k = Math.max(1, (wide * pixel) / size.diameterM);
      this.normal.set(s.nx, s.ny, s.nz).normalize();
      this.matrix.compose(this.at, this.turn.setFromUnitVectors(UP, this.normal), this.size.setScalar(k));
      mesh.setMatrixAt(n, this.matrix);
      // a dark edge of the same width all round, also where the disc is seen from the side
      const wider = 1 + (2 * EDGE) / wide;
      const higher = 1 + (2 * EDGE * size.diameterM) / (wide * size.heightM);
      this.size.set(k * wider, k * wider, k * higher);
      edge.setMatrixAt(n++, this.matrix.compose(this.at, this.turn, this.size));
    }
    for (const m of [mesh, edge]) {
      m.count = n;
      m.instanceMatrix.needsUpdate = true;
    }
    this.group.visible = n > 0;
  }

  private make(of: string, { size, shell }: DiscGeometry, color: string): Pair {
    if (this.pair && this.of === of) return this.pair;
    this.clear();
    this.of = of;
    const shape = plainDisc(size);
    // the underside in the shade: which of the two you see is the whole point
    const top = new Color(color).multiplyScalar(0.72);
    const under = new Color(color).multiplyScalar(0.3);
    const normal = shape.getAttribute("normal");
    const shade = new Float32Array(3 * normal.count);
    for (let i = 0; i < normal.count; i++) (normal.getZ(i) > -0.25 ? top : under).toArray(shade, 3 * i);
    shape.setAttribute("color", new BufferAttribute(shade, 3));
    const plastic = new MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.7,
      fog: false,
      transparent: true,
    });
    const dark = new MeshBasicMaterial({ color: "#16241f", side: BackSide, fog: false, transparent: true });
    this.pair = [new InstancedMesh(shape, plastic, MOST), new InstancedMesh(shell, dark, MOST)];
    for (const m of this.pair) {
      m.frustumCulled = false;
      m.renderOrder = ORDER.discs - 1;
    }
    this.group.add(...this.pair);
    return this.pair;
  }

  private clear(): void {
    // the shape of the edge belongs to the field, which uses it for the flying disc as well
    this.pair?.[0].geometry.dispose();
    for (const m of this.pair ?? []) {
      m.removeFromParent();
      (m.material as Material).dispose();
      m.dispose();
    }
    this.pair = null;
  }
  dispose(): void {
    this.clear();
    this.group.removeFromParent();
  }
}
type Pair = readonly [InstancedMesh, InstancedMesh];

/** Every one, or every second where the usual distance between two is less than `room`. Crowded ends thin out on their own. */
function stride(spots: readonly [number, number][], room: number): number {
  const gaps = spots
    .slice(1)
    .map(([x, y], i) => Math.hypot(x - spots[i]![0], y - spots[i]![1]))
    .filter(Number.isFinite)
    .sort((a, b) => a - b);
  return gaps.length === 0 || gaps[Math.floor(gaps.length / 2)]! >= room ? 1 : 2;
}
const UP = new Vector3(0, 0, 1);
