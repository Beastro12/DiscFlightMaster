import { signal } from "@preact/signals";
import type { ComponentChildren } from "preact";
import { useEffect } from "preact/hooks";
import { shortName } from "../data/discs";
import { discOf } from "../data/discs/own";
import {
  type Advice,
  deciding,
  type Effect,
  type Landing,
  middleOf,
  ranked,
  type Verdict,
  verdict,
  WORTH,
} from "../state/advice";
import { aimWords, anglesOf, GOALS, gainOf, stepOf, titleOf } from "../state/advicetext";
import { ownSpread } from "../state/numbers";
import { isOpen, ownRun, trial, tryStep, units } from "../state/store";
import { show } from "../state/units";
import { advice, goal, keepAdvising, progress } from "../state/work";
import { Segmented } from "./Segmented";

/** More even throws: whose landings are drawn. null for those of the answer */
const steady = signal<string | null>(null);

/** "I throw like this. What should I work on?" One answer, or two when they are close. */
export function WorkOn() {
  useEffect(keepAdvising, []);
  const answer = advice.value;
  return (
    <div class="work">
      <Segmented
        label="What you want"
        value={goal.value}
        options={GOALS}
        onChange={(to) => {
          if (trial.value) tryStep(null);
          steady.value = null;
          goal.value = to;
        }}
      />
      {!isOpen(ownRun.value) ? (
        <p class="hint">The answer shows when this throw has landed.</p>
      ) : answer ? (
        <Answer of={answer} />
      ) : (
        <div class="busy">
          <p role="status">Trying throws…</p>
          <progress value={progress.value.done} max={progress.value.of} aria-label="Throws tried" />
        </div>
      )}
    </div>
  );
}

const headline = ({ top }: Verdict): string =>
  top.length === 1
    ? "Work on this"
    : top.length === 2
      ? "Work on one of these"
      : "Nothing here is sure to help";

function Answer({ of: a }: { of: Advice }) {
  const { entry } = ownRun.value;
  const found = verdict(a);
  const { top, wins, tries } = found;
  const disc = shortName(discOf(entry.discId));
  const even = a.goal === "even";
  const drawn = a.effects.find((e) => e.key === steady.value) ?? top[0];
  const row = (e: Effect) => <Step key={e.key} of={e} a={a} drawn={e === drawn} />;
  const stands = [entry.ground.hillM !== 0 && "hill", entry.ground.gapM > 0 && "trees"].filter(Boolean);
  return (
    <>
      {stands.length > 0 && <p class="hint">Worked out without the {stands.join(" and the ")}.</p>}
      <Free a={a} />
      <section>
        <h3>{headline(found)}</h3>
        {top.map(row)}
        <p class="hint">
          {top.length === 1
            ? `On top in ${wins} of ${tries} tries with other settings for the ${disc}.`
            : top.length === 2
              ? `They are close. Which one wins depends on how your ${disc} flies exactly.`
              : `The same step helps one ${disc} and harms another: a small change decides if this throw turns over.`}
        </p>
      </section>
      {even && <Spread a={a} calm={drawn} />}
      <section>
        <h3>The others</h3>
        {ranked(a)
          .filter((e) => !top.includes(e))
          .map(row)}
      </section>
      <p class="hint">
        {even
          ? `Steadier means half as much spread. How much throws spread ${ownSpread(entry.throw.throwType) ? "is what you entered under My numbers" : "is taken from 81 drives of one experienced player. Enter yours under My numbers"}.`
          : "A step is small: about what one in four of your throws already does. Taken from 81 drives of one experienced player."}
      </p>
    </>
  );
}

/** What a player gets without training: better angles, or another aim. */
function Free({ a }: { a: Advice }) {
  const { entry } = ownRun.value;
  const u = units.value;
  if (a.best) {
    const { launchDeg, hyzerDeg, gain } = a.best;
    const { low, high } = middleOf(gain);
    if (low < 2 * WORTH)
      return (
        <p class="hint">
          {high < 2 * WORTH
            ? "Launch and hyzer are about right for your speed."
            : `Other angles, ${anglesOf(a.best, u)}, are not sure to help: ${gainOf({ low, high }, a.goal, u)}.`}
        </p>
      );
    return (
      <section>
        <h3>First, without training</h3>
        <Try
          id="angles"
          title="Better angles"
          step={anglesOf(a.best, u)}
          gain={gainOf(middleOf(gain), a.goal, u)}
          patch={{ launchDeg, hyzerDeg }}
        />
      </section>
    );
  }
  if (a.aimDeg !== null && Math.abs(a.aimDeg) <= 45) {
    const aimDeg = Math.round(2 * a.aimDeg) / 2;
    return (
      <section>
        <h3>First, without training</h3>
        <Try
          id="aim"
          title={`Aim ${aimWords(aimDeg, u)}`}
          step={`now ${aimWords(entry.throw.aimDeg, u)}`}
          gain="Lands on the line"
          patch={{ aimDeg }}
        />
      </section>
    );
  }
  return null;
}

function Step({ of: e, a, drawn }: { of: Effect; a: Advice; drawn: boolean }) {
  const { throw: t } = ownRun.value.entry;
  const u = units.value;
  const name = titleOf(e, t, a.goal);
  const gain = gainOf(middleOf(deciding(e, a.goal)), a.goal, u);
  const line = { title: name, step: stepOf(e, t, a.goal, u), gain: e.known ? gain : "Not ranked" };
  if (a.goal === "even")
    return (
      <Line {...line} on={drawn} onClick={() => (steady.value = e.key)} more={e.known ? null : WOBBLE} />
    );
  const alone = gainOf({ low: e.alone[0]!, high: e.alone[0]! }, a.goal, u).toLowerCase();
  return (
    <Try id={e.key} {...line} patch={e.patch}>
      {!e.known
        ? WOBBLE
        : e.tuned &&
          `${e.key === "speedMs" ? SPEED : ""}That is with launch and hyzer set anew. Flown here with nothing else changed: ${alone}.`}
    </Try>
  );
}
const WOBBLE = "Players say a wobble costs more than the model shows. Nobody has measured it.";
const SPEED =
  "The low number is what players report, the high one what the model says. Nobody has measured it with golf discs. ";

interface LineProps {
  title: string;
  step: string;
  gain: string;
}
/** A step that flies next to the own throw when it is tapped. */
function Try({
  id,
  patch,
  children,
  ...line
}: LineProps & { id: string; patch: Effect["patch"]; children?: ComponentChildren }) {
  return (
    <Line
      {...line}
      on={trial.value?.key === id}
      onClick={() => tryStep({ key: id, name: line.title, patch })}
      more={children}
    />
  );
}
function Line({
  title,
  step,
  gain,
  on,
  onClick,
  more,
}: LineProps & { on: boolean; onClick: () => void; more?: ComponentChildren }) {
  return (
    <>
      <button type="button" class="step" aria-pressed={on} onClick={onClick}>
        <b>{title}</b>
        <span class="gain">{gain}</span>
        <small>{step}</small>
      </button>
      {on && more && <p class="hint">{more}</p>}
    </>
  );
}

/** Where the same throw lands when everything varies a little, seen from above, and where with one thing steadier. */
function Spread({ a, calm }: { a: Advice; calm: Effect | undefined }) {
  const u = units.value;
  const { style } = ownRun.value;
  const { throw: t } = ownRun.value.entry;
  const all = [...a.cloud, ...(calm?.calm ?? [])];
  const [xs, ys] = [all.map((p) => p.x), all.map((p) => -p.y)];
  const pad = 3;
  const [left, top] = [Math.min(...ys) - pad, -Math.max(...xs) - pad];
  const [wide, high] = [Math.max(...ys) + pad - left, -Math.min(...xs) + pad - top];
  const dots = (points: Landing[], r: number) =>
    points.map((p) => <circle key={`${p.x} ${p.y}`} cx={-p.y} cy={-p.x} r={r} />);
  const size = Math.max(wide / 2, high) / 45;
  return (
    <figure class="spread" style={{ "--run": style.color }}>
      <svg viewBox={`${left} ${top} ${wide} ${high}`} aria-hidden="true">
        {left < 0 && left + wide > 0 && (
          <line x1="0" x2="0" y1={top} y2={top + high} stroke-width={size / 3} />
        )}
        <g class="all-throws">{dots(a.cloud, size)}</g>
        {calm && <g class="steadier">{dots(calm.calm, size)}</g>}
      </svg>
      <figcaption>
        Grey: {a.cloud.length} throws like yours, each a little different. They land{" "}
        {show("distance", u, a.scatterM)} from their middle on average.
        {calm &&
          ` In colour: ${titleOf(calm, t, a.goal).toLowerCase()}, ${show("distance", u, a.scatterM - calm.alone[0]!)}.`}
      </figcaption>
    </figure>
  );
}
