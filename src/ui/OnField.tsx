import { lineup, onField, setOnField } from "../state/store";
import type { OnField } from "../state/thrown";
import { Down, Popover } from "./Popover";

const WAYS: readonly (readonly [OnField, string, string])[] = [
  ["one", "One", "Only the throw in hand. The others wait"],
  ["last", "Last 5", "The throw in hand flies. The four before it lie where they stopped"],
  ["all", "All", "Every throw you keep, all in the air at once"],
];
/** Shots side by side are not thrown one after the other. */
const ways = () => (lineup.value ? WAYS.filter(([way]) => way !== "last") : WAYS);
const now = () => (lineup.value && onField.value === "last" ? "all" : onField.value);

/** Which throws lie on the field, one click away. */
export function OnFieldChoice() {
  return (
    <div class="segmented on-field" role="group" aria-label="Throws on the field">
      {ways().map(([way, name, says]) => (
        <button
          key={way}
          type="button"
          // the list of discs has a button called All as well
          aria-label={way === "one" ? "One throw" : `${name} throws`}
          title={says}
          aria-pressed={way === now()}
          onClick={() => setOnField(way)}
        >
          {name}
        </button>
      ))}
    </div>
  );
}
/** The same on a phone: one button, and a sentence for each way. */
export function OnFieldMenu() {
  const name = WAYS.find(([way]) => way === now())![1];
  return (
    <Popover
      class="on-field"
      says={`Throws on the field: ${name}`}
      label={
        <>
          {name}
          <Down />
        </>
      }
    >
      {(close) =>
        ways().map(([way, title, says]) => (
          <button
            key={way}
            type="button"
            class="way"
            aria-pressed={way === now()}
            onClick={() => {
              setOnField(way);
              close();
            }}
          >
            <b>{title}</b>
            <small>{says}</small>
          </button>
        ))
      }
    </Popover>
  );
}
