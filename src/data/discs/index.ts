import type { Adjust, AeroTable, Disc, DiscType, DiscVersion } from "../../physics";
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
import settings from "./settings.json";
import teebirdJson from "./teebird.json";
import wraithJson from "./wraith.json";

const tables = Object.fromEntries(
  [wraithCfd, firebirdCfd, teebirdCfd, roadrunnerCfd, buzzzTunnel, rocTunnel, aviarTunnel].map((t) => [
    t.id,
    t as AeroTable,
  ]),
) as Record<string, AeroTable | undefined>;

type DiscFile = Omit<Disc, "aero" | "adjust" | "versions"> & { aero: string };
interface Settings {
  adjust: Adjust;
  versions: DiscVersion[];
  /** metres off its own flights along the whole path at 40, 50, 60 and 70 mph; and when that flight was kept out */
  apartM: number[];
  keptOutM: number[];
}
/** Lift, drag and level of each disc, set on flights of that disc. Written by scripts/standard.ts. */
export const SETTINGS = settings.discs as Record<string, Settings>;

function load(file: DiscFile): Disc {
  const aero = tables[file.aero];
  if (!aero) throw new Error(`Disc ${file.id}: unknown aero table ${file.aero}`);
  const { adjust, versions } = SETTINGS[file.id]!;
  const source = { tag: "INF" as const, on: [shortName(file)], text: settings.text };
  return { ...file, aero, adjust, versions, sources: { ...file.sources, adjust: source } };
}

/** Every disc there is a file for, in the order of the list. To add one: scripts/build_discs.py, then load it here. */
export const ALL_DISCS: Record<string, Disc> = Object.fromEntries(
  [destroyerJson, wraithJson, firebirdJson, roadrunnerJson, teebirdJson, buzzzJson, rocJson, aviarJson].map(
    (f) => [f.id, load(f as unknown as DiscFile)],
  ),
);
/** The discs to choose from: only those that pass, see docs/DISCS.md. */
const SHOWN = ["destroyer", "wraith", "firebird", "roadrunner", "teebird", "buzzz", "roc"];
export const DISCS: Record<string, Disc> = Object.fromEntries(SHOWN.map((id) => [id, ALL_DISCS[id]!]));
export const DEFAULT_DISC_ID = "destroyer";

export const destroyer = ALL_DISCS.destroyer!;
/** The Wraith exactly as published, without any correction: to test the engine against three measured throws. */
export const wraith: Disc = {
  ...ALL_DISCS.wraith!,
  name: "Innova Wraith (published data)",
  kind: "reference",
  adjust: { cmShift: 0, cdScale: 1, clScale: 1 },
  versions: [],
};

export const DISC_TYPES: readonly (readonly [DiscType, string])[] = [
  ["distance", "Distance drivers"],
  ["fairway", "Fairway drivers"],
  ["midrange", "Midranges"],
  ["putter", "Putters"],
];

/** "Firebird": without the maker, a remark, or its weight and wear. */
export function shortName(disc: Pick<Disc, "name">): string {
  return disc.name.replace(/ \(.*|, .*/, "").replace(/^(Innova|Discraft) /, "");
}

/** "Firebird, 160 g, worn": with what makes this one different from the others. */
export const fullName = (disc: Pick<Disc, "name">): string =>
  shortName(disc) + (/, .*/.exec(disc.name)?.[0] ?? "");

/** "12 · 5 · −1 · 3", as on the stamp of the disc. */
export const flightNumbers = (disc: Disc): string =>
  disc.flightNumbers.map((n) => String(n).replace("-", "\u2212")).join(" \u00b7 ");
