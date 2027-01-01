import { useEffect, useRef, useState } from "preact/hooks";
import { DEFAULT_DISC_ID, DISCS, shortName } from "../../data/discs";
import { discOf, ownId } from "../../data/discs/own";
import { discName, type FitResult, fitSteps, MIN_FOR_FIT, split } from "../../data/validation/fieldThrows";
import type { Disc } from "../../physics";
import { forgetDisc, saveDisc, savedDiscs } from "../../state/owndiscs";
import { rewind, setDisc, units } from "../../state/store";
import { show } from "../../state/units";
import { go } from "../Header";
import { Pick, Wide } from "./bits";
import { fieldThrows, forFit } from "./fieldStore";

/** ms of work before the page gets a turn */
const SLICE = 14;

export function Fit() {
  const [chosen, setChosen] = useState<string | null>(null);
  const usable = forFit.value;
  // the discs in the list, the one with most usable throws first
  const discs = [...new Set(fieldThrows.value.flatMap((t) => (t.discId === null ? [] : [t.discId])))]
    .map((id) => ({ id, n: usable.filter((t) => t.discId === id).length }))
    .sort((a, b) => b.n - a.n);
  const discId = discs.find((d) => d.id === chosen)?.id ?? discs[0]?.id ?? DEFAULT_DISC_ID;
  const disc = DISCS[discId]!;
  const several = discs.length > 1;
  const throws = usable.filter((t) => t.discId === discId);
  const input = JSON.stringify([discId, throws]);
  const [state, setState] = useState<{ input: string; progress?: string; result?: FitResult } | null>(null);
  const run = useRef(0);
  // changed throws make a running or finished fit worthless
  const now = state?.input === input ? state : null;
  useEffect(
    () => () => {
      run.current++;
    },
    [input],
  );

  const start = async () => {
    const mine = ++run.current;
    const steps = fitSteps(throws, disc);
    setState({ input, progress: "Starting." });
    for (;;) {
      const until = performance.now() + SLICE;
      let s = steps.next();
      while (!s.done && performance.now() < until) s = steps.next();
      if (run.current !== mine) return;
      if (s.done) {
        setState({ input, result: s.value });
        return;
      }
      setState({ input, progress: s.value.text });
      await new Promise((r) => setTimeout(r));
      if (run.current !== mine) return;
    }
  };
  const cancel = () => {
    run.current++;
    setState(null);
  };

  const n = throws.length;
  const { fit, held } = split(throws);
  const sides = throws.filter((t) => t.sideM !== null).length;
  return (
    <section aria-labelledby="fit-h">
      <h2 id="fit-h">Fit the model to your throws</h2>
      <p>
        With {MIN_FOR_FIT} or more measured throws of one disc, the model can be tuned to them. You can keep
        the result as a disc of your own and throw it in the simulator. Every third throw is held back. The
        fit never sees those, so they are a check. They cannot reveal an error that all your throws share,
        such as unnoticed wind: throw on two days or more.
      </p>
      {several && (
        <div class="fields">
          <Pick
            label="Disc"
            value={discId}
            options={discs.map((d) => [d.id, `${discName(d.id)}, ${d.n} usable`] as const)}
            hint="One disc is fitted at a time"
            onChange={setChosen}
          />
        </div>
      )}
      {n < MIN_FOR_FIT ? (
        <p class="box">
          You have {n} of the {MIN_FOR_FIT} {several ? `${discName(discId)} ` : ""}throws needed. A throw
          counts when it has a measured distance and no value to correct.
        </p>
      ) : (
        <>
          {sides < n && (
            <p>
              {sides === 0 ? "None" : `Only ${sides}`} of your {n} throws have a side offset. Without it the
              fit knows little about turn and fade.
            </p>
          )}
          <div class="row">
            <button type="button" class="primary" disabled={!!now?.progress} onClick={start}>
              Fit the model to my throws
            </button>
            {now?.progress && (
              <button type="button" onClick={cancel}>
                Cancel
              </button>
            )}
          </div>
          <p class="hint">
            Uses {fit.length} throws, holds back {held.length}. With many throws this can take minutes.
          </p>
          {now?.progress && <p class="progress">{now.progress}</p>}
          <div role="status">
            {now?.progress && <span class="sr">Fitting</span>}
            {now?.result && <Result r={now.result} disc={disc} />}
          </div>
        </>
      )}
      <Kept />
    </section>
  );
}

const NAMES = { cmShift: "Moment shift", cdScale: "Drag", clScale: "Lift" } as const;

function Result({ r, disc }: { r: FitResult; disc: Disc }) {
  const u = units.value;
  const m = (v: number) => show("distance", u, v, 1);
  const { beforeM, afterM } = r.heldBack;
  return (
    <div class="result">
      <h3>
        {r.verdict === "better"
          ? "The fit works better on the held-back throws"
          : r.verdict === "hardly"
            ? "The fit may be better, but it is not clear"
            : "The fit does not beat the current settings"}
      </h3>
      <p>
        {r.verdict === "not"
          ? `On the held-back throws the fitted settings miss by ${m(afterM)}, the current ones by ${m(beforeM)}. Keep the current settings.`
          : `On the held-back throws the mean miss goes from ${m(beforeM)} to ${m(afterM)}.`}
        {r.verdict === "hardly" && " That is small or uneven, so it may be chance."}
        {r.heldBack.count < 10 &&
          ` Only ${r.heldBack.count} throws were held back, so this is a hint, not proof.`}
      </p>
      {r.atEdge.length > 0 && (
        <p class="bad">
          {r.atEdge.map((k) => NAMES[k]).join(" and ")} ended at the edge of what we allow. That often means
          something else is off: another disc, wrong wind, or angles measured in a different way.
        </p>
      )}
      <Wide label="Error before and after the fit">
        <table>
          <caption>Mean distance between the model’s landing point and the real one</caption>
          <thead>
            <tr>
              <th scope="col">Throws</th>
              <th scope="col">Current settings</th>
              <th scope="col">Fitted settings</th>
            </tr>
          </thead>
          <tbody>
            {(
              [
                ["Used for the fit", r.fitted],
                ["Held back", r.heldBack],
              ] as const
            ).map(([name, x]) => (
              <tr key={name}>
                <th scope="row">
                  {name} ({x.count})
                </th>
                <td>{m(x.beforeM)}</td>
                <td>{m(x.afterM)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Wide>
      <Wide label="Settings before and after the fit">
        <table>
          <caption>Settings</caption>
          <thead>
            <tr>
              <th scope="col">Setting</th>
              <th scope="col">Current</th>
              <th scope="col">Fitted</th>
            </tr>
          </thead>
          <tbody>
            {(["cmShift", "cdScale", "clScale"] as const).map((k) => (
              <tr key={k}>
                <th scope="row">{NAMES[k]}</th>
                <td>{k === "cmShift" ? r.before[k] : `× ${r.before[k]}`}</td>
                <td>{k === "cmShift" ? r.adjust[k] : `× ${r.adjust[k]}`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Wide>
      <p>
        {r.liftUsed
          ? "Lift was changed too, because that clearly lowered the error."
          : "Lift was left alone: these throws cannot tell lift from drag."}
      </p>
      {r.verdict !== "not" && <Keep r={r} disc={disc} />}
    </div>
  );
}

/** The fitted disc goes into the list of discs of the simulator, as one more. The disc it is made from stays. */
function Keep({ r, disc }: { r: FitResult; disc: Disc }) {
  const id = ownId(disc, r.adjust);
  const name = shortName(discOf(id));
  const kept = savedDiscs.value.includes(id);
  const [refused, setRefused] = useState(false);
  const fly = () => {
    setDisc(id);
    rewind();
    go("simulator");
  };
  return (
    <div class="row">
      {kept ? (
        <button type="button" class="primary" onClick={fly}>
          Fly {name}
        </button>
      ) : (
        <button type="button" class="primary" onClick={() => setRefused(!saveDisc(id))}>
          Save as “{name}”
        </button>
      )}
      <span role="status">
        {kept &&
          (refused
            ? "It is in the list of discs until you close the page. This browser does not allow saving."
            : "Saved.")}
      </span>
    </div>
  );
}

/** What was saved before, and a way to take it out again. */
function Kept() {
  if (savedDiscs.value.length === 0) return null;
  return (
    <ul class="kept-discs">
      {savedDiscs.value.map((id) => (
        <li key={id}>
          <b>{shortName(discOf(id))}</b> is in the list of discs.
          <button type="button" onClick={() => forgetDisc(id)}>
            Remove {shortName(discOf(id))}
          </button>
        </li>
      ))}
    </ul>
  );
}
