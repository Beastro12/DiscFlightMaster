import { CanvasTexture, Sprite, SpriteMaterial, SRGBColorSpace } from "three";
import { makeCanvas } from "./light";

const FONT = '"Barlow Condensed", "Arial Narrow", sans-serif';

/** A picture with a fixed size on screen, whatever its distance. */
export interface ScreenSprite {
  sprite: Sprite;
  /** css pixels */
  width: number;
  height: number;
  dispose(): void;
}

function screenSprite(canvas: HTMLCanvasElement, width: number, height: number, order: number): ScreenSprite {
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  const material = new SpriteMaterial({
    map,
    sizeAttenuation: false,
    depthTest: false,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });
  const sprite = new Sprite(material);
  sprite.renderOrder = order;
  sprite.frustumCulled = false;
  return {
    sprite,
    width,
    height,
    dispose() {
      sprite.removeFromParent();
      map.dispose();
      material.dispose();
    },
  };
}

/** Distance label: a small tee sign, white on green. Stands on the point it marks. */
export function distanceLabel(text: string, order: number): ScreenSprite {
  const k = 3;
  const [probe, measure] = makeCanvas(8, 8);
  const font = `600 ${17 * k}px ${FONT}`;
  measure.font = font;
  const width = Math.ceil(measure.measureText(text).width / k) + 14;
  probe.width = 0;
  const height = 22;
  const [canvas, ctx] = makeCanvas(width * k, height * k);
  ctx.fillStyle = "#14453a";
  ctx.beginPath();
  ctx.roundRect(0, 0, width * k, height * k, 4 * k);
  ctx.fill();
  ctx.font = font;
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(text, (width * k) / 2, 16.8 * k);
  const s = screenSprite(canvas, width, height, order);
  s.sprite.center.set(0.5, 0);
  return s;
}

/** At the end of a line of the fan: its colour, the value, and how far it goes. White, so that no distance sign is mistaken for it. */
export function bladeLabel(
  [what, far]: readonly [what: string | number, far: string],
  color: string,
  order: number,
): ScreenSprite {
  const k = 3;
  const [probe, measure] = makeCanvas(8, 8);
  const font = (weight: number) => `${weight} ${16 * k}px ${FONT}`;
  measure.font = font(600);
  const first = typeof what === "number" ? 14 : measure.measureText(what).width / k;
  measure.font = font(700);
  const width = Math.ceil(first + measure.measureText(far).width / k) + 33;
  probe.width = 0;
  const height = 22;
  const [canvas, ctx] = makeCanvas(width * k, height * k);
  ctx.scale(k, k);
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.roundRect(0, 0, width, height, 5);
  ctx.fill();
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#41584f";
  ctx.font = `600 16px ${FONT}`;
  if (typeof what === "string") ctx.fillText(what, 20, 16.4);
  else {
    // the wind as seen from the tee: a head wind comes down the screen
    ctx.save();
    ctx.translate(27, height / 2);
    ctx.rotate((what * Math.PI) / 180);
    ctx.strokeStyle = "#16241f";
    ctx.lineWidth = 2;
    ctx.stroke(new Path2D("M0 -6.5V6M-4.5 1.5L0 6L4.5 1.5"));
    ctx.restore();
  }
  ctx.fillStyle = "#16241f";
  ctx.font = `700 16px ${FONT}`;
  ctx.fillText(far, 27 + first, 16.4);
  ctx.beginPath();
  ctx.arc(11, height / 2, 4.2, 0, 2 * Math.PI);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = "#16241f";
  ctx.lineWidth = 1.2;
  ctx.stroke();
  const s = screenSprite(canvas, width, height, order);
  s.sprite.center.set(0.5, 1);
  return s;
}

const BASKET = "M0 0V-17M-5.5 -7h11l-1.5 3.5h-8zM-5 -17h10M-4 -16.5L-1 -7.5M4 -16.5L1 -7.5";
/** Marker over the basket: its picture and how far it is, in the yellow of its band. Points down at it. */
export const basketFlag = (text: string, order: number): ScreenSprite => flag(text, BASKET, 1.5, order);
/** Marker over the mando: the side on which the disc has to pass it. */
export const mandoFlag = (left: boolean, order: number): ScreenSprite =>
  flag("Mando", left ? "M6 -9H-6M-1 -14L-6 -9L-1 -4" : "M-6 -9H6M1 -14L6 -9L1 -4", 3, order);

function flag(text: string, picture: string, stroke: number, order: number): ScreenSprite {
  const k = 3;
  const [probe, measure] = makeCanvas(8, 8);
  const font = `700 ${17 * k}px ${FONT}`;
  measure.font = font;
  const width = Math.ceil(measure.measureText(text).width / k) + 33;
  probe.width = 0;
  const height = 30;
  const [canvas, ctx] = makeCanvas(width * k, height * k);
  ctx.scale(k, k);
  ctx.fillStyle = "#ffd233";
  ctx.beginPath();
  ctx.roundRect(0, 0, width, 24, 4);
  ctx.moveTo(width / 2 - 6, 23.5);
  ctx.lineTo(width / 2, height);
  ctx.lineTo(width / 2 + 6, 23.5);
  ctx.fill();
  ctx.fillStyle = "#16241f";
  ctx.strokeStyle = "#16241f";
  ctx.lineWidth = stroke;
  ctx.lineJoin = "round";
  ctx.translate(14, 21);
  ctx.stroke(new Path2D(picture));
  ctx.font = `700 17px ${FONT}`;
  ctx.textBaseline = "alphabetic";
  ctx.fillText(text, 11, -3);
  const s = screenSprite(canvas, width, height, order);
  s.sprite.center.set(0.5, 0);
  return s;
}

/** From a landing to its badge, when the badge had to step aside: a thin line in the colour of the throw. */
export const leadLine = (color: string, order: number): ScreenSprite => {
  const [canvas, ctx] = makeCanvas(4, 8);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, 4, 8);
  ctx.fillStyle = color;
  ctx.fillRect(0, 2, 4, 4);
  return screenSprite(canvas, 1, 4, order);
};

/** Landing marker: the throw's number in its colour, pointing up at the spot from below so it never hides the disc. */
export function landingBadge(text: string, color: string, order: number): ScreenSprite {
  const k = 4;
  const width = 28;
  const height = 35;
  const [canvas, ctx] = makeCanvas(width * k, height * k);
  ctx.scale(k, k);
  const outline = (grow: number) => {
    ctx.beginPath();
    ctx.arc(14, 21, 11 + grow, -Math.PI / 2 + 0.62, 1.5 * Math.PI - 0.62);
    ctx.lineTo(14, 4 - grow * 1.6);
    ctx.closePath();
    ctx.fill();
  };
  ctx.fillStyle = "#fff";
  outline(2.2);
  ctx.fillStyle = color;
  outline(0);
  ctx.font = `700 17px ${FONT}`;
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(text, 14, 27);
  const s = screenSprite(canvas, width, height, order);
  s.sprite.center.set(0.5, 1);
  return s;
}

/** Where a pulled landing should be: a ring with a way out on four sides. It can be taken hold of. */
export function pullRing(order: number): ScreenSprite {
  const k = 3;
  const size = 64;
  const [canvas, ctx] = makeCanvas(size * k, size * k);
  ctx.scale(k, k);
  ctx.translate(size / 2, size / 2);
  ctx.lineJoin = ctx.lineCap = "round";
  const shape = new Path2D("M19 0A19 19 0 1 1 -19 0A19 19 0 1 1 19 0");
  const arrows = new Path2D(
    "M-4.5 -24.5L0 -29L4.5 -24.5M-4.5 24.5L0 29L4.5 24.5M-24.5 -4.5L-29 0L-24.5 4.5M24.5 -4.5L29 0L24.5 4.5",
  );
  for (const [color, wide] of [
    ["rgb(13 49 41 / 0.75)", 6],
    ["#ffffff", 2.8],
  ] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = wide;
    ctx.stroke(shape);
    ctx.stroke(arrows);
  }
  return screenSprite(canvas, size, size, order);
}
/** From that ring to where the disc lands when it gets no nearer. Is stretched to its length. */
export function tether(order: number): ScreenSprite {
  const k = 4;
  const [canvas, ctx] = makeCanvas(8, 4 * k);
  ctx.fillStyle = "rgb(13 49 41 / 0.75)";
  ctx.fillRect(0, 0, 8, 4 * k);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, k, 8, 2 * k);
  return screenSprite(canvas, 8, 4, order);
}
