import { DISC_TYPES, DISCS, flightNumbers, shortName } from "../data/discs";
import { difference } from "../state/difference";
import {
  type AirKey,
  aimReading,
  fieldOf,
  noseReading,
  spinReading,
  THROW_FIELDS,
  type ThrowKey,
  wobbleReading,
} from "../state/fields";
import {
  activeRun,
  replay,
  resetActive,
  setAir,
  setDisc,
  setStandardThrow,
  setThrow,
  setThrowType,
  units,
} from "../state/store";
import { DiscFace } from "./DiscFace";
import { shortcuts } from "./keys";
import { NumberField } from "./NumberField";
import { Segmented } from "./Segmented";

export function windReading(speed: number, from: number): string {
  if (speed === 0) return "No wind";
  const names = [
    "Headwind",
    "Head, from the right",
    "From the right",
    "Tail, from the right",
    "Tailwind",
    "Tail, from the left",
    "From the left",
    "Head, from the left",
  ];
  return names[Math.round((((from % 360) + 360) % 360) / 45) % 8]!;
}

export function Controls() {
  const { entry, start, flight, style } = activeRun.value;
  const t = entry.throw;
  const air = entry.air;
  const disc = DISCS[entry.discId]!;
  // Say it where it is felt: these two hardly change the distance, see "What each input does" in docs/CALCULATIONS.md.
  const weak = (key: ThrowKey, reading: string) =>
    t[key] === entry.start.throw[key] ? reading : `${reading}. Moves the curve, hardly the distance`;
  const readings: Partial<Record<ThrowKey, string>> = {
    spinRpm: weak("spinRpm", spinReading(t.spinRpm, t.throwType)),
    aimDeg: aimReading(t.aimDeg),
    noseDeg: noseReading(t.noseDeg),
    // The model cannot show what a bad wobble costs, players can. See "why a bad wobble hardly shortens the flight" there.
    wobbleDeg:
      t.wobbleDeg >= 5
        ? `${wobbleReading(t.wobbleDeg)}. Real throws lose more distance than shown here`
        : weak("wobbleDeg", wobbleReading(t.wobbleDeg)),
  };
  const throwField = (key: ThrowKey) => (
    <NumberField
      key={key}
      field={fieldOf(key)}
      value={t[key]}
      start={entry.start.throw[key]}
      reading={readings[key]}
      onChange={(v) => setThrow({ [key]: v })}
    />
  );
  const airNumber = (key: AirKey, reading?: string) => (
    <NumberField
      key={key}
      field={fieldOf(key)}
      value={air[key]}
      start={entry.start.air[key]}
      reading={reading}
      onChange={(v) => setAir({ [key]: v })}
    />
  );
  return (
    <form class="panel" onSubmit={(e) => e.preventDefault()} aria-label={`Settings for ${entry.name}`}>
      <div class="change">
        <p aria-live="polite">
          {start ? difference(start.summary, flight.summary, units.value) : "Nothing changed yet"}
        </p>
        <button
          type="button"
          disabled={!start}
          onClick={() => {
            resetActive();
            replay();
          }}
        >
          Reset
        </button>
        <button
          type="button"
          title="A typical drive of an experienced player"
          onClick={() => {
            setStandardThrow();
            replay();
          }}
        >
          Standard throw
        </button>
      </div>
      <label class="pick-disc">
        <DiscFace color={style.color} ink={style.ink} size={44} disc={disc} />
        <span>
          Disc
          {entry.discId !== entry.start.discId && <small>was {shortName(DISCS[entry.start.discId]!)}</small>}
        </span>
        <select
          value={entry.discId}
          onChange={(e) => {
            setDisc(e.currentTarget.value);
            replay();
          }}
        >
          {DISC_TYPES.map(([type, title]) => (
            <optgroup key={type} label={title}>
              {Object.values(DISCS)
                .filter((d) => d.type === type)
                .map((d) => (
                  <option key={d.id} value={d.id}>
                    {`${shortName(d)}  ${flightNumbers(d)}`}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
      </label>
      <div class="styles">
        <Segmented
          label="Throw type"
          value={t.throwType}
          options={[
            ["backhand", "Backhand"],
            ["forehand", "Forehand"],
          ]}
          onChange={(throwType) => {
            setThrowType(throwType);
            replay();
          }}
        />
        <Segmented
          label="Throwing hand"
          value={t.hand}
          options={[
            ["right", "Right hand"],
            ["left", "Left hand"],
          ]}
          onChange={(hand) => {
            setThrow({ hand });
            replay();
          }}
        />
      </div>
      <fieldset>
        <legend>Release</legend>
        {THROW_FIELDS.map((f) => throwField(f.key))}
      </fieldset>
      <fieldset>
        <legend>Wind and air</legend>
        {airNumber("windMs")}
        {airNumber("windFromDeg", windReading(air.windMs || 1, air.windFromDeg))}
        {airNumber("elevationM")}
        {airNumber("temperatureC")}
      </fieldset>
      <label class="check">
        <input
          type="checkbox"
          checked={shortcuts.value}
          onChange={(e) => (shortcuts.value = e.currentTarget.checked)}
        />
        Letter and number shortcuts (C, 1-5)
      </label>
      <details class="disc">
        <summary>
          About the {shortName(disc)}, {Math.round(disc.massKg * 1000)} g
        </summary>
        <DiscFace color={style.color} ink={style.ink} size={220} disc={disc} stamped />
        <p>{disc.note}</p>
      </details>
    </form>
  );
}
