import { shortName } from "../../data/discs";
import { discOf } from "../../data/discs/own";
import type { Disc, SourceTag } from "../../physics";
import { activeRun } from "../../state/store";
import { Wide } from "./bits";

const DOCS = "https://github.com/Beastro12/DiscFlightMaster/blob/main/docs";
const TAGS: Record<SourceTag, string> = {
  VER: "Checked at the source",
  INF: "Our own calculation",
  UNV: "Not confirmed",
  P: "Project decision",
};
const signed = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v)}`;
const small = (v: number) => {
  const [a, b] = v.toExponential().split("e");
  return `${a!.replace("-", "−")} × 10${[...b!].map((c) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[Number(c)] ?? (c === "-" ? "⁻" : "")).join("")}`;
};

/** Name and value for every entry in the disc's list of sources. */
export const VALUES: Record<string, [string, (d: Disc) => string]> = {
  flightNumbers: ["Flight numbers", (d) => `${d.flightNumbers.join(" / ")}, a label the model never uses`],
  massKg: ["Weight", (d) => `${Number((d.massKg * 1000).toFixed(1))} g`],
  diameterM: ["Diameter", (d) => `${(d.diameterM * 100).toFixed(1)} cm`],
  heightM: ["Height", (d) => `${(d.heightM * 100).toFixed(1)} cm`],
  rimWidthM: ["Rim width", (d) => `${(d.rimWidthM * 100).toFixed(1)} cm`],
  rimDepthM: ["Rim depth", (d) => `${(d.rimDepthM * 100).toFixed(1)} cm`],
  inertiaPerMass: [
    "Resistance to turning, per kg",
    (d) =>
      `${small(d.inertiaPerMass.axial)} m² about its axis, ${small(d.inertiaPerMass.transverse)} m² across it`,
  ],
  aero: [
    "Lift, drag and pitching moment",
    (d) =>
      `Table, ${signed(d.aero.alphaDeg[0]!)}° to ${signed(d.aero.alphaDeg[d.aero.alphaDeg.length - 1]!)}°`,
  ],
  adjust: [
    "Change to that table",
    (d) => `Moment ${signed(d.adjust.cmShift)}, drag × ${d.adjust.cdScale}, lift × ${d.adjust.clScale}`,
  ],
  pitchDamping: ["Wobble damping", (d) => signed(d.pitchDamping)],
  spinDecay: ["Loss of spin", (d) => `${small(d.spinDecay)} s/rad`],
  spinRoll: ["Roll caused by spin", (d) => signed(d.spinRoll)],
};

export function Sources() {
  const disc = discOf(activeRun.value.entry.discId);
  return (
    <section aria-labelledby="sources-h">
      <h2 id="sources-h">Where the numbers come from</h2>
      <p>
        For the disc you have in hand, the {shortName(disc)}. Choose another in the simulator to see its own.
      </p>
      <Wide label="Sources of the disc’s numbers">
        <table class="sources">
          <thead>
            <tr>
              <th scope="col">What</th>
              <th scope="col">Value</th>
              <th scope="col">Golf disc</th>
              <th scope="col">How sure</th>
              <th scope="col">Source</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(disc.sources).map(([key, s]) => (
              <tr key={key}>
                <th scope="row">{VALUES[key]?.[0] ?? key}</th>
                <td>{VALUES[key]?.[1](disc) ?? ""}</td>
                <td>{s.on.join(", ") || "None"}</td>
                <td>
                  <span class={`sure ${s.tag}`}>{TAGS[s.tag]}</span>
                </td>
                <td>{s.text}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Wide>
      <h3>Known weak spots</h3>
      <ul class="weak">
        <li>
          <b>Your own disc.</b> Plastic, weight, wear and mould run change a disc. These follow the few that
          were filmed.
        </li>
        <li>
          <b>Hyzer and high throws.</b> How far each disc turns and fades is set on flat flights. For throws
          with hyzer there are only the ten measured ones of three drivers, named above.
        </li>
        <li>
          <b>Very fast throws.</b> Above 113 km/h (70 mph) there is nothing to compare with, except the
          distance record of 2012, which fits within a tenth.
        </li>
        <li>
          <b>Tail wind.</b> It carries the disc along, but takes lift away. Here a drive of normal height goes
          a little farther and wants less hyzer, as players say. One that stays low drops early. Three
          measured throws went farther than the model says.
        </li>
        <li>
          <b>Ground.</b> We found no measurement of a golf disc on any ground. Grass gives way as turf did
          under golf balls, which was measured. Friction, snow, ice and hard ground are estimates in part, and
          we tried each over a wide span for the range.
        </li>
        <li>
          <b>Wobble.</b> Its rhythm fits a filmed drive. How fast it settles is calculated and was never
          measured on a golf disc. Alone it costs little, as long as the throw is not close to turning over.
          In real throws it comes with less speed, the nose up and more hyzer, and those cost the metres:
          about 18 m from a clean throw to a really bad one. That link comes from 129 drives of one player,
          few of them really bad.
        </li>
        <li>
          <b>Spin.</b> A side force and a rolling push from spin are left out: no golf driver was measured.
          The settings of each disc take up most of it.
        </li>
        <li>
          <b>Hill and wind.</b> One even slope, and at most one hill or valley across the field. The wind over
          it follows a rule of thumb from a building code. No round mounds, no shelter from the wind behind
          hills or trees. Humidity is left out: less than 1 %.
        </li>
        <li>
          <b>Trees.</b> We found no measurement of a golf disc against a tree. The hit on a trunk is
          calculated, how much it bounces is an estimate. How much speed leaves take is calculated, and could
          be half or twice as much. Close to a trunk a centimetre decides, so look at the range and not at the
          single number.
        </li>
      </ul>
      <p class="links">
        <a href={`${DOCS}/PHYSICS.md`}>Equations and calibration</a>
        <a href={`${DOCS}/DATA_CATALOGUE.md`}>All sources and gaps</a>
      </p>
    </section>
  );
}
