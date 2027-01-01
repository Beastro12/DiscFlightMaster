import { signal } from "@preact/signals";
import { useEffect, useRef } from "preact/hooks";
import { clampTo, fieldOf } from "../state/fields";
import { adjusting, holdForChange, ownRun, playing, replay, setThrow } from "../state/store";
import { signed } from "../state/units";

/** a finger is never quite still, css pixels */
const SLACK = 4;
/** finger speeds between slow and quick, css pixels per millisecond */
const [SLOW, QUICK] = [0.08, 1];
/** degrees per pixel at those speeds. Slow: a tenth of a degree takes about 3 pixels */
const GAIN = { aimDeg: [0.035, 0.32], launchDeg: [0.035, 0.16] } as const;
/** how far the knob goes from the middle, css pixels */
const REACH = 26;
const DOUBLE_MS = 320;
/** ms from the last touch until the disc flies, and until the large numbers go */
const [THEN, SHOWN] = [600, 1100];
/** degrees for one press of an arrow key, and with shift */
const [KEY, FINE] = [0.5, 0.1];

type Angle = keyof typeof GAIN;

/** Degrees for a move of the finger: a quick one goes far, a slow one is exact. */
export function turnBy(key: Angle, px: number, ms: number): number {
  const [slow, quick] = GAIN[key];
  const speed = Math.abs(px) / Math.max(1, ms);
  const f = Math.min(1, Math.max(0, (speed - SLOW) / (QUICK - SLOW)));
  return px * (slow + f * (quick - slow));
}
const tenth = (v: number) => Math.round(v * 10) / 10 + 0;

/** true while the throw is being aimed, and a moment longer: the angles then stand large in the picture */
const aiming = signal(false);

const words = () => {
  const { aimDeg, launchDeg } = ownRun.value.entry.throw;
  return {
    aim: aimDeg === 0 ? "Straight" : `${Math.abs(aimDeg).toFixed(1)}° ${aimDeg > 0 ? "right" : "left"}`,
    launch: `${signed(launchDeg, 1)}°`,
  };
};

/**
 * A pad for the thumb: sideways turns the throw, up and down changes the launch. It is moved like a computer mouse, so it
 * does not matter where the thumb lands, and it may leave the pad.
 */
export function AimPad() {
  const knob = useRef<HTMLSpanElement>(null);
  const timers = useRef({ fly: 0, hide: 0, frame: 0 });
  const touch = useRef<{ x: number; y: number; at: number; gone: number; dx: number; dy: number } | null>(
    null,
  );
  /** the exact angles while the finger moves, without the rounding */
  const exact = useRef({ aimDeg: 0, launchDeg: 0 });
  const lastTap = useRef(-1e9);

  const stop = () => {
    clearTimeout(timers.current.fly);
    clearTimeout(timers.current.hide);
  };
  useEffect(
    () => () => {
      stop();
      cancelAnimationFrame(timers.current.frame);
      aiming.value = false;
    },
    [],
  );
  const take = () => {
    const { aimDeg, launchDeg } = ownRun.peek().entry.throw;
    exact.current = { aimDeg, launchDeg };
  };
  const put = () => {
    timers.current.frame = 0;
    const { throw: t } = ownRun.peek().entry;
    const now = { aimDeg: tenth(exact.current.aimDeg), launchDeg: tenth(exact.current.launchDeg) };
    if (now.aimDeg !== t.aimDeg || now.launchDeg !== t.launchDeg) setThrow(now);
  };
  const change = (key: Angle, by: number) => {
    exact.current[key] = clampTo(fieldOf(key), exact.current[key] + by);
  };
  const begin = () => {
    stop();
    aiming.value = true;
    holdForChange();
  };
  const end = () => {
    timers.current.fly = window.setTimeout(() => adjusting.peek() && replay(), THEN);
    timers.current.hide = window.setTimeout(() => (aiming.value = false), SHOWN);
  };
  const straight = () => {
    begin();
    take();
    exact.current.aimDeg = 0;
    put();
    end();
  };
  const showKnob = (dx: number, dy: number) => {
    const far = Math.hypot(dx, dy);
    const k = far > REACH ? REACH / far : 1;
    knob.current!.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
  };
  const letGo = () => {
    const t = touch.current;
    if (!t) return;
    touch.current = null;
    showKnob(0, 0);
    if (t.gone >= SLACK) {
      cancelAnimationFrame(timers.current.frame);
      put();
      end();
      return;
    }
    // the press stopped a throw that was about to start
    if (adjusting.peek()) end();
    const now = performance.now();
    if (now - lastTap.current < DOUBLE_MS) {
      lastTap.current = -1e9;
      straight();
    } else lastTap.current = now;
  };
  const { aim, launch } = words();
  return (
    <>
      <button
        type="button"
        class={playing.value ? "aim flying" : "aim"}
        aria-label={`Aim: ${aim}, launch ${launch}. Arrow keys change it, Enter aims straight`}
        title="Slide to aim. Double tap: straight ahead"
        onPointerDown={(e) => {
          if (e.button !== 0 || touch.current) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          touch.current = { x: e.clientX, y: e.clientY, at: e.timeStamp, gone: 0, dx: 0, dy: 0 };
          clearTimeout(timers.current.fly);
        }}
        onPointerMove={(e) => {
          const t = touch.current;
          if (!t) return;
          const [dx, dy, ms] = [e.clientX - t.x, e.clientY - t.y, e.timeStamp - t.at];
          const before = t.gone;
          t.gone += Math.hypot(dx, dy);
          Object.assign(t, { x: e.clientX, y: e.clientY, at: e.timeStamp, dx: t.dx + dx, dy: t.dy + dy });
          if (t.gone < SLACK) return;
          if (before < SLACK) {
            begin();
            take();
          }
          showKnob(t.dx, t.dy);
          // a thumb never moves quite straight: what goes along by accident does not count
          if (Math.abs(dx) >= 0.5 * Math.abs(dy)) change("aimDeg", turnBy("aimDeg", dx, ms));
          if (Math.abs(dy) >= 0.5 * Math.abs(dx)) change("launchDeg", -turnBy("launchDeg", dy, ms));
          // a finger can move several times per picture; one flight per picture is enough
          timers.current.frame ||= requestAnimationFrame(put);
        }}
        onPointerUp={letGo}
        onPointerCancel={letGo}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => {
          const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
          if (!way) return;
          e.preventDefault();
          begin();
          take();
          const step = e.shiftKey ? FINE : KEY;
          change("aimDeg", way[0]! * step);
          change("launchDeg", way[1]! * step);
          put();
        }}
        onKeyUp={(e) => e.key.startsWith("Arrow") && end()}
        // a finger or a mouse was handled above: this is Enter, the space bar or a screen reader
        onClick={(e) => e.detail === 0 && straight()}
      >
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <path
            d="M50 9l6 7H44zM50 91l6-7H44zM9 50l7-6v12zM91 50l-7-6v12z"
            fill="currentColor"
            stroke="currentColor"
            stroke-width="2"
            stroke-linejoin="round"
          />
        </svg>
        <span class="knob" ref={knob} />
      </button>
      {aiming.value && (
        <p class="aiming" aria-live="polite">
          <b>{aim}</b>
          <span>Launch {launch}</span>
        </p>
      )}
    </>
  );
}
