import {
  BufferAttribute,
  BufferGeometry,
  DetachedBindMode,
  DoubleSide,
  Group,
  Bone as Joint,
  Matrix4,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NotEqualStencilFunc,
  ReplaceStencilOp,
  Skeleton,
  SkinnedMesh,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
  Vector3,
} from "three";
import type { Terrain } from "../../physics";
import { ORDER, PAD, padTop } from "../environment";
import { shadowMatrix } from "../props";
import binUrl from "./figure.bin?url";
import picUrl from "./figure.webp";
import type { Bone, Pose } from "./motion";

/** The body, its clothes and its bones, as `scripts/figure` wrote them. */
export interface FigureData {
  bones: Bone[];
  geometry: BufferGeometry;
}

/** Reads the file: a line of JSON with the sizes, then the numbers one after the other. */
export function readFigure(file: ArrayBuffer): FigureData {
  const long = new DataView(file).getUint32(0, true);
  const { verts, tris, bones } = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, long)));
  let at = 4 + long;
  const next = <T>(make: (from: number) => T, bytes: number): T => {
    const part = make(at);
    at += bytes + (-bytes & 3);
    return part;
  };
  const places = next((o) => new Int16Array(file, o, verts * 3), verts * 6);
  const picture = next((o) => new Uint16Array(file, o, verts * 2), verts * 4);
  const normals = next((o) => new Int8Array(file, o, verts * 4), verts * 4);
  const which = next((o) => new Uint8Array(file, o, verts * 4), verts * 4);
  const weights = next((o) => new Uint8Array(file, o, verts * 4), verts * 4);
  const corners = next((o) => new Uint16Array(file, o, tris * 3), tris * 6);
  const geometry = new BufferGeometry();
  const three = (from: ArrayLike<number>, step: number, by: number) => {
    const out = new Float32Array(verts * 3);
    for (let i = 0; i < verts; i++) for (let k = 0; k < 3; k++) out[3 * i + k] = from[step * i + k]! * by;
    return new BufferAttribute(out, 3);
  };
  geometry.setAttribute("position", three(places, 3, 1e-4));
  geometry.setAttribute("normal", three(normals, 4, 1 / 127));
  geometry.setAttribute("uv", new BufferAttribute(picture, 2, true));
  geometry.setAttribute("skinIndex", new BufferAttribute(which, 4));
  geometry.setAttribute("skinWeight", new BufferAttribute(weights, 4, true));
  geometry.setIndex(new BufferAttribute(corners, 1));
  return { bones, geometry };
}

/** the shadow lies this much above the ground, so that the two do not flicker, metres */
const LIFT = 0.015;

/** The thrower as drawn. */
export class Figure {
  /** him and his shadow */
  readonly root = new Group();
  private readonly group = new Group();
  private readonly shadow: SkinnedMesh<BufferGeometry, MeshBasicMaterial>;
  /** the grass beside the pad: slope ahead and to the left, height */
  private readonly grass = { value: new Vector3() };
  private readonly mesh: SkinnedMesh;
  private readonly joints: Joint[];
  private readonly material: MeshStandardMaterial;

  constructor(
    readonly data: FigureData,
    private readonly picture: Texture,
  ) {
    this.material = new MeshStandardMaterial({
      map: picture,
      roughness: 0.78,
      alphaTest: 0.5,
      side: DoubleSide,
    });
    this.joints = data.bones.map(({ name }) => {
      const joint = new Joint();
      joint.name = name;
      joint.matrixAutoUpdate = false;
      return joint;
    });
    // every bone is placed in the world by itself, so none hangs on another
    const undo = data.bones.map(({ at }) => new Matrix4().makeTranslation(-at[0], -at[1], -at[2]));
    this.mesh = new SkinnedMesh(data.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.group.add(this.mesh, ...this.joints);
    const skeleton = new Skeleton(this.joints, undo);
    this.mesh.bind(skeleton, new Matrix4());
    // the same man once more, pressed flat on the grass away from the sun
    const dark = new MeshBasicMaterial({
      color: "#0c1407",
      transparent: true,
      opacity: 0.55,
      side: DoubleSide,
      // every spot gets dark once, also where an arm and the trunk fall on the same one
      stencilWrite: true,
      stencilRef: 1,
      stencilFunc: NotEqualStencilFunc,
      stencilZPass: ReplaceStencilOp,
    });
    dark.onBeforeCompile = (shader) => {
      shader.uniforms.grass = this.grass;
      shader.vertexShader = `uniform vec3 grass;\n${shader.vertexShader.replace(
        "#include <project_vertex>",
        // on the pad it lies on the concrete, beside it on the grass
        `vec4 flat_ = modelMatrix * vec4(transformed, 1.0);
        if (abs(flat_.x - ${PAD.x.toFixed(2)}) > ${(PAD.long / 2).toFixed(2)} || abs(flat_.y) > ${(PAD.wide / 2).toFixed(2)})
          flat_.z = grass.z + dot(grass.xy, flat_.xy);
        vec4 mvPosition = viewMatrix * flat_;
        gl_Position = projectionMatrix * mvPosition;`,
      )}`;
    };
    this.shadow = new SkinnedMesh(data.geometry, dark);
    this.shadow.bindMode = DetachedBindMode;
    this.shadow.bind(skeleton, new Matrix4());
    this.shadow.frustumCulled = false;
    this.shadow.matrixAutoUpdate = false;
    this.shadow.renderOrder = ORDER.groundShadow;
    this.root.add(this.group, this.shadow);
  }

  /** Puts him in the field. */
  set(pose: Pose, mirror: boolean, land: Terrain): void {
    const [a, b] = land.slope(-0.5, 0);
    this.grass.value.set(a, b, land.height(0, 0) + LIFT);
    shadowMatrix(padTop(land) + LIFT, [0, 0], this.shadow.matrix);
    this.shadow.matrixWorldNeedsUpdate = true;
    const one = new Vector3(1, 1, 1);
    this.joints.forEach((joint, i) => void joint.matrix.compose(pose.at[i]!, pose.turn[i]!, one));
    this.group.scale.y = mirror ? -1 : 1;
  }

  dispose(): void {
    this.data.geometry.dispose();
    this.material.dispose();
    this.picture.dispose();
    this.shadow.material.dispose();
    this.mesh.skeleton.dispose();
  }
}

/** Fetches the figure. Nothing waits for it: until it is there, and without it, the disc flies by itself. */
export async function loadFigure(): Promise<Figure> {
  const [file, picture] = await Promise.all([
    fetch(binUrl).then((r) => {
      if (!r.ok) throw new Error(`figure: ${r.status}`);
      return r.arrayBuffer();
    }),
    new TextureLoader().loadAsync(picUrl),
  ]);
  picture.flipY = false;
  picture.colorSpace = SRGBColorSpace;
  picture.anisotropy = 8;
  return new Figure(readFigure(file), picture);
}
