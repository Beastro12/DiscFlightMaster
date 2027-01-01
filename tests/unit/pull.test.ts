/**
 * The landing that is pulled. The throw that is found has to land where it was pulled to, or say that nothing does, and
 * then nothing may: a slow search over all values is the judge. Written down before the first run: shorter and to the
 * turning side can be reached with angles alone, farther and to the fading side needs power or aim.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DISCS } from "../../src/data/discs";
import type { AirInput, GroundInput, ThrowInput } from "../../src/physics";
import { TYPICAL_STEP } from "../../src/state/advice";
import { DEFAULT_AIR, DEFAULT_GROUND, fieldOf, PLACES } from "../../src/state/fields";
import type { PullJob } from "../../src/state/pull";
import {
  answerer,
  type Free,
  landsAt,
  type Pull,
  type PullAnswer,
  pulled,
  THERE,
} from "../../src/state/pull";

vi.stubGlobal("matchMedia", () => ({ matches: false }));
vi.stubGlobal("window", globalThis);
// no workers here: the page then looks for itself, between two pictures
vi.stubGlobal("Worker", undefined);
const store = await import("../../src/state/store");
const pulling = await import("../../src/state/pulling");

const LINK = "#v=1&u=m&f=Test~destroyer~BR~26.9~1270~5.5~0.5~8.5~4.5~1~0~0~0~15";
beforeEach(() => {
  store.openHash(LINK);
  store.auto.value = false;
});
const own = (): ThrowInput => store.ownRun.value.entry.throw;
const ask = (disc: string, o: Partial<ThrowInput> = {}, place: Partial<Pull> = {}): Pull => ({
  disc: DISCS[disc]!,
  own: { ...own(), ...o },
  air: DEFAULT_AIR,
  ground: DEFAULT_GROUND,
  units: "metric",
  ...place,
});
/** Metres ahead and to the left of where the throw lands now. */
function pullBy(q: Pull, free: Free, dx: number, dy: number) {
  const at = landsAt(q, q.own);
  const to = { x: at.x + dx, y: at.y + dy };
  return { to, found: pulled(q, free, to) };
}

describe("the throw for a pulled landing", () => {
  for (const disc of ["destroyer", "roadrunner", "buzzz", "aviar"])
    it(`lands there, flown by hand with the numbers as they are shown: ${disc}`, () => {
      const q = ask(disc);
      let reached = 0;
      for (const free of ["angles", "power"] as const)
        for (const [dx, dy] of [
          [0, -10],
          [-15, 0],
          [0, 10],
        ] as const) {
          const { to, found } = pullBy(q, free, dx, dy);
          const t = found.throw;
          // nothing else moved, and every number is one that can be typed
          const may = free === "angles" ? ["launchDeg", "hyzerDeg"] : ["aimDeg", "speedMs", "spinRpm"];
          for (const key of Object.keys(t) as (keyof ThrowInput)[])
            if (!may.includes(key)) expect(t[key], key).toBe(q.own[key]);
          for (const key of ["launchDeg", "hyzerDeg", "aimDeg"] as const) {
            expect(t[key]).toBeCloseTo(Number(t[key].toFixed(1)), 9);
            const [low, high] = fieldOf(key).slide;
            expect(t[key]).toBeGreaterThanOrEqual(low);
            expect(t[key]).toBeLessThanOrEqual(high);
          }
          const lands = landsAt(q, t);
          expect(Math.hypot(lands.x - to.x, lands.y - to.y)).toBeCloseTo(found.off, 6);
          if (found.off <= THERE) reached++;
        }
      expect(reached).toBeGreaterThanOrEqual(5);
    });

  it("says no only when a slow search over everything finds nothing nearer", () => {
    const q = ask("destroyer");
    const at = landsAt(q, q.own);
    const all: { x: number; y: number; t: ThrowInput }[] = [];
    for (let launchDeg = -5; launchDeg <= 25; launchDeg += 2)
      for (let hyzerDeg = -30; hyzerDeg <= 50; hyzerDeg += 4) {
        const t = { ...q.own, launchDeg, hyzerDeg };
        all.push({ ...landsAt(q, t, true), t });
      }
    for (const [dx, dy] of [
      [0, 10],
      [10, 0],
      [20, 15],
    ] as const) {
      const to = { x: at.x + dx, y: at.y + dy };
      const found = pulled(q, "angles", to);
      expect(found.off).toBeGreaterThan(3);
      const far = (s: { x: number; y: number }) => Math.hypot(s.x - to.x, s.y - to.y);
      const near = [...all].sort((a, b) => far(a) - far(b)).slice(0, 3);
      const best = Math.min(...near.map((n) => pulled(q, "angles", to, n.t, true).off));
      expect(found.off - best).toBeLessThan(1);
    }
  });

  it("goes the way a player expects", () => {
    const q = ask("destroyer");
    const right = pullBy(q, "angles", 0, -10).found.throw;
    expect(right.hyzerDeg).toBeLessThan(q.own.hyzerDeg - 2);
    const shorter = pullBy(q, "power", -15, 0).found.throw;
    expect((shorter.speedMs - q.own.speedMs) * 3.6).toBeLessThan(-3);
    expect(shorter.spinRpm).toBeLessThan(q.own.spinRpm);
    const farther = pullBy(q, "power", 8, 0).found.throw;
    expect((farther.speedMs - q.own.speedMs) * 3.6).toBeGreaterThan(1);
    expect(farther.speedMs * 3.6).toBeCloseTo(Math.round(farther.speedMs * 36) / 10, 6);
    const left = pullBy(q, "power", 0, 10).found.throw;
    expect(left.aimDeg).toBeLessThan(-3);
  });

  it("does not buy the last half metre with a lot of power", () => {
    // this disc flies as far with more speed as with less, and a search for the exact spot asked for 18 km/h more
    const q = ask("mamba");
    const { found } = pullBy(q, "power", 0, 25);
    expect(found.off).toBeLessThanOrEqual(THERE);
    expect(Math.abs(found.throw.speedMs - q.own.speedMs) * 3.6).toBeLessThan(4);
    expect(found.throw.aimDeg).toBeLessThan(-15);
  });

  it("is mirrored for the other hand and the other side of the body", () => {
    for (const other of [{ hand: "left" }, { throwType: "forehand" }] as const)
      for (const free of ["angles", "power"] as const) {
        const a = pullBy(ask("teebird"), free, -5, -10).found.throw;
        const b = pullBy(ask("teebird", other), free, -5, 10).found.throw;
        expect([b.launchDeg, b.hyzerDeg, b.speedMs]).toEqual([a.launchDeg, a.hyzerDeg, a.speedMs]);
        expect(b.aimDeg).toBeCloseTo(-a.aimDeg, 9);
      }
  });

  it("works on slopes, over hills, in wind and between trees", () => {
    const winds: AirInput[] = [0, 180, 90].map((windFromDeg) => ({ ...DEFAULT_AIR, windMs: 6, windFromDeg }));
    const places: { name: string; air: AirInput; ground: GroundInput }[] = [
      ...winds.map((air) => ({ name: `wind from ${air.windFromDeg}`, air, ground: DEFAULT_GROUND })),
      ...PLACES.filter((p) => ["Downhill", "Uphill", "Over a hill", "Wooded hole"].includes(p.name)),
    ];
    expect(places.length).toBe(7);
    for (const { name, air, ground } of places) {
      const q = ask("destroyer", {}, { air, ground });
      const { found, to } = pullBy(q, "angles", 0, -12);
      expect(found.off, name).toBeLessThanOrEqual(THERE);
      const lands = landsAt(q, found.throw);
      expect(Math.hypot(lands.x - to.x, lands.y - to.y), name).toBeLessThanOrEqual(THERE);
    }
  });

  it("does not jump while the landing is pulled slowly", () => {
    const q = ask("destroyer");
    const at = landsAt(q, q.own);
    let last = q.own;
    for (let i = 1; i <= 36; i++) {
      const r = Math.min(10, i);
      const a = Math.PI + (Math.max(0, i - 10) / 26) * Math.PI;
      const to = { x: at.x + r * Math.cos(a), y: at.y + r * Math.sin(a) };
      const { throw: t } = pulled(q, "angles", to, last, true);
      expect(Math.abs(t.launchDeg - last.launchDeg) / TYPICAL_STEP.launchDeg, `step ${i}`).toBeLessThan(3);
      expect(Math.abs(t.hyzerDeg - last.hyzerDeg) / TYPICAL_STEP.hyzerDeg, `step ${i}`).toBeLessThan(3);
      last = t;
    }
  });

  it("keeps the throw it was pulled to when it is let go", () => {
    // seen on a film: 14 m to the right the line was a high throw, and turned into a low one at the moment of letting go
    const q = ask("destroyer");
    const at = landsAt(q, q.own);
    for (const [dx, dy] of [
      [-2, -14],
      [-15, -10],
    ] as const) {
      let t = q.own;
      const to = (i: number) => ({ x: at.x + (dx * i) / 8, y: at.y + (dy * i) / 8 });
      for (let i = 1; i <= 8; i++) t = pulled(q, "angles", to(i), t, true).throw;
      const end = pulled(q, "angles", to(8), t);
      expect(end.off).toBeLessThanOrEqual(THERE);
      expect(Math.abs(end.throw.launchDeg - t.launchDeg)).toBeLessThan(1);
      expect(Math.abs(end.throw.hyzerDeg - t.hyzerDeg)).toBeLessThan(2);
    }
  });

  it("gives every number in mph to one decimal as well", () => {
    const q = ask("destroyer", {}, { units: "imperial" });
    const mph = pullBy(q, "power", -15, 0).found.throw.speedMs / 0.44704;
    expect(mph).toBeCloseTo(Math.round(mph * 10) / 10, 6);
  });

  it("answers only the newest question", async () => {
    const got: PullAnswer[] = [];
    const answer = answerer((a) => got.push(a), 1);
    const q = ask("destroyer");
    const at = landsAt(q, q.own);
    const job = (id: number, dy: number): PullJob => ({
      q,
      free: "angles",
      to: { x: at.x, y: at.y + dy },
      last: q.own,
      quick: true,
      id,
    });
    answer(job(1, -5));
    answer(job(2, -8));
    await vi.waitFor(() => expect(got).toHaveLength(1), 5000);
    expect(got[0]!.id).toBe(2);
  });
});

describe("pulling", () => {
  const settled = () =>
    vi.waitFor(
      () => {
        const p = pulling.pulling.value;
        expect(p?.busy).toBe(null);
        expect(p?.other).not.toBe(null);
      },
      { timeout: 15_000, interval: 20 },
    );
  const drag = (dx: number, dy: number) => {
    const { to } = pulling.pulling.value!;
    pulling.pullSpot({ x: to.x + dx, y: to.y + dy });
    pulling.settlePull();
  };
  let end = () => {};
  beforeEach(() => {
    end();
    end = pulling.watchPull();
  });

  it("changes the throw, waits for Throw, and puts all of it back", async () => {
    const before = own();
    store.camera.value = "flight";
    pulling.startPull();
    expect(store.camera.value).toBe("above");
    drag(0, -10);
    // before the first answer it must not say that nothing has to change
    const early = pulling.pullWords(pulling.pulling.value!, store.ownRun.value, "metric", "");
    expect(early).toBe("10\u00a0m further right\u2026");
    await settled();
    expect(own().hyzerDeg).toBeLessThan(before.hyzerDeg - 2);
    expect(store.playing.value).toBe(false);
    expect(store.adjusting.value).toBe(false);
    expect(store.time.value).toBe(0);
    const p = pulling.pulling.value!;
    const words = pulling.pullWords(p, store.ownRun.value, "metric", "");
    expect(words).toMatch(/^10\u00a0m further right: launch 5\.5 to [\d.]+°, hyzer 8\.5 to [\d.−]+°/);
    pulling.undoPull();
    expect(own()).toEqual(before);
    expect(store.camera.value).toBe("flight");
    expect(pulling.pulling.value).toBe(null);
  });

  it("says what is missing when angles alone do not get there, and the other button does", async () => {
    pulling.startPull();
    drag(0, 10);
    await settled();
    let p = pulling.pulling.value!;
    const words = pulling.pullWords(p, store.ownRun.value, "metric", "");
    expect(words).toMatch(
      /at this power launch and hyzer get no nearer than \d+\u00a0m\. This does: aim [\d.]+° left/,
    );
    pulling.setFree("power");
    await settled();
    p = pulling.pulling.value!;
    expect(p.found.off).toBeLessThanOrEqual(THERE);
    expect(own().hyzerDeg).toBe(8.5);
    expect(own().aimDeg).toBeLessThan(-3);
  });

  it("ends with any other change, and with the throw", async () => {
    for (const other of [
      () => store.setThrow({ noseDeg: 2 }),
      () => store.setAir({ windMs: 3 }),
      () => store.setDisc("buzzz"),
      () => store.togglePlay(),
      () => store.setPreview(false),
    ]) {
      store.openHash(LINK);
      store.setPreview(true);
      pulling.startPull();
      expect(pulling.pulling.value).not.toBe(null);
      other();
      await Promise.resolve();
      expect(pulling.pulling.value).toBe(null);
    }
    store.setPreview(true);
  });

  it("leaves nothing held when it ends before the answer is there", async () => {
    pulling.startPull();
    pulling.pullSpot({ x: 100, y: 10 });
    expect(store.adjusting.value).toBe(true);
    pulling.endPull();
    expect(store.adjusting.value).toBe(false);
    const now = own();
    await new Promise((r) => setTimeout(r, 300));
    expect(own()).toBe(now);
  });

  it("flies at once in auto mode and stays open for the next pull", async () => {
    store.auto.value = true;
    pulling.startPull();
    drag(-10, 0);
    await vi.waitFor(() => expect(store.playing.value).toBe(true), 5000);
    await Promise.resolve();
    expect(pulling.pulling.value).not.toBe(null);
    store.rewind();
  });

  it("is closed during a flight, for a secret result and for a shot from the list", () => {
    store.togglePlay();
    pulling.startPull();
    expect(pulling.pulling.value).toBe(null);
    store.rewind();
    store.setPreview(false);
    pulling.startPull();
    expect(pulling.pulling.value).toBe(null);
    store.setPreview(true);
  });
});
