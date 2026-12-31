import { DISCS } from "../data/discs";
import type { FlightSummary } from "../physics";
import { difference } from "../state/difference";
import { activeRun, runs, units } from "../state/store";
import { show, showSide } from "../state/units";

/** Results of the selected throw as a tee sign, then every throw side by side. */
export function Results() {
  const { entry, flight, start, style } = activeRun.value;
  const s = flight.summary;
  const u = units.value;
  const rows: [string, (s: FlightSummary) => string][] = [
    ["Carry", (x) => show("distance", u, x.carryM)],
    ["With skip", (x) => show("distance", u, x.totalM)],
    ["Peak height", (x) => show("height", u, x.apexM, 1)],
    ["Most right", (x) => show("distance", u, x.maxRightM)],
    ["Most left", (x) => show("distance", u, x.maxLeftM)],
    ["Lands", (x) => showSide(u, x.landingY)],
    ["Flight time", (x) => show("time", u, x.airTimeS, 1)],
  ];
  return (
    <section class="sign" aria-label="Results" style={{ "--run": style.color }}>
      <div class="big">
        <p class="who">
          <span class="badge">{entry.slot + 1}</span> {entry.name}
        </p>
        <p class="distance">
          {show("distance", u, s.carryM)}
          <small>carry to first ground contact</small>
        </p>
        {start && <p class="versus">{difference(start.summary, s, u)}</p>}
        {!flight.landed && (
          <p class="warn">Still in the air after 30 seconds, so these numbers stop there.</p>
        )}
        {DISCS[entry.discId]!.kind === "estimated" && (
          <p class="est">Estimated disc. Not measured on the field yet.</p>
        )}
      </div>
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolling table must be reachable by keyboard */}
      <div class="scroll" role="region" aria-label="All throws compared" tabIndex={0}>
        <table>
          <thead>
            <tr>
              <th scope="col">Throw</th>
              {rows.map(([name]) => (
                <th key={name} scope="col">
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {runs.value.map((r) => (
              <tr key={r.entry.id} class={r.entry.id === entry.id ? "active" : ""}>
                <th scope="row" style={{ "--run": r.style.color }}>
                  <span class="badge">{r.entry.slot + 1}</span> {r.entry.name}
                </th>
                {rows.map(([name, read]) => (
                  <td key={name}>{read(r.flight.summary)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
