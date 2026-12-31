import { computed } from "@preact/signals";
import { useEffect, useMemo, useRef } from "preact/hooks";
import type { Sample } from "../physics";
import { sampleAt } from "../state/sampling";
import {
  activeRun,
  duration,
  framed,
  playing,
  type Run,
  seek,
  shownRuns,
  time,
  units,
} from "../state/store";
import { quantity, show, type Units } from "../state/units";
import { type Box, niceStep, type Pt, placeOnLines, ticks, tickText, zeroAxis } from "./geometry";
import { activeLast, Figure, Ghost, ghostOf, nameOf, numberOf, Path, Tag, traceOf, Waiting } from "./parts";

interface Measure {
  title: string;
  kind: "speed" | "spin" | "height";
  digits: number;
  /** SI, or rpm for spin */
  read: (s: Sample) => number;
}
const MEASURES: Measure[] = [
  { title: "Speed", kind: "speed", digits: 0, read: (s) => s.speed },
  { title: "Spin", kind: "spin", digits: 0, read: (s) => (Math.abs(s.spin) * 60) / (2 * Math.PI) },
  { title: "Height", kind: "height", digits: 1, read: (s) => s.z },
];

/** Speed, spin and height against time. Click or drag to move the time. */
export function Charts() {
  const list = shownRuns.value;
  if (!list) return <Waiting title="Speed, spin and height" />;
  // the time axis grows in steps too, so a longer flight is a longer line
  const end = Math.max(8, Math.ceil(duration.value / 2) * 2);
  const shared = { list, active: activeRun.value, u: units.value, end };
  return (
    <div class="charts">
      <div class="charts-row">
        {MEASURES.map((measure) => (
          <Figure key={measure.kind} title={`${measure.title}, ${quantity(measure.kind, shared.u).unit}`}>
            {(width) => (
              <>
                <Readout measure={measure} list={shared.list} u={shared.u} />
                <Chart measure={measure} width={width} {...shared} />
              </>
            )}
          </Figure>
        ))}
      </div>
    </div>
  );
}

/** Value of every throw at the cursor. The text nodes follow the clock, the list does not. */
function Readout({ measure, list, u }: { measure: Measure; list: Run[]; u: Units }) {
  return (
    <ul class="readout" aria-label={`${measure.title} at this moment`}>
      {[...list]
        .sort((a, b) => a.entry.slot - b.entry.slot)
        .map((run) => (
          <Value key={run.entry.id} run={run} measure={measure} u={u} />
        ))}
    </ul>
  );
}
function Value({ run, measure, u }: { run: Run; measure: Measure; u: Units }) {
  const text = useMemo(
    () =>
      computed(() => {
        const v = quantity(measure.kind, u).toShown(measure.read(sampleAt(run.flight, time.value)));
        return Math.max(0, v).toFixed(measure.digits);
      }),
    [run, measure, u],
  );
  return (
    <li>
      <span class="ring" style={{ borderColor: run.style.color }}>
        {numberOf(run)}
      </span>
      {text}
    </li>
  );
}

const HEIGHT = 198;

function describe(measure: Measure, list: Run[], u: Units): string {
  const say = (s: Sample) => show(measure.kind, u, measure.read(s), measure.digits);
  const each = list.map((run) => {
    const { samples, landIndex, landed, summary } = run.flight;
    const land = samples[landIndex]!;
    const after = `after ${land.t.toFixed(1)} seconds`;
    const rest =
      measure.kind === "height"
        ? `peaks at ${show("height", u, summary.apexM, 1)} and ${landed ? "lands" : "is still in the air"} ${after}`
        : `${landed ? "lands" : "is still in the air"} ${after} with ${say(land)}`;
    return `${nameOf(run)}: starts at ${say(samples[0]!)}, ${rest}.`;
  });
  return `${measure.title} against time. ${each.join(" ")}`;
}

function Chart(props: { measure: Measure; width: number; list: Run[]; active: Run; u: Units; end: number }) {
  const { measure, width, list, active, u, end } = props;
  const c = useMemo(() => {
    const box: Box = { left: 44, top: 24, right: width - 12, bottom: HEIGHT - 26 };
    const q = quantity(measure.kind, u);
    let max = 0;
    for (const f of framed(list, active)) for (const s of f.samples) max = Math.max(max, measure.read(s));
    const axis = zeroAxis(q.toShown(max), 4);
    const x = (t: number) => box.left + (t / end) * (box.right - box.left);
    const y = (shown: number) => box.bottom - (shown / axis.top) * (box.bottom - box.top);
    const project = (s: Sample): Pt => [x(s.t), y(q.toShown(Math.max(0, measure.read(s))))];
    const traces = activeLast(list, active).map((r) => traceOf(r, project));
    const tStep = niceStep((end * 44) / (box.right - box.left));
    return {
      box,
      axis,
      x,
      y,
      traces,
      ghost: ghostOf(active, project),
      tags: placeOnLines(
        traces.map((t) => t.air.pts),
        0.6,
      ),
      up: ticks(0, axis.top, axis.step),
      tStep,
      across: ticks(0, end, tStep),
      land: active.flight.landed ? active.flight.samples[active.flight.landIndex]!.t : null,
    };
  }, [measure, width, list, active, u, end]);
  const { box, x, y } = c;

  return (
    <Scrub box={box} end={end}>
      <svg role="img" aria-label={describe(measure, list, u)} width={width} height={HEIGHT}>
        <g class="grid">
          {c.up.map((v) => (
            <line key={v} class={v === 0 ? "zero" : ""} x1={box.left} x2={box.right} y1={y(v)} y2={y(v)} />
          ))}
        </g>
        <g class="end">
          {c.up.map((v) => (
            <text key={v} x={box.left - 9} y={y(v) + 4}>
              {tickText(v, c.axis.step)}
            </text>
          ))}
        </g>
        <g class="middle">
          {c.across.map((v) => (
            <text key={v} x={x(v)} y={box.bottom + 18}>
              {tickText(v, c.tStep)}
            </text>
          ))}
        </g>
        {c.land !== null && (
          <g class="lands">
            <line x1={x(c.land)} x2={x(c.land)} y1={box.top} y2={box.bottom} />
            <text
              class="middle"
              x={Math.max(box.left + 54, Math.min(box.right - 48, x(c.land)))}
              y={box.top - 11}
            >
              Throw {numberOf(active)} lands {c.land.toFixed(1)} s
            </text>
          </g>
        )}
        <Cursor box={box} end={end} />
        {c.ghost && <Ghost {...c.ghost} color={active.style.color} />}
        {c.traces.map((t) => (
          <Path key={t.run.entry.id} trace={t} active={t.run === active} />
        ))}
        {c.traces.map((t, i) => (
          <Tag key={t.run.entry.id} run={t.run} at={c.tags[i]!} />
        ))}
      </svg>
    </Scrub>
  );
}

/** Vertical line at the current time, with the time under it. */
function Cursor({ box, end }: { box: Box; end: number }) {
  const live = useMemo(
    () => ({
      move: computed(
        () =>
          `translate(${(box.left + (Math.min(time.value, end) / end) * (box.right - box.left)).toFixed(1)} 0)`,
      ),
      text: computed(() => `${time.value.toFixed(1)} s`),
    }),
    [box, end],
  );
  return (
    <g class="cursor" transform={live.move}>
      <line y1={box.top} y2={box.bottom + 5} />
      <rect x={-21} y={box.bottom + 5} width={42} height={18} rx={3} />
      <text class="middle" y={box.bottom + 18}>
        {live.text}
      </text>
    </g>
  );
}

/** Pointer extra on top of the slider in the playback bar, which is the keyboard way. */
function Scrub(props: { box: Box; end: number; children: preact.ComponentChildren }) {
  const ref = useRef<HTMLDivElement>(null);
  const { left, right } = props.box;
  const { end } = props;
  useEffect(() => {
    const el = ref.current!;
    const stop = new AbortController();
    // where a press began, null when nothing is pressed
    let from: Pt | null = null;
    let dragging = false;
    const move = (e: MouseEvent) => {
      playing.value = false;
      seek(((e.clientX - el.getBoundingClientRect().left - left) / (right - left)) * end);
    };
    const on = <K extends keyof HTMLElementEventMap>(name: K, run: (e: HTMLElementEventMap[K]) => void) =>
      el.addEventListener(name, run, { signal: stop.signal });
    on("pointerdown", (e) => {
      if (e.button !== 0) return;
      from = [e.clientX, e.clientY];
      dragging = e.pointerType !== "touch";
      el.setPointerCapture(e.pointerId);
      if (dragging) move(e);
    });
    on("pointermove", (e) => {
      if (!from) return;
      // a finger may be about to scroll the page: wait until it clearly moves sideways
      const [dx, dy] = [Math.abs(e.clientX - from[0]), Math.abs(e.clientY - from[1])];
      if (dx > 6 && dx > dy) dragging = true;
      if (dragging) move(e);
    });
    on("pointerup", () => (from = null));
    on("pointercancel", () => (from = null));
    on("click", move);
    return () => stop.abort();
  }, [left, right, end]);
  return (
    <div class="scrub" ref={ref}>
      {props.children}
    </div>
  );
}
