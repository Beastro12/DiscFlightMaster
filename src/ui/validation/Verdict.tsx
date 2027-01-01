import { useMemo } from "preact/hooks";
import { ALL_DISCS, DISC_TYPES, DISCS, HELD, isSlow, SETTINGS, shortName } from "../../data/discs";
import { flyPublishedThrow, PUBLISHED } from "../../data/validation";
import { units } from "../../state/store";
import { quantity, show } from "../../state/units";
import { Wide } from "./bits";

const MPH = 0.44704;
/** speeds of the flights each disc is set on */
const SPEEDS = [40, 50, 60, 70].map((mph) => mph * MPH);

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
  const worst = (speeds: number[]) =>
    Math.max(...all.flatMap((d) => speeds.map((i) => SETTINGS[d.id]!.keptOutM[i]!)));
  const dist = quantity("distance", u);
  return (
    <section class="verdict" aria-labelledby="verdict-h">
      <h2 id="verdict-h">How accurate is it?</h2>
      <p class="lead">
        Every driver here follows flights of that same disc. <a href="https://thedisclab.com">The Disc Lab</a>{" "}
        filmed real throws and calculated flights from them. We set three numbers per disc on those. Midranges
        and putters take lift and drag from a wind tunnel instead.
      </p>
      <dl>
        <div>
          <dt>Drivers, flat throws up to {show("speed", u, SPEEDS[2]!)}</dt>
          <dd>
            <strong>Within {show("distance", u, Math.ceil(worst([0, 1, 2])))}</strong>
            of The Disc Lab, on a flight the disc was not set on. At {show("speed", u, SPEEDS[3]!)} within{" "}
            {show("distance", u, Math.ceil(worst([3])))}. That says how well we follow this one source on a
            throw without hyzer, not how close it is to the field. With hyzer or wind it can be more.
          </dd>
        </div>
        <div>
          <dt>Midranges and putters</dt>
          <dd>
            <strong>The wind tunnel decides</strong>
            The filmed flights put a putter about as far as a fairway driver. A wind tunnel and players say
            otherwise, so those flights only set where the disc bends. The distance can be off by about a
            tenth.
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
          <dt>Three measured throws in a tail wind</dt>
          <dd>
            <strong>
              {short[0]} to {short[1]} % too short
            </strong>
            These are throws of a Wraith, filmed by a drone, with 4.8 m/s of wind reported. A weaker wind
            alone does not explain it: with 2 to 3 m/s they are still 9 to 16 % short. We do not know the
            cause.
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
          <dt>Not measured by anyone</dt>
          <dd>
            <strong>The metres on the ground</strong>
            How far a disc skips is an estimate. On short grass it agrees with an experienced player, 5 to 10
            m for a full drive. For the rest trust the order, not the metres.
          </dd>
        </div>
      </dl>
      <Wide label="How far each disc is off">
        <table class="off">
          <caption>
            How far each disc is off on a flat throw it was not set on, {dist.unit}, middle of the whole path.
            Midranges and putters: to the side only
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
        Every disc also has to agree with a source it was not set on: the maker's numbers, and how far players
        throw it. These do not, and nobody knows yet which source is right.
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
