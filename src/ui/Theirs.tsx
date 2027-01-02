import { useState } from "preact/hooks";
import { startWithThis } from "../state/player";
import { backToMine, keepShared, lineup, mine, panel, told } from "../state/store";
import { phone } from "./layout";

/**
 * A link is open: one line that says so, because the list of throws is out of sight. It decides nothing, can be
 * closed, and never lies over a control: upright under the buttons, sideways with the words in the lower corner.
 * Not while shots are lined up: then another throw is in front than the one these buttons mean.
 */
export function TheirsLine({ held }: { held: "upright" | "sideways" }) {
  if (!mine.value || lineup.value || told.value || (phone.value ?? "upright") !== held || panel.value)
    return null;
  return (
    <div class="notices theirs">
      <p>Throws from a link</p>
      <button type="button" onClick={startWithThis}>
        Start with this throw
      </button>
      <button type="button" onClick={backToMine}>
        Back to my throws
      </button>
      <button type="button" class="shut" aria-label="Close this line" onClick={() => (told.value = true)}>
        <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
          <path d="m4 4 12 12M16 4 4 16" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" />
        </svg>
      </button>
    </div>
  );
}

/** The same with the list of throws, where it stays. Giving up the own throws takes a second tap. */
export function TheirsChoice() {
  const [sure, setSure] = useState(false);
  if (!mine.value) return null;
  const own = mine.value.flights.length;
  return (
    <div class="theirs-choice">
      <p>
        {sure
          ? `This deletes your own ${own === 1 ? "throw" : `${own} throws`}.`
          : "These throws came from a link. Your own are kept."}
      </p>
      <div class="notice-actions">
        {sure ? (
          <>
            <button type="button" onClick={keepShared}>
              Delete mine, keep these
            </button>
            <button type="button" onClick={() => setSure(false)}>
              Cancel
            </button>
          </>
        ) : (
          <>
            <button type="button" onClick={backToMine}>
              Back to my throws
            </button>
            <button type="button" onClick={() => setSure(true)}>
              Keep these instead
            </button>
          </>
        )}
      </div>
    </div>
  );
}
