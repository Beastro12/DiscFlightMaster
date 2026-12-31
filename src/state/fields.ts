import type { AirInput, ThrowInput } from "../physics";
import type { Kind } from "./units";

/** Allowed range of every number a user can set. SI units. Used by the controls, the URL reader and storage. */
export interface Field {
  key: string;
  label: string;
  hint: string;
  kind: Kind;
  min: number;
  max: number;
  /** slider step in the shown unit */
  step: number;
  digits: number;
}

export const THROW_FIELDS = [
  {
    key: "speedMs",
    label: "Speed",
    hint: "Disc speed at release",
    kind: "speed",
    min: 5,
    max: 42,
    step: 1,
    digits: 0,
  },
  {
    key: "spinRpm",
    label: "Spin",
    hint: "How fast the disc rotates",
    kind: "spin",
    min: 100,
    max: 2500,
    step: 10,
    digits: 0,
  },
  {
    key: "launchDeg",
    label: "Launch",
    hint: "Flight path above the horizon",
    kind: "angle",
    min: -10,
    max: 45,
    step: 0.5,
    digits: 1,
  },
  {
    key: "noseDeg",
    label: "Nose",
    hint: "Disc tilt against the flight path. Nose up is positive",
    kind: "angle",
    min: -15,
    max: 20,
    step: 0.5,
    digits: 1,
  },
  {
    key: "hyzerDeg",
    label: "Hyzer",
    hint: "Outer edge down is positive. Negative is anhyzer",
    kind: "angle",
    min: -60,
    max: 80,
    step: 1,
    digits: 0,
  },
  {
    key: "wobbleDeg",
    label: "Wobble",
    hint: "Size of the wobble at release",
    kind: "angle",
    min: 0,
    max: 12,
    step: 0.1,
    digits: 1,
  },
  {
    key: "heightM",
    label: "Release height",
    hint: "Height of the disc at release",
    kind: "height",
    min: 0.2,
    max: 3,
    step: 0.1,
    digits: 1,
  },
] as const satisfies readonly Field[];

export const AIR_FIELDS = [
  {
    key: "windMs",
    label: "Wind speed",
    hint: "At 2 m. Weaker near the ground, stronger above",
    kind: "speed",
    min: 0,
    max: 20,
    step: 1,
    digits: 0,
  },
  {
    key: "windFromDeg",
    label: "Wind from",
    hint: "0° headwind, 90° from the right, 180° tailwind, 270° from the left",
    kind: "angle",
    min: 0,
    max: 359,
    step: 5,
    digits: 0,
  },
  {
    key: "elevationM",
    label: "Elevation",
    hint: "Higher ground has thinner air",
    kind: "height",
    min: -400,
    max: 4500,
    step: 50,
    digits: 0,
  },
  {
    key: "temperatureC",
    label: "Temperature",
    hint: "Warm air is thinner",
    kind: "temperature",
    min: -30,
    max: 50,
    step: 1,
    digits: 0,
  },
] as const satisfies readonly Field[];

export type ThrowKey = (typeof THROW_FIELDS)[number]["key"];
export type AirKey = (typeof AIR_FIELDS)[number]["key"];

export const clampTo = (f: Field, v: number): number => Math.min(f.max, Math.max(f.min, v));

/** 60 mph, flat release, nose in line with the flight path. See docs/PHYSICS.md. */
export const DEFAULT_THROW: ThrowInput = {
  speedMs: 26.8224,
  spinRpm: 1100,
  launchDeg: 9,
  noseDeg: 0,
  hyzerDeg: 0,
  wobbleDeg: 0,
  throwType: "backhand",
  hand: "right",
  heightM: 1,
};
export const DEFAULT_AIR: AirInput = { windMs: 0, windFromDeg: 0, elevationM: 0, temperatureC: 15 };

/** What a wobble angle means to a player. Scale given by the project owner (P). */
export function wobbleReading(deg: number): string {
  if (deg < 2) return "Elite";
  if (deg <= 3) return "Great";
  if (deg < 5) return "Good to decent";
  if (deg < 10) return "Bad";
  return "Really bad";
}
