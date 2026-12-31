import { describe, expect, it } from "vitest";
import { destroyer } from "../../src/data/discs";
import { DISC_DIAMETER, DISC_HEIGHT, outline } from "../../src/render3d/disc";
import { HEAD, type Layer, MASTER } from "../../src/ui/emblem";

// The disc on the screen against the measurements of the real one: PDGA listing of the Destroyer, 26 Jun 2007.
describe("the drawn disc has the measurements of a Destroyer", () => {
  const rings = outline();
  const radii = rings.map(([r]) => r);
  const heights = rings.map(([, h]) => h);
  const bottom = Math.min(...heights);

  it("21.1 cm wide, 1.4 cm high", () => {
    expect(DISC_DIAMETER).toBe(destroyer.diameterM);
    expect(DISC_HEIGHT).toBe(destroyer.heightM);
    expect(2 * Math.max(...radii)).toBeCloseTo(0.211, 4);
    expect(Math.max(...heights) - bottom).toBeCloseTo(0.014, 4);
  });

  it("rim 2.2 cm wide and 1.2 cm deep", () => {
    // the inner wall of the rim, halfway up
    const wall = rings.find(([r, h], i) => i > 20 && h > -0.004 && r < 0.09)!;
    expect(Math.max(...radii) - wall[0]).toBeCloseTo(0.022, 3);
    expect(rings[rings.length - 1]![1] - bottom).toBeCloseTo(0.012, 3);
  });

  it("weighs 175 g in ordinary plastic and turns as heavily as the disc that flies", () => {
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
    const density = destroyer.massKg / volume;
    // the usual thermoplastics lie between 1.0 and 1.25 g/cm³ (UNV)
    expect(density).toBeGreaterThan(1000);
    expect(density).toBeLessThan(1250);
    expect(axial / volume / destroyer.inertiaPerMass.axial).toBeGreaterThan(0.92);
    expect(axial / volume / destroyer.inertiaPerMass.axial).toBeLessThan(1.08);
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
