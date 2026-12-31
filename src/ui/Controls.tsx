import { DISCS } from "../data/discs";
import {
  AIR_FIELDS,
  type AirKey,
  noseReading,
  spinReading,
  THROW_FIELDS,
  type ThrowKey,
  wobbleReading,
} from "../state/fields";
import { activeRun, resetActive, setAir, setThrow, setThrowType } from "../state/store";
import { shortcuts } from "./keys";
import { NumberField } from "./NumberField";
import { Segmented } from "./Segmented";

const field = (key: ThrowKey) => THROW_FIELDS.find((f) => f.key === key)!;
const airField = (key: AirKey) => AIR_FIELDS.find((f) => f.key === key)!;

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
  const { entry } = activeRun.value;
  const t = entry.throw;
  const air = entry.air;
  const disc = DISCS[entry.discId]!;
  const readings: Partial<Record<ThrowKey, string>> = {
    spinRpm: spinReading(t.spinRpm, t.throwType),
    noseDeg: noseReading(t.noseDeg),
    wobbleDeg: wobbleReading(t.wobbleDeg),
  };
  const throwField = (key: ThrowKey) => (
    <NumberField
      key={key}
      field={field(key)}
      value={t[key]}
      reading={readings[key]}
      onChange={(v) => setThrow({ [key]: v })}
    />
  );
  return (
    <form class="panel" onSubmit={(e) => e.preventDefault()} aria-label={`Settings for ${entry.name}`}>
      <div class="styles">
        <Segmented
          label="Throw type"
          value={t.throwType}
          options={[
            ["backhand", "Backhand"],
            ["forehand", "Forehand"],
          ]}
          onChange={(throwType) => setThrowType(throwType)}
        />
        <Segmented
          label="Throwing hand"
          value={t.hand}
          options={[
            ["right", "Right hand"],
            ["left", "Left hand"],
          ]}
          onChange={(hand) => setThrow({ hand })}
        />
      </div>
      <fieldset>
        <legend>Release</legend>
        {(["speedMs", "spinRpm", "launchDeg", "noseDeg", "hyzerDeg", "wobbleDeg", "heightM"] as const).map(
          throwField,
        )}
      </fieldset>
      <fieldset>
        <legend>Wind and air</legend>
        <NumberField
          field={airField("windMs")}
          value={air.windMs}
          onChange={(windMs) => setAir({ windMs })}
        />
        <NumberField
          field={airField("windFromDeg")}
          value={air.windFromDeg}
          reading={windReading(air.windMs || 1, air.windFromDeg)}
          onChange={(windFromDeg) => setAir({ windFromDeg })}
        />
        <NumberField
          field={airField("elevationM")}
          value={air.elevationM}
          onChange={(elevationM) => setAir({ elevationM })}
        />
        <NumberField
          field={airField("temperatureC")}
          value={air.temperatureC}
          onChange={(temperatureC) => setAir({ temperatureC })}
        />
      </fieldset>
      <button type="button" onClick={resetActive}>
        Reset this throw
      </button>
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
          Disc: {disc.name}, {Math.round(disc.massKg * 1000)} g
        </summary>
        <p>{disc.note}</p>
      </details>
    </form>
  );
}
