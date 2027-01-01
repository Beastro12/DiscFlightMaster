import { signal } from "@preact/signals";
import type { ComponentChildren } from "preact";
import { useEffect, useState } from "preact/hooks";
import { shortName } from "../data/discs";
import { discOf } from "../data/discs/own";
import { parseNumber } from "../data/validation/csv";
import type { ThrowType } from "../physics";
import { bag } from "../state/bag";
import { MAX_FLIGHTS } from "../state/codec";
import { clampTo, type Field, fieldOf, mandoCounts } from "../state/fields";
import { lineWords, missWords } from "../state/lines";
import {
  ENOUGH,
  fromThrows,
  isMine,
  mostSpread,
  numbers,
  type OwnKey,
  ownPart,
  ownSpread,
  type SPREAD_KEYS,
  setNumbers,
  setSpread,
  typical,
} from "../state/numbers";
import {
  flyOption,
  idOf,
  keepOption,
  keepSearching,
  nameOf,
  type Option,
  search,
  shown,
  TYPES,
  throwsNothing,
  unchangedNow,
  wantKind,
  wantType,
  wasOf,
} from "../state/options";
import { changed, type Grade, gradesOf, noneSafe } from "../state/order";
import { enterMine, player } from "../state/player";
import { CIRCLE, KINDS } from "../state/shots";
import { endLineup, entries, lineup, ownRun, replay, STYLES, setAir, setGround, units } from "../state/store";
import { quantity, show } from "../state/units";
import { windReading } from "./Controls";
import { Segmented } from "./Segmented";
import { fieldThrows } from "./validation/fieldStore";

const WHAT: Record<ThrowType, string> = { backhand: "Backhand", forehand: "Forehand" };

/** "Same spot, other shot": which shot, which disc, and how often it ends at the basket. */
export function Shots() {
  const { ground } = ownRun.value.entry;
  const aimed = ground.basketM > 0;
  useEffect(() => (aimed ? keepSearching() : undefined), [aimed]);
  // the field shows the own throw again when this part is closed by its own button, see App.tsx
  if (!aimed)
    return (
      <div class="shots">
        <p>
          Put a basket on the field. You get the shots that reach it, side by side, with the discs in your
          bag.
        </p>
        <button
          type="button"
          class="primary"
          onClick={() => {
            setGround({ basketM: BASKET });
          }}
        >
          Basket at {show("distance", units.value, BASKET)}
        </button>
        <Mine />
      </div>
    );
  return (
    <div class="shots">
      <Spot />
      <Whose />
      <Wanted />
      <List />
      <Mine />
    </div>
  );
}
/** metres: in reach for most, and too far for a putt */
const BASKET = 80;

/** names for the wind, every 45 degrees */
const WINDS = Array.from({ length: 8 }, (_, i) => i * 45);
/** What is asked most: how far, and which wind. The rest of the place has its own part. */
function Spot() {
  const { air, ground } = ownRun.value.entry;
  const [basket, wind] = [fieldOf("basketM"), fieldOf("windMs")];
  const from = (Math.round(air.windFromDeg / 45) * 45) % 360;
  const set = (change: () => void) => {
    change();
    replay();
  };
  return (
    <div class="spot">
      <Named name="Basket at" unit={quantity(basket.kind, units.value).unit}>
        {(label) => (
          <Box
            label={label}
            field={basket}
            value={ground.basketM}
            set={(v) => set(() => setGround({ basketM: Math.max(1, clampTo(basket, v)) }))}
          />
        )}
      </Named>
      <Named name="Wind" unit={quantity(wind.kind, units.value).unit}>
        {(label) => (
          <Box
            label={label}
            field={wind}
            value={air.windMs}
            set={(v) => set(() => setAir({ windMs: clampTo(wind, v) }))}
          />
        )}
      </Named>
      <label>
        Wind is
        <select
          disabled={air.windMs === 0}
          value={from}
          onChange={(e) => {
            const windFromDeg = Number(e.currentTarget.value);
            set(() => setAir({ windFromDeg }));
          }}
        >
          {WINDS.map((deg) => (
            <option key={deg} value={deg}>
              {windReading(1, deg)}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

/** A small name above a number. */
function Named({
  name,
  unit,
  children,
}: {
  name: string;
  unit: string;
  children: (label: string) => ComponentChildren;
}) {
  const label = `${name}, ${unit}`;
  return (
    <div>
      <span aria-hidden="true">{label}</span>
      {children(label)}
    </div>
  );
}

/** Whose arm these shots are for. Always there, because the whole list hangs on it. */
function Whose() {
  const all = player.value;
  const used = TYPES.filter((type) => all[type].used);
  const own = used.some((type) => numbers.value[type].own);
  return (
    <p class="whose">
      <span>
        <small>{own ? "With your numbers" : "With the throw on the field"}</small>
        {used.map((type) => `${WHAT[type]} ${show("speed", units.value, all[type].speedMs)}`).join(", ") ||
          "None"}
      </span>
      <button
        type="button"
        onClick={() => {
          mineOpen.value = true;
          requestAnimationFrame(() => {
            const box = document.querySelector<HTMLElement>(".shots .mine");
            box?.scrollIntoView({ block: "start" });
            box?.querySelector<HTMLElement>("summary")?.focus({ preventScroll: true });
          });
        }}
      >
        Change
      </button>
    </p>
  );
}

const ANY = "any";
function Wanted() {
  return (
    <div class="wanted">
      <select
        aria-label="Backhand or forehand"
        value={wantType.value ?? ANY}
        onChange={({ currentTarget: { value } }) => (wantType.value = TYPES.find((t) => t === value) ?? null)}
      >
        <option value={ANY}>Both sides</option>
        {TYPES.map((t) => (
          <option key={t} value={t}>
            {WHAT[t]}
          </option>
        ))}
      </select>
      <select
        aria-label="Line of the shot"
        value={wantKind.value ?? ANY}
        onChange={({ currentTarget: { value } }) => (wantKind.value = KINDS.find((k) => k === value) ?? null)}
      >
        <option value={ANY}>Any line</option>
        {KINDS.map((k) => (
          <option key={k} value={k}>
            {k[0]!.toUpperCase() + k.slice(1)}
          </option>
        ))}
      </select>
    </div>
  );
}

function List() {
  const { list, sure } = shown.value;
  const u = units.value;
  const near = show("distance", u, CIRCLE);
  const { done, of } = search.value;
  const lined = lineup.value;
  const nobody = list.length > 0 && list.every((o) => o.away > CIRCLE);
  const old = unchangedNow.value;
  const grades = gradesOf(list);
  return (
    <section aria-label="Shots" aria-busy={!sure}>
      {sure ? (
        <p class="hint" role="status">
          {throwsNothing.value
            ? "Nothing to try: tick backhand or forehand in My numbers below."
            : list.length === 0
              ? `No shot like that gets ${mandoCounts(ownRun.value.entry.ground) ? "round the mando" : "there"}. Try another line, or put more discs in your bag.`
              : nobody
                ? `Out of reach. The nearest shot stops ${show("distance", u, list[0]!.away)} from the basket.`
                : noneSafe(list)
                  ? `None is safe: more miss than stop within ${near} of the basket. The likeliest first`
                  : `The likeliest to stop within ${near} of the basket first, thrown the way you throw`}
        </p>
      ) : (
        <div class="busy">
          <p class="hint" role="status">
            Trying throws with {bag.value.length} discs…
          </p>
          <progress value={done} max={of} aria-label="Discs tried" />
        </div>
      )}
      {sure && !nobody
        ? list.map((o, i) => <Row key={idOf(o)} of={o} i={i} grade={grades[i]!} />)
        : // until the new answer is there: the shots on the field, or what has been found so far
          !nobody &&
          (lined?.shots ?? list.map((o) => ({ key: idOf(o), name: nameOf(o), discId: o.discId }))).map(
            (o, i) => (
              <div key={o.key} class="shot waiting">
                <span class="badge" style={{ "--run": STYLES[i]!.color, "--on-run": STYLES[i]!.ink }}>
                  {i + 1}
                </span>
                <b>{o.name}</b>
                <span class="often">…</span>
                <small>{shortName(discOf(o.discId))}</small>
              </div>
            ),
          )}
      {sure && old && (
        <p class="met">
          The {old.disc}, {old.name.toLowerCase()}, thrown just as before:{" "}
          {(changed(old.was, old.now.chance) ?? "As likely as before").toLowerCase()}.
        </p>
      )}
    </section>
  );
}

function Row({ of: o, i, grade }: { of: Option; i: number; grade: Grade }) {
  const u = units.value;
  const lined = lineup.value;
  const front = lined?.shots[lined.front]?.key === idOf(o);
  const { color, ink } = STYLES[i]!;
  const was = wasOf(o);
  const full = entries.value.length >= MAX_FLIGHTS;
  const moved = was === null ? null : changed(was, o.chance);
  const facts = [
    shortName(discOf(o.discId)),
    o.power < 0.99 ? `${Math.round(100 * o.power)} % power` : "full power",
    ...(o.trees > 0.05 ? [o.trees > 0.3 ? "often hits a tree" : "may hit a tree"] : []),
  ];
  return (
    <>
      <button type="button" class="shot" aria-pressed={front} onClick={() => flyOption(i)}>
        <span class="badge" style={{ "--run": color, "--on-run": ink }}>
          {i + 1}
        </span>
        <b>{nameOf(o)}</b>
        <span class="often">
          {grade}
          {moved && <small>{moved}</small>}
        </span>
        <small>{facts.join(" · ")}</small>
      </button>
      {front && (
        <div class="about-shot">
          <p class="hint">
            {lineWords(o.path, o.throw.hyzerDeg, u)}.{" "}
            {Number.isFinite(o.middle) ? missWords(o.misses) : "More than half miss the mando"}.
          </p>
          <button type="button" disabled={full} onClick={() => keepOption(o)}>
            {full ? "Five is the limit" : "Keep as my throw"}
          </button>
        </div>
      )}
    </>
  );
}

// --- my numbers ---

const mineOpen = signal(false);
const editing = signal<ThrowType>("backhand");
const LABELS: Record<(typeof SPREAD_KEYS)[number], string> = {
  speedMs: "Speed",
  spinRpm: "Spin",
  noseDeg: "Nose",
  wobbleDeg: "Wobble",
  launchDeg: "Launch",
  hyzerDeg: "Hyzer",
  aimDeg: "Aim",
};
const ORDER = ["speedMs", "spinRpm", "noseDeg", "wobbleDeg", "launchDeg", "hyzerDeg", "aimDeg"] as const;
const hasMiddle = (key: string): key is OwnKey =>
  ["speedMs", "spinRpm", "noseDeg", "wobbleDeg"].includes(key);

/** What the player throws, backhand and forehand: the middle, and how much it varies. */
export function Mine() {
  const type = editing.value;
  const mine = player.value[type];
  const entered = numbers.value[type].own;
  const spreads = ownSpread(type);
  const { throw: t } = ownRun.value.entry;
  const own = fieldThrows.value.filter((f) => (f.throwType ?? "backhand") === type).map((f) => f.release);
  const fromFile = own.length >= ENOUGH ? fromThrows(own, type) : null;
  return (
    <details class="mine" open={mineOpen.value} onToggle={(e) => (mineOpen.value = e.currentTarget.open)}>
      <summary>
        My numbers
        <small>
          {TYPES.filter((k) => player.value[k].used)
            .map((k) => `${WHAT[k]} ${show("speed", units.value, player.value[k].speedMs)}`)
            .join(", ") || "None"}
        </small>
      </summary>
      <Segmented
        label="Numbers for"
        value={type}
        options={TYPES.map((k) => [k, WHAT[k]] as const)}
        onChange={(to) => (editing.value = to)}
      />
      <label class="check">
        <input
          type="checkbox"
          checked={mine.used}
          onChange={(e) => setNumbers(type, { used: e.currentTarget.checked })}
        />
        <span>I throw {type === "backhand" ? "backhands" : "forehands"}</span>
      </label>
      {mine.used && (
        <>
          <div class="my-numbers">
            <span />
            <span class="head">At full power</span>
            <span class="head">Varies by ±</span>
            {ORDER.map((key) => {
              const field = fieldOf(key);
              return (
                <Pair
                  key={key}
                  name={LABELS[key]}
                  field={field}
                  value={hasMiddle(key) ? mine[key] : null}
                  spread={mine.spread[key]}
                  onValue={(v) => enterMine(type, { [key]: v })}
                  onSpread={(v) => setSpread(type, { [key]: v })}
                />
              );
            })}
          </div>
          <p class="hint">
            {entered ? "" : "These follow the throw on the field until you enter your own. "}
            {spreads ? "" : "The ± is that of one experienced player until you enter yours. "}
            Two of three throws are within the ±. The shot sets launch, hyzer and aim, so only their ± counts.
          </p>
          <div class="my-buttons">
            {t.throwType === type && !isMine(t) && (
              <button type="button" onClick={() => enterMine(type, ownPart(t))}>
                Take them from my throw on the field
              </button>
            )}
            {fromFile && (
              <button type="button" onClick={() => setNumbers(type, fromFile)}>
                Take them from my {own.length} measured throws
              </button>
            )}
            {(entered || spreads) && (
              <button type="button" onClick={() => setNumbers(type, typical(type))}>
                Forget my numbers
              </button>
            )}
          </div>
        </>
      )}
    </details>
  );
}

interface PairProps {
  name: string;
  field: Field;
  value: number | null;
  spread: number;
  onValue: (si: number) => void;
  onSpread: (si: number) => void;
}
function Pair({ name, field, value, spread, onValue, onSpread }: PairProps) {
  const unit = quantity(field.kind, units.value).unit;
  return (
    <>
      <span>
        {name} <small>{unit}</small>
      </span>
      {value === null ? (
        <span class="none">{"\u2013"}</span>
      ) : (
        <Box
          label={`${name}, at full power`}
          field={field}
          value={value}
          set={(v) => onValue(clampTo(field, v))}
        />
      )}
      <Box
        label={`${name}, varies by`}
        field={field}
        value={spread}
        digits={Math.max(field.digits, field.kind === "angle" ? 1 : 0)}
        set={(v) => onSpread(Math.min(mostSpread(field), Math.abs(v)))}
      />
    </>
  );
}
interface BoxProps {
  label: string;
  field: Field;
  value: number;
  digits?: number;
  set: (si: number) => void;
}
function Box({ label, field, value, digits = field.digits, set }: BoxProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const q = quantity(field.kind, units.value);
  const text = String(Number(q.toShown(value).toFixed(digits)) + 0);
  const commit = (typed: string) => {
    setDraft(null);
    const n = parseNumber(typed, false);
    if (typed !== text && n?.unit === "") set(q.toSi(n.value));
  };
  return (
    <input
      type="text"
      inputMode="decimal"
      autocomplete="off"
      aria-label={label}
      value={draft ?? text}
      onFocus={(e) => e.currentTarget.select()}
      onInput={(e) => setDraft(e.currentTarget.value)}
      onBlur={(e) => draft !== null && commit(e.currentTarget.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit(e.currentTarget.value);
        if (e.key === "Escape") setDraft(null);
      }}
    />
  );
}

/** Instead of the own throws while the shots stand on the field: says so, and leads back. */
export function LinedUp() {
  return (
    <div class="lined-up">
      <p>These are shots for the basket. Your own throws are kept.</p>
      <button type="button" onClick={endLineup}>
        Back to my throws
      </button>
    </div>
  );
}
