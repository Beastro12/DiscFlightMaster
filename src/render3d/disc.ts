import {
  BackSide,
  BufferAttribute,
  type BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  SRGBColorSpace,
  Vector2,
} from "three";
import type { Disc } from "../physics";
import { MASTER, RING, STAMP_NAME } from "../ui/emblem";
import { makeCanvas } from "./light";

/** The official sizes of a disc, all the drawing needs. */
export type DiscSize = Pick<Disc, "diameterM" | "heightM" | "rimWidthM" | "rimDepthM">;

type Ring = readonly [r: number, h: number, shade: number];

/** flight plate, 2.1 mm: height minus rim depth of a flat driver */
const THICK = 0.0021;
/** room between the stamp and the rim */
const MARGIN = 0.0045;
/** angle on the round of the nose */
const MEET = Math.PI / 3;

/**
 * The shape between the official sizes. A wide rim ends in a sharp nose, a narrow one is round and blunt. What the
 * height has left over the rim depth and the plate is the dome: hardly any on a driver, half a centimetre on a Roc.
 */
function shape({ diameterM, heightM, rimWidthM, rimDepthM }: DiscSize) {
  const [R, H] = [diameterM / 2, heightM / 2];
  const plate = R - rimWidthM;
  const dome = Math.max(0.0013, heightM - rimDepthM - THICK);
  /** 0 for a putter with a 0.9 cm rim, 1 for a Destroyer with 2.2 cm */
  const sharp = Math.min(1, Math.max(0, (rimWidthM - 0.009) / 0.013));
  const mix = (blunt: number, thin: number) => blunt + (thin - blunt) * sharp;
  const nose = { h: -H + mix(0.0085, 0.0058), wide: mix(0.0045, 0.0012), high: mix(0.0058, 0.0011) };
  const inner = R - nose.wide;
  /** the top meets the round of the nose here, where both have the same slope */
  const meet = { r: inner + nose.wide * Math.cos(MEET), h: nose.h + nose.high * Math.sin(MEET) };
  /** Top of the disc at radius r: an almost flat plate that rolls over into the sloping rim. */
  const top = (r: number): number => {
    if (r <= plate) return H - dome * (r / plate) ** 3;
    const s = (r - plate) / (meet.r - plate);
    return H - dome - (H - dome - meet.h) * (0.35 * s + 0.65 * s ** 2.2);
  };
  return { H, plate, nose, inner, meet, top, stamp: plate - MARGIN };
}

/** Half a cross-section, from the centre of the top round the nose to the centre underneath. */
export function outline(size: DiscSize): Ring[] {
  const { H, plate, nose, inner, meet, top } = shape(size);
  const out: Ring[] = [];
  for (let i = 0; i <= 10; i++) out.push([(plate * i) / 10, top((plate * i) / 10), 1]);
  for (let i = 1; i <= 12; i++) {
    const r = plate + ((meet.r - plate) * i) / 12;
    out.push([r, top(r), 0.84]);
  }
  // round the nose, through its widest point
  for (const deg of [45, 30, 15, 0, -24, -48, -72]) {
    const a = (deg * Math.PI) / 180;
    out.push([inner + nose.wide * Math.cos(a), nose.h + nose.high * Math.sin(a), 0.84]);
  }
  // hollow lower side of the rim, flat bottom, inner wall: place across the rim and height over the bottom
  const end = out[out.length - 1]![0];
  for (const [across, up] of [
    [0.805, 0.0034],
    [0.623, 0.0014],
    [0.4545, 0.0003],
    [0.364, 0],
    [0.136, 0],
    [0.0636, 0.0005],
    [0.0227, 0.0018],
    [0.0045, 0.75 * size.rimDepthM],
  ] as const) {
    const r = plate + across * size.rimWidthM;
    if (r < end - 0.0015) out.push([r, up - H, r > plate + 0.0015 ? 0.8 : 0.62]);
  }
  // underside of the plate
  for (const part of [0.989, 0.958, 0.6, 0]) out.push([part * plate, top(part * plate) - THICK, 0.62]);
  return out;
}

/** The lathe turns around y. The disc normal has to be +z. */
function lathe(rings: readonly Ring[], segments: number): LatheGeometry {
  // bottom to top, so that the faces point outwards
  const list = [...rings].reverse();
  const g = new LatheGeometry(
    list.map(([r, h]) => new Vector2(r, h)),
    segments,
  );
  g.rotateX(Math.PI / 2);
  const colors = new Float32Array(list.length * (segments + 1) * 3);
  for (let s = 0; s <= segments; s++)
    list.forEach(([, , shade], i) => {
      colors.fill(shade, (s * list.length + i) * 3, (s * list.length + i) * 3 + 3);
    });
  g.setAttribute("color", new BufferAttribute(colors, 3));
  return g;
}

/** The printed area: follows the top a hair above it, with the picture laid on flat from above. */
function stampGeometry(size: DiscSize): LatheGeometry {
  const { top, stamp } = shape(size);
  const rings: Ring[] = [];
  for (let i = 0; i <= 10; i++) rings.push([(stamp * i) / 10, top((stamp * i) / 10) + 0.00015, 1]);
  const g = lathe(rings, 48);
  const p = g.getAttribute("position");
  const uv = g.getAttribute("uv");
  for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + p.getX(i) / (2 * stamp), 0.5 + p.getY(i) / (2 * stamp));
  return g;
}

export interface DiscGeometry {
  size: DiscSize;
  body: BufferGeometry;
  stamp: BufferGeometry;
  shell: BufferGeometry;
  dispose(): void;
}

export function discGeometry(size: DiscSize): DiscGeometry {
  const rings = outline(size);
  const body = lathe(rings, 96);
  const stamp = stampGeometry(size);
  // the outside only, closed with a flat bottom
  const bottom = rings.findIndex(([, h]) => h <= -size.heightM / 2);
  const shell = lathe([...rings.slice(0, bottom + 1), [0, -size.heightM / 2, 1]], 48);
  return {
    size,
    body,
    stamp,
    shell,
    dispose() {
      for (const g of [body, stamp, shell]) g.dispose();
    },
  };
}

/** The shape alone, for many small ones at once: a third of the faces, the underside darker than the top. */
export const plainDisc = (size: DiscSize): BufferGeometry => lathe(outline(size), 32);

const STAMP_PX = 512;

/** Hot stamp: the master between his name and the flight numbers. */
function stamp(numbers: string): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(STAMP_PX, STAMP_PX);
  ctx.translate(STAMP_PX / 2, STAMP_PX / 2);
  ctx.fillStyle = "#fff";
  ctx.lineJoin = "round";
  for (const { d, gap, cut } of MASTER) {
    const shape = new Path2D(d);
    ctx.globalCompositeOperation = "destination-out";
    ctx.lineWidth = 2 * gap;
    if (gap) ctx.stroke(shape);
    ctx.fill(shape);
    ctx.globalCompositeOperation = "source-over";
    if (!cut) ctx.fill(shape);
  }
  ctx.font = '700 44px "Barlow Condensed", "Arial Narrow", sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  curved(ctx, STAMP_NAME, RING, 8, true);
  curved(ctx, numbers, RING, 8, false);
  return canvas;
}

/** Letters on a circle, read from outside at the top and from inside at the bottom. */
function curved(ctx: CanvasRenderingContext2D, text: string, r: number, gap: number, above: boolean): void {
  const letters = Array.from(text);
  const wide = letters.map((c) => ctx.measureText(c).width + gap);
  let at = -wide.reduce((a, b) => a + b, 0) / 2;
  letters.forEach((c, i) => {
    const angle = ((at + wide[i]! / 2) / r) * (above ? 1 : -1);
    ctx.save();
    ctx.rotate(angle);
    ctx.fillText(c, 0, above ? -r : r);
    ctx.restore();
    at += wide[i]!;
  });
}

/** The stamp as an eye or a camera sees it while the disc turns through `angle` during one exposure. */
function smear(source: HTMLCanvasElement, angle: number, copies: number): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(STAMP_PX, STAMP_PX);
  const image = ctx.createImageData(STAMP_PX, STAMP_PX);
  const sum = new Float32Array(STAMP_PX * STAMP_PX);
  const [layer, draw] = makeCanvas(STAMP_PX, STAMP_PX);
  for (let i = 0; i < copies; i++) {
    draw.setTransform(1, 0, 0, 1, 0, 0);
    draw.clearRect(0, 0, STAMP_PX, STAMP_PX);
    draw.translate(STAMP_PX / 2, STAMP_PX / 2);
    draw.rotate(((i + 0.5) / copies - 0.5) * angle);
    draw.drawImage(source, -STAMP_PX / 2, -STAMP_PX / 2);
    const { data } = draw.getImageData(0, 0, STAMP_PX, STAMP_PX);
    for (let k = 0; k < sum.length; k++) sum[k]! += data[k * 4 + 3]!;
  }
  layer.width = 0;
  sum.forEach((a, k) => {
    image.data.fill(255, k * 4, k * 4 + 3);
    image.data[k * 4 + 3] = a / copies;
  });
  ctx.putImageData(image, 0, 0);
  return canvas;
}

const DEG = Math.PI / 180;
const SOFT = 28 * DEG;
/** sharp, softly smeared and fully smeared stamp, made once per kind of disc */
const stamps = new Map<string, HTMLCanvasElement[]>();
function stampSet(text: string): HTMLCanvasElement[] {
  let set = stamps.get(text);
  if (!set) {
    const sharp = stamp(text);
    set = [sharp, smear(sharp, SOFT, 14), smear(sharp, 2 * Math.PI, 72)];
    stamps.set(text, set);
  }
  return set;
}
/** After the web font has arrived the stamps have to be drawn again. */
export const forgetStamps = (): void => stamps.clear();

export interface DiscModel {
  group: Group;
  /** Thin edge in the disc's colour that keeps a far, tiny disc visible against sky and trees. Not used close by. */
  shell: Mesh<BufferGeometry, MeshBasicMaterial>;
  /** Chooses the mix of stamps for the angle the disc turns through in one picture. */
  setSmear(angle: number): void;
  dispose(): void;
}

/** `ink` is the foil of the stamp: light on dark plastic, dark on light plastic. */
export function discModel(geometry: DiscGeometry, color: string, ink: string, numbers: string): DiscModel {
  const group = new Group();
  // premium plastic: coloured body under a glossy skin
  const plastic = new MeshPhysicalMaterial({
    color,
    vertexColors: true,
    roughness: 0.42,
    clearcoat: 0.5,
    clearcoatRoughness: 0.16,
    side: DoubleSide,
    fog: false,
    transparent: true,
  });
  const body = new Mesh(geometry.body, plastic);
  const edge = new MeshBasicMaterial({
    color,
    side: BackSide,
    fog: false,
    transparent: true,
    toneMapped: false,
  });
  const shell = new Mesh(geometry.shell, edge);
  group.add(shell, body);

  const foil = new Color(ink);
  const prints = stampSet(numbers).map((canvas) => {
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = 8;
    const print = new Mesh(
      geometry.stamp,
      new MeshPhysicalMaterial({
        color: foil,
        map,
        roughness: 0.3,
        clearcoat: 0.5,
        clearcoatRoughness: 0.16,
        fog: false,
        transparent: true,
        depthWrite: false,
      }),
    );
    print.name = "print";
    group.add(print);
    return print;
  });

  return {
    group,
    shell,
    setSmear(angle) {
      const a = angle / DEG;
      const soft = Math.min(1, a / 16);
      const full = Math.min(1, Math.max(0, (a - 18) / 30));
      [1 - soft, soft * (1 - full), full].forEach((w, i) => {
        const print = prints[i]!;
        print.visible = w > 0.01;
        print.material.opacity = w * 0.95;
      });
    },
    dispose() {
      plastic.dispose();
      edge.dispose();
      for (const p of prints) {
        p.material.map?.dispose();
        p.material.dispose();
      }
    },
  };
}
