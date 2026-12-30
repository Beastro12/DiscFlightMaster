import { useEffect, useRef, useState } from "preact/hooks";
import {
  type FieldThrow,
  problemsOf,
  RELEASE_KEYS,
  releaseField,
  type ReleaseKey,
} from "../../data/validation/fieldThrows";
import { units } from "../../state/store";
import { Segmented } from "../Segmented";
import { NumInput } from "./bits";

export const blankThrow = (label: string): FieldThrow => ({
  id: 0,
  label,
  release: {
    speedMs: null,
    spinRpm: null,
    launchDeg: null,
    noseDeg: null,
    hyzerDeg: null,
    wobbleDeg: 0,
  },
  throwType: "backhand",
  hand: "right",
  unread: {},
  windMs: 0,
  windFromDeg: 0,
  distanceM: null,
  sideM: null,
});

interface Props {
  title: string;
  start: FieldThrow;
  save: string;
  onSave: (t: FieldThrow) => void;
  onCancel: () => void;
}

/** Release values of one throw, typed by hand. */
export function ThrowForm({ title, start, save, onSave, onCancel }: Props) {
  const [t, setT] = useState(start);
  const [tried, setTried] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);

  const open: string[] = RELEASE_KEYS.filter((k) => {
    const f = releaseField(k);
    const v = t.release[k];
    return v === null || v < f.min - 1e-9 || v > f.max + 1e-9;
  }).map((k) => releaseField(k).label.toLowerCase());
  if (t.throwType === null) open.push("throw type");
  if (t.hand === null) open.push("hand");

  const setValue = (key: ReleaseKey, v: number | null) => {
    const unread = { ...t.unread };
    delete unread[key];
    setT({ ...t, release: { ...t.release, [key]: v }, unread });
  };
  return (
    <form
      class="sheet"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        if (open.length === 0) onSave({ ...t, label: t.label.trim() || start.label, unread: {} });
      }}
    >
      <h3 ref={heading} tabIndex={-1}>
        {title}
      </h3>
      {start.id !== 0 &&
        problemsOf(start, units.value).map((p) => (
          <p key={p} class="bad">
            {p}
          </p>
        ))}
      <div class="fields">
        <div class="fld">
          <label for="throw-name">Name</label>
          <input
            id="throw-name"
            type="text"
            maxLength={40}
            autocomplete="off"
            value={t.label}
            onInput={(e) => setT({ ...t, label: e.currentTarget.value })}
          />
        </div>
        {RELEASE_KEYS.map((key) => {
          const f = releaseField(key);
          return (
            <NumInput
              key={key}
              label={f.label}
              kind={f.kind as "speed" | "spin" | "angle"}
              value={t.release[key]}
              min={f.min}
              max={f.max}
              digits={f.kind === "spin" ? 0 : 1}
              empty={key === "wobbleDeg" ? 0 : null}
              unread={start.unread[key]}
              hint={f.hint}
              onChange={(v) => setValue(key, v)}
            />
          );
        })}
      </div>
      <div class="row">
        <Segmented
          label="Throw type"
          value={t.throwType ?? ("" as never)}
          options={[
            ["backhand", "Backhand"],
            ["forehand", "Forehand"],
          ]}
          onChange={(throwType) => setT({ ...t, throwType })}
        />
        <Segmented
          label="Throwing hand"
          value={t.hand ?? ("" as never)}
          options={[
            ["right", "Right hand"],
            ["left", "Left hand"],
          ]}
          onChange={(hand) => setT({ ...t, hand })}
        />
      </div>
      {tried && open.length > 0 && (
        <p class="bad" role="alert">
          Fill in or correct: {open.join(", ")}.
        </p>
      )}
      <div class="row">
        <button type="submit" class="primary">
          {save}
        </button>
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
