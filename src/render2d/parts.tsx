import { computed } from "@preact/signals";
import type { ComponentChildren } from "preact";
import { useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import type { Sample } from "../physics";
import { type Run, time } from "../state/store";
import { type Line, makeLine, type Pt, pathUntil, pointAt, thin } from "./geometry";
import "./render2d.css";

/** Heading, note and an SVG that is drawn at the real pixel width of its place on the page. */
export function Figure(props: {
  title: string;
  note?: (width: number) => string;
  children: (width: number) => ComponentChildren;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current!;
    const read = () => setWidth(Math.floor(el.clientWidth));
    read();
    const watch = new ResizeObserver(read);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return (
    <section class="plot">
      <header>
        <h2>{props.title}</h2>
        {props.note && width > 0 && <p>{props.note(width)}</p>}
      </header>
      <div class="plot-area" ref={ref}>
        {width > 0 && props.children(width)}
      </div>
    </section>
  );
}

/** In place of a figure while the path is off and the disc has not landed: a map would give the result away. */
export function Waiting({ title }: { title: string }) {
  return (
    <Figure title={title}>{() => <p class="waiting">Shows when the disc has landed. The path before the throw is off.</p>}</Figure>
  );
}

/** A run as pixels. The part after the first ground contact is separate because it is drawn thinner. */
export interface Trace {
  run: Run;
  air: Line;
  ground: Line;
}

const kept = new WeakMap<Run["flight"], number[]>();
export function traceOf(run: Run, project: (s: Sample) => Pt): Trace {
  const { samples, landIndex } = run.flight;
  let keep = kept.get(run.flight);
  if (!keep) {
    keep = thin(samples, landIndex);
    kept.set(run.flight, keep);
  }
  const line = (list: number[]) =>
    makeLine(
      list.map((i) => samples[i]!.t),
      list.map((i) => project(samples[i]!)),
    );
  return {
    run,
    air: line(keep.filter((i) => i <= landIndex)),
    ground: line(keep.filter((i) => i >= landIndex)),
  };
}

export const numberOf = (run: Run) => run.entry.slot + 1;
/** "Throw 2, Tailwind", or just "Throw 2" when it has no name of its own. For the spoken summaries. */
export function nameOf(run: Run): string {
  const base = `Throw ${numberOf(run)}`;
  return run.entry.name === base ? base : `${base}, ${run.entry.name}`;
}
/** The active run last, so it lies on top. */
export const activeLast = (list: Run[], active: Run): Run[] => [...list.filter((r) => r !== active), active];

/** Whole path pale, the part already flown strong, and the disc now. Only the last two follow the clock. */
export function Path({ trace, active }: { trace: Trace; active: boolean }) {
  const { air, ground, run } = trace;
  const { color, dash } = run.style;
  const live = useMemo(() => {
    const at = computed(() => pointAt(time.value > ground.t[0]! ? ground : air, time.value));
    return {
      air: computed(() => pathUntil(air, time.value)),
      ground: computed(() => pathUntil(ground, time.value)),
      cx: computed(() => at.value[0].toFixed(1)),
      cy: computed(() => at.value[1].toFixed(1)),
    };
  }, [air, ground]);
  const thick = active ? 3 : 2;
  return (
    <g class="trace" stroke={color} stroke-dasharray={dash}>
      <path class="ahead" d={air.d} stroke-width={thick} />
      <path class="ahead" d={ground.d} stroke-width={thick / 2} />
      <path d={live.air} stroke-width={thick} />
      <path d={live.ground} stroke-width={thick / 2} />
      <circle class="disc" cx={live.cx} cy={live.cy} r={active ? 7 : 5.5} fill={color} />
    </g>
  );
}

/** The flight this throw started as: thin and dashed, so a change can be seen against it. */
export function Ghost({ d, color, at }: { d: string; color: string; at?: Pt }) {
  return (
    <g class="ghost" stroke={color}>
      <path d={d} />
      {at && <circle cx={at[0].toFixed(1)} cy={at[1].toFixed(1)} r={3.5} />}
    </g>
  );
}
/** The starting flight of a run up to its landing, as a run of its own so it can be traced like any other. */
export function ghostOf(run: Run, project: (s: Sample) => Pt): { d: string; at: Pt } | null {
  if (!run.start) return null;
  const { air } = traceOf({ ...run, flight: run.start }, project);
  return { d: air.d, at: air.pts[air.pts.length - 1]! };
}
/** The throw's number in a ring of its colour. */
export function Tag({ run, at }: { run: Run; at: Pt }) {
  return (
    <g class="tag" transform={`translate(${at[0].toFixed(1)} ${at[1].toFixed(1)})`}>
      <circle r={9} stroke={run.style.color} />
      <text y={4.5}>{numberOf(run)}</text>
    </g>
  );
}

/** Height of the two maps, so they line up side by side. Holds 45 m to each side when 150 m long. */
export const mapHeight = (width: number) => Math.round(Math.min(420, Math.max(240, width * 0.66)));
export const MAP_MARGIN = { left: 36, right: 12, top: 8, bottom: 26 };
/** Room for the tee mark and for the numbers beside a landing. */
export const MAP_PAD = { x0: 16, x1: 34 };
