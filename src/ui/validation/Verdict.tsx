import { useMemo } from "preact/hooks";
import { ALL_DISCS, DISC_TYPES, DISCS, HELD, isSlow, SETTINGS, shortName } from "../../data/discs";
import { flyPublishedThrow, PUBLISHED } from "../../data/validation";
import { units } from "../../state/store";
import { quantity, show } from "../../state/units";
import { Wide } from "./bits";

const MPH = 0.44704;
/** speeds of the flights each disc is set on */
const SPEEDS = [40, 50, 60].map((mph) => mph * MPH);

export function Verdict() {
  const short = useMemo(() => {
    const off = PUBLISHED.throws.map((p) => {
      const r = flyPublishedThrow(ALL_DISCS.wraith!, p);
      return Math.round((1 - r.modelM / r.measuredM) * 100);
    });
    return [Math.min(...off), Math.max(...off)];
  }, []);
  const u = units.value;
  const all = Object.values(DISCS).filter((d) => !isSlow(d));
  const held = Object.entries(HELD);
  const reasons = [...new Set(Object.values(HELD))];
  // the Tern is set on its own filmed throws first, and they disagree with the slowest of these flights
  const worst = Math.max(...all.filter((d) => d.id !== "tern").flatMap((d) => SETTINGS[d.id]!.keptOutM));
  const dist = quantity("distance", u);
  return (
    <section class="verdict" aria-labelledby="verdict-h">
      <h2 id="verdict-h">How accurate is it?</h2>
      <p class="lead">
        Ten throws of golf discs have been measured well enough to test this page: three Wraiths by drone,
        three Terns on film and four Destroyers with a laser. Those count most. Everything else here is
        calculated, and the range beside each distance shows how much that leaves open.
      </p>
      <dl>
        <div>
          <dt>Six throws with a measured release</dt>
          <dd>
            <strong>Each predicted to about {show("distance", u, 3)} along its path</strong>
            Three Terns and three Wraiths. Each was worked out from the other five, so none tested itself.
            They only agree if the wind in the Wraith study was {show("speed", u, 2)} weaker than reported.
          </dd>
        </div>
        <div>
          <dt>The three Wraiths with the wind as reported</dt>
          <dd>
            <strong>
              {short[0]} to {short[1]} % too short
            </strong>
            The release and the wind have errors of their own, and the measured distance lies inside what
            those allow. So we cannot say if the model or the wind is off.
          </dd>
        </div>
        <div>
          <dt>Where a flat driver bends</dt>
          <dd>
            <strong>Within {show("distance", u, Math.ceil(worst))} to the side</strong>
            of flights that <a href="https://thedisclab.com">The Disc Lab</a> calculated from film, up to{" "}
            {show("speed", u, SPEEDS[2]!)}, each on a flight the disc was not set on. That is a second-hand
            source, and it only has flat throws.
          </dd>
        </div>
        <div>
          <dt>Midranges and putters</dt>
          <dd>
            <strong>Nobody has published a measured throw</strong>
            Lift and drag were measured in a wind tunnel. The distance can be off by about a tenth.
          </dd>
        </div>
        <div>
          <dt>Uphill and downhill</dt>
          <dd>
            <strong>As course designers count</strong>
            Their rule: a hole plays three times its climb longer. Our discs give 2.4 to 3.2 times. The model
            was never set on that.
          </dd>
        </div>
        <div>
          <dt>How often a shot stops near the basket</dt>
          <dd>
            <strong>Good for comparing, too high to count on</strong>
            It comes from how much the throws of one experienced player vary. Misjudging the wind or the
            distance is not in it, and we found no counts of real throws to check it with.
          </dd>
        </div>
        <div>
          <dt>The metres on the ground</dt>
          <dd>
            <strong>Trust the order, not the metres</strong>
            How soft turf is and how it grips was measured, with golf balls. Nobody has measured a disc that
            lands on it. What leaves and twigs take from a disc is calculated as well.
          </dd>
        </div>
      </dl>
      <Wide label="How far each disc is off">
        <table class="off">
          <caption>
            How far to the side each disc is off on a flat flight of The Disc Lab it was not set on,{" "}
            {dist.unit}
          </caption>
          <thead>
            <tr>
              <th scope="col">Disc</th>
              {SPEEDS.map((v) => (
                <th key={v} scope="col">
                  {quantity("speed", u).toShown(v).toFixed(0)} <small>{quantity("speed", u).unit}</small>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {DISC_TYPES.flatMap(([type]) => Object.values(DISCS).filter((d) => d.type === type)).map((d) => (
              <tr key={d.id}>
                <th scope="row">{shortName(d)}</th>
                {SPEEDS.map((v, i) => {
                  const m = SETTINGS[d.id]!.keptOutM[i];
                  return (
                    <td key={v}>{m === undefined ? "–" : dist.toShown(m).toFixed(u === "metric" ? 1 : 0)}</td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </Wide>
      <h3>{held.length} discs are held back</h3>
      <p>
        These were put aside before the discs were set again in January 2027. We have not gone through them
        one by one since.
      </p>
      <ul>
        {reasons.map((why) => (
          <li key={why}>
            {why}:{" "}
            {held
              .filter(([, w]) => w === why)
              .map(([id]) => shortName(ALL_DISCS[id]!))
              .join(", ")}
          </li>
        ))}
      </ul>
    </section>
  );
}
