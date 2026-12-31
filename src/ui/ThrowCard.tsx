import { DISCS, shortName } from "../data/discs";
import type { FlightSummary } from "../physics";
import type { Settings } from "../state/codec";
import { difference } from "../state/difference";
import { coverName, DEFAULT_AIR, fieldOf, THROW_FIELDS } from "../state/fields";
import { activeRun, pick, runs, units } from "../state/store";
import { show, showSide, type Units } from "../state/units";
import { AimPad } from "./AimPad";

/** Name and text of each number, rounded like the box where it was typed. */
type Numbers = Map<string, string>;

/** Only what is not level. */
function slopes({ ground: { uphillPct, sidePct, teeM } }: Settings, u: Units): Numbers {
  const list: Numbers = new Map();
  const steep = (pct: number) => show("slope", u, Math.abs(pct));
  if (uphillPct !== 0) list.set("Slope", `${steep(uphillPct)} ${uphillPct > 0 ? "up" : "down"}`);
  if (sidePct !== 0) list.set("Falls", `${steep(sidePct)} ${sidePct > 0 ? "right" : "left"}`);
  if (teeM !== 0) list.set("Tee", `${show("height", u, teeM)} up`);
  return list;
}
/** The ground in a few words, for the strip that has no room for more numbers. */
function where(s: Settings, u: Units): string {
  const list = slopes(s, u);
  const parts = [...list].map(([name, text]) => (name === "Tee" ? `tee ${text}` : name === "Falls" ? `falls ${text}` : text));
  if (s.ground.cover !== "grass") parts.push(coverName(s.ground.cover).split(",")[0]!.toLowerCase());
  return parts.join(", ");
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
const result = (s: FlightSummary, u: Units): Numbers =>
  new Map([
    ["Carry", show("distance", u, s.carryM)],
    ["Lands", showSide(u, s.landingY)],
    ["Peak", show("height", u, s.apexM, 1)],
    ["In the air", show("time", u, s.airTimeS, 1)],
  ]);

/** "Right-hand backhand". Thin or cold air is named only when it is not the normal one. */
function about(s: Settings, u: Units): string {
  const parts = [`${s.throw.hand === "right" ? "Right" : "Left"}-hand ${s.throw.throwType}`];
  if (s.air.elevationM !== DEFAULT_AIR.elevationM) parts.push(`${show("height", u, s.air.elevationM)} above sea level`);
  if (s.ground.cover !== "grass") parts.push(coverName(s.ground.cover).toLowerCase());
  if (s.air.temperatureC !== DEFAULT_AIR.temperatureC) parts.push(show("temperature", u, s.air.temperatureC));
  return parts.join(", ");
}

/** numbers that are left out while the ground is level */
const LEVEL_NAMES = new Set(["Slope", "Falls", "Tee"]);

/** The old value, short: "97.0" for "97.0 km/h", because the unit already stands with the new one. */
const bare = (text: string) => text.replace(/\u00a0(km\/h|mph|rpm|m|ft|s)$/, "");

function List({ now, before, windFrom }: { now: Numbers; before: Numbers; windFrom?: number }) {
  return (
    <dl>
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
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

/** What changed. The seconds are the part an upright phone has no room for: they stand among the numbers below. */
function Versus({ text }: { text: string }) {
  const seconds = text.search(/, [\d.]+\u00a0s /);
  return (
    <p class="versus">
      {seconds < 0 ? text : text.slice(0, seconds)}
      {seconds >= 0 && <span class="seconds">{text.slice(seconds)}</span>}
    </p>
  );
}

/**
 * Every number of the selected throw, on the picture of its flight. A wide window has them in a card at the left with
 * the old value of what was changed; a small one in a strip at the lower edge, with the other throws one tap away.
 */
export function ThrowCard() {
  const { entry, flight, start, style } = activeRun.value;
  const u = units.value;
  const { windMs, windFromDeg } = entry.air;
  return (
    <section
      class="card"
      aria-label="Numbers of this throw"
      style={{ "--run": style.color, "--on-run": style.ink }}
    >
      {runs.value.length > 1 && (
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
      )}
      <AimPad />
      <div class="numbers">
        <header>
          <span class="badge">{entry.slot + 1}</span>
          <h2>{entry.name}</h2>
          <p class="held">
            {shortName(DISCS[entry.discId]!)}
            {entry.discId !== entry.start.discId && (
              <small>was {shortName(DISCS[entry.start.discId]!)}</small>
            )}
          </p>
          <p class="where">{where(entry, u)}</p>
          <p class="about">{about(entry, u)}</p>
          {start && <Versus text={difference(start.summary, flight.summary, u)} />}
        </header>
        <List
          now={release(entry, u)}
          before={release(entry.start, u)}
          windFrom={windMs > 0 ? windFromDeg : undefined}
        />
        <List now={result(flight.summary, u)} before={result((start ?? flight).summary, u)} />
      </div>
    </section>
  );
}
