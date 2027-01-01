import type { ComponentChildren } from "preact";
import { useEffect, useId, useRef, useState } from "preact/hooks";
import { parseNumber, readQuantity } from "../../data/validation/csv";
import { units } from "../../state/store";
import { type Kind, quantity } from "../../state/units";
import { flipped, SignButton } from "../SignButton";

/** Width of an element in pixels, so drawings keep readable text at every size. */
export function useWidth(max: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current!;
    const read = () => setWidth(Math.min(max, Math.floor(el.clientWidth)));
    read();
    const watch = new ResizeObserver(read);
    watch.observe(el);
    return () => watch.disconnect();
  }, [max]);
  return [ref, width] as const;
}

interface NumInputProps {
  label: string;
  kind: "distance" | "speed" | "spin" | "angle" | "temperature" | "slope";
  /** SI, null shows an empty box */
  value: number | null;
  min: number;
  max: number;
  digits: number;
  /** what an empty box means */
  empty?: number | null;
  /** text from a file that could not be read, shown for correction */
  unread?: string | undefined;
  hint?: string;
  /** null when the text is not usable */
  onChange: (si: number | null) => void;
}

/** A number box that can be empty. Nothing is corrected silently: what cannot be used is explained below it. */
export function NumInput(p: NumInputProps) {
  // a new unit means new text, so the box starts again
  return <Box key={units.value} {...p} />;
}

function Box({ label, kind, value, min, max, digits, empty = null, unread, hint, onChange }: NumInputProps) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(unread ?? null);
  const [left, setLeft] = useState(unread !== undefined);
  const q = quantity(kind as Kind, units.value);
  const shown = value === null ? "" : String(Number(q.toShown(value).toFixed(digits)) + 0);

  const limit = (si: number) => Number(q.toShown(si).toFixed(digits)).toLocaleString("en");
  const check = (si: number | null): string | null => {
    if (si === null) return "This is not a number that can be read.";
    if (si < min - 1e-9 || si > max + 1e-9)
      return `Use ${limit(min)} to ${limit(max)}${q.unit === "°" ? "°" : ` ${q.unit}`}.`;
    return null;
  };
  const read = (text: string): number | null => {
    if (text.trim() === "") return empty;
    if (kind !== "temperature" && kind !== "slope") return readQuantity(text, kind, q.toSi(1), false);
    // °F has its zero elsewhere, so a factor is not enough
    const n = parseNumber(text, false);
    return n && (n.unit === "" || n.unit === q.unit.toLowerCase()) ? q.toSi(n.value) : null;
  };
  const errorOf = (text: string) => (text.trim() === "" ? null : check(read(text)));

  const error = draft !== null ? errorOf(draft) : value === null ? null : check(value);
  const showError = error !== null && (left || draft === null);
  const typed = (text: string) => {
    setDraft(text);
    onChange(errorOf(text) ? null : read(text));
  };
  return (
    <div class="fld">
      <label for={id}>{label}</label>
      <span class="unitbox">
        <input
          id={id}
          type="text"
          inputMode="decimal"
          autocomplete="off"
          value={draft ?? shown}
          aria-invalid={showError}
          aria-describedby={showError || hint ? `${id}-note` : undefined}
          onInput={(e) => typed(e.currentTarget.value)}
          onFocus={() => setLeft(false)}
          onBlur={() => {
            setLeft(true);
            if (draft !== null && !errorOf(draft)) setDraft(null);
          }}
        />
        {min < 0 && <SignButton label={label} onClick={() => typed(flipped(draft ?? shown))} />}
        <span aria-hidden="true">{q.unit}</span>
      </span>
      {(showError || hint) && (
        <span id={`${id}-note`} class={showError ? "bad" : "hint"}>
          {showError ? error : hint}
        </span>
      )}
    </div>
  );
}

interface PickProps<T extends string> {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (v: T) => void;
  hint?: ComponentChildren;
  invalid?: boolean;
}

export function Pick<T extends string>({ label, value, options, onChange, hint, invalid }: PickProps<T>) {
  const id = useId();
  return (
    <div class="fld">
      <label for={id}>{label}</label>
      <select
        id={id}
        value={value}
        aria-invalid={invalid}
        aria-describedby={hint ? `${id}-note` : undefined}
        onChange={(e) => onChange(e.currentTarget.value as T)}
      >
        {options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
      {hint && (
        <span id={`${id}-note`} class={invalid ? "bad" : "hint"}>
          {hint}
        </span>
      )}
    </div>
  );
}

/** A wide table that scrolls inside its own box, also by keyboard. */
export function Wide({ label, children }: { label: string; children: ComponentChildren }) {
  return (
    // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolling box must be reachable by keyboard
    <div class="scroll" role="region" aria-label={label} tabIndex={0}>
      {children}
    </div>
  );
}
