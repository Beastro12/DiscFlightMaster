/**
 * The stamp of the disc: a flying disc golf master. He sits cross-legged on his disc, makes a disc hover over each
 * hand, and basket chains close the ring round him. Own drawing, not a maker's art. One drawing for the disc in
 * flight, the logo and the app icon.
 *
 * Kept to what disc makers ask of a hot stamp: under half of the plate covered, no solid spot wider than 13 mm, no
 * line under 0.7 mm. Units: the stamp has a radius of 256, y points down, 1 unit is 0.31 mm on the disc.
 */
type Point = readonly [x: number, y: number];
/** a point of a brush stroke with half the width of the stroke */
type Inked = readonly [x: number, y: number, half: number];

export interface Layer {
  /** outline of the shape */
  d: string;
  /** clear space it keeps round itself where it lies over what is under it */
  gap: number;
  /** takes foil away instead of adding it */
  cut?: boolean;
}

const outline = (points: readonly Point[]) =>
  `M${points.map(([x, y]) => `${Math.round(x * 10) / 10} ${Math.round(y * 10) / 10}`).join("L")}Z`;
const mirror = <P extends Point | Inked>(points: readonly P[]): P[] =>
  points.map(([x, ...rest]) => [-x, ...rest] as unknown as P);

/** A smooth line through all points (Catmull-Rom), with `n` steps from one to the next. */
function smooth<P extends Point | Inked>(points: readonly P[], n = 7): P[] {
  const out: P[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const b = points[i]!;
    const c = points[i + 1]!;
    const a = points[i - 1] ?? b;
    const d = points[i + 2] ?? c;
    for (let k = 0; k < n; k++) {
      const t = k / n;
      out.push(
        b.map((_, j) => {
          const [p, q, r, s] = [a[j]!, b[j]!, c[j]!, d[j]!];
          return (
            0.5 *
            (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - s) * t * t + (3 * q - p - 3 * r + s) * t ** 3)
          );
        }) as unknown as P,
      );
    }
  }
  out.push(points.at(-1)!);
  return out;
}

function stroke(points: readonly Inked[]): string {
  const line = smooth(points, 9);
  const left: Point[] = [];
  const right: Point[] = [];
  line.forEach(([x, y, half], i) => {
    const a = line[Math.max(0, i - 1)]!;
    const b = line[Math.min(line.length - 1, i + 1)]!;
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const k = Math.max(0, half) / (Math.hypot(dx, dy) || 1);
    left.push([x - dy * k, y + dx * k]);
    right.unshift([x + dy * k, y - dx * k]);
  });
  return outline([...left, ...right]);
}
/** "x,y x,y" or, for a brush, "x,y,half x,y,half" */
const read = <P extends Point | Inked>(text: string) =>
  text.split(" ").map((point) => point.split(",").map(Number) as unknown as P);
const brush = (text: string) => stroke(read<Inked>(text));
/** the stroke and its mirror image */
const brushes = (text: string) => brush(text) + stroke(mirror(read<Inked>(text)));
const shapes = (text: string) =>
  outline(smooth(read<Point>(text))) + outline(smooth(mirror(read<Point>(text))));

/** Part of an ellipse round x, y. Angles in half turns, 0 to the right, going down first. */
function arc(x: number, y: number, rx: number, ry: number, from = 0, to = 2, tilt = 0): Point[] {
  const [s, c] = [Math.sin(tilt), Math.cos(tilt)];
  return Array.from({ length: 37 }, (_, i) => {
    const a = (from + ((to - from) * i) / 36) * Math.PI;
    const [u, v] = [rx * Math.cos(a), ry * Math.sin(a)];
    return [x + u * c - v * s, y + u * s + v * c];
  });
}

const layers: Layer[] = [];
const add = (d: string, gap: number) => layers.push({ d, gap });
const cut = (d: string) => layers.push({ d, gap: 0, cut: true });

/** A driver seen a little from above: the plate, the line where the wing begins and the thin edge underneath. */
function driver(
  x: number,
  y: number,
  r: number,
  open: number,
  tilt: number,
  gap: number,
  under: number,
): void {
  const ry = r * open;
  const down = (by: number): Point => [x - by * Math.sin(tilt), y + by * Math.cos(tilt)];
  add(
    outline([
      ...arc(...down(under), r, ry, 0.02, 0.98, tilt),
      ...arc(...down(under), r * 0.985, ry * 1.02 + r * 0.055, 0.98, 0.02, tilt),
    ]),
    gap,
  );
  add(outline(arc(x, y, r, ry, 0, 2, tilt)), 0);
  cut(
    outline([
      ...arc(...down(-ry * 0.06), r * 0.8, ry * 0.8, 0, 2, tilt),
      ...arc(...down(-ry * 0.06), r * 0.755, ry * 0.72, 2, 0, tilt),
    ]),
  );
}

driver(0, 150, 122, 0.125, 0, 5, 3.5);
// robe, his left side over his right
add(shapes("0,40 30,36 52,44 60,62 56,92 50,112 0,116"), 5);
cut(brush("56,40,2.4 42,74,2.6 22,106,2.4"));
cut(brush("-56,40,2.4 -46,74,2.6 -36,106,2.4"));
// sleeves: up to the wrist, the corner hanging down like the tip of a wing
add(
  shapes(
    "42,42 58,38 76,46 92,44 106,32 118,20 130,26 142,46 156,74 170,98 150,98 130,94 112,88 94,90 78,92 62,80",
  ),
  5,
);
cut(brushes("116,32,0.5 122,52,2.4 134,74,2.4 152,94,0.5"));
cut(brushes("100,46,0.5 104,64,2.4 116,86,1.4"));
cut(brushes("80,54,0.5 84,72,2.2 90,90,1.4"));
// shins crossed in front, the thighs over them
add(brush("116,126,2 104,129,8.5 60,134,10 10,134,9 -30,130,7.5 -52,130,5"), 5);
add(brush("-116,126,2 -104,129,8.5 -60,134,10 -10,134,9.5 30,129,8 56,130,6.5 66,132,2"), 5);
add(brushes("14,108,6 50,108,11 86,111,12.5 108,117,11 121,121,7.5 127,123,1"), 5);
// open hands: palm and fingers, then the thumb
add(shapes("106,26 112,14 124,11 136,8 148,0 160,-10 165,-8 162,4 151,17 138,27 122,32"), 5);
cut(brushes("134,16,0.4 146,9,1.5 161,-3,1.4"));
add(brushes("116,16,4 112,6,4 116,-5,2"), 3.5);
driver(146, -40, 40, 0.27, 0.27, 3, 2.6);
driver(-146, -40, 40, 0.27, -0.27, 3, 2.6);

const headFrom = layers.length;
// hair at the sides
add(brushes("60,-76,3 73,-56,6.5 72,-28,6 66,-8,4.5 72,12,0.8"), 5);
add(brushes("74,-72,1 86,-52,4 86,-26,4 82,-8,2.5 88,6,0.6"), 4);
// beard: locks laid over each other from the sides to the middle, all blown to one side
add(brush("-46,18,6 -54,38,9 -50,60,8 -38,82,0.8"), 4);
add(brush("46,18,6 55,38,9 55,58,8 62,80,0.8"), 4);
add(brush("-34,14,8 -41,44,11 -34,76,8.5 -16,104,0.8"), 3);
add(brush("34,14,8 42,44,11 41,74,8.5 52,100,0.8"), 3);
add(brush("-19,8,9 -24,46,12.5 -14,86,10 10,124,0.8"), 3);
add(brush("20,8,9 25,46,12.5 25,84,10 40,120,0.8"), 3);
add(brush("0,4,10 0,50,13 6,96,10.5 24,128,4.5 36,142,0.8"), 3);
cut(brush("2,22,0.5 3,58,1.8 10,98,1.6 24,126,0.5"));
// moustache, nose, cheeks, eyes
add(brushes("2,-2,5 18,-5,9 36,5,10 54,20,8 74,22,5 94,6,0.8"), 5);
add(outline(read<Point>("0,-50 5,-47 7,-27 15,-14 8,-7 0,-10 -8,-7 -15,-14 -7,-27 -5,-47")), 3);
add(brushes("59,-46,0.8 58,-28,3 48,-12,2.4 38,-6,0.6"), 3);
add(shapes("11,-38 28,-44 48,-56 47,-45 38,-36 22,-32"), 3);
// hair: starts behind an open forehead, every lock pulled back into a tie, the tail streams in the wind
add(brush("-4,-146,7 6,-162,9 26,-172,9 50,-170,7 72,-162,4 92,-164,0.6"), 3);
add(brush("2,-144,6 18,-156,8.5 40,-155,8 62,-145,5 80,-144,0.6"), 3);
add(brush("4,-140,4 20,-143,6 38,-138,4.5 54,-131,0.6"), 3);
add(brushes("72,-64,0.8 71,-88,6.5 54,-116,7.5 28,-132,6 4,-139,3"), 3);
add(brushes("55,-82,0.8 50,-102,6.5 34,-119,6.5 6,-138,2.5"), 3);
add(brushes("35,-91,0.8 29,-108,6 17,-124,5 3,-138,2.2"), 3);
add(brush("0,-92,0.8 0,-106,6 0,-122,5.4 0,-138,2.4"), 3);
add(brushes("0,-141,5 7,-141,4.8 14,-139.5,3.6"), 3);
// brows
add(brushes("7,-50,4.5 20,-62,9.5 42,-70,9.5 64,-72,7 82,-82,3.4 93,-99,0.6"), 4);

/** Only his head, for small sizes. */
export const HEAD: readonly Layer[] = layers.slice(headFrom);
/** Puts the head alone in the middle of the picture, larger. */
export const HEAD_PLACE = "translate(-13 42) scale(1.36)";

/** Radius of the ring with the name, the chains and the flight numbers. */
export const RING = 222;
/** Basket chain along the ring, links seen from the front and from the side by turns. Angles from the top, clockwise. */
function chain(from: number, to: number): string {
  const links = 15;
  return Array.from({ length: links }, (_, i) => {
    const a = ((from + ((to - from) * i) / (links - 1)) * Math.PI) / 180;
    const [x, y] = [RING * Math.sin(a), -RING * Math.cos(a)];
    if (i % 2) return outline(arc(x, y, 11.5, 3, 0, 2, a));
    return outline(arc(x, y, 12, 9, 0, 2, a)) + outline(arc(x, y, 8.8, 5.8, 2, 0, a));
  }).join("");
}
add(chain(71, 137) + chain(-71, -137), 0);

export const MASTER: readonly Layer[] = layers;
export const STAMP_NAME = "DISC FLIGHT MASTER";
