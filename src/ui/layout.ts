import { signal } from "@preact/signals";

/** How a phone is held. null on everything larger: there the settings stand beside or below the picture. */
export type Phone = "sideways" | "upright" | null;

const SIDEWAYS = "(orientation: landscape) and (max-height: 500px)";
const UPRIGHT = "(orientation: portrait) and (max-width: 640px)";

export const phone = signal<Phone>(null);

/** Follows the window for as long as the page is open. */
export function watchLayout(): void {
  const [sideways, upright] = [matchMedia(SIDEWAYS), matchMedia(UPRIGHT)];
  const read = () => {
    phone.value = sideways.matches ? "sideways" : upright.matches ? "upright" : null;
  };
  read();
  for (const query of [sideways, upright]) query.addEventListener("change", read);
}
