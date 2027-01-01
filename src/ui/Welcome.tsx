import { effect, signal } from "@preact/signals";
import { useEffect } from "preact/hooks";
import { DISCS, shortName } from "../data/discs";
import { discOf } from "../data/discs/own";
import { activeRun, duration, openTab, panel, playing, type Tab, time, units } from "../state/store";
import { show } from "../state/units";

const KEY = "discflightmaster.met";
function met(): boolean {
  try {
    return localStorage.getItem(KEY) !== null;
  } catch {
    // without a memory it would come back at every visit
    return true;
  }
}
type Step = "waiting" | "open" | "gone";
const step = signal<Step>(met() ? "gone" : "waiting");
const leave = () => {
  step.value = "gone";
  try {
    localStorage.setItem(KEY, "1");
  } catch {
    // blocked storage: see above
  }
};

const WAYS: readonly (readonly [Tab, string])[] = [
  ["throw", "Set your own throw"],
  ["disc", `Pick one of ${Object.keys(DISCS).length} discs`],
  ["shots", "Which shot for a basket?"],
];

/**
 * On a phone the settings are out of sight, so a first visit gets one card: after the first throw has landed, not before,
 * because that throw is the best explanation. Who finds the settings alone never sees it.
 */
export function Welcome() {
  useEffect(
    () =>
      effect(() => {
        if (step.value !== "waiting") return;
        if (panel.value) leave();
        else if (!playing.value && time.value > 0 && time.value >= duration.value) step.value = "open";
      }),
    [],
  );
  if (step.value !== "open") return null;
  const { entry } = activeRun.value;
  return (
    <section class="welcome" aria-labelledby="welcome-title">
      <header>
        <h2 id="welcome-title">Your turn</h2>
        <button type="button" class="later" onClick={leave}>
          Look around
        </button>
      </header>
      <p>
        That was a {shortName(discOf(entry.discId))} at {show("speed", units.value, entry.throw.speedMs)}.
        Change anything and see what happens.
      </p>
      {WAYS.map(([to, name]) => (
        <button
          key={to}
          type="button"
          onClick={() => {
            leave();
            openTab(to);
          }}
        >
          {name}
        </button>
      ))}
    </section>
  );
}
