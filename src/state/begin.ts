import type { ThrowInput } from "../physics";
import { sanitise } from "./codec";
import { kept } from "./saved";

/**
 * "Start with this throw": the disc and the release this browser starts with, in place of the standard ones. It never
 * leaves the browser, only in a link or a file that its owner makes.
 */
export interface Begin {
  discId: string;
  throw: ThrowInput;
}
const KEY = "discflightmaster.start.v1";
export function readBegin(text: string | null): Begin | null {
  try {
    const raw = JSON.parse(text ?? "null") as { throw?: unknown } | null;
    if (typeof raw?.throw !== "object" || raw.throw === null) return null;
    const { discId, throw: t } = sanitise(raw, 0, []);
    return { discId, throw: t };
  } catch {
    return null;
  }
}
const { value, change } = kept(KEY, readBegin, (b) => (b ? JSON.stringify(b) : null));
export const begin = value;
export const setBegin = (to: Begin | null): boolean => change(() => to);
export const isBegin = (e: Begin): boolean => {
  const is = ({ discId, throw: t }: Begin) => JSON.stringify([discId, Object.entries(t).sort()]);
  return value.value !== null && is(value.value) === is(e);
};
