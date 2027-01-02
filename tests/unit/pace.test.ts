import { describe, expect, it } from "vitest";
import { Pace } from "../../src/render3d/pace";

/** Draws pictures that take these times and says how often the quality changed. */
const draw = (pace: Pace, ms: number[]) => ms.filter((v) => pace.took(v)).length;
const times = (n: number, ms: number) => Array<number>(n).fill(ms);

describe("the judge of speed", () => {
  it("leaves a good phone alone: hiccups, a phone that saves battery, a picture that takes long now and then", () => {
    for (const ms of [
      times(3000, 8),
      times(3000, 17),
      times(3000, 34), // battery saving: 30 a second
      times(300, 60),
      [...times(30, 17), ...times(3, 400), ...times(30, 17)],
      Array.from({ length: 900 }, (_, i) => (i % 3 ? 17 : 300)),
    ]) {
      const pace = new Pace();
      expect(draw(pace, ms)).toBe(0);
      expect(pace.poor).toBe(false);
    }
  });
  it("finds a computer without a graphics chip within five pictures", () => {
    const pace = new Pace();
    expect(draw(pace, times(5, 400))).toBe(1);
    expect(pace.poor).toBe(true);
    // the poor picture is still slow there, so it stays
    expect(draw(pace, times(2000, 45))).toBe(0);
  });
  it("gives everything back when the trouble is over, and does not go back and forth", () => {
    const pace = new Pace();
    draw(pace, times(5, 400));
    expect(draw(pace, times(100, 17))).toBe(1);
    expect(pace.poor).toBe(false);
    let changes = 0;
    // here only the poor picture is quick
    for (let i = 0; i < 2000; i++) changes += Number(pace.took(pace.poor ? 17 : 400));
    expect(changes).toBeLessThanOrEqual(5);
  });
});
