import type { FlightSummary } from "../physics";
import { quantity, type Units } from "./units";

/** What changed between two flights, in words: "+9 m, 4 m further left, 0.3 s longer". */
export function difference(from: FlightSummary, to: FlightSummary, units: Units): string {
  const q = quantity("distance", units);
  const parts: string[] = [];
  /** size of the change as shown, or null when it rounds to nothing */
  const size = (d: number, digits: number) => {
    const text = Math.abs(d).toFixed(digits);
    return Number(text) === 0 ? null : text;
  };
  const far = to.carryM - from.carryM;
  const carry = size(q.toShown(far), 0);
  if (carry) parts.push(`${far > 0 ? "+" : "\u2212"}${carry}\u00a0${q.unit}`);
  const side = to.landingY - from.landingY;
  const across = size(q.toShown(side), 0);
  if (across) parts.push(`${across}\u00a0${q.unit} further ${side > 0 ? "left" : "right"}`);
  const later = to.airTimeS - from.airTimeS;
  const time = size(later, 1);
  if (time) parts.push(`${time}\u00a0s ${later > 0 ? "longer" : "shorter"}`);
  return parts.length ? parts.join(", ") : `Lands on the same spot, within 1\u00a0${q.unit}`;
}
