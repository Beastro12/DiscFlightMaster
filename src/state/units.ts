export type Units = "metric" | "imperial";

const FT = 0.3048;
const MPH = 0.44704;
const KMH = 1 / 3.6;

/** Converts between SI values (used everywhere inside) and the shown unit. */
export interface Quantity {
  unit: string;
  toShown: (si: number) => number;
  toSi: (shown: number) => number;
}
const scale = (unit: string, k: number): Quantity => ({ unit, toShown: (v) => v / k, toSi: (v) => v * k });

export type Kind =
  "distance" | "height" | "speed" | "spin" | "angle" | "time" | "temperature" | "slope" | "weight" | "steps";

export function quantity(kind: Kind, units: Units): Quantity {
  const m = units === "metric";
  switch (kind) {
    case "distance":
    case "height":
      return m ? scale("m", 1) : scale("ft", FT);
    case "speed":
      return m ? scale("km/h", KMH) : scale("mph", MPH);
    case "spin":
      return scale("rpm", 1);
    case "angle":
      return scale("°", 1);
    case "slope":
      return scale("%", 1);
    case "weight":
      return scale("g", 1);
    case "steps":
      return scale("", 1);
    case "time":
      return scale("s", 1);
    case "temperature":
      return m
        ? scale("°C", 1)
        : { unit: "°F", toShown: (c) => (c * 9) / 5 + 32, toSi: (f) => ((f - 32) * 5) / 9 };
  }
}

/** Fixed decimals with a real minus sign, and never "-0.0". */
export function signed(v: number, digits: number): string {
  const text = Math.abs(v).toFixed(digits);
  return v < 0 && Number(text) !== 0 ? `\u2212${text}` : text;
}

/** "107 m", "24.6 km/h". */
export function show(kind: Kind, units: Units, si: number, digits = 0): string {
  const q = quantity(kind, units);
  const v = Number(q.toShown(si).toFixed(digits));
  return `${signed(v, digits)}${q.unit === "°" || q.unit === "%" ? "" : "\u00a0"}${q.unit}`;
}

/** "10 m right", "4 m left" or "on line" for a sideways offset (left positive). */
export function showSide(units: Units, y: number): string {
  const q = quantity("distance", units);
  const v = Math.round(q.toShown(Math.abs(y)));
  return v === 0 ? "on line" : `${v}\u00a0${q.unit} ${y > 0 ? "left" : "right"}`;
}

/** "115\u2013130", or one number when both round to the same. For tables and other narrow places. */
export function span(kind: Kind, units: Units, { low, high }: { low: number; high: number }): string {
  const q = quantity(kind, units);
  const [a, b] = [low, high].map((v) => String(Math.round(q.toShown(v)) + 0));
  return a === b ? a! : `${a}\u2013${b}`;
}
/** "5 to 30 m left", "8 m right to 4 m left", "on line". Left positive, lowest first. */
export function sideSpan(units: Units, { low, high }: { low: number; high: number }): string {
  const q = quantity("distance", units);
  const [a, b] = [low, high].map((v) => Math.round(q.toShown(v)) + 0) as [number, number];
  const one = (v: number) => `${Math.abs(v)}\u00a0${q.unit} ${v > 0 ? "left" : "right"}`;
  if (a === b) return a === 0 ? "on line" : one(a);
  if (a >= 0) return `${a} to ${one(b)}`;
  return b <= 0 ? `${-b} to ${one(a)}` : `${one(a)} to ${one(b)}`;
}
/** The same for a table: "5\u201330 L", "8 R\u20134 L". */
export function sideShort(units: Units, { low, high }: { low: number; high: number }): string {
  const q = quantity("distance", units);
  const [a, b] = [low, high].map((v) => Math.round(q.toShown(v)) + 0) as [number, number];
  const one = (v: number) => (v === 0 ? "0" : `${Math.abs(v)} ${v > 0 ? "L" : "R"}`);
  if (a === b) return one(a);
  if (a >= 0) return `${a}\u2013${one(b)}`;
  return b <= 0 ? `${-b}\u2013${one(a)}` : `${one(a)}\u2013${one(b)}`;
}
/** "115 to 130 m", for sentences. */
export const spanInWords = (kind: Kind, units: Units, between: { low: number; high: number }): string =>
  `${span(kind, units, between).replace("\u2013", " to ")}\u00a0${quantity(kind, units).unit}`;
