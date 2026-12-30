import { useEffect } from "preact/hooks";
import { Charts } from "../render2d/Charts";
import { SideView } from "../render2d/SideView";
import { TopView } from "../render2d/TopView";
import { Field3D } from "../render3d/Field3D";
import { notices, rewind, togglePlay, view } from "../state/store";
import { Controls } from "./Controls";
import { Flights } from "./Flights";
import { Header } from "./Header";
import { Playback } from "./Playback";
import { Results } from "./Results";
import { ValidationPage } from "./ValidationPage";

export function App() {
  useEffect(() => {
    // show the first throw once, unless the visitor asked for less motion
    if (view.value === "simulator" && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      rewind();
      togglePlay();
    }
  }, []);

  return (
    <>
      <Header />
      <Notices />
      {view.value === "validation" ? (
        <main class="page">
          <ValidationPage />
        </main>
      ) : (
        <main class="sim">
          <section class="stage" aria-label="Flight">
            <Field3D />
            <Playback />
          </section>
          <div class="controls">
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
    </>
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
