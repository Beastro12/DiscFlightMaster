import {
  CircleGeometry,
  Color,
  type Group,
  Matrix4,
  Mesh,
  type MeshBasicMaterial,
  Quaternion,
  Vector3,
} from "three";
import { LineGeometry } from "three/examples/jsm/lines/LineGeometry.js";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
import { flightNumbers } from "../data/discs";
import { discOf } from "../data/discs/own";
import type { Flight, Terrain } from "../physics";
import { sameLand } from "../state/fields";
import { sampleAt } from "../state/sampling";
import type { Run } from "../state/store";
import { numberOf } from "../state/thrown";
import { type DiscGeometry, type DiscModel, discModel } from "./disc";
import { ORDER } from "./environment";
import { SUN } from "./light";
import { shadowMatrix } from "./props";
import { landingBadge, leadLine, type ScreenSprite } from "./sprites";
import { Trail } from "./Trail";

/** seconds between path points. The engine gives 250 a second, far more than a line needs. */
export const PATH_STEP = 0.016;
/** keeps lines on the grass from being cut by it */
const LIFT = 0.02;
/** edge around a far disc, css pixels */
const OUTLINE = 1.1;

export interface DrawSize {
  /** how many times larger than life */
  scale: number;
  /** metres covered by one css pixel at that distance */
  pixel: number;
}

/** Which lines are drawn for a throw at this moment. */
export interface Drawn {
  /** the path of the disc */
  path: boolean;
  /** all of it, not only the part already flown */
  whole: boolean;
  /** how thick the clear line with a dark edge is, 1 on a large screen. 0 for the thin one */
  clear: number;
  /** the same path straight below, on the grass */
  ground: boolean;
  /** the flight this throw started as */
  start: boolean;
  /** the marker where it lands */
  mark: boolean;
  /** makes room for something else: another throw while a fan is open */
  pale: boolean;
}

/** A disc in a hand. */
export interface Held {
  at: Vector3;
  normal: Vector3;
  phase: number;
}

const Z = new Vector3(0, 0, 1);

const lineMaterial = (color: string | Color, linewidth: number): LineMaterial => {
  const m = new LineMaterial({ linewidth, fog: false, transparent: true, depthWrite: false });
  m.toneMapped = false;
  m.color.set(color);
  return m;
};

/** Points along a flight, about `step` seconds apart, always with the landing and the end. */
export function pathOf(flight: Flight, land: Terrain, step: number, until = flight.samples.length - 1) {
  const times: number[] = [];
  const points: number[] = [];
  let next = 0;
  flight.samples.forEach((s, i) => {
    if (i > until || (s.t < next && i !== flight.landIndex && i !== until)) return;
    next = s.t + step;
    times.push(s.t);
    points.push(s.x, s.y, Math.max(land.height(s.x, s.y) + LIFT, s.z));
  });
  return { times, points };
}

function ghostLine(flight: Flight, land: Terrain, color: string): LineSegments2 {
  const material = lineMaterial(color, 1.4);
  material.opacity = 0.6;
  material.dashed = true;
  material.dashSize = 1.6;
  material.gapSize = 1.6;
  const { points } = pathOf(flight, land, 0.05, flight.landIndex);
  const line = new LineSegments2(new LineGeometry().setPositions(points), material);
  line.computeLineDistances();
  line.renderOrder = ORDER.paths - 1;
  line.frustumCulled = false;
  return line;
}

/** Everything that is drawn for one throw. `update` depends on its arguments only, so scrubbing back is exact. */
export class RunVisual {
  readonly badge: ScreenSprite;
  readonly lead: ScreenSprite;
  /** landing point, first ground contact */
  readonly landing = new Vector3();
  /** disc centre as drawn */
  readonly position = new Vector3();
  /** width of the disc as drawn, css pixels */
  wide = 0;
  /** true once the disc has touched down: before that the marker would give the landing away */
  landed = false;
  /** x, y, z of the whole path */
  readonly points: readonly number[];
  private readonly times: readonly number[];

  private active = false;
  /** moment of the first touch */
  readonly landsAt: number;
  /** moment the disc comes to rest */
  readonly end: number;
  private readonly trail: Trail;
  /** the path on the grass, made when it is first asked for */
  private below: Trail | null = null;
  /** the flight this throw started as, a thin dashed line */
  private readonly ghost: LineSegments2 | null;
  private readonly disc: DiscModel;
  private readonly blob: Mesh<CircleGeometry, MeshBasicMaterial>;
  private readonly normal = new Vector3();
  private readonly turn = new Quaternion();
  private readonly size = new Vector3();
  private readonly flat = new Matrix4();

  constructor(
    readonly run: Run,
    private readonly root: Group,
    private readonly shape: DiscGeometry,
    blobMaterial: MeshBasicMaterial,
    private readonly holes: readonly Vector3[],
    private readonly land: Terrain,
  ) {
    const { samples, landIndex } = run.flight;
    const { bright: color, ink } = run.style;
    this.end = samples[samples.length - 1]!.t;
    const path = pathOf(run.flight, land, PATH_STEP);
    this.points = path.points;
    const touch = samples[landIndex]!;
    this.landsAt = touch.t;
    this.landing.set(touch.x, touch.y, land.height(touch.x, touch.y));

    this.times = path.times;
    this.trail = new Trail(path.times, this.points, color, holes);

    // each throw needs its own strength of shadow, the picture is shared
    this.blob = new Mesh(new CircleGeometry(1, 32), blobMaterial.clone());
    this.blob.matrixAutoUpdate = false;
    this.blob.frustumCulled = false;
    this.blob.renderOrder = ORDER.groundShadow + 1;
    const number = String(numberOf(run.entry));
    // sun and sky wash the colour out, so the plastic is deeper than the line
    const plastic = `#${new Color(color).lerp(new Color(run.style.color), 0.55).getHexString()}`;
    this.disc = discModel(shape, plastic, ink, flightNumbers(discOf(run.entry.discId)));
    this.badge = landingBadge(number, color, ORDER.badges);
    this.lead = leadLine(color, ORDER.badges - 1);
    // a flight over another slope would hang in the air here. The side view shows it over its own ground
    const { ground, start } = run.entry;
    this.ghost = run.start && sameLand(ground, start.ground) ? ghostLine(run.start, land, color) : null;
    if (this.ghost) root.add(this.ghost);
    root.add(this.trail.mesh, this.blob, this.disc.group, this.lead.sprite, this.badge.sprite);
  }

  /** `place` is the drawing position among the throws: later ones are drawn on top. */
  setProminence(active: boolean, place: number): void {
    this.active = active;
    this.trail.mesh.renderOrder = ORDER.paths + place;
    this.badge.sprite.renderOrder = ORDER.badges + place;
    this.disc.group.traverse((o) => {
      // edge first, then the plastic, then the print on it
      const layer = o === this.disc.shell ? 0 : o.name === "print" ? 2 : 1;
      o.renderOrder = ORDER.discs + place * 3 + layer;
    });
  }

  /**
   * `exposure` is the flight time one picture covers, 0 for a still. `whole` shows the full path at any time.
   * `drawn` says which lines there are.
   * `hand` is the disc in the hand of the thrower, before the release. "other" for a throw that is not his: its disc is
   * not there yet.
   * `sharp` is the number of dots of the picture per css pixel. `sizeAt` gives the drawing scale at a point.
   */
  update(
    time: number,
    exposure: number,
    whole: boolean,
    pixelAtOne: number,
    clear: number,
    drawn: Drawn,
    sharp: number,
    sizeAt: (at: Vector3) => DrawSize,
    hand: Held | "other" | null = null,
  ): void {
    const { samples, landIndex } = this.run.flight;
    this.landed = drawn.mark && (whole || time >= samples[landIndex]!.t);
    if (this.ghost) this.ghost.visible = this.active && drawn.start;
    this.disc.group.visible = this.blob.visible = hand !== "other";
    const s = { ...sampleAt(this.run.flight, time) };
    if (hand && hand !== "other") {
      [s.x, s.y, s.z] = hand.at.toArray();
      [s.nx, s.ny, s.nz] = hand.normal.toArray();
      s.phase = hand.phase;
      s.spin = 0;
    }
    this.position.set(s.x, s.y, s.z);
    const { diameterM: wide, heightM: high } = this.shape.size;
    const { scale: k, pixel } = sizeAt(this.position);

    const n = this.normal.set(s.nx, s.ny, s.nz).normalize();
    // An enlarged disc is lifted just enough that its low edge touches the grass instead of sinking in.
    const tilt = Math.sqrt(Math.max(0, 1 - n.z * n.z));
    const reach = (k * (wide * tilt + high * Math.abs(n.z))) / 2;
    const { group, shell } = this.disc;
    const height = Math.max(s.z, this.land.height(s.x, s.y) + reach);
    group.position.set(s.x, s.y, height);
    group.scale.setScalar(k);
    group.quaternion.setFromUnitVectors(Z, n).multiply(this.turn.setFromAxisAngle(Z, s.phase));
    this.disc.setSmear(Math.abs(s.spin) * exposure);

    this.wide = (k * wide) / pixel;
    // the edge is only for a disc so far away that it is drawn as a dot. Everywhere else it has its true size
    const edge = Math.min(1, Math.max(0, (k - 1) / 0.25));
    shell.visible = edge > 0;
    shell.material.opacity = 0.85 * edge;
    const rim = (2 * OUTLINE * pixel) / k;
    shell.scale.set(1 + rim / wide, 1 + rim / wide, 1 + rim / high);

    // The shadow lies where the sun throws it, with the true shape of the tilted disc. The sun is half a degree wide,
    // so the edge gets softer and the middle paler with height.
    const r = (k * wide) / 2;
    const { land } = this;
    // where the light through the disc meets the ground: twice is enough, slopes bend slowly
    let [px, py, long] = [s.x, s.y, 0];
    for (let i = 0; i < 2; i++) {
      long = Math.max(0, height - land.height(px, py)) / SUN.z;
      [px, py] = [s.x - SUN.x * long, s.y - SUN.y * long];
    }
    const lean = land.slope(px, py);
    const ground = land.height(px, py) - lean[0] * px - lean[1] * py + LIFT;
    const soft = long * 0.0046;
    this.blob.matrix
      .compose(group.position, group.quaternion, this.size.setScalar((r + soft) * 1.06))
      .premultiply(shadowMatrix(ground, lean, this.flat));
    this.blob.material.opacity = 0.78 * Math.min(1, (r / (r + soft)) ** 1.5);

    const all = whole || drawn.whole;
    const finished = all ? 1 : Math.min(1, Math.max(0, 1 - (this.end - time) / 0.5));
    const until = all ? this.end + 99 : time;
    this.trail.mesh.visible = drawn.path;
    const back = drawn.pale ? 0.3 : 1;
    if (drawn.clear)
      this.trail.setWidth((this.active ? 7.5 : 6) * drawn.clear, back * (this.active ? 1 : 0.85), true);
    else this.trail.setWidth(this.active ? 2.4 : 1.7, back * (this.active ? 1 : 0.7));
    this.trail.update(until, pixelAtOne, finished, clear, sharp);
    if (drawn.ground && !this.below) this.below = this.onGrass();
    if (!this.below) return;
    this.below.mesh.visible = drawn.ground;
    this.below.update(until, pixelAtOne, finished, clear, sharp);
  }

  private onGrass(): Trail {
    const { land, points } = this;
    const flat = points.map((v, i) => (i % 3 === 2 ? land.height(points[i - 2]!, points[i - 1]!) + LIFT : v));
    const line = new Trail(this.times, flat, "#04140d", this.holes);
    line.setWidth(2.6, this.active ? 0.8 : 0.55);
    line.mesh.renderOrder = ORDER.groundShadow + 1;
    this.root.add(line.mesh);
    return line;
  }

  /** Off the field, but not given back yet. */
  hide(): void {
    this.root.remove(this.trail.mesh, this.disc.group, this.blob, this.badge.sprite, this.lead.sprite);
    this.below?.mesh.removeFromParent();
    this.ghost?.removeFromParent();
  }

  dispose(): void {
    this.hide();
    this.trail.dispose();
    this.below?.dispose();
    this.disc.dispose();
    this.blob.geometry.dispose();
    this.blob.material.dispose();
    this.badge.dispose();
    this.lead.dispose();
    if (this.ghost) {
      this.ghost.geometry.dispose();
      this.ghost.material.dispose();
    }
  }
}
