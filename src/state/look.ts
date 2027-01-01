import { effect, signal } from "@preact/signals";
import { readText, writeText } from "./saved";

/** What the field shows besides the disc, and where the visitor's own camera was left. Kept between visits. */

export const LINES = ["off", "trail", "whole"] as const;
/** Off, the part behind the disc, or the whole path also during the flight. */
export type Lines = (typeof LINES)[number];
export const lines = signal<Lines>("trail");
/** thick with a dark edge, or thin and pale */
export const clearLines = signal(true);
/** the path straight below the disc, on the grass */
export const groundLines = signal(false);
/** the dashed flight that the selected throw started as */
export const startLine = signal(true);

/** the chosen throw also shows its disc at every half second, with its true tilt */
export const frozen = signal(false);

/** everything but the field and the bar is out of sight */
export const bare = signal(false);

/**
 * What a button or a key asks of the camera, until the field has done it: every throw in the picture, a step nearer or
 * farther, keep this place, go back to the kept one.
 */
export const asked = signal<"fit" | "nearer" | "farther" | "keep" | "mine" | null>(null);

type Spot = [number, number, number];
/** A camera the visitor wants to come back to: where it stands, and what it looks at. */
export interface Viewpoint {
  eye: Spot;
  at: Spot;
}
export const myPlace = signal<Viewpoint | null>(null);

const PLACE_KEY = "discflightmaster.viewpoint";
const isSpot = (v: unknown): v is Spot =>
  Array.isArray(v) && v.length === 3 && v.every((n) => Number.isFinite(n) && Math.abs(n) < 2000);
/** null for anything that is not a viewpoint: it may have been written by another version. */
export function readViewpoint(text: string | null): Viewpoint | null {
  try {
    const raw = JSON.parse(text ?? "null") as Partial<Viewpoint> | null;
    return raw && isSpot(raw.eye) && isSpot(raw.at) ? { eye: raw.eye, at: raw.at } : null;
  } catch {
    return null;
  }
}

/** Reads what was chosen before, and writes down every change. */
export function rememberLook(): void {
  const was = readText("discflightmaster.lines");
  lines.value = LINES.find((l) => l === was) ?? "trail";
  effect(() => void writeText("discflightmaster.lines", lines.value));
  for (const [key, on] of [
    ["clear", clearLines],
    ["ground", groundLines],
    ["start", startLine],
    ["frozen", frozen],
  ] as const) {
    const name = `discflightmaster.lines.${key}`;
    const text = readText(name);
    if (text) on.value = text === "on";
    effect(() => void writeText(name, on.value ? "on" : "off"));
  }
  myPlace.value = readViewpoint(readText(PLACE_KEY));
  effect(() => {
    if (myPlace.value) writeText(PLACE_KEY, JSON.stringify(myPlace.value));
  });
}
