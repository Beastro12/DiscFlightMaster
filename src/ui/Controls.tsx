import { Fragment } from "preact";
import { useState } from "preact/hooks";
import { DISC_TYPES, DISCS, flightNumbers, fullName, shortName } from "../data/discs";
import { discOf, makeOf, plainId, wornWord } from "../data/discs/own";
import { type GroundInput, shelter } from "../physics";
import { difference } from "../state/difference";
import {
  AIR_FIELDS,
  type AirKey,
  aimReading,
  COVERS,
  fieldOf,
  type GroundKey,
  gapReading,
  hillReading,
  LIE_KEYS,
  MAKE_FIELDS,
  noseReading,
  PARTS,
  PLACES,
  placeOf,
  sideReading,
  speedReading,
  spinReading,
  THROW_FIELDS,
  type ThrowKey,
  uphillReading,
  wobbleReading,
} from "../state/fields";
import { ownDiscs, savedDiscs } from "../state/owndiscs";
import {
  isOpen,
  isThrownForIt,
  ownRun,
  rangeOfRun,
  replay,
  resetActive,
  setAir,
  setDisc,
  setGround,
  setMake,
  setPlace,
  setStandardThrow,
  setThrow,
  setThrowType,
  setWobble,
  throwForIt,
  units,
  wholeRelease,
} from "../state/store";
import { spanInWords } from "../state/units";
import { DiscFace } from "./DiscFace";
import { shortcuts } from "./keys";
import { phone } from "./layout";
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

/** What the changes did, and the way back. On a phone the words stand on the picture, always in sight. */
export function Change() {
  const run = ownRun.value;
  const { start, flight } = run;
  const says = () => {
    if (!start) return "Nothing changed yet";
    return isOpen(run)
      ? difference(start.summary, flight.summary, units.value)
      : "Shows when the disc has landed";
  };
  return (
    <div class="change">
      {!phone.value && <p aria-live="polite">{says()}</p>}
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
  );
}

export function DiscPick() {
  const { entry, style } = ownRun.value;
  const disc = discOf(entry.discId);
  return (
    <label class="pick-disc">
      <DiscFace color={style.color} ink={style.ink} size={44} disc={disc} />
      <span>
        Disc
        {entry.discId !== entry.start.discId && <small>was {fullName(discOf(entry.start.discId))}</small>}
      </span>
      <select
        value={plainId(entry.discId)}
        onChange={(e) => {
          setDisc(e.currentTarget.value);
          replay();
        }}
      >
        {ownDiscs.value.length > 0 && (
          <optgroup label="Set on own throws">
            {ownDiscs.value.map((d) => (
              <option key={d.id} value={d.id}>
                {`${shortName(d)}${savedDiscs.value.includes(d.id) ? "" : ", older or shared"}`}
              </option>
            ))}
          </optgroup>
        )}
        {DISC_TYPES.filter(([type]) => Object.values(DISCS).some((d) => d.type === type)).map(
          ([type, title]) => (
            <optgroup key={type} label={title}>
              {Object.values(DISCS)
                .filter((d) => d.type === type)
                .map((d) => (
                  <option key={d.id} value={d.id}>
                    {`${shortName(d)}  ${flightNumbers(d)}`}
                  </option>
                ))}
            </optgroup>
          ),
        )}
      </select>
    </label>
  );
}

/** The one in the hand: how heavy, how worn. */
export function MakePick() {
  const { entry } = ownRun.value;
  const [make, start] = [makeOf(entry.discId), makeOf(entry.start.discId)];
  const own = plainId(entry.discId) === plainId(entry.start.discId) ? start : makeOf(plainId(entry.discId));
  const word = wornWord(make.worn);
  const readings = { grams: undefined, worn: make.worn ? word[0]!.toUpperCase() + word.slice(1) : undefined };
  return (
    <fieldset>
      <legend>Yours</legend>
      {MAKE_FIELDS.map((field) => (
        <NumberField
          key={field.key}
          field={field}
          value={make[field.key]}
          start={own[field.key]}
          reading={readings[field.key]}
          onChange={(v) => setMake({ [field.key]: Math.round(v) })}
        />
      ))}
    </fieldset>
  );
}

export function PlacePick() {
  const { air, ground } = ownRun.value.entry;
  const place = placeOf(air, ground);
  return (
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
  );
}

export function ForIt() {
  const aimed = ownRun.value.entry.ground.basketM > 0;
  // through trees it tries a few hundred throws: a second or two on an older phone
  const [busy, setBusy] = useState(false);
  return (
    <div class="for-it">
      <button
        type="button"
        disabled={isThrownForIt.value || busy}
        onClick={() => {
          setBusy(true);
          // the word has to be on the screen before the work begins
          requestAnimationFrame(() =>
            setTimeout(() => {
              throwForIt();
              setBusy(false);
              replay();
            }),
          );
        }}
      >
        {busy
          ? "Trying throws\u2026"
          : isThrownForIt.value
            ? "Thrown for this place"
            : "Throw it for this place"}
      </button>
      <p class="hint">
        {aimed
          ? "Sets aim, launch, hyzer and power so the disc comes to rest at the basket"
          : "Sets launch and hyzer to fly farthest with this slope and wind"}
      </p>
    </div>
  );
}

export function Styles() {
  const { throw: t } = ownRun.value.entry;
  return (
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
  );
}

export function Release() {
  const { entry } = ownRun.value;
  const { throw: t } = entry;
  // Say it where it is felt: these two hardly change the distance, see "What each input does" in docs/CALCULATIONS.md.
  const weak = (key: ThrowKey, reading: string) =>
    t[key] === entry.start.throw[key] ? reading : `${reading}. Moves the curve, hardly the distance`;
  const readings: Partial<Record<ThrowKey, string>> = {
    speedMs: speedReading(t.speedMs),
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
  return (
    <fieldset>
      <legend>Release</legend>
      {THROW_FIELDS.map(({ key }) => (
        <Fragment key={key}>
          <NumberField
            field={fieldOf(key)}
            value={t[key]}
            start={entry.start.throw[key]}
            reading={readings[key]}
            onChange={(v) => (key === "wobbleDeg" ? setWobble(v) : setThrow({ [key]: v }))}
          />
          {key === "wobbleDeg" && (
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
  );
}

/** What this throw does on this ground: a range, because the metres after the landing vary a lot. */
function slides(): string {
  const run = ownRun.value;
  const range = rangeOfRun(run);
  const far =
    range && isOpen(run)
      ? `. This throw: ${spanInWords("distance", units.value, range.ground)} on the ground`
      : "";
  return run.entry.ground.cover === "grass" ? far : `. Estimated, not measured${far}`;
}

const groundReadings = (ground: GroundInput): Partial<Record<GroundKey, string | undefined>> => ({
  uphillPct: uphillReading(ground.uphillPct),
  sidePct: sideReading(ground.sidePct),
  hillM: hillReading(ground),
  gapM: gapReading(ground.gapM),
});

/** Basket, hill and trees: a switch for each, and its numbers only while it is on. */
export function Parts() {
  const { ground, start, air } = ownRun.value.entry;
  // a hill that is dragged or typed through 0 to a valley must not take its slider away
  const [held, setHeld] = useState("");
  const readings = groundReadings(ground);
  return (
    <fieldset>
      <legend>On the field</legend>
      <div class="parts">
        {PARTS.map(({ name, says, keys: [main], first }) => (
          <button
            key={name}
            type="button"
            class="lamp"
            title={says}
            aria-pressed={ground[main] !== 0}
            onClick={() => {
              setHeld("");
              setGround(ground[main] === 0 ? first : { [main]: 0 });
              replay();
            }}
          >
            {name}
          </button>
        ))}
      </div>
      {PARTS.filter(({ name, keys: [main] }) => ground[main] !== 0 || held === name).map(({ name, keys }) => (
        <div key={name} class="part" onFocusIn={() => setHeld(name)} onFocusOut={() => setHeld("")}>
          {keys.map((key) => (
            <NumberField
              key={key}
              field={fieldOf(key)}
              value={ground[key]}
              start={start.ground[keys[0]] === 0 ? ground[key] : start.ground[key]}
              reading={readings[key]}
              onChange={(v) => setGround({ [key]: v })}
            />
          ))}
          {name === "Hill" && air.windMs > 0 && (
            <p class="hint">
              Wind over a hill follows a rule of thumb from building codes. Real wind swirls behind it.
            </p>
          )}
        </div>
      ))}
    </fieldset>
  );
}

export function Ground() {
  const { ground, start } = ownRun.value.entry;
  const readings = groundReadings(ground);
  return (
    <fieldset>
      <legend>Ground</legend>
      <label class="pick-cover">
        <span>
          Lands on
          <small class="hint">
            {COVERS.find(([c]) => c === ground.cover)![3]}
            {slides()}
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
      {LIE_KEYS.map((key) => (
        <NumberField
          key={key}
          field={fieldOf(key)}
          value={ground[key]}
          start={start.ground[key]}
          reading={readings[key]}
          onChange={(v) => setGround({ [key]: v })}
        />
      ))}
    </fieldset>
  );
}

export function Air() {
  const { air, start, ground } = ownRun.value.entry;
  const readings: Partial<Record<AirKey, string>> = {
    windFromDeg: windReading(air.windMs, air.windFromDeg),
    ...(ground.gapM > 0 && air.windMs > 0
      ? { windMs: `In the open. Between these trees about ${Math.round(10 * shelter(ground))} tenths of it` }
      : {}),
  };
  return (
    <fieldset>
      <legend>Wind and air</legend>
      {AIR_FIELDS.filter((f) => f.key !== "windFromDeg" || air.windMs > 0).map((f) => (
        <NumberField
          key={f.key}
          field={f}
          value={air[f.key]}
          start={start.air[f.key]}
          reading={readings[f.key]}
          onChange={(v) => setAir({ [f.key]: v })}
        />
      ))}
    </fieldset>
  );
}

export function AboutDisc({ open = false }: { open?: boolean }) {
  const { entry, style } = ownRun.value;
  const disc = discOf(entry.discId);
  return (
    <details class="disc" open={open}>
      <summary>
        About the {shortName(disc)}, {Math.round(disc.massKg * 1000)} g
      </summary>
      <DiscFace color={style.color} ink={style.ink} size={220} disc={disc} stamped />
      <p>{disc.note}</p>
    </details>
  );
}

/** Said openly: players look for one. */
export function NoPutter() {
  return (
    <p class="hint">No putter yet: the wind tunnel data of the Aviar do not match its filmed flights.</p>
  );
}

/** Everything one below the other, where there is room for it. A phone has it in parts, see Sheet.tsx. */
export function Controls() {
  return (
    <form
      class="panel"
      onSubmit={(e) => e.preventDefault()}
      aria-label={`Settings for ${ownRun.value.entry.name}`}
    >
      <Change />
      <div class="pick-all">
        <DiscPick />
        <NoPutter />
        <PlacePick />
      </div>
      <MakePick />
      <ForIt />
      <Styles />
      <Release />
      <Parts />
      <Ground />
      <Air />
      <label class="check">
        <input
          type="checkbox"
          checked={shortcuts.value}
          onChange={(e) => (shortcuts.value = e.currentTarget.checked)}
        />
        Letter and number shortcuts (C, 1-5)
      </label>
      <AboutDisc />
    </form>
  );
}
