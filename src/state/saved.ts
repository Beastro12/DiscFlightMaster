import { type Signal, signal } from "@preact/signals";

/**
 * What this browser keeps. All of it goes through here, because the page can be open twice: a friend's link often opens
 * a second tab. Each tab used to write what it knew, so the older one wiped what the newer one had saved.
 */
type Area = () => Storage;
const everywhere: Area = () => localStorage;
/** only this tab, until it is closed */
export const thisTab: Area = () => sessionStorage;

export function readText(key: string, area: Area = everywhere): string | null {
  try {
    return area().getItem(key);
  } catch {
    return null; // private mode or blocked: the app works, it just does not remember
  }
}
/** Returns false when the browser refused. Null removes. */
export function writeText(key: string, text: string | null, area: Area = everywhere): boolean {
  try {
    if (text === null) area().removeItem(key);
    else area().setItem(key, text);
    return true;
  } catch {
    return false;
  }
}

/**
 * Calls `look` whenever another tab may have written something and this one is seen. A tab in the background looks once
 * it comes to the front: phones put it to sleep, and then the browser's own message about a change gets lost.
 */
export function whenOthersWrite(look: () => void): void {
  if (typeof addEventListener !== "function" || typeof document === "undefined") return;
  const seen = () => {
    if (!document.hidden) look();
  };
  for (const event of ["storage", "focus", "pageshow"]) addEventListener(event, seen);
  document.addEventListener("visibilitychange", seen);
}

export interface Kept<T> {
  value: Signal<T>;
  /** Changes what is stored now, which may be newer than what this tab knew. False when the browser refused. */
  change(next: (now: T) => T): boolean;
}
export function kept<T>(
  key: string,
  read: (text: string | null) => T,
  write: (value: T) => string | null,
): Kept<T> {
  let known = readText(key);
  /** the browser refused the last change, so this tab knows more than the storage */
  let ahead = false;
  const value = signal(read(known));
  const look = () => {
    const text = readText(key);
    if (ahead || text === known) return;
    known = text;
    value.value = read(text);
  };
  whenOthersWrite(look);
  return {
    value,
    change(next) {
      look();
      value.value = next(value.peek());
      const text = write(value.peek());
      ahead = !writeText(key, text);
      if (!ahead) known = text;
      return !ahead;
    },
  };
}
