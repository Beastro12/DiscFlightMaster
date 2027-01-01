import { fullName } from "../data/discs";
import { discOf } from "../data/discs/own";
import type { FlightSummary } from "../physics";
import type { Settings } from "../state/codec";
import { difference } from "../state/difference";
import { coverName, DEFAULT_AIR, fieldOf, PLACES, placeOf, THROW_FIELDS } from "../state/fields";
import { basketWords, mandoWords, treeWords } from "../state/place";
import {
  activeRun,
  isOpen,
  lineup,
  openTab,
  panel,
  pick,
  type Run,
  rangeOfRun,
  runs,
  type Tab,
  trial,
  units,
} from "../state/store";
import { show, showSide, span, type Units } from "../state/units";
import { AimPad } from "./AimPad";
import { TheirsLine } from "./Theirs";

/** Name and text of each number, rounded like the box where it was typed. */
type Numbers = Map<string, string>;

/** Only what is not level, and what stands on it. */
function slopes({ ground: { uphillPct, sidePct, teeM } }: Settings, u: Units): Numbers {
  const list: Numbers = new Map();
  const steep = (pct: number) => show("slope", u, Math.abs(pct));
  if (uphillPct !== 0) list.set("Slope", `${steep(uphillPct)} ${uphillPct > 0 ? "up" : "down"}`);
  if (sidePct !== 0) list.set("Falls", `${steep(sidePct)} ${sidePct > 0 ? "right" : "left"}`);
  if (teeM !== 0) list.set("Tee", `${show("height", u, teeM)} up`);
  return list;
}
/** What stands on it: "hill 6 m at 50 m", "basket 95 m", "6 m gap in the trees". */
function stands({ ground }: Settings, u: Units): string[] {
  const { hillM, hillAtM, basketM, basketSideM, gapM, mandoM, mandoSideM } = ground;
  const far = (m: number) => show("distance", u, m);
  const parts: string[] = [];
  if (hillM !== 0)
    parts.push(`${hillM > 0 ? "hill" : "valley"} ${show("height", u, Math.abs(hillM))} at ${far(hillAtM)}`);
  if (basketM > 0)
    parts.push(`basket ${far(basketM)}${basketSideM === 0 ? "" : ` and ${showSide(u, -basketSideM)}`}`);
  if (gapM > 0) parts.push(`${far(gapM)} gap in the trees`);
  if (mandoM > 0)
    parts.push(`mando ${far(mandoM)}${mandoSideM === 0 ? "" : ` and ${showSide(u, -mandoSideM)}`}`);
  return parts;
}
/** how a slope reads in a line: "tee 15 m up" */
const NAMED = new Set(["Tee", "Falls"]);
/** Ground and air in a few words, for a strip that has no room for more numbers. Nothing that is not normal is left out. */
function where(s: Settings, u: Units): string {
  const parts = [...slopes(s, u)].map(([name, text]) =>
    NAMED.has(name) ? `${name.toLowerCase()} ${text}` : text,
  );
  if (s.ground.cover !== "grass") parts.push(coverName(s.ground.cover).split(",")[0]!.toLowerCase());
  return [...stands(s, u), ...parts, ...airWords(s, u)].join(", ");
}
/** Height above the sea and temperature, only when they are not the normal ones. */
function airWords({ air }: Settings, u: Units): string[] {
  const parts: string[] = [];
  if (air.elevationM !== DEFAULT_AIR.elevationM)
    parts.push(`${show("height", u, air.elevationM)} above sea level`);
  if (air.temperatureC !== DEFAULT_AIR.temperatureC) parts.push(show("temperature", u, air.temperatureC));
  return parts;
}
/** The name of the place, or what makes it different. Empty on a level field in normal air. */
function placeWords(s: Settings, u: Units): string {
  const place = placeOf(s.air, s.ground);
  return place ? (place === PLACES[0] ? "" : place.name) : where(s, u);
}

function release(s: Settings, u: Units): Numbers {
  const list: Numbers = new Map();
  for (const f of THROW_FIELDS)
    list.set(f.key === "heightM" ? "Height" : f.label, show(f.kind, u, s.throw[f.key], f.digits));
  const { aimDeg } = s.throw;
  list.set(
    "Aim",
    aimDeg === 0 ? "Straight" : `${show("angle", u, Math.abs(aimDeg), 1)} ${aimDeg > 0 ? "right" : "left"}`,
  );
  const { windMs, windFromDeg } = s.air;
  list.set("Wind", windMs === 0 ? "None" : show("speed", u, windMs, fieldOf("windMs").digits));
  if (windMs > 0) list.set("Wind from", show("angle", u, windFromDeg));
  for (const [name, text] of slopes(s, u)) list.set(name, text);
  return list;
}
const RESULTS = ["Carry", "Lands", "Peak", "In the air"];
const result = (s: FlightSummary, u: Units): Numbers =>
  new Map([
    ["Carry", show("distance", u, s.carryM)],
    ["Lands", showSide(u, s.landingY)],
    ["Peak", show("height", u, s.apexM, 1)],
    ["In the air", show("time", u, s.airTimeS, 1)],
  ]);

/** "Right-hand backhand", and before it what is not normal about the place, because that is easier to forget. */
const how = ({ throw: t }: Settings, there: string): string =>
  there
    ? `${there}, ${t.hand}-hand ${t.throwType}`
    : `${t.hand === "right" ? "Right" : "Left"}-hand ${t.throwType}`;

/** numbers that are left out while the ground is level */
const LEVEL_NAMES = new Set(["Slope", "Falls", "Tee"]);

/** The old value, short: "97.0" for "97.0 km/h", because the unit already stands with the new one. */
const bare = (text: string) => text.replace(/\u00a0(km\/h|mph|rpm|m|ft|s)$/, "");

interface ListProps {
  now: Numbers;
  before: Numbers;
  windFrom?: number;
  /** small, after the carry: what is likely */
  likely?: string;
}
function List({ now, before, windFrom, likely }: ListProps) {
  return (
    // wind and slopes add numbers, and the card must not grow over the buttons below it
    <dl class={now.size > 10 ? "many" : undefined}>
      {[...now].map(([name, text]) => {
        const old = before.get(name) ?? (LEVEL_NAMES.has(name) ? "level" : text);
        return (
          <div key={name} data-name={name}>
            <dt>
              {name}
              {old !== text && <small>was {bare(old)}</small>}
            </dt>
            <dd>
              {text}
              {name === "Wind" && windFrom !== undefined && (
                <span class="arrow" aria-hidden="true" style={{ transform: `rotate(${windFrom}deg)` }}>
                  ↓
                </span>
              )}
              {name === "Carry" && likely && <span class="between">{likely}</span>}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

/** The results, or dashes while they are secret. */
function Outcome({ run }: { run: Run }) {
  const u = units.value;
  const { flight, start } = run;
  if (!isOpen(run)) {
    const secret = new Map(RESULTS.map((name) => [name, "\u2013"]));
    return <List now={secret} before={secret} />;
  }
  const range = rangeOfRun(run);
  return (
    <List
      now={result(flight.summary, u)}
      before={result((start ?? flight).summary, u)}
      likely={range ? span("distance", u, range.carry) : undefined}
    />
  );
}

/** What the throw did in words: the tree, the basket, and what the changes brought. */
function Said({ run }: { run: Run }) {
  const { entry, flight, start } = run;
  const u = units.value;
  const open = isOpen(run);
  const place = [
    treeWords(flight, u),
    mandoWords(entry.ground, flight, u),
    basketWords(entry.ground, flight, u),
  ].filter((w) => w !== null);
  return (
    <div class="said">
      <TheirsLine held="sideways" />
      {trial.value && <p class="met">Only trying: {trial.value.name.toLowerCase()}</p>}
      {open && place.length > 0 && <p class="met">{place.join(". ")}</p>}
      {open && start && <p class="versus">{difference(start.summary, flight.summary, u)}</p>}
    </div>
  );
}

function Picks() {
  if (runs.value.length < 2) return null;
  const { entry } = activeRun.value;
  return (
    <div class="picks">
      {runs.value.map((r) => (
        <button
          key={r.entry.id}
          type="button"
          aria-pressed={r.entry.id === entry.id}
          aria-label={`Show throw ${r.entry.slot + 1}: ${r.entry.name}`}
          style={{ "--run": r.style.color, "--on-run": r.style.ink }}
          onClick={() => pick(r.entry.id)}
        >
          {r.entry.slot + 1}
        </button>
      ))}
    </div>
  );
}

/** The numbers of the strip. What is missing here, height, slope and air, stands beside the name of the disc. */
const STRIP = ["Speed", "Spin", "Launch", "Aim", "Nose", "Hyzer", "Wobble", "Wind"];

/** A tap on numbers opens the settings they come from. */
const Opener = ({ to, says }: { to: Tab; says: string }) => (
  <button type="button" class="opener" aria-label={says} onClick={() => openTab(to)} />
);

/** Under the field of a wide window: every number of the selected throw, with the old value of what was changed. */
export function Strip() {
  const run = activeRun.value;
  const { entry, style } = run;
  const u = units.value;
  const [now, before] = [entry, entry.start].map((e) => {
    const all = release(e, u);
    const list = new Map([...STRIP, "Height"].map((name) => [name, all.get(name)!]));
    const from = all.get("Wind from");
    if (from) list.set("Wind", `${list.get("Wind")} ${from}`);
    return list;
  }) as [Numbers, Numbers];
  const [disc, was] = [entry, entry.start].map((e) => fullName(discOf(e.discId)));
  return (
    <section
      class="card strip"
      aria-label="Numbers of this throw"
      style={{ "--run": style.color, "--on-run": style.ink }}
    >
      <Said run={run} />
      <button
        type="button"
        class="whose-throw"
        title={how(entry, where(entry, u))}
        onClick={() => openTab("disc")}
      >
        <span class="badge">{entry.slot + 1}</span>
        <span class="thrown">{entry.name}</span>
        <b class="held">{disc}</b>
        {disc === was ? (
          <span class="about">{how(entry, placeWords(entry, u))}</span>
        ) : (
          <small>was {was}</small>
        )}
      </button>
      <div class="release">
        <List now={now} before={before} windFrom={entry.air.windMs > 0 ? entry.air.windFromDeg : undefined} />
        <Opener to="throw" says="Change the release" />
      </div>
      <div class="outcome">
        <Outcome run={run} />
        <Opener to="result" says="All results" />
      </div>
    </section>
  );
}

/** On a phone the picture has the whole screen. The numbers are one line on it, everything else is a tap away. */
export function ThrowCard() {
  const run = activeRun.value;
  const { entry, style } = run;
  const u = units.value;
  const all = release(entry, u);
  const strip = new Map(STRIP.map((name) => [name, all.get(name)!]));
  const place = placeWords(entry, u);
  return (
    <section
      class="card"
      aria-label="Numbers of this throw"
      style={{ "--run": style.color, "--on-run": style.ink }}
    >
      <div class="bar">
        <Picks />
        <button
          type="button"
          class="chip glass"
          aria-label="Disc and place"
          onClick={() => openTab(place ? "place" : "disc")}
        >
          <b>{fullName(discOf(entry.discId))}</b>
          {place && <span>{place}</span>}
        </button>
      </div>
      <button
        type="button"
        class="glass gear"
        aria-expanded={panel.value}
        aria-label="Settings"
        onClick={() => (panel.value = !panel.value)}
      >
        <svg viewBox="0 0 20 20" width="22" height="22" aria-hidden="true">
          <path
            d="M3 6h7m4 0h3M3 14h3m4 0h7M12 3.5v5M8 11.5v5"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
          />
        </svg>
      </button>
      {!lineup.value && <AimPad />}
      <div class="numbers">
        <Said run={run} />
        <div class="release">
          <List
            now={strip}
            before={strip}
            windFrom={entry.air.windMs > 0 ? entry.air.windFromDeg : undefined}
          />
          <Opener to="throw" says="Change the release" />
        </div>
        <div class="outcome">
          <Outcome run={run} />
          <Opener to="result" says="All results" />
        </div>
      </div>
    </section>
  );
}
