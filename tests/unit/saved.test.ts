import { beforeEach, describe, expect, it, vi } from "vitest";

/** One browser with any number of tabs: what is kept is shared, the rest belongs to a tab. */
let disk: Map<string, string>;
let full = false;
const storage = (m: () => Map<string, string>) => ({
  getItem: (k: string) => m().get(k) ?? null,
  setItem: (k: string, v: string) => {
    if (full) throw new Error("QuotaExceededError");
    m().set(k, v);
  },
  removeItem: (k: string) => void m().delete(k),
  key: (i: number) => [...m().keys()][i] ?? null,
  get length() {
    return m().size;
  },
});
interface Tab {
  session: Map<string, string>;
  front: () => void;
  [module: string]: unknown;
}
let session: Map<string, string>;
/** Loads the modules again, as a new tab does. `front` is what happens when somebody turns to this tab. */
async function tab(hash = "", own = new Map<string, string>()) {
  vi.resetModules();
  const looks: (() => void)[] = [];
  const listen = (_: string, f: () => void) => void looks.push(f);
  session = own;
  vi.stubGlobal("location", { hash, pathname: "/", search: "" });
  vi.stubGlobal("history", { replaceState: () => {} });
  vi.stubGlobal("addEventListener", (e: string, f: () => void) => e === "focus" && listen(e, f));
  vi.stubGlobal("document", { hidden: false, addEventListener: () => {} });
  const store = await import("../../src/state/store");
  const out = {
    store,
    bag: await import("../../src/state/bag"),
    numbers: await import("../../src/state/numbers"),
    discs: await import("../../src/state/owndiscs"),
    field: await import("../../src/ui/validation/fieldStore"),
    session: own,
    front: () => {
      session = own;
      for (const look of looks) look();
    },
  };
  store.start();
  return out satisfies Tab;
}
beforeEach(() => {
  disk = new Map();
  full = false;
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal(
    "localStorage",
    storage(() => disk),
  );
  vi.stubGlobal(
    "sessionStorage",
    storage(() => session),
  );
});

const release = { speedMs: 25, spinRpm: 1100, launchDeg: 9, noseDeg: 0, hyzerDeg: 5, wobbleDeg: 2 };
const measured = {
  ...{ label: "x", discId: "destroyer", release, throwType: "backhand", hand: "right", unread: {} },
  ...{ windMs: 0, windFromDeg: 0, temperatureC: 15, uphillPct: 0, distanceM: 90, sideM: 3 },
} as never;
const LINK = "#v=1&u=m&f=Friend~destroyer~BR~26~1100~9~0~0~0~1~0~0~0~15";
const names = (t: Awaited<ReturnType<typeof tab>>) => t.store.entries.value.map((e) => e.name);

describe("two tabs", () => {
  it("do not wipe what the other one saved, also when this one was asleep", async () => {
    const [a, b] = [await tab(), await tab()];
    a.field.addThrows(Array.from({ length: 10 }, () => measured));
    a.discs.saveDisc("destroyer.100.939.1086");
    a.numbers.setNumbers("backhand", { speedMs: 30 });
    a.bag.toggleBag("comet");
    b.field.addThrows([measured]);
    b.discs.saveDisc("buzzz.240.1000.1000");
    b.numbers.setNumbers("forehand", { speedMs: 24 });
    b.bag.toggleBag("tern");
    for (const t of [await tab(), b]) {
      expect(t.field.fieldThrows.value).toHaveLength(11);
      expect(new Set(t.field.fieldThrows.value.map((x) => x.id)).size).toBe(11);
      expect(t.discs.savedDiscs.value).toEqual(["buzzz.240.1000.1000", "destroyer.100.939.1086"]);
      expect(t.numbers.numbers.value.backhand.speedMs).toBe(30);
      expect(t.numbers.numbers.value.forehand.speedMs).toBe(24);
      expect(t.bag.inBag("comet") && t.bag.inBag("tern")).toBe(true);
    }
  });
  it("show the same throws as soon as one comes to the front", async () => {
    const [a, b] = [await tab(), await tab()];
    a.store.rename(a.store.activeId.value, "From tab A");
    a.store.addFlight();
    b.front();
    expect(names(b)).toEqual(names(a));
    b.store.setThrow({ hyzerDeg: 12 });
    expect(names(await tab())).toEqual(names(a));
  });
  it("keep a disc that this version cannot fly", async () => {
    disk.set("discflightmaster.owndiscs.v1", JSON.stringify(["destroyer.9999.1.1", "from-the-future"]));
    const a = await tab();
    expect(a.discs.savedDiscs.value).toEqual([]);
    a.discs.saveDisc("buzzz.240.1000.1000");
    expect(JSON.parse(disk.get("discflightmaster.owndiscs.v1")!)).toEqual([
      "buzzz.240.1000.1000",
      "destroyer.9999.1.1",
      "from-the-future",
    ]);
  });
  it("remember until the page closes when the browser refuses", async () => {
    const a = await tab();
    full = true;
    a.field.addThrows([measured]);
    a.field.addThrows([measured]);
    expect(a.field.fieldThrows.value).toHaveLength(2);
    expect(a.field.saveFailed.value).toBe(true);
  });
});

describe("a friend's link", () => {
  it("never takes the place of the own throws, not even with a full storage", async () => {
    const a = await tab();
    a.store.rename(a.store.activeId.value, "Mine");
    const before = disk.get("discflightmaster.v1");
    const own = new Map<string, string>();
    full = true;
    const b = await tab(LINK, own);
    expect(names(b)).toEqual(["Friend"]);
    full = false;
    b.store.setThrow({ hyzerDeg: 12 });
    expect(disk.get("discflightmaster.v1")).toBe(before);
    // a reload of that tab shows the friend's throws with the change, another tab the own ones
    const again = await tab("", own);
    expect(names(again)).toEqual(["Friend"]);
    expect(again.store.activeRun.value.entry.throw.hyzerDeg).toBe(12);
    expect(names(await tab())).toEqual(["Mine"]);
    again.front();
    again.store.backToMine();
    expect(names(again)).toEqual(["Mine"]);
    expect(names(await tab("", own))).toEqual(["Mine"]);
  });
  it("can be kept in place of the own throws", async () => {
    await tab();
    const b = await tab(LINK);
    b.store.keepShared();
    expect(names(await tab())).toEqual(["Friend"]);
  });
  it("gives back own throws that an older version had set aside", async () => {
    const a = await tab();
    a.store.rename(a.store.activeId.value, "Mine");
    disk.set("discflightmaster.v1.mine", disk.get("discflightmaster.v1")!);
    a.store.rename(a.store.activeId.value, "Friend's");
    const b = await tab();
    expect(names(b)).toEqual(["Friend's"]);
    expect(b.store.mine.value?.flights[0]?.name).toBe("Mine");
    expect(disk.has("discflightmaster.v1.mine")).toBe(false);
    expect(names(await tab())).toEqual(["Mine"]);
  });
});

describe("everything in one file", () => {
  it("comes back in another browser, in place of what is there", async () => {
    const a = await tab();
    a.store.rename(a.store.activeId.value, "Mine");
    a.field.addThrows([measured, measured]);
    a.numbers.setNumbers("backhand", { speedMs: 30 });
    a.bag.toggleBag("comet");
    const backup = await import("../../src/state/backup");
    const file = backup.toFile("2027-01-01");
    expect(backup.inWords((key) => disk.get(key))).toBe("1 throw, 2 measured throws, 0 own discs");
    const was = new Map(disk);
    disk = new Map([["discflightmaster.owndiscs.v1", '["destroyer.100.939.1086"]']]);
    const read = backup.fromFile(file)!;
    expect(read.saved).toBe("2027-01-01");
    full = true;
    expect(backup.putBack(read)).toBe(false);
    full = false;
    expect(backup.putBack(read)).toBe(true);
    expect(disk).toEqual(was);
    const b = await tab();
    expect(names(b)).toEqual(["Mine"]);
    expect(b.field.fieldThrows.value).toHaveLength(2);
  });
  it("takes no other file", async () => {
    const { fromFile } = await import("../../src/state/backup");
    for (const text of ["", "{}", "[]", "null", '{"app":"DiscFlightMaster"}', '{"app":"x","data":{"a":"b"}}'])
      expect(fromFile(text)).toBeNull();
    const other = '{"app":"DiscFlightMaster","data":{"someone.else":"1","discflightmaster.path":"off"}}';
    expect(fromFile(other)).toEqual({ saved: "", data: { "discflightmaster.path": "off" } });
  });
});

describe("nothing flies by itself", () => {
  it("unless auto mode was switched on, which an older version wrote down for everybody", async () => {
    disk.set("discflightmaster.auto", "on");
    const a = await tab();
    a.store.setThrow({ hyzerDeg: 3 });
    a.store.replay();
    a.store.newThrow();
    a.store.pick(a.store.entries.value[0]!.id);
    expect(a.store.playing.value).toBe(false);
    a.store.throwNow();
    expect(a.store.playing.value).toBe(true);
    a.store.auto.value = true;
    expect((await tab()).store.auto.value).toBe(true);
  });
});
