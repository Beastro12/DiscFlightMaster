import { useMemo } from "preact/hooks";
import { destroyer, wraith } from "../../data/discs";
import { flyPublishedThrow, PUBLISHED } from "../../data/validation";
import { type Disc, simulate } from "../../physics";
import { DEFAULT_AIR, DEFAULT_THROW } from "../../state/fields";
import { units } from "../../state/store";
import { show } from "../../state/units";

/** The design target from docs/PLAN.md: a decision, not a measurement. */
const TARGET_M = 350 * 0.3048;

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
        rms: Math.sqrt(all.reduce((s, x) => s + x.rmsM ** 2, 0) / all.length),
      };
    };
    return {
      carry: simulate(DEFAULT_THROW, destroyer, DEFAULT_AIR, { skip: false }).summary.carryM,
      plain: against(wraith),
      shifted: against(destroyer),
    };
  }, []);
  const u = units.value;
  const backed = r.shifted.rms < r.plain.rms;
  return (
    <section class="verdict" aria-labelledby="verdict-h">
      <h2 id="verdict-h">How accurate is it?</h2>
      <p class="lead">
        The Destroyer here is an estimate, not a measured disc. We found no published measurements of how a
        real one flies.
      </p>
      <dl>
        <div>
          <dt>Tuned to a target</dt>
          <dd>
            <strong>{show("distance", u, r.carry)}</strong>
            This is what the model carries at {show("speed", u, DEFAULT_THROW.speedMs)}. It was tuned to come
            near {show("distance", u, TARGET_M)}. That number is a design target. Nobody measured it.
          </dd>
        </div>
        <div>
          <dt>Checked against {PUBLISHED.throws.length} real throws</dt>
          <dd>
            <strong>{rangeText(r.plain.percent)}</strong>
            This is where the model lands with the published data for a Wraith, a similar driver. Three throws
            are few.
          </dd>
        </div>
        <div>
          <dt>The Destroyer’s stability shift</dt>
          <dd>
            <strong>{backed ? "Fits the throws" : "Not tested yet"}</strong>
            {backed
              ? "With the Destroyer settings the model follows the same throws more closely than without."
              : `With the Destroyer settings the same throws land ${rangeText(r.shifted.percent)}. So the shift would be wrong for a Wraith, and Wraith throws cannot prove it for a Destroyer. It comes from the target alone.`}
          </dd>
        </div>
      </dl>
    </section>
  );
}
