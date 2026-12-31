import { useMemo } from "preact/hooks";
import { destroyer } from "../../data/discs";
import { type Disc, type SourceTag, simulate } from "../../physics";
import { DEFAULT_AIR, DEFAULT_THROW } from "../../state/fields";
import { units } from "../../state/store";
import { quantity, show } from "../../state/units";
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
const VALUES: Record<string, [string, (d: Disc) => string]> = {
  flightNumbers: ["Flight numbers", (d) => `${d.flightNumbers.join(" / ")}, a label the model never uses`],
  massKg: ["Weight", (d) => `${d.massKg * 1000} g`],
  diameterM: ["Diameter", (d) => `${(d.diameterM * 100).toFixed(1)} cm`],
  heightM: ["Height", (d) => `${(d.heightM * 100).toFixed(1)} cm`],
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

const MPH = 0.44704;

export function Sources() {
  const u = units.value;
  const weak = useMemo(() => {
    const fly = (mph: number, hyzerDeg = 0) =>
      simulate({ ...DEFAULT_THROW, speedMs: mph * MPH, hyzerDeg }, destroyer, DEFAULT_AIR, {
        skip: false,
        dt: 2e-3,
      }).summary;
    const turnsAt = (hyzerDeg: number) => {
      let mph = 60;
      while (mph < 90 && fly(mph, hyzerDeg).landingY > 0) mph++;
      return mph * MPH;
    };
    return {
      flat: turnsAt(0),
      hyzer: turnsAt(5),
      gain: (fly(70).carryM - fly(55).carryM) / (15 * MPH),
    };
  }, []);
  // distance per shown speed unit
  const per = (si: number) =>
    `${quantity("distance", u).toShown(quantity("speed", u).toSi(si)).toFixed(1)} ${quantity("distance", u).unit} per ${quantity("speed", u).unit}`;
  const secondHand = (7 * 0.3048) / MPH;
  return (
    <section aria-labelledby="sources-h">
      <h2 id="sources-h">Where the numbers come from</h2>
      <Wide label="Sources of the Destroyer’s numbers">
        <table class="sources">
          <thead>
            <tr>
              <th scope="col">What</th>
              <th scope="col">Value</th>
              <th scope="col">How sure</th>
              <th scope="col">Source</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(destroyer.sources).map(([key, s]) => (
              <tr key={key}>
                <th scope="row">{VALUES[key]?.[0] ?? key}</th>
                <td>{VALUES[key]?.[1](destroyer) ?? ""}</td>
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
          <b>High speed.</b> Thrown flat at {show("speed", u, weak.flat)} or more, or with 5° of hyzer at{" "}
          {show("speed", u, weak.hyzer)} or more, the model turns over and lands right of the line. Real
          drivers also turn more with speed, but reviews say this one holds up longer.
        </li>
        <li>
          <b>Speed to distance.</b> The model gains about {per(weak.gain)} between{" "}
          {show("speed", u, 55 * MPH)} and {show("speed", u, 70 * MPH)}. A second-hand report of a radar study
          says about {per(secondHand)}. That report is not confirmed.
        </li>
        <li>
          <b>Skip.</b> We found no measurements of how discs bounce on grass. The collision is calculated, but
          bounce and friction of the grass are assumptions. How easily it rolls comes from footballs on real
          pitches.
        </li>
        <li>
          <b>Spin.</b> Wind tunnel tests on Frisbees found that spin hardly changes lift and drag, so it adds
          little distance here. A spinning disc also gets a side force and a rolling push from the air. They
          are left out and may move the landing by 20 m. The rolling push was measured on a Frisbee, but with
          that value three measured driver throws fit much worse. We found no published value for a driver.
        </li>
        <li>
          <b>Wobble.</b> Its rhythm fits a filmed throw, and it settles within a second, as it does on a
          Frisbee with sensors. So a bad wobble costs the model fade but hardly any distance. Players see it
          as really bad, and we have not found out why, so do not trust the distance here.
        </li>
        <li>
          <b>Wind</b> follows the standard profile over short grass. The speed you enter is the wind at 2 m.
        </li>
        <li>
          <b>Left out:</b> humidity.
        </li>
      </ul>
      <p class="links">
        <a href={`${DOCS}/PHYSICS.md`}>Equations and calibration</a>
        <a href={`${DOCS}/DATA_CATALOGUE.md`}>All sources and gaps</a>
      </p>
    </section>
  );
}
