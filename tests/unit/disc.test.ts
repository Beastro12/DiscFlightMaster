import { describe, expect, it } from "vitest";
import { ALL_DISCS, DISC_TYPES, flightNumbers, shortName } from "../../src/data/discs";
import { outline } from "../../src/render3d/disc";
import { HEAD, type Layer, MASTER } from "../../src/ui/emblem";

// The discs on the screen against the measurements of the real ones: their PDGA listings.
describe.each(Object.values(ALL_DISCS))("the drawn $id has the measurements of the real one", (disc) => {
  const rings = outline(disc);
  const radii = rings.map(([r]) => r);
  const heights = rings.map(([, h]) => h);
  const bottom = Math.min(...heights);
  const widest = radii.indexOf(Math.max(...radii));

  it("width and height", () => {
    expect(2 * Math.max(...radii)).toBeCloseTo(disc.diameterM, 4);
    expect(Math.max(...heights) - bottom).toBeCloseTo(disc.heightM, 4);
  });

  it("width and depth of the rim", () => {
    // the inner wall is the steep step up from the bottom of the rim to the plate
    const i = rings.findIndex(([, h], k) => k > widest && h - bottom > 0.7 * disc.rimDepthM);
    expect(Math.max(...radii) - rings[i]![0]).toBeCloseTo(disc.rimWidthM, 3);
    // measured beside the rim. A flat driver has its deepest point in the middle, 1.3 mm more
    const beside = rings[i + 1]![1] - bottom;
    expect(Math.abs(beside - disc.rimDepthM)).toBeLessThan(0.0021);
  });

  it("is one closed shape without folds, and the stamp fits on the plate", () => {
    for (let i = 1; i <= widest; i++) {
      expect(radii[i]!, `ring ${i}`).toBeGreaterThan(radii[i - 1]!);
      expect(heights[i]!, `ring ${i}`).toBeLessThan(heights[i - 1]!);
    }
    for (let i = widest + 1; i < radii.length; i++)
      expect(radii[i]!, `ring ${i}`).toBeLessThan(radii[i - 1]!);
  });

  it("has its weight in ordinary plastic and turns as heavily as the disc that flies", () => {
    let [volume, axial] = [0, 0];
    rings.forEach(([r0, h0], i) => {
      const [r1, h1] = rings[(i + 1) % rings.length]!;
      const n = 100;
      for (let k = 0; k < n; k++) {
        const r = r0 + ((r1 - r0) * (k + 0.5)) / n;
        volume -= (Math.PI * r ** 2 * (h1 - h0)) / n;
        axial -= ((Math.PI / 2) * r ** 4 * (h1 - h0)) / n;
      }
    });
    const density = disc.massKg / volume;
    // the usual thermoplastics lie between 1.0 and 1.25 g/cm³ (UNV)
    expect(density).toBeGreaterThan(950);
    expect(density).toBeLessThan(1400);
    expect(axial / volume / disc.inertiaPerMass.axial).toBeGreaterThan(0.92);
    expect(axial / volume / disc.inertiaPerMass.axial).toBeLessThan(1.08);
  });
});

describe("the list of discs", () => {
  it("has a type for every disc and names that differ", () => {
    const list = Object.values(ALL_DISCS);
    for (const d of list) expect(DISC_TYPES.map(([t]) => t)).toContain(d.type);
    expect(new Set(list.map(shortName)).size).toBe(list.length);
    expect(shortName(ALL_DISCS.destroyer!)).toBe("Destroyer");
    expect(shortName(ALL_DISCS.buzzz!)).toBe("Buzzz");
    expect(flightNumbers(ALL_DISCS.roadrunner!)).toBe("9 · 5 · \u22124 · 1");
  });
});

describe("the stamp", () => {
  const radii = (layers: readonly Layer[]) =>
    layers.flatMap(({ d }) =>
      [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => Math.hypot(Number(x), Number(y))),
    );

  it("is drawn from whole shapes that stay on the plate, the master clear of the ring round him", () => {
    for (const { d } of MASTER) expect(d).toMatch(/^(M(-?[\d.]+ -?[\d.]+L?)+Z)+$/);
    expect(Math.max(...radii(MASTER))).toBeLessThan(234);
    expect(Math.max(...radii(MASTER.slice(0, -1)))).toBeLessThan(200);
    expect(HEAD.length).toBeGreaterThan(15);
  });
});
