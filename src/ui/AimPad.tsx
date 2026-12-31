import { useEffect, useRef } from "preact/hooks";
import { clampTo, fieldOf } from "../state/fields";
import { activeRun, holdForChange, playing, replay, setThrow } from "../state/store";

/** Degrees for one press: up and down is the launch angle, left and right the direction against the target line. */
const MOVES = {
  up: { key: "launchDeg", step: 0.5, path: "M5 12.5 10 7l5 5.5" },
  left: { key: "aimDeg", step: -1, path: "M12.5 5 7 10l5.5 5" },
  down: { key: "launchDeg", step: -0.5, path: "M5 7.5 10 13l5-5.5" },
  right: { key: "aimDeg", step: 1, path: "M7.5 5 13 10l-5.5 5" },
} as const;
type Way = keyof typeof MOVES;
const WAYS = Object.keys(MOVES) as Way[];
/** ms: a held arrow starts to repeat, then repeats, and after the last press the disc flies */
const [HOLD, REPEAT, THEN] = [350, 60, 700];

function turn(way: Way): void {
  const { key, step } = MOVES[way];
  holdForChange();
  setThrow({ [key]: clampTo(fieldOf(key), activeRun.peek().entry.throw[key] + step) });
}

/** Four arrows on the picture to aim the throw. The path moves with every press. */
export function AimPad() {
  const repeat = useRef(0);
  const fly = useRef(0);
  const stop = () => {
    clearTimeout(repeat.current);
    clearTimeout(fly.current);
  };
  const press = (way: Way) => {
    stop();
    turn(way);
  };
  const letGo = () => {
    stop();
    fly.current = window.setTimeout(replay, THEN);
  };
  const hold = (way: Way) => {
    press(way);
    const again = () => {
      turn(way);
      repeat.current = window.setTimeout(again, REPEAT);
    };
    repeat.current = window.setTimeout(again, HOLD);
  };
  useEffect(() => stop, []);
  return (
    <div class={playing.value ? "aim flying" : "aim"} role="group" aria-label="Aim">
      {WAYS.map((way) => (
        <button
          key={way}
          type="button"
          class={way}
          aria-label={`Aim ${way}`}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            hold(way);
          }}
          onPointerUp={letGo}
          onPointerCancel={letGo}
          onContextMenu={(e) => e.preventDefault()}
          onClick={(e) => {
            if (e.detail !== 0) return; // a finger or a mouse: done when it was pressed
            press(way);
            letGo();
          }}
        >
          <svg viewBox="0 0 20 20" width="22" height="22" aria-hidden="true">
            <path
              d={MOVES[way].path}
              fill="none"
              stroke="currentColor"
              stroke-width="2.6"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
        </button>
      ))}
    </div>
  );
}
