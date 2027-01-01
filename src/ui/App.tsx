import { effect } from "@preact/signals";
import { useEffect } from "preact/hooks";
import { Field3D } from "../render3d/Field3D";
import { watchFan } from "../state/fanned";
import { bare } from "../state/look";
import { watchPull } from "../state/pulling";
import {
  adjusting,
  auto,
  fieldReady,
  mine,
  notices,
  panel,
  playing,
  rewind,
  thrower,
  throwerReady,
  time,
  togglePlay,
  view,
} from "../state/store";
import { Desk } from "./Desk";
import { Foot } from "./Foot";
import { Header } from "./Header";
import { phone } from "./layout";
import { Playback } from "./Playback";
import { Sheet } from "./Sheet";
import { TheirsLine } from "./Theirs";
import { Strip, ThrowCard } from "./ThrowCard";
import { ValidationPage } from "./ValidationPage";
import { firstVisit, Welcome } from "./Welcome";

const FIRST_THROW_MS = 4000;

export function App() {
  useEffect(watchFan, []);
  useEffect(watchPull, []);
  useEffect(() => {
    // Somebody new sees one throw, unless they asked for less motion. After that nothing flies by itself, only in auto
    // mode. It waits for the photos of the field, but not for long, and not when the visitor has already done something.
    const shows = firstVisit || auto.value;
    if (view.value !== "simulator" || !shows || matchMedia("(prefers-reduced-motion: reduce)").matches)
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
      // and for the thrower, or a newcomer's first shot would be thrown by nobody
      if (fieldReady.value && (throwerReady.value || !thrower.value || auto.value)) setTimeout(go);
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
  const kind = [held ? `phone ${held}` : "wide", panel.value && "open", bare.value && !held && "bare"];
  return (
    <>
      <div class="messages">
        <Notices />
        <TheirsLine held="upright" />
      </div>
      <main class={`sim full ${kind.filter(Boolean).join(" ")}`}>
        {/* the field keeps its place in every layout, so that turning a phone keeps the picture */}
        <section class="stage" aria-label="Flight">
          <div class="window">
            <Field3D />
            {held ? <ThrowCard /> : <Desk />}
            {!panel.value && !mine.value && !kind[2] && <Welcome />}
          </div>
          {!held && <Strip />}
          <Playback />
        </section>
        {held && panel.value && <Sheet />}
      </main>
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
