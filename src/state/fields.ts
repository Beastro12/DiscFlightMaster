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

/** Reference throw for tests and documents: 60 mph, flat, nose in line with the flight path, no wobble. */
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
/** What a visitor sees first: a typical good drive of an experienced player, rounded sensor averages (P). */
export const STARTER_THROW: ThrowInput = {
  ...DEFAULT_THROW,
  speedMs: 100 / 3.6,
  spinRpm: 1300,
  hyzerDeg: 10,
  wobbleDeg: 4.5,
};
/** Forehands spin much slower: 730-790 rpm measured for the same player (P). */
export const TYPICAL_SPIN = { backhand: 1300, forehand: 750 } as const;

export const DEFAULT_AIR: AirInput = { windMs: 0, windFromDeg: 0, elevationM: 0, temperatureC: 15 };

/** What a wobble angle means to a player. Scale given by the project owner (P). */
export function wobbleReading(deg: number): string {
  if (deg < 2) return "Elite";
  if (deg <= 3) return "Great";
  if (deg < 5) return "Good to decent";
  if (deg < 10) return "Bad";
  return "Really bad";
}

/** Backhand and forehand spin are judged separately. From the owner's numbers and coach (P) and Koch 2024 (UNV). */
export function spinReading(rpm: number, type: ThrowInput["throwType"]): string {
  if (type === "forehand")
    return rpm < 700 ? "Low for a forehand" : rpm < 1000 ? "Typical forehand" : "High for a forehand";
  if (rpm < 800) return "Beginner range";
  if (rpm < 1050) return "Fair";
  if (rpm < 1250) return "Good";
  return rpm < 1450 ? "Very good" : "Exceptional";
}

/** Range from a coach (P): about +1 to -6 degrees is solid. */
export function noseReading(deg: number): string {
  if (deg > 3) return "Nose up: climbs, stalls, falls short";
  if (deg > 1) return "Slightly nose up";
  return deg >= -6 ? "Solid range" : "Very nose down";
}
