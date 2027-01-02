import { beforeEach, describe, expect, it, vi } from "vitest";
import { STARTER_THROW } from "../../src/state/fields";

/** One browser: what is kept is shared, the rest belongs to a tab. */
let disk: Map<string, string>;
let session: Map<string, string>;
const storage = (m: () => Map<string, string>) => ({
  getItem: (k: string) => m().get(k) ?? null,
  setItem: (k: string, v: string) => void m().set(k, v),
  removeItem: (k: string) => void m().delete(k),
  key: (i: number) => [...m().keys()][i] ?? null,
  get length() {
    return m().size;
  },
});
/** Loads the modules again, as a new tab does. */
async function tab(hash = "") {
  vi.resetModules();
  session = new Map();
  vi.stubGlobal("location", { hash, pathname: "/", search: "" });
  const store = await import("../../src/state/store");
  const out = {
    store,
    begin: await import("../../src/state/begin"),
    player: await import("../../src/state/player"),
    numbers: await import("../../src/state/numbers"),
  };
  store.start();
  return out;
}
type Tab = Awaited<ReturnType<typeof tab>>;
beforeEach(() => {
  disk = new Map();
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal("history", { replaceState: () => {} });
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("document", { hidden: false, addEventListener: () => {} });
  vi.stubGlobal(
    "localStorage",
    storage(() => disk),
  );
  vi.stubGlobal(
    "sessionStorage",
    storage(() => session),
  );
});

const own = { ...STARTER_THROW, speedMs: 21, spinRpm: 900, launchDeg: 7, hyzerDeg: 12, noseDeg: 2 };
const FRIEND = "#v=1&u=m&f=Friend~roc~BR~23~950~8~1~4~0~1~0~0~0~15";
const names = (t: Tab) => t.store.entries.value.map((e) => e.name);
const throwOf = (t: Tab) => t.store.ownRun.value.entry;

describe("what is read back", () => {
  it("is nothing when the text is missing, broken or not ours", async () => {
    const { begin } = await tab();
    for (const text of [
      null,
      "",
      "no json",
      "{",
      "null",
      "7",
      '"x"',
      "[]",
      "{}",
      '{"throw":3}',
      '{"throw":null}',
    ])
      expect(begin.readBegin(text)).toBeNull();
  });
  it("has numbers that are possible, and a disc that exists", async () => {
    const { begin } = await tab();
    const read = begin.readBegin(
      JSON.stringify({ discId: "no-such-disc", throw: { ...own, speedMs: 900, spinRpm: -5, hyzerDeg: 500 } }),
    )!;
    expect(read.throw.speedMs).toBeLessThanOrEqual(42);
    expect(read.throw.spinRpm).toBeGreaterThanOrEqual(100);
    expect(read.throw.hyzerDeg).toBeLessThanOrEqual(80);
    expect(read.throw.launchDeg).toBe(own.launchDeg);
    expect(read.discId).toBe("destroyer");
  });
  it("is what was written, in the next visit too, and gone when cleared", async () => {
    const a = await tab();
    const to = { discId: "roc", throw: { ...own, throwType: "forehand" as const, hand: "left" as const } };
    expect(a.begin.setBegin(to)).toBe(true);
    expect((await tab()).begin.begin.value).toEqual(to);
    a.begin.setBegin(null);
    expect((await tab()).begin.begin.value).toBeNull();
  });
  it("is recognised whatever order the keys are in, and only when every value is the same", async () => {
    const { begin } = await tab();
    const back = Object.fromEntries(Object.entries(own).reverse()) as typeof own;
    expect(begin.isBegin({ discId: "roc", throw: own })).toBe(false);
    begin.setBegin({ discId: "roc", throw: own });
    expect(begin.isBegin({ discId: "roc", throw: back })).toBe(true);
    expect(begin.isBegin({ discId: "buzzz", throw: own })).toBe(false);
    expect(begin.isBegin({ discId: "roc", throw: { ...own, noseDeg: 2.5 } })).toBe(false);
    expect((await tab()).begin.isBegin({ discId: "roc", throw: back })).toBe(true);
  });
});

describe("the start throw", () => {
  it("is the first throw of a visit with nothing kept", async () => {
    (await tab()).begin.setBegin({ discId: "roc", throw: own });
    for (const key of [...disk.keys()]) if (!key.includes(".start.")) disk.delete(key);
    const b = await tab();
    expect(b.store.entries.value).toHaveLength(1);
    expect(throwOf(b).discId).toBe("roc");
    expect(throwOf(b).throw).toEqual(own);
  });
  it("comes with the button for the standard throw, which can be undone", async () => {
    const a = await tab();
    const was = throwOf(a);
    a.begin.setBegin({ discId: "roc", throw: own });
    a.store.setStandardThrow();
    expect(throwOf(a).discId).toBe("roc");
    expect(throwOf(a).throw).toEqual(own);
    expect(throwOf(a).air).toEqual(was.air);
    expect(throwOf(a).ground).toEqual(was.ground);
    a.store.undo();
    expect(throwOf(a).discId).toBe(was.discId);
    expect(throwOf(a).throw).toEqual(was.throw);
  });
  it("is set by the button, gives the own numbers, and pressing again takes it away", async () => {
    const a = await tab();
    a.store.setDisc("roc");
    a.store.setThrow({ speedMs: 21, hyzerDeg: 12 });
    a.player.startWithThis();
    expect(a.begin.begin.value).toEqual({ discId: "roc", throw: throwOf(a).throw });
    expect(a.numbers.isMine(throwOf(a).throw)).toBe(true);
    expect(a.store.entries.value).toHaveLength(1);
    a.player.startWithThis();
    expect(a.begin.begin.value).toBeNull();
    expect((await tab()).begin.begin.value).toBeNull();
  });
});

describe("start with a throw from a friend's link", () => {
  /** a browser with this many own throws, then the friend's link in a second tab */
  async function visit(count: number) {
    const a = await tab();
    for (let i = 1; i < count; i++) a.store.addFlight();
    a.store.rename(a.store.entries.value[0]!.id, "Mine first");
    const mine = a.store.entries.value.map(({ name, discId, throw: t }) => ({ name, discId, throw: t }));
    const b = await tab(FRIEND);
    expect(names(b)).toEqual(["Friend"]);
    return { b, mine, friend: throwOf(b) };
  }
  const kept = (t: Tab) =>
    t.store.entries.value.map(({ name, discId, throw: how }) => ({ name, discId, throw: how }));

  it("brings the own throws back, and the shared one joins them", async () => {
    const { b, mine, friend } = await visit(2);
    b.player.startWithThis();
    expect(b.store.mine.value).toBeNull();
    expect(kept(b)).toEqual([...mine, { name: "Friend", discId: "roc", throw: friend.throw }]);
    expect(throwOf(b).name).toBe("Friend");
    expect(b.begin.begin.value).toEqual({ discId: "roc", throw: friend.throw });
    expect(b.numbers.isMine(friend.throw)).toBe(true);
    expect(b.store.notices.value).toEqual([]);
    // and they are all there in the next visit
    expect(names(await tab())).toEqual(names(b));
  });
  it("loses none of five own throws, and says that the shared one is not among them", async () => {
    const { b, mine, friend } = await visit(5);
    b.player.startWithThis();
    expect(kept(b)).toEqual(mine);
    expect(b.begin.begin.value).toEqual({ discId: "roc", throw: friend.throw });
    expect(b.store.notices.value).toHaveLength(1);
    expect(b.store.notices.value[0]).toMatch(/five throws/);
    expect(kept(await tab())).toEqual(mine);
  });
});
