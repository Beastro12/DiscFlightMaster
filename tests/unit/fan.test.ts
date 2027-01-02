/**
 * The fan, the frozen discs and the numbers that can be dragged. A line of the fan has to be the flight that the same
 * number gives when it is set by hand, and a frozen disc has to lie in the air as the calculated one does.
 */
import { Group, Matrix4, PerspectiveCamera, Quaternion, Vector3 } from "three";
import { describe, expect, it, vi } from "vitest";
import { DISCS } from "../../src/data/discs";
import { discGeometry } from "../../src/render3d/disc";
import { EVERY, Frozen } from "../../src/render3d/Frozen";
import { type Advice, advise, TYPICAL_STEP, WORK_KEYS } from "../../src/state/advice";
import { BREEZE, type FanKey, type Flown, fanWords, openFan } from "../../src/state/fan";
import { fieldOf } from "../../src/state/fields";
import { sampleAt } from "../../src/state/sampling";
import { stepped } from "../../src/ui/Release";

vi.stubGlobal("matchMedia", () => ({ matches: false }));
const store = await import("../../src/state/store");

const LINK = (disc: string, hand = "BR") =>
  `#v=1&u=m&f=Test~${disc}~${hand}~26.9~1270~5.5~0.5~8.5~4.5~1~0~0~0~15`;
const KEYS: readonly FanKey[] = [...WORK_KEYS, "wind"];

function opened(key: FanKey, whole = true) {
  const run = store.ownRun.value;
  const { throw: t, air, ground, start, discId } = run.entry;
  const q = { throw: t, air, ground, start: start.throw, whole };
  return { q, list: [...openFan(key, q, DISCS[discId]!, run.flight)] as Flown[] };
}

describe("every line of a fan", () => {
  for (const disc of ["destroyer", "buzzz", "aviar"])
    it(`is the flight of the same number set by hand: ${disc}`, () => {
      for (const key of KEYS) {
        store.openHash(LINK(disc));
        const { list } = opened(key);
        expect(list).toHaveLength(key === "wind" ? 9 : 7);
        for (const b of list) {
          store.openHash(LINK(disc));
          if (key === "wind") store.setAir({ windMs: b.air.windMs, windFromDeg: b.value });
          else if (key === "wobbleDeg") store.setWobble(b.value);
          else store.setThrow({ [key]: b.value });
          const byHand = store.ownRun.value.flight.summary;
          expect(b.flight.summary.carryM, `${key} ${b.value}`).toBe(byHand.carryM);
          expect(b.flight.summary.landingY, `${key} ${b.value}`).toBe(byHand.landingY);
        }
      }
    });
  it("holds the throw itself once, and opens as far as an experienced player scatters", () => {
    for (const key of WORK_KEYS) {
      store.openHash(LINK("destroyer"));
      const { list, q } = opened(key);
      expect(list.filter((b) => b.mine)).toHaveLength(1);
      const values = list.map((b) => b.value).sort((a, b) => a - b);
      expect(values[3]).toBe(q.throw[key]);
      expect(values[6]! - values[0]!).toBeCloseTo(6 * TYPICAL_STEP[key], 6);
    }
  });
  it("stops at the ends of what can be thrown, each value once", () => {
    store.openHash(LINK("destroyer"));
    store.setThrow({ wobbleDeg: 0.4 });
    const values = opened("wobbleDeg", false).list.map((b) => b.value);
    expect(Math.min(...values)).toBe(fieldOf("wobbleDeg").min);
    expect(new Set(values).size).toBe(values.length);
  });
  it("turns the wind that is set, and takes a breeze when there is none", () => {
    store.openHash(LINK("destroyer"));
    expect(opened("wind").list.every((b) => b.mine || b.air.windMs === BREEZE)).toBe(true);
    store.setAir({ windMs: 6, windFromDeg: 90 });
    const { list } = opened("wind");
    expect(list).toHaveLength(8);
    expect(list.every((b) => b.air.windMs === 6)).toBe(true);
    store.setAir({ windFromDeg: 100 });
    expect(opened("wind").list).toHaveLength(9);
  });
});

describe("what a fan says", () => {
  const said = (key: FanKey, u: "metric" | "imperial" = "metric", disc = "destroyer") => {
    store.openHash(LINK(disc));
    const { q, list } = opened(key);
    return fanWords(key, list, q, u);
  };
  it("names the number, that all else stays, how far and where", () => {
    expect(said("noseDeg")).toMatch(
      /^Nose \u22122\.5° to 3\.5°, all else the same: 1\d\d to 1\d\d\u00a0m, \d+\u00a0m right to \d+\u00a0m left$/,
    );
    expect(said("speedMs", "imperial")).toMatch(/^Speed 5\d\.\d to 6\d\.\d\u00a0mph, all else the same: /);
  });
  it("says in words that spin does next to nothing to a Firebird", () => {
    expect(said("spinRpm", "metric", "firebird")).toContain("Next to no difference");
    for (const key of ["speedMs", "noseDeg", "launchDeg", "hyzerDeg"] as const)
      expect(said(key, "metric", "firebird")).not.toContain("Next to no difference");
  });
  it("says that a wobble brings the rest along, and that players lose more", () => {
    expect(said("wobbleDeg")).toContain("with the rest of a bad release");
    expect(said("wobbleDeg")).toContain("Real throws lose more");
  });
  it("says that there is no wind when there is none", () => {
    expect(said("wind")).toMatch(/^No wind is set\. 14\u00a0km\/h from eight sides/);
  });
});

it("one step in the fan is what Work on says it brings, to the same side", () => {
  for (const disc of ["destroyer", "leopard"]) {
    store.openHash(LINK(disc));
    const { q } = opened("speedMs");
    const question = { ...q, goal: "farther" as const, step: TYPICAL_STEP };
    let last: Advice | null = null;
    for (const a of advise(question, DISCS[disc]!)) last = a ?? last;
    for (const effect of last!.effects) {
      const { list } = opened(effect.key, false);
      const own = list.find((b) => b.mine)!;
      const step = list.find((b) => Math.abs(b.value - own.value - effect.by) < 1e-9)!;
      const gain = step.flight.summary.carryM - own.flight.summary.carryM;
      // that screen flies in coarser steps of time
      expect(Math.abs(gain - effect.alone[0]!), `${disc} ${effect.key}`).toBeLessThan(0.25);
    }
  }
});

describe("a number that is dragged", () => {
  const speed = fieldOf("speedMs");
  const nose = fieldOf("noseDeg");
  it("moves in whole steps of the shown unit, and comes back to exactly where it was", () => {
    expect(stepped(speed, 26.9, 1, false, "metric") * 3.6).toBeCloseTo(97, 6);
    expect(stepped(speed, 26.9, -1, false, "metric") * 3.6).toBeCloseTo(96, 6);
    expect(stepped(nose, 0.5, -3, false, "metric")).toBe(-1);
    expect(stepped(speed, 26.9, 0, false, "imperial")).toBe(26.9);
  });
  it("moves ten times finer with Shift", () => {
    expect(stepped(speed, 27, 1, true, "metric") * 3.6).toBeCloseTo(97.3, 6);
    expect(stepped(nose, 0.5, 1, true, "metric")).toBe(0.6);
  });
  it("stops where the slider stops, and never jumps back from a typed value outside it", () => {
    for (const key of ["speedMs", "spinRpm", "noseDeg", "launchDeg", "hyzerDeg", "wobbleDeg"] as const) {
      const f = fieldOf(key);
      expect(stepped(f, f.slide[1], 400, false, "metric")).toBeCloseTo(f.slide[1], 6);
      expect(stepped(f, f.slide[0], -400, false, "metric")).toBeCloseTo(f.slide[0], 6);
      if (f.max > f.slide[1]) expect(stepped(f, f.max, 5, false, "metric")).toBeCloseTo(f.max, 6);
    }
  });
  it("turns the wind round and round", () => {
    const from = fieldOf("windFromDeg");
    expect(stepped(from, 0, -1, false, "metric")).toBe(360 - from.step);
    expect(stepped(from, 360 - from.step, 1, false, "metric")).toBe(0);
  });
});

describe("the frozen discs", () => {
  const shape = discGeometry(DISCS.destroyer!);
  const camera = new PerspectiveCamera(50, 1440 / 800, 0.1, 2000);
  camera.up.set(0, 0, 1);
  camera.position.set(60, -110, 20);
  camera.lookAt(60, 0, 4);
  camera.updateMatrixWorld();
  const view = { camera, perPixel: 0.0012, width: 1440, height: 800, thick: 1 };
  const show = (until: number, busy?: Vector3) => {
    const root = new Group();
    const frozen = new Frozen(root);
    frozen.show(store.ownRun.value, until, () => shape, view, busy);
    const [mesh] = (root.children[0] as Group).children as unknown as {
      count: number;
      getMatrixAt(i: number, m: Matrix4): void;
    }[];
    return Array.from({ length: mesh!.count }, (_, i) => {
      const m = new Matrix4();
      mesh!.getMatrixAt(i, m);
      const [at, turn, size] = [new Vector3(), new Quaternion(), new Vector3()];
      m.decompose(at, turn, size);
      return { at, normal: new Vector3(0, 0, 1).applyQuaternion(turn) };
    });
  };
  for (const hand of ["BR", "BL", "FR", "FL"])
    it(`lie as the calculated disc does, every half second: ${hand}`, () => {
      store.openHash(LINK("destroyer", hand));
      const { flight } = store.ownRun.value;
      const all = show(Number.POSITIVE_INFINITY);
      expect(all.length).toBeGreaterThan(5);
      let before = 0;
      for (const { at, normal } of all) {
        const s = flight.samples.reduce((a, b) => (Math.abs(b.x - at.x) < Math.abs(a.x - at.x) ? b : a));
        const t = Math.round(s.t / EVERY) * EVERY;
        expect(Math.abs(s.t - t)).toBeLessThan(0.02);
        expect(t).toBeGreaterThan(before);
        before = t;
        const exact = sampleAt(flight, t);
        expect(at.distanceTo(new Vector3(exact.x, exact.y, exact.z))).toBeLessThan(1e-3);
        expect(normal.angleTo(new Vector3(exact.nx, exact.ny, exact.nz))).toBeLessThan(1e-3);
      }
    });
  it("come one by one as the disc passes, and make room for it", () => {
    store.openHash(LINK("destroyer"));
    const all = show(Number.POSITIVE_INFINITY);
    expect(show(0.2)).toHaveLength(0);
    const some = show(3.1);
    expect(some.length).toBeGreaterThan(0);
    expect(some.map((d) => d.at.x)).toEqual(all.slice(0, some.length).map((d) => d.at.x));
    expect(show(Number.POSITIVE_INFINITY, all[2]!.at)).toHaveLength(all.length - 1);
  });
});
