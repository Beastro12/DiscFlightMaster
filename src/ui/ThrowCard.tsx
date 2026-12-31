import { DISCS } from "../data/discs";
import type { FlightSummary } from "../physics";
import type { Settings } from "../state/codec";
import { DEFAULT_AIR, fieldOf, THROW_FIELDS } from "../state/fields";
import { activeRun, units } from "../state/store";
import { show, showSide, type Units } from "../state/units";

/** Name and text of each number, rounded like the box where it was typed. */
type Numbers = Map<string, string>;

function release(s: Settings, u: Units): Numbers {
  const list: Numbers = new Map();
  for (const f of THROW_FIELDS)
    list.set(f.key === "heightM" ? "Height" : f.label, show(f.kind, u, s.throw[f.key], f.digits));
  const { windMs, windFromDeg } = s.air;
  list.set("Wind", windMs === 0 ? "None" : show("speed", u, windMs, fieldOf("windMs").digits));
  if (windMs > 0) list.set("Wind from", show("angle", u, windFromDeg));
  return list;
}
const result = (s: FlightSummary, u: Units): Numbers =>
  new Map([
    ["Carry", show("distance", u, s.carryM)],
    ["Lands", showSide(u, s.landingY)],
    ["Peak", show("height", u, s.apexM, 1)],
    ["In the air", show("time", u, s.airTimeS, 1)],
  ]);

/** "Destroyer, right-hand backhand". Thin or cold air is named only when it is not the normal one. */
function about(s: Settings, discId: string, u: Units): string {
  const disc = DISCS[discId]!.name.replace(/ \(.*/, "");
  const parts = [disc, `${s.throw.hand}-hand ${s.throw.throwType}`];
  if (s.air.elevationM !== DEFAULT_AIR.elevationM) parts.push(`${show("height", u, s.air.elevationM)} up`);
  if (s.air.temperatureC !== DEFAULT_AIR.temperatureC) parts.push(show("temperature", u, s.air.temperatureC));
  return parts.join(", ");
}

/** The old value, short: "97.0" for "97.0 km/h", because the unit already stands with the new one. */
const bare = (text: string) => text.replace(/\u00a0(km\/h|mph|rpm|m|ft|s)$/, "");

function List({ now, before }: { now: Numbers; before: Numbers }) {
  return (
    <dl>
      {[...now].map(([name, text]) => {
        const old = before.get(name) ?? text;
        return (
          <div key={name}>
            <dt>
              {name}
              {old !== text && <small>was {bare(old)}</small>}
            </dt>
            <dd>{text}</dd>
          </div>
        );
      })}
    </dl>
  );
}

/** Every number of the selected throw next to its flight. A changed number also shows what it was. */
export function ThrowCard() {
  const { entry, flight, start, style } = activeRun.value;
  const u = units.value;
  return (
    <section class="card" aria-label="Numbers of this throw" style={{ "--run": style.color }}>
      <header>
        <span class="badge">{entry.slot + 1}</span>
        <h2>{entry.name}</h2>
        <p>{about(entry, entry.discId, u)}</p>
      </header>
      <List now={release(entry, u)} before={release(entry.start, u)} />
      <List now={result(flight.summary, u)} before={result((start ?? flight).summary, u)} />
    </section>
  );
}
