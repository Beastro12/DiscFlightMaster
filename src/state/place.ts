import { basketSpot, type Flight, type GroundInput, type TreeHit, terrain } from "../physics";
import { mandoCounts, mandoLeft } from "./fields";
import { quantity, type Units } from "./units";

/** What a throw did in its place: how far from the basket it came to rest, and which tree it met. Plain numbers and words. */
export interface FromBasket {
  /** metres that are missing along the line from the tee to the basket, negative when it is past it */
  short: number;
  /** metres to the left of that line */
  left: number;
  /** straight to the basket */
  away: number;
}

/** Seen from the tee. null when there is no basket to throw at. */
export function fromBasket(ground: GroundInput, { x, y }: { x: number; y: number }): FromBasket | null {
  if (ground.basketM <= 0) return null;
  const [bx, by] = basketSpot(ground);
  const far = Math.hypot(bx, by);
  return {
    short: far - (x * bx + y * by) / far,
    left: (y * bx - x * by) / far,
    away: Math.hypot(x - bx, y - by),
  };
}

/** Half the width of the chains plus half a disc, and the heights between rim and top, metres (PDGA basket rules). */
const CHAINS = { reach: 0.33 + 0.1, from: 0.8, to: 1.5 } as const;
/** True when the disc flies into the chains. Nothing is known about when they hold it, so it flies on. */
export function hitsBasket(ground: GroundInput, { samples, landIndex }: Flight): boolean {
  if (ground.basketM <= 0) return false;
  const [bx, by] = basketSpot(ground);
  const foot = terrain(ground).height(bx, by);
  for (let i = 1; i <= landIndex; i++) {
    const [a, b] = [samples[i - 1]!, samples[i]!];
    if (Math.abs(b.x - bx) > 2 || Math.abs(b.y - by) > 2) continue;
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const f = Math.min(1, Math.max(0, ((bx - a.x) * dx + (by - a.y) * dy) / (dx * dx + dy * dy || 1)));
    const high = a.z + f * (b.z - a.z) - foot;
    if (
      Math.hypot(a.x + f * dx - bx, a.y + f * dy - by) < CHAINS.reach &&
      high > CHAINS.from &&
      high < CHAINS.to
    )
      return true;
  }
  return false;
}

/**
 * The mandatory: metres by which the disc passes the post on the side it has to, negative on the wrong side. null when
 * there is none, or none that counts. What never gets that far has missed it by far.
 */
export function mandoBy(
  ground: Pick<GroundInput, "mandoM" | "mandoSideM" | "basketM">,
  { samples }: Pick<Flight, "samples">,
): number | null {
  const { mandoM, mandoSideM } = ground;
  if (!mandoCounts(ground)) return null;
  const i = samples.findIndex((s) => s.x >= mandoM);
  if (i < 1) return Number.NEGATIVE_INFINITY;
  const [a, b] = [samples[i - 1]!, samples[i]!];
  const y = a.y + ((mandoM - a.x) / (b.x - a.x)) * (b.y - a.y);
  return mandoLeft(ground) ? y + mandoSideM : -y - mandoSideM;
}
/** "Passes the mando by 3 m" */
export function mandoWords(ground: GroundInput, flight: Flight, units: Units): string | null {
  const by = mandoBy(ground, flight);
  if (by === null) return null;
  if (!Number.isFinite(by)) return "Stops before the mando";
  const q = quantity("distance", units);
  const far = `${Math.max(1, Math.round(q.toShown(Math.abs(by))))}\u00a0${q.unit}`;
  return `${by > 0 ? "Passes" : "Misses"} the mando by ${far}`;
}

/** The tree that changed this throw most before it came down: a trunk, or else the first leaves. */
export function treeMet({ trees, samples, landIndex }: Flight): TreeHit | null {
  const inTheAir = trees.filter((h) => h.t <= samples[landIndex]!.t);
  return inTheAir.find((h) => h.part === "trunk") ?? inTheAir[0] ?? null;
}

/** "Stops 14 m short, 3 m left of the basket" */
export function basketWords(ground: GroundInput, flight: Flight, units: Units): string | null {
  const to = fromBasket(ground, flight.samples[flight.samples.length - 1]!);
  if (!to) return null;
  if (hitsBasket(ground, flight)) return "Hits the basket";
  const q = quantity("distance", units);
  const size = (v: number) => Math.round(q.toShown(Math.abs(v)));
  const parts: string[] = [];
  if (size(to.short)) parts.push(`${size(to.short)}\u00a0${q.unit} ${to.short > 0 ? "short" : "past"}`);
  if (size(to.left)) parts.push(`${size(to.left)}\u00a0${q.unit} ${to.left > 0 ? "left" : "right"}`);
  if (!parts.length) return "Stops at the basket";
  const past = to.short < 0 && parts.length === 1 && size(to.short);
  return `Stops ${parts.join(", ")}${past ? "" : " of"} the basket`;
}

/** "Hit a tree after 62 m" */
export function treeWords(flight: Flight, units: Units): string | null {
  const hit = treeMet(flight);
  if (!hit) return null;
  const q = quantity("distance", units);
  const far = `${Math.round(q.toShown(hit.distanceM))}\u00a0${q.unit}`;
  return hit.part === "trunk" ? `Hit a tree after ${far}` : `Flew through leaves after ${far}`;
}
