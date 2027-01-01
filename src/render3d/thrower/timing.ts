import type { ThrowInput } from "../../physics";

/** Seconds from the first step to the release. From a stand for a soft throw. */
export const RUN_UP = 1.72;
const STAND = 1.1;
/** below this speed there is no run-up, m/s */
export const SOFT = 60 / 3.6;
/** Beyond these heights nobody throws like this, and no thrower is drawn, metres. */
const REACH = { low: 0.4, high: 2 } as const;

/** How long before the release he starts to move, seconds. */
export const leadOf = ({ speedMs }: Pick<ThrowInput, "speedMs">): number => (speedMs < SOFT ? STAND : RUN_UP);
/** A roller or an overhead throw looks quite different, so nobody is drawn for it. */
export const canThrow = ({ heightM, hyzerDeg }: ThrowInput): boolean =>
  heightM >= REACH.low && heightM <= REACH.high && Math.abs(hyzerDeg) <= 50;
