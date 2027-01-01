import { signal } from "@preact/signals";
import { useEffect, useRef, useState } from "preact/hooks";
import { DEFAULT_DISC_ID, DISC_TYPES, DISCS, shortName } from "../../data/discs";
import { parseNumber } from "../../data/validation/csv";
import {
  type FieldThrow,
  MAX_AIR_S,
  MAX_DISTANCE,
  RELEASE_KEYS,
  type ReleaseKey,
  releaseField,
  windField,
} from "../../data/validation/fieldThrows";
import type { Hand, ThrowType } from "../../physics";
import { readText, writeText } from "../../state/saved";
import { units } from "../../state/store";
import { type Kind, quantity, type Units } from "../../state/units";
import { Segmented } from "../Segmented";
import { flipped, SignButton } from "../SignButton";
import { Pick, Wide } from "./bits";
import { addThrows, fieldThrows } from "./fieldStore";
import { blankThrow } from "./ThrowForm";
import { WIND_FROM } from "./wind";

/**
 * One row for each throw, for an evening in the field. Disc and wind stand once on top. What is typed is kept from the
 * first digit on: a phone closes a page that waits in a pocket.
 */
const KEY = "discflightmaster.typing.v1";

type Column = ReleaseKey | "distanceM" | "sideM" | "airS";
interface Col {
  key: Column;
  name: string;
  kind: Kind;
  min: number;
  max: number;
}
const ofRelease = (key: ReleaseKey, name: string): Col => {
  const { kind, min, max } = releaseField(key);
  return { key, name, kind, min, max };
};
/** in the order in which they are read off: the release from the device, then the landing */
const COLS: readonly Col[] = [
  ofRelease("speedMs", "Speed"),
  ofRelease("spinRpm", "Spin"),
  ofRelease("launchDeg", "Launch"),
  ofRelease("noseDeg", "Nose"),
  ofRelease("hyzerDeg", "Hyzer"),
  ofRelease("wobbleDeg", "Wobble"),
  { key: "distanceM", name: "Distance", kind: "distance", min: 1, max: MAX_DISTANCE },
  { key: "sideM", name: "Off line", kind: "distance", min: 0, max: MAX_DISTANCE },
  { key: "airS", name: "In the air", kind: "time", min: 0.3, max: MAX_AIR_S },
];

type Line = Partial<Record<Column, string>> & { left: boolean };
export interface Typing {
  /** the units it is typed in */
  units: Units;
  discId: string;
  throwType: ThrowType;
  hand: Hand;
  wind: string;
  windFromDeg: number;
  lines: Line[];
}
const fresh = (): Typing => ({
  units: units.peek(),
  discId: DEFAULT_DISC_ID,
  throwType: "backhand",
  hand: "right",
  wind: "",
  windFromDeg: 0,
  lines: [{ left: true }],
});
export function readTyping(text: string | null): Typing | null {
  try {
    const t = JSON.parse(text ?? "null") as Typing | null;
    if (!t || !Object.hasOwn(DISCS, t.discId) || !Array.isArray(t.lines) || !t.lines.length) return null;
    const lines = t.lines.map((l) => ({
      left: l.left !== false,
      ...Object.fromEntries(
        COLS.filter(({ key }) => typeof l[key] === "string").map(({ key }) => [key, l[key]]),
      ),
    }));
    return { ...fresh(), ...t, units: t.units === "imperial" ? "imperial" : "metric", lines };
  } catch {
    return null;
  }
}

/** null: nothing typed. undefined: cannot be read, or is not possible. */
function read(col: Pick<Col, "kind" | "min" | "max">, text: string | undefined, u: Units) {
  if (!text?.trim()) return null;
  const n = parseNumber(text, false);
  const si = n && n.unit === "" ? quantity(col.kind, u).toSi(n.value) : Number.NaN;
  return si >= col.min - 1e-9 && si <= col.max + 1e-9 ? si : undefined;
}
const isEmpty = (l: Line) => COLS.every(({ key }) => !l[key]?.trim());

/** The throws of these lines. null for a line with something that cannot be read. */
export function toThrows(t: Typing, from: number): (FieldThrow | null)[] {
  const wind = read(windField, t.wind, t.units);
  return t.lines
    .filter((l) => !isEmpty(l))
    .map((l, i) => {
      const v = Object.fromEntries(COLS.map((c) => [c.key, read(c, l[c.key], t.units)])) as Record<
        Column,
        number | null | undefined
      >;
      if (wind === undefined || Object.values(v).includes(undefined)) return null;
      const release = Object.fromEntries(RELEASE_KEYS.map((key) => [key, v[key]])) as FieldThrow["release"];
      const { discId, throwType, hand, windFromDeg } = t;
      return {
        ...blankThrow(`Throw ${from + i + 1}`),
        ...{ discId, throwType, hand, windFromDeg, release },
        windMs: wind ?? 0,
        distanceM: v.distanceM!,
        sideM: v.sideM === null ? null : v.sideM! * (l.left ? 1 : -1) + 0,
        airS: v.airS!,
      };
    });
}

const typing = signal<Typing | null>(null);
function keep(t: Typing | null): void {
  typing.value = t;
  writeText(KEY, t ? JSON.stringify(t) : null);
}
/** Something was typed and is not among the throws yet. */
export const isTyping = (): boolean => readTyping(readText(KEY))?.lines.some((l) => !isEmpty(l)) ?? false;

export function ThrowTable({ onDone, onCancel }: { onDone: (says: string) => void; onCancel: () => void }) {
  const [tried, setTried] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  // from the disc it opens far down the page
  useEffect(() => form.current!.scrollIntoView(), []);
  const t = typing.value ?? readTyping(readText(KEY)) ?? fresh();
  const set = (patch: Partial<Typing>) => keep({ ...t, ...patch });
  const change = (i: number, patch: Partial<Line>) => {
    const lines = t.lines.map((l, j) => (j === i ? { ...l, ...patch } : l));
    // always one empty line to go on with, thrown to the same side as the last one
    const last = lines[lines.length - 1]!;
    if (!isEmpty(last)) lines.push({ left: last.left });
    set({ lines });
  };
  const ready = toThrows(t, fieldThrows.value.length);
  const wrong = ready.filter((x) => x === null).length;
  const unitOf = (kind: Kind) => (kind === "time" ? "s" : quantity(kind, t.units).unit);
  const label = (c: Col, i: number) => `${c.name} of throw ${i + 1}, ${unitOf(c.kind)}`;
  return (
    <form
      ref={form}
      class="sheet typing"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        if (wrong || !ready.length) return;
        const added = addThrows(ready as FieldThrow[]);
        keep(null);
        onDone(
          added === ready.length
            ? `${added === 1 ? "One throw" : `${added} throws`} added.`
            : `The list is full: ${added} of ${ready.length} throws were added.`,
        );
      }}
    >
      <h3>Type in your throws</h3>
      <div class="fields">
        <div class="fld">
          <label for="typing-disc">Disc</label>
          <select id="typing-disc" value={t.discId} onChange={(e) => set({ discId: e.currentTarget.value })}>
            {DISC_TYPES.map(([type, title]) => (
              <optgroup key={type} label={title}>
                {Object.values(DISCS)
                  .filter((d) => d.type === type)
                  .map((d) => (
                    <option key={d.id} value={d.id}>
                      {shortName(d)}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </div>
        <div class="fld">
          <label for="typing-wind">Wind</label>
          <span class="unitbox">
            <input
              id="typing-wind"
              type="text"
              inputMode="decimal"
              autocomplete="off"
              placeholder="0"
              value={t.wind}
              aria-invalid={read(windField, t.wind, t.units) === undefined}
              onInput={(e) => set({ wind: e.currentTarget.value })}
            />
            <span aria-hidden="true">{unitOf("speed")}</span>
          </span>
        </div>
        <Pick
          label="Wind direction"
          value={String(t.windFromDeg) as (typeof WIND_FROM)[number][0]}
          options={WIND_FROM}
          onChange={(d) => set({ windFromDeg: Number(d) })}
        />
      </div>
      <div class="row">
        <Segmented
          label="Throw type"
          value={t.throwType}
          options={[
            ["backhand", "Backhand"],
            ["forehand", "Forehand"],
          ]}
          onChange={(throwType) => set({ throwType })}
        />
        <Segmented
          label="Throwing hand"
          value={t.hand}
          options={[
            ["right", "Right hand"],
            ["left", "Left hand"],
          ]}
          onChange={(hand) => set({ hand })}
        />
      </div>
      <Wide label="Your throws, one in each row">
        <table>
          <thead>
            <tr>
              <th scope="col">
                <span class="sr">Throw</span>
              </th>
              {COLS.map((c) => (
                <th key={c.key} scope="col">
                  {c.name} <small>{unitOf(c.kind)}</small>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {t.lines.map((l, i) => (
              <tr key={i}>
                <th scope="row">{i + 1}</th>
                {COLS.map((c) => (
                  <td key={c.key}>
                    <span class="cell">
                      <input
                        type="text"
                        inputMode="decimal"
                        enterkeyhint="next"
                        autocomplete="off"
                        aria-label={label(c, i)}
                        aria-invalid={read(c, l[c.key], t.units) === undefined}
                        value={l[c.key] ?? ""}
                        onInput={(e) => change(i, { [c.key]: e.currentTarget.value })}
                        onKeyDown={(e) => {
                          if (e.key !== "Enter") return;
                          e.preventDefault();
                          const all = [...e.currentTarget.closest("table")!.querySelectorAll("input")];
                          all[all.indexOf(e.currentTarget) + 1]?.focus();
                        }}
                      />
                      {c.key === "sideM" ? (
                        <button
                          type="button"
                          aria-label={`Throw ${i + 1} landed ${l.left ? "left" : "right"}. Change the side`}
                          onClick={() => change(i, { left: !l.left })}
                        >
                          {l.left ? "L" : "R"}
                        </button>
                      ) : (
                        c.min < 0 && (
                          <SignButton
                            label={label(c, i)}
                            onClick={() => change(i, { [c.key]: flipped(l[c.key] ?? "") })}
                          />
                        )
                      )}
                    </span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Wide>
      <p class="hint">
        Distance: to where the disc first touched down. Leave empty what you do not know: an empty wobble
        counts as not known, not as zero.
      </p>
      {wrong > 0 && (
        <p class="bad" role={tried ? "alert" : undefined}>
          {wrong === 1 ? "One throw has" : `${wrong} throws have`} a number that cannot be right, marked in
          red.
        </p>
      )}
      <div class="row">
        <button type="submit" class="primary" disabled={!ready.length}>
          Add {ready.length === 1 ? "one throw" : ready.length > 1 ? `${ready.length} throws` : "the throws"}
        </button>
        <button type="button" onClick={onCancel}>
          Later
        </button>
        {ready.length > 0 && (
          <button type="button" onClick={() => keep(null)}>
            Empty the table
          </button>
        )}
      </div>
    </form>
  );
}
