import { useMemo } from "preact/hooks";
import { basketSpot, terrain } from "../physics";
import { sameLand } from "../state/fields";
import { activeRun, framed, type Run, shownRuns, units } from "../state/store";
import { quantity, show, type Units } from "../state/units";
import {
  type Box,
  type Extent,
  extentOf,
  niceStep,
  type Pt,
  placeOnLines,
  sideScale,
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
import { DistanceLabels, SAME_SCALE } from "./TopView";

const boxOf = (width: number): Box => ({
  left: MAP_MARGIN.left,
  top: MAP_MARGIN.top,
  right: width - MAP_MARGIN.right,
  bottom: mapHeight(width) - MAP_MARGIN.bottom,
});

/** Room above the highest flight for its label. */
const SIDE_PAD = { ...MAP_PAD, top: 34 };

/** The ground under a throw, from behind the tee to well past where it stopped: distance and height, metres. */
function groundUnder({ entry, flight: { samples } }: Run): [number, number][] {
  const land = terrain(entry.ground);
  const end = samples[samples.length - 1]!;
  const out: [number, number][] = [];
  for (let x = -60; x < 0; x += 4) out.push([x, land.height(x, 0)]);
  let last = -1;
  for (const { x, y } of samples) {
    if (x < last + 1) continue;
    last = x;
    out.push([x, land.height(x, y)]);
  }
  for (let x = Math.max(0, last) + 2; x < Math.max(0, last) + 200; x += 4)
    out.push([x, land.height(x, end.y)]);
  return out;
}

/** Distance against height. Height is stretched when needed, and the picture says by how much. */
export function SideView() {
  const list = shownRuns.value;
  return list ? <Side list={list} active={activeRun.value} /> : <Waiting title="From the side" />;
}

function Side({ list, active }: { list: Run[]; active: Run }) {
  const extent = useMemo(() => {
    const e = extentOf(held(framed(list, active), active.entry));
    for (const run of list)
      for (const [x, z] of groundUnder(run))
        if (x >= e.x0 && x <= e.x1) {
          e.z0 = Math.min(e.z0, z);
          e.z1 = Math.max(e.z1, z);
        }
    return e;
  }, [list, active]);
  const scaleAt = (width: number) => sideScale(extent, boxOf(width), SIDE_PAD);
  const note = (width: number) => {
    const { stretch } = scaleAt(width);
    return stretch > 1 ? `Height drawn ${stretch}×` : SAME_SCALE;
  };
  return (
    <Figure title="From the side" note={note}>
      {(width) => <SideMap width={width} extent={extent} list={list} active={active} u={units.value} />}
    </Figure>
  );
}

function describe(list: Run[], u: Units, stretch: number): string {
  const each = list.map((run) => {
    const { flight } = run;
    const s = flight.summary;
    const end = flight.landed
      ? `lands after ${show("distance", u, s.carryM)}`
      : `is still in the air after ${show("distance", u, s.carryM)}`;
    return `${nameOf(run)}: peaks at ${show("height", u, s.apexM, 1)} and ${end}.`;
  });
  return `Flight path from the side${stretch > 1 ? `, height drawn ${stretch} times` : ""}. ${each.join(" ")}`;
}

function SideMap(props: { width: number; extent: Extent; list: Run[]; active: Run; u: Units }) {
  const { width, extent, list, active, u } = props;
  const m = useMemo(() => {
    const box = boxOf(width);
    const scale = sideScale(extent, box, SIDE_PAD);
    const traces = activeLast(list, active).map((r) => traceOf(r, (s) => toPx(scale, s.x, s.z)));
    const ghost = ghostOf(active, (s) => toPx(scale, s.x, s.z));
    const { apexT, apexM } = active.flight.summary;
    const top = active.flight.samples.find((s) => s.t === apexT)!;
    const peak = toPx(scale, top.x, apexM);
    const label: Pt = [Math.min(box.right - 44, Math.max(box.left + 44, peak[0])), peak[1] - 12];
    const around: Pt[] = [-40, -20, 0, 20, 40].map((dx) => [label[0] + dx, label[1] - 4]);
    const q = quantity("distance", u);
    const xStep = niceStep(q.toShown(46 / scale.sx));
    const zStep = niceStep(q.toShown(30 / scale.sv));
    /** ground line inside the picture */
    const soil = (run: Run) => {
      const pts = groundUnder(run)
        .map(([gx, gz]) => toPx(scale, gx, gz))
        .filter(([gx]) => gx >= box.left && gx <= box.right);
      return pts.map(([gx, gz], i) => `${i ? "L" : "M"}${gx.toFixed(1)} ${gz.toFixed(1)}`).join("");
    };
    const level = terrain(active.entry.ground).flat;
    const own = soil(active);
    const x = (shown: number) => scale.ox + q.toSi(shown) * scale.sx;
    const y = (shown: number) => scale.oy - q.toSi(shown) * scale.sv;
    const { ground } = active.entry;
    const [bx, by] = basketSpot(ground);
    return {
      box,
      stretch: scale.stretch,
      basket: ground.basketM > 0 ? toPx(scale, bx, terrain(ground).height(bx, by)) : null,
      traces,
      ghost,
      soil: level ? null : `${own}L${box.right} ${box.bottom}L${box.left} ${box.bottom}Z`,
      // throws over other ground get the line of theirs
      others: list
        .filter((r) => !sameLand(r.entry.ground, active.entry.ground))
        .map((r) => ({ run: r, d: soil(r) })),
      peak,
      label,
      tags: placeOnLines(
        traces.map((t) => t.air.pts),
        0.8,
        [...around, peak],
      ),
      x,
      y,
      xStep,
      zStep,
      unit: q.unit,
      along: ticks(
        q.toShown((box.left - scale.ox) / scale.sx),
        q.toShown((box.right - scale.ox) / scale.sx),
        xStep,
      ),
      up: ticks(
        q.toShown((scale.oy - box.bottom) / scale.sv),
        q.toShown((scale.oy - box.top) / scale.sv),
        zStep,
      ),
    };
  }, [width, extent, list, active, u]);
  const { box, x, y } = m;

  return (
    <svg role="img" aria-label={describe(list, u, m.stretch)} width={width} height={mapHeight(width)}>
      <g class="grid">
        {m.along.map((v) => (
          <line key={v} x1={x(v)} x2={x(v)} y1={box.top} y2={box.bottom} />
        ))}
        {m.up.map((v) => (
          <line key={v} class={v === 0 ? "zero" : ""} x1={box.left} x2={box.right} y1={y(v)} y2={y(v)} />
        ))}
      </g>
      <DistanceLabels along={m.along} x={x} y={box.bottom + 18} right={width} step={m.xStep} unit={m.unit} />
      <g class="end">
        {m.up
          .filter((v) => y(v) > box.top + 5)
          .map((v) => (
            <text key={v} x={box.left - 6} y={y(v) + 4}>
              {tickText(v, m.zStep)}
            </text>
          ))}
      </g>
      {m.soil && <path class="soil" d={m.soil} />}
      {m.others.map(({ run, d }) => (
        <path key={run.entry.id} class="other-soil" d={d} stroke={run.style.color} />
      ))}
      {m.basket && <Basket at={m.basket} above={false} />}
      {m.ghost && <Ghost {...m.ghost} color={active.style.color} />}
      {m.traces.map((t) => (
        <Path key={t.run.entry.id} trace={t} active={t.run === active} />
      ))}
      {m.traces.map((t, i) => (
        <Tag key={t.run.entry.id} run={t.run} at={m.tags[i]!} />
      ))}
      <line class="peak" x1={m.peak[0]} x2={m.peak[0]} y1={m.peak[1] - 8} y2={m.peak[1] + 4} />
      <text class="peak middle" x={m.label[0]} y={m.label[1]}>
        Peak {show("height", u, active.flight.summary.apexM, 1)}
      </text>
    </svg>
  );
}
