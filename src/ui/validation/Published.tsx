import { useMemo, useState } from "preact/hooks";
import { destroyer, wraith } from "../../data/discs";
import {
  flyPublishedThrow,
  PUBLISHED,
  type PublishedResult,
  type PublishedThrow,
} from "../../data/validation";
import { units } from "../../state/store";
import { quantity, show } from "../../state/units";
import { Segmented } from "../Segmented";
import { useWidth } from "./bits";

/** px, room for a label such as "Measured 298.6 ft" */
const LABEL = 130;
const DISC = { wraith, destroyer };

export function Published() {
  const [id, setId] = useState<keyof typeof DISC>("wraith");
  const results = useMemo(() => PUBLISHED.throws.map((p) => flyPublishedThrow(DISC[id], p)), [id]);
  const reach = Math.max(...results.flatMap((r) => [r.modelEnd[0], r.measuredEnd[0]]));
  const u = units.value;
  return (
    <section aria-labelledby="published-h">
      <h2 id="published-h">Three measured throws against the model</h2>
      <p>
        Researchers threw a Wraith and tracked it (Giljarhus and others, 2022). We feed their release values
        to the model and compare the tracks. There was a tailwind of{" "}
        {show("speed", u, PUBLISHED.tailwindMs, 1)} ({PUBLISHED.tailwindMs} m/s), measured at{" "}
        {show("height", u, PUBLISHED.windProfile.referenceHeightM, 1)}.
      </p>
      <Segmented
        label="Disc settings for the comparison"
        value={id}
        options={[
          ["wraith", "Plain Wraith"],
          ["destroyer", "Destroyer settings"],
        ]}
        onChange={setId}
      />
      <p class="hint">
        Seen from above, all at the same scale. The tee is on the left and the disc flies to the right.
      </p>
      <div class="tracks">
        {PUBLISHED.throws.map((p, i) => (
          <Track key={p.id} p={p} r={results[i]!} reach={reach} />
        ))}
      </div>
      <p>
        “Tracks apart” compares both tracks at the same moments, while both are in the air (root mean square).
      </p>
      <p>
        The release values are not exact either. Their stated uncertainty:{" "}
        {PUBLISHED.uncertainty.replaceAll(" deg", "°")}. The measured distance runs from the first to the last
        tracked point. No heights are in the data we use.
      </p>
    </section>
  );
}

function Track({ p, r, reach }: { p: PublishedThrow; r: PublishedResult; reach: number }) {
  const [ref, w] = useWidth(720);
  const u = units.value;
  const error = r.modelM - r.measuredM;
  const percent = Math.round((error / r.measuredM) * 100);
  const measured = `Measured ${show("distance", u, r.measuredM, 1)}`;
  const model = `Model ${show("distance", u, r.modelM, 1)}`;

  const left = 14;
  const k = Math.max(0.1, (w - left - 14) / reach);
  const ys = [...r.path.map((q) => q.y), ...p.y, 0];
  const top = Math.max(...ys) * k + 30;
  const bottom = -Math.min(...ys) * k + 30;
  const X = (x: number) => left + x * k;
  const Y = (y: number) => top - y * k;
  const line = (pts: [number, number][]) =>
    pts.map(([x, y], i) => `${i ? "L" : "M"}${X(x).toFixed(1)} ${Y(y).toFixed(1)}`).join("");
  const q = quantity("distance", u);
  const every = u === "metric" ? 25 : 100;
  const marks: number[] = [];
  for (let d = every; q.toSi(d) <= reach; d += every) marks.push(d);
  const measuredAbove = r.measuredEnd[1] >= r.modelEnd[1];
  const tag = (x: number, y: number, anchor: "start" | "end", text: string) => (
    <text class="name" x={x} y={y} text-anchor={anchor}>
      {text}
    </text>
  );
  // the lower label goes right of its point, or on narrow screens below everything that is drawn there
  const label = (end: [number, number], above: boolean, text: string) => {
    const x = X(end[0]);
    const y = Y(end[1]);
    if (above) return tag(x + 6, y - 11, "end", text);
    if (x + LABEL <= w) return tag(x + 8, y + 18, "start", text);
    const near = (pts: { x: number; y: number }[]) =>
      pts.filter((q) => X(q.x) > x - LABEL).map((q) => Y(q.y));
    const lowest = Math.max(y, ...near(r.path), ...near(p.x.map((v, i) => ({ x: v, y: p.y[i]! }))));
    return tag(Math.min(x + 6, w - 2), lowest + 20, "end", text);
  };
  return (
    <article class="track">
      <div ref={ref}>
        {w > 0 && (
          <svg
            width={w}
            height={top + bottom + 18}
            role="img"
            aria-label={`Throw ${p.id} from above. ${measured}. ${model}.`}
          >
            {marks.map((d) => (
              <g key={d} class="mark">
                <line x1={X(q.toSi(d))} x2={X(q.toSi(d))} y1={0} y2={top + bottom} />
                <text x={X(q.toSi(d))} y={top + bottom + 14} text-anchor="middle">
                  {d} {q.unit}
                </text>
              </g>
            ))}
            <line class="aim" x1={left} x2={w} y1={Y(0)} y2={Y(0)} />
            <path class="measured" d={line(p.x.map((x, i) => [x, p.y[i]!]))} />
            <path class="model" d={line(r.path.map((s) => [s.x, s.y]))} />
            <circle class="tee" cx={X(0)} cy={Y(0)} r={5} />
            <circle class="end-measured" cx={X(r.measuredEnd[0])} cy={Y(r.measuredEnd[1])} r={5} />
            <circle class="end-model" cx={X(r.modelEnd[0])} cy={Y(r.modelEnd[1])} r={5} />
            {label(r.measuredEnd, measuredAbove, measured)}
            {label(r.modelEnd, !measuredAbove, model)}
          </svg>
        )}
      </div>
      <div class="facts">
        <h3>Throw {p.id}</h3>
        <dl>
          <dt>Measured</dt>
          <dd>{show("distance", u, r.measuredM, 1)}</dd>
          <dt>Model</dt>
          <dd>{show("distance", u, r.modelM, 1)}</dd>
          <dt>Error</dt>
          <dd>
            {show("distance", u, Math.abs(error), 1)} {error < 0 ? "short" : "long"} ({Math.abs(percent)} %)
          </dd>
          <dt>Tracks apart</dt>
          <dd>{show("distance", u, r.rmsM, 1)}</dd>
          <dt>Landing apart</dt>
          <dd>{show("distance", u, r.missM, 1)}</dd>
          <dt>Flight time</dt>
          <dd>
            {show("time", u, Math.abs(r.lateS), 1)} too {r.lateS < 0 ? "short" : "long"}
          </dd>
        </dl>
      </div>
    </article>
  );
}
