import { PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { destroyer } from "../../src/data/discs";
import { type Flight, type GroundInput, LEVEL, simulate, terrain } from "../../src/physics";
import { closeFilm, enlarge, type Film, flightFilm, SETTLE } from "../../src/render3d/film";
import { fairwaySpots, outOfTheWay, type Sight, woodSpots } from "../../src/render3d/trees";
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
  aimedRight: throwIt({ aimDeg: 30 }),
  aimedLeft: throwIt({ aimDeg: -60 }),
};
/** Slopes to fly over, each with a throw aimed along it */
const slopes = (
  [
    ["uphill", { uphillPct: 12 }, { launchDeg: 12 }],
    ["downhill", { uphillPct: -15 }, { launchDeg: 0 }],
    ["raisedTee", { teeM: 20 }, {}],
    ["hillside", { sidePct: 15 }, {}],
    ["hillsideLeft", { sidePct: -15, uphillPct: 8 }, { launchDeg: 9 }],
  ] as const
).map(([name, g, t]) => {
  const ground: GroundInput = { ...LEVEL, ...g };
  return {
    name,
    land: terrain(ground),
    flight: simulate({ ...STARTER_THROW, ...t }, destroyer, CALM, { ground }),
  };
});
const SCREENS = [
  [1100, 640],
  [390, 300],
] as const;

/** From the flight camera to the disc, all the way. */
function sightsOf(flight: Flight): Sight[] {
  const film = flightFilm(flight, 1.7);
  return flight.samples
    .filter((_, i) => i % 30 === 0)
    .map((s) => [film(s.t).position.clone(), new Vector3(s.x, s.y, s.z)]);
}

/** Looks at a flight picture by picture. */
function watch(flight: Flight, film: Film, [w, h]: readonly [number, number]) {
  const camera = new PerspectiveCamera(45, w / h, 0.1, 3000);
  camera.up.set(0, 0, 1);
  const end = flight.samples[flight.samples.length - 1]!.t;
  const out = [];
  const before = { eye: new Vector3(), speed: new Vector3(), look: new Vector3() };
  for (let t = 0; t < end + SETTLE; t += 1 / 60) {
    const shot = film(t);
    const look = shot.target.clone().sub(shot.position).normalize();
    const speed = t ? shot.position.clone().sub(before.eye).multiplyScalar(60) : new Vector3();
    // the clock stands still until the throw, then camera and disc start together: from the third picture on
    const push = t > 1.5 / 60 ? speed.distanceTo(before.speed) * 60 : 0;
    const pan = t ? look.angleTo(before.look) * 60 : 0;
    before.eye.copy(shot.position);
    before.speed.copy(speed);
    before.look.copy(look);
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
    const seen = disc.project(camera);
    out.push({
      t,
      size,
      /** how far the camera is above the disc, m */
      above: shot.position.z - s.z,
      gap: d,
      /** how fast the grass under the camera goes by, 1/s */
      ground: Math.hypot(speed.x, speed.y) / shot.position.z,
      height: shot.position.z,
      speed: speed.length(),
      push,
      pan,
      off: Math.max(Math.abs(seen.x), Math.abs(seen.y)),
      /** where disc and horizon are, 0 at the top of the picture and 1 at the bottom */
      disc: 0.5 - seen.y / 2,
      horizon: 0.5 + Math.tan(Math.asin(look.z)) / Math.tan((shot.fov * Math.PI) / 360) / 2,
    });
  }
  return out;
}

const most = (list: number[]) => Math.max(...list);
const least = (list: number[]) => Math.min(...list);

// What the cameras of disc golf games and simulators do was measured in their public films (docs/PLAN.md, "Camera
// views"): these are the numbers of the flight view.
describe("the flight view moves like the camera of a good simulator", () => {
  for (const screen of SCREENS)
    for (const [name, flight] of Object.entries(ordinary)) {
      const seen = watch(flight, flightFilm(flight, screen[0] / screen[1]), screen);
      const land = flight.samples[flight.landIndex]!.t;
      const title = `${name}, ${screen[0]} wide`;
      it(`${title}: waits behind the thrower at eye level, disc low in the picture`, () => {
        const s = seen[0]!;
        expect(s.gap).toBeGreaterThan(2.5);
        expect(s.gap).toBeLessThan(6);
        expect(s.height).toBeGreaterThan(1.5);
        expect(s.height).toBeLessThan(2.2);
        expect(s.horizon).toBeGreaterThan(0.33);
        expect(s.horizon).toBeLessThan(0.5);
        expect(s.disc).toBeGreaterThan(0.58);
      });
      it(`${title}: follows from 5 to 16 m behind, and the ground goes by`, () => {
        const air = seen.filter((s) => s.t > 1.5 && s.t < Math.max(land, 3));
        expect(most(air.map((s) => s.gap))).toBeGreaterThan(5);
        expect(most(air.map((s) => s.gap))).toBeLessThan(16);
        expect(least(seen.filter((s) => s.t > 0.1 && s.t < land).map((s) => s.ground))).toBeGreaterThan(1.5);
      });
      it(`${title}: ends still, near the disc and looking down at it`, () => {
        const s = seen[seen.length - 1]!;
        expect(s.gap).toBeLessThan(16);
        expect(s.speed).toBeLessThan(1);
        expect(s.horizon).toBeLessThan(0.36);
        expect(Math.abs(s.disc - 0.57)).toBeLessThan(0.12);
      });
      it(`${title}: one smooth move, no jerk and no whip`, () => {
        expect(most(seen.map((s) => s.push))).toBeLessThan(35);
        expect(most(seen.map((s) => s.pan))).toBeLessThan(0.8);
      });
    }
});

// The flight once looked like slow motion although the clock was right: the disc was drawn up to nine times too big,
// the camera flew ten metres up over an empty field.
describe("the flight looks as fast as it is", () => {
  for (const screen of SCREENS)
    for (const [name, flight] of Object.entries(ordinary))
      it(`${name}, ${screen[0]} wide: close to the disc the ground goes by`, () => {
        const seen = watch(flight, closeFilm(flight, screen[0] / screen[1]), screen);
        const air = seen.filter((s) => s.t > 0.1 && s.t < flight.samples[flight.landIndex]!.t);
        expect(least(air.map((s) => s.ground))).toBeGreaterThan(1.5);
        expect(most(air.map((s) => s.gap))).toBeLessThan(10);
      });

  // A camera that stayed low flew under the disc for most of the flight and showed its underside against the sky.
  it("the camera is above the disc at every moment of every throw, and the disc has its true size", () => {
    for (const screen of SCREENS)
      for (const [name, flight] of Object.entries({ ...ordinary, ...odd }))
        for (const film of [flightFilm, closeFilm]) {
          const seen = watch(flight, film(flight, screen[0] / screen[1]), screen);
          const title = `${name}, ${film.name}, ${screen[0]} wide`;
          // right behind the disc the angle counts, further back the height
          if (film === flightFilm) expect(least(seen.map((s) => s.above)), title).toBeGreaterThan(0.8);
          else expect(least(seen.map((s) => s.above / s.gap)), title).toBeGreaterThan(Math.sin(Math.PI / 12));
          expect(least(seen.map((s) => s.disc - s.horizon)), title).toBeGreaterThan(0.04);
          // one that skips and rolls off in a curl after the landing may get so far away that it needs a dot
          const land = flight.samples[flight.landIndex]!.t;
          expect(most(seen.filter((s) => s.t < land).map((s) => s.size)), title).toBe(1);
        }
  });

  it("on slopes the camera stays over the ground and the disc in the picture, seen from above", () => {
    for (const screen of SCREENS)
      for (const { name, land, flight } of slopes)
        for (const film of [flightFilm, closeFilm]) {
          const title = `${name}, ${film.name}, ${screen[0]} wide`;
          const shots = film(flight, screen[0] / screen[1], land);
          const seen = watch(flight, shots, screen);
          const touch = flight.samples[flight.landIndex]!.t;
          expect(least(seen.map((s) => s.above)), title).toBeGreaterThan(0.25);
          expect(most(seen.filter((s) => s.t < touch).map((s) => s.off)), title).toBeLessThan(0.92);
          for (const { t } of seen) {
            const { x, y, z } = shots(t).position;
            expect(z - land.height(x, y), `${title} ${t}`).toBeGreaterThan(0.2);
          }
        }
  });

  it("the disc never leaves the picture, whatever the throw", () => {
    for (const screen of SCREENS)
      for (const flight of Object.values({ ...ordinary, ...odd }))
        for (const film of [flightFilm, closeFilm]) {
          const land = flight.samples[flight.landIndex]!.t;
          const seen = watch(flight, film(flight, screen[0] / screen[1]), screen);
          expect(most(seen.filter((s) => s.t < land).map((s) => s.off))).toBeLessThan(
            film === flightFilm ? 0.92 : 0.75,
          );
        }
  });

  // fewest at the very end, where the disc is slow and close to the trees on one side only
  it("passes 8 trees a second on average, and never under 4", () => {
    const counts: number[] = [];
    const trees = outOfTheWay([...fairwaySpots(false), ...woodSpots(false)], [standard], sightsOf(standard));
    const land = standard.samples[standard.landIndex]!.t;
    for (let t = 0; t + 1 < land; t += 0.25) {
      const [a, b] = [sampleAt(standard, t), sampleAt(standard, t + 1)];
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      const [ux, uy] = [(b.x - a.x) / d, (b.y - a.y) / d];
      const passed = trees.filter((s) => {
        const along = (s.x - a.x) * ux + (s.y - a.y) * uy;
        return along > 0 && along < d && Math.abs((s.y - a.y) * ux - (s.x - a.x) * uy) < 35;
      });
      counts.push(passed.length);
    }
    expect(least(counts)).toBeGreaterThanOrEqual(4);
    expect(counts.reduce((a, b) => a + b, 0) / counts.length).toBeGreaterThan(8);
  });

  it("the clock keeps real time however slow the device is, and waits only while the page is hidden", () => {
    expect(clockStep(16, false)).toBeCloseTo(0.016, 9);
    expect(clockStep(1700, false)).toBeCloseTo(1.7, 9);
    expect(clockStep(60_000, true)).toBe(0);
  });

  it("no disc flies through a tree", () => {
    const flights = [...Object.values(ordinary), ...Object.values(odd)];
    const trees = outOfTheWay([...fairwaySpots(false), ...woodSpots(false)], flights, []);
    expect(trees.length).toBeGreaterThan(40);
    let closest = 99;
    for (const { samples } of flights)
      for (const s of samples)
        for (const t of trees) closest = Math.min(closest, Math.hypot(s.x - t.x, s.y - t.y) - t.crown);
    expect(closest).toBeGreaterThan(1);
  });

  it("the flight camera flies through no tree and always sees the disc", () => {
    for (const flight of Object.values(ordinary)) {
      const trees = outOfTheWay(fairwaySpots(false), [flight], sightsOf(flight));
      expect(trees.length).toBeGreaterThan(60);
      const film = flightFilm(flight, 1.7);
      for (let t = 0; t < flight.samples[flight.samples.length - 1]!.t; t += 0.1) {
        const { x, y } = film(t).position;
        expect(least(trees.map((s) => Math.hypot(s.x - x, s.y - y) - s.crown))).toBeGreaterThan(0.3);
      }
    }
  });
});
