import { useEffect, useRef, useState } from "preact/hooks";
import { DEFAULT_DISC_ID, DISC_TYPES, DISCS, shortName } from "../../data/discs";
import {
  type FieldThrow,
  problemsOf,
  RELEASE_KEYS,
  type ReleaseKey,
  releaseField,
  slopeField,
  temperatureField,
} from "../../data/validation/fieldThrows";
import { units } from "../../state/store";
import { Segmented } from "../Segmented";
import { NumInput } from "./bits";

export const blankThrow = (label: string): FieldThrow => ({
  id: 0,
  label,
  discId: DEFAULT_DISC_ID,
  release: {
    speedMs: null,
    spinRpm: null,
    launchDeg: null,
    noseDeg: null,
    hyzerDeg: null,
    wobbleDeg: null,
  },
  throwType: "backhand",
  hand: "right",
  unread: {},
  windMs: 0,
  windFromDeg: 0,
  temperatureC: 15,
  uphillPct: 0,
  distanceM: null,
  sideM: null,
  airS: null,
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
    if (k === "wobbleDeg" && v === null) return !!t.unread.wobbleDeg;
    return v === null || v < f.min - 1e-9 || v > f.max + 1e-9;
  }).map((k) => releaseField(k).label.toLowerCase());
  if (t.throwType === null) open.push("throw type");
  if (t.hand === null) open.push("hand");
  if (t.discId === null) open.push("disc");
  const inRange = (v: number | null, f: typeof slopeField) =>
    v !== null && v >= f.min - 1e-9 && v <= f.max + 1e-9;
  if (!inRange(t.temperatureC, temperatureField)) open.push("temperature");
  if (!inRange(t.uphillPct, slopeField)) open.push("slope ahead");
  // from the start, not from what is typed, so that typing does not close it
  const airOpen =
    start.temperatureC !== 15 || start.uphillPct !== 0 || (tried && /temperature|slope/.test(open.join()));

  const setValue = (key: ReleaseKey, v: number | null) => {
    const unread = { ...t.unread };
    delete unread[key];
    setT({ ...t, release: { ...t.release, [key]: v }, unread });
  };
  const setAir = (key: "temperatureC" | "uphillPct", v: number | null) => {
    const unread = { ...t.unread };
    delete unread[key];
    setT({ ...t, [key]: v, unread });
  };
  return (
    <form
      class="sheet"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        if (open.length > 0) return;
        // the form has no boxes for wind and landing, so what could not be read there stays noted
        const { windFromDeg, distanceM, sideM } = t.unread;
        const unread = JSON.parse(JSON.stringify({ windFromDeg, distanceM, sideM }));
        onSave({ ...t, label: t.label.trim() || start.label, unread });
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
        <div class="fld">
          <label for="throw-disc">Disc</label>
          <select
            id="throw-disc"
            value={t.discId ?? ""}
            onChange={(e) => {
              const unread = { ...t.unread };
              delete unread.disc;
              setT({ ...t, discId: e.currentTarget.value || null, unread });
            }}
          >
            {t.discId === null && <option value="">Choose a disc</option>}
            {DISC_TYPES.filter(([type]) => Object.values(DISCS).some((d) => d.type === type)).map(
              ([type, typeTitle]) => (
                <optgroup key={type} label={typeTitle}>
                  {Object.values(DISCS)
                    .filter((d) => d.type === type)
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        {shortName(d)}
                      </option>
                    ))}
                </optgroup>
              ),
            )}
          </select>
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
              unread={start.unread[key]}
              hint={key === "wobbleDeg" ? `${f.hint}. Empty: not known` : f.hint}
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
      <details class="own-air" open={airOpen}>
        <summary>Temperature and slope</summary>
        <div class="fields">
          <NumInput
            label={temperatureField.label}
            kind="temperature"
            value={t.temperatureC}
            min={temperatureField.min}
            max={temperatureField.max}
            digits={0}
            empty={15}
            unread={start.unread.temperatureC}
            onChange={(v) => setAir("temperatureC", v)}
          />
          <NumInput
            label={slopeField.label}
            kind="slope"
            value={t.uphillPct}
            min={slopeField.min}
            max={slopeField.max}
            digits={0}
            empty={0}
            unread={start.unread.uphillPct}
            hint="Uphill is positive, downhill negative"
            onChange={(v) => setAir("uphillPct", v)}
          />
        </div>
      </details>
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
