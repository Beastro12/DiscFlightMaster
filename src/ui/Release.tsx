import { useEffect, useRef, useState } from "preact/hooks";
import type { FanKey } from "../state/fan";
import { pointed } from "../state/fanned";
import { clampTo, type Field, fieldOf } from "../state/fields";
import {
  adjusting,
  holdForChange,
  isOwnThrow,
  openTab,
  ownRun,
  replay,
  setAir,
  setThrow,
  setWobble,
  units,
} from "../state/store";
import { quantity } from "../state/units";

/** Name and text of each number, rounded like the box where it was typed. */
export type Numbers = Map<string, string>;

/** The old value, short: "97.0" for "97.0 km/h", because the unit already stands with the new one. */
export const bare = (text: string) => text.replace(/\u00a0(km\/h|mph|rpm|m|ft|s)$/, "");

const KEYS = {
  Speed: "speedMs",
  Spin: "spinRpm",
  Launch: "launchDeg",
  Aim: "aimDeg",
  Nose: "noseDeg",
  Hyzer: "hyzerDeg",
  Wobble: "wobbleDeg",
  Height: "heightM",
  Wind: "windMs",
  "Wind from": "windFromDeg",
} as const;
type Name = keyof typeof KEYS;
type Key = (typeof KEYS)[Name];
const isAir = (key: Key): key is "windMs" | "windFromDeg" => key === "windMs" || key === "windFromDeg";
/** Aim only turns the picture, and how much a release height varies was never measured. */
const fanOf = (key: Key): FanKey | null =>
  isAir(key) ? "wind" : key === "aimDeg" || key === "heightM" ? null : key;

const current = (key: Key): number => {
  const { throw: t, air } = ownRun.peek().entry;
  return isAir(key) ? air[key] : t[key];
};
function put(key: Key, si: number): void {
  if (key === "wobbleDeg") setWobble(si);
  else if (isAir(key)) setAir({ [key]: si });
  else setThrow({ [key]: si });
}

/** css pixels for one step while dragging */
const PER_STEP = 8;
/** the pointer has to move this far before a press counts as dragging */
const SLACK = 4;
/** so long a pointer has to rest on a number, or a finger to hold it. Shorter is passing by, or a tap */
const REST_MS = 250;
/** width of the number above a finger, css pixels */
const ABOVE = 230;
/** after the last arrow key the throw counts as set */
const SET_MS = 600;
/** A wobble slider moves in tenths. Across ten pixels that would be nothing. */
const COARSE: Partial<Record<Key, number>> = { wobbleDeg: 0.5 };

/** The value this many steps away: on whole steps, and exactly the old one when it comes back. */
export function stepped(field: Field, from: number, steps: number, fine: boolean, u = units.peek()): number {
  if (steps === 0) return from;
  const q = quantity(field.kind, u);
  const whole = COARSE[field.key as Key] ?? field.step;
  const step = fine ? Math.max(whole / 10, 10 ** -field.digits) : whole;
  const shown = Number(q.toShown(from).toFixed(field.digits));
  // the first step ends on the next whole one: 96.8 goes to 97 or to 96
  const at = Number((shown / step).toFixed(6));
  const to = Number((((steps > 0 ? Math.floor(at) : Math.ceil(at)) + steps) * step).toFixed(6));
  if (field.key === "windFromDeg") return ((to % 360) + 360) % 360;
  // as far as the slider goes, unless the value stood outside already
  const [low, high] = field.slide;
  const si = Math.min(Math.max(high, from), Math.max(Math.min(low, from), q.toSi(to)));
  return clampTo(field, si);
}

/**
 * One number of the throw: rest on it and the field shows what it does, drag it sideways to change it, click it for the
 * settings. A finger has to hold it first, so that a swipe changes nothing.
 */
function Value({ name, text }: { name: Name; text: string }) {
  const key = KEYS[name];
  const field = fieldOf(key);
  const fanKey = fanOf(key);
  const free = isOwnThrow.value;
  /** a finger holds it */
  const [held, setHeld] = useState(false);
  /** it covers the number, so while it slides that stands above it: how far from the left edge, css pixels */
  const [above, setAbove] = useState<number | null>(null);
  const press = useRef<{
    x: number;
    from: number;
    finger: boolean;
    held: boolean;
    moved: boolean;
    fine: boolean;
  } | null>(null);
  const wait = useRef({ rest: 0, set: 0, frame: 0 });
  /** the click that follows a drag or a hold is not one */
  const used = useRef(false);
  const waiting = useRef(0);

  const close = () => {
    clearTimeout(wait.current.rest);
    if (fanKey && pointed.peek() === fanKey) pointed.value = null;
  };
  const restThen = (call: () => void) => {
    clearTimeout(wait.current.rest);
    wait.current.rest = window.setTimeout(call, REST_MS);
  };
  const open = () => {
    if (free && fanKey) pointed.value = fanKey;
  };
  useEffect(
    () => () => {
      close();
      clearTimeout(wait.current.set);
      cancelAnimationFrame(wait.current.frame);
    },
    [],
  );

  /** a drag can fire several times per picture; one flight per picture is enough */
  const change = (si: number) => {
    holdForChange();
    waiting.current = si;
    wait.current.frame ||= requestAnimationFrame(() => {
      wait.current.frame = 0;
      if (waiting.current !== current(key)) put(key, waiting.current);
    });
  };
  const finish = () => {
    if (wait.current.frame) {
      cancelAnimationFrame(wait.current.frame);
      wait.current.frame = 0;
      if (waiting.current !== current(key)) put(key, waiting.current);
    }
    if (adjusting.peek()) replay();
  };

  const down = (e: PointerEvent) => {
    used.current = false;
    if (!free || e.button !== 0) return;
    const finger = e.pointerType !== "mouse";
    const target = e.currentTarget as HTMLElement;
    target.setPointerCapture(e.pointerId);
    press.current = { x: e.clientX, from: current(key), finger, held: !finger, moved: false, fine: false };
    clearTimeout(wait.current.rest);
    if (!finger) return;
    restThen(() => {
      if (!press.current) return;
      press.current.held = used.current = true;
      setHeld(true);
      open();
    });
  };
  const move = (e: PointerEvent) => {
    const p = press.current;
    if (!p) {
      if (e.pointerType === "mouse" && pointed.peek() !== fanKey) restThen(open);
      return;
    }
    const gone = e.clientX - p.x;
    if (!p.moved) {
      if (Math.abs(gone) < SLACK) return;
      if (!p.held) {
        // a swipe
        used.current = true;
        return letGo();
      }
      p.moved = used.current = true;
      waiting.current = p.from;
      p.fine = e.shiftKey;
      if (p.finger) {
        const cell = (e.currentTarget as HTMLElement).closest("[data-name]")!.getBoundingClientRect();
        const most = innerWidth - ABOVE / 2 - 8;
        setAbove(Math.max(ABOVE / 2 + 8, Math.min(most, p.x)) - cell.left);
      }
      close();
    }
    if (e.shiftKey !== p.fine) {
      // from here on in other steps, without a jump
      Object.assign(p, { fine: e.shiftKey, from: waiting.current, x: e.clientX });
      return;
    }
    change(stepped(field, p.from, Math.round(gone / PER_STEP), p.fine));
  };
  const letGo = () => {
    const p = press.current;
    press.current = null;
    clearTimeout(wait.current.rest);
    setHeld(false);
    setAbove(null);
    if (p?.moved) finish();
    if (p?.finger) close();
  };

  const onKey = (e: KeyboardEvent) => {
    const way = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (!way || !free) return;
    e.preventDefault();
    change(stepped(field, wait.current.frame ? waiting.current : current(key), way, e.shiftKey));
    clearTimeout(wait.current.set);
    wait.current.set = window.setTimeout(finish, SET_MS);
  };

  const q = quantity(field.kind, units.value);
  const shown = (si: number) => Number(q.toShown(si).toFixed(field.digits)) + 0;
  const { throw: t, air } = ownRun.value.entry;
  return (
    <span
      class={held ? "value held" : "value"}
      role="slider"
      tabIndex={0}
      aria-label={`${name}: drag to change`}
      aria-valuemin={shown(field.min)}
      aria-valuemax={shown(field.max)}
      aria-valuenow={shown(isAir(key) ? air[key] : t[key])}
      aria-valuetext={text}
      aria-disabled={!free}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={letGo}
      onPointerCancel={letGo}
      onPointerLeave={() => !press.current && close()}
      onFocus={(e) => e.currentTarget.matches(":focus-visible") && restThen(open)}
      onBlur={close}
      onContextMenu={(e) => press.current?.finger && e.preventDefault()}
      onClick={() => {
        if (used.current) return;
        close();
        openTab(isAir(key) ? "place" : "throw");
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openTab(isAir(key) ? "place" : "throw");
        } else onKey(e);
      }}
    >
      {name === "Wind from" ? (
        <>
          <span class="deg">{text}</span>
          <span class="arrow" aria-hidden="true" style={{ transform: `rotate(${air.windFromDeg}deg)` }}>
            ↓
          </span>
        </>
      ) : (
        text
      )}
      {above !== null && (
        <b class="above" aria-hidden="true" style={{ left: `${above}px`, width: `${ABOVE}px` }}>
          {name === "Wind from" ? "Wind" : name} {text}
        </b>
      )}
    </span>
  );
}

/** The release in the bar. Every number shows what it does, and can be changed where it stands. */
export function Release({ now, before }: { now: Numbers; before: Numbers }) {
  const { start } = ownRun.value.entry;
  const from = now.get("Wind from");
  return (
    <dl>
      {[...now].map(([name, text]) => {
        if (name === "Wind from") return null;
        const wind = name === "Wind";
        const was = wind ? `${before.get(name)} ${before.get("Wind from") ?? ""}`.trim() : before.get(name)!;
        const is = wind ? `${text} ${from ?? ""}`.trim() : text;
        return (
          <div key={name} data-name={name}>
            <dt>{name}</dt>
            <dd>
              <Value name={name as Name} text={text} />
              {wind && from && (
                <>
                  {" "}
                  <Value name="Wind from" text={from} />
                </>
              )}
            </dd>
            {was !== is && (
              <button
                type="button"
                class="was"
                aria-label={`${name} back to ${was}`}
                title="Back to the value it started with"
                disabled={!isOwnThrow.value}
                onClick={() => {
                  if (wind) setAir({ windMs: start.air.windMs, windFromDeg: start.air.windFromDeg });
                  else
                    put(
                      KEYS[name as Name],
                      start.throw[KEYS[name as Name] as keyof typeof start.throw] as number,
                    );
                  replay();
                }}
              >
                was {bare(was)}
              </button>
            )}
          </div>
        );
      })}
    </dl>
  );
}
