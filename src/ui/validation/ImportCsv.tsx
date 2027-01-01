import { useEffect, useRef, useState } from "preact/hooks";
import { DEFAULT_DISC_ID, DISCS } from "../../data/discs";
import {
  type ColumnKey,
  type CsvTable,
  countsAnhyzer,
  decodeBytes,
  distanceHeaders,
  findSpeedUnit,
  guessColumns,
  MAX_BYTES,
  OWN_HEADERS,
  parseCsv,
  type SpeedUnit,
} from "../../data/validation/csv";
import {
  discName,
  type FieldThrow,
  MAX_THROWS,
  type Mapping,
  problemsOf,
  readRow,
} from "../../data/validation/fieldThrows";
import { units } from "../../state/store";
import { show } from "../../state/units";
import { Pick, Wide } from "./bits";
import { addThrows, fieldThrows } from "./fieldStore";

const REQUIRED: [ColumnKey, string, string?][] = [
  ["speedMs", "Speed"],
  ["spinRpm", "Spin"],
  ["launchDeg", "Launch angle", "Flight path above the horizon"],
  ["noseDeg", "Nose angle", "Against the flight path, not the horizon. Nose up is positive"],
  ["hyzerDeg", "Hyzer angle"],
];

const guess = (table: CsvTable): Mapping => {
  const columns = guessColumns(table.headers);
  const s = columns.speedMs;
  return {
    columns,
    discId: DEFAULT_DISC_ID,
    throwType: "backhand",
    hand: "right",
    speedUnit:
      s === null
        ? null
        : findSpeedUnit(
            table.headers[s]!,
            table.rows.map((r) => r[s] ?? ""),
          ),
    anhyzerPositive: columns.hyzerDeg !== null && countsAnhyzer(table.headers[columns.hyzerDeg]!),
  };
};

/** Choose a file, check which column is what, look at the first rows, then add. */
export function ImportCsv({ onDone }: { onDone: (message: string | null) => void }) {
  const [file, setFile] = useState<{ name: string; table: CsvTable; map: Mapping } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus(), [file?.name]);

  const open = async (f: File | undefined) => {
    if (!f) return;
    setFile(null);
    setError(null);
    if (f.size > MAX_BYTES) {
      setError("This file is larger than 5 MB. Export fewer throws.");
      return;
    }
    try {
      const table = parseCsv(decodeBytes(new Uint8Array(await f.arrayBuffer())));
      if ("error" in table) setError(table.error);
      else setFile({ name: f.name, table, map: guess(table) });
    } catch {
      setError("The browser could not open this file.");
    }
  };

  return (
    <div class="sheet">
      <h3 ref={title} tabIndex={-1}>
        {file ? `Check the columns of ${file.name}` : "Import a CSV file"}
      </h3>
      {!file && <p>Use a CSV file exported from your launch monitor or throw tracker.</p>}
      <label class="file">
        {file ? "Choose another file" : "Choose a file"}
        <input
          class="sr"
          type="file"
          accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values"
          onChange={(e) => {
            void open(e.currentTarget.files?.[0]);
            e.currentTarget.value = "";
          }}
        />
      </label>
      {error && (
        <p class="bad" role="alert">
          {error}
        </p>
      )}
      {file ? (
        <Columns
          table={file.table}
          map={file.map}
          onMap={(map) => setFile({ ...file, map })}
          onDone={onDone}
        />
      ) : (
        <button type="button" onClick={() => onDone(null)}>
          Cancel
        </button>
      )}
    </div>
  );
}

interface ColumnsProps {
  table: CsvTable;
  map: Mapping;
  onMap: (m: Mapping) => void;
  onDone: (message: string | null) => void;
}

function Columns({ table, map, onMap, onDone }: ColumnsProps) {
  const u = units.value;
  const room = MAX_THROWS - fieldThrows.value.length;
  const count = Math.min(room, table.rows.length);
  const c = map.columns;

  const names = table.headers.map((h, i): readonly [string, string] => {
    const sample = table.rows.find((r) => r[i])?.[i];
    const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)}…` : s);
    return [String(i), cut(h, 40) + (sample ? `, such as ${cut(sample, 16)}` : "")];
  });
  const setColumn = (key: ColumnKey, v: string) => {
    const at = v === "" ? null : Number(v);
    const next: Mapping = { ...map, columns: { ...c, [key]: at } };
    if (key === "speedMs" && at !== null)
      next.speedUnit =
        findSpeedUnit(
          table.headers[at]!,
          table.rows.map((r) => r[at] ?? ""),
        ) ?? map.speedUnit;
    if (key === "hyzerDeg" && at !== null) next.anhyzerPositive = countsAnhyzer(table.headers[at]!);
    onMap(next);
  };
  const column = (key: ColumnKey) => (c[key] === null ? "" : String(c[key]));

  const missing = REQUIRED.filter(([k]) => c[k] === null).map(([, name]) => name.toLowerCase());
  if (c.speedMs !== null && !map.speedUnit) missing.push("speed unit");
  const ready = missing.length === 0;
  const chosen = REQUIRED.filter(([k]) => c[k] !== null).map(([k]) => c[k]);
  const double = new Set(chosen).size < chosen.length;

  const rows: FieldThrow[] = ready
    ? Array.from({ length: count }, (_, i) => readRow(table, i, map, i + 1))
    : [];
  const flagged = rows.filter((r) => problemsOf(r, u).length > 0).length;
  const distances = distanceHeaders(table.headers).filter((h) => h !== OWN_HEADERS.distanceM);
  const own = (["windMs", "windFromDeg", "temperatureC", "uphillPct", "distanceM", "sideM"] as const).some(
    (k) => table.headers.includes(OWN_HEADERS[k]),
  );
  const lost = rows.filter((r) => r.unread.distanceM || r.unread.sideM).length;

  const add = () => {
    const n = addThrows(rows);
    const parts = [`${n} ${n === 1 ? "throw" : "throws"} added.`];
    if (n < table.rows.length)
      parts.push(`The file has ${table.rows.length}. The list holds ${MAX_THROWS} at most.`);
    if (flagged > 0) parts.push(`${flagged} cannot be used yet. The reason is shown with each.`);
    if (rows.some((r) => r.distanceM === null)) parts.push("Now type in where each one really landed.");
    onDone(parts.join(" "));
  };

  return (
    <>
      <p>
        {table.rows.length} {table.rows.length === 1 ? "row" : "rows"} found. We guessed the columns from
        their names. Please correct what is wrong.
      </p>
      {table.problems.length > 0 && (
        <ul class="bad">
          {table.problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      <div class="fields">
        {REQUIRED.map(([key, name, hint]) => (
          <Pick
            key={key}
            label={name}
            value={column(key)}
            options={[["", "Choose a column"], ...names]}
            invalid={c[key] === null}
            hint={c[key] === null ? "Needed" : hint}
            onChange={(v) => setColumn(key, v)}
          />
        ))}
        <Pick
          label="Disc (optional)"
          value={c.disc === null ? map.discId : String(c.disc)}
          options={[...Object.keys(DISCS).map((id) => [id, `All are ${discName(id)}`] as const), ...names]}
          onChange={(v) =>
            onMap(
              Object.hasOwn(DISCS, v)
                ? { ...map, discId: v, columns: { ...c, disc: null } }
                : { ...map, columns: { ...c, disc: Number(v) } },
            )
          }
        />
        <Pick
          label="Speed unit"
          value={map.speedUnit ?? ""}
          options={[
            ["", "Choose a unit"],
            ["mph", "mph"],
            ["km/h", "km/h"],
            ["m/s", "m/s"],
            ["ft/s", "ft/s"],
          ]}
          invalid={!map.speedUnit}
          hint={map.speedUnit ? "A unit written in a cell counts first" : "Needed"}
          onChange={(v) => onMap({ ...map, speedUnit: (v || null) as SpeedUnit | null })}
        />
        <Pick
          label="Sign of the hyzer angle"
          value={map.anhyzerPositive ? "an" : "hy"}
          options={[
            ["hy", "Hyzer is positive"],
            ["an", "Anhyzer is positive"],
          ]}
          hint="Devices differ. Check with a throw you remember"
          onChange={(v) => onMap({ ...map, anhyzerPositive: v === "an" })}
        />
        <Pick
          label="Wobble (optional)"
          value={column("wobbleDeg")}
          options={[["", "Not in the file"], ...names]}
          hint="Counts as 0° where it is empty"
          onChange={(v) => setColumn("wobbleDeg", v)}
        />
        <Pick
          label="Throw type (optional)"
          value={c.throwType === null ? map.throwType : String(c.throwType)}
          options={[["backhand", "All are backhand"], ["forehand", "All are forehand"], ...names]}
          onChange={(v) =>
            onMap(
              v === "backhand" || v === "forehand"
                ? { ...map, throwType: v, columns: { ...c, throwType: null } }
                : { ...map, columns: { ...c, throwType: Number(v) } },
            )
          }
        />
        <Pick
          label="Hand (optional)"
          value={c.hand === null ? map.hand : String(c.hand)}
          options={[["right", "All right hand"], ["left", "All left hand"], ...names]}
          onChange={(v) =>
            onMap(
              v === "right" || v === "left"
                ? { ...map, hand: v, columns: { ...c, hand: null } }
                : { ...map, columns: { ...c, hand: Number(v) } },
            )
          }
        />
        <Pick
          label="Name (optional)"
          value={column("label")}
          options={[["", "Use the row number"], ...names]}
          hint="Helps you find each throw again"
          onChange={(v) => setColumn("label", v)}
        />
      </div>
      {double && <p class="bad">Two values use the same column. That is probably a mistake.</p>}
      {distances.length > 0 && (
        <p>
          Not imported: {distances.map((d) => `“${d.slice(0, 40)}”`).join(", ")}. A tracking device calculates
          its distances, so they are simulated, not measured.
        </p>
      )}
      {own && (
        <p>
          Also taken: wind, temperature, slope and measured landing, where the file has them under the names
          this page saves them with.
        </p>
      )}
      {lost > 0 && (
        <p class="bad">
          {lost} {lost === 1 ? "row has" : "rows have"} a measured landing that cannot be read. It is left
          empty.
        </p>
      )}
      {ready && rows.length > 0 && (
        <>
          <h4>The first rows as we read them</h4>
          <Wide label="First rows of the file">
            <table>
              <thead>
                <tr>
                  {[
                    "Throw",
                    "Disc",
                    "Speed",
                    "Spin",
                    "Launch",
                    "Nose",
                    "Hyzer",
                    "Wobble",
                    "Type",
                    "Hand",
                  ].map((h) => (
                    <th key={h} scope="col">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, 3).map((r) => {
                  const v = (x: number | null, kind: "speed" | "spin" | "angle", digits: number) =>
                    x === null ? "?" : show(kind, u, x, digits);
                  return (
                    <tr key={r.id}>
                      <th scope="row">{r.label}</th>
                      <td>{r.discId === null ? "?" : discName(r.discId)}</td>
                      <td>{v(r.release.speedMs, "speed", 1)}</td>
                      <td>{v(r.release.spinRpm, "spin", 0)}</td>
                      <td>{v(r.release.launchDeg, "angle", 1)}</td>
                      <td>{v(r.release.noseDeg, "angle", 1)}</td>
                      <td>{v(r.release.hyzerDeg, "angle", 1)}</td>
                      <td>{v(r.release.wobbleDeg, "angle", 1)}</td>
                      <td>{r.throwType ?? "?"}</td>
                      <td>{r.hand ?? "?"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Wide>
          {flagged > 0 && (
            <p class="bad">
              {flagged} of {rows.length} {rows.length === 1 ? "row has" : "rows have"} a value that is
              missing, unreadable or out of range. {flagged === 1 ? "It" : "They"} will be marked in the list.
            </p>
          )}
        </>
      )}
      {!ready && <p class="bad">Still to choose: {missing.join(", ")}.</p>}
      {room < table.rows.length && (
        <p class="bad">
          The list holds {MAX_THROWS} throws.{" "}
          {room > 0 ? `Only the first ${room} rows fit.` : "It is full. Remove some throws first."}
        </p>
      )}
      <div class="row">
        <button type="button" class="primary" disabled={!ready || count === 0} onClick={add}>
          Add {count} {count === 1 ? "throw" : "throws"}
        </button>
        <button type="button" onClick={() => onDone(null)}>
          Cancel
        </button>
      </div>
    </>
  );
}
