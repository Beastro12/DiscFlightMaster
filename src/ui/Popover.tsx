import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";

interface Props {
  /** what stands on the button */
  label: ComponentChildren;
  /** its name when the label alone does not say it */
  says?: string;
  class?: string;
  /** the button is lit: what it holds is in use */
  lit?: boolean;
  children: (close: () => void) => ComponentChildren;
}

/** A button that opens a small card. A click outside, Escape or the button closes it. */
export function Popover({ label, says, class: name, lit, children }: Props) {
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
      // it closes this card, and not also the settings behind it
      e.stopPropagation();
      setOpen(false);
      button.current?.focus();
    };
    addEventListener("pointerdown", away, true);
    addEventListener("keydown", onKey, true);
    return () => {
      removeEventListener("pointerdown", away, true);
      removeEventListener("keydown", onKey, true);
    };
  }, [open]);
  return (
    <div class={`pops ${name ?? ""}`} ref={box}>
      <button
        type="button"
        class={lit ? "glass lit" : "glass"}
        ref={button}
        aria-expanded={open}
        aria-label={says}
        onClick={() => setOpen(!open)}
      >
        {label}
      </button>
      {open && <div class="menu">{children(() => setOpen(false))}</div>}
    </div>
  );
}

export const Down = () => (
  <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
    <path d="m2 4 4 4 4-4" fill="none" stroke="currentColor" stroke-width="2" />
  </svg>
);
