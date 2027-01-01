import { cleanName, MAX_FLIGHTS } from "../state/codec";
import {
  activeId,
  entries,
  isOpen,
  newThrow,
  ownRuns,
  pick,
  removeFlight,
  rename,
  setVisible,
  units,
} from "../state/store";
import { show } from "../state/units";
import { Undo } from "./Controls";
import { phone } from "./layout";
import { TheirsChoice } from "./Theirs";

/** Keeps the keyboard in the list: without this the focus would fall back to the page. */
const focusName = () =>
  requestAnimationFrame(() => document.querySelector<HTMLInputElement>(".flights li.active input")?.focus());

/** The list of throws to compare. Selecting one makes it the throw being edited. */
export function Flights() {
  const full = entries.value.length >= MAX_FLIGHTS;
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
                aria-pressed={entry.visible || active}
                aria-label={`Show ${entry.name}`}
                title={active ? "The selected throw is always shown" : "Show or hide"}
                disabled={active}
                onClick={() => setVisible(entry.id, !entry.visible)}
              >
                <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
                  <path
                    d="M1 10s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6Z"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.6"
                  />
                  <circle cx="10" cy="10" r="2.6" fill="currentColor" />
                  {!(entry.visible || active) && (
                    <path d="M3 17 17 3" stroke="currentColor" stroke-width="2" />
                  )}
                </svg>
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
      {phone.value && <Undo />}
      <button type="button" onClick={newThrow} disabled={full}>
        {full ? "Five throws is the limit" : "Copy to a new throw"}
      </button>
    </section>
  );
}
