import type { Disc, Sample, SimOptions } from "../../physics";
import { simulate } from "../../physics";
import file from "./wraith-throws.json";

export type PublishedThrow = (typeof file.throws)[number];
export const PUBLISHED = file;

export interface PublishedResult {
  /** model path in the measurement frame: x along the measuring direction, y left */
  path: { t: number; x: number; y: number }[];
  modelM: number;
  measuredM: number;
  modelEnd: [number, number];
  measuredEnd: [number, number];
  /** root mean square position difference over the shared time, m */
  rmsM: number;
}

/** Flies one of the published throws with the given disc and compares it with the measured track. */
export function flyPublishedThrow(disc: Disc, p: PublishedThrow): PublishedResult {
  const f = simulate(
    {
      speedMs: p.speedMs,
      spinRpm: (p.spinRadS * 60) / (2 * Math.PI),
      launchDeg: p.launchDeg,
      noseDeg: p.noseDeg,
      hyzerDeg: p.hyzerDeg,
      wobbleDeg: 0,
      throwType: "backhand",
      hand: "right",
      heightM: file.releaseHeightM,
    },
    disc,
    // tailwind along the measuring direction; the throw itself points yawDeg away from it
    { windMs: file.tailwindMs, windFromDeg: 180 + p.yawDeg, elevationM: 0, temperatureC: 15 },
    { skip: false, windProfile: file.windProfile as SimOptions["windProfile"] },
  );
  const a = (p.yawDeg * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const path = f.samples.map((q: Sample) => ({ t: q.t, x: q.x * c - q.y * s, y: q.x * s + q.y * c }));
  const last = path[path.length - 1]!;
  const n = p.t.length - 1;
  const measuredEnd: [number, number] = [p.x[n]!, p.y[n]!];

  let sum = 0;
  let count = 0;
  let j = 0;
  for (let i = 0; i < p.t.length; i++) {
    const t = p.t[i]!;
    if (t > last.t) break;
    while (path[j + 1]!.t < t) j++;
    const u = path[j]!;
    const v = path[j + 1]!;
    const k = (t - u.t) / (v.t - u.t);
    sum += (u.x + k * (v.x - u.x) - p.x[i]!) ** 2 + (u.y + k * (v.y - u.y) - p.y[i]!) ** 2;
    count++;
  }
  return {
    path,
    modelM: Math.hypot(last.x, last.y),
    measuredM: Math.hypot(measuredEnd[0] - p.x[0]!, measuredEnd[1] - p.y[0]!),
    modelEnd: [last.x, last.y],
    measuredEnd,
    rmsM: Math.sqrt(sum / count),
  };
}
