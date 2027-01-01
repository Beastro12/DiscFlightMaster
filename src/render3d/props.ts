import {
  CylinderGeometry,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  TorusGeometry,
  Vector3,
} from "three";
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

/**
 * A target of real size, so distances and speeds can be judged. Rim 82 cm above the ground, chains hung about 52 cm
 * higher (PDGA approvals, second-hand).
 */
export function basket(): Group {
  const g = new Group();
  const steel = new MeshStandardMaterial({ color: "#9aa0a0", metalness: 0.85, roughness: 0.42 });
  const band = new MeshStandardMaterial({ color: "#e0b22c", roughness: 0.5, side: 2 });
  const chain = new MeshStandardMaterial({ color: "#c4c9c8", metalness: 0.9, roughness: 0.35 });
  const upright = (
    geometry: CylinderGeometry,
    material: MeshStandardMaterial,
    x: number,
    y: number,
    z: number,
  ) => {
    const m = new Mesh(geometry.rotateX(Math.PI / 2), material);
    m.position.set(x, y, z);
    g.add(m);
    return m;
  };
  upright(new CylinderGeometry(0.03, 0.03, 1.45, 10), steel, 0, 0, 0.725);
  upright(new CylinderGeometry(0.29, 0.29, 0.09, 24, 1, true), band, 0, 0, 1.38);
  for (const [r, z] of [
    [0.33, 0.82],
    [0.33, 0.73],
    [0.33, 0.62],
    [0.18, 0.62],
  ] as const) {
    const ring = new Mesh(new TorusGeometry(r, 0.008, 6, 28), steel);
    ring.position.z = z;
    g.add(ring);
  }
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * 2 * Math.PI;
    upright(new CylinderGeometry(0.005, 0.005, 0.2, 4), steel, 0.33 * Math.cos(a), 0.33 * Math.sin(a), 0.72);
    const link = new Mesh(new CylinderGeometry(0.007, 0.007, 0.56, 4), chain);
    link.position.set(0.17 * Math.cos(a), 0.17 * Math.sin(a), 1.08);
    link.quaternion.setFromUnitVectors(
      new Vector3(0, 1, 0),
      new Vector3(Math.cos(a) * 0.4, Math.sin(a) * 0.4, 1).normalize(),
    );
    g.add(link);
  }
  // its shadow is the same basket pressed flat, drawn once per spot however many parts lie over each other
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

/** Puts the basket on the ground where it stands. */
export function plant(target: Group, land: Terrain): void {
  const { x, y } = target.position;
  target.position.z = land.height(x, y);
  const shadow = target.getObjectByName("shadow")!;
  shadowMatrix(0.015, land.slope(x, y), shadow.matrix);
  shadow.matrixWorldNeedsUpdate = true;
}
