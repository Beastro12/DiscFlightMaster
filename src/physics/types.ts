import type { Wood } from "./trees";

/** Where a number comes from. VER checked at source, INF own calculation, UNV not confirmed, P project decision. */
export type SourceTag = "VER" | "INF" | "UNV" | "P";
export interface Source {
  tag: SourceTag;
  /** the golf discs it was measured on or calculated for by name. Empty: no golf disc, own estimate or unknown */
  on: string[];
  text: string;
}

/** Aerodynamic coefficients against angle of attack. Area pi d^2/4, length d, nose-up moment positive. */
export interface AeroTable {
  id: string;
  name: string;
  alphaDeg: number[];
  CL: number[];
  CD: number[];
  CM: number[];
  source: Source;
}

/** What is added to the moment and what lift and drag of the table are multiplied by. */
export interface Adjust {
  cmShift: number;
  cdScale: number;
  clScale: number;
}
export interface DiscVersion {
  adjust: Adjust;
  spinRoll: number;
  pitchDamping: number;
}

export type DiscType = "distance" | "fairway" | "midrange" | "putter";

export interface Disc {
  id: string;
  name: string;
  kind: "estimated" | "reference" | "own";
  type: DiscType;
  note: string;
  /** speed, glide, turn, fade: shown as a label only, never used by the engine */
  flightNumbers: number[];
  massKg: number;
  diameterM: number;
  heightM: number;
  /** thickness of the rim seen from above, and its depth underneath. Only drawn, never used by the engine */
  rimWidthM: number;
  rimDepthM: number;
  /** m^2, multiply by mass for kg m^2 */
  inertiaPerMass: { axial: number; transverse: number };
  aero: AeroTable;
  adjust: Adjust;
  /** per w d / (2V), negative damps */
  pitchDamping: number;
  /** per rad/s, negative damps */
  spinDecay: number;
  /** rolling moment from spin, per spin d / (2V) */
  spinRoll: number;
  /** other discs that follow the same flights as well: what is not known, varied. Used for ranges only */
  versions: DiscVersion[];
  sources: Record<string, Source>;
}

export type ThrowType = "backhand" | "forehand";
export type Hand = "right" | "left";

export interface ThrowInput {
  speedMs: number;
  spinRpm: number;
  /** flight path above the horizon at release */
  launchDeg: number;
  /** direction of the throw against the target line (x), positive to the right. The wind stays fixed to the field */
  aimDeg: number;
  /** disc plane against the flight path, nose up positive */
  noseDeg: number;
  /** outer edge down is positive (hyzer), negative is anhyzer, for every hand and throw type */
  hyzerDeg: number;
  /** half-angle of the wobble cone around the mean disc axis */
  wobbleDeg: number;
  throwType: ThrowType;
  hand: Hand;
  heightM: number;
}

export interface AirInput {
  windMs: number;
  /** direction the wind comes FROM, seen from the tee: 0 headwind, 90 from the right, 180 tailwind, 270 from the left */
  windFromDeg: number;
  elevationM: number;
  temperatureC: number;
}

/** What the disc lands on. */
export type Cover = "grass" | "long" | "hard" | "snow" | "ice";

/** The ground, seen from the tee. */
export interface GroundInput {
  cover: Cover;
  /** metres up per 100 m ahead, negative is downhill */
  uphillPct: number;
  /** metres down per 100 m to the right, negative falls to the left */
  sidePct: number;
  /** how far the tee stands above the start of the field */
  teeM: number;
  /** one hill across the field: height of its top, negative is a valley, 0 is none. Then its middle and its length */
  hillM: number;
  hillAtM: number;
  hillLongM: number;
  /** the basket: metres along the target line, 0 is none, and metres to the right of it */
  basketM: number;
  basketSideM: number;
  /** width of the open lane between real trees. 0: the trees only stand where nothing flies */
  gapM: number;
  /**
   * the mandatory: metres along the target line, 0 is none, and metres to the right of it. The disc has to go round it
   * on the outer side: one that stands left of the line is passed on its left
   */
  mandoM: number;
  mandoSideM: number;
}

/** A place where the disc met a tree. */
export interface TreeHit {
  t: number;
  part: "trunk" | "leaves";
  /** straight line from the tee */
  distanceM: number;
  /** height above the ground there */
  heightM: number;
  /** ground speed before and after. Leaves: on the way in and out */
  before: number;
  after: number;
}

/** What nobody has measured about the landing and the leaves, as factors on the value in use. */
export interface Unsure {
  friction: number;
  /** spring and damper of the soil together: soft below 1, firm above */
  firm: number;
  /** grass, snow, leaves and twigs in the way */
  dense: number;
}

export interface SimOptions {
  /** for a range: another ground and other leaves that the evidence allows as well */
  unsure?: Unsure;
  /** these trees in place of the ones that belong to the ground, for tests */
  wood?: Wood;
  /** default: level short grass */
  ground?: GroundInput;
  /** where in its cone the disc axis starts, degrees; 0 is sideways in the disc plane */
  wobbleStartDeg?: number;
  dt?: number;
  /** keep one sample every n steps */
  sampleEvery?: number;
  maxTimeS?: number;
  /** false ends the flight at first ground contact */
  skip?: boolean;
  /** ends a flight that has gone on over the ground by more than this share of its carry, for a search that wants no rollers */
  mostGround?: number;
  /** default: logarithmic profile over short grass, entered speed at 2 m */
  windProfile?: { kind: "uniform" } | { kind: "log"; referenceHeightM: number; roughnessM: number };
  gravity?: number;
}

/** One moment of the flight. SI units. x downrange, y left, z up. */
export interface Sample {
  t: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** unit normal of the disc, out of the flight plate */
  nx: number;
  ny: number;
  nz: number;
  /** spin about the normal, rad/s, positive is counter-clockwise from above */
  spin: number;
  /** rotation angle of the rim about the normal, rad */
  phase: number;
  /** ground speed */
  speed: number;
  alphaDeg: number;
  /** angle between the disc normal and the angular momentum axis */
  wobbleDeg: number;
}

export interface FlightSummary {
  /** straight line from the tee to first ground contact */
  carryM: number;
  /** straight line from the tee to the resting point */
  totalM: number;
  apexM: number;
  apexT: number;
  /** time to first ground contact */
  airTimeS: number;
  /** left positive */
  landingY: number;
  maxLeftM: number;
  maxRightM: number;
  landingSpeedMs: number;
  /** ground at the landing against the ground at the tee, up positive */
  landingZ: number;
}

export interface Flight {
  samples: Sample[];
  /** index of the first ground contact in samples */
  landIndex: number;
  /** false when the disc was still in the air at maxTimeS */
  landed: boolean;
  /** false when it was still moving at maxTimeS */
  ended: boolean;
  contacts: number;
  /** trees it met, in order */
  trees: TreeHit[];
  summary: FlightSummary;
}
