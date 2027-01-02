import { effect } from "@preact/signals";
import { useEffect } from "preact/hooks";
import { bare } from "../state/look";
import { readText, writeText } from "../state/saved";
import {
  activeRun,
  endLineup,
  isOpen,
  lineup,
  onField,
  openTab,
  panel,
  pick,
  type Run,
  runs,
  setVisible,
  showOnly,
  TABS,
  type Tab,
  tab,
  trial,
  tryStep,
  units,
} from "../state/store";
import { numberOf } from "../state/thrown";
import { show } from "../state/units";
import { AimPad } from "./AimPad";
import { Eye } from "./Eye";
import { LineSettings, ThrowerSwitch } from "./Lines";
import { OnFieldChoice } from "./OnField";
import { Down, Popover } from "./Popover";
import { type Button, buttonOf, Dots, NAMES, press, Sheet } from "./Sheet";

const KEY = "discflightmaster.panel";
const isTab = (t: string | null): t is Tab => TABS.some((k) => k === t);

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
  const last = buttonOf(tab.value);
  const open = panel.value ? last : null;
  const toggle = (b: Button) => () => {
    if (open === b) panel.value = false;
    else press(b);
  };
  return (
    <nav class="tools tray" aria-label="Settings and results">
      {NAMES.map(([key, name]) => (
        <button
          key={key}
          type="button"
          class="glass"
          data-last={last === key ? "" : undefined}
          // the yellow button is called Throw as well
          aria-label={key === "throw" ? "Throw settings" : undefined}
          aria-expanded={open === key}
          onClick={toggle(key)}
        >
          {name}
        </button>
      ))}
      <button
        type="button"
        class="glass more"
        aria-label="More"
        title="Units, share, backup, accuracy"
        data-last={last === "more" ? "" : undefined}
        aria-expanded={open === "more"}
        onClick={toggle("more")}
      >
        <Dots />
      </button>
    </nav>
  );
}

const far = (run: Run) => (isOpen(run) ? show("distance", units.value, run.flight.summary.carryM) : "\u2013");

/** Which throws lie on the field, and a chip for each: number, colour, distance. With all of them an eye for each line. */
function Chips() {
  const list = runs.value;
  const { entry: front } = activeRun.value;
  const fixed = lineup.value !== null;
  const all = onField.value === "all";
  return (
    <div class="chips tray" role="group" aria-label="Throws">
      <OnFieldChoice />
      {list.map((run) => {
        const { entry, style } = run;
        const on = entry.id === front.id;
        return (
          <div
            key={entry.id}
            class={`throw-chip${on ? " on" : ""}${(all ? entry.visible : on || onField.value === "last") ? "" : " off"}`}
            style={{ "--run": style.color, "--on-run": style.ink }}
          >
            <button
              type="button"
              class="pick-throw"
              aria-pressed={on}
              aria-label={`Show throw ${numberOf(entry)}: ${entry.name}`}
              title={`${entry.name}${run.past ? ". Click: throw it again" : all && list.length > 1 && !fixed ? ". Double click: only this one" : ""}`}
              onClick={() => pick(entry.id)}
              onDblClick={() => all && !fixed && showOnly(entry.id)}
            >
              <span class="badge">{numberOf(entry)}</span>
              {far(run)}
            </button>
            {all && !fixed && (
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
