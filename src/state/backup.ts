import { readText, writeText } from "./saved";

/**
 * Everything this browser keeps, as one file, and back. iPhones delete what a page has saved after a week without a
 * visit, unless it is on the home screen.
 */
const APP = "DiscFlightMaster";
const PREFIX = "discflightmaster.";

const held = (): string[] => {
  try {
    const all = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i) ?? "");
    return all.filter((key) => key.startsWith(PREFIX));
  } catch {
    return [];
  }
};

export function toFile(day: string): string {
  const data = Object.fromEntries(held().map((key) => [key, readText(key)]));
  return JSON.stringify({ app: APP, saved: day, data }, null, 1);
}

export interface Backup {
  saved: string;
  data: Readonly<Record<string, string>>;
}
/** null when this is not one of our files. Each part is checked again when it is read, as always. */
export function fromFile(text: string): Backup | null {
  try {
    const raw = JSON.parse(text.replace(/^\ufeff/, "")) as { app?: unknown; saved?: unknown; data?: unknown };
    if (raw?.app !== APP || typeof raw.data !== "object" || raw.data === null) return null;
    const data = Object.entries(raw.data).filter(
      (pair): pair is [string, string] => pair[0].startsWith(PREFIX) && typeof pair[1] === "string",
    );
    const saved = typeof raw.saved === "string" && /^\d{4}-\d\d-\d\d$/.test(raw.saved) ? raw.saved : "";
    return data.length ? { saved, data: Object.fromEntries(data) } : null;
  } catch {
    return null;
  }
}

const many = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
/** "3 throws, 16 measured throws, 2 own discs" */
export function inWords(read: (key: string) => string | null | undefined): string {
  const count = (key: string, of: (v: unknown) => unknown = (v) => v): number => {
    try {
      const list = of(JSON.parse(read(PREFIX + key) ?? "null"));
      return Array.isArray(list) ? list.length : 0;
    } catch {
      return 0;
    }
  };
  return [
    many(
      count("v1", (v) => (v as { flights?: unknown } | null)?.flights),
      "throw",
    ),
    many(count("field.v1"), "measured throw"),
    many(count("owndiscs.v1"), "own disc"),
  ].join(", ");
}

/** Puts a file in place of what is here: all of it, or nothing when the browser refuses. */
export function putBack({ data }: Backup): boolean {
  const was = new Map(held().map((key) => [key, readText(key)]));
  const all = new Set([...was.keys(), ...Object.keys(data)]);
  const done = [...all].every((key) => writeText(key, data[key] ?? null));
  if (!done) for (const key of all) writeText(key, was.get(key) ?? null);
  return done;
}
