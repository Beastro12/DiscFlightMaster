import type { Flight, Sample } from "../physics";

/** Index of the last sample at or before t. */
export function indexAt(flight: Flight, t: number): number {
  const s = flight.samples;
  let lo = 0;
  let hi = s.length - 1;
  if (t >= s[hi]!.t) return hi;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (s[mid]!.t <= t) lo = mid;
    else hi = mid;
  }
  return lo;
}

/** The disc at any moment, blended between the two nearest samples. Holds still before release and after rest. */
export function sampleAt(flight: Flight, t: number): Sample {
  const s = flight.samples;
  const i = indexAt(flight, t);
  const a = s[i]!;
  const b = s[i + 1];
  if (!b || t <= a.t || b.t === a.t) return a;
  const f = (t - a.t) / (b.t - a.t);
  const out = { ...a };
  for (const k of Object.keys(a) as (keyof Sample)[]) out[k] = a[k] + f * (b[k] - a[k]);
  return out;
}
