import { effect } from "@preact/signals";
import { useEffect } from "preact/hooks";
import { bare } from "../state/look";
import { readText, writeText } from "../state/saved";
import {
  activeRun,
  endLineup,
  isOpen,
  lineup,
  openTab,
  panel,
  pick,
  type Run,
  runs,
  setVisible,
  showAllThrows,
  showOnly,
  type Tab,
  tab,
  trial,
  tryStep,
  units,
} from "../state/store";
import { show } from "../state/units";
import { AimPad } from "./AimPad";
import { Eye } from "./Eye";
import { LineSettings, ThrowerSwitch } from "./Lines";
import { Down, Popover } from "./Popover";
import { Dots, NAMES, Sheet } from "./Sheet";

const KEY = "discflightmaster.panel";
const isTab = (t: string | null): t is Tab => t === "more" || NAMES.some(([k]) => k === t);

/** What lies on the field of a wide window: the throws at the left, the parts of the settings at the right. */
export function Desk() {
  // as it was left: open at the same part, or closed. Written at once, also when the page is closed right after it
  useEffect(() => {
    const was = readText(KEY);
    if (isTab(was) && !panel.value) openTab(was);
    return effect(() => void writeText(KEY, panel.value ? tab.value : "closed"));
  }, []);
  if (bare.value)
    return (
      <button type="button" class="glass unbare" title="Key H" onClick={() => (bare.value = false)}>
        Show the buttons
      </button>
    );
  return (
    <>
      <Chips />
      <Tools />
      {!lineup.value && <AimPad />}
      {panel.value && <Sheet />}
    </>
  );
}

/** One word for each part of the settings. The word that is lit closes it again. */
function Tools() {
  const open = panel.value ? tab.value : null;
  const press = (t: Tab) => () => {
    if (open === t) panel.value = false;
    else openTab(t);
  };
  return (
    <nav class="tools tray" aria-label="Settings and results">
      {NAMES.map(([key, name]) => (
        <button
          key={key}
          type="button"
          class="glass"
          data-last={tab.value === key ? "" : undefined}
          // the yellow button is called Throw as well
          aria-label={key === "throw" ? "Throw settings" : undefined}
          aria-expanded={open === key}
          onClick={press(key)}
        >
          {name}
        </button>
      ))}
      <button
        type="button"
        class="glass more"
        aria-label="More"
        title="Units, share, backup, accuracy"
        data-last={tab.value === "more" ? "" : undefined}
        aria-expanded={open === "more"}
        onClick={press("more")}
      >
        <Dots />
      </button>
    </nav>
  );
}

const far = (run: Run) => (isOpen(run) ? show("distance", units.value, run.flight.summary.carryM) : "\u2013");

/** A chip for each throw: number, colour, distance, and an eye for its line. */
function Chips() {
  const list = runs.value;
  const { entry: front } = activeRun.value;
  const fixed = lineup.value !== null;
  const hidden = list.filter((r) => !r.entry.visible).length;
  const others = list.filter((r) => r.entry.visible && r.entry.id !== front.id).length;
  return (
    <div class="chips tray" role="group" aria-label="Throws on the field">
      {list.map((run) => {
        const { entry, style } = run;
        const on = entry.id === front.id;
        return (
          <div
            key={entry.id}
            class={`throw-chip${on ? " on" : ""}${entry.visible ? "" : " off"}`}
            style={{ "--run": style.color, "--on-run": style.ink }}
          >
            <button
              type="button"
              class="pick-throw"
              aria-pressed={on}
              aria-label={`Show throw ${entry.slot + 1}: ${entry.name}`}
              title={`${entry.name}${list.length > 1 && !fixed ? ". Double click: only this one" : ""}`}
              onClick={() => pick(entry.id)}
              onDblClick={() => !fixed && showOnly(entry.id)}
            >
              <span class="badge">{entry.slot + 1}</span>
              {far(run)}
            </button>
            {!fixed && (
              <button
                type="button"
                class="eye"
                aria-pressed={entry.visible}
                aria-label={`Line of throw ${entry.slot + 1}: ${entry.name}`}
                title={entry.visible ? "Hide this line" : "Show this line"}
                onClick={() => setVisible(entry.id, !entry.visible)}
              >
                <Eye open={entry.visible} />
              </button>
            )}
          </div>
        );
      })}
      {fixed && (
        <button type="button" class="glass" onClick={endLineup}>
          Back to my throws
        </button>
      )}
      {trial.value && (
        <button type="button" class="glass" onClick={() => tryStep(null)}>
          Back to my throw
        </button>
      )}
      {/* one place for both, so that the row keeps its width and nothing else slides under the pointer */}
      {!fixed && (hidden > 0 || others > 0) && (
        <button
          type="button"
          class="glass all-throws"
          onClick={() => (hidden > 0 ? showAllThrows() : showOnly(front.id))}
        >
          {hidden > 0 ? "Show all" : "Hide others"}
        </button>
      )}
      <Popover
        label={
          <>
            Lines
            <Down />
          </>
        }
      >
        {() => (
          <>
            <LineSettings />
            <ThrowerSwitch />
          </>
        )}
      </Popover>
    </div>
  );
}
