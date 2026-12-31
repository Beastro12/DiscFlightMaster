import {
  CapsuleGeometry,
  CylinderGeometry,
  Group,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
} from "three";
import type { ThrowInput } from "../physics";

/**
 * A target of real size, so distances and speeds can be judged. Rim 82 cm above the ground, chains hung about 52 cm
 * higher (PDGA approvals, second-hand).
 */
export function basket(): Group {
  const g = new Group();
  const steel = new MeshLambertMaterial({ color: "#8d9494" });
  const band = new MeshLambertMaterial({ color: "#e9c03a" });
  const chain = new MeshLambertMaterial({ color: "#c9cfce" });
  const upright = (
    geometry: CylinderGeometry,
    material: MeshLambertMaterial,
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
  return g;
}

/** Shirt over hips and shoulders, one unit long along y, flat front to back. */
function chestShape(): LatheGeometry {
  const outline = [
    [0, -0.08],
    [0.13, -0.08],
    [0.145, 0],
    [0.14, 0.35],
    [0.17, 0.7],
    [0.185, 0.88],
    [0.13, 0.97],
    [0.05, 1.02],
    [0, 1.02],
  ].map(([x, y]) => new Vector2(x, y));
  return new LatheGeometry(outline, 20).scale(1, 1, 0.66) as LatheGeometry;
}

type P = readonly [number, number, number];
type Pose = Record<
  "hip" | "neck" | "head" | "kneeF" | "footF" | "kneeB" | "footB" | "elbowT" | "handT" | "elbowO" | "handO",
  P
>;
/**
 * A right-handed backhand, x towards the target, y to the left. T is the throwing arm, O the other one, F the front
 * leg, B the back one. The body stands to the right of the line, the arm crosses it.
 */
const RELEASE: Pose = {
  hip: [-0.62, -0.42, 0.9],
  neck: [-0.56, -0.38, 1.42],
  head: [-0.5, -0.34, 1.62],
  kneeF: [-0.42, -0.36, 0.48],
  footF: [-0.38, -0.42, 0.05],
  kneeB: [-0.92, -0.36, 0.5],
  footB: [-1.18, -0.46, 0.1],
  elbowT: [-0.28, -0.2, 1.22],
  handT: [-0.1, -0.02, 1.02],
  elbowO: [-0.78, -0.52, 1.14],
  handO: [-0.86, -0.56, 0.9],
};
const FOLLOW: Pose = {
  hip: [-0.42, -0.42, 0.93],
  neck: [-0.36, -0.44, 1.47],
  head: [-0.3, -0.42, 1.68],
  kneeF: [-0.36, -0.38, 0.49],
  footF: [-0.38, -0.42, 0.05],
  kneeB: [-0.62, -0.36, 0.56],
  footB: [-0.84, -0.22, 0.22],
  elbowT: [-0.38, -0.86, 1.44],
  handT: [-0.62, -1.12, 1.5],
  elbowO: [-0.42, -0.16, 1.2],
  handO: [-0.24, 0.0, 1.0],
};
const WATCH: Pose = {
  ...FOLLOW,
  kneeB: [-0.62, -0.5, 0.5],
  footB: [-0.68, -0.62, 0.05],
  kneeF: [-0.38, -0.36, 0.49],
  elbowT: [-0.42, -0.68, 1.16],
  handT: [-0.34, -0.7, 0.9],
  elbowO: [-0.42, -0.18, 1.16],
  handO: [-0.34, -0.14, 0.9],
};
const SKIN = "#b98a68";
const SHIRT = "#e8e4da";
const SHORTS = "#2b3340";

/** Someone who has just let go of the disc, for scale. The arm swings through, then the person stands and watches. */
export class Thrower {
  readonly group = new Group();
  private readonly parts: [Mesh, keyof Pose | "shoulderT" | "shoulderO", keyof Pose, number][] = [];
  private readonly chest: Mesh;
  private readonly head: Mesh;
  private readonly cap: Mesh;

  constructor(root: Group) {
    const paint = (color: string) => new MeshLambertMaterial({ color });
    const [skin, shirt, shorts, shoe] = [paint(SKIN), paint(SHIRT), paint(SHORTS), paint("#40443f")];
    const limb = (
      from: (typeof this.parts)[number][1],
      to: keyof Pose,
      radius: number,
      material: MeshLambertMaterial,
      share = 1,
    ) => {
      const mesh = new Mesh(new CapsuleGeometry(radius, 1, 6, 12), material);
      this.parts.push([mesh, from, to, share]);
      this.group.add(mesh);
    };
    this.chest = new Mesh(chestShape(), shirt);
    this.group.add(this.chest);
    limb("neck", "head", 0.052, skin, 0.7);
    limb("hip", "kneeF", 0.085, shorts, 0.85);
    limb("hip", "kneeB", 0.085, shorts, 0.85);
    for (const side of ["F", "B"] as const) {
      limb("hip", `knee${side}`, 0.062, skin);
      limb(`knee${side}`, `foot${side}`, 0.046, skin);
    }
    for (const side of ["T", "O"] as const) {
      limb(`shoulder${side}`, `elbow${side}`, 0.056, shirt, 0.6);
      limb(`shoulder${side}`, `elbow${side}`, 0.042, skin);
      limb(`elbow${side}`, `hand${side}`, 0.036, skin);
    }
    this.head = new Mesh(new SphereGeometry(0.105, 18, 14), skin);
    this.cap = new Mesh(new SphereGeometry(0.112, 18, 8, 0, 6.2832, 0, 1.45).rotateX(Math.PI / 2), shorts);
    for (const side of ["F", "B"] as const) {
      const foot = new Mesh(new CapsuleGeometry(0.05, 0.16, 4, 10), shoe);
      foot.name = side;
      foot.rotation.z = side === "F" ? 0.3 : 1.2;
      this.group.add(foot);
    }
    const peak = new Mesh(new CylinderGeometry(0.1, 0.1, 0.014, 18, 1).rotateX(Math.PI / 2), shorts);
    peak.position.set(0, -0.09, 0.02);
    this.cap.add(peak);
    this.group.add(this.head, this.cap);
    root.add(this.group);
  }

  update({ hand, throwType, heightM }: ThrowInput, time: number): void {
    // a forehand and a left hand each stand on the other side of the line
    this.group.scale.y = (hand === "right") === (throwType === "backhand") ? 1 : -1;
    const ease = (from: number, seconds: number) => {
      const f = Math.min(1, Math.max(0, (time - from) / seconds));
      return f * f * (3 - 2 * f);
    };
    const k = ease(0, 0.42);
    const rest = ease(0.8, 1.1);
    const at = (name: keyof Pose): Vector3 => {
      const p = new Vector3(...RELEASE[name])
        .lerp(new Vector3(...FOLLOW[name]), k)
        .lerp(new Vector3(...WATCH[name]), rest);
      if (name === "handT") p.z += (heightM - 1) * (1 - k);
      return p;
    };
    const neck = at("neck");
    // the shoulders turn from side-on to facing the target
    const angle = Math.PI * 0.02 - k * 1.9 + rest * 0.35;
    const shoulder = (sign: number) =>
      neck.clone().add(new Vector3(Math.cos(angle) * 0.17 * sign, Math.sin(angle) * 0.17 * sign, -0.05));
    const joint = (name: keyof Pose | "shoulderT" | "shoulderO") =>
      name === "shoulderT" ? shoulder(1) : name === "shoulderO" ? shoulder(-1) : at(name);
    const up = new Vector3(0, 1, 0);
    for (const [mesh, from, to, share] of this.parts) {
      const a = joint(from);
      const b = a.clone().lerp(joint(to), share);
      const d = b.clone().sub(a);
      const length = Math.max(0.01, d.length());
      mesh.position.copy(a).addScaledVector(d, 0.5);
      mesh.quaternion.setFromUnitVectors(up, d.divideScalar(length));
      mesh.scale.y = length / 1.06;
    }
    this.head.position.copy(at("head"));
    this.cap.position.copy(this.head.position).z += 0.015;
    // chest: from the hip to the shoulders, as wide as they are, turned with them
    const hip = at("hip");
    const spine = neck.clone().sub(hip);
    const wide = shoulder(1).sub(shoulder(-1));
    wide.addScaledVector(spine, -wide.dot(spine) / spine.lengthSq()).normalize();
    this.chest.position.copy(hip);
    this.chest.quaternion.setFromRotationMatrix(
      new Matrix4().makeBasis(
        wide,
        spine.clone().normalize(),
        new Vector3().crossVectors(wide, spine).normalize(),
      ),
    );
    this.chest.scale.set(1, spine.length(), 1);
    this.cap.rotation.z = this.head.rotation.z = angle + Math.PI / 2;
    for (const foot of this.group.children)
      if (foot.name) foot.position.copy(at(foot.name === "F" ? "footF" : "footB"));
  }
}
