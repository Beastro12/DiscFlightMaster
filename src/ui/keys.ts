import { effect, signal } from "@preact/signals";
import { asked, bare, LINES, lines } from "../state/look";
import { nudgePull, pulling, undoPull } from "../state/pulling";
import {
  camera,
  entries,
  isOwn,
  onField,
  panel,
  pick,
  playing,
  READY_MODES,
  runs,
  seek,
  time,
  togglePlay,
  view,
} from "../state/store";

const KEY = "discflightmaster.shortcuts";
const stored = () => {
  try {
    return localStorage.getItem(KEY) !== "off";
  } catch {
    return true;
  }
};
/** Single-key shortcuts can clash with speech input, so they can be switched off. */
export const shortcuts = signal(stored());
effect(() => {
  try {
    localStorage.setItem(KEY, shortcuts.value ? "on" : "off");
  } catch {
    // not remembered, still works
  }
});

/** What the letters do. */
const LETTERS: Record<string, () => void> = {
  c() {
    const from = camera.value;
    const next = isOwn(from) ? 0 : (READY_MODES.indexOf(from) + 1) % READY_MODES.length;
    camera.value = READY_MODES[next]!;
  },
  f: () => (asked.value = "fit"),
  l: () => (lines.value = LINES[(LINES.indexOf(lines.value) + 1) % LINES.length]!),
  h: () => (bare.value = !bare.value),
  "+": () => (asked.value = "nearer"),
  "=": () => (asked.value = "nearer"),
  "-": () => (asked.value = "farther"),
};

/**
 * Keyboard: space plays, arrows scrub, letters for the camera and the lines, 1-5 pick a throw, Escape closes what is open.
 * Never while a control has focus that needs the key.
 */
export function installKeys(): void {
  addEventListener("keydown", (e) => {
    if (view.value !== "simulator" || e.ctrlKey || e.metaKey || e.altKey) return;
    const el = e.target instanceof HTMLElement ? e.target : null;
    if (el?.closest("input:not([type=checkbox], [type=range]), select, textarea, [contenteditable]")) return;
    // these use the space bar and the arrows themselves, the letters are free
    const arrow = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    const onButton = el?.closest("button, a, summary, input, [tabindex]:not(canvas)") != null;
    const move = (dt: number) => {
      playing.value = false;
      seek(time.value + dt);
    };
    if (e.key === " " && !onButton) togglePlay();
    // while a landing is pulled they are about that, also from its own buttons
    else if (pulling.value && e.key === "Escape") undoPull();
    else if (pulling.value && arrow && (!onButton || el?.closest(".pull")))
      nudgePull(arrow[0]!, arrow[1]!, e.shiftKey);
    else if (e.key === "ArrowLeft" && !onButton) move(e.shiftKey ? -1 : -0.1);
    else if (e.key === "ArrowRight" && !onButton) move(e.shiftKey ? 1 : 0.1);
    else if (e.key === "Escape" && bare.value) bare.value = false;
    else if (e.key === "Escape" && panel.value) panel.value = false;
    else if (shortcuts.value && Object.hasOwn(LETTERS, e.key.toLowerCase())) LETTERS[e.key.toLowerCase()]!();
    else if (shortcuts.value && /^[1-5]$/.test(e.key)) {
      const n = Number(e.key) - 1;
      // the last five count on past five, so there it is the place in the row
      const hit = onField.value === "last" ? runs.value[n]?.entry : entries.value.find((x) => x.slot === n);
      if (hit) pick(hit.id);
    } else return;
    e.preventDefault();
  });
}
