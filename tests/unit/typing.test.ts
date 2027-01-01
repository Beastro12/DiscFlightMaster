import { describe, expect, it, vi } from "vitest";
import { problemsOf, toLaunch } from "../../src/data/validation/fieldThrows";

vi.stubGlobal("matchMedia", () => ({ matches: false }));
const { readTyping, toThrows } = await import("../../src/ui/validation/ThrowTable");

const head = { units: "metric", discId: "destroyer", throwType: "backhand", hand: "right" } as const;
const release = { speedMs: "97", spinRpm: "1100", launchDeg: "9", noseDeg: "-1", hyzerDeg: "5,5" };

describe("the table for measured throws", () => {
  it("gives every line the disc and the wind on top, and leaves the empty line out", () => {
    const lines = [
      { ...release, distanceM: "104", sideM: "12", airS: "7.4", left: true },
      { ...release, distanceM: "99", sideM: "3", left: false },
      { left: false },
    ];
    const all = toThrows({ ...head, wind: "7.2", windFromDeg: 180, lines }, 4);
    expect(all.map((t) => [t?.label, t?.sideM, t?.airS])).toEqual([
      ["Throw 5", 12, 7.4],
      ["Throw 6", -3, null],
    ]);
    const first = all[0]!;
    expect(first.windMs).toBeCloseTo(2, 9);
    expect(first.release.speedMs).toBeCloseTo(97 / 3.6, 9);
    expect(first.release.hyzerDeg).toBe(5.5);
    expect(first.release.wobbleDeg).toBeNull();
    expect(problemsOf(first, "metric")).toEqual([]);
    expect(toLaunch(first)).not.toBeNull();
  });
  it("gives no throw for a number that cannot be right, and never another number", () => {
    const bad = (patch: object, wind = "") =>
      toThrows({ ...head, wind, windFromDeg: 0, lines: [{ ...release, left: true, ...patch }] }, 0);
    for (const patch of [{ speedMs: "fast" }, { spinRpm: "99999" }, { distanceM: "4000" }, { airS: "0" }])
      expect(bad(patch)).toEqual([null]);
    expect(bad({}, "a little")).toEqual([null]);
    expect(bad({})[0]).not.toBeNull();
  });
  it("is read back after the phone closed the page, and only when it is whole", () => {
    const text = JSON.stringify({
      ...head,
      wind: "",
      windFromDeg: 0,
      lines: [{ speedMs: "9", left: false }],
    });
    expect(readTyping(text)?.lines).toEqual([{ speedMs: "9", left: false }]);
    for (const t of [null, "", "{}", '{"discId":"no such disc","lines":[{}]}'])
      expect(readTyping(t)).toBeNull();
  });
});
