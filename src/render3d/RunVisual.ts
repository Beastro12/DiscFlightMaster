import {
  CircleGeometry,
  type Color,
  type Group,
  Mesh,
  type MeshBasicMaterial,
  Quaternion,
  Vector3,
} from "three";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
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
/** light edge around a far disc, css pixels */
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

/** Everything that is drawn for one throw. `update` depends on its arguments only, so scrubbing back is exact. */
export class RunVisual {
  readonly badge: ScreenSprite;
  /** landing point, first ground contact */
  readonly landing = new Vector3();
  /** disc centre as drawn */
  readonly position = new Vector3();
  /** x, y, z of the whole path */
  readonly points: number[] = [];

  /** moment the disc comes to rest */
  private readonly end: number;
  private readonly trail: Trail;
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
    const times: number[] = [];
    let next = 0;
    samples.forEach((s, i) => {
      if (s.t < next && i !== landIndex && i !== samples.length - 1) return;
      next = s.t + PATH_STEP;
      times.push(s.t);
      this.points.push(s.x, s.y, Math.max(LIFT, s.z));
    });
    const land = samples[landIndex]!;
    this.landing.set(land.x, land.y, 0);

    this.trail = new Trail(times, this.points, color);

    // each throw needs its own strength of shadow, the picture is shared
    this.blob = new Mesh(new CircleGeometry(1, 32), blobMaterial.clone());
    this.blob.renderOrder = ORDER.groundShadow + 1;
    const number = String(run.entry.slot + 1);
    this.disc = discModel(discs, color, number);
    this.badge = landingBadge(number, color, ORDER.badges);
    root.add(this.trail.mesh, this.blob, this.disc.group, this.badge.sprite);
  }

  /** `place` is the drawing position among the throws: later ones are drawn on top. */
  setProminence(active: boolean, place: number): void {
    this.trail.setWidth(active ? 6 : 4.5, active ? 1 : 0.8);
    this.trail.mesh.renderOrder = ORDER.paths + place;
    this.badge.sprite.renderOrder = ORDER.badges + place;
    this.disc.group.traverse((o) => {
      // edge first, then the plastic, then the print on it
      const layer = o === this.disc.shell ? 0 : o.name === "print" ? 2 : 1;
      o.renderOrder = ORDER.discs + place * 3 + layer;
    });
  }

  /** `exposure` is the flight time one picture covers, 0 for a still. `sizeAt` gives the drawing scale there. */
  update(time: number, exposure: number, pixelAtOne: number, sizeAt: (at: Vector3) => DrawSize): void {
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

    // the light edge is only for a disc too small to be seen by its own shape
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

    this.trail.update(time, pixelAtOne, Math.min(1, Math.max(0, 1 - (this.end - time) / 0.5)));
  }

  dispose(): void {
    this.trail.dispose();
    this.disc.dispose();
    this.blob.geometry.dispose();
    this.blob.material.dispose();
    this.badge.dispose();
    this.root.remove(this.trail.mesh, this.disc.group, this.blob);
  }
}
