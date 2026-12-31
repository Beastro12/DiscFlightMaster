import { effect } from "@preact/signals";
import { useEffect, useRef, useState } from "preact/hooks";
import type { Run } from "../state/store";
import {
  activeRun,
  adjusting,
  type CameraMode,
  camera,
  fieldReady,
  playing,
  rate,
  time,
  units,
  visibleRuns,
} from "../state/store";
import { show, showSide, type Units } from "../state/units";
import { Segmented } from "../ui/Segmented";
import type { Covered } from "./CameraRig";
import { FieldScene } from "./FieldScene";
import "./field3d.css";

const CAMERAS: readonly (readonly [CameraMode, string])[] = [
  ["flight", "Flight"],
  ["tee", "Tee"],
  ["close", "Close"],
  ["free", "Free"],
];

type Status = "ok" | "none" | "lost";

/** The 3D field: draws the current moment of every visible throw, and only when something changed. */
export function Field3D() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState<Status>("ok");

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    try {
      return run(el, setStatus);
    } catch {
      setStatus("none");
      fieldReady.value = true;
    }
  }, []);

  return (
    <div class="field3d">
      <canvas
        ref={canvas}
        role="img"
        aria-label={describe(activeRun.value, visibleRuns.value.length, units.value)}
        tabIndex={camera.value === "free" ? 0 : undefined}
        hidden={status !== "ok"}
      />
      {status === "none" && (
        <p class="field3d-note">3D needs WebGL. The top and side views show the same flight.</p>
      )}
      {status === "lost" && (
        <p class="field3d-note">
          The 3D view was interrupted and will try to return. The top and side views show the same flight.
        </p>
      )}
      {status === "ok" && (
        <div class="field3d-cameras">
          <Segmented
            label="Camera"
            value={camera.value}
            options={CAMERAS}
            onChange={(m) => (camera.value = m)}
          />
        </div>
      )}
    </div>
  );
}

/** Connects a scene to the store and the page. Returns the clean-up. */
function run(canvas: HTMLCanvasElement, setStatus: (s: Status) => void): () => void {
  const small = matchMedia("(max-width: 1000px)").matches;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  let frame = 0;
  let last = 0;
  let lost = false;

  // When the device cannot keep up, draw fewer pixels: smooth motion matters more than a sharp still.
  // A phone has a small picture and three pixels per point, so all of them are used.
  const full = Math.min(devicePixelRatio, small ? 3 : 2);
  let ratio = full;
  let slow = 0;
  let plain = false;
  /** pictures and milliseconds since the last step down, and the pace before it */
  let since = { pictures: 0, ms: 0, before: 0 };
  let paced = false;
  /** what the numbers cover: a card at the left of a wide window, a strip at the lower edge of a small one */
  const numbers = document.querySelector<HTMLElement>(".card .numbers");
  const covered = (): Covered => {
    const b = canvas.getBoundingClientRect();
    const buttons = [...document.querySelectorAll(".aim button, .field3d .segmented")].map((button) => {
      const r = button.getBoundingClientRect();
      return { x: r.left - b.left, y: r.top - b.top, w: r.width, h: r.height };
    });
    if (!numbers) return { left: 0, below: 0, buttons };
    const a = numbers.getBoundingClientRect();
    return a.width < b.width / 2
      ? { left: a.right - b.left, below: 0, buttons }
      : { left: 0, below: b.bottom - a.top, buttons };
  };
  let wasPlaying = false;
  /** pixel ratio of the picture as it is now */
  let drawnAt = full;
  const setPixels = (to: number) => {
    if (drawnAt === to) return;
    drawnAt = to;
    scene.resize(canvas.clientWidth, canvas.clientHeight, to, covered());
  };
  const sharpness = (to: number) => {
    ratio = to;
    setPixels(to);
  };
  // a still picture has all the time it needs, so it is always drawn sharp
  let sharpen = 0;
  const sharpenSoon = () => {
    sharpen = window.setTimeout(() => {
      if (lost || playing.peek()) return;
      setPixels(full);
      paint(0);
    }, 300);
  };
  const watchSpeed = (gap: number) => {
    const counts = playing.peek() && wasPlaying;
    wasPlaying = playing.peek();
    if (!counts || (paced && gap < 60)) return;
    since.pictures++;
    since.ms += gap;
    if (since.before && since.pictures === 20) {
      // A phone that saves battery draws 30 pictures a second whatever they cost. Then less sharpness helps nothing.
      if (since.before < 60 && since.ms / 20 > 0.85 * since.before) {
        paced = true;
        sharpness(full);
        return;
      }
      since.before = 0;
    }
    // slower pictures weigh more, but a single hiccup, or coming back to the page, changes nothing
    slow = gap > 24 ? slow + Math.min(4, gap / 33) : Math.max(0, slow - 0.5);
    if (slow < 12) return;
    slow = 0;
    if (!since.before) since = { pictures: 0, ms: 0, before: gap };
    // under ten pictures a second there is no time to go step by step
    const crawling = gap > 100;
    if (ratio > 0.8) {
      sharpness(crawling ? 0.8 : Math.max(0.8, ratio * 0.75));
      if (!crawling) return;
    }
    if (!plain) {
      plain = true;
      scene.simplify();
      if (!crawling) return;
    }
    if (crawling && ratio > 0.5) sharpness(0.5);
  };
  let drawn = 0;

  const request = () => {
    if (!frame && !lost) frame = requestAnimationFrame(draw);
  };
  const scene = new FieldScene(canvas, { small, onChange: request });

  scene.whenReady(() => (fieldReady.value = true));

  function draw(now: number): void {
    frame = 0;
    watchSpeed(now - drawn);
    drawn = now;
    clearTimeout(sharpen);
    setPixels(ratio);
    // after a pause the first step must not jump, so a missing timestamp counts as one normal frame
    const moving = paint(last ? Math.min(0.25, (now - last) / 1000) : 1 / 60);
    last = moving ? now : 0;
    if (moving) request();
    else if (ratio < full && !playing.peek()) sharpenSoon();
  }

  /** Draws this moment. True while the camera is still on its way. */
  function paint(dt: number): boolean {
    return scene.render(
      {
        runs: visibleRuns.peek(),
        active: activeRun.peek(),
        units: units.peek(),
        mode: camera.peek(),
        time: time.peek(),
        // a film camera keeps the shutter open for about half of each picture
        exposure: playing.peek() ? rate.peek() * 0.01 : 0,
        // before the throw the path is shown as a plan, and while a slider moves it has to be seen changing
        whole: adjusting.peek() || (!playing.peek() && time.peek() === 0),
        still: calm.matches,
      },
      dt,
      !calm.matches,
    );
  }

  const size = new ResizeObserver(() => {
    const { clientWidth, clientHeight } = canvas;
    if (!clientWidth || !clientHeight) return;
    drawnAt = ratio;
    scene.resize(clientWidth, clientHeight, ratio, covered());
    // resizing clears the canvas, so draw in the same frame to avoid a flash
    cancelAnimationFrame(frame);
    draw(performance.now());
  });
  size.observe(canvas);
  if (numbers) size.observe(numbers);

  const stop = effect(() => {
    void [visibleRuns.value, activeRun.value, units.value, camera.value];
    void [time.value, playing.value, adjusting.value];
    request();
  });

  let alive = true;
  Promise.all(
    ['600 17px "Barlow Condensed"', '700 17px "Barlow Condensed"'].map((f) => document.fonts.load(f)),
  )
    .then(() => {
      if (!alive) return;
      scene.redrawText();
      request();
    })
    .catch(() => {}); // the fallback font stays

  const onKey = (e: KeyboardEvent) => {
    if (camera.value !== "free") return;
    const moves: Record<string, [number, number, number]> = {
      ArrowLeft: [-0.1, 0, 1],
      ArrowRight: [0.1, 0, 1],
      ArrowUp: [0, 0.06, 1],
      ArrowDown: [0, -0.06, 1],
      "+": [0, 0, 0.87],
      "=": [0, 0, 0.87],
      "-": [0, 0, 1.15],
    };
    const m = moves[e.key];
    if (!m) return;
    e.preventDefault();
    e.stopPropagation();
    scene.nudge(...m);
    request();
  };
  canvas.addEventListener("keydown", onKey);

  const onLost = (e: Event) => {
    e.preventDefault(); // without this the browser never gives the context back
    lost = true;
    cancelAnimationFrame(frame);
    frame = 0;
    setStatus("lost");
  };
  const onRestored = () => {
    lost = false;
    scene.restore();
    setStatus("ok");
    request();
  };
  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", onRestored);

  return () => {
    alive = false;
    stop();
    size.disconnect();
    cancelAnimationFrame(frame);
    clearTimeout(sharpen);
    canvas.removeEventListener("keydown", onKey);
    canvas.removeEventListener("webglcontextlost", onLost);
    canvas.removeEventListener("webglcontextrestored", onRestored);
    scene.dispose();
  };
}

/** The active flight in words, for people who do not see the picture. */
function describe({ entry, flight }: Run, count: number, u: Units): string {
  const { carryM, landingY, apexM } = flight.summary;
  const side = showSide(u, landingY);
  const lands = side === "on line" ? "straight ahead" : side;
  const others = count > 1 ? ` ${count - 1} more ${count === 2 ? "throw is" : "throws are"} shown.` : "";
  const text = `3D view of ${entry.name}: carries ${show("distance", u, carryM)}, lands ${lands}, peaks at ${show("height", u, apexM)}.${others}`;
  return text.replaceAll("\u00a0", " ");
}
