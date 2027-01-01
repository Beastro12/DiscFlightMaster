import type { GroundInput } from "./types";

/**
 * Share of the wind over open ground that is left at head height in a lane `gapM` wide through a wood: 0.3 in the wood
 * itself, 0.4 in a usual lane of 12 m, 0.75 at 60 m, about three times as wide as the trees are high. From the tables
 * fire services use: a quarter of the open wind under dense trees, half under thin ones, three quarters where the
 * shelter is partial (Andrews 2012). Measured beside two cut lanes in Alberta: a fifth near the edge, shelter up to
 * three tree heights (Flesch and Wilson 1999).
 */
export const shelter = ({ gapM }: Pick<GroundInput, "gapM">): number =>
  gapM > 0 ? Math.min(1, 0.3 + 0.0075 * gapM) : 1;
/** metres above the ground: below the crowns the shelter is whole, over the tops the wind is as strong as outside */
const CROWNS = { from: 12, to: 24 } as const;
/** The same at a height above the ground. */
export const shelterAt = (share: number, above: number): number =>
  above <= CROWNS.from
    ? share
    : share + (1 - share) * Math.min(1, (above - CROWNS.from) / (CROWNS.to - CROWNS.from));

/**
 * How much the wind that a throw meets differs from the average one: one standard deviation along the wind and across
 * it, as a share of the wind. Over short grass the air swirls by 1 / ln(z / z0) of its speed at the height z, across the
 * wind by three quarters of that (rule for neutral air). At 2 m: 0.24 and 0.18. A throw of 90 m meets several gusts, and
 * 0.73 of it is left on average for eddies of 40 m. All INF.
 */
export const GUST = { along: 0.17, across: 0.13 } as const;

/** Dry-air density from the standard atmosphere pressure at height and the air temperature. kg/m^3 */
export function airDensity(elevationM: number, temperatureC: number): number {
  const pressure = 101325 * (1 - 2.25577e-5 * elevationM) ** 5.25588;
  return pressure / (287.05 * (temperatureC + 273.15));
}
