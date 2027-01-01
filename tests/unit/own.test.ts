import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { destroyer } from "../../src/data/discs";
import { LEVEL, terrain } from "../../src/physics";
import { OVER_GROUND, OwnCamera } from "../../src/render3d/own";
import { STARTER_THROW } from "../../src/state/fields";
import { rangeOf } from "../../src/state/range";
import { turnBy } from "../../src/ui/AimPad";
import { CALM, fly } from "./helpers";

const flat = terrain(LEVEL);
const flight = fly(destroyer, STARTER_THROW);
const places = flight.samples.filter((_, i) => i % 40 === 0).map((s) => new Vector3(s.x, s.y, s.z));
const placed = (land = flat) => {
  const cam = new OwnCamera(land);
  cam.take("stay", new Vector3(-8, -6, 5), new Vector3(20, 0, 1), places[0]!);
  return cam;
};

describe("your own camera", () => {
  it("stays locked through a whole flight", () => {
    const cam = placed();
    const [eye, at] = [cam.eye.clone(), cam.at.clone()];
    for (const p of places) cam.watch("stay", p);
    expect(cam.eye).toEqual(eye);
    expect(cam.at).toEqual(at);
  });
  it("looks after the disc from one place, and zooms in as it goes", () => {
    const cam = placed();
    const eye = cam.eye.clone();
    for (const p of places) {
      cam.watch("look", p);
      expect(cam.at.distanceTo(p)).toBe(0);
    }
    expect(cam.eye).toEqual(eye);
    expect(cam.lens("look", 2)).toBeLessThan(cam.lens("stay", 2) / 1.8);
  });
  it("follows with the same distance and angle", () => {
    const cam = placed();
    cam.aimAtDisc();
    const arm = cam.eye.clone().sub(places[0]!);
    for (const p of places) {
      cam.watch("follow", p);
      expect(cam.eye.clone().sub(p).distanceTo(arm)).toBeLessThan(1e-9);
    }
  });
  it("comes near when it is told to follow a disc that lies far away", () => {
    const end = places.at(-1)!;
    const cam = new OwnCamera(flat);
    // as it is after a throw: the picture is back behind the tee
    cam.take("follow", new Vector3(-7, 0, 3), end, end);
    cam.comeNear();
    cam.watch("follow", places[0]!);
    for (const p of places) {
      cam.watch("follow", p);
      expect(cam.eye.distanceTo(p)).toBeCloseTo(7, 6);
      // from behind and above, as it was seen
      expect(cam.eye.x).toBeLessThan(p.x - 5);
      expect(cam.eye.z).toBeGreaterThan(p.z + 1.6);
    }
    // a place near the disc is a choice and stays
    const close = placed();
    close.aimAtDisc();
    const eye = close.eye.clone();
    close.comeNear();
    expect(close.eye).toEqual(eye);
  });
  it("never goes under the ground, whatever the fingers do, on any slope", () => {
    for (const ground of [
      LEVEL,
      { ...LEVEL, uphillPct: 20 },
      { ...LEVEL, uphillPct: -15, sidePct: 15, teeM: 4 },
    ]) {
      const land = terrain(ground);
      const cam = placed(land);
      let seed = 7;
      const chance = () => {
        seed = (seed * 16807) % 2147483647;
        return seed / 2147483647 - 0.5;
      };
      for (let i = 0; i < 3000; i++) {
        const mode = (["stay", "look", "follow"] as const)[i % 3]!;
        if (i % 4 === 0) cam.turn(chance() * 2, chance() * 2);
        else if (i % 4 === 1) cam.zoom(Math.exp(chance()), mode);
        else if (i % 4 === 2) cam.move(chance() * 20, chance() * 20, mode);
        else cam.goTo(new Vector3(100 * chance() + 60, 60 * chance(), 0));
        const over = cam.eye.z - land.height(cam.eye.x, cam.eye.y);
        expect(over).toBeGreaterThan(OVER_GROUND - 1e-6);
        expect(Number.isFinite(cam.at.x + cam.at.y + cam.at.z)).toBe(true);
      }
    }
  });
  it("goes to a tapped spot and looks at it", () => {
    const cam = placed();
    const spot = new Vector3(70, 9, 0);
    cam.goTo(spot);
    expect(cam.at.distanceTo(spot)).toBeLessThan(1e-9);
    expect(cam.eye.distanceTo(spot)).toBeCloseTo(11, 5);
  });
});

describe("the thumb pad", () => {
  it("is exact when slow and quick when fast", () => {
    // 3 pixels of a slow finger are a tenth of a degree
    expect(turnBy("aimDeg", 3, 60)).toBeCloseTo(0.105, 3);
    // a flick over the pad turns the throw by more than 25 degrees
    expect(turnBy("aimDeg", 100, 60)).toBeGreaterThan(25);
    expect(turnBy("aimDeg", -100, 60)).toBeLessThan(-25);
  });
});

describe("how sure a distance is", () => {
  it("is wider for a low throw, and holds the number shown", () => {
    const at = (launchDeg: number) => {
      const t = { ...STARTER_THROW, launchDeg };
      const { carry } = rangeOf(destroyer, t, CALM, LEVEL);
      const shown = fly(destroyer, t).summary.carryM;
      expect(shown).toBeGreaterThanOrEqual(carry.low);
      expect(shown).toBeLessThanOrEqual(carry.high);
      return (carry.high - carry.low) / shown;
    };
    expect(at(2)).toBeGreaterThan(at(8));
  });
});
