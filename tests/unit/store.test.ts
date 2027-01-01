import { beforeEach, describe, expect, it, vi } from "vitest";
import { DISCS } from "../../src/data/discs";
import { simulate } from "../../src/physics";
import { difference } from "../../src/state/difference";
import { DEFAULT_AIR, STARTER_THROW } from "../../src/state/fields";
import * as store from "../../src/state/store";

const calm = { matches: false };
vi.stubGlobal("matchMedia", () => calm);

const LINK = "#v=1&u=m&f=Test~destroyer~BR~26.8224~1100~9~0~0~0~1~0~0~0~15";
const throwNow = () => store.activeRun.value.entry.throw;

beforeEach(() => {
  calm.matches = false;
  store.openHash(LINK);
});

describe("starting values", () => {
  it("are the values a throw was opened with, and reset brings back every one", () => {
    const before = structuredClone(store.activeRun.value.entry);
    const far = store.activeRun.value.flight.summary.carryM;
    expect(store.activeRun.value.start).toBeNull();
    store.setThrow({ speedMs: 30, noseDeg: 3, wobbleDeg: 6 });
    store.setThrowType("forehand");
    store.setAir({ windMs: 5, windFromDeg: 90, temperatureC: 0 });
    store.setGround({ uphillPct: 8, cover: "ice" });
    expect(store.activeRun.value.start?.summary.carryM).toBe(far);
    store.resetActive();
    expect(store.activeRun.value.entry.throw).toEqual(before.throw);
    expect(store.activeRun.value.entry.air).toEqual(before.air);
    expect(store.activeRun.value.entry.ground).toEqual(before.ground);
    expect(store.activeRun.value.start).toBeNull();
  });

  it("of a copy are the values at the moment of copying", () => {
    store.setThrow({ hyzerDeg: 12 });
    store.addFlight();
    expect(store.activeRun.value.start).toBeNull();
    store.setThrow({ hyzerDeg: 20 });
    store.resetActive();
    expect(throwNow().hyzerDeg).toBe(12);
  });

  it("stay when the standard throw is chosen, so that can be undone too", () => {
    store.setStandardThrow();
    expect(throwNow()).toEqual(STARTER_THROW);
    expect(store.activeRun.value.entry.air).toEqual(DEFAULT_AIR);
    store.resetActive();
    expect(throwNow().spinRpm).toBe(1100);
  });

  it("know the disc: another disc is a change, its old flight stays as the ghost, reset brings it back", () => {
    const destroyer = store.activeRun.value.flight.summary;
    store.setDisc("roc");
    const run = store.activeRun.value;
    expect(run.entry.discId).toBe("roc");
    expect(run.start?.summary).toEqual(destroyer);
    expect(run.flight.summary.carryM).not.toBeCloseTo(destroyer.carryM, 0);
    store.resetActive();
    expect(store.activeRun.value.entry.discId).toBe("destroyer");
    expect(store.activeRun.value.start).toBeNull();
  });

  it("of the standard throw leave the disc in the hand", () => {
    store.setDisc("roc");
    store.setStandardThrow();
    expect(store.activeRun.value.entry.discId).toBe("roc");
  });

  it("of a copy have the disc of the copied throw, and an unknown disc changes nothing", () => {
    store.setDisc("roc");
    store.addFlight();
    expect(store.activeRun.value.start).toBeNull();
    store.setDisc("no-such-disc");
    expect(store.activeRun.value.entry.discId).toBe("roc");
    store.setDisc("destroyer");
    store.resetActive();
    expect(store.activeRun.value.entry.discId).toBe("roc");
  });

  it("are not part of a shared link", () => {
    const clean = store.shareHash.value;
    store.setThrow({ hyzerDeg: 5 });
    store.resetActive();
    expect(store.shareHash.value).toBe(clean);
  });
});

describe("replay", () => {
  it("throws again from the tee in auto mode, but not for people who asked for less motion", () => {
    store.auto.value = true;
    store.seek(2);
    store.holdForChange();
    expect(store.playing.value).toBe(false);
    store.replay();
    expect([store.playing.value, store.time.value, store.adjusting.value]).toEqual([true, 0, false]);
    store.playing.value = false;
    store.seek(2);
    calm.matches = true;
    store.replay();
    expect([store.playing.value, store.time.value]).toEqual([false, 2]);
    store.auto.value = false;
  });
});

describe("the difference in words", () => {
  const from = { carryM: 100, landingY: 10, airTimeS: 6 } as never;
  const to = (carryM: number, landingY: number, airTimeS: number) =>
    ({ carryM, landingY, airTimeS }) as never;
  it("names distance, side and time", () => {
    expect(difference(from, to(109, 14, 6.3), "metric")).toBe(
      "+9\u00a0m, 4\u00a0m further left, 0.3\u00a0s longer",
    );
    expect(difference(from, to(94, 3, 5.8), "metric")).toBe(
      "\u22126\u00a0m, 7\u00a0m further right, 0.2\u00a0s shorter",
    );
    expect(difference(from, to(110, 10, 6), "imperial")).toBe("+33\u00a0ft");
  });
  it("says so when a change does next to nothing", () => {
    expect(difference(from, to(100.3, 9.8, 6.02), "metric")).toBe("Lands on the same spot, within 1\u00a0m");
  });
});

describe("wobble as it really comes", () => {
  it("brings the rest of a bad release along, and takes it back again", () => {
    const before = structuredClone(throwNow());
    const far = store.activeRun.value.flight.summary.carryM;
    store.wholeRelease.value = true;
    for (const deg of [3, 7.5, 10]) store.setWobble(deg);
    const bad = throwNow();
    expect(bad.speedMs).toBeLessThan(before.speedMs - 0.9);
    expect(bad.noseDeg).toBeGreaterThan(before.noseDeg + 4);
    expect(bad.hyzerDeg).toBeGreaterThan(before.hyzerDeg + 8);
    expect(bad.spinRpm).toBe(before.spinRpm);
    expect(store.activeRun.value.flight.summary.carryM).toBeLessThan(far - 10);
    store.setWobble(0);
    expect(throwNow()).toEqual(before);
    expect(store.activeRun.value.start).toBeNull();
  });

  it("changes nothing else when the player asks for the wobble alone", () => {
    const before = structuredClone(throwNow());
    store.wholeRelease.value = false;
    store.setWobble(8);
    expect(throwNow()).toEqual({ ...before, wobbleDeg: 8 });
    store.wholeRelease.value = true;
  });
});

describe("thrown for this place", () => {
  it("finds launch and hyzer that fly within 1.5 m of the best there is, and does not end on the turn side", () => {
    for (const [air, ground] of [
      [{}, {}],
      [{ windMs: 5, windFromDeg: 0 }, {}],
      [{ windMs: 5, windFromDeg: 180 }, {}],
      [{}, { uphillPct: 10 }],
      [{}, { uphillPct: -10 }],
    ] as const) {
      store.openHash(LINK);
      store.setAir(air);
      store.setGround(ground);
      const same = store.activeRun.value.flight.summary.carryM;
      store.throwForIt();
      expect(store.isThrownForIt.value).toBe(true);
      const { entry, flight } = store.activeRun.value;
      const got = flight.summary;
      expect(got.landingY).toBeGreaterThan(-3);
      let best = 0;
      for (let launchDeg = -10; launchDeg <= 24; launchDeg += 2)
        for (let hyzerDeg = -16; hyzerDeg <= 24; hyzerDeg += 4) {
          const o = { dt: 4e-3, skip: false, sampleEvery: 1000, ground: entry.ground };
          const s = simulate(
            { ...entry.throw, launchDeg, hyzerDeg },
            DISCS[entry.discId]!,
            entry.air,
            o,
          ).summary;
          if (s.landingY >= 0) best = Math.max(best, s.carryM);
        }
      expect(got.carryM).toBeGreaterThan(best - 1.5);
      if (same < best) expect(got.carryM).toBeGreaterThan(same - 1);
    }
  });

  it("knows when the throw or the place has changed since", () => {
    store.throwForIt();
    expect(store.isThrownForIt.value).toBe(true);
    store.setAir({ windMs: 3 });
    expect(store.isThrownForIt.value).toBe(false);
  });
});
