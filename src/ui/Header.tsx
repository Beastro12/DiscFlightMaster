import { useEffect, useRef, useState } from "preact/hooks";
import { panel, playing, shareHash, units, view } from "../state/store";
import { DiscFace } from "./DiscFace";
import { phone } from "./layout";
import { Segmented } from "./Segmented";

export function go(to: "simulator" | "validation"): void {
  playing.value = false;
  // in a wide window the settings come back as they were left
  if (phone.value) panel.value = false;
  view.value = to;
  try {
    history.replaceState(null, "", to === "validation" ? "#validation" : location.pathname + location.search);
  } catch {
    // some embedded frames refuse history changes; the view still switches
  }
  scrollTo(0, 0);
}

export function Units() {
  return (
    <Segmented
      label="Units"
      value={units.value}
      options={[
        ["metric", "Metric"],
        ["imperial", "Imperial"],
      ]}
      onChange={(u) => (units.value = u)}
    />
  );
}

/** Above the page "How accurate is it?". The simulator itself has no header: the field is the page. */
export function Header() {
  return (
    <header class="top">
      <h1>
        <DiscFace color="#d9142b" ink="#ffffff" size={36} />
        DiscFlightMaster
      </h1>
      <nav aria-label="Pages">
        <button type="button" onClick={() => go("simulator")}>
          Simulator
        </button>
        <button type="button" aria-current="page" onClick={() => go("validation")}>
          How accurate is it?
        </button>
      </nav>
      <div class="top-tools">
        <Units />
      </div>
    </header>
  );
}

/** The link in the box follows every change, so what is copied is what is on the screen. */
export function Share() {
  const [open, setOpen] = useState(false);
  /** the link that was copied last */
  const [copied, setCopied] = useState<string | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const link = open ? `${location.origin}${location.pathname}#${shareHash.value}` : "";
  const share = async () => {
    const url = `${location.origin}${location.pathname}#${shareHash.value}`;
    setOpen(true);
    try {
      await navigator.clipboard.writeText(url);
      setCopied(url);
    } catch {
      setCopied(null);
    }
  };
  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [open]);
  const says =
    copied === link
      ? "Link copied. It holds every throw in the list."
      : copied
        ? "The throws have changed. Press Share link again to copy the new link."
        : "Copy this link. It holds every throw in the list.";
  return (
    <div class="share">
      <button type="button" class="primary" ref={button} onClick={share}>
        Share link
      </button>
      {open && (
        <div class="popover" role="status">
          <label>
            {says}
            <input readOnly value={link} onFocus={(e) => e.currentTarget.select()} />
          </label>
          <button type="button" onClick={close}>
            Close
          </button>
        </div>
      )}
    </div>
  );
}
