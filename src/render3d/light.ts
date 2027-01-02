import {
  CanvasTexture,
  Color,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  type Texture,
  Vector3,
  type WebGLRenderer,
} from "three";
import skyUrl from "./assets/sky.webp";

/** Towards the sun: 45 degrees up, from the right and a little behind the thrower. The tree pictures have it baked in. */
export const SUN = new Vector3(-0.3, -0.64, Math.SQRT1_2).normalize();
/** Brightness of a white surface that faces the sun, and what the open sky adds to a level one. A midday ratio. */
export const SUN_LIGHT = new Color(2.5, 2.36, 2.08);
export const SKY_LIGHT = new Color(0.9, 1.07, 1.36);
export const EXPOSURE = 0.54;
/** the photo of the sky goes this far up from the horizon, degrees */
const SKY_TOP = 72;

export { random } from "../physics/trees";

export function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas is not available");
  return [canvas, ctx];
}

/** The pictures of one scene. Each starts as one plain colour, so the first frame never waits for the network. */
export class Pictures {
  private waiting = 0;
  private closed = false;
  private readonly calls: (() => void)[] = [];

  load(url: string, plain: string, set: (t: Texture) => void, arrived?: (image: HTMLImageElement) => void) {
    const [canvas, ctx] = makeCanvas(4, 4);
    ctx.fillStyle = plain;
    ctx.fillRect(0, 0, 4, 4);
    const t: Texture = new CanvasTexture(canvas);
    t.wrapS = RepeatWrapping;
    t.anisotropy = 8;
    set(t);
    this.waiting++;
    const image = new Image();
    const done = () => {
      this.waiting--;
      if (this.closed) return;
      if (image.naturalWidth) {
        t.dispose(); // the size changes, so the memory has to be made again
        t.image = image as never;
        t.needsUpdate = true;
        arrived?.(image);
      }
      if (!this.waiting) for (const call of this.calls) call();
    };
    image.onload = done;
    image.onerror = done;
    image.src = url;
    return t;
  }

  /**
   * The large pictures, in a form that the graphics chip reads as it is. They come after the field stands, one after the
   * other, and take the place of the small ones. Without them (no network, the page as one file) the small ones stay.
   */
  async sharpen(
    renderer: WebGLRenderer,
    wanted: readonly { name: string; set: (t: Texture) => void }[],
    arrived: () => void,
  ): Promise<void> {
    const { KTX2Loader } = await import("three/examples/jsm/loaders/KTX2Loader.js");
    const loader = new KTX2Loader().setPath("field/").setWorkerLimit(1).detectSupport(renderer);
    try {
      for (const { name, set } of wanted) {
        if (this.closed) break;
        const t = await loader
          .loadAsync(name)
          .catch(() => console.warn(`The large picture ${name} could not be read`));
        if (!t) continue;
        t.minFilter = LinearMipmapLinearFilter;
        t.magFilter = LinearFilter;
        if (this.closed) t.dispose();
        else {
          set(t);
          arrived();
        }
      }
    } finally {
      loader.dispose();
    }
  }

  /** Calls back once when every picture has arrived, or could not be had. */
  whenDone(call: () => void): void {
    this.calls.push(call);
  }

  get complete(): boolean {
    return this.waiting === 0;
  }

  close(): void {
    this.closed = true;
  }
}

export const SKY_URL = skyUrl;

/** Direction to sky picture, and what distance does to colour: far things fade into the sky behind them. */
export const HAZE_GLSL = /* glsl */ `
uniform sampler2D sky;
vec2 skyAt(vec3 d) {
  return vec2(0.5 - atan(d.y, d.x) / 6.2831853, asin(clamp(d.z, 0.0, 1.0)) / ${((SKY_TOP * Math.PI) / 180).toFixed(5)});
}
/** light as measured on the spot to light on the screen, seen from "far" metres away in direction d */
vec3 develop(vec3 light, vec3 d, float far) {
  #ifdef TONE_MAPPING
    light = toneMapping(light);
  #endif
  // a little of the contrast that film and lenses give
  light = sqrt(clamp(light, 0.0, 1.0));
  light = mix(light, light * light * (3.0 - 2.0 * light), 0.3);
  light *= light;
  vec3 haze = textureLod(sky, vec2(skyAt(d).x, 0.035), 5.0).rgb;
  // haze lies near the ground: who looks down through it from high up sees more than who looks along it
  far *= 1.0 - 0.6 * smoothstep(0.5, 0.95, -d.z);
  return mix(haze, light, exp(-far * 0.0005 - far * far * 0.0000016));
}`;
