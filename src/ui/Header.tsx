import { useState } from "preact/hooks";
import { playing, shareHash, units, view } from "../state/store";
import { Segmented } from "./Segmented";

export function Header() {
  const validation = view.value === "validation";
  const go = (to: "simulator" | "validation") => {
    playing.value = false;
    view.value = to;
    try {
      history.replaceState(
        null,
        "",
        to === "validation" ? "#validation" : location.pathname + location.search,
      );
    } catch {
      // some embedded frames refuse history changes; the view still switches
    }
    scrollTo(0, 0);
  };
  return (
    <header class="top">
      <h1>
        <svg viewBox="0 0 34 20" width="34" height="20" aria-hidden="true">
          <ellipse cx="17" cy="10" rx="16" ry="7.5" transform="rotate(-12 17 10)" fill="var(--disc)" />
          <ellipse cx="17" cy="9" rx="9.5" ry="3.8" transform="rotate(-12 17 9)" fill="var(--sign)" />
        </svg>
        DiscFlightMaster
      </h1>
      <nav aria-label="Pages">
        <button type="button" aria-current={validation ? undefined : "page"} onClick={() => go("simulator")}>
          Simulator
        </button>
        <button type="button" aria-current={validation ? "page" : undefined} onClick={() => go("validation")}>
          How accurate is it?
        </button>
      </nav>
      <div class="top-tools">
        <Segmented
          label="Units"
          value={units.value}
          options={[
            ["metric", "Metric"],
            ["imperial", "Imperial"],
          ]}
          onChange={(u) => (units.value = u)}
        />
        {!validation && <Share />}
      </div>
    </header>
  );
}

function Share() {
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const url = `${location.origin}${location.pathname}#${shareHash.value}`;
    setLink(url);
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div class="share">
      <button type="button" class="primary" onClick={share}>
        Share link
      </button>
      {link && (
        <div class="popover" role="status">
          <label>
            {copied
              ? "Link copied. It holds every throw in the list."
              : "Copy this link. It holds every throw in the list."}
            <input readOnly value={link} onFocus={(e) => e.currentTarget.select()} />
          </label>
          <button type="button" onClick={() => setLink(null)}>
            Close
          </button>
        </div>
      )}
    </div>
  );
}
