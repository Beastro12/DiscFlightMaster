import { useEffect, useRef, useState } from "preact/hooks";
import {
  type CameraMode,
  camera,
  isOwn,
  type OwnMode,
  preview,
  setPreview,
  thrower,
  throwerReady,
} from "../state/store";
import { phone } from "./layout";
import { Segmented } from "./Segmented";

const READY: readonly (readonly [Exclude<CameraMode, OwnMode>, string])[] = [
  ["flight", "Flight"],
  ["tee", "Tee"],
  ["close", "Close"],
];
const OWN: readonly (readonly [OwnMode, string])[] = [
  ["stay", "Stay"],
  ["look", "Look"],
  ["follow", "Follow"],
];
/** What each does, for the menu of a phone. */
const SAYS: Record<CameraMode, string> = {
  flight: "Flies after the disc, above it",
  tee: "The whole flight from behind the tee",
  close: "Right behind the disc",
  stay: "Yours: locked in place",
  look: "Yours: locked in place, turns after the disc",
  follow: "Yours: flies along with the disc",
};
const nameOf = (m: CameraMode) => [...READY, ...OWN].find(([k]) => k === m)![1];
const set = (m: CameraMode) => (camera.value = m);

function PathSwitch() {
  return (
    <button
      type="button"
      class="lamp"
      aria-pressed={preview.value}
      title="Off: no path before the throw, and no result until the disc has landed"
      onClick={() => setPreview(!preview.value)}
    >
      Path
    </button>
  );
}

function ThrowerSwitch() {
  return (
    <button
      type="button"
      class="lamp"
      aria-pressed={thrower.value}
      title="Off: the disc flies by itself, without a run-up"
      onClick={() => (thrower.value = !thrower.value)}
    >
      Thrower
    </button>
  );
}

/** Ready-made cameras, the visitor's own one, and the path before the throw. */
export function CameraPick() {
  return phone.value ? <Menu /> : <Row />;
}

function Row() {
  return (
    <div class="cameras">
      <Segmented label="Camera" value={camera.value} options={READY} onChange={set} />
      <Segmented label="Your own camera" value={camera.value} options={OWN} onChange={set} />
      <PathSwitch />
      {throwerReady.value && <ThrowerSwitch />}
    </div>
  );
}

/** On a phone one button with the name of the camera. The own one has its three settings beside it, one tap away. */
function Menu() {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    addEventListener("pointerdown", away, true);
    addEventListener("keydown", onKey);
    return () => {
      removeEventListener("pointerdown", away, true);
      removeEventListener("keydown", onKey);
    };
  }, [open]);
  const mode = camera.value;
  return (
    <div class="cameras" ref={box}>
      {isOwn(mode) && <Segmented label="Your own camera" value={mode} options={OWN} onChange={set} />}
      <button type="button" class="glass" ref={button} aria-expanded={open} onClick={() => setOpen(!open)}>
        {isOwn(mode) ? "View" : nameOf(mode)}
        <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
          <path d="m2 4 4 4 4-4" fill="none" stroke="currentColor" stroke-width="2" />
        </svg>
      </button>
      {open && (
        <div class="menu">
          <Segmented label="Camera" value={mode} options={READY} onChange={set} />
          <Segmented label="Your own camera" value={mode} options={OWN} onChange={set} />
          <p>{SAYS[mode]}</p>
          <div class="menu-row">
            <PathSwitch />
            <p>{preview.value ? "Shown before the throw" : "Hidden until the disc has landed"}</p>
          </div>
          {throwerReady.value && (
            <div class="menu-row">
              <ThrowerSwitch />
              <p>{thrower.value ? "Runs up and throws. Not in auto mode" : "The disc flies by itself"}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
