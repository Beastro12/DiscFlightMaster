import type { Adjust, AeroTable, Disc, DiscType, DiscVersion } from "../../physics";
import aviarTunnel from "./aero-aviar-tunnel.json";
import buzzzTunnel from "./aero-buzzz-tunnel.json";
import firebirdCfd from "./aero-firebird-cfd.json";
import roadrunnerCfd from "./aero-roadrunner-cfd.json";
import rocTunnel from "./aero-roc-tunnel.json";
import teebirdCfd from "./aero-teebird-cfd.json";
import wraithCfd from "./aero-wraith-cfd.json";
import aviarJson from "./aviar.json";
import bag from "./bag.json";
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

const MAKERS = /^(Innova|Discraft|Discmania|Dynamic Discs|Latitude 64|Westside) /;
type DiscFile = Omit<Disc, "aero" | "adjust" | "versions"> & { aero: string };
interface Settings {
  /** for a disc without an airflow table of its own: whose table it uses */
  table?: string;
  adjust: Adjust;
  versions: DiscVersion[];
  /** metres off to the side of each of its flights when that one was kept out: 40, 50 and 60 mph, slow discs without 60 */
  keptOutM: number[];
}
/** Lift, drag and level of each disc, one rule for all. Written by scripts/standard.ts, see docs/DISCS.md. */
export const SETTINGS = settings.discs as Record<string, Settings>;

/** Midranges and putters: lift and drag come from the wind tunnel, see docs/DISCS.md, "Slow discs". */
export const isSlow = ({ type }: { type: string }): boolean => type === "midrange" || type === "putter";

function load(file: DiscFile): Disc {
  const aero = tables[file.aero];
  if (!aero) throw new Error(`Disc ${file.id}: unknown aero table ${file.aero}`);
  const { adjust, versions } = SETTINGS[file.id]!;
  const source = {
    tag: "INF" as const,
    on: [shortName(file)],
    text: isSlow(file) ? settings.slow : settings.text,
  };
  return { ...file, aero, adjust, versions, sources: { ...file.sources, adjust: source } };
}

/** The discs with a file of their own: their airflow was calculated or measured, or the Destroyer's. */
const OWN = Object.fromEntries(
  [destroyerJson, wraithJson, firebirdJson, roadrunnerJson, teebirdJson, buzzzJson, rocJson, aviarJson].map(
    (f) => [f.id, load(f as unknown as DiscFile)],
  ),
) as Record<string, Disc>;

const BEND = "Turn and fade from flights The Disc Lab calculated from film.";

export type BagRow = (typeof bag)[number];
/** The rest of the bag, see scripts/build_discs.py. */
export const BAG: readonly BagRow[] = bag;
/** A disc from the list, flying with the airflow table of another golf disc. */
export function fromBag(
  row: BagRow,
  table: string,
  { adjust, versions }: Pick<Settings, "adjust" | "versions">,
): Disc {
  const like = OWN[table]!;
  const [d, h, depth, rim] = row.sizeMm as [number, number, number, number];
  const on = [row.name];
  const size = (what: string) => ({
    tag: "VER" as const,
    on,
    text: `PDGA approved disc listing, ${row.name}, approved ${row.approved}: ${what}`,
  });
  const slow = isSlow(row);
  return {
    id: row.id,
    name: `${row.maker} ${row.name}`,
    kind: "estimated",
    type: row.type as DiscType,
    note: slow
      ? `No measured throw. Lift from the wind tunnel (${shortName(like)}), drag from the width of its rim. ${BEND}`
      : `${row.id === "tern" ? "Three throws measured on film." : "No measured throw."} Lift and drag of the ${shortName(like)}, corrected by six measured throws of a Wraith and a Tern. ${BEND}`,
    flightNumbers: row.flightNumbers,
    massKg: row.maxGrams > 180 ? 0.18 : 0.175,
    diameterM: d / 1000,
    heightM: h / 1000,
    rimWidthM: rim / 1000,
    rimDepthM: depth / 1000,
    inertiaPerMass: { axial: row.inertia[0]!, transverse: row.inertia[1]! },
    aero: like.aero,
    adjust,
    pitchDamping: like.pitchDamping,
    spinDecay: like.spinDecay,
    spinRoll: 0,
    versions,
    sources: {
      flightNumbers: {
        tag: "VER",
        on,
        text: "The maker's numbers, as listed in DiscIt (github.com/cdleveille/discit-api)",
      },
      massKg: size(`maximum ${row.maxGrams} g`),
      diameterM: size(`${d / 10} cm`),
      heightM: size(`${h / 10} cm`),
      rimWidthM: size(`rim thickness ${rim / 10} cm`),
      rimDepthM: size(`rim depth ${depth / 10} cm`),
      inertiaPerMass: {
        tag: "INF",
        on,
        text: "Calculated from the PDGA sizes (scripts/build_discs.py). The method is at most 3.3 % off on four drivers with a known answer",
      },
      aero: {
        ...like.sources.aero!,
        tag: "INF",
        text: `The table of the ${shortName(like)}: this disc has none of its own. ${like.sources.aero!.text}`,
      },
      adjust: { tag: "INF", on, text: slow ? settings.slow : settings.text },
      pitchDamping: like.sources.pitchDamping!,
      spinDecay: like.sources.spinDecay!,
      spinRoll: like.sources.spinRoll!,
    },
  };
}

/** Every disc there are settings for. To add one: scripts/build_discs.py, then scripts/standard.ts. */
export const ALL_DISCS: Record<string, Disc> = {
  ...OWN,
  ...Object.fromEntries(
    BAG.flatMap((row) => {
      const s = SETTINGS[row.id];
      return s?.table ? [[row.id, fromBag(row, s.table, s)]] : [];
    }),
  ),
};
/** How many throws of this disc itself were measured with their release, or with a laser. */
const MEASURED: Readonly<Record<string, number>> = { wraith: 3, tern: 3, destroyer: 4 };
export const measuredThrows = (disc: Pick<Disc, "id">): number => MEASURED[disc.id] ?? 0;
/**
 * Worked out, but not to be chosen. Two sources disagreed about these before the discs were set again on 2 Jan 2027.
 * Nobody has looked at them one by one since. See docs/DISCS.md.
 */
const TURN = "The Disc Lab's flights and the maker's numbers disagreed about how it turns";
const OWN_FLIGHTS = "The model missed The Disc Lab's flights of it";
const TOO_FAR = "It flew farther in the model than players report for putters";
export const HELD: Readonly<Record<string, string>> = {
  boss: TURN,
  beast: OWN_FLIGHTS,
  force: OWN_FLIGHTS,
  valkyrie: TURN,
  fd: OWN_FLIGHTS,
  escape: TURN,
  roc3: TURN,
  mako3: TURN,
  md3: TURN,
  luna: TOO_FAR,
  challenger: TURN,
  judge: TOO_FAR,
  pure: TURN,
  harp: TOO_FAR,
};
/** The discs to choose from. */
export const DISCS: Record<string, Disc> = Object.fromEntries(
  Object.entries(ALL_DISCS).filter(([id]) => !(id in HELD)),
);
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
  return disc.name.replace(/ \(.*|, .*/, "").replace(MAKERS, "");
}

/** "Firebird, 160 g, worn": with what makes this one different from the others. */
export const fullName = (disc: Pick<Disc, "name">): string =>
  shortName(disc) + (/, .*/.exec(disc.name)?.[0] ?? "");

/** "12 · 5 · −1 · 3", as on the stamp of the disc. */
export const flightNumbers = (disc: Disc): string =>
  disc.flightNumbers.map((n) => String(n).replace("-", "\u2212")).join(" \u00b7 ");
