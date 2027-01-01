import { describe, expect, it } from "vitest";
import { DISCS } from "../../src/data/discs";
import { bag, findDiscs, inBag, readBag, toggleBag } from "../../src/state/bag";

const names = (words: string, type: Parameters<typeof findDiscs>[1] = null) =>
  findDiscs(words, type).map((d) => d.id);

describe("the bag", () => {
  it("starts with a disc of every kind, and keeps only discs there are", () => {
    const first = readBag(null);
    expect(new Set(first.map((id) => DISCS[id]!.type)).size).toBe(4);
    expect(readBag("not json")).toEqual(first);
    expect(readBag('{"a":1}')).toEqual(first);
    expect(readBag('["buzzz","judge","buzzz",7,"constructor"]')).toEqual(["buzzz"]);
    // emptied on purpose stays empty
    expect(readBag("[]")).toEqual([]);
  });
  it("takes a disc in and out again", () => {
    const before = bag.value.map((d) => d.id);
    expect(inBag("wraith")).toBe(false);
    toggleBag("wraith");
    expect(bag.value.map((d) => d.id)).toContain("wraith");
    toggleBag("wraith");
    expect(bag.value.map((d) => d.id)).toEqual(before);
    toggleBag("judge");
    expect(inBag("judge")).toBe(false);
  });
});

describe("the search", () => {
  it("finds by name, maker, kind and speed", () => {
    expect(names("fire")).toEqual(["firebird"]);
    expect(names("  INNOVA  tern ")).toEqual(["tern"]);
    expect(names("-4")).toEqual(["roadrunner"]);
    expect(names("latitude").length).toBeGreaterThan(1);
    expect(names("", "putter")).toContain("aviar");
    expect(names("destroyer", "putter")).toEqual([]);
    expect(names("").length).toBe(Object.keys(DISCS).length);
  });
});
