import { beforeEach, describe, expect, it, vi } from "vitest";
import * as store from "../../src/state/store";
import { changeWords, numberOf } from "../../src/state/thrown";

vi.stubGlobal("matchMedia", () => ({ matches: false }));
const LINK = "#v=1&u=m&f=Test~destroyer~BR~26.8224~1100~9~0~0~0~1~0~0~0~15";
const numbers = () => store.visibleRuns.value.map((r) => numberOf(r.entry));
const end = (r: store.Run) => r.flight.samples.at(-1)!.t;
/** Throws, and waits until it has come to rest. */
const thrown = (noseDeg: number) => {
  store.setThrow({ noseDeg });
  store.throwNow();
  store.seek(store.duration.value);
  store.playing.value = false;
};

beforeEach(() => {
  store.openHash(LINK);
  store.clearPast();
  store.setOnField("last");
});

describe("the last five", () => {
  it("lie there in the order they were thrown, and only the one in hand flies", () => {
    for (const nose of [1, 2, 3]) thrown(nose);
    expect(numbers()).toEqual([1, 2, 3]);
    expect(store.visibleRuns.value.map((r) => r.past === true)).toEqual([true, true, false]);
    // a long one before this one does not keep the clock running
    store.setThrow({ speedMs: 15 });
    expect(numbers()).toEqual([1, 2, 3, 4]);
    expect(store.duration.value).toBe(end(store.activeRun.value));
    expect(store.duration.value).toBeLessThan(end(store.visibleRuns.value[0]!));
  });

  it("the sixth takes the place of the first, and nobody else changes number or colour", () => {
    for (const nose of [1, 2, 3, 4, 5]) thrown(nose);
    const colours = store.visibleRuns.value.map((r) => r.style.color);
    expect(new Set(colours).size).toBe(5);
    thrown(6);
    expect(numbers()).toEqual([2, 3, 4, 5, 6]);
    expect(store.visibleRuns.value.map((r) => r.style.color)).toEqual([...colours.slice(1), colours[0]]);
  });

  it("a value that is only tried is no throw, and the same throw again is no new one", () => {
    thrown(1);
    for (const nose of [2, 3, 4]) store.setThrow({ noseDeg: nose });
    expect(numbers()).toEqual([1, 2]);
    thrown(1);
    thrown(1);
    expect(numbers()).toEqual([1]);
  });

  it("the picture is not set up anew at the moment of the throw", () => {
    thrown(1);
    store.setThrow({ noseDeg: 2 });
    const [before, hand] = [store.pastRuns.value, store.activeRun.value];
    store.throwNow();
    expect(store.pastRuns.value).toBe(before);
    expect(store.activeRun.value).toBe(hand);
  });

  it("an earlier one is in hand again with one click, with its wind, and that can be undone", () => {
    store.setAir({ windMs: 6, windFromDeg: 0 });
    thrown(1);
    store.setAir({ windMs: 0 });
    thrown(2);
    store.pick(store.pastRuns.value[0]!.entry.id);
    expect(store.activeRun.value.entry.throw.noseDeg).toBe(1);
    expect(store.activeRun.value.entry.air.windMs).toBe(6);
    expect(store.activeRun.value.entry.no).toBe(1);
    expect(numbers()).toEqual([2, 1]);
    store.undo();
    expect(store.activeRun.value.entry.air.windMs).toBe(0);
    expect(numbers()).toEqual([1, 2]);
  });

  it("the throws that are kept are never touched by it, and one can be added to them", () => {
    store.setOnField("all");
    store.addFlight();
    const kept = () => store.entries.value.map((e) => e.throw.noseDeg);
    expect(kept()).toEqual([0, 0]);
    store.setOnField("last");
    for (const nose of [1, 2, 3, 4, 5, 6, 7]) thrown(nose);
    expect(kept()).toEqual([0, 7]);
    store.keepThrow(store.pastRuns.value.find((r) => r.entry.no === 5)!);
    expect(kept()).toEqual([0, 7, 5]);
    expect(store.activeRun.value.entry.throw.noseDeg).toBe(7);
    expect(store.isKept(store.pastRuns.value.find((r) => r.entry.no === 5)!.entry)).toBe(true);
    expect(store.isKept(store.pastRuns.value.find((r) => r.entry.no === 4)!.entry)).toBe(false);
  });

  it("a step to try and a shot for the basket are not written down", () => {
    thrown(1);
    store.tryStep({ key: "nose", name: "Nose lower", patch: { noseDeg: 0 } });
    store.throwNow();
    store.playing.value = false;
    store.tryStep(null);
    expect(numbers()).toEqual([1]);
  });

  it("say what was different", () => {
    thrown(1);
    store.setAir({ windMs: 5 });
    thrown(3);
    const [a, b] = store.visibleRuns.value;
    expect(changeWords(a!.entry, b!.entry, "metric")).toBe("Nose 3°, wind speed 18\u00a0km/h");
    expect(changeWords(a!.entry, a!.entry, "metric")).toBe("");
  });
});

describe("one throw", () => {
  it("is alone on the field, with its line, also when an eye had hidden it", () => {
    store.setOnField("all");
    store.addFlight();
    store.setThrow({ noseDeg: 4 });
    store.setVisible(store.activeId.value, false);
    store.setOnField("one");
    expect(store.visibleRuns.value).toEqual([store.activeRun.value]);
    expect(store.activeRun.value.entry.visible).toBe(true);
    // the others are still there to choose
    expect(store.runs.value).toHaveLength(2);
    store.pick(store.entries.value[0]!.id);
    expect(store.visibleRuns.value.map((r) => r.entry.throw.noseDeg)).toEqual([0]);
    store.setOnField("all");
    expect(store.visibleRuns.value).toHaveLength(2);
  });
});
