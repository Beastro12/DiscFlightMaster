/** Reads CSV exports whose layout is not known in advance. Pure text work: no DOM, no physics. */

export type Delimiter = "," | ";" | "\t";
export type SpeedUnit = "mph" | "km/h" | "m/s" | "ft/s";
export type NumberKind = "speed" | "spin" | "angle" | "distance";

export interface CsvTable {
  delimiter: Delimiter;
  headers: string[];
  rows: string[][];
  /** plain sentences about anything unusual */
  problems: string[];
}

/** Column index of each value, or null when the file does not have it. */
export interface Columns {
  label: number | null;
  disc: number | null;
  speedMs: number | null;
  spinRpm: number | null;
  launchDeg: number | null;
  noseDeg: number | null;
  hyzerDeg: number | null;
  wobbleDeg: number | null;
  throwType: number | null;
  hand: number | null;
}
export type ColumnKey = keyof Columns;

export const MAX_BYTES = 5_000_000;

/**
 * Column names of the file this app saves. Wind, temperature, slope and the measured landing are read only under
 * exactly these names: a distance in any other file may be a calculated one.
 */
export const OWN_HEADERS = {
  label: "Label",
  disc: "Disc",
  throwType: "Throw type",
  hand: "Hand",
  speedMs: "Speed (km/h)",
  spinRpm: "Spin (rpm)",
  launchDeg: "Launch angle (°)",
  noseDeg: "Nose angle (°)",
  hyzerDeg: "Hyzer angle (°)",
  wobbleDeg: "Wobble (°)",
  windMs: "Wind speed (km/h)",
  windFromDeg: "Wind from (°)",
  temperatureC: "Temperature (°C)",
  uphillPct: "Slope ahead (%)",
  distanceM: "Measured distance (m)",
  sideM: "Measured side left (m)",
  airS: "Measured time in the air (s)",
} as const;

// A spreadsheet runs a cell that starts like this as a formula. The apostrophe stops it and is taken off on reading.
export const guardCell = (text: string): string => (/^'*[=+\-@\t]/.test(text) ? `'${text}` : text);
export const unguardCell = (text: string): string => (/^'+[=+\-@\t]/.test(text) ? text.slice(1) : text);

/** Bytes to text: UTF-8, UTF-16 with a byte order mark, or the old Windows encoding that Excel still writes. */
export function decodeBytes(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

function split(text: string, delimiter: string): { records: string[][]; openQuote: boolean } {
  const records: string[][] = [];
  let record: string[] = [];
  let cell = "";
  let quoted = false;
  let started = false;
  const endCell = () => {
    record.push(cell.trim());
    cell = "";
    started = false;
  };
  const endRecord = () => {
    endCell();
    records.push(record);
    record = [];
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = false;
    } else if (c === '"' && !started) {
      quoted = true;
      started = true;
      cell = "";
    } else if (c === delimiter) endCell();
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      endRecord();
    } else {
      if (c !== " ") started = true;
      cell += c;
    }
  }
  if (cell !== "" || record.length > 0 || started) endRecord();
  return { records, openQuote: quoted };
}

const filled = (r: string[]) => r.some((c) => c !== "");

/** The separator that cuts the first lines into the most even rows. */
function findDelimiter(text: string): Delimiter | null {
  const head = text.slice(0, 20_000);
  let best: Delimiter | null = null;
  let bestScore = 0;
  for (const d of [",", ";", "\t"] as const) {
    const counts = split(head, d)
      .records.filter(filled)
      .slice(0, 25)
      .map((r) => r.length - 1);
    for (const n of new Set(counts)) {
      if (n === 0) continue;
      const score = (counts.filter((c) => c === n).length / counts.length) * 1000 + n;
      if (score > bestScore) {
        best = d;
        bestScore = score;
      }
    }
  }
  return best;
}

/** Turns CSV text into a table, or says in words why it cannot. */
export function parseCsv(input: string): CsvTable | { error: string } {
  let text = input.replace(/^\ufeff/, "");
  if (text.trim() === "") return { error: "This file is empty." };
  if (text.startsWith("PK\u0003\u0004"))
    return { error: "This is a spreadsheet file, not a CSV. Open it and save it as CSV first." };
  if (text.includes("\u0000"))
    return { error: "This is not a text file. Export the throws as CSV and try again." };

  let delimiter: Delimiter | null = null;
  const hint = /^"?sep=([,;\t])"?\r?\n/i.exec(text);
  if (hint) {
    delimiter = hint[1] as Delimiter;
    text = text.slice(hint[0].length);
  }
  delimiter ??= findDelimiter(text);
  if (!delimiter)
    return {
      error: "No columns were found. The file needs commas, semicolons or tabs between the values.",
    };

  const { records, openQuote } = split(text, delimiter);
  const problems: string[] = [];
  if (openQuote) problems.push("A quotation mark is never closed, so rows near the end may be wrong.");
  const lines = records.filter(filled);

  // the header is the early line that names the most columns we know
  let headerAt = 0;
  let known = 0;
  lines.slice(0, 10).forEach((r, i) => {
    const n = Object.values(guessColumns(r)).filter((v) => v !== null).length;
    if (n > known) {
      known = n;
      headerAt = i;
    }
  });
  const hasHeader = known > 0 || lines[0]!.every((c) => parseNumber(c, true) === null);
  const width = lines.reduce((m, r) => Math.max(m, r.length), 0);
  const names = hasHeader ? lines[headerAt]! : [];
  const headers = Array.from({ length: width }, (_, i) => names[i] || `Column ${i + 1}`);
  let body = hasHeader ? lines.slice(headerAt + 1) : lines;
  if (!hasHeader) problems.push("The file has no column names, so choose each column yourself.");
  if (hasHeader && headerAt > 0)
    problems.push(
      `${headerAt === 1 ? "One line above the column names was" : `${headerAt} lines above the column names were`} skipped.`,
    );

  // some exports put the units on a line of their own under the names
  const first = body[0];
  if (hasHeader && first?.some(isUnit) && first.every((c) => c === "" || isUnit(c))) {
    first.forEach((unit, i) => {
      if (unit) headers[i] = `${headers[i]} (${unit.replace(/[[\]()]/g, "")})`;
    });
    body = body.slice(1);
  }
  if (body.length === 0) return { error: "The file has column names but no throws below them." };
  const uneven = body.filter((r) => r.length !== (names.length || width)).length;
  if (uneven > 0)
    problems.push(
      `${uneven === 1 ? "One row has" : `${uneven} rows have`} a different number of values than the column names. Check ${uneven === 1 ? "it" : "them"}.`,
    );
  return { delimiter, headers, rows: body, problems };
}

const isUnit = (cell: string) =>
  /^[[(]?\s*(mph|mi\/h|km\/h|kmh|kph|m\/s|ft\/s|fps|rpm|rps|rad\/s|°|deg|degrees?|rad|m|ft|s|sec)\s*[\])]?$/i.test(
    cell,
  );

/** "releaseSpeed_mph" and "Release Speed (mph)" both become "release speed mph". */
const plain = (header: string) =>
  header
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .replace(/[_\-()[\]{}.,:]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** For each value: what the name must hold, what rules it out, and what makes it a better match. */
const NAMES: [ColumnKey, RegExp, RegExp | null, RegExp | null][] = [
  // before the label, which would take "Disc name"
  ["disc", /^(disc|mold|mould)( name)?$/, null, null],
  ["wobbleDeg", /wobble|off axis|flutter/, null, null],
  ["speedMs", /speed|velocity|velo\b/, /wind|spin|land|rotation|rating|number/, /release|throw|initial/],
  ["spinRpm", /spin|\brpm\b|rotation|revs/, /loss|decay|direction|axis/, /rate|rpm|speed/],
  ["launchDeg", /launch|loft|flight path angle/, /speed|height|direction|time|date|spin/, /angle/],
  ["noseDeg", /nose|angle of attack/, null, /angle/],
  ["hyzerDeg", /hyzer|\bbank\b|\broll\b/, /distance/, /angle/],
  ["throwType", /(throw|shot) type|\bstyle\b|backhand|forehand|^type$|bh fh/, null, null],
  ["hand", /\bhand\b|handed/, null, null],
  ["label", /label|name|\bid\b|^#$|^no$|time|date|number|^throw( no)?$|note/, /flight|hang/, /name|label/],
];

/** A first guess from the column names. The user can always change it. */
export function guessColumns(headers: string[]): Columns {
  const out: Columns = {
    label: null,
    disc: null,
    speedMs: null,
    spinRpm: null,
    launchDeg: null,
    noseDeg: null,
    hyzerDeg: null,
    wobbleDeg: null,
    throwType: null,
    hand: null,
  };
  const names = headers.map(plain);
  const taken = new Set<number>();
  for (const [key, need, not, better] of NAMES) {
    let score = 0;
    names.forEach((name, i) => {
      if (taken.has(i) || !need.test(name) || not?.test(name)) return;
      const s = better?.test(name) ? 2 : 1;
      if (s > score) {
        score = s;
        out[key] = i;
      }
    });
    if (out[key] !== null) taken.add(out[key]);
  }
  return out;
}

/** Names of columns that look like a distance. They are only mentioned, never used. */
export const distanceHeaders = (headers: string[]): string[] =>
  headers.filter((h) => /distance|carry|\btotal\b/.test(plain(h)));

/** True when the column counts anhyzer as positive, going by its name. */
export const countsAnhyzer = (header: string): boolean =>
  /\ban(ti)? ?hyzer/.test(plain(header)) &&
  !/(^| )hyzer/.test(plain(header).replace(/\ban(ti)? ?hyzer/g, ""));

export interface Parsed {
  value: number;
  /** what follows the number, lower case, "" when nothing does */
  unit: string;
}

/**
 * Reads "60 mph", "1,100", "26,8", "−3.5°". Returns null when it is not one clear number.
 * decimalComma decides the one unclear case: is "1,100" one thousand one hundred, or one point one?
 */
export function parseNumber(text: string, decimalComma: boolean): Parsed | null {
  const s = text
    .replace(/[\u00a0\u2009\u202f]/g, " ")
    .replace(/[\u2212\u2013]/g, "-")
    .trim();
  const m = /^([+-]?) ?(\d{1,3}(?: \d{3})+(?:[.,]\d+)?|\d[\d.,]*|[.,]\d+)(e[+-]?\d+)?(.*)$/i.exec(s);
  if (!m) return null;
  let body = m[2]!.replace(/ /g, "");
  const commas = body.split(",").length - 1;
  const dots = body.split(".").length - 1;
  const grouped = (sep: string) => new RegExp(`^\\d{1,3}(\\${sep}\\d{3})+$`);
  if (commas && dots) {
    const decimal = body.lastIndexOf(",") > body.lastIndexOf(".") ? "," : ".";
    const group = decimal === "," ? "." : ",";
    const [whole, part, extra] = body.split(decimal);
    if (extra !== undefined || !grouped(group).test(whole!)) return null;
    body = `${whole!.replaceAll(group, "")}.${part}`;
  } else if (commas > 1 || dots > 1) {
    const sep = commas ? "," : ".";
    if (!grouped(sep).test(body)) return null;
    body = body.replaceAll(sep, "");
  } else if (commas) {
    const thousands = !decimalComma && grouped(",").test(body) && !body.startsWith("0");
    body = body.replace(",", thousands ? "" : ".");
  }
  const value = Number(`${m[1]}${body}${m[3] ?? ""}`);
  return Number.isFinite(value) ? { value, unit: m[4]!.trim().toLowerCase() } : null;
}

const SPEED: Record<SpeedUnit, number> = { mph: 0.44704, "km/h": 1 / 3.6, "m/s": 1, "ft/s": 0.3048 };
const RAD_S = 60 / (2 * Math.PI);

/** SI value per unit, going by a unit written in a cell or a column name. */
function factor(kind: NumberKind, unit: string): number | null {
  const u = unit.replace(/\s+/g, "").replace(/\.$/, "");
  switch (kind) {
    case "speed":
      if (/^(mph|mi\/h|mih|milesperhour)$/.test(u)) return SPEED.mph;
      if (/^(km\/h|kmh|kph|kmph)$/.test(u)) return SPEED["km/h"];
      if (/^(m\/s|ms|mps)$/.test(u)) return SPEED["m/s"];
      if (/^(ft\/s|fts|fps)$/.test(u)) return SPEED["ft/s"];
      return null;
    case "spin":
      if (/^(rpm|r\/min|rev\/min)$/.test(u)) return 1;
      if (/^(rps|rev\/s|r\/s|hz)$/.test(u)) return 60;
      if (/^(rad\/s|rads)$/.test(u)) return RAD_S;
      return null;
    case "angle":
      if (/^(°|º|deg|degrees?)$/.test(u)) return 1;
      if (/^(rad|radians?)$/.test(u)) return 180 / Math.PI;
      return null;
    case "distance":
      if (/^(m|met(er|re)s?)$/.test(u)) return 1;
      if (/^(ft|feet|foot|')$/.test(u)) return 0.3048;
      if (/^(yd|yds|yards?)$/.test(u)) return 0.9144;
      return null;
  }
}

/** The unit written in a column name such as "Speed (km/h)", as a factor to SI, or null. */
export function headerFactor(kind: NumberKind, header: string): number | null {
  const words = plain(header).split(" ");
  // the last words are the likeliest place, and "km / h" may be spread over three
  for (let n = 1; n <= 3; n++)
    for (let i = words.length - n; i > 0; i--) {
      const f = factor(kind, words.slice(i, i + n).join(""));
      if (f !== null) return f;
    }
  return kind === "spin" ? factor(kind, words[0]!) : null;
}

const same = (f: number): SpeedUnit | null =>
  (Object.keys(SPEED) as SpeedUnit[]).find((u) => Math.abs(SPEED[u] - f) < 1e-9) ?? null;

/** The speed unit, when the column name or its cells say so. Null means: ask. */
export function findSpeedUnit(header: string, cells: string[]): SpeedUnit | null {
  const h = headerFactor("speed", header);
  if (h !== null) return same(h);
  for (const c of cells) {
    const n = parseNumber(c, true);
    const f = n?.unit ? factor("speed", n.unit) : null;
    if (f !== null) return same(f);
  }
  return null;
}
export const speedFactor = (unit: SpeedUnit): number => SPEED[unit];

/**
 * One cell to SI. A unit in the cell wins over the default. Angles may carry a word: "3° down", "5 anhyzer".
 * Null when the cell is not a clear number or its unit is unknown. Nothing is guessed.
 */
export function readQuantity(
  text: string,
  kind: NumberKind,
  defaultFactor: number,
  decimalComma: boolean,
): number | null {
  const n = parseNumber(text, decimalComma);
  if (!n) return null;
  let unit = n.unit;
  let sign = 1;
  if (kind === "angle") {
    const word = /\s*(up|down|hyzer|anhyzer|anny)$/.exec(unit);
    if (word) {
      if (n.value < 0) return null; // "-3 down" can mean two things
      if (word[1] === "down" || word[1]!.startsWith("an")) sign = -1;
      unit = unit.slice(0, word.index);
    }
  }
  const f = unit === "" ? defaultFactor : factor(kind, unit);
  return f === null ? null : sign * n.value * f;
}
