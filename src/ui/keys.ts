import { effect, signal } from "@preact/signals";
import { camera, entries, pick, playing, seek, time, togglePlay, view } from "../state/store";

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

/** Keyboard: space plays, arrows scrub, C changes camera, 1-5 pick a throw. Never while a control has focus that needs the key. */
export function installKeys(): void {
  addEventListener("keydown", (e) => {
    if (view.value !== "simulator" || e.ctrlKey || e.metaKey || e.altKey) return;
    const el = e.target instanceof HTMLElement ? e.target : null;
    if (el?.closest("input, select, textarea, [contenteditable], [tabindex]")) return;
    const onButton = el?.closest("button, a, summary, canvas") != null;
    const move = (dt: number) => {
      playing.value = false;
      seek(time.value + dt);
    };
    if (e.key === " " && !onButton) togglePlay();
    else if (e.key === "ArrowLeft" && !onButton) move(e.shiftKey ? -1 : -0.1);
    else if (e.key === "ArrowRight" && !onButton) move(e.shiftKey ? 1 : 0.1);
    else if (shortcuts.value && (e.key === "c" || e.key === "C")) {
      const order = ["flight", "tee", "close", "stay", "look", "follow"] as const;
      camera.value = order[(order.indexOf(camera.value) + 1) % order.length]!;
    } else if (shortcuts.value && /^[1-5]$/.test(e.key)) {
      const hit = entries.value.find((x) => x.slot === Number(e.key) - 1);
      if (hit) pick(hit.id);
    } else return;
    e.preventDefault();
  });
}
