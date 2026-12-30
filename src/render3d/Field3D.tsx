import { effect } from "@preact/signals";
import { useEffect, useRef, useState } from "preact/hooks";
import type { Run } from "../state/store";
import { activeRun, type CameraMode, camera, time, units, visibleRuns } from "../state/store";
import { show, showSide, type Units } from "../state/units";
import { Segmented } from "../ui/Segmented";
import { FieldScene } from "./FieldScene";
import "./field3d.css";

const CAMERAS: readonly (readonly [CameraMode, string])[] = [
  ["tee", "Tee"],
  ["follow", "Follow"],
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
    }
  }, []);

  return (
    <div class="field3d">
      <canvas
        ref={canvas}
        role="img"
        aria-label={describe(activeRun.value, visibleRuns.value.length, units.value)}
        hidden={status !== "ok"}
      />
      {status === "none" && (
        <p class="field3d-note">3D needs WebGL. The top and side views below show the same flight.</p>
      )}
      {status === "lost" && (
        <p class="field3d-note">
          The 3D view was interrupted and will try to return. The top and side views below show the same
          flight.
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

  const request = () => {
    if (!frame && !lost) frame = requestAnimationFrame(draw);
  };
  const scene = new FieldScene(canvas, { small, onChange: request });

  function draw(now: number): void {
    frame = 0;
    // after a pause the first step must not jump, so a missing or old timestamp counts as one normal frame
    const dt = last && now - last < 250 ? (now - last) / 1000 : 1 / 60;
    const moving = scene.render(
      {
        runs: visibleRuns.peek(),
        active: activeRun.peek(),
        units: units.peek(),
        mode: camera.peek(),
        time: time.peek(),
      },
      dt,
      !calm.matches,
    );
    last = moving ? now : 0;
    if (moving) request();
  }

  const size = new ResizeObserver(() => {
    const { clientWidth, clientHeight } = canvas;
    if (!clientWidth || !clientHeight) return;
    scene.resize(clientWidth, clientHeight, Math.min(devicePixelRatio, small ? 1.5 : 2));
    // resizing clears the canvas, so draw in the same frame to avoid a flash
    cancelAnimationFrame(frame);
    draw(performance.now());
  });
  size.observe(canvas);

  const stop = effect(() => {
    void [visibleRuns.value, activeRun.value, units.value, camera.value, time.value];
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

  const onLost = (e: Event) => {
    e.preventDefault(); // without this the browser never gives the context back
    lost = true;
    cancelAnimationFrame(frame);
    frame = 0;
    setStatus("lost");
  };
  const onRestored = () => {
    lost = false;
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
