import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { DISCS, destroyer } from "../../src/data/discs";
import { type Flight, LEVEL, simulate, type Terrain, terrain } from "../../src/physics";
import { CameraRig, type Covered } from "../../src/render3d/CameraRig";
import { frameBox, seeAll } from "../../src/render3d/frame";
import { cutOpen, fairwaySpots, type Sight } from "../../src/render3d/trees";
import { PLACES, STARTER_THROW } from "../../src/state/fields";
import { LINES, readViewpoint } from "../../src/state/look";
import type { Run } from "../../src/state/store";

/** The same row of "random" numbers every time. */
function dice(seed: number) {
  let n = seed;
  return (low: number, high: number) => {
    n = (n * 1664525 + 1013904223) >>> 0;
    return low + ((high - low) * n) / 2 ** 32;
  };
}

interface Thrown {
  place: string;
  land: Terrain;
  flights: Flight[];
}
/** 200 throws of all kinds over all places, up to five at a time. */
function everywhere(): Thrown[] {
  const roll = dice(7);
  const out: Thrown[] = [];
  const discs = Object.values(DISCS);
  const each = Math.ceil(200 / PLACES.length);
  for (const { name, air, ground } of PLACES) {
    const flights = Array.from({ length: each }, () => {
      const t = {
        ...STARTER_THROW,
        speedMs: roll(12, 32),
        spinRpm: roll(600, 1500),
        launchDeg: roll(-2, 22),
        aimDeg: roll(-25, 25),
        noseDeg: roll(-5, 6),
        hyzerDeg: roll(-40, 50),
        wobbleDeg: roll(1, 8),
        throwType: roll(0, 1) < 0.3 ? ("forehand" as const) : ("backhand" as const),
      };
      const disc = discs[Math.floor(roll(0, discs.length - 0.01))]!;
      return simulate(t, disc, air, { ground });
    });
    for (let i = 0; i < each; i += 5)
      out.push({ place: name, land: terrain(ground), flights: flights.slice(i, i + 5) });
  }
  return out;
}
const thrown = everywhere();

const SCREENS: readonly (readonly [string, number, number, Covered])[] = [
  ["desktop", 1440, 786, { left: 0, right: 0, below: 0, low: 124, buttons: [] }],
  ["desktop, panel open", 1280, 606, { left: 0, right: 416, below: 0, low: 124, buttons: [] }],
  ["tablet upright, panel open", 820, 974, { left: 0, right: 416, below: 0, low: 124, buttons: [] }],
  ["phone sideways", 956, 369, { left: 0, right: 0, below: 92, buttons: [] }],
  ["phone upright", 440, 760, { left: 0, right: 0, below: 170, buttons: [] }],
];
const run = (flight: Flight) => ({ flight, entry: { throw: STARTER_THROW } }) as unknown as Run;

function rigFor({ land, flights }: Thrown, [, w, h, covered]: (typeof SCREENS)[number]): CameraRig {
  const rig = new CameraRig();
  rig.setLand(land);
  rig.setSize(w, h, covered);
  rig.fit(flights.map((f) => f.samples));
  rig.update(run(flights[0]!), 0, 1 / 60, false);
  return rig;
}
/** Where a point is in the picture, css pixels. */
function at(rig: CameraRig, w: number, h: number, { x, y, z }: { x: number; y: number; z: number }) {
  const p = new Vector3(x, y, z).project(rig.camera);
  return { x: ((p.x + 1) / 2) * w, y: ((1 - p.y) / 2) * h, ahead: p.z < 1 };
}

describe("Side, Above and Fit show every throw", () => {
  it("looks at throws of every kind", () => {
    expect(thrown.flatMap((t) => t.flights).length).toBeGreaterThanOrEqual(200);
    expect(new Set(thrown.map((t) => t.place)).size).toBe(PLACES.length);
  });
  for (const screen of SCREENS)
    for (const mode of ["side", "above", "fit"] as const)
      it(`${mode}, ${screen[0]}: the whole of every flight is in the free part of the picture`, () => {
        const [, w, h, { left, right, below }] = screen;
        for (const t of thrown) {
          const rig = rigFor(t, screen);
          if (mode === "fit") {
            rig.setMode("stay", run(t.flights[0]!), 0);
            rig.showAll();
          } else rig.setMode(mode, run(t.flights[0]!), 0);
          rig.update(run(t.flights[0]!), 0, 1 / 60, false);
          const eye = rig.camera.position;
          expect(eye.z - t.land.height(eye.x, eye.y), t.place).toBeGreaterThan(0.3);
          for (const f of t.flights)
            for (const s of f.samples.filter((_, i) => i % 20 === 0 || i === f.landIndex)) {
              const p = at(rig, w, h, s);
              const where = `${t.place}: ${Math.round(p.x)}, ${Math.round(p.y)}`;
              expect(p.ahead, where).toBe(true);
              expect(p.x, where).toBeGreaterThanOrEqual(left - 0.5);
              expect(p.x, where).toBeLessThanOrEqual(w - right + 0.5);
              expect(p.y, where).toBeGreaterThanOrEqual(-0.5);
              expect(p.y, where).toBeLessThanOrEqual(h - below + 0.5);
            }
        }
      });

  it("a hill does not hide where a throw comes down, from above", () => {
    for (const t of thrown) {
      const rig = rigFor(t, SCREENS[0]!);
      rig.setMode("above", run(t.flights[0]!), 0);
      rig.update(run(t.flights[0]!), 0, 1 / 60, false);
      for (const f of t.flights) {
        const end = f.samples[f.landIndex]!;
        const [eye, disc] = [rig.camera.position, new Vector3(end.x, end.y, end.z + 0.3)];
        for (let k = 0.02; k < 1; k += 0.02) {
          const p = disc.clone().lerp(eye, k);
          expect(p.z, t.place).toBeGreaterThan(t.land.height(p.x, p.y));
        }
      }
    }
  });

  it("changes in steps: a slider that moves a little does not move the camera", () => {
    const path = (far: number) => [
      { x: 0, y: 0, z: 1 },
      { x: far, y: 4, z: 0 },
    ];
    const flat = terrain(LEVEL);
    expect(frameBox([path(101)], 0, flat)).toEqual(frameBox([path(108)], 0, flat));
    // and it turns with a throw that goes quite another way, not with one a little beside the line
    expect(frameBox([[{ x: 90, y: 10, z: 0 }]], 0, flat).along).toBe(0);
    expect(frameBox([[{ x: 70, y: 70, z: 0 }]], 0, flat).along).toBe(45);
    expect(frameBox([[{ x: 70, y: 50, z: 0 }]], 45, flat).along).toBe(45);
  });

  it("stands as near as it can: at least two edges of the picture are used", () => {
    const room = { fov: 40, side: 0.5, top: 0.3, bottom: 0.2 };
    const points = [
      { x: 0, y: 0, z: 0 },
      { x: 120, y: 20, z: 12 },
      { x: 60, y: -30, z: 5 },
    ];
    const { eye, at: to } = seeAll(points, 0.3, 0.4, room);
    const ahead = to.clone().sub(eye).normalize();
    const right = new Vector3(ahead.y, -ahead.x, 0).normalize();
    const up = right.clone().cross(ahead);
    const edge = points.map(({ x, y, z }) => {
      const v = new Vector3(x, y, z).sub(eye);
      const [across, high] = [v.dot(right) / v.dot(ahead), v.dot(up) / v.dot(ahead)];
      return [room.side - Math.abs(across), high > 0 ? room.top - high : room.bottom + high];
    });
    for (const e of edge.flat()) expect(e).toBeGreaterThan(-1e-9);
    expect(edge.flat().filter((e) => e < 1e-6).length).toBeGreaterThanOrEqual(2);
  });
});

describe("trees in front are left out, as in a drawing that is cut open", () => {
  const spots = fairwaySpots(false);
  const eye = new Vector3(60, -90, 12);
  const ground = PLACES.find((p) => p.name === "Open field, calm")!.ground;
  const flight = simulate(
    STARTER_THROW,
    destroyer,
    { windMs: 0, windFromDeg: 0, elevationM: 0, temperatureC: 15 },
    { ground },
  );
  const sights = flight.samples
    .filter((_, i) => i % 40 === 0)
    .map((s): Sight => [eye, new Vector3(s.x, s.y, s.z)]);
  it("leaves nothing between the camera and the flight, and keeps the rest", () => {
    const left = cutOpen(spots, [flight], sights);
    expect(left.length).toBeLessThan(spots.length);
    expect(left.length).toBeGreaterThan(spots.length / 2);
    // the same again finds nothing more to take away
    expect(cutOpen(left, [flight], sights)).toEqual(left);
  });
  it("changes nothing for a camera that has no such look", () => {
    expect(cutOpen(spots, [flight], [])).toEqual([...spots]);
  });
  it("keeps the trunk that was hit", () => {
    const tree = spots.find((t) => !cutOpen([t], [flight], sights).length)!;
    const i = flight.samples.findIndex((s) => Math.hypot(s.x - tree.x, s.y - tree.y) < 60);
    const hit = { ...flight, trees: [{ t: flight.samples[i]!.t, part: "trunk" }] } as unknown as Flight;
    const moved = { ...tree, x: flight.samples[i]!.x, y: flight.samples[i]!.y };
    expect(cutOpen([moved], [hit], sights)).toEqual([moved]);
  });
});

describe("what is remembered of the picture", () => {
  it("reads back a viewpoint, and nothing that is broken", () => {
    const good = { eye: [1, 2, 3], at: [4, 5, 6] };
    expect(readViewpoint(JSON.stringify(good))).toEqual(good);
    expect(readViewpoint(JSON.stringify({ ...good, more: 1 }))).toEqual(good);
    for (const bad of [
      null,
      "",
      "x",
      "null",
      "[]",
      '{"eye":[1,2,3]}',
      '{"eye":[1,2],"at":[4,5,6]}',
      '{"eye":[1,2,"3"],"at":[4,5,6]}',
      '{"eye":[1,2,99999],"at":[4,5,6]}',
    ])
      expect(readViewpoint(bad), String(bad)).toBeNull();
  });
  it("has three kinds of lines", () => expect(LINES).toEqual(["off", "trail", "whole"]));
});
