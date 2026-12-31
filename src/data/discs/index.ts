import type { AeroTable, Disc, DiscType } from "../../physics";
import aviarTunnel from "./aero-aviar-tunnel.json";
import buzzzTunnel from "./aero-buzzz-tunnel.json";
import firebirdCfd from "./aero-firebird-cfd.json";
import roadrunnerCfd from "./aero-roadrunner-cfd.json";
import rocTunnel from "./aero-roc-tunnel.json";
import teebirdCfd from "./aero-teebird-cfd.json";
import wraithCfd from "./aero-wraith-cfd.json";
import aviarJson from "./aviar.json";
import buzzzJson from "./buzzz.json";
import destroyerJson from "./destroyer.json";
import firebirdJson from "./firebird.json";
import roadrunnerJson from "./roadrunner.json";
import rocJson from "./roc.json";
import teebirdJson from "./teebird.json";
import wraithJson from "./wraith.json";

const tables = Object.fromEntries(
  [wraithCfd, firebirdCfd, teebirdCfd, roadrunnerCfd, buzzzTunnel, rocTunnel, aviarTunnel].map((t) => [
    t.id,
    t as AeroTable,
  ]),
) as Record<string, AeroTable | undefined>;

type DiscFile = Omit<Disc, "aero"> & { aero: string };

function load(file: DiscFile): Disc {
  const aero = tables[file.aero];
  if (!aero) throw new Error(`Disc ${file.id}: unknown aero table ${file.aero}`);
  return { ...file, aero };
}

/** Every disc there is a file for, in the order of the list. To add one: scripts/build_discs.py, then load it here. */
export const ALL_DISCS: Record<string, Disc> = Object.fromEntries(
  [destroyerJson, wraithJson, firebirdJson, roadrunnerJson, teebirdJson, buzzzJson, rocJson, aviarJson].map(
    (f) => [f.id, load(f as unknown as DiscFile)],
  ),
);
/** The discs to choose from: only those that fly as they are known to fly, see docs/DISCS.md. */
const SHOWN = ["destroyer", "wraith", "firebird", "roc", "aviar"];
export const DISCS: Record<string, Disc> = Object.fromEntries(SHOWN.map((id) => [id, ALL_DISCS[id]!]));
export const DEFAULT_DISC_ID = "destroyer";

export const destroyer = ALL_DISCS.destroyer!;
/** The Wraith exactly as published, without any correction: to test the engine against three measured throws. */
export const wraith: Disc = {
  ...ALL_DISCS.wraith!,
  name: "Innova Wraith (published data)",
  kind: "reference",
  adjust: { cmShift: 0, cdScale: 1, clScale: 1 },
};

export const DISC_TYPES: readonly (readonly [DiscType, string])[] = [
  ["distance", "Distance drivers"],
  ["fairway", "Fairway drivers"],
  ["midrange", "Midranges"],
  ["putter", "Putters"],
];

/** "Firebird": without the maker or a remark. */
export const shortName = (disc: Disc): string =>
  disc.name.replace(/ \(.*/, "").replace(/^(Innova|Discraft) /, "");

/** "12 · 5 · −1 · 3", as on the stamp of the disc. */
export const flightNumbers = (disc: Disc): string =>
  disc.flightNumbers.map((n) => String(n).replace("-", "\u2212")).join(" \u00b7 ");
