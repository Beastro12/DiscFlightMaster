import { BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, ShaderMaterial } from "three";

const VERTEX = /* glsl */ `
attribute vec3 tangent3;
attribute float side;
attribute float at;
uniform float now;
uniform float width;
uniform float pixel;
uniform float finished;
varying float vSide;
varying float vAge;
varying float vNear;
void main() {
  vec4 p = modelViewMatrix * vec4(position, 1.0);
  vec3 along = (modelViewMatrix * vec4(tangent3, 0.0)).xyz;
  float age = now - at;
  // starts clear of the disc as a point, swells, then thins to a hairline
  float streak = smoothstep(0.03, 0.16, age) * exp(-max(age - 0.1, 0.0) / 0.4);
  float w = max(width * streak, mix(1.6, 2.8, finished) * smoothstep(0.03, 0.06, age));
  vec3 across = cross(along, p.xyz);
  float len = length(across);
  float depth = max(-p.z, 0.0);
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
uniform float clear;
varying float vSide;
varying float vAge;
varying float vNear;
void main() {
  if (vAge < 0.0) discard;
  float fresh = exp(-max(vAge - 0.1, 0.0) / 0.4);
  // air behind the disc: pale while fresh, then only a hint of the throw's colour until the disc rests
  vec3 c = mix(color, vec3(1.0), mix(0.1, 0.45, fresh) * (1.0 - finished));
  float a = strength * max(0.75 * fresh, mix(0.5, 0.95, finished));
  a *= 1.0 - smoothstep(0.35, 1.0, abs(vSide));
  // never a wall of colour in front of the camera, and no string between the disc and a camera behind it
  a *= smoothstep(clear * 0.72, clear, vNear);
  gl_FragColor = vec4(c, a);
  #include <colorspace_fragment>
}`;

/**
 * Path already flown: a short pale streak behind the disc and a hairline after it. Only when the disc has come to
 * rest does the whole path show in the throw's colour, for comparing. A function of the time alone.
 */
export class Trail {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;

  constructor(times: readonly number[], points: readonly number[], color: string) {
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
          width: { value: 6 },
          pixel: { value: 0.001 },
          strength: { value: 1 },
          finished: { value: 0 },
          clear: { value: 2.6 },
          color: { value: new Color(color) },
        },
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
      }),
    );
    this.mesh.frustumCulled = false;
  }

  setWidth(px: number, strength: number): void {
    this.mesh.material.uniforms.width!.value = px;
    this.mesh.material.uniforms.strength!.value = strength;
  }

  /**
   * `pixel` is the size of one css pixel at one metre from the camera, `finished` goes from 0 to 1 at rest. Nothing is
   * drawn nearer to the camera than `clear` metres.
   */
  update(time: number, pixel: number, finished: number, clear: number): void {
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
