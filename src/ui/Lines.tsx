import type { Signal } from "@preact/signals";
import { clearLines, frozen, groundLines, type Lines, lines, startLine } from "../state/look";
import { preview, setPreview, thrower, throwerReady } from "../state/store";
import { Segmented } from "./Segmented";

const WHICH: readonly (readonly [Lines, string])[] = [
  ["off", "Off"],
  ["trail", "Behind the disc"],
  ["whole", "Whole"],
];

interface SwitchProps {
  on: boolean;
  name: string;
  says: string;
  set: (on: boolean) => void;
}
function Switch({ on, name, says, set }: SwitchProps) {
  return (
    <label class="switch">
      <span>
        {name}
        <small>{says}</small>
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={on}
        aria-checked={on}
        onChange={(e) => set(e.currentTarget.checked)}
      />
    </label>
  );
}
const flip = (s: Signal<boolean>) => (on: boolean) => (s.value = on);

/** Which lines the field shows, and how clear they are. */
export function LineSettings() {
  return (
    <>
      <Segmented label="Lines" value={lines.value} options={WHICH} onChange={(l) => (lines.value = l)} />
      <Switch on={clearLines.value} name="Clear lines" says="Thick with a dark edge" set={flip(clearLines)} />
      <Switch
        on={frozen.value}
        name="Frozen discs"
        says="How it tilts, up to every half second"
        set={flip(frozen)}
      />
      <Switch
        on={groundLines.value}
        name="On the ground"
        says="The same path straight below"
        set={flip(groundLines)}
      />
      <Switch
        on={startLine.value}
        name="Before the changes"
        says="Dashed: how this throw started"
        set={flip(startLine)}
      />
      <Switch
        on={preview.value}
        name="Path before the throw"
        says={preview.value ? "You see where it will go" : "No path and no result until it has landed"}
        set={setPreview}
      />
    </>
  );
}

export function ThrowerSwitch() {
  if (!throwerReady.value) return null;
  return (
    <Switch
      on={thrower.value}
      name="Thrower"
      says={thrower.value ? "Runs up and throws. Not in auto mode" : "The disc flies by itself"}
      set={flip(thrower)}
    />
  );
}
