import { effect, untracked } from "@preact/signals";
import { useEffect, useRef, useState } from "preact/hooks";
import { fan } from "../state/fanned";
import { asked, bare, clearLines, frozen, groundLines, lines, myPlace, startLine } from "../state/look";
import {
  isPulling,
  mayPull,
  nudgePull,
  overMarker,
  pulling,
  pullSpot,
  settlePull,
  startPull,
} from "../state/pulling";
import type { OwnMode, Run } from "../state/store";
import {
  activeRun,
  adjusting,
  camera,
  fieldReady,
  hasThrower,
  isOpen,
  isOwn,
  panel,
  playing,
  preview,
  rate,
  runUp,
  slowDevice,
  throwerReady,
  time,
  units,
  visibleRuns,
} from "../state/store";
import { show, showSide, type Units } from "../state/units";
import { CameraPick } from "../ui/CameraPick";
import { layout, phone } from "../ui/layout";
import type { Covered } from "./CameraRig";
import { FieldScene } from "./FieldScene";
import { listen } from "./gestures";
import "./field3d.css";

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
        tabIndex={0}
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
      {status === "ok" && <CameraPick />}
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
  // A phone has three pixels per point. Two and a half look the same and cost a third less.
  const full = Math.min(devicePixelRatio, small ? 2.5 : 2);
  let ratio = full;
  let slow = 0;
  let plain = false;
  /** pictures and milliseconds since the last step down, and the pace before it */
  let since = { pictures: 0, ms: 0, before: 0 };
  let paced = false;
  /**
   * What lies over the picture: the settings at the right, or on a phone held upright below, and there a strip of numbers
   * at the lower edge. In a wide window the numbers stand under the picture.
   */
  const covered = (): Covered => {
    const b = canvas.getBoundingClientRect();
    const buttons = [
      ...document.querySelectorAll(".aim, .cameras > *, .bar > *, .gear, .chips, .tools, .welcome, .pull"),
    ].map((button) => {
      const r = button.getBoundingClientRect();
      return { x: r.left - b.left, y: r.top - b.top, w: r.width, h: r.height };
    });
    // it slides in, so its size counts and not where it is at this moment
    const sheet = document.querySelector<HTMLElement>(".drawer");
    const right = sheet && phone.peek() !== "upright" ? sheet.offsetWidth : 0;
    if (!phone.peek()) {
      const aside = right && right + 16;
      // in a narrow picture the camera buttons reach its middle, where the thrower stands: then it moves up a little
      const tray = bare.peek()
        ? 0
        : (document.querySelector<HTMLElement>(".cameras .tray")?.offsetWidth ?? 0);
      const free = b.width - aside;
      // unless the window is so low that the landings would go under the throws at the upper edge
      const below = tray && b.height > 480 && free - 16 - tray < free / 2 + 110 ? 56 : 0;
      return { left: 0, right: aside, below, low: (bare.peek() ? 24 : 124) - below, buttons };
    }
    const numbers = document.querySelector<HTMLElement>(".card .numbers")?.getBoundingClientRect();
    // the card of a pulled landing stands at the left: the field moves beside it where there is room
    const card = document.querySelector(".pull")?.getBoundingClientRect();
    const left = card && phone.peek() === "sideways" && !right ? card.right - b.left : 0;
    const over = phone.peek() === "upright" && card ? card : numbers;
    return { left, right, below: over ? b.bottom - over.top : 0, buttons };
  };
  let alive = true;
  /** the disc flew, or a finger moved the camera: pictures have to keep up */
  let wasBusy = false;
  /** when the camera was last moved by hand */
  let handled = Number.NEGATIVE_INFINITY;
  /** how long the page was left alone before the last picture, and the timer for it */
  let rest = 0;
  let resting = 0;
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
    if (paced && gap < 60) return;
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
      slowDevice.value = true;
      if (!crawling) return;
    }
    if (crawling && ratio > 0.5) sharpness(0.5);
  };
  let drawn = 0;

  const next = () => {
    resting = 0;
    if (!frame && !lost) frame = requestAnimationFrame(draw);
  };
  // Where one picture takes longer than a tenth of a second, drawing one after the other leaves no time for taps and
  // for everything else the page does. Then it rests in between.
  const request = () => {
    if (frame || resting || lost) return;
    if (rest) resting = window.setTimeout(next, rest);
    else next();
  };
  const scene = new FieldScene(canvas, { small, onChange: request });

  scene.whenReady(() => {
    fieldReady.value = true;
    // after the field, so that nobody waits for him. Without him the disc flies by itself
    scene
      .loadThrower()
      .then(() => {
        // not in the middle of a flight, where the camera would have to jump
        const stop = effect(() => {
          if (!alive || playing.value) return;
          throwerReady.value = true;
          queueMicrotask(() => stop());
        });
      })
      .catch(() => {});
  });

  function draw(now: number): void {
    frame = 0;
    const took = now - drawn - rest;
    // the first picture after a pause says nothing about how long pictures take
    const busy = playing.peek() || now - handled < 300;
    rest = busy && wasBusy && took > 100 ? Math.min(200, took / 2) : 0;
    if (busy && wasBusy) watchSpeed(took);
    wasBusy = busy;
    drawn = now;
    clearTimeout(sharpen);
    setPixels(ratio);
    // after a pause the first step must not jump, so a missing timestamp counts as one normal frame
    const moving = paint(last ? Math.min(0.25, (now - last) / 1000) : 1 / 60);
    last = moving ? now : 0;
    if (moving) request();
    else if (ratio < full && !playing.peek()) sharpenSoon();
  }

  const waits = () => !playing.peek() && time.peek() === 0 && runUp.peek() === 0;
  /** Draws this moment. True while the camera is still on its way. */
  function paint(dt: number): boolean {
    return scene.render(
      {
        runs: visibleRuns.peek(),
        active: activeRun.peek(),
        units: units.peek(),
        mode: camera.peek(),
        time: time.peek(),
        runUp: runUp.peek(),
        waits: waits(),
        thrower: hasThrower.peek(),
        // a film camera keeps the shutter open for about half of each picture
        exposure: playing.peek() ? rate.peek() * 0.01 : 0,
        // before the throw the path is shown as a plan, and while a slider moves it has to be seen changing
        whole: preview.peek() && (adjusting.peek() || waits()),
        secret: !preview.peek(),
        still: calm.matches,
        fan: fan.peek(),
        pull: pulling.peek(),
        look: {
          lines: lines.peek(),
          clear: clearLines.peek(),
          ground: groundLines.peek(),
          start: startLine.peek(),
          frozen: frozen.peek(),
        },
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
    clearTimeout(resting);
    resting = 0;
    draw(performance.now());
  });
  size.observe(canvas);
  // the settings open and close over the picture: its size stays, its middle moves
  const aside = effect(() => {
    void [panel.value, layout.value, bare.value, isPulling.value];
    requestAnimationFrame(() => {
      if (!alive || lost || !canvas.clientWidth) return;
      // What lies on the picture can grow: the numbers on a phone, the open panel in a wide window. Watching the same one
      // twice does nothing
      const over = document.querySelector<HTMLElement>(phone.peek() ? ".card .numbers" : ".drawer");
      if (over) size.observe(over);
      scene.resize(canvas.clientWidth, canvas.clientHeight, drawnAt, covered());
      request();
    });
  });

  const stop = effect(() => {
    void [visibleRuns.value, activeRun.value, units.value, camera.value];
    void [time.value, runUp.value, playing.value, adjusting.value, preview.value, hasThrower.value];
    void [lines.value, clearLines.value, groundLines.value, startLine.value, frozen.value, fan.value];
    void pulling.value;
    request();
  });

  Promise.all(
    ['600 17px "Barlow Condensed"', '700 17px "Barlow Condensed"'].map((f) => document.fonts.load(f)),
  )
    .then(() => {
      if (!alive) return;
      scene.redrawText();
      request();
    })
    .catch(() => {}); // the fallback font stays

  // Touching the picture makes the camera the visitor's own: from a camera that flies along it goes on flying along,
  // from one that stands still it stays.
  const moved = (move: () => void) => {
    handled = performance.now();
    move();
    request();
  };
  /** the ring or the marker is under this point, or nearly */
  const onRing = (x: number, y: number, near: number) => {
    const p = pulling.peek();
    if (!p) return mayPull() && scene.isMarker(x, y, near);
    const at = scene.onScreen(p.to);
    return Math.hypot(at.x - x, at.y - y) < 32 + near || scene.isMarker(x, y, near);
  };
  const letGo = listen(canvas, {
    grab(x, y, finger) {
      // a finger would hide what it pulls: it slides anywhere, like on the pad for the aim
      if (pulling.peek()) return finger || onRing(x, y, 2) ? "now" : null;
      if (!onRing(x, y, finger ? 9 : 2)) return null;
      return camera.peek() === "above" ? "now" : "tap";
    },
    drag(dx, dy) {
      startPull();
      const p = pulling.peek();
      if (!p) return;
      const at = scene.onScreen(p.to);
      const spot = scene.groundAt(at.x + dx, at.y + dy);
      if (spot) pullSpot({ x: spot.x, y: spot.y });
    },
    drop(tapped) {
      if (tapped) startPull();
      else settlePull();
    },
    over(at) {
      const on = at !== null && onRing(at.x, at.y, 2);
      canvas.style.cursor = on ? "grab" : "";
      overMarker.value = on && !pulling.peek();
    },
    nudge: nudgePull,
    take() {
      const from = camera.peek();
      if (isOwn(from)) return;
      const to = playing.peek() && from !== "tee" ? "follow" : "stay";
      scene.setMode(to, activeRun.peek(), time.peek());
      camera.value = to;
    },
    turn: (dx, dy) => moved(() => scene.turn(dx, dy)),
    move: (dx, dy) => moved(() => scene.move(dx, dy)),
    zoom: (by) => moved(() => scene.zoom(by)),
    spot(x, y) {
      // looking at a spot means staying there
      if (scene.goTo(x, y)) camera.value = "stay";
      request();
    },
    done: () => moved(() => scene.clearView()),
  });
  // what the buttons and the keys ask for
  const answer = effect(() => {
    const wish = asked.value;
    if (!wish) return;
    asked.value = null;
    untracked(() => {
      const [run, at, from] = [activeRun.value, time.value, camera.value];
      const own = (mode: OwnMode) => {
        scene.setMode(mode, run, at);
        camera.value = mode;
      };
      if (wish === "fit") {
        own("stay");
        scene.showAll();
      } else if (wish === "keep") {
        myPlace.value = scene.viewpoint;
        own("stay");
      } else if (wish === "mine") {
        own("stay");
        if (myPlace.value) scene.viewpoint = myPlace.value;
      } else {
        if (!isOwn(from)) own(playing.value && from !== "tee" ? "follow" : "stay");
        scene.glide();
        scene.zoom(wish === "nearer" ? 0.75 : 1 / 0.75);
        scene.clearView();
      }
    });
    request();
  });

  const onLost = (e: Event) => {
    e.preventDefault(); // without this the browser never gives the context back
    lost = true;
    cancelAnimationFrame(frame);
    clearTimeout(resting);
    frame = resting = 0;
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
    throwerReady.value = false;
    stop();
    size.disconnect();
    cancelAnimationFrame(frame);
    clearTimeout(resting);
    clearTimeout(sharpen);
    letGo();
    answer();
    aside();
    canvas.removeEventListener("webglcontextlost", onLost);
    canvas.removeEventListener("webglcontextrestored", onRestored);
    scene.dispose();
  };
}

/** The active flight in words, for people who do not see the picture. */
function describe(run: Run, count: number, u: Units): string {
  const { entry, flight } = run;
  if (!isOpen(run)) return `3D view of ${entry.name}. The result shows when the disc has landed.`;
  const { carryM, landingY, apexM } = flight.summary;
  const side = showSide(u, landingY);
  const lands = side === "on line" ? "straight ahead" : side;
  const others = count > 1 ? ` ${count - 1} more ${count === 2 ? "throw is" : "throws are"} shown.` : "";
  const text = `3D view of ${entry.name}: carries ${show("distance", u, carryM)}, lands ${lands}, peaks at ${show("height", u, apexM)}.${others}`;
  return text.replaceAll("\u00a0", " ");
}
