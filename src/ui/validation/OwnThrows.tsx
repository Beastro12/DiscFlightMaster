import { useEffect, useRef, useState } from "preact/hooks";
import {
  discName,
  type FieldThrow,
  MAX_DISTANCE,
  MAX_THROWS,
  problemsOf,
  summarise,
  toLaunch,
  windField,
} from "../../data/validation/fieldThrows";
import { toOwnCsv } from "../../data/validation/ownFile";
import { cleanName, MAX_FLIGHTS } from "../../state/codec";
import { addFlight, rewind, units } from "../../state/store";
import { show, showSide, type Units } from "../../state/units";
import { go } from "../Header";
import { NumInput, Pick } from "./bits";
import {
  addThrows,
  type Checked,
  changeThrow,
  checked,
  counted,
  fieldThrows,
  removeAll,
  removeThrow,
  saveFailed,
} from "./fieldStore";
import { ImportCsv } from "./ImportCsv";
import { Scatter } from "./Scatter";
import { blankThrow, ThrowForm } from "./ThrowForm";

type Panel = "import" | "add" | "clear" | null;

export function OwnThrows() {
  const [panel, setPanel] = useState<Panel>(null);
  const [message, setMessage] = useState<string | null>(null);
  const n = fieldThrows.value.length;
  // when a panel closes, keyboard users continue at the buttons that opened it
  const actions = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(false);
  useEffect(() => {
    if (panel === null && wasOpen.current) actions.current?.querySelector("button")?.focus();
    wasOpen.current = panel !== null;
  }, [panel]);
  const full = n >= MAX_THROWS;
  const openPanel = (p: Panel) => {
    setMessage(null);
    setPanel(p);
  };
  const done = (text: string | null) => {
    setMessage(text);
    setPanel(null);
  };
  return (
    <section aria-labelledby="own-h">
      <h2 id="own-h">Check it with your own throws</h2>
      <p>
        Bring release values from a launch monitor or throw tracker. Then type in where each throw really
        landed. The model flies the same release and you see how far off it is.
      </p>
      <ul class="rules">
        <li>
          Measure on the ground, with a tape or laser, to where the disc <b>first</b> touched down. Do not
          count the skip.
        </li>
        <li>Distances from a tracking device are calculated, not measured. They do not count here.</li>
        <li>
          The model flies the disc of each throw, from {show("height", units.value, 1, 1)} up, at sea level.
        </li>
        <li>
          It takes {show("temperature", units.value, 15)} and flat ground. If it was different, say so under
          “Temperature and slope” when you add or edit a throw.
        </li>
        <li>Your throws stay in this browser. Nothing is sent anywhere.</li>
      </ul>
      {saveFailed.value && (
        <p class="bad" role="status">
          This browser does not allow saving. Your throws are gone when you close the page.
        </p>
      )}
      {panel === null && (
        <div class="row" ref={actions}>
          <button
            type="button"
            class={n === 0 ? "primary" : ""}
            disabled={full}
            onClick={() => openPanel("import")}
          >
            Import a CSV file
          </button>
          <button type="button" disabled={full} onClick={() => openPanel("add")}>
            Add a throw by hand
          </button>
          {n > 0 && (
            <button
              type="button"
              onClick={() => {
                download("my-throws.csv", toOwnCsv(fieldThrows.value));
                setMessage("Your throws are saved in my-throws.csv, in your downloads.");
              }}
            >
              Save to a file
            </button>
          )}
          {n > 0 && (
            <button type="button" onClick={() => openPanel("clear")}>
              Remove all
            </button>
          )}
        </div>
      )}
      {full && panel === null && <p>The list is full. It holds {MAX_THROWS} throws.</p>}
      {panel === "import" && <ImportCsv onDone={done} />}
      {panel === "add" && (
        <ThrowForm
          title="Add a throw"
          start={blankThrow(`Throw ${n + 1}`)}
          save="Add throw"
          onCancel={() => setPanel(null)}
          onSave={(t) => {
            addThrows([t]);
            done("Throw added. Now type in where it really landed.");
          }}
        />
      )}
      {panel === "clear" && (
        <ConfirmClear
          count={n}
          onYes={() => {
            removeAll();
            done("All throws were removed.");
          }}
          onNo={() => setPanel(null)}
        />
      )}
      <p class="status" role="status">
        {message}
      </p>
      {n > 0 && (
        <>
          <Errors />
          <h3 id="own-list" tabIndex={-1}>
            Your throws
          </h3>
          <ol class="throws">
            {checked.value.map((c) => (
              <Row key={c.t.id} c={c} />
            ))}
          </ol>
        </>
      )}
    </section>
  );
}

function download(name: string, text: string): void {
  // the byte order mark makes Excel read ° and names with accents right
  const url = URL.createObjectURL(new Blob(["\ufeff", text], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** More than one disc in the list: then every place that shows a throw says which. */
const severalDiscs = () => new Set(fieldThrows.value.map((t) => t.discId)).size > 1;

function ConfirmClear({ count, onYes, onNo }: { count: number; onYes: () => void; onNo: () => void }) {
  const keep = useRef<HTMLButtonElement>(null);
  useEffect(() => keep.current?.focus(), []);
  return (
    <div class="sheet" role="group" aria-labelledby="clear-q">
      <p id="clear-q">
        <b>
          Remove {count === 1 ? "your throw" : `all ${count} throws`} and the distances you typed in? This
          cannot be undone.
        </b>
      </p>
      <div class="row">
        <button type="button" ref={keep} onClick={onNo}>
          Keep them
        </button>
        <button type="button" onClick={onYes}>
          Yes, remove all
        </button>
      </div>
    </div>
  );
}

const farShort = (u: Units, m: number) => {
  const text = show("distance", u, Math.abs(m), 1);
  return Number.parseFloat(text) === 0 ? "No difference" : `${text} too ${m > 0 ? "far" : "short"}`;
};
const leftRight = (u: Units, m: number) => {
  const text = show("distance", u, Math.abs(m), 1);
  return Number.parseFloat(text) === 0 ? "No difference" : `${text} too far ${m > 0 ? "left" : "right"}`;
};

function Errors() {
  const u = units.value;
  const all = checked.value.length;
  const used = counted.value;
  const s = summarise(used);
  const broken = checked.value.filter((c) => c.predicted === null).length;
  const waiting = all - broken - used.length;
  const left = [
    waiting > 0 && `${waiting} without a measured distance`,
    broken > 0 && `${broken} with a value to correct`,
  ].filter(Boolean);
  if (s.count === 0)
    return (
      <p class="box">
        No errors to show yet. Type a measured distance for at least one throw below.
        {broken > 0 && ` ${broken} of ${all} throws cannot be used until a value is corrected.`}
      </p>
    );
  const several = severalDiscs();
  const perDisc = [...new Set(used.map((x) => x.t.discId))].map(
    (id) => `${used.filter((x) => x.t.discId === id).length} ${discName(id)}`,
  );
  return (
    <div class="errors">
      <div>
        <h3>How far off the model is</h3>
        <dl class="tiles">
          <div>
            <dt>Throws counted</dt>
            <dd>{s.count}</dd>
          </div>
          <div>
            <dt>Mean error</dt>
            <dd>{farShort(u, s.meanM)}</dd>
          </div>
          <div>
            <dt>Mean absolute error</dt>
            <dd>{show("distance", u, s.meanAbsM, 1)}</dd>
          </div>
          {s.sideCount > 0 && (
            <>
              <div>
                <dt>Mean side error</dt>
                <dd>{leftRight(u, s.sideMeanM)}</dd>
              </div>
              <div>
                <dt>Mean absolute side error</dt>
                <dd>{show("distance", u, s.sideMeanAbsM, 1)}</dd>
              </div>
            </>
          )}
        </dl>
        <p>
          “Mean error” lets long and short misses cancel out. “Mean absolute error” does not.
          {several && ` Counted together: ${perDisc.join(", ")}.`}
          {s.sideCount > 0 && s.sideCount < s.count && ` ${s.sideCount} throws have a side offset.`}
          {left.length > 0 && ` Not counted: ${left.join(", ")}.`}
          {s.count < 10 && " With fewer than 10 throws, treat these numbers as a hint."}
        </p>
      </div>
      <Scatter
        points={used.map((x) => ({
          id: x.t.id,
          name: several ? `${x.t.label}, ${discName(x.t.discId)}` : x.t.label,
          measured: x.measured.distanceM,
          model: x.predicted.carryM,
        }))}
      />
    </div>
  );
}

const WIND_FROM = [
  ["0", "Headwind"],
  ["45", "Head, from right"],
  ["90", "From right"],
  ["135", "Tail, from right"],
  ["180", "Tailwind"],
  ["225", "Tail, from left"],
  ["270", "From left"],
  ["315", "Head, from left"],
] as const;

function Row({ c: { t, predicted } }: { c: Checked }) {
  const [editing, setEditing] = useState(false);
  const [full, setFull] = useState(false);
  const edit = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(false);
  useEffect(() => {
    if (!editing && wasEditing.current) edit.current?.focus();
    wasEditing.current = editing;
  }, [editing]);
  const u = units.value;
  const problems = problemsOf(t, u);
  const change = (patch: Partial<FieldThrow>) => changeThrow(t.id, patch);

  const openInSimulator = () => {
    const launch = toLaunch(t);
    if (!launch) return;
    if (!addFlight({ name: cleanName(t.label), ...launch })) {
      setFull(true);
      return;
    }
    rewind();
    go("simulator");
    scrollTo(0, 0);
  };

  if (editing)
    return (
      <li>
        <ThrowForm
          title={`Change ${t.label}`}
          start={t}
          save="Save"
          onCancel={() => setEditing(false)}
          onSave={(next) => {
            change(next);
            setEditing(false);
          }}
        />
      </li>
    );

  const r = t.release;
  const v = (kind: "speed" | "spin" | "angle", x: number | null, digits = 0) =>
    x === null ? "?" : show(kind, u, x, digits);
  const kmh = u === "metric" ? 0 : 1;
  return (
    <li class={problems.length ? "broken" : ""}>
      <div class="who">
        <h4>{t.label}</h4>
        <p>
          {severalDiscs() && `${discName(t.discId)}: `}
          {v("speed", r.speedMs, kmh)}, {v("spin", r.spinRpm)}, launch {v("angle", r.launchDeg, 1)}, nose{" "}
          {v("angle", r.noseDeg, 1)}, hyzer {v("angle", r.hyzerDeg, 1)}
          {r.wobbleDeg ? `, wobble ${v("angle", r.wobbleDeg, 1)}` : ""}, {t.hand ?? "?"}-hand{" "}
          {t.throwType ?? "?"}
          {t.temperatureC !== 15 &&
            `, ${t.temperatureC === null ? "?" : show("temperature", u, t.temperatureC)}`}
          {t.uphillPct !== 0 && `, slope ${t.uphillPct === null ? "?" : show("slope", u, t.uphillPct)}`}
        </p>
      </div>
      <fieldset class="landing">
        <legend class="sr">Measured landing and wind of {t.label}</legend>
        <NumInput
          label="Measured distance"
          kind="distance"
          value={t.distanceM}
          min={1}
          max={MAX_DISTANCE}
          digits={1}
          {...(t.distanceM === null && t.unread.distanceM ? { unread: t.unread.distanceM } : {})}
          onChange={(distanceM) => {
            const unread = { ...t.unread };
            delete unread.distanceM;
            change({ distanceM, unread });
          }}
        />
        <Side value={t.sideM} onChange={(sideM) => change({ sideM })} />
        <NumInput
          label="Wind (optional)"
          kind="speed"
          value={t.windMs}
          min={windField.min}
          max={windField.max}
          digits={1}
          empty={0}
          onChange={(windMs) => change({ windMs })}
        />
        <Pick
          label="Wind direction"
          value={String(t.windFromDeg) as (typeof WIND_FROM)[number][0]}
          options={WIND_FROM}
          onChange={(d) => change({ windFromDeg: Number(d) })}
        />
      </fieldset>
      <div class="foot">
        <div class="outcome">
          {problems.length > 0 ? (
            <>
              <p class="bad">
                <b>Not used.</b>
              </p>
              {problems.map((p) => (
                <p key={p} class="bad">
                  {p}
                </p>
              ))}
            </>
          ) : (
            predicted && (
              <>
                <p>
                  Model: <b>{show("distance", u, predicted.carryM, 1)}</b>, {showSide(u, predicted.sideM)}
                </p>
                {t.distanceM === null ? (
                  <p class="hint">Not counted until you type a measured distance.</p>
                ) : (
                  <p>
                    Model error: <b>{farShort(u, predicted.carryM - t.distanceM)}</b>
                    {t.sideM !== null && `, ${leftRight(u, predicted.sideM - t.sideM).toLowerCase()}`}
                    {t.sideM === null && ". No side offset given"}
                  </p>
                )}
              </>
            )
          )}
        </div>
        <div class="row">
          <button type="button" disabled={problems.length > 0} onClick={openInSimulator}>
            Open in simulator<span class="sr">: {t.label}</span>
          </button>
          <button type="button" ref={edit} onClick={() => setEditing(true)}>
            Edit<span class="sr"> {t.label}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              removeThrow(t.id);
              document.getElementById("own-list")?.focus();
            }}
          >
            Remove<span class="sr"> {t.label}</span>
          </button>
          {full && (
            <p class="bad" role="alert">
              The simulator is full. It holds {MAX_FLIGHTS} throws. Remove one there, then try again.
            </p>
          )}
        </div>
      </div>
    </li>
  );
}

/** Side offset as a size and a direction. Stored as one number, left positive. */
function Side({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  const [side, setSide] = useState<"left" | "right">(value !== null && value > 0 ? "left" : "right");
  const sign = side === "left" ? 1 : -1;
  return (
    <>
      <NumInput
        label="Off the line (optional)"
        kind="distance"
        value={value === null ? null : Math.abs(value)}
        min={0}
        max={MAX_DISTANCE}
        digits={1}
        onChange={(v) => onChange(v === null ? null : v * sign + 0)}
      />
      <Pick
        label="Which side"
        value={side}
        options={[
          ["left", "Left"],
          ["right", "Right"],
        ]}
        onChange={(s) => {
          setSide(s);
          if (value !== null) onChange(Math.abs(value) * (s === "left" ? 1 : -1) + 0);
        }}
      />
    </>
  );
}
