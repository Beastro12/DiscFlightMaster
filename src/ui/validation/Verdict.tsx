import { useMemo } from "preact/hooks";
import { destroyer, wraith } from "../../data/discs";
import { flyPublishedThrow, PUBLISHED } from "../../data/validation";
import { type Disc, simulate } from "../../physics";
import { DEFAULT_AIR, DEFAULT_THROW } from "../../state/fields";
import { units } from "../../state/store";
import { show } from "../../state/units";

/** The Wraith with the lift correction of the Destroyer, but without its extra stability. */
const corrected: Disc = {
  ...wraith,
  adjust: { ...wraith.adjust, cdScale: destroyer.adjust.cdScale, clScale: destroyer.adjust.clScale },
};

/** "10 to 13 % short", going by the sign of the errors. */
function rangeText(percent: number[]): string {
  const lo = Math.round(Math.min(...percent));
  const hi = Math.round(Math.max(...percent));
  const span = (a: number, b: number) => (a === b ? `${a}` : `${a} to ${b}`);
  if (hi <= 0) return `${span(-hi, -lo)} % short`;
  if (lo >= 0) return `${span(lo, hi)} % long`;
  return `${-lo} % short to ${hi} % long`;
}

export function Verdict() {
  const r = useMemo(() => {
    const against = (disc: Disc) => {
      const all = PUBLISHED.throws.map((p) => flyPublishedThrow(disc, p));
      return {
        percent: all.map((x) => (x.modelM / x.measuredM - 1) * 100),
        early: Math.max(...all.map((x) => -x.lateS)),
      };
    };
    return {
      carry: simulate(DEFAULT_THROW, destroyer, DEFAULT_AIR, { skip: false }).summary.carryM,
      plain: against(wraith),
      fitted: against(corrected),
    };
  }, []);
  const u = units.value;
  return (
    <section class="verdict" aria-labelledby="verdict-h">
      <h2 id="verdict-h">How accurate is it?</h2>
      <p class="lead">
        The Destroyer here is an estimate, not a measured disc. We found no published measurements of how a
        real one flies.
      </p>
      <dl>
        <div>
          <dt>Fitted to {PUBLISHED.throws.length} measured throws</dt>
          <dd>
            <strong>{rangeText(r.fitted.percent)}</strong>
            These are throws of a Wraith, a similar driver. With its published data alone the model was{" "}
            {rangeText(r.plain.percent)}, so its lift was raised by{" "}
            {Math.round((destroyer.adjust.clScale - 1) * 100)} %. It still lands up to{" "}
            {show("time", u, r.fitted.early, 1)} too early. We do not know why. The three throws alone would
            also allow no raise at all.
          </dd>
        </div>
        <div>
          <dt>Tested on 4 throws it was not fitted to</dt>
          <dd>
            <strong>Probably too short</strong>
            An experienced player threw four Destroyers {show("distance", u, 122)} to{" "}
            {show("distance", u, 125)} into a headwind, measured by laser. For such throws the model gives
            about {show("distance", u, 110)} without wind, and less with a headwind. The releases were not
            recorded, and the four may have been good throws.
          </dd>
        </div>
        <div>
          <dt>The Destroyer’s stability</dt>
          <dd>
            <strong>Not measured</strong>
            It is set from player reviews. In fast, flat throws the model still turns over where a real one
            should hold. The model carries {show("distance", u, r.carry)} at{" "}
            {show("speed", u, DEFAULT_THROW.speedMs)}.
          </dd>
        </div>
        <div>
          <dt>What it can tell you</dt>
          <dd>
            <strong>The direction, not the exact distance</strong>
            More speed goes farther: that is the safest answer here. Nose, launch and hyzer belong together:
            change one and the best value of the others moves too.
          </dd>
        </div>
      </dl>
    </section>
  );
}
