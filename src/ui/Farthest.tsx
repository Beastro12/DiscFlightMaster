import { useEffect } from "preact/hooks";
import { shortName } from "../data/discs";
import { discOf } from "../data/discs/own";
import { MAX_FLIGHTS } from "../state/codec";
import { type FarOption, farSearch, farShown, keepFar, keepFarthest, showFar } from "../state/farthest";
import { mandoCounts } from "../state/fields";
import { lineWords } from "../state/lines";
import { idOf, nameOf, throwsNothing } from "../state/options";
import { entries, lineup, openTab, ownRun, STYLES, units } from "../state/store";
import { quantity, show } from "../state/units";
import { Spot, Whose } from "./Shots";

/** "My farthest line": how far each disc of the bag goes here, and how to throw it. */
export function Farthest() {
  useEffect(() => keepFarthest(), []);
  return (
    <div class="shots far">
      <Spot basket={false} />
      <List />
      <Whose />
      <p class="hint">
        Full power, straight {ownRun.value.entry.ground.basketM > 0 ? "over the basket" : "down the field"}.
        Hills, trees and ground are in{" "}
        <button type="button" class="link" onClick={() => openTab("place")}>
          Place
        </button>
        .
      </p>
    </div>
  );
}

function List() {
  const { list, sure } = farShown.value;
  const { done, of } = farSearch.value;
  const u = units.value;
  return (
    <section aria-label="Farthest lines" aria-busy={!sure}>
      {sure ? (
        <p class="hint" role="status">
          {throwsNothing.value
            ? "Nothing to try: tick backhand or forehand in My numbers."
            : list.length === 0
              ? `No disc of your bag gets ${mandoCounts(ownRun.value.entry.ground) ? "round the mando" : "anywhere"} here.`
              : `Where the middle one of your throws stops. Less than ${show("distance", u, 3)} apart is a tie`}
        </p>
      ) : (
        <div class="busy">
          <p class="hint" role="status">
            Looking for your farthest line…
          </p>
          <progress value={done} max={of} aria-label="Discs tried" />
        </div>
      )}
      {list.map((o, i) => (
        <Row key={idOf(o)} of={o} i={i} sure={sure} />
      ))}
    </section>
  );
}

const deg = (v: number): string => `${Math.abs(v).toFixed(Number.isInteger(v) ? 0 : 1)}\u00b0`;
/** "Launch 8.5\u00b0, hyzer 12\u00b0, aim 10\u00b0 right" */
const how = ({ throw: t }: FarOption): string =>
  [
    `Launch ${t.launchDeg < 0 ? "\u2212" : ""}${deg(t.launchDeg)}`,
    t.hyzerDeg === 0 ? "flat" : `${t.hyzerDeg > 0 ? "hyzer" : "anhyzer"} ${deg(t.hyzerDeg)}`,
    Math.abs(t.aimDeg) < 0.5 ? "aim straight" : `aim ${deg(t.aimDeg)} ${t.aimDeg > 0 ? "right" : "left"}`,
  ].join(", ");

function Row({ of: o, i, sure }: { of: FarOption; i: number; sure: boolean }) {
  const u = units.value;
  const lined = lineup.value;
  const front = sure && lined?.shots[lined.front]?.key === idOf(o);
  const { color, ink } = STYLES[i]!;
  const full = entries.value.length >= MAX_FLIGHTS;
  const plain = (v: number) => quantity("distance", u).toShown(v).toFixed(0);
  return (
    <>
      <button
        type="button"
        class={sure ? "shot" : "shot waiting"}
        aria-pressed={front}
        disabled={!sure}
        onClick={() => showFar(i)}
      >
        <span class="badge" style={{ "--run": color, "--on-run": ink }}>
          {i + 1}
        </span>
        <b>{shortName(discOf(o.discId))}</b>
        <span class="often">{show("distance", u, o.middle)}</span>
        <small>{nameOf(o)}</small>
      </button>
      {front && (
        <div class="about-shot">
          <div>
            <p>{how(o)}.</p>
            <p class="hint">
              {lineWords(o.path, o.throw.hyzerDeg, u, ownRun.value.entry.ground.basketM > 0)}. Half of your
              throws stop between {plain(o.low)} and {show("distance", u, o.high)}. The line on the field is
              the one thrown exactly so: {show("distance", u, o.planned)}.
              {o.trees > 0.05 ? ` ${Math.round(100 * o.trees)} of 100 hit a tree.` : ""}
            </p>
          </div>
          <button type="button" disabled={full} onClick={() => keepFar(o)}>
            {full ? "Five is the limit" : "Keep as my throw"}
          </button>
        </div>
      )}
    </>
  );
}
