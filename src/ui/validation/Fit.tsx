import { useEffect, useRef, useState } from "preact/hooks";
import { destroyer } from "../../data/discs";
import { adjustJson, type FitResult, fitSteps, MIN_FOR_FIT, split } from "../../data/validation/fieldThrows";
import { units } from "../../state/store";
import { show } from "../../state/units";
import { Wide } from "./bits";
import { forFit } from "./fieldStore";

/** ms of work before the page gets a turn */
const SLICE = 14;

export function Fit() {
  const throws = forFit.value;
  const input = JSON.stringify(throws);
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
    const steps = fitSteps(throws, destroyer);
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
        With {MIN_FOR_FIT} or more measured throws, the model can be tuned to them. Every third throw is held
        back. The fit never sees those, so they are a check. They cannot reveal an error that all your throws
        share, such as unnoticed wind: throw on two days or more.
      </p>
      {n < MIN_FOR_FIT ? (
        <p class="box">
          You have {n} of the {MIN_FOR_FIT} throws needed. A throw counts when it has a measured distance and
          no value to correct.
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
            {now?.result && <Result r={now.result} />}
          </div>
        </>
      )}
    </section>
  );
}

const NAMES = { cmShift: "Moment shift", cdScale: "Drag", clScale: "Lift" } as const;

function Result({ r }: { r: FitResult }) {
  const [copied, setCopied] = useState<string | null>(null);
  const u = units.value;
  const m = (v: number) => show("distance", u, v, 1);
  const json = adjustJson(r);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(json);
      setCopied("Copied.");
    } catch {
      setCopied("The browser did not allow copying. Select the text and copy it yourself.");
    }
  };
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
          : "Lift was left alone: these throws cannot tell lift from drag."}{" "}
        The disc in the simulator stays as it is. To use these numbers, put them in its file,
        src/data/discs/destroyer.json.
      </p>
      <pre>{json}</pre>
      <div class="row">
        <button type="button" onClick={copy}>
          Copy
        </button>
        <span role="status">{copied}</span>
      </div>
    </div>
  );
}
