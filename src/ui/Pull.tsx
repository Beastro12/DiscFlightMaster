import { endPull, overMarker, pulling, pullWords, setFree, startPull, undoPull } from "../state/pulling";
import { atRest, panel, type Run, units } from "../state/store";
import { phone } from "./layout";
import { Segmented } from "./Segmented";

/** While the landing is pulled: what it takes to get there, which numbers may change for it, and the way out. */
export function PullCard({ run }: { run: Run }) {
  const p = pulling.value!;
  const start = phone.value
    ? "Slide anywhere on the field to move the landing"
    : "Pull the ring to where the disc should land";
  return (
    <div class="pull" role="group" aria-label="Pull the landing">
      <p role="status">{pullWords(p, run, units.value, start)}</p>
      <div class="pull-row">
        <Segmented
          label="What may change"
          value={p.free}
          options={[
            ["angles", "Launch and hyzer"],
            ["power", "Aim and power"],
          ]}
          onChange={setFree}
        />
        <button type="button" class="glass" title="Key Esc" onClick={undoPull}>
          Put it back
        </button>
        <button type="button" class="glass" onClick={endPull}>
          Done
        </button>
      </div>
    </div>
  );
}

/** Says what the marker under the mouse can do. */
export const PullHint = () =>
  overMarker.value ? <p class="met hint-pull">Click the marker to pull the landing to another spot</p> : null;

/** The same without a mouse: in the settings of the throw. */
export function PullStart() {
  return (
    <div class="for-it">
      <button
        type="button"
        disabled={!atRest.value || pulling.value !== null}
        onClick={() => {
          startPull();
          // on a phone the settings lie over the field
          if (phone.peek()) panel.value = false;
        }}
      >
        Pull the landing
      </button>
      <p class="hint">Move the landing to another spot, and see which throw gets there</p>
    </div>
  );
}
