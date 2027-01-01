import { DEFAULT_DISC_ID } from "../data/discs";
import { isDisc } from "../data/discs/own";
import type { AirInput, GroundInput, ThrowInput } from "../physics";
import {
  AIR_FIELDS,
  COVERS,
  clampTo,
  DEFAULT_AIR,
  DEFAULT_GROUND,
  DEFAULT_THROW,
  GROUND_FIELDS,
  THROW_FIELDS,
} from "./fields";
import type { Units } from "./units";

export const MAX_FLIGHTS = 5;
const VERSION = "1";

/** Every number behind one flight, apart from the disc. */
export interface Settings {
  throw: ThrowInput;
  air: AirInput;
  ground: GroundInput;
}
/** A disc and how it is thrown: everything that decides a flight. */
export interface Setup extends Settings {
  discId: string;
}
/** What is stored and shared: inputs only. The flight is always computed again. */
export interface SharedFlight extends Setup {
  name: string;
  /** what this throw started with. Kept in this browser, not put in a link. */
  start?: Setup;
}
export interface Shared {
  flights: SharedFlight[];
  units: Units;
}
export interface Decoded extends Shared {
  /** plain sentences about anything that had to be corrected */
  problems: string[];
}

/**
 * In the order of the link. What came later stands last: links from before the aim, before the ground, before hill,
 * basket and trees and before the mando are read as straight ahead over level short grass, with nothing on it.
 */
const FIRST = [...THROW_FIELDS.filter((f) => f.key !== "aimDeg"), ...AIR_FIELDS];
const NUMBERS = [...FIRST, ...THROW_FIELDS.filter((f) => f.key === "aimDeg"), ...GROUND_FIELDS];
/** Every length a link ever had. A new field at the end needs its own line here, or all links from before it break. */
const upTo = (key: string) => FIRST.length + 1 + GROUND_FIELDS.findIndex((f) => f.key === key);
const LENGTHS = [FIRST.length, upTo("uphillPct"), upTo("hillM"), upTo("mandoM"), NUMBERS.length];
const short = (v: number) => String(Number(v.toFixed(4)));

/** `v=1&u=m&f=name~disc~BR~speed~spin~launch~nose~hyzer~wobble~height~wind~from~elevation~temperature~aim~uphill~side~tee~hill~hill at~hill long~basket~basket side~gap~mando~mando side&f=...` The third letter of BRg is the ground. */
export function encode(data: Shared): string {
  const parts = [`v=${VERSION}`, `u=${data.units === "metric" ? "m" : "i"}`];
  for (const f of data.flights.slice(0, MAX_FLIGHTS)) {
    const style = (f.throw.throwType === "backhand" ? "B" : "F") + (f.throw.hand === "right" ? "R" : "L");
    const cover = COVERS.find(([c]) => c === f.ground.cover)![1];
    const values: Record<string, unknown> = { ...f.throw, ...f.air, ...f.ground };
    const fields = [
      cleanName(f.name),
      f.discId,
      style + cover,
      ...NUMBERS.map((n) => short(values[n.key] as number)),
    ];
    parts.push(`f=${fields.map((x) => encodeURIComponent(x).replace(/~/g, "%7E")).join("~")}`);
  }
  return parts.join("&");
}

/** Reads a shared link. Returns null when the text is not one of ours. */
export function decode(hash: string): Decoded | null {
  const text = hash.replace(/^#/, "");
  if (!/(^|&)v=/.test(text)) return null;
  const problems: string[] = [];
  const pairs = text.split("&").map((p) => {
    const i = p.indexOf("=");
    return [p.slice(0, i), p.slice(i + 1)] as const;
  });
  const version = pairs.find(([k]) => k === "v")?.[1];
  if (version !== VERSION)
    return {
      flights: [],
      units: "metric",
      problems: ["This link was made by a different version and cannot be read."],
    };
  const units: Units = pairs.find(([k]) => k === "u")?.[1] === "i" ? "imperial" : "metric";
  const raw = pairs.filter(([k]) => k === "f").map(([, v]) => v);
  if (raw.length > MAX_FLIGHTS)
    problems.push(`The link holds ${raw.length} throws. The first ${MAX_FLIGHTS} are shown.`);
  const flights: SharedFlight[] = [];
  raw.slice(0, MAX_FLIGHTS).forEach((r, i) => {
    let p: string[];
    try {
      p = r.split("~").map(decodeURIComponent);
    } catch {
      problems.push(`Throw ${i + 1} in the link is damaged and was left out.`);
      return;
    }
    if (!LENGTHS.includes(p.length - 3)) {
      problems.push(`Throw ${i + 1} in the link is incomplete and was left out.`);
      return;
    }
    const values: Record<string, number> = {};
    NUMBERS.slice(0, p.length - 3).forEach((n, k) => {
      const text = p[3 + k]!;
      values[n.key] = text.trim() === "" ? Number.NaN : Number(text);
    });
    const f = sanitise(
      {
        name: p[0]!,
        discId: p[1]!,
        throw: {
          ...values,
          throwType: p[2]![0] === "F" ? "forehand" : "backhand",
          hand: p[2]![1] === "L" ? "left" : "right",
        },
        air: values,
        ground: { ...values, cover: COVERS.find(([, letter]) => letter === p[2]![2])?.[0] },
      },
      i,
      problems,
    );
    flights.push(f);
  });
  if (raw.length > 0 && flights.length === 0) problems.push("No throw in this link could be read.");
  return { flights, units, problems };
}

/** Turns anything into a valid flight: missing or broken numbers get defaults, others are clamped. */
export function sanitise(input: unknown, index: number, problems: string[]): SharedFlight {
  const f = (input ?? {}) as {
    name?: unknown;
    discId?: unknown;
    throw?: Record<string, unknown>;
    air?: Record<string, unknown>;
    ground?: Record<string, unknown>;
  };
  const label = `Throw ${index + 1}`;
  const read = (
    src: Record<string, unknown> | undefined,
    field: (typeof NUMBERS)[number],
    fallback: number,
  ) => {
    const v = src?.[field.key];
    if (typeof v !== "number" || !Number.isFinite(v)) {
      problems.push(`${label}: ${field.label.toLowerCase()} was missing, so the default is used.`);
      return fallback;
    }
    const c = clampTo(field, v);
    if (c !== v)
      problems.push(`${label}: ${field.label.toLowerCase()} was out of range and has been limited.`);
    return c;
  };
  const t: ThrowInput = {
    ...DEFAULT_THROW,
    throwType: f.throw?.throwType === "forehand" ? "forehand" : "backhand",
    hand: f.throw?.hand === "left" ? "left" : "right",
  };
  for (const field of THROW_FIELDS)
    if (field.key !== "aimDeg" || f.throw?.aimDeg !== undefined)
      t[field.key] = read(f.throw, field, DEFAULT_THROW[field.key]);
  const air: AirInput = { ...DEFAULT_AIR };
  for (const field of AIR_FIELDS) air[field.key] = read(f.air, field, DEFAULT_AIR[field.key]);
  // throws from before there was a choice of ground say nothing about it
  const ground: GroundInput = { ...DEFAULT_GROUND };
  ground.cover = COVERS.find(([c]) => c === f.ground?.cover)?.[0] ?? DEFAULT_GROUND.cover;
  for (const field of GROUND_FIELDS)
    if (f.ground?.[field.key] !== undefined)
      ground[field.key] = read(f.ground, field, DEFAULT_GROUND[field.key]);
  let discId = typeof f.discId === "string" ? f.discId : DEFAULT_DISC_ID;
  if (!isDisc(discId)) {
    problems.push(`${label}: that disc is not known here, so the Destroyer is used.`);
    discId = DEFAULT_DISC_ID;
  }
  return {
    name: cleanName(typeof f.name === "string" ? f.name : "") || label,
    discId,
    throw: t,
    air,
    ground,
  };
}

export function cleanName(name: string): string {
  return Array.from(name)
    .filter((c) => c >= " " && c !== "\u007f")
    .slice(0, 30)
    .join("")
    .trim();
}
