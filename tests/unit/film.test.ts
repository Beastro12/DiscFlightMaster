import { PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { destroyer } from "../../src/data/discs";
import type { Flight } from "../../src/physics";
import { enlarge, type Film, followFilm, operatorEye, teeFilm } from "../../src/render3d/film";
import { fairwaySpots, outOfTheWay } from "../../src/render3d/trees";
import { STARTER_THROW } from "../../src/state/fields";
import { sampleAt } from "../../src/state/sampling";
import { clockStep } from "../../src/state/store";
import { CALM, fly } from "./helpers";

const KMH = 1 / 3.6;
const throwIt = (t: object) => fly(destroyer, { ...STARTER_THROW, ...t }, CALM, { skip: true });
const standard = throwIt({});
const ordinary = {
  standard,
  slow: throwIt({ speedMs: 80 * KMH }),
  hyzer: throwIt({ hyzerDeg: 25 }),
  anhyzer: throwIt({ hyzerDeg: -15 }),
  forehand: throwIt({ throwType: "forehand", spinRpm: 900 }),
  low: throwIt({ launchDeg: 0, noseDeg: -4 }),
};
const odd = {
  high: throwIt({ launchDeg: 25, noseDeg: 6 }),
  fast: throwIt({ speedMs: 140 * KMH }),
  roller: throwIt({ hyzerDeg: -60 }),
};
const SCREENS = [
  [1100, 640],
  [390, 300],
] as const;

/** Looks at a flight picture by picture. */
function watch(flight: Flight, film: Film, [w, h]: readonly [number, number]) {
  const camera = new PerspectiveCamera(45, w / h, 0.1, 3000);
  camera.up.set(0, 0, 1);
  const land = flight.samples[flight.landIndex]!.t;
  const out: { t: number; own: number; size: number; ground: number; height: number; off: number }[] = [];
  for (let t = 0; t < land; t += 1 / 60) {
    const shot = film(t);
    camera.position.copy(shot.position);
    camera.fov = shot.fov;
    camera.lookAt(shot.target);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const s = sampleAt(flight, t);
    const disc = new Vector3(s.x, s.y, s.z);
    const arm = disc.clone().sub(shot.position);
    const d = arm.length();
    const size = enlarge(0.211 / ((2 * Math.tan((shot.fov * Math.PI) / 360) * d) / h));
    const turning = arm.cross(new Vector3(s.vx, s.vy, s.vz)).length() / (d * d);
    const seen = disc.project(camera);
    out.push({
      t,
      own: turning / ((0.211 * size) / d),
      size,
      ground: Math.hypot(s.vx, s.vy) / shot.position.z,
      height: shot.position.z,
      off: Math.max(Math.abs(seen.x), Math.abs(seen.y)),
    });
  }
  return out;
}

// The flight looked like slow motion although the clock was right: the disc was drawn up to nine times too big, the
// camera flew ten metres up over an empty field. These are the numbers that decide how fast it looks.
describe("the flight looks as fast as it is", () => {
  for (const screen of SCREENS)
    for (const [name, flight] of Object.entries(ordinary)) {
      it(`${name}, ${screen[0]} wide: from the tee the disc moves at least 4 of its own widths a second`, () => {
        const seen = watch(flight, teeFilm(flight, [flight], screen[0] / screen[1]), screen);
        expect(Math.min(...seen.map((s) => s.own))).toBeGreaterThan(4);
        expect(Math.max(...seen.map((s) => s.size))).toBeLessThanOrEqual(2);
      });
      it(`${name}, ${screen[0]} wide: in follow the ground rushes by, the camera stays low and steady`, () => {
        const seen = watch(flight, followFilm(flight, screen[0] / screen[1]), screen);
        expect(Math.min(...seen.map((s) => s.ground))).toBeGreaterThan(3);
        expect(Math.max(...seen.map((s) => s.size))).toBeLessThanOrEqual(2);
        expect(Math.min(...seen.map((s) => s.height))).toBeGreaterThan(3);
        expect(Math.max(...seen.map((s) => s.height))).toBeLessThan(4);
      });
    }

  it("the disc never leaves the picture, whatever the throw", () => {
    for (const screen of SCREENS)
      for (const flight of Object.values({ ...ordinary, ...odd }))
        for (const film of [
          teeFilm(flight, [flight], screen[0] / screen[1]),
          followFilm(flight, screen[0] / screen[1]),
        ])
          expect(Math.max(...watch(flight, film, screen).map((s) => s.off))).toBeLessThan(0.92);
  });

  it("passes at least 5 trees and mowing edges a second", () => {
    const trees = outOfTheWay(fairwaySpots(false), [standard], [operatorEye(standard)]);
    const land = standard.samples[standard.landIndex]!.t;
    for (let t = 0; t + 1 < land; t += 0.25) {
      const [a, b] = [sampleAt(standard, t), sampleAt(standard, t + 1)];
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      const [ux, uy] = [(b.x - a.x) / d, (b.y - a.y) / d];
      const passed = trees.filter((s) => {
        const along = (s.x - a.x) * ux + (s.y - a.y) * uy;
        return along > 0 && along < d && Math.abs((s.y - a.y) * ux - (s.x - a.x) * uy) < 35;
      });
      expect(passed.length + (Math.abs(b.x - a.x) + Math.abs(b.y - a.y)) / 4).toBeGreaterThan(5);
    }
  });

  it("the clock keeps real time however slow the device is, and waits only while the page is hidden", () => {
    expect(clockStep(16, false)).toBeCloseTo(0.016, 9);
    expect(clockStep(1700, false)).toBeCloseTo(1.7, 9);
    expect(clockStep(60_000, true)).toBe(0);
  });

  it("no disc flies through a tree", () => {
    const flights = [...Object.values(ordinary), ...Object.values(odd)];
    const trees = outOfTheWay(fairwaySpots(false), flights, []);
    expect(trees.length).toBeGreaterThan(40);
    let closest = 99;
    for (const { samples } of flights)
      for (const s of samples)
        for (const t of trees) closest = Math.min(closest, Math.hypot(s.x - t.x, s.y - t.y) - t.crown);
    expect(closest).toBeGreaterThan(1);
  });
});
