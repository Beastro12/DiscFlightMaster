import { beforeEach, describe, expect, it, vi } from "vitest";
import { DISCS } from "../../src/data/discs";
import { simulate } from "../../src/physics";
import { DEFAULT_AIR, DEFAULT_GROUND, STARTER_THROW } from "../../src/state/fields";
import { lineWords, missOf, missWords } from "../../src/state/lines";
import { ENOUGH, fromThrows, isMine, readNumbers, setNumbers, typical } from "../../src/state/numbers";
import { choose, nameOf, type Option, TYPES } from "../../src/state/options";
import { changed, gradesOf, noneSafe } from "../../src/state/order";
import { mandoBy } from "../../src/state/place";
import { enterMine, player, saveMine, setThrowType, throwMine } from "../../src/state/player";
import {
  CIRCLE,
  finished,
  lookAgain,
  type Shot,
  type Situation,
  shotsAt,
  TYPICAL_SPREAD,
} from "../../src/state/shots";
import * as store from "../../src/state/store";
import { sideShort, sideSpan } from "../../src/state/units";

vi.stubGlobal("matchMedia", () => ({ matches: false }));
const LINK = "#v=1&u=m&f=Test~destroyer~BR~26.8224~1100~9~0~0~0~1~0~0~0~15";
beforeEach(() => void store.openHash(LINK));

const q: Situation = {
  disc: DISCS.teebird!,
  throw: STARTER_THROW,
  air: DEFAULT_AIR,
  ground: { ...DEFAULT_GROUND, basketM: 70 },
  spread: TYPICAL_SPREAD,
};

describe("shots for a basket", () => {
  const shots = shotsAt(q);
  it("are of different kinds, best first, and the planned throw ends at the basket", () => {
    expect(new Set(shots.map((s) => s.kind)).size).toBe(shots.length);
    expect(shots.length).toBeGreaterThan(2);
    for (const [i, s] of shots.entries()) {
      if (i) expect(s.chance).toBeLessThanOrEqual(shots[i - 1]!.chance);
      expect(finished(q, s).away).toBeLessThan(CIRCLE);
      expect(s.power).toBeLessThanOrEqual(1);
    }
  });
  it("looked at again give the same answer every time, and a worse one in a wind they were not made for", () => {
    const once = finished(q, shots[0]!);
    expect(finished(q, shots[0]!)).toEqual(once);
    expect(lookAgain(q, once).chance).toBe(once.chance);
    const windy = lookAgain({ ...q, air: { ...q.air, windMs: 8, windFromDeg: 0 } }, once);
    expect(windy.chance).toBeLessThan(once.chance - 0.1);
    expect(windy.throw).toEqual(once.throw);
  });
});

describe("the five that are shown", () => {
  const shot = (
    type: Option["type"],
    kind: Option["kind"],
    discId: string,
    chance: number,
    away = 1,
  ): Option => ({
    type,
    kind,
    discId,
    chance,
    away,
    middle: 5,
    power: 1,
    trees: 0,
    holds: 1,
    misses: [],
    path: { start: 0, swing: 0, peak: 5 },
    throw: STARTER_THROW,
  });
  const all = [
    shot("backhand", "hyzer", "destroyer", 0.9),
    shot("backhand", "hyzer", "teebird", 0.8),
    shot("backhand", "hyzer", "aviar", 0.7),
    shot("forehand", "turnover", "destroyer", 0.3),
    shot("backhand", "flex", "teebird", 0.2),
    shot("forehand", "hyzer", "teebird", 0.95, 30),
  ];
  it("show different ways first, then the next best disc, and nothing that does not get there", () => {
    const list = choose(all, null, null);
    expect(list.map((o) => o.chance)).toEqual([0.8, 0.9, 0.7, 0.3, 0.2]);
    expect(new Set(list.map(nameOf)).size).toBe(3);
  });
  it("name the slower disc first among equals, and before that the one that does not hang on the exact disc", () => {
    const at = (discId: string, chance: number, holds = 1) => ({
      ...shot("backhand", "hyzer", discId, chance),
      holds,
    });
    const names = (list: Option[]) => choose(list, null, null).map((o) => o.discId);
    expect(names([at("destroyer", 0.99), at("teebird", 0.95), at("aviar", 0.9)])).toEqual([
      "aviar",
      "teebird",
      "destroyer",
    ]);
    expect(names([at("destroyer", 0.9), at("aviar", 0.9, 0.5)])).toEqual(["destroyer", "aviar"]);
    expect(names([at("destroyer", 0.9), at("aviar", 0.7)])).toEqual(["destroyer", "aviar"]);
    // the same disc: what leaves some power
    const [all, less] = [1, 0.9].map((power) => ({ ...at("destroyer", 0.9), power }));
    expect(choose([all!, { ...less!, type: "forehand" }], null, null).map((o) => o.power)).toEqual([0.9, 1]);
  });
  it("say it in words: no second best that is only luck", () => {
    const grades = (...chances: number[]) => gradesOf(chances.map((chance) => ({ chance })));
    expect(grades(0.9, 0.95, 0.7, 0.3)).toEqual(["Best here", "About equal", "Less likely", "Long shot"]);
    expect([noneSafe([{ chance: 0.4 }]), noneSafe([{ chance: 0.4 }, { chance: 0.6 }])]).toEqual([
      true,
      false,
    ]);
    expect([changed(0.5, 0.65), changed(0.5, 0.7), changed(0.9, 0.1)]).toEqual([
      null,
      "More likely than before",
      "Less likely than before",
    ]);
  });
  it("keep to the wish", () => {
    expect(choose(all, "forehand", null).map(nameOf)).toEqual(["Forehand turnover"]);
    expect(choose(all, null, "flex").map((o) => o.discId)).toEqual(["teebird"]);
    expect(choose(all, "backhand", "straight")).toEqual([]);
  });
  it("say how far is missing when nothing gets there", () => {
    const short = all.map((o, i) => ({ ...o, away: 20 + i }));
    expect(choose(short, null, null)).toEqual([short[0]]);
  });
});

describe("how a shot is told", () => {
  it("tells the line, and the same words the other way round for the other hand", () => {
    const ground = { ...DEFAULT_GROUND, basketM: 70, basketSideM: 10 };
    const air = { ...DEFAULT_AIR, windMs: 5, windFromDeg: 90 };
    const right = { ...q, ground, air };
    const left = {
      ...q,
      throw: { ...q.throw, hand: "left" as const },
      ground: { ...ground, basketSideM: -10 },
      air: { ...air, windFromDeg: 270 },
    };
    const [a, b] = [right, left].map((s) => shotsAt(s).map((shot) => finished(s, shot)));
    const turned = (text: string) => text.replace(/left|right/g, (w) => (w === "left" ? "right" : "left"));
    const words = (s: Shot) =>
      `${s.kind}: ${lineWords(s.path, s.throw.hyzerDeg, "metric")}. ${missWords(s.misses)}`;
    expect(a!.length).toBeGreaterThan(1);
    expect(b!.map((s) => s.chance)).toEqual(a!.map((s) => s.chance));
    expect(b!.map(words)).toEqual(a!.map((s) => turned(words(s))));
  });
  it("names the start, the swing, the height and the hyzer", () => {
    const say = (start: number, swing: number, hyzer: number) =>
      lineWords({ start, swing, peak: 10 }, hyzer, "metric").replaceAll("\u00a0", " ");
    expect(say(30, -17, 30)).toBe("Starts 30° right, swings 17 m out, 10 m high, much hyzer");
    expect(say(-8, -9, -14)).toBe("Starts 8° left, swings 9 m right, 10 m high, anhyzer");
    expect(say(0.4, 1, 2)).toBe("Starts at the basket, 10 m high, released flat");
    // nothing to start at without one
    expect(lineWords({ start: 0.4, swing: 1, peak: 10 }, 2, "metric", false)).toMatch(
      /^Starts straight ahead, /,
    );
  });
  it("says where the bad ones go", () => {
    const spots = (n: number, past: number, left: number) =>
      Array.from({ length: n }, () => ({ past, left }));
    const near = spots(80, 1, 1);
    expect(missWords(missOf([...near, ...spots(15, -30, 2), ...spots(5, 2, 30)]))).toBe(
      "Misses mostly short",
    );
    expect(missWords(missOf([...near, ...spots(10, -30, 2), ...spots(9, 2, 30)]))).toBe(
      "Misses short or left",
    );
    expect(
      missWords(
        missOf([...near, ...[-1, 1].flatMap((k) => [...spots(5, 30 * k, 0), ...spots(5, 0, 30 * k)])]),
      ),
    ).toBe("Misses on all sides");
  });
});

describe("my numbers", () => {
  it("survive what is broken, and keep to what is possible", () => {
    const first = readNumbers(null);
    expect(first).toEqual({ backhand: typical("backhand"), forehand: typical("forehand") });
    for (const text of ["no json", "null", "7", '{"backhand":3}']) expect(readNumbers(text)).toEqual(first);
    const read = readNumbers(
      '{"backhand":{"speedMs":900,"spread":{"noseDeg":-4,"aimDeg":99}},"forehand":{"used":false}}',
    );
    expect(read.backhand.speedMs).toBeLessThan(50);
    expect(read.backhand.spread.noseDeg).toBe(0);
    expect(read.backhand.spread.aimDeg).toBeLessThan(20);
    expect(read.forehand.used).toBe(false);
  });
  it("come from measured throws: the middle, and a spread that one bad throw cannot pull away", () => {
    const list = Array.from({ length: 21 }, (_, i) => ({ speedMs: 20 + 0.1 * (i - 10), noseDeg: null }));
    list[0]!.speedMs = 5;
    const mine = fromThrows(list, "backhand")!;
    expect(mine.speedMs).toBeCloseTo(20, 1);
    expect(mine.spread.speedMs).toBeGreaterThan(0.5);
    expect(mine.spread.speedMs).toBeLessThan(0.9);
    expect(mine.noseDeg).toBe(typical("backhand").noseDeg);
    expect(fromThrows(list.slice(0, ENOUGH - 1), "backhand")).toBeNull();
  });
  it("are thrown with one tap, and follow the throw type while they are untouched", () => {
    enterMine("backhand", { speedMs: 25 });
    throwMine("backhand");
    expect(isMine(store.ownRun.value.entry.throw)).toBe(true);
    setThrowType("forehand");
    // no own forehand yet: what this backhand is worth there, not the forehand of somebody else
    expect(store.ownRun.value.entry.throw.speedMs).toBeCloseTo(25 * 0.91, 1);
    setThrowType("backhand");
    expect(store.ownRun.value.entry.throw.speedMs).toBe(25);
    setThrowType("forehand");
    store.setThrow({ speedMs: 20 });
    setThrowType("backhand");
    expect(store.ownRun.value.entry.throw.speedMs).toBe(20);
    saveMine();
    expect(isMine(store.ownRun.value.entry.throw)).toBe(true);
    setNumbers("backhand", typical("backhand"));
  });
});

describe("whose numbers the shots are for", () => {
  const speed = () => TYPES.map((type) => player.value[type].speedMs * 3.6);
  it("the throw on the field until own ones are entered, and then those", () => {
    store.openHash("#v=1&u=m&f=Friend~destroyer~BR~26~1100~9~0~0~0~1~0~0~0~15");
    store.setThrow({ speedMs: 70 / 3.6 });
    expect(speed()[0]).toBeCloseTo(70, 1);
    expect(speed()[1]).toBeCloseTo(63.7, 1);
    store.setThrow({ throwType: "forehand", speedMs: 60 / 3.6 });
    expect(speed()[1]).toBeCloseTo(60, 1);
    enterMine("backhand", { speedMs: 90 / 3.6 });
    store.setThrow({ throwType: "backhand", speedMs: 50 / 3.6 });
    expect(speed()[0]).toBeCloseTo(90, 1);
    expect(speed()[1]).toBeCloseTo(81.9, 1);
    setNumbers("backhand", typical("backhand"));
    expect(speed()[0]).toBeCloseTo(50, 1);
  });
  it("are not weaker because a shot for a basket was thrown softer", () => {
    store.openHash("#v=1&u=m&f=A~destroyer~BR~26~1100~9~0~0~0~1~0~0~0~15");
    store.setGround({ basketM: 50 });
    store.throwForIt();
    expect(store.ownRun.value.entry.throw.speedMs).toBeLessThan(25);
    expect(speed()[0]).toBeCloseTo(26 * 3.6, 1);
  });
});

describe("shots side by side on the field", () => {
  const line = ["teebird", "buzzz", "aviar"].map((discId, i) => ({
    key: discId,
    name: `Shot ${i + 1}`,
    discId,
    throw: { ...STARTER_THROW, aimDeg: i },
  }));
  const names = () => store.runs.value.map((r) => r.entry.name);
  it("take the place of the own throws, which stay as they are", () => {
    const own = store.entries.value;
    store.lineUp(line);
    expect(names()).toEqual(["Shot 1", "Shot 2", "Shot 3"]);
    store.pick(store.runs.value[1]!.entry.id);
    expect(store.activeRun.value.entry.name).toBe("Shot 2");
    expect(store.ownRun.value.entry).toBe(own[0]);
    // another wind: they fly there too
    const calm = store.activeRun.value.flight.summary.carryM;
    store.setAir({ windMs: 8, windFromDeg: 0 });
    expect(names()).toHaveLength(3);
    expect(store.activeRun.value.flight.summary.carryM).toBeLessThan(calm - 3);
    // a new list keeps the one in front, also when it has moved
    store.lineUp([line[1]!, line[0]!]);
    expect(store.activeRun.value.entry.name).toBe("Shot 2");
    store.endLineup();
    expect(names()).toEqual(["Test"]);
    expect(store.entries.value[0]!.throw).toBe(own[0]!.throw);
  });
  it("end when the own throw is changed, and the one in front can be kept", () => {
    store.lineUp(line);
    store.setThrow({ hyzerDeg: 3 });
    expect(names()).toEqual(["Test"]);
    store.lineUp(line);
    store.addFlight();
    expect(store.lineup.value).toBeNull();
    expect(names()).toHaveLength(2);
    expect(store.activeRun.value.entry.discId).toBe("teebird");
    store.lineUp(line);
    store.openTab("throw");
    expect(names()).toHaveLength(2);
    store.lineUp([]);
    expect(names()).toHaveLength(2);
  });
});

describe("the mando", () => {
  const far = { ...DEFAULT_GROUND, basketM: 70, mandoM: 40 };
  const path = (...points: [x: number, y: number][]) =>
    ({ samples: points.map(([x, y]) => ({ x, y })) }) as unknown as Parameters<typeof mandoBy>[1];
  it("is passed on its outer side: left of a post that stands left, right of one that stands right", () => {
    // y is to the left, mandoSideM to the right
    expect(mandoBy({ basketM: 0, mandoM: 0, mandoSideM: 0 }, path([0, 0], [50, 0]))).toBeNull();
    expect(mandoBy({ basketM: 0, mandoM: 40, mandoSideM: -10 }, path([0, 0], [50, 15]))).toBeCloseTo(2);
    expect(mandoBy({ basketM: 0, mandoM: 40, mandoSideM: -10 }, path([0, 0], [50, 0]))).toBeCloseTo(-10);
    expect(mandoBy({ basketM: 0, mandoM: 40, mandoSideM: 10 }, path([0, 0], [50, -15]))).toBeCloseTo(2);
    expect(mandoBy({ basketM: 0, mandoM: 40, mandoSideM: 10 }, path([0, 0], [50, 15]))).toBeCloseTo(-22);
    expect(mandoBy({ basketM: 0, mandoM: 40, mandoSideM: 10 }, path([0, 0], [30, -15]))).toBe(
      Number.NEGATIVE_INFINITY,
    );
    // behind the basket it is in nobody's way
    expect(mandoBy({ basketM: 35, mandoM: 40, mandoSideM: 10 }, path([0, 0], [35, 0]))).toBeNull();
  });
  it("leaves only shots that go round it, and fewer throws that work", () => {
    const open = shotsAt({ ...q, ground: { ...far, mandoM: 0 } });
    const round = shotsAt({ ...q, ground: { ...far, mandoSideM: -8 } });
    expect(round.length).toBeGreaterThan(0);
    for (const s of round) {
      const flight = simulate(s.throw, q.disc, q.air, { ground: far });
      expect(mandoBy({ ...far, mandoSideM: -8 }, flight)).toBeGreaterThan(-0.5);
    }
    expect(round[0]!.chance).toBeLessThan(open[0]!.chance);
  });
  it("has an answer on ice too, where every disc slides", () => {
    expect(shotsAt({ ...q, ground: { ...far, mandoSideM: -5, cover: "ice" } }).length).toBeGreaterThan(0);
  });
  it("finds nothing round a post that no line gets round, and the button still throws", () => {
    const ground = { ...far, mandoSideM: -40 };
    expect(shotsAt({ ...q, ground })).toEqual([]);
    store.setGround(ground);
    store.throwForIt();
    expect(mandoBy(ground, store.ownRun.value.flight)).toBeLessThan(0);
  });
});

describe("the side in words", () => {
  const say = (low: number, high: number) => [
    sideSpan("metric", { low, high }).replaceAll("\u00a0", " "),
    sideShort("metric", { low, high }),
  ];
  it("names left and right, and never a minus", () => {
    expect(say(5, 30)).toEqual(["5 to 30 m left", "5\u201330 L"]);
    expect(say(-30, -5)).toEqual(["5 to 30 m right", "5\u201330 R"]);
    expect(say(-8, 4)).toEqual(["8 m right to 4 m left", "8 R\u20134 L"]);
    expect(say(-0.2, 0.2)).toEqual(["on line", "0"]);
    expect(say(-5, 0)).toEqual(["0 to 5 m right", "0\u20135 R"]);
  });
});
