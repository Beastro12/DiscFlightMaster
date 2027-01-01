import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Mesh,
  ShaderMaterial,
  type Vector3,
} from "three";

/** Places for discs that no line may cover, one for each throw */
export const HOLES = 5;

const VERTEX = /* glsl */ `
attribute vec3 tangent3;
attribute float side;
attribute float at;
uniform float now;
uniform float width;
uniform float pixel;
uniform float thin;
uniform float finished;
varying float vSide;
varying float vAge;
varying float vNear;
void main() {
  vec4 p = modelViewMatrix * vec4(position, 1.0);
  vec3 along = (modelViewMatrix * vec4(tangent3, 0.0)).xyz;
  float age = now - at;
  // A ribbon in the air, so it gets narrower with distance like everything else. It starts clear of the disc.
  vec3 across = cross(along, p.xyz);
  float len = length(across);
  float depth = max(-p.z, 0.0);
  float w = max(thin, clamp(0.1 / (pixel * max(depth, 0.1)), 1.3, width)) * smoothstep(0.05, 0.25, age);
  if (len > 1e-6) p.xyz += across / len * side * 0.5 * max(w, 0.0) * pixel * depth;
  vSide = side;
  vAge = age;
  vNear = depth;
  gl_Position = projectionMatrix * p;
}`;

const FRAGMENT = /* glsl */ `
uniform vec3 color;
uniform float strength;
uniform float finished;
uniform float bold;
uniform float clear;
uniform vec3 holes[${HOLES}];
varying float vSide;
varying float vAge;
varying float vNear;
void main() {
  if (vAge < 0.0) discard;
  float fresh = exp(-max(vAge - 0.1, 0.0) / 0.35);
  // a quiet line: clearest right behind the disc, then fading while the disc flies on. At rest the whole path shows.
  vec3 c = mix(color, vec3(1.0), 0.25 * fresh * (1.0 - finished));
  float a = strength * mix(0.22 + 0.36 * exp(-max(vAge, 0.0) / 0.9), 0.7, finished);
  a *= 1.0 - smoothstep(0.35, 1.0, abs(vSide));
  // or a clear one: full colour with a dark edge, so that it stands out from grass, trees and sky alike
  float core = 1.0 - smoothstep(0.42, 0.62, abs(vSide));
  float seen = strength * mix(0.62 + 0.3 * exp(-max(vAge, 0.0) / 1.2), 0.95, finished);
  c = mix(c, mix(vec3(0.006, 0.02, 0.014), c, core), bold);
  a = mix(a, seen * mix(0.6, 1.0, core) * (1.0 - smoothstep(0.8, 1.0, abs(vSide))), bold);
  // and never across a disc: x, y and radius in pixels of the picture
  for (int i = 0; i < ${HOLES}; i++)
    if (holes[i].z > 0.0) a *= smoothstep(holes[i].z, 2.0 * holes[i].z, distance(gl_FragCoord.xy, holes[i].xy));
  // never a wall of colour in front of the camera, and no string between the disc and a camera behind it
  a *= smoothstep(clear * 0.72, clear, vNear);
  gl_FragColor = vec4(c, a);
  #include <colorspace_fragment>
}`;

/**
 * Path already flown, a ribbon in the throw's colour as in golf simulators. A function of the time alone.
 */
export class Trail {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;

  /** `holes` is shared by all lines: where the discs are in the picture now. */
  constructor(times: readonly number[], points: readonly number[], color: string, holes: readonly Vector3[]) {
    const n = times.length;
    const position = new Float32Array(n * 6);
    const tangent = new Float32Array(n * 6);
    const side = new Float32Array(n * 2);
    const at = new Float32Array(n * 2);
    const index: number[] = [];
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1) * 3;
      const b = Math.min(n - 1, i + 1) * 3;
      for (let k = 0; k < 2; k++) {
        const v = i * 2 + k;
        for (let d = 0; d < 3; d++) {
          position[v * 3 + d] = points[i * 3 + d]!;
          tangent[v * 3 + d] = points[b + d]! - points[a + d]!;
        }
        side[v] = k * 2 - 1;
        at[v] = times[i]!;
      }
      if (i > 0) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(position, 3));
    g.setAttribute("tangent3", new BufferAttribute(tangent, 3));
    g.setAttribute("side", new BufferAttribute(side, 1));
    g.setAttribute("at", new BufferAttribute(at, 1));
    g.setIndex(index);
    this.mesh = new Mesh(
      g,
      new ShaderMaterial({
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        uniforms: {
          now: { value: 0 },
          width: { value: 2.4 },
          pixel: { value: 0.001 },
          thin: { value: 1.3 },
          bold: { value: 0 },
          strength: { value: 1 },
          finished: { value: 0 },
          clear: { value: 2.6 },
          holes: { value: holes },
          color: { value: new Color(color) },
        },
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
      }),
    );
    this.mesh.frustumCulled = false;
  }

  /** `bold` is a clear line with a dark edge: never thinner than most of its full width, however far away it is. */
  setWidth(px: number, strength: number, bold = false): void {
    this.mesh.material.uniforms.width!.value = px;
    this.mesh.material.uniforms.strength!.value = strength;
    this.mesh.material.uniforms.bold!.value = bold ? 1 : 0;
    this.least = bold ? 0.8 * px : 1.3;
  }
  private least = 1.3;

  /**
   * `pixel` is the size of one css pixel at one metre from the camera, `finished` goes from 0 to 1 at rest. Nothing is
   * drawn nearer to the camera than `clear` metres. `sharp` is the number of dots of the picture per css pixel: a line
   * narrower than two and a half dots falls apart into dashes where it is steep.
   */
  update(time: number, pixel: number, finished: number, clear: number, sharp: number): void {
    this.mesh.material.uniforms.thin!.value = Math.max(this.least, 2.6 / sharp);
    this.mesh.material.uniforms.clear!.value = clear;
    this.mesh.material.uniforms.finished!.value = finished;
    this.mesh.material.uniforms.now!.value = time;
    this.mesh.material.uniforms.pixel!.value = pixel;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
