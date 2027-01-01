/**
 * "What should I work on?" judged as a player would: known advice for typical players, one answer only when it is sure,
 * and words that say the same as the numbers.
 */
import { describe, expect, it } from "vitest";
import { DISCS } from "../../src/data/discs";
import { LEVEL, type ThrowInput } from "../../src/physics";
import {
  type Advice,
  advise,
  deciding,
  FIELD_SPEED,
  type Goal,
  middleOf,
  ranked,
  TYPICAL_STEP,
  verdict,
  WORTH,
} from "../../src/state/advice";
import { aimWords, gainOf, stepOf, titleOf } from "../../src/state/advicetext";
import { DEFAULT_AIR, STARTER_THROW } from "../../src/state/fields";

const MPH = 0.44704;
function ask(goal: Goal, patch: Partial<ThrowInput> = {}, disc = "destroyer"): Advice {
  const question = {
    goal,
    throw: { ...STARTER_THROW, ...patch },
    air: DEFAULT_AIR,
    ground: LEVEL,
    step: TYPICAL_STEP,
  };
  let last: Advice | null = null;
  for (const a of advise(question, DISCS[disc]!)) last = a ?? last;
  return last!;
}
const BEGINNER = { speedMs: 45 * MPH, spinRpm: 850, noseDeg: 3, launchDeg: 9, hyzerDeg: 8, wobbleDeg: 5 };
const FAST = { speedMs: 70 * MPH, spinRpm: 1400, noseDeg: -2, launchDeg: 9, hyzerDeg: 15, wobbleDeg: 3 };

describe("farther", () => {
  const a = ask("farther", BEGINNER);
  it("says more speed to a slow arm with a fast disc, and better angles first", () => {
    const { top } = verdict(a);
    expect(top.map((e) => e.key)).toEqual(["speedMs"]);
    // a disc that is too fast for the arm has to be thrown flatter, and that is worth more than one step of speed
    expect(a.best!.hyzerDeg).toBeLessThan(0);
    expect(middleOf(a.best!.gain).low).toBeGreaterThan(5);
  });
  it("counts speed once as players report it and once as the model says", () => {
    const speed = a.effects.find((e) => e.key === "speedMs")!;
    const both = deciding(speed, "farther");
    expect(both).toHaveLength(2 * a.of);
    expect(Math.min(...both)).toBeCloseTo(FIELD_SPEED * TYPICAL_STEP.speedMs, 6);
    expect(Math.max(...both)).toBeGreaterThan(1.3 * Math.min(...both));
  });
  it("never ranks the wobble, and does not train what is aimed", () => {
    expect(ranked(a).at(-1)!.key).toBe("wobbleDeg");
    expect(a.effects.map((e) => e.key)).not.toContain("hyzerDeg");
  });
});

describe("straighter", () => {
  it("gives an aim that lands the throw on the line, and less fade for work", () => {
    const a = ask("straighter", { speedMs: 52 * MPH, noseDeg: 1.5 }, "wraith");
    expect(a.aimDeg).toBeGreaterThan(5);
    expect(verdict(a).top[0]!.key).toBe("noseDeg");
    expect(verdict(a).top[0]!.by).toBeLessThan(0);
  });
  it("names nothing when the same step helps one disc and harms another", () => {
    const a = ask("straighter", FAST);
    const { top } = verdict(a);
    for (const e of top) expect(middleOf(deciding(e, a.goal)).low).toBeGreaterThan(-WORTH);
    expect(top).toHaveLength(0);
  });
});

describe("more even", () => {
  it("says a steadier nose at full power, and a steadier throw is never wider", () => {
    const a = ask("even");
    expect(verdict(a).top.map((e) => e.key)).toEqual(["noseDeg"]);
    expect(a.cloud).toHaveLength(32);
    expect(a.scatterM).toBeGreaterThan(5);
    for (const e of a.effects) expect(middleOf(deciding(e, a.goal)).low).toBeGreaterThan(-WORTH);
  });
});

describe("words", () => {
  const e = { ...ask("straighter").effects.find((x) => x.key === "hyzerDeg")!, by: -2 };
  it("speaks of anhyzer from level on", () => {
    expect(titleOf(e, { ...STARTER_THROW, hyzerDeg: 8 }, "farther")).toBe("Less hyzer");
    expect(titleOf(e, { ...STARTER_THROW, hyzerDeg: 0 }, "farther")).toBe("More anhyzer");
    expect(titleOf({ ...e, by: 2 }, { ...STARTER_THROW, hyzerDeg: -5 }, "farther")).toBe("Less anhyzer");
    expect(titleOf(e, STARTER_THROW, "even")).toBe("Steadier hyzer");
  });
  it("shows the step with its values", () => {
    const t = { ...STARTER_THROW, hyzerDeg: 8 };
    expect(stepOf({ ...e, patch: { hyzerDeg: 6 } }, t, "farther", "metric")).toBe("8.0° to 6.0°");
    expect(stepOf({ ...e, by: 3 }, t, "even", "metric")).toBe("±1.5° instead of ±3.0°");
  });
  it.each([
    [2, 3, "2 to 3 m farther"],
    [2.2, 1.8, "2 m farther"],
    [0.2, 3, "Up to 3 m farther"],
    [-2, 3, "2 m shorter to 3 m farther"],
    [-3, -0.2, "Up to 3 m shorter"],
    [-3, -2, "2 to 3 m shorter"],
    [-0.3, 0.4, "Next to nothing"],
  ])("says %d to %d as: %s", (low, high, words) => {
    expect(gainOf({ low, high }, "farther", "metric").replaceAll("\u00a0", " ")).toBe(words);
  });
  it("names the side of an aim", () => {
    expect([0, 8, -3].map((v) => aimWords(v, "metric"))).toEqual(["straight", "8.0° right", "3.0° left"]);
  });
});
