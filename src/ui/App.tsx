import { effect } from "@preact/signals";
import { useEffect } from "preact/hooks";
import { Charts } from "../render2d/Charts";
import { SideView } from "../render2d/SideView";
import { TopView } from "../render2d/TopView";
import { Field3D } from "../render3d/Field3D";
import {
  adjusting,
  auto,
  backToMine,
  fieldReady,
  keepShared,
  mine,
  notices,
  panel,
  playing,
  rewind,
  time,
  togglePlay,
  view,
} from "../state/store";
import { Controls } from "./Controls";
import { Flights } from "./Flights";
import { Header } from "./Header";
import { Playback } from "./Playback";
import { Results } from "./Results";
import { ThrowCard } from "./ThrowCard";
import { ValidationPage } from "./ValidationPage";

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

  return (
    <>
      <Header />
      <Notices />
      <Shared />
      {view.value === "validation" ? (
        <main class="page">
          <ValidationPage />
        </main>
      ) : (
        <main class={panel.value ? "sim" : "sim wide"}>
          <section class="stage" aria-label="Flight">
            <div class="window">
              <Field3D />
              <ThrowCard />
            </div>
            <Playback />
          </section>
          <div class="controls">
            <p class="turn">Turn your phone sideways to see the flight and the settings side by side.</p>
            <Flights />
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
        </main>
      )}
      <footer class="foot">
        <p>
          Free software under GPL-3.0, without warranty.{" "}
          <a href="https://github.com/Beastro12/DiscFlightMaster">Source code</a>{" "}
          <a href="licences.txt">Licences of the parts used</a>
        </p>
        <p>Not affiliated with any disc maker or measuring-device maker.</p>
      </footer>
    </>
  );
}

function Shared() {
  if (!mine.value || view.value === "validation") return null;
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
