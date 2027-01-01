import { describe, expect, it } from "vitest";
import { stepAside } from "../../src/render3d/aside";

const box = (x: number, y = 100) => ({ x, y, w: 28, h: 35 });

describe("numbers at the landings", () => {
  it("step aside, each to its own place, and stay as near as they can", () => {
    const taken = [box(200)];
    const moved = [204, 198, 200, 203].map((x) => {
      const b = box(x);
      b.x += stepAside(b, taken, 900);
      taken.push(b);
      return b.x;
    });
    expect(moved).toEqual([224, 176, 248, 152]);
  });
  it("stay when nothing is there, and when there is no room at all", () => {
    expect(stepAside(box(200), [box(200, 300)], 900)).toBe(0);
    expect(stepAside(box(10), [{ x: 0, y: 90, w: 60, h: 60 }], 60)).toBe(0);
  });
  it("never leave the picture", () => {
    expect(stepAside(box(2), [box(0)], 900)).toBe(22);
  });
});
