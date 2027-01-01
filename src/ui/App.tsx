import { effect, type Signal, signal } from "@preact/signals";
import type { ComponentChildren } from "preact";
import { useEffect } from "preact/hooks";
import { Charts } from "../render2d/Charts";
import { SideView } from "../render2d/SideView";
import { TopView } from "../render2d/TopView";
import { Field3D } from "../render3d/Field3D";
import { choosing } from "../state/options";
import {
  adjusting,
  auto,
  backToMine,
  endLineup,
  fieldReady,
  keepShared,
  lineup,
  mine,
  notices,
  panel,
  playing,
  rewind,
  time,
  togglePlay,
  trial,
  tryStep,
  view,
} from "../state/store";
import { Controls } from "./Controls";
import { Feedback } from "./Feedback";
import { Flights } from "./Flights";
import { Foot } from "./Foot";
import { Header } from "./Header";
import { phone } from "./layout";
import { Playback } from "./Playback";
import { Results } from "./Results";
import { Sheet } from "./Sheet";
import { LinedUp, Shots } from "./Shots";
import { ThrowCard } from "./ThrowCard";
import { ValidationPage } from "./ValidationPage";
import { Welcome } from "./Welcome";
import { WorkOn } from "./WorkOn";

const FIRST_THROW_MS = 4000;

export function App() {
  useEffect(() => {
    // Show the first throw once, unless the visitor asked for less motion. It waits for the photos of the field, but
    // not for long, and not when the visitor has already done something.
    if (view.value !== "simulator" || !auto.value || matchMedia("(prefers-reduced-motion: reduce)").matches)
      return;
    rewind();
    let waiting = true;
    const go = () => {
      if (!waiting) return;
      waiting = false;
      if (!playing.value && !adjusting.value && time.value === 0) togglePlay();
    };
    const limit = setTimeout(go, FIRST_THROW_MS);
    const stop = effect(() => {
      if (fieldReady.value) setTimeout(go);
    });
    return () => {
      waiting = false;
      clearTimeout(limit);
      stop();
    };
  }, []);

  if (view.value === "validation")
    return (
      <>
        <Header />
        <Notices />
        <main class="page">
          <ValidationPage />
        </main>
        <Foot />
      </>
    );
  const held = phone.value;
  return (
    <>
      {!held && <Header />}
      <div class="messages">
        <Notices />
        <Shared />
      </div>
      <main class={held ? `sim phone ${held}${panel.value ? " open" : ""}` : "sim"}>
        {/* the same place in both layouts, so that turning the phone keeps the picture */}
        <section class="stage" aria-label="Flight">
          <div class="window">
            <Field3D />
            <ThrowCard />
            {held && !panel.value && !mine.value && <Welcome />}
          </div>
          <Playback />
        </section>
        {held ? (
          panel.value && <Sheet />
        ) : (
          <>
            <div class="controls">
              {lineup.value ? <LinedUp /> : <Flights />}
              {/* beside the picture, so a step can be watched while the list is read */}
              <Folded open={choosing} title="Which shot should I throw?" end={endLineup}>
                <Shots />
              </Folded>
              <Folded open={working} title="What should I work on?" end={() => trial.value && tryStep(null)}>
                <WorkOn />
              </Folded>
              <Controls />
            </div>
            <div class="results">
              <Results />
              <div class="maps">
                <TopView />
                <SideView />
              </div>
              <Charts />
            </div>
          </>
        )}
      </main>
      {!held && (
        <>
          <Feedback />
          <Foot />
        </>
      )}
    </>
  );
}

/** Closed at first: an answer takes a few thousand throws. */
const working = signal(false);
interface FoldedProps {
  open: Signal<boolean>;
  title: string;
  /** what was only tried out goes when it is closed */
  end: () => void;
  children: ComponentChildren;
}
function Folded({ open: signal, title, end, children }: FoldedProps) {
  const open = signal.value;
  return (
    <section class="work-part">
      <h2>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => {
            if (open) end();
            signal.value = !open;
          }}
        >
          {title}
        </button>
      </h2>
      {open && children}
    </section>
  );
}

function Shared() {
  if (!mine.value) return null;
  return (
    <div class="notices">
      <p>These throws came from a link. Your own are kept.</p>
      <div class="notice-actions">
        <button type="button" onClick={backToMine}>
          Back to my throws
        </button>
        <button type="button" onClick={keepShared}>
          Keep these instead
        </button>
      </div>
    </div>
  );
}

function Notices() {
  if (notices.value.length === 0) return null;
  return (
    <div class="notices" role="status">
      <ul>
        {notices.value.map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ul>
      <button type="button" onClick={() => (notices.value = [])}>
        Dismiss
      </button>
    </div>
  );
}
