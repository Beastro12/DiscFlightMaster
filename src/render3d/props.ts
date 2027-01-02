import {
  type BufferGeometry,
  CylinderGeometry,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  Shape,
  ShapeGeometry,
  TorusGeometry,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Terrain } from "../physics";
import { ORDER } from "./environment";
import { SUN } from "./light";

/**
 * Presses everything flat on the ground, in the direction of the sunlight: the shape of a shadow. The ground is the
 * plane through (0, 0, z) that rises by `lean` metres per metre ahead and to the left.
 */
export function shadowMatrix(
  z: number,
  lean: readonly [number, number] = [0, 0],
  into = new Matrix4(),
): Matrix4 {
  const [a, b] = lean;
  const down = SUN.z - a * SUN.x - b * SUN.y;
  const [x, y, h] = [SUN.x / down, SUN.y / down, SUN.z / down];
  return into.set(
    ...[1 + x * a, x * b, -x, x * z],
    ...[y * a, 1 + y * b, -y, y * z],
    ...[h * a, h * b, 1 - h, h * z],
    ...[0, 0, 0, 1],
  );
}

const round = (r: number, z: number, wire: number, around = 48) =>
  new TorusGeometry(r, wire, 8, around).translate(0, 0, z);
const UP = new Vector3(0, 1, 0);
/** a straight wire from one place to another */
function wire(from: Vector3, to: Vector3, r: number): BufferGeometry {
  const way = to.clone().sub(from);
  const turn = new Quaternion().setFromUnitVectors(UP, way.clone().normalize());
  const middle = from.clone().add(to).multiplyScalar(0.5);
  return new CylinderGeometry(r, r, way.length(), 6)
    .applyQuaternion(turn)
    .translate(middle.x, middle.y, middle.z);
}
const at = (a: number, r: number, z: number) => new Vector3(r * Math.cos(a), r * Math.sin(a), z);

/** One chain hanging between two places, link by link: every other link stands across. */
function chain(from: Vector3, to: Vector3, sag: number, links: number): BufferGeometry[] {
  const place = (t: number) =>
    from
      .clone()
      .lerp(to, t)
      .add(new Vector3(0, 0, -4 * sag * t * (1 - t)));
  return Array.from({ length: links }, (_, i) => {
    const [a, b] = [place(i / links), place((i + 1) / links)];
    const way = b.clone().sub(a);
    const long = way.length();
    // the wire of a link is 4 mm thick, and its ends reach through the next ones
    const link = new TorusGeometry(0.0085, 0.0021, 4, 8).scale(1, (long * 0.5 + 0.005) / 0.0106, 1);
    link.rotateY((i % 2) * (Math.PI / 2) + 0.4);
    const turn = new Quaternion().setFromUnitVectors(UP, way.normalize());
    return link.applyQuaternion(turn).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  });
}

/**
 * A target of real size, so distances and speeds can be judged. Rim 82 cm above the ground, chains hung about 52 cm
 * higher (PDGA approvals, second-hand). Two rings of chains run down to the post, as on the baskets of tournaments.
 */
export function basket(): Group {
  const g = new Group();
  const steel = new MeshStandardMaterial({ color: "#b4b9b8", metalness: 0.7, roughness: 0.4 });
  const band = new MeshStandardMaterial({ color: "#e0b22c", roughness: 0.38, side: 2 });
  const bright = new MeshStandardMaterial({ color: "#d3d7d6", metalness: 1, roughness: 0.24 });
  const turns = (n: number, off = 0) => Array.from({ length: n }, (_, i) => ((i + off) / n) * 2 * Math.PI);
  const tube = (r: number, from: number, to: number, open = false) =>
    new CylinderGeometry(r, r, to - from, 32, 1, open).rotateX(Math.PI / 2).translate(0, 0, (from + to) / 2);

  const [rim, floor] = [0.82, 0.62];
  const frame = [
    tube(0.024, 0, 1.46),
    tube(0.055, 0.6, 0.64),
    round(0.33, rim, 0.0075),
    round(0.33, rim - 0.065, 0.003),
    round(0.33, rim - 0.13, 0.003),
    round(0.325, floor, 0.005),
    round(0.22, floor, 0.003),
    round(0.12, floor, 0.003),
    // what the chains hang from, and the ring that holds them at the post
    round(0.265, 1.345, 0.004),
    round(0.15, 1.345, 0.004),
    round(0.05, 0.9, 0.004, 24),
    ...turns(32).map((a) => wire(at(a, 0.33, rim), at(a, 0.325, floor), 0.0024)),
    ...turns(16).map((a) => wire(at(a, 0.05, floor), at(a, 0.325, floor), 0.0028)),
    ...turns(8).map((a) => wire(at(a, 0.02, 1.42), at(a, 0.285, 1.42), 0.004)),
  ];
  const chains = [
    ...turns(14).flatMap((a) => chain(at(a, 0.265, 1.345), at(a, 0.05, 0.9), 0.035, 26)),
    ...turns(10, 0.5).flatMap((a) => chain(at(a, 0.15, 1.345), at(a, 0.045, 0.9), 0.02, 24)),
  ];
  g.add(
    new Mesh(mergeGeometries(frame)!, steel),
    new Mesh(mergeGeometries(chains)!, bright),
    new Mesh(tube(0.29, 1.335, 1.425, true), band),
  );
  for (const part of [...frame, ...chains]) part.dispose();
  return withShadow(g);
}

/** metres from the ground to the top of the post */
export const MANDO_M = 2.4;
/** The mandatory: a wooden post with an arrow to the side on which the disc has to pass. */
export function mando(left: boolean): Group {
  const g = new Group();
  const post = new Mesh(
    new CylinderGeometry(0.06, 0.06, MANDO_M, 10).rotateX(Math.PI / 2),
    new MeshStandardMaterial({ color: "#8a6a45", roughness: 0.9 }),
  );
  post.position.z = MANDO_M / 2;
  // a real sign is smaller. This one can still be read from the tee
  const arrow = new Shape();
  arrow.moveTo(0.75, 0);
  for (const [x, y] of [
    [0.3, 0.38],
    [0.3, 0.16],
    [-0.6, 0.16],
    [-0.6, -0.16],
    [0.3, -0.16],
    [0.3, -0.38],
  ] as const)
    arrow.lineTo(x, y);
  arrow.closePath();
  const sign = new Mesh(
    new ShapeGeometry(arrow),
    new MeshStandardMaterial({ color: "#e0b22c", roughness: 0.5, side: 2 }),
  );
  // upright, across the line from the tee
  const side = left ? 1 : -1;
  sign.setRotationFromMatrix(
    new Matrix4().makeBasis(new Vector3(0, side, 0), new Vector3(0, 0, 1), new Vector3(side, 0, 0)),
  );
  sign.position.set(-0.07, 0, MANDO_M - 0.45);
  g.add(post, sign);
  return withShadow(g);
}

/** The shadow is the same thing pressed flat, drawn once per spot however many parts lie over each other. */
function withShadow(g: Group): Group {
  const shadow = new Group();
  const dark = new MeshBasicMaterial({ color: "#0c1407", transparent: true, opacity: 0.55, depthFunc: 2 });
  for (const part of [...g.children] as Mesh[]) {
    part.updateMatrix();
    const flat = new Mesh(part.geometry, dark);
    flat.matrix.copy(part.matrix);
    flat.matrixAutoUpdate = false;
    flat.renderOrder = ORDER.groundShadow;
    shadow.add(flat);
  }
  shadow.name = "shadow";
  shadowMatrix(0.015, [0, 0], shadow.matrix);
  shadow.matrixAutoUpdate = false;
  g.add(shadow);
  return g;
}

/** Puts something on the ground where it stands. */
export function plant(target: Group, land: Terrain): void {
  const { x, y } = target.position;
  target.position.z = land.height(x, y);
  const shadow = target.getObjectByName("shadow")!;
  shadowMatrix(0.015, land.slope(x, y), shadow.matrix);
  shadow.matrixWorldNeedsUpdate = true;
}
