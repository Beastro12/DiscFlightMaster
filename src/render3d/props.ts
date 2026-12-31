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
import { ORDER } from "./environment";
import { SUN } from "./light";

/** Presses everything flat on the ground at height `z`, in the direction of the sunlight: the shape of a shadow. */
export const shadowMatrix = (z: number): Matrix4 => {
  const [x, y] = [SUN.x / SUN.z, SUN.y / SUN.z];
  return new Matrix4().set(1, 0, -x, x * z, 0, 1, -y, y * z, 0, 0, 0, z, 0, 0, 0, 1);
};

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
  shadow.matrix.copy(shadowMatrix(0.015));
  shadow.matrixAutoUpdate = false;
  g.add(shadow);
  return g;
}
