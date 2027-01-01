import { useId, useRef, useState } from "preact/hooks";
import { parseNumber } from "../data/validation/csv";
import { clampTo, type Field } from "../state/fields";
import { adjusting, holdForChange, replay, units } from "../state/store";
import { quantity } from "../state/units";
import { flipped, SignButton } from "./SignButton";

interface Props {
  field: Field;
  value: number;
  /** the value this throw started with */
  start: number;
  onChange: (si: number) => void;
  /** plain-language reading of the value, such as "headwind" */
  reading?: string;
}

/** Slider and number box for one value. Works in the shown unit, stores SI. */
export function NumberField({ field, value, start, onChange, reading }: Props) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const q = quantity(field.kind, units.value);
  const imperialHeight = field.kind === "height" && units.value === "imperial";
  const step = imperialHeight ? field.step * (field.step >= 10 ? 4 : 2.5) : field.step;
  const [low, high] = field.slide.map((si) => Math.round(q.toShown(si) / step) * step) as [number, number];
  const round = (si: number) => Number(q.toShown(si).toFixed(field.digits)) + 0;
  const shown = round(value);
  const [note, setNote] = useState<string | null>(null);
  // a drag can fire several times per picture; one flight per picture is enough
  const waiting = useRef<{ frame: number; value: number } | null>(null);
  const drag = (si: number) => {
    holdForChange();
    if (waiting.current) {
      waiting.current.value = si;
      return;
    }
    const frame = requestAnimationFrame(() => {
      const last = waiting.current!.value;
      waiting.current = null;
      onChange(last);
    });
    waiting.current = { frame, value: si };
  };
  const release = () => adjusting.value && replay();
  const commit = (text: string) => {
    setDraft(null);
    if (Number(text) === shown) return; // nothing changed, so keep the exact value behind the rounded one
    const n = parseNumber(text, false);
    if (n?.unit !== "") {
      setNote("That is not a number, so nothing changed");
      return;
    }
    const si = clampTo(field, q.toSi(n.value));
    const limited = Math.abs(q.toShown(si) - n.value) > 1e-6;
    setNote(limited ? `Limited to ${round(si)} ${q.unit}` : null);
    onChange(si);
    replay();
  };
  return (
    <div class="number">
      <span class="what">
        <span class="name">
          <label for={id}>{field.label}</label>
          {value !== start && (
            <button
              type="button"
              class="undo"
              aria-label={`Reset ${field.label.toLowerCase()} to ${round(start)} ${q.unit}`}
              title="Back to the starting value"
              onClick={() => {
                setNote(null);
                onChange(start);
                replay();
              }}
            >
              <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
                <path
                  d="M3 2v4h4M3.4 6A5.5 5.5 0 1 1 2.6 9.5"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.8"
                />
              </svg>
              {round(start)}
            </button>
          )}
        </span>
        <span id={`${id}-hint`} class={note || reading || field.telling ? "hint" : "hint known"}>
          {note ?? reading ?? field.hint}
        </span>
      </span>
      <span class="box">
        <input
          id={id}
          type="text"
          inputMode="decimal"
          autocomplete="off"
          value={draft ?? String(shown)}
          aria-describedby={`${id}-hint`}
          onFocus={(e) => e.currentTarget.select()}
          onInput={(e) => {
            setNote(null);
            setDraft(e.currentTarget.value);
          }}
          onBlur={(e) => draft !== null && commit(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit(e.currentTarget.value);
            if (e.key === "Escape") setDraft(null);
            if (e.key === "ArrowUp" || e.key === "ArrowDown") {
              e.preventDefault();
              setDraft(null);
              // step from what is typed, not from the value before it
              const typed = draft === null ? null : parseNumber(draft, false);
              const from = typed?.unit === "" ? typed.value : shown;
              onChange(clampTo(field, q.toSi(from + (e.key === "ArrowUp" ? step : -step))));
            }
          }}
        />
        {field.min < 0 && (
          <SignButton
            label={field.label}
            onClick={() => (draft === null ? commit(flipped(String(shown))) : setDraft(flipped(draft)))}
          />
        )}
        <span aria-hidden="true">{q.unit}</span>
      </span>
      <input
        type="range"
        aria-label={field.label}
        aria-valuetext={`${shown} ${q.unit}${reading ? `, ${reading}` : ""}`}
        min={low}
        max={high}
        step={step}
        value={shown}
        onInput={(e) => drag(clampTo(field, q.toSi(e.currentTarget.valueAsNumber)))}
        onChange={release}
        onPointerUp={release}
        onBlur={release}
      />
    </div>
  );
}
