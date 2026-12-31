import { Fragment } from "preact";
import { DISC_TYPES, DISCS, flightNumbers, shortName } from "../data/discs";
import { difference } from "../state/difference";
import {
  type AirKey,
  aimReading,
  COVERS,
  fieldOf,
  GROUND_FIELDS,
  type GroundKey,
  noseReading,
  PLACES,
  placeOf,
  sideReading,
  spinReading,
  THROW_FIELDS,
  type ThrowKey,
  uphillReading,
  wobbleReading,
} from "../state/fields";
import {
  activeRun,
  isThrownForIt,
  replay,
  resetActive,
  setAir,
  setDisc,
  setGround,
  setPlace,
  setStandardThrow,
  setThrow,
  setThrowType,
  setWobble,
  throwForIt,
  units,
  wholeRelease,
} from "../state/store";
import { DiscFace } from "./DiscFace";
import { shortcuts } from "./keys";
import { NumberField } from "./NumberField";
import { PlaceIcon } from "./PlaceIcon";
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
  const { throw: t, air, ground } = entry;
  const place = placeOf(air, ground);
  const disc = DISCS[entry.discId]!;
  // Say it where it is felt: these two hardly change the distance, see "What each input does" in docs/CALCULATIONS.md.
  const weak = (key: ThrowKey, reading: string) =>
    t[key] === entry.start.throw[key] ? reading : `${reading}. Moves the curve, hardly the distance`;
  const readings: Partial<Record<ThrowKey, string>> = {
    spinRpm: weak("spinRpm", spinReading(t.spinRpm, t.throwType)),
    aimDeg: aimReading(t.aimDeg),
    noseDeg: noseReading(t.noseDeg),
    // Alone it costs next to nothing, the release that comes with it does. See "What a bad wobble costs" there.
    wobbleDeg: wholeRelease.value
      ? wobbleReading(t.wobbleDeg)
      : t.wobbleDeg >= 5
        ? `${wobbleReading(t.wobbleDeg)}. Real throws lose more: the rest of the release is off as well`
        : weak("wobbleDeg", wobbleReading(t.wobbleDeg)),
  };
  const throwField = (key: ThrowKey) => (
    <NumberField
      key={key}
      field={fieldOf(key)}
      value={t[key]}
      start={entry.start.throw[key]}
      reading={readings[key]}
      onChange={(v) => (key === "wobbleDeg" ? setWobble(v) : setThrow({ [key]: v }))}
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
  const groundReadings: Record<GroundKey, string | undefined> = {
    uphillPct: uphillReading(ground.uphillPct),
    sidePct: sideReading(ground.sidePct),
    teeM: undefined,
  };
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
      <label class="pick-disc">
        <PlaceIcon ground={ground} />
        <span>Place</span>
        <select
          value={place?.name ?? ""}
          onChange={(e) => {
            const chosen = PLACES.find((p) => p.name === e.currentTarget.value);
            if (!chosen) return;
            setPlace(chosen);
            replay();
          }}
        >
          {!place && (
            <option value="" disabled>
              Own settings
            </option>
          )}
          {PLACES.map((p) => (
            <option key={p.name} value={p.name}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <div class="for-it">
        <button
          type="button"
          disabled={isThrownForIt.value}
          onClick={() => {
            throwForIt();
            replay();
          }}
        >
          {isThrownForIt.value ? "Thrown for this place" : "Throw it for this place"}
        </button>
        <p class="hint">Sets launch and hyzer to fly farthest with this slope and wind</p>
      </div>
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
        {THROW_FIELDS.map((f) => (
          <Fragment key={f.key}>
            {throwField(f.key)}
            {f.key === "wobbleDeg" && (
              <label class="check">
                <input
                  type="checkbox"
                  checked={wholeRelease.value}
                  onChange={(e) => (wholeRelease.value = e.currentTarget.checked)}
                />
                <span>
                  With the rest of a bad release
                  <small class="hint">More wobble also brings the nose up, adds hyzer and costs speed</small>
                </span>
              </label>
            )}
          </Fragment>
        ))}
      </fieldset>
      <fieldset>
        <legend>Ground</legend>
        <label class="pick-cover">
          <span>
            Lands on
            <small class="hint">
              {COVERS.find(([c]) => c === ground.cover)![3]}.{" "}
              {ground.cover === "grass" ? "5 to 10 m after a full drive" : "Estimated, not measured"}
            </small>
          </span>
          <select
            value={ground.cover}
            onChange={(e) => {
              setGround({ cover: COVERS.find(([c]) => c === e.currentTarget.value)![0] });
              replay();
            }}
          >
            {COVERS.map(([cover, , name]) => (
              <option key={cover} value={cover}>
                {name}
              </option>
            ))}
          </select>
        </label>
        {GROUND_FIELDS.map((f) => (
          <NumberField
            key={f.key}
            field={f}
            value={ground[f.key]}
            start={entry.start.ground[f.key]}
            reading={groundReadings[f.key]}
            onChange={(v) => setGround({ [f.key]: v })}
          />
        ))}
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
