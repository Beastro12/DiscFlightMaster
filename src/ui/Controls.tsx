import { Fragment } from "preact";
import { useState } from "preact/hooks";
import { shortName } from "../data/discs";
import { discOf, makeOf, plainId, wornWord } from "../data/discs/own";
import { type GroundInput, shelter } from "../physics";
import { begin, isBegin } from "../state/begin";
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
  mandoReading,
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
import { isMine, numbers } from "../state/numbers";
import { saveMine, setThrowType, startWithThis, throwMine } from "../state/player";
import {
  canUndo,
  entries,
  mine as fromLink,
  isOpen,
  isThrownForIt,
  missed,
  ownRun,
  rangeOfRun,
  replay,
  resetActive,
  resets,
  setAir,
  setGround,
  setMake,
  setPlace,
  setStandardThrow,
  setThrow,
  setTogether,
  setWobble,
  throwForIt,
  throwNow,
  together,
  undo,
  units,
  wholeRelease,
} from "../state/store";
import { show, spanInWords } from "../state/units";
import { DiscFace } from "./DiscFace";
import { go } from "./Header";
import { shortcuts } from "./keys";
import { phone } from "./layout";
import { NumberField } from "./NumberField";
import { PlaceIcon } from "./PlaceIcon";
import { Segmented } from "./Segmented";
import { fieldPanel } from "./validation/fieldStore";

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
        disabled={!resets.value}
        onClick={() => {
          resetActive();
          replay();
        }}
      >
        {resets.value === "place" ? "Reset place" : "Reset"}
      </button>
      <button
        type="button"
        title={
          begin.value
            ? "The throw you start with, in the same place"
            : "A typical drive of an experienced player, in the same place"
        }
        onClick={() => {
          setStandardThrow();
          replay();
        }}
      >
        {begin.value ? "My start throw" : "Standard throw"}
      </button>
      <Undo />
    </div>
  );
}

/** From the disc to the table for throws that were measured. */
export function Measured() {
  return (
    <button
      type="button"
      class="to-table"
      onClick={() => {
        fieldPanel.value = "table";
        go("validation");
      }}
    >
      Type in throws I measured
    </button>
  );
}

/** Takes back what wiped more than one value, until something else changes. */
export function Undo() {
  if (!canUndo.value) return null;
  return (
    <button
      type="button"
      onClick={() => {
        undo();
        replay();
      }}
    >
      Undo
    </button>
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
    <>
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
      {entries.value.length > 1 && (
        <label class="check">
          <input
            type="checkbox"
            checked={together.value}
            onChange={(e) => {
              setTogether(e.currentTarget.checked);
              replay();
            }}
          />
          <span>Same place and wind for all {entries.value.length} throws</span>
        </label>
      )}
    </>
  );
}

export function ForIt() {
  const aimed = ownRun.value.entry.ground.basketM > 0;
  const miss = missed.value;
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
              throwNow();
            }),
          );
        }}
      >
        {busy
          ? "Trying throws\u2026"
          : isThrownForIt.value
            ? miss === null
              ? "Thrown for this place"
              : "No line gets there"
            : "Throw it for this place"}
      </button>
      <p class="hint">
        {miss
          ? `With your speed this disc ${miss.mando ? "has no line round the mando" : `gets no nearer than ${show("distance", units.value, miss.away)} from the basket`}. Try another disc, or ask Coach which shot gets there`
          : aimed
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
      <MyNumbers />
    </div>
  );
}

/** The own numbers of this type: one tap throws them, one tap keeps these. */
function MyNumbers() {
  const { throw: t } = ownRun.value.entry;
  const mine = isMine(t);
  return (
    <div class="change my-pair">
      {numbers.value[t.throwType].own && (
        <button
          type="button"
          disabled={mine}
          onClick={() => {
            throwMine(t.throwType);
            throwNow();
          }}
        >
          Throw my {t.throwType}
        </button>
      )}
      <button type="button" disabled={mine} onClick={saveMine}>
        {mine ? `Saved as my ${t.throwType}` : `Save as my ${t.throwType}`}
      </button>
      <button type="button" onClick={startWithThis}>
        {!fromLink.value && isBegin(ownRun.value.entry)
          ? "Stop starting with this throw"
          : "Start with this throw"}
      </button>
    </div>
  );
}

export function Release() {
  const { entry } = ownRun.value;
  const { throw: t } = entry;
  const readings: Partial<Record<ThrowKey, string>> = {
    speedMs: speedReading(t.speedMs),
    spinRpm: spinReading(t.spinRpm, t.throwType),
    aimDeg: aimReading(t.aimDeg),
    noseDeg: noseReading(t.noseDeg),
    // Alone it costs little, the release that comes with it does. See "What a bad wobble costs" there.
    wobbleDeg: wholeRelease.value
      ? wobbleReading(t.wobbleDeg)
      : t.wobbleDeg >= 5
        ? `${wobbleReading(t.wobbleDeg)}. Real throws lose more: the rest of the release is off as well`
        : wobbleReading(t.wobbleDeg),
  };
  return (
    <fieldset>
      <legend>Release</legend>
      <p class="hint">
        {phone.value
          ? "Under the field: hold a number to see what it does, then slide to change it"
          : "Under the field: point at a number to see what it does, drag it to change it"}
      </p>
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
  mandoSideM: mandoReading(ground),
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

/** Single letters can clash with speech input, so they can be switched off. */
export function KeysSwitch() {
  return (
    <label class="check">
      <input
        type="checkbox"
        checked={shortcuts.value}
        onChange={(e) => (shortcuts.value = e.currentTarget.checked)}
      />
      <span>
        Keys for the field
        <small class="hint">
          C next camera, F fit, L lines, H hide the buttons, 1 to 5 throws, + and − nearer and farther
        </small>
      </span>
    </label>
  );
}
