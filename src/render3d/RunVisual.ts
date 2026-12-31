import {
  CircleGeometry,
  type Color,
  type Group,
  Mesh,
  type MeshBasicMaterial,
  Quaternion,
  Vector3,
} from "three";
import { LineGeometry } from "three/examples/jsm/lines/LineGeometry.js";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
import type { Flight } from "../physics";
import { sampleAt } from "../state/sampling";
import type { Run } from "../state/store";
import { DISC_DIAMETER, DISC_HEIGHT, type DiscGeometry, type DiscModel, discModel } from "./disc";
import { ORDER } from "./environment";
import { landingBadge, type ScreenSprite } from "./sprites";
import { Trail } from "./Trail";

/** seconds between path points. The engine gives 250 a second, far more than a line needs. */
const PATH_STEP = 0.016;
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

const Z = new Vector3(0, 0, 1);

export const lineMaterial = (color: string | Color, linewidth: number, fog = false): LineMaterial => {
  const m = new LineMaterial({ linewidth, fog, transparent: true, depthWrite: false });
  m.color.set(color);
  return m;
};

/** Points along a flight, about `step` seconds apart, always with the landing and the end. */
function pathOf(flight: Flight, step: number, until = flight.samples.length - 1) {
  const times: number[] = [];
  const points: number[] = [];
  let next = 0;
  flight.samples.forEach((s, i) => {
    if (i > until || (s.t < next && i !== flight.landIndex && i !== until)) return;
    next = s.t + step;
    times.push(s.t);
    points.push(s.x, s.y, Math.max(LIFT, s.z));
  });
  return { times, points };
}

function ghostLine(flight: Flight, color: string): LineSegments2 {
  const material = lineMaterial(color, 2);
  material.dashed = true;
  material.dashSize = 1.6;
  material.gapSize = 1.6;
  const { points } = pathOf(flight, 0.05, flight.landIndex);
  const line = new LineSegments2(new LineGeometry().setPositions(points), material);
  line.computeLineDistances();
  line.renderOrder = ORDER.paths - 1;
  line.frustumCulled = false;
  return line;
}

/** Everything that is drawn for one throw. `update` depends on its arguments only, so scrubbing back is exact. */
export class RunVisual {
  readonly badge: ScreenSprite;
  /** landing point, first ground contact */
  readonly landing = new Vector3();
  /** disc centre as drawn */
  readonly position = new Vector3();
  /** x, y, z of the whole path */
  readonly points: readonly number[];

  /** moment the disc comes to rest */
  private readonly end: number;
  private readonly trail: Trail;
  /** the flight this throw started as, a thin dashed line */
  private readonly ghost: LineSegments2 | null;
  private readonly disc: DiscModel;
  private readonly blob: Mesh<CircleGeometry, MeshBasicMaterial>;
  private readonly normal = new Vector3();
  private readonly turn = new Quaternion();

  constructor(
    readonly run: Run,
    private readonly root: Group,
    discs: DiscGeometry,
    blobMaterial: MeshBasicMaterial,
  ) {
    const { samples, landIndex } = run.flight;
    const { color } = run.style;
    this.end = samples[samples.length - 1]!.t;
    const path = pathOf(run.flight, PATH_STEP);
    this.points = path.points;
    const land = samples[landIndex]!;
    this.landing.set(land.x, land.y, 0);

    this.trail = new Trail(path.times, this.points, color);

    // each throw needs its own strength of shadow, the picture is shared
    this.blob = new Mesh(new CircleGeometry(1, 32), blobMaterial.clone());
    this.blob.renderOrder = ORDER.groundShadow + 1;
    const number = String(run.entry.slot + 1);
    this.disc = discModel(discs, color, number);
    this.badge = landingBadge(number, color, ORDER.badges);
    this.ghost = run.start && ghostLine(run.start, color);
    if (this.ghost) root.add(this.ghost);
    root.add(this.trail.mesh, this.blob, this.disc.group, this.badge.sprite);
  }

  /** `place` is the drawing position among the throws: later ones are drawn on top. */
  setProminence(active: boolean, place: number): void {
    this.trail.setWidth(active ? 6 : 4.5, active ? 1 : 0.8);
    this.trail.mesh.renderOrder = ORDER.paths + place;
    this.badge.sprite.renderOrder = ORDER.badges + place;
    if (this.ghost) this.ghost.visible = active;
    this.disc.group.traverse((o) => {
      // edge first, then the plastic, then the print on it
      const layer = o === this.disc.shell ? 0 : o.name === "print" ? 2 : 1;
      o.renderOrder = ORDER.discs + place * 3 + layer;
    });
  }

  /**
   * `exposure` is the flight time one picture covers, 0 for a still. `whole` shows the full path at any time.
   * `sizeAt` gives the drawing scale at a point.
   */
  update(
    time: number,
    exposure: number,
    whole: boolean,
    pixelAtOne: number,
    clear: number,
    sizeAt: (at: Vector3) => DrawSize,
  ): void {
    const s = sampleAt(this.run.flight, time);
    this.position.set(s.x, s.y, s.z);
    const { scale: k, pixel } = sizeAt(this.position);

    const n = this.normal.set(s.nx, s.ny, s.nz).normalize();
    // An enlarged disc is lifted just enough that its low edge touches the grass instead of sinking in.
    const tilt = Math.sqrt(Math.max(0, 1 - n.z * n.z));
    const reach = (k * (DISC_DIAMETER * tilt + DISC_HEIGHT * Math.abs(n.z))) / 2;
    const { group, shell } = this.disc;
    const height = Math.max(s.z, reach);
    group.position.set(s.x, s.y, height);
    group.scale.setScalar(k);
    group.quaternion.setFromUnitVectors(Z, n).multiply(this.turn.setFromAxisAngle(Z, s.phase));
    this.disc.setSmear(Math.abs(s.spin) * exposure);

    // the edge is only for a disc too small to be seen by its own shape
    const wide = (k * DISC_DIAMETER) / pixel;
    const edge = Math.min(1, Math.max(0, (34 - wide) / 12));
    shell.visible = edge > 0;
    shell.material.opacity = 0.85 * edge;
    const rim = (2 * OUTLINE * pixel) / k;
    shell.scale.set(1 + rim / DISC_DIAMETER, 1 + rim / DISC_DIAMETER, 1 + rim / DISC_HEIGHT);

    // a shadow is dark and sharp near the ground, pale and wide high up
    const r = ((k * DISC_DIAMETER) / 2) * (1.12 + height * 0.05);
    this.blob.position.set(s.x, s.y, LIFT);
    this.blob.scale.set(r, r, 1);
    this.blob.material.opacity = 0.3 + 0.65 / (1 + height * 0.7);

    if (whole) this.trail.update(this.end + 99, pixelAtOne, 1, clear);
    else this.trail.update(time, pixelAtOne, Math.min(1, Math.max(0, 1 - (this.end - time) / 0.5)), clear);
  }

  dispose(): void {
    this.trail.dispose();
    this.disc.dispose();
    this.blob.geometry.dispose();
    this.blob.material.dispose();
    this.badge.dispose();
    if (this.ghost) {
      this.ghost.geometry.dispose();
      this.ghost.material.dispose();
      this.ghost.removeFromParent();
    }
    this.root.remove(this.trail.mesh, this.disc.group, this.blob);
  }
}
