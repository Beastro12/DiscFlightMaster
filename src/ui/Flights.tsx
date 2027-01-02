import { shortName } from "../data/discs";
import { discOf } from "../data/discs/own";
import { cleanName, MAX_FLIGHTS } from "../state/codec";
import {
  activeId,
  entries,
  isKept,
  isOpen,
  keepThrow,
  newThrow,
  onField,
  ownRun,
  ownRuns,
  pastRuns,
  pick,
  removeFlight,
  rename,
  setVisible,
  units,
} from "../state/store";
import { changeWords } from "../state/thrown";
import { show } from "../state/units";
import { Undo } from "./Controls";
import { Eye } from "./Eye";
import { TheirsChoice } from "./Theirs";

/** Keeps the keyboard in the list: without this the focus would fall back to the page. */
const focusName = () =>
  requestAnimationFrame(() => document.querySelector<HTMLInputElement>(".flights li.active input")?.focus());

/** The last five, the newest first: what was different from the throw before, and how far it went. */
function LastFive() {
  const list = [...pastRuns.value, ownRun.value].sort((a, b) => b.entry.no! - a.entry.no!);
  const full = entries.value.length >= MAX_FLIGHTS;
  return (
    <ul>
      {list.map((run, i) => {
        const { entry, flight, style, past } = run;
        const before = list[i + 1];
        const name = shortName(discOf(entry.discId));
        const kept = isKept(entry);
        return (
          <li
            key={entry.no}
            class={past ? "" : "active"}
            style={{ "--run": style.color, "--on-run": style.ink }}
          >
            <button
              type="button"
              class="pick"
              aria-pressed={!past}
              aria-label={`Take throw ${entry.no} in hand: ${name}`}
              title={past ? "Throw this one again" : undefined}
              onClick={() => pick(entry.id)}
            >
              {entry.no}
            </button>
            <p>
              {name}
              <small>
                {before
                  ? changeWords(before.entry, entry, units.value) || "The same throw"
                  : "The first of these"}
              </small>
            </p>
            <span class="carry">
              {isOpen(run) ? show("distance", units.value, flight.summary.carryM) : "\u2013"}
            </span>
            <button
              type="button"
              class="keep"
              aria-label={kept ? `Throw ${entry.no} is kept` : `Keep throw ${entry.no}`}
              title={
                full && !kept
                  ? "Five is the limit. Remove one under All first"
                  : "Puts it among the throws under All"
              }
              disabled={kept || full}
              onClick={() => keepThrow(run)}
            >
              {kept ? "Kept" : "Keep"}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** The list of throws to compare. Selecting one makes it the throw being edited. */
export function Flights() {
  const full = entries.value.length >= MAX_FLIGHTS;
  if (onField.value === "last")
    return (
      <section class="flights last" aria-label="Throws">
        <p class="hint">Each press of Throw is a new one here. Keep those you want to have later.</p>
        <LastFive />
        <Undo />
      </section>
    );
  return (
    <section class="flights" aria-label="Throws">
      <TheirsChoice />
      <ul>
        {ownRuns.value.map((run) => {
          const { entry, flight, style } = run;
          const active = entry.id === activeId.value;
          return (
            <li
              key={entry.id}
              class={active ? "active" : ""}
              style={{ "--run": style.color, "--on-run": style.ink }}
            >
              <button
                type="button"
                class="pick"
                aria-pressed={active}
                aria-label={`Edit throw ${entry.slot + 1}: ${entry.name}`}
                onClick={() => pick(entry.id)}
              >
                {entry.slot + 1}
              </button>
              {active ? (
                <input
                  aria-label="Name of this throw"
                  value={entry.name}
                  maxLength={30}
                  onInput={(e) => rename(entry.id, e.currentTarget.value)}
                  onBlur={(e) =>
                    rename(entry.id, cleanName(e.currentTarget.value) || `Throw ${entry.slot + 1}`)
                  }
                />
              ) : (
                <button
                  type="button"
                  class="name"
                  onClick={() => {
                    pick(entry.id);
                    focusName();
                  }}
                >
                  {entry.name}
                </button>
              )}
              <span class="carry">
                {isOpen(run) ? show("distance", units.value, flight.summary.carryM) : "\u2013"}
              </span>
              <button
                type="button"
                class="icon"
                aria-pressed={entry.visible}
                aria-label={`Show ${entry.name}`}
                title={entry.visible ? "Hide this line" : "Show this line"}
                onClick={() => setVisible(entry.id, !entry.visible)}
              >
                <Eye open={entry.visible} />
              </button>
              <button
                type="button"
                class="icon"
                aria-label={`Remove ${entry.name}`}
                title="Remove"
                disabled={entries.value.length === 1}
                onClick={() => {
                  removeFlight(entry.id);
                  focusName();
                }}
              >
                <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
                  <path d="m5 5 10 10M15 5 5 15" stroke="currentColor" stroke-width="2" />
                </svg>
              </button>
            </li>
          );
        })}
      </ul>
      <Undo />
      <button type="button" onClick={newThrow} disabled={full}>
        {full ? "Five throws is the limit" : "Copy to a new throw"}
      </button>
    </section>
  );
}
