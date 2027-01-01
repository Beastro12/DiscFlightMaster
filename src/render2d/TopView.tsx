import { useMemo } from "preact/hooks";
import { basketSpot, hillLong, trunkAt, woodOf } from "../physics";
import { mandoLeft } from "../state/fields";
import { activeRun, framed, type Run, shownRuns, units } from "../state/store";
import { quantity, show, showSide, type Units } from "../state/units";
import {
  type Box,
  extentOf,
  mapScale,
  niceStep,
  type Pt,
  placeBeside,
  pointAt,
  ticks,
  tickText,
  toPx,
} from "./geometry";
import {
  activeLast,
  Basket,
  Figure,
  Ghost,
  ghostOf,
  held,
  MAP_MARGIN,
  MAP_PAD,
  mapHeight,
  nameOf,
  Path,
  Tag,
  traceOf,
  Waiting,
} from "./parts";

export const SAME_SCALE = "Same scale both ways";

/** The flight from above: a true map, tee at the left, the thrower's left side up. */
export function TopView() {
  const active = activeRun.value;
  const list = shownRuns.value;
  if (!list) return <Waiting title="From above" />;
  return (
    <Figure title="From above" note={() => SAME_SCALE}>
      {(width) => <TopMap width={width} list={list} active={active} u={units.value} />}
    </Figure>
  );
}

function describe(list: Run[], u: Units): string {
  const each = list.map((run) => {
    const { flight } = run;
    const land = flight.samples[flight.landIndex]!;
    const where = `${show("distance", u, land.x)} downrange, ${showSide(u, land.y)}`;
    return `${nameOf(run)}: ${flight.landed ? "lands" : "still in the air at"} ${where}.`;
  });
  return `Flight path from above. ${each.join(" ")}`;
}

function TopMap({ width, list, active, u }: { width: number; list: Run[]; active: Run; u: Units }) {
  const height = mapHeight(width);
  const m = useMemo(() => {
    const box: Box = {
      left: MAP_MARGIN.left,
      top: MAP_MARGIN.top,
      right: width - MAP_MARGIN.right,
      bottom: height - MAP_MARGIN.bottom,
    };
    const scale = mapScale(extentOf(held(framed(list, active), active.entry)), box, { ...MAP_PAD, y: 26 });
    const traces = activeLast(list, active).map((r) => traceOf(r, (s) => toPx(scale, s.x, s.y)));
    const ghost = ghostOf(active, (s) => toPx(scale, s.x, s.y));
    const lands: Pt[] = traces.map((t) => pointAt(t.ground, 0));
    const tags = placeBeside(
      lands,
      traces.flatMap((t) => [t.air.pts, t.ground.pts]),
      box,
    );
    // one round step for both directions, so the grid is made of squares
    const q = quantity("distance", u);
    const step = niceStep(q.toShown(46 / scale.sx));
    const x = (shown: number) => scale.ox + q.toSi(shown) * scale.sx;
    const y = (shown: number) => scale.oy - q.toSi(shown) * scale.sv;
    const { ground } = active.entry;
    const inside = ([px, py]: Pt) => px > box.left && px < box.right && py > box.top && py < box.bottom;
    const [foot, top] = [hillLong(ground) / 2, ground.hillAtM].map((v) => v * scale.sx) as [number, number];
    return {
      box,
      traces,
      ghost,
      lands,
      basket: ground.basketM > 0 ? toPx(scale, ...basketSpot(ground)) : null,
      stands: {
        box,
        trees: (woodOf(ground)?.trees ?? [])
          .map((t) => ({
            at: toPx(scale, t.x, t.y),
            crown: t.crown * scale.sx,
            trunk: trunkAt(t, 0) * scale.sx,
          }))
          .filter((t) => inside(t.at)),
        mando:
          ground.mandoM > 0
            ? { at: toPx(scale, ground.mandoM, -ground.mandoSideM), left: mandoLeft(ground) }
            : null,
        hill:
          ground.hillM === 0
            ? null
            : { from: scale.ox + top - foot, to: scale.ox + top + foot, up: ground.hillM > 0 },
      },
      tags,
      step,
      x,
      y,
      unit: q.unit,
      along: ticks(
        q.toShown((box.left - scale.ox) / scale.sx),
        q.toShown((box.right - scale.ox) / scale.sx),
        step,
      ),
      across: ticks(
        q.toShown((scale.oy - box.bottom) / scale.sv),
        q.toShown((scale.oy - box.top) / scale.sv),
        step,
      ),
    };
  }, [width, height, list, active, u]);
  const { box, x, y } = m;
  const tee = x(0);
  // the words step towards the centre when a grid line would run through them
  const word = (at: number, inward: number) =>
    m.across.some((v) => Math.abs(y(v) - at) < 10) ? at + inward : at;

  return (
    <svg role="img" aria-label={describe(list, u)} width={width} height={height}>
      <g class="grid">
        {m.along.map((v) => (
          <line key={v} x1={x(v)} x2={x(v)} y1={box.top} y2={box.bottom} />
        ))}
        {m.across.map((v) => (
          <line key={v} class={v === 0 ? "zero" : ""} x1={box.left} x2={box.right} y1={y(v)} y2={y(v)} />
        ))}
      </g>
      <Stands {...m.stands} basket={m.basket} />
      <DistanceLabels along={m.along} x={x} y={box.bottom + 18} right={width} step={m.step} unit={m.unit} />
      <g class="end">
        {m.across
          .filter((v) => y(v) > box.top + 5 && y(v) < box.bottom - 3)
          .map((v) => (
            <text key={v} x={box.left - 6} y={y(v) + 4}>
              {tickText(Math.abs(v), m.step)}
            </text>
          ))}
      </g>
      <g class="side">
        <text x={box.left + 8} y={word(box.top + 12, 14) + 4}>
          Left
        </text>
        <text x={box.left + 8} y={word(box.bottom - 12, -14) + 4}>
          Right
        </text>
      </g>
      <line class="tee" x1={tee} x2={tee} y1={y(0) - 7} y2={y(0) + 7} />
      {m.ghost && <Ghost {...m.ghost} color={active.style.color} />}
      {m.traces.map((t) => (
        <Path key={t.run.entry.id} trace={t} active={t.run === active} />
      ))}
      {m.traces.map((t, i) => {
        const [lx, ly] = m.lands[i]!;
        const [tx, ty] = m.tags[i]!;
        return (
          <g key={t.run.entry.id}>
            <g stroke={t.run.style.color} fill="none">
              <line x1={lx} y1={ly} x2={tx} y2={ty} />
              {t.run.flight.landed && (
                <path
                  class="landing"
                  d={`M${lx - 4.5} ${ly - 4.5}l9 9m0 -9l-9 9`}
                  stroke-width={t.run === active ? 2.5 : 2}
                />
              )}
            </g>
            <Tag run={t.run} at={[tx, ty]} />
          </g>
        );
      })}
    </svg>
  );
}

/** The post, and an arrow to the side on which the disc has to pass. Left is up on this map. */
function Mando({ at: [x, y], left }: { at: Pt; left: boolean }) {
  return (
    <g class="mando" transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(1 ${left ? 1 : -1})`}>
      <circle r={2.5} />
      <path d="M0 -4V-16M-5 -11L0 -16L5 -11" />
    </g>
  );
}

/** What stands on the ground, under the flights: trees with crown and trunk, a hill or a valley, the basket. */
function Stands(props: {
  box: Box;
  trees: readonly { at: Pt; crown: number; trunk: number }[];
  hill: { from: number; to: number; up: boolean } | null;
  mando: { at: Pt; left: boolean } | null;
  basket: Pt | null;
}) {
  const { box, trees, hill, mando, basket } = props;
  const [from, to] = hill ? [Math.max(box.left, hill.from), Math.min(box.right, hill.to)] : [0, 0];
  return (
    // crowns reach over the edge of the map
    <svg
      class="stands"
      aria-hidden="true"
      x={box.left}
      y={box.top}
      width={box.right - box.left}
      height={box.bottom - box.top}
      viewBox={`${box.left} ${box.top} ${box.right - box.left} ${box.bottom - box.top}`}
    >
      {hill && to > from && (
        <>
          <rect x={from} width={to - from} y={box.top} height={box.bottom - box.top} />
          <text class="middle" x={(from + to) / 2} y={box.bottom - 8}>
            {hill.up ? "Hill" : "Valley"}
          </text>
        </>
      )}
      {trees.map(({ at: [cx, cy], crown }, i) => (
        <circle key={i} class="crown" cx={cx.toFixed(1)} cy={cy.toFixed(1)} r={crown.toFixed(1)} />
      ))}
      {trees.map(({ at: [cx, cy], trunk }, i) => (
        <circle
          key={i}
          class="trunk"
          cx={cx.toFixed(1)}
          cy={cy.toFixed(1)}
          r={Math.max(1.2, trunk).toFixed(1)}
        />
      ))}
      {mando && <Mando {...mando} />}
      {basket && <Basket at={basket} above />}
    </svg>
  );
}

/** Labels under a map: "Tee" at zero, the unit on the last one. */
export function DistanceLabels(props: {
  along: number[];
  x: (shown: number) => number;
  y: number;
  right: number;
  step: number;
  unit: string;
}) {
  const shown = props.along.filter((v) => props.x(v) < props.right - 22);
  return (
    <g class="middle">
      {shown.map((v, i) => (
        <text key={v} x={props.x(v)} y={props.y}>
          {v === 0 ? "Tee" : tickText(v, props.step)}
          {i === shown.length - 1 && v !== 0 ? `\u00a0${props.unit}` : ""}
        </text>
      ))}
    </g>
  );
}
