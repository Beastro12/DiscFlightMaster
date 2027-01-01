import { computed, signal } from "@preact/signals";

/** How the field and what lies on it are arranged. "wide" is everything larger than a phone. */
export type Layout = "wide" | "sideways" | "upright";

const SIDEWAYS = "(orientation: landscape) and (max-height: 500px)";
const UPRIGHT = "(orientation: portrait) and (max-width: 640px)";

export const layout = signal<Layout>("wide");
/** How a phone is held, null on everything larger. */
export const phone = computed(() => (layout.value === "wide" ? null : layout.value));

/** Follows the window for as long as the page is open. */
export function watchLayout(): void {
  const [sideways, upright] = [matchMedia(SIDEWAYS), matchMedia(UPRIGHT)];
  const read = () => {
    layout.value = sideways.matches ? "sideways" : upright.matches ? "upright" : "wide";
  };
  read();
  for (const query of [sideways, upright]) query.addEventListener("change", read);
}
