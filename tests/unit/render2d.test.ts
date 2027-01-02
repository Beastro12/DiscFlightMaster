import { describe, expect, it } from "vitest";
import { DISCS } from "../../src/data/discs";
import { LEVEL, simulate, type ThrowInput } from "../../src/physics";
import {
  extentOf,
  makeLine,
  mapScale,
  niceStep,
  type Pt,
  pathUntil,
  placeBeside,
  placeOnLines,
  pointAt,
  sideScale,
  TAG_GAP,
  thin,
  ticks,
  tickText,
  toPx,
  zeroAxis,
} from "../../src/render2d/geometry";
import { DEFAULT_AIR, DEFAULT_THROW } from "../../src/state/fields";

const fly = (patch: Partial<ThrowInput> = {}) =>
  simulate({ ...DEFAULT_THROW, ...patch }, DISCS.destroyer!, DEFAULT_AIR);
const box = { left: 36, top: 8, right: 500, bottom: 260 };
const apart = (list: Pt[]) =>
  Math.min(...list.flatMap((a, i) => list.slice(i + 1).map((b) => Math.hypot(a[0] - b[0], a[1] - b[1]))));

describe("axis ticks", () => {
  it("uses 1, 2 and 5 steps only", () => {
    expect([0.03, 0.2, 1, 1.1, 2.4, 7, 50, 51, 130].map(niceStep)).toEqual([
      0.05, 0.2, 1, 2, 5, 10, 50, 100, 200,
    ]);
  });
  it("lists clean multiples, on both sides of zero", () => {
    expect(ticks(0, 0.6, 0.2)).toEqual([0, 0.2, 0.4, 0.6]);
    expect(ticks(-45, 45, 20)).toEqual([-40, -20, 0, 20, 40]);
  });
  it("shows only the decimals the step needs", () => {
    expect([tickText(0.4, 0.2), tickText(100, 50), tickText(0.05, 0.05), tickText(-20, 20)]).toEqual([
      "0.4",
      "100",
      "0.05",
      "\u221220",
    ]);
  });
  it("ends on a round tick at or above the largest value", () => {
    for (const max of [0.3, 1, 8.7, 96.6, 100, 1100, 2500]) {
      const { top, step } = zeroAxis(max, 4);
      expect(top).toBeGreaterThanOrEqual(max);
      expect(top - max).toBeLessThan(step);
      expect(top / step).toBeLessThanOrEqual(4 + 1e-9);
    }
  });
});

describe("thinning", () => {
  it("keeps the start, peak, landing and end and stays near the target", () => {
    for (const f of [fly(), fly({ noseDeg: -8, launchDeg: 2 }), fly({ hyzerDeg: 60, launchDeg: 40 })]) {
      const keep = thin(f.samples, f.landIndex);
      const apex = f.samples.findIndex((s) => s.t === f.summary.apexT);
      for (const i of [0, apex, f.landIndex, f.samples.length - 1]) expect(keep).toContain(i);
      expect(keep.length).toBeLessThan(330);
      expect(keep).toEqual([...new Set(keep)].sort((a, b) => a - b));
    }
  });
  it.each([
    ["default", fly()],
    ["long skip", fly({ speedMs: 38, launchDeg: 1, noseDeg: -4, hyzerDeg: 25 })],
  ])("stays within a few centimetres of the full path: %s", (_, f) => {
    const keep = thin(f.samples, f.landIndex);
    const line = makeLine(
      keep.map((i) => f.samples[i]!.t),
      keep.map((i) => [f.samples[i]!.x, f.samples[i]!.z]),
    );
    for (const s of f.samples) {
      const [x, z] = pointAt(line, s.t);
      expect(Math.hypot(x - s.x, z - s.z)).toBeLessThan(0.05);
    }
  });
});

describe("path up to a moment", () => {
  const line = makeLine(
    [0, 1, 3],
    [
      [0, 0],
      [10, 0],
      [10, 20],
    ],
  );
  it("ends where the disc is", () => {
    expect(pathUntil(line, 0)).toBe("");
    expect(pathUntil(line, 0.5)).toBe("M0 0L5 0");
    expect(pathUntil(line, 2)).toBe("M0 0L10 0L10 10");
    expect(pathUntil(line, 9)).toBe(line.d);
    expect(pointAt(line, 2)).toEqual([10, 10]);
    expect(pointAt(line, -1)).toEqual([0, 0]);
  });
});

describe("scales", () => {
  const cases = [fly(), fly({ hyzerDeg: 70, launchDeg: 45 }), fly({ launchDeg: -5 }), fly({ hand: "left" })];
  const pad = { x0: 16, x1: 34 };
  it("keeps every point of the map inside, left up", () => {
    for (const f of cases) {
      const s = mapScale(extentOf([f]), box, { ...pad, y: 26 });
      expect(s.sx).toBe(s.sv);
      for (const p of f.samples) {
        const [x, y] = toPx(s, p.x, p.y);
        expect(x).toBeGreaterThanOrEqual(box.left);
        expect(x).toBeLessThanOrEqual(box.right);
        expect(y).toBeGreaterThanOrEqual(box.top);
        expect(y).toBeLessThanOrEqual(box.bottom);
      }
      expect(toPx(s, 0, 5)[1]).toBeLessThan(toPx(s, 0, 0)[1]);
    }
  });
  it("stretches height by the whole number it states, and fits the peak", () => {
    for (const f of cases) {
      const s = sideScale(extentOf([f]), box, { ...pad, top: 34 });
      expect(Number.isInteger(s.stretch)).toBe(true);
      expect(s.sv / s.sx).toBeCloseTo(s.stretch, 9);
      expect(toPx(s, 0, f.summary.apexM)[1]).toBeGreaterThanOrEqual(box.top + 34 - 1e-6);
    }
  });
});

describe("a slope in the side view", () => {
  const pad = { x0: 16, x1: 34, top: 34 };
  it("fits throws that land far below or above the tee", () => {
    for (const g of [{ teeM: 25 }, { uphillPct: -15 }, { uphillPct: 10 }]) {
      const f = simulate({ ...DEFAULT_THROW, launchDeg: 8 }, DISCS.destroyer!, DEFAULT_AIR, {
        ground: { ...LEVEL, ...g },
      });
      const s = sideScale(extentOf([f]), box, pad);
      for (const p of f.samples) {
        const [, y] = toPx(s, p.x, p.z);
        expect(y).toBeGreaterThanOrEqual(box.top);
        expect(y).toBeLessThanOrEqual(box.bottom + 1e-6);
      }
    }
  });
});

describe("same scale", () => {
  const pad = { x0: 16, x1: 34, y: 26 };
  const length = (speedKmh: number) => {
    const f = fly({ hyzerDeg: 10, speedMs: speedKmh / 3.6 });
    const s = mapScale(extentOf([f]), box, pad);
    return toPx(s, f.samples[f.landIndex]!.x, 0)[0] - toPx(s, 0, 0)[0];
  };
  it("draws a longer throw longer, inside one step", () => {
    const [slow, fast] = [96, 100].map((v) => {
      const f = fly({ hyzerDeg: 10, speedMs: v / 3.6 });
      return f.samples[f.landIndex]!.x;
    });
    expect(length(100) / length(96)).toBeCloseTo(fast! / slow!, 6);
  });
  it("does not move when only the side, the height or a few metres change", () => {
    const tall = { ...box, bottom: 330 };
    const from = { hyzerDeg: 10 };
    const base = mapScale(extentOf([fly(from)]), tall, pad);
    const side = sideScale(extentOf([fly(from)]), box, { x0: 16, x1: 34, top: 34 });
    for (const patch of [{ hyzerDeg: 7 }, { hyzerDeg: 15 }, { speedMs: 27.2 }, { launchDeg: 8 }]) {
      const e = extentOf([fly({ ...from, ...patch })]);
      expect(mapScale(e, tall, pad)).toEqual(base);
      expect(sideScale(e, box, { x0: 16, x1: 34, top: 34 }).sx).toBe(side.sx);
    }
  });
});

describe("number placement", () => {
  it("keeps numbers apart on five identical lines", () => {
    const line: Pt[] = Array.from({ length: 200 }, (_, i) => [40 + i * 2, 150 - Math.sin(i / 60) * 60]);
    const spots = placeOnLines(Array(5).fill(line), 0.6);
    expect(apart(spots)).toBeGreaterThanOrEqual(TAG_GAP);
    for (const p of spots) expect(line).toContainEqual(p);
  });
  it("keeps numbers apart, and inside, beside five landings on the same spot", () => {
    const line: Pt[] = Array.from({ length: 200 }, (_, i) => [40 + i * 2.2, 130]);
    const lands: Pt[] = Array(5).fill([478, 130]);
    const spots = placeBeside(lands, [line], box);
    expect(apart(spots)).toBeGreaterThanOrEqual(TAG_GAP - 0.5);
    for (const [x, y] of spots) {
      expect(x).toBeLessThanOrEqual(box.right - 9);
      expect(y).toBeGreaterThanOrEqual(box.top + 9);
    }
  });
});
