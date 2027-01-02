import { beforeEach, describe, expect, it, vi } from "vitest";
import { DISCS, destroyer, shortName } from "../../src/data/discs";
import { baseOf, discOf, isDisc, ownId, REACH, toAdjust, toSteps } from "../../src/data/discs/own";
import { decode, encode } from "../../src/state/codec";
import { DEFAULT_AIR, DEFAULT_GROUND, STARTER_THROW } from "../../src/state/fields";
import { forgetDisc, ownDiscs, readOwn, saveDisc } from "../../src/state/owndiscs";
import { entries, openHash, setDisc } from "../../src/state/store";
import { fly } from "./helpers";

vi.stubGlobal("matchMedia", () => ({ matches: false }));

const shifted = { ...destroyer.adjust, cdScale: destroyer.adjust.cdScale + 0.05 };
const id = ownId(destroyer, shifted);

describe("a disc set on own throws", () => {
  it("is all in its id, so a link carries it", () => {
    const flight = { name: "a", discId: id, throw: STARTER_THROW, air: DEFAULT_AIR, ground: DEFAULT_GROUND };
    const back = decode(encode({ units: "metric", flights: [flight] }))!;
    expect(back.problems).toEqual([]);
    expect(back.flights[0]!.discId).toBe(id);
    expect(discOf(id).adjust).toEqual(shifted);
    expect(shortName(discOf(id))).toBe("My Destroyer");
    expect(baseOf(id)).toBe("destroyer");
  });
  it("flies as it was set: the same settings give the same flight, more drag a shorter one", () => {
    for (const d of Object.values(DISCS)) {
      const same = fly(discOf(ownId(d, d.adjust)), STARTER_THROW).summary;
      expect(same.carryM, d.id).toBeCloseTo(fly(d, STARTER_THROW).summary.carryM, 2);
    }
    expect(fly(discOf(id), STARTER_THROW).summary.carryM).toBeLessThan(
      fly(destroyer, STARTER_THROW).summary.carryM - 1,
    );
  });
  it("keeps the versions as far apart as those of the disc it is made from", () => {
    const own = discOf(id);
    expect(own.versions).toHaveLength(destroyer.versions.length);
    own.versions.forEach((v, i) => {
      const from = destroyer.versions[i]!.adjust;
      expect(v.adjust.cmShift - own.adjust.cmShift).toBeCloseTo(from.cmShift - destroyer.adjust.cmShift, 9);
      expect(v.adjust.cdScale / own.adjust.cdScale).toBeCloseTo(from.cdScale / destroyer.adjust.cdScale, 9);
    });
  });
  it("turns steps into settings and back", () => {
    for (const d of Object.values(DISCS)) expect(toAdjust(toSteps(d.adjust))).toEqual(d.adjust);
  });
  it("is refused when a link holds nonsense", () => {
    for (const bad of [
      "destroyer.1.2",
      "destroyer.1.2.3.4",
      "destroyer.a.1000.1000",
      "destroyer.--1.1000.1000",
      "destroyer.-73.1000.1000",
      "destroyer.0.1000.1e3",
      "destroyer.0.400.1000",
      ownId(destroyer, { ...destroyer.adjust, cdScale: destroyer.adjust.cdScale + REACH[1] / 1000 + 0.001 }),
      "judge.0.1000.1000",
      "constructor.0.1000.1000",
      "rhyno.0.1000.1000",
      "destroyer.",
      "",
    ])
      expect(isDisc(bad), bad).toBe(false);
    const link = `v=1&u=m&f=${["x", "destroyer.0.1.1", "BR", 25, 1200, 9, 0, 0, 0, 1, 0, 0, 0, 15, 0].join("~")}`;
    const d = decode(link)!;
    expect(d.flights[0]!.discId).toBe("destroyer");
    expect(d.problems.join()).toContain("not known");
  });
});

describe("the list of own discs", () => {
  beforeEach(() => {
    openHash("#v=1&u=m&f=Test~destroyer~BR~26.8224~1100~9~0~0~0~1~0~0~0~15");
  });
  it("keeps one per kind of disc", () => {
    saveDisc(id);
    const newer = ownId(destroyer, { ...shifted, clScale: shifted.clScale - 0.02 });
    saveDisc(newer);
    saveDisc(ownId(DISCS.teebird!, DISCS.teebird!.adjust));
    expect(ownDiscs.value.map((d) => d.id).sort()).toEqual(
      [newer, ownId(DISCS.teebird!, DISCS.teebird!.adjust)].sort(),
    );
    for (const d of ownDiscs.value) forgetDisc(d.id);
    expect(ownDiscs.value).toEqual([]);
  });
  it("offers a disc that is in use, also when nobody saved it", () => {
    setDisc(id);
    expect(entries.value[0]!.discId).toBe(id);
    expect(ownDiscs.value.map((d) => d.id)).toEqual([id]);
  });
  it("drops what it cannot read", () => {
    expect(readOwn(null)).toEqual([]);
    expect(readOwn("{")).toEqual([]);
    expect(readOwn('{"a":1}')).toEqual([]);
    expect(readOwn(JSON.stringify([id, id, 3, null, "destroyer", "zone.1.2.3"]))).toEqual([id]);
  });
});
