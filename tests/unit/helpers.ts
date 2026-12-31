import type { AirInput, Disc, SimOptions, ThrowInput } from "../../src/physics";
import { simulate } from "../../src/physics";

export const MPH = 0.44704;
export const FT = 0.3048;

/** Reference throw: 60 mph, flat release, nose in line with the flight path. See docs/PHYSICS.md. */
export const REF: ThrowInput = {
  speedMs: 60 * MPH,
  spinRpm: 1100,
  launchDeg: 9,
  aimDeg: 0,
  noseDeg: 0,
  hyzerDeg: 0,
  wobbleDeg: 0,
  throwType: "backhand",
  hand: "right",
  heightM: 1,
};
export const CALM: AirInput = { windMs: 0, windFromDeg: 0, elevationM: 0, temperatureC: 15 };

export function fly(disc: Disc, t: Partial<ThrowInput> = {}, a: Partial<AirInput> = {}, o: SimOptions = {}) {
  return simulate({ ...REF, ...t }, disc, { ...CALM, ...a }, { skip: false, ...o });
}

/** Same disc without any air forces or torques. */
export function noAero(disc: Disc): Disc {
  const zero = disc.aero.alphaDeg.map(() => 0);
  return {
    ...disc,
    aero: { ...disc.aero, CL: zero, CD: zero, CM: zero },
    adjust: { cmShift: 0, cdScale: 1, clScale: 1 },
    pitchDamping: 0,
    spinDecay: 0,
    spinRoll: 0,
  };
}
