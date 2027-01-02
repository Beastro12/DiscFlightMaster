import type { Disc, Sample, SimOptions } from "../../physics";
import { simulate } from "../../physics";
import file from "./wraith-throws.json";

export type PublishedThrow = (typeof file.throws)[number];
/**
 * The files run on after the landing: the speed drops from about 14 to under 8 m/s between two pictures while the
 * disc touches down and slides. Only the flight counts here, so each track is cut at that moment.
 */
export const PUBLISHED = {
  ...file,
  throws: file.throws.map((p) => {
    const n = p.t.filter((t) => t <= p.touchdownS).length;
    return { ...p, t: p.t.slice(0, n), x: p.x.slice(0, n), y: p.y.slice(0, n) };
  }),
};

export interface PublishedResult {
  /** model path in the measurement frame: x along the measuring direction, y left */
  path: { t: number; x: number; y: number }[];
  modelM: number;
  measuredM: number;
  modelEnd: [number, number];
  measuredEnd: [number, number];
  /** distance between the two landing points, m */
  missM: number;
  /** model flight time minus measured, s */
  lateS: number;
  /** root mean square position difference over the shared time, m */
  rmsM: number;
}

/**
 * Flies one of the published throws with the given disc and compares it with the measured track. The wind they report can
 * be replaced: it is known to 1 m/s.
 */
export function flyPublishedThrow(disc: Disc, p: PublishedThrow, windMs = file.tailwindMs): PublishedResult {
  const f = simulate(
    {
      speedMs: p.speedMs,
      spinRpm: (p.spinRadS * 60) / (2 * Math.PI),
      launchDeg: p.launchDeg,
      aimDeg: 0,
      noseDeg: p.noseDeg,
      hyzerDeg: p.hyzerDeg,
      wobbleDeg: 0,
      throwType: "backhand",
      hand: "right",
      heightM: file.releaseHeightM,
    },
    disc,
    // tailwind along the measuring direction; the throw itself points yawDeg away from it
    { windMs, windFromDeg: 180 + p.yawDeg, elevationM: 0, temperatureC: 15 },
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
    missM: Math.hypot(last.x - measuredEnd[0], last.y - measuredEnd[1]),
    lateS: last.t - p.touchdownS,
    rmsM: Math.sqrt(sum / count),
  };
}
