import type { AeroTable, Disc } from "../../physics";
import wraithCfd from "./aero-wraith-cfd.json";
import destroyerJson from "./destroyer.json";
import wraithJson from "./wraith.json";

const tables: Record<string, AeroTable> = { "wraith-cfd": wraithCfd as AeroTable };

type DiscFile = Omit<Disc, "aero"> & { aero: string };

function load(file: DiscFile): Disc {
  const aero = tables[file.aero];
  if (!aero) throw new Error(`Disc ${file.id}: unknown aero table ${file.aero}`);
  return { ...file, aero };
}

export const destroyer = load(destroyerJson as unknown as DiscFile);
export const wraith = load(wraithJson as unknown as DiscFile);

/** To add a disc: add its JSON file next to this one, load it above and list it here. */
export const DISCS: Record<string, Disc> = { destroyer, wraith };
export const DEFAULT_DISC_ID = "destroyer";

/** "12 · 5 · −1 · 3", as on the stamp of the disc. */
export const flightNumbers = (disc: Disc): string =>
  disc.flightNumbers.map((n) => String(n).replace("-", "\u2212")).join(" \u00b7 ");
