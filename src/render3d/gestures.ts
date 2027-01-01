/** What fingers, mouse and keys on the picture ask of the camera. */
export interface Hands {
  /** the visitor takes the camera: called before the first move, not for a tap */
  take(): void;
  /** css pixels right and down */
  turn(dx: number, dy: number): void;
  move(dx: number, dy: number): void;
  /** below 1 is nearer */
  zoom(by: number): void;
  /** a double tap, css pixels from the corner of the picture */
  spot(x: number, y: number): void;
  /** nothing touches the picture any more */
  done(): void;
  /**
   * Something on the field is under the pointer, css pixels from the corner, or a finger may move it from anywhere.
   * "now": the move that follows is for it and not for the camera. "tap": only when the pointer does not move.
   */
  grab(x: number, y: number, finger: boolean): "now" | "tap" | null;
  /** it moves, css pixels right and down since the last time */
  drag(dx: number, dy: number): void;
  /** it is let go, or tapped */
  drop(tapped: boolean): void;
  /** a mouse without a button over the picture, or null when it leaves */
  over(at: { x: number; y: number } | null): void;
  /** an arrow key, steps right and down. True when it was for something on the field */
  nudge(dx: number, dy: number, far: boolean): boolean;
}

/** a finger is never quite still: it has to move this far before the camera does, css pixels */
const SLACK = 7;
/** two taps are a double tap within this time and distance */
const [DOUBLE_MS, DOUBLE_PX] = [320, 34];

interface Finger {
  x: number;
  y: number;
}

/**
 * One finger turns, two move and pinch. Left mouse button turns, right button or shift moves, the wheel zooms. The page
 * does not scroll, so no wheel is taken from it. Returns the clean-up.
 */
export function listen(el: HTMLElement, hands: Hands): () => void {
  const down = new Map<number, Finger>();
  const stop = new AbortController();
  const on = <K extends keyof HTMLElementEventMap>(
    name: K,
    run: (e: HTMLElementEventMap[K]) => void,
    options: AddEventListenerOptions = {},
  ) => el.addEventListener(name, run, { ...options, signal: stop.signal });
  let moving = false;
  /** how far the first finger has gone */
  let gone = 0;
  /** more than one finger has been down: then the end is not a tap */
  let many = false;
  let tapped = { at: -1e9, x: 0, y: 0 };
  /** what the first finger holds on the field */
  let held: "now" | "tap" | null = null;
  const inside = (e: PointerEvent): [number, number] => {
    const box = el.getBoundingClientRect();
    return [e.clientX - box.left, e.clientY - box.top];
  };

  const begin = () => {
    if (moving) return;
    moving = true;
    hands.take();
  };
  const spread = (): { x: number; y: number; far: number } => {
    const [a, b] = [...down.values()] as [Finger, Finger];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, far: Math.hypot(a.x - b.x, a.y - b.y) };
  };

  on("pointerdown", (e) => {
    if (e.pointerType === "mouse" && e.button !== 0 && e.button !== 2) return;
    if (e.pointerType === "mouse") {
      // without this a mouse that drags would mark text beside the picture
      e.preventDefault();
      // so that the arrow keys go on from here. A finger has no keys, and would only see the frame
      el.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
    }
    if (down.size === 0) {
      [moving, gone, many] = [false, 0, false];
      // the right button and Shift are for the camera
      const plain = e.button === 0 && !e.shiftKey;
      held = plain ? hands.grab(...inside(e), e.pointerType !== "mouse") : null;
    } else {
      many = true;
      // two fingers are for the camera
      if (held === "now" && moving) hands.drop(false);
      if (held) [held, moving] = [null, false];
    }
    down.set(e.pointerId, { x: e.clientX, y: e.clientY });
    el.setPointerCapture(e.pointerId);
  });
  on("pointermove", (e) => {
    const was = down.get(e.pointerId);
    if (!was) {
      if (e.pointerType === "mouse" && !e.buttons) {
        const [x, y] = inside(e);
        hands.over({ x, y });
      }
      return;
    }
    if (down.size > 2) return;
    const [dx, dy] = [e.clientX - was.x, e.clientY - was.y];
    if (down.size === 1) {
      gone += Math.hypot(dx, dy);
      // what is lost in the slack is made up for, so the picture sticks to the finger
      if (!moving && gone < SLACK) return;
      if (held === "now") {
        moving = true;
        was.x = e.clientX;
        was.y = e.clientY;
        return hands.drag(dx, dy);
      }
      held = null;
      begin();
      was.x = e.clientX;
      was.y = e.clientY;
      if (e.buttons === 2 || e.shiftKey) hands.move(dx, dy);
      else hands.turn(dx, dy);
      return;
    }
    const before = spread();
    was.x = e.clientX;
    was.y = e.clientY;
    const now = spread();
    begin();
    if (now.far > 1 && before.far > 1) hands.zoom(before.far / now.far);
    hands.move(now.x - before.x, now.y - before.y);
  });
  const up = (e: PointerEvent, tap: boolean) => {
    if (!down.delete(e.pointerId) || down.size) return;
    const was = held;
    held = null;
    if (was && (moving || (tap && !many))) {
      hands.drop(!moving);
      moving = false;
      return;
    }
    if (moving) {
      moving = false;
      hands.done();
      return;
    }
    if (!tap || many) return;
    const now = performance.now();
    const twice =
      now - tapped.at < DOUBLE_MS && Math.hypot(e.clientX - tapped.x, e.clientY - tapped.y) < DOUBLE_PX;
    tapped = { at: twice ? -1e9 : now, x: e.clientX, y: e.clientY };
    if (!twice) return;
    const box = el.getBoundingClientRect();
    hands.take();
    hands.spot(e.clientX - box.left, e.clientY - box.top);
    hands.done();
  };
  on("pointerup", (e) => up(e, true));
  on("pointercancel", (e) => up(e, false));
  on("pointerleave", () => hands.over(null));
  on("contextmenu", (e) => e.preventDefault());

  let rest = 0;
  on(
    "wheel",
    (e) => {
      e.preventDefault();
      if (!e.deltaY) return;
      hands.take();
      // a wheel counts in lines or in pixels, and two fingers that pinch on a touchpad in small steps with Ctrl
      const unit = e.deltaMode === 1 ? 24 : e.ctrlKey ? 7 : 1;
      hands.zoom(Math.exp(Math.max(-240, Math.min(240, unit * e.deltaY)) * 0.0013));
      clearTimeout(rest);
      rest = window.setTimeout(hands.done, 250);
    },
    { passive: false },
  );
  on("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const arrows: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    const way = arrows[e.key];
    const near = { "+": 0.87, "=": 0.87, "-": 1.15 }[e.key];
    if (!way && !near) return;
    e.preventDefault();
    e.stopPropagation();
    if (way && hands.nudge(...way, e.shiftKey)) return;
    hands.take();
    if (near) hands.zoom(near);
    // an arrow moves the camera, so the picture goes the other way
    else if (e.shiftKey) hands.move(-24 * way![0], -24 * way![1]);
    else hands.turn(-14 * way![0], -10 * way![1]);
    hands.done();
  });
  return () => {
    clearTimeout(rest);
    stop.abort();
  };
}
