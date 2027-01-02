import { signal } from "@preact/signals";
import { useEffect, useRef } from "preact/hooks";
import { Charts } from "../render2d/Charts";
import { SideView } from "../render2d/SideView";
import { TopView } from "../render2d/TopView";
import { coached, isCoach, lineup, openTab, panel, type Tab, tab, units } from "../state/store";
import { Backup } from "./Backup";
import { Coach } from "./Coach";
import {
  AboutDisc,
  Air,
  Change,
  ForIt,
  Ground,
  KeysSwitch,
  MakePick,
  Measured,
  Parts,
  PlacePick,
  Release,
  Styles,
} from "./Controls";
import { DiscFace } from "./DiscFace";
import { DiscPick } from "./DiscPick";
import { Feedback } from "./Feedback";
import { Flights } from "./Flights";
import { Foot } from "./Foot";
import { go, Share, Units } from "./Header";
import { phone } from "./layout";
import { Sign, Tables } from "./Results";
import { Segmented } from "./Segmented";
import { LinedUp } from "./Shots";

/** What the buttons open. Coach has parts of its own, and opens at the one that was open last. */
export type Button = Exclude<Tab, "shots" | "far" | "work" | "reach" | "mine"> | "coach";
export const buttonOf = (t: Tab): Button => (isCoach(t) ? "coach" : t);
export const press = (b: Button) => openTab(b === "coach" ? coached.value : b);
export const NAMES: readonly (readonly [Button, string])[] = [
  ["throw", "Throw"],
  ["disc", "Disc"],
  ["place", "Place"],
  ["coach", "Coach"],
  ["result", "Result"],
];

export const Dots = () => (
  <svg viewBox="0 0 20 20" width="20" height="20" fill="currentColor" aria-hidden="true">
    <circle cx="4" cy="10" r="2" />
    <circle cx="10" cy="10" r="2" />
    <circle cx="16" cy="10" r="2" />
  </svg>
);

/**
 * The settings slide over the picture, in parts, so nobody scrolls through everything. On a phone the names of the parts
 * are at its top. In a wide window they are always on the field, see Desk.tsx.
 */
export function Sheet() {
  const body = useRef<HTMLDivElement>(null);
  const t = tab.value;
  const open = buttonOf(t);
  // every part starts at its top
  useEffect(() => {
    if (t) body.current!.scrollTop = 0;
  }, [t]);
  const close = () => {
    panel.value = false;
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>(phone.value ? ".gear" : ".tools button[data-last]")?.focus(),
    );
  };
  return (
    <section
      class="drawer"
      aria-label="Settings"
      onKeyDown={(e) => {
        if (e.key === "Escape") close();
      }}
    >
      {phone.value && (
        <nav aria-label="Parts of the settings">
          {NAMES.map(([key, name]) => (
            <button
              key={key}
              type="button"
              aria-current={open === key ? "true" : undefined}
              onClick={() => press(key)}
            >
              {name}
            </button>
          ))}
          <button
            type="button"
            class="more"
            aria-label="More"
            aria-current={t === "more" ? "true" : undefined}
            onClick={() => openTab("more")}
          >
            <Dots />
          </button>
          <button type="button" class="close" aria-label="Close the settings" onClick={close}>
            <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
              <path
                d="m4 4 12 12M16 4 4 16"
                stroke="currentColor"
                stroke-width="2.4"
                stroke-linecap="round"
              />
            </svg>
          </button>
        </nav>
      )}
      <div class="drawer-body" ref={body}>
        <form class="panel" onSubmit={(e) => e.preventDefault()}>
          <Part of={t} />
        </form>
      </div>
    </section>
  );
}

function Part({ of }: { of: Tab }) {
  if (of === "throw")
    return (
      <>
        <Release />
        <Change />
        <Styles />
      </>
    );
  if (of === "disc")
    return (
      <>
        <DiscPick />
        <MakePick />
        <Measured />
        <Change />
        <AboutDisc open />
      </>
    );
  if (of === "place")
    return (
      <>
        <PlacePick />
        <ForIt />
        <Parts />
        <Air />
        <Ground />
      </>
    );
  if (isCoach(of)) return <Coach part={of} />;
  return of === "result" ? <Outcome /> : <More />;
}

const VIEWS = [
  ["throws", "Throws"],
  ["numbers", "Numbers"],
  ["maps", "Maps"],
  ["curves", "Curves"],
] as const;
const shown = signal<(typeof VIEWS)[number][0]>("throws");

function Outcome() {
  const v = shown.value;
  return (
    <>
      <Segmented label="What to show" value={v} options={VIEWS} onChange={(to) => (shown.value = to)} />
      {v === "throws" && (
        <>
          {lineup.value ? <LinedUp /> : <Flights />}
          <section class="sign" aria-label="Results">
            <Sign />
          </section>
        </>
      )}
      {v === "numbers" && (
        <section class="sign" aria-label="Results">
          <Tables />
        </section>
      )}
      {v === "maps" && (
        <div class="maps">
          <TopView />
          <SideView />
        </div>
      )}
      {v === "curves" && <Charts />}
    </>
  );
}

function More() {
  return (
    <div class="more-part">
      <p class="logo">
        <DiscFace color="#d9142b" ink="#ffffff" size={40} />
        DiscFlightMaster
      </p>
      <div class="more-row">
        <span>Units</span>
        <Units key={units.value} />
      </div>
      <Share />
      <button type="button" onClick={() => go("validation")}>
        How accurate is it?
      </button>
      <Backup />
      <Feedback />
      {!phone.value && <KeysSwitch />}
      {phone.value === "upright" && <p class="hint">Held sideways the phone shows more of the flight.</p>}
      <Foot />
    </div>
  );
}
