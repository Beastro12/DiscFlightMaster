import { units } from "../../state/store";
import { quantity } from "../../state/units";
import { useWidth } from "./bits";

export interface Point {
  id: number;
  name: string;
  measured: number;
  model: number;
}

/** Model distance against measured distance. On the line, both agree. */
export function Scatter({ points }: { points: Point[] }) {
  const [ref, w] = useWidth(440);
  const q = quantity("distance", units.value);
  const shown = points.map((p) => ({ ...p, x: q.toShown(p.measured), y: q.toShown(p.model) }));
  const values = shown.flatMap((p) => [p.x, p.y]);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const step = [5, 10, 20, 25, 50, 100, 200, 500].find((s) => (high - low) / s <= 5) ?? 500;
  let from = Math.max(0, Math.floor(low / step - 0.2) * step);
  const to = Math.ceil(high / step + 0.2) * step;
  if (to - from < 2 * step) from = Math.max(0, to - 2 * step);
  const ticks = Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step);

  const left = 46;
  const top = 10;
  const size = Math.max(10, w - left - 12);
  const X = (v: number) => left + ((v - from) / (to - from)) * size;
  const Y = (v: number) => top + size - ((v - from) / (to - from)) * size;
  const at = 0.86;
  return (
    <figure class="scatter">
      <figcaption>Each dot is one throw. On the diagonal, model and measurement agree.</figcaption>
      <div ref={ref}>
        {w > 0 && (
          <svg
            width={w}
            height={top + size + 48}
            role="img"
            aria-label={`Model distance against measured distance for ${points.length} throws. The numbers are in the list below.`}
          >
            <rect x={left} y={top} width={size} height={size} class="frame" />
            {ticks.map((t) => (
              <g key={t} class="mark">
                <line x1={X(t)} x2={X(t)} y1={top} y2={top + size} />
                <line x1={left} x2={left + size} y1={Y(t)} y2={Y(t)} />
                <text x={X(t)} y={top + size + 18} text-anchor="middle">
                  {t}
                </text>
                <text x={left - 8} y={Y(t) + 4} text-anchor="end">
                  {t}
                </text>
              </g>
            ))}
            <text class="axis" x={left + size / 2} y={top + size + 40} text-anchor="middle">
              Measured, {q.unit}
            </text>
            <text class="axis" transform={`translate(13 ${top + size / 2}) rotate(-90)`} text-anchor="middle">
              Model, {q.unit}
            </text>
            <line class="equal" x1={X(from)} y1={Y(from)} x2={X(to)} y2={Y(to)} />
            <text
              class="axis"
              transform={`translate(${left + at * size - 6} ${top + (1 - at) * size - 6}) rotate(-45)`}
              text-anchor="end"
            >
              agree
            </text>
            <text class="axis" x={left + 10} y={top + 20}>
              Model too far
            </text>
            <text class="axis" x={left + size - 10} y={top + size - 12} text-anchor="end">
              Model too short
            </text>
            {shown.map((p) => (
              <circle key={p.id} class="dot" cx={X(p.x)} cy={Y(p.y)} r={6}>
                <title>
                  {`${p.name}: measured ${p.x.toFixed(1)} ${q.unit}, model ${p.y.toFixed(1)} ${q.unit}`}
                </title>
              </circle>
            ))}
          </svg>
        )}
      </div>
    </figure>
  );
}
