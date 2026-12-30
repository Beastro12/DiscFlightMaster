import {
  CircleGeometry,
  Color,
  type Group,
  type InterleavedBufferAttribute,
  Mesh,
  type MeshBasicMaterial,
  Quaternion,
  Vector3,
} from "three";
import { LineGeometry } from "three/examples/jsm/lines/LineGeometry.js";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/examples/jsm/lines/LineSegmentsGeometry.js";
import { sampleAt } from "../state/sampling";
import type { Run } from "../state/store";
import { DISC_DIAMETER, DISC_HEIGHT, type DiscGeometry, type DiscModel, discModel } from "./disc";
import { ORDER } from "./environment";
import { landingBadge, type ScreenSprite } from "./sprites";

/** seconds between path points. The engine gives 250 a second, far more than a line needs. */
const PATH_STEP = 0.025;
/** metres on the ground for one pixel of the dash pattern used in the 2D views */
const DASH_SCALE = 0.22;
/** keeps lines on the grass from being cut by it */
const LIFT = 0.02;
/** white line around the disc, css pixels */
const OUTLINE = 1.8;

export interface DrawSize {
  /** how many times larger than life */
  scale: number;
  /** metres covered by one css pixel at that distance */
  pixel: number;
}

const Z = new Vector3(0, 0, 1);
const WHITE = new Color("#ffffff");

export const lineMaterial = (color: string | Color, linewidth: number, fog = false): LineMaterial => {
  const m = new LineMaterial({ linewidth, fog, transparent: true, depthWrite: false });
  m.color.set(color);
  return m;
};

/** Everything that is drawn for one throw. `update` depends on the time only, so scrubbing back is exact. */
export class RunVisual {
  readonly badge: ScreenSprite;
  /** landing point, first ground contact */
  readonly landing = new Vector3();
  /** disc centre as drawn */
  readonly position = new Vector3();

  private readonly times: number[] = [];
  /** x, y, z of the whole path */
  readonly points: number[] = [];
  private readonly flown: LineGeometry;
  private readonly flownLines: LineSegments2[];
  private readonly lines: LineSegments2[];
  private readonly disc: DiscModel;
  private readonly blob: Mesh<CircleGeometry, MeshBasicMaterial>;
  private readonly normal = new Vector3();
  private readonly turn = new Quaternion();
  private cut = -1;

  constructor(
    readonly run: Run,
    private readonly root: Group,
    discs: DiscGeometry,
    blobMaterial: MeshBasicMaterial,
  ) {
    const { samples, landIndex } = run.flight;
    const { color, dash } = run.style;
    let next = 0;
    samples.forEach((s, i) => {
      if (s.t < next && i !== landIndex && i !== samples.length - 1) return;
      next = s.t + PATH_STEP;
      this.times.push(s.t);
      this.points.push(s.x, s.y, Math.max(LIFT, s.z));
    });
    const land = samples[landIndex]!;
    this.landing.set(land.x, land.y, 0);

    const shadowPoints = this.points.map((v, i) => (i % 3 === 2 ? LIFT : v));
    const shadow = new LineSegments2(
      new LineGeometry().setPositions(shadowPoints),
      lineMaterial("#3f6233", 2, true),
    );
    const faint = new LineSegments2(
      dashed(this.points, dash),
      lineMaterial(new Color(color).lerp(WHITE, 0.35), 2),
    );
    this.flown = new LineGeometry().setPositions(this.points);
    this.flownLines = [
      new LineSegments2(this.flown, lineMaterial(WHITE, 7)),
      new LineSegments2(this.flown, lineMaterial(color, 4)),
    ];
    this.lines = [shadow, faint, ...this.flownLines];
    for (const l of this.lines) {
      l.frustumCulled = false;
      root.add(l);
    }

    this.blob = new Mesh(new CircleGeometry(1, 28), blobMaterial);
    this.blob.renderOrder = ORDER.groundShadow + 1;
    this.disc = discModel(discs, color);
    this.badge = landingBadge(String(run.entry.slot + 1), color, ORDER.badges);
    root.add(this.blob, this.disc.group, this.badge.sprite);
  }

  /** `place` is the drawing position among the throws: later ones are drawn on top. */
  setProminence(active: boolean, place: number): void {
    const [shadow, faint, casing, core] = this.lines as [
      LineSegments2,
      LineSegments2,
      LineSegments2,
      LineSegments2,
    ];
    const widths = active ? [3, 2.5, 8, 5] : [1.5, 2, 4.6, 2.6];
    this.lines.forEach((l, i) => {
      (l.material as LineMaterial).linewidth = widths[i]!;
    });
    shadow.renderOrder = ORDER.groundShadow;
    faint.renderOrder = ORDER.paths + place;
    casing.renderOrder = ORDER.paths + 20 + place * 2;
    core.renderOrder = ORDER.paths + 21 + place * 2;
    this.badge.sprite.renderOrder = ORDER.badges + place;
    this.disc.group.traverse((o) => {
      // the outline goes first, or it would paint over a neighbouring part of its own disc
      o.renderOrder = ORDER.discs + place * 2 + (o === this.disc.shell ? 0 : 1);
    });
  }

  /** Moves the disc and the end of the flown path. `sizeAt` gives the drawing scale and the size of a pixel there. */
  update(time: number, sizeAt: (at: Vector3) => DrawSize): void {
    const s = sampleAt(this.run.flight, time);
    this.position.set(s.x, s.y, s.z);
    const { scale: k, pixel } = sizeAt(this.position);

    const n = this.normal.set(s.nx, s.ny, s.nz).normalize();
    // The enlarged disc is lifted just enough that its low edge touches the grass instead of sinking in.
    const tilt = Math.sqrt(Math.max(0, 1 - n.z * n.z));
    const reach = (k * (DISC_DIAMETER * tilt + DISC_HEIGHT * Math.abs(n.z))) / 2;
    const { group, shell } = this.disc;
    group.position.set(s.x, s.y, Math.max(s.z, reach));
    group.scale.setScalar(k);
    const rim = (2 * OUTLINE * pixel) / k;
    shell.scale.set(1 + rim / DISC_DIAMETER, 1 + rim / DISC_DIAMETER, 1 + rim / DISC_HEIGHT);
    group.quaternion.setFromUnitVectors(Z, n).multiply(this.turn.setFromAxisAngle(Z, s.phase));

    const r = (k * DISC_DIAMETER) / 2;
    this.blob.position.set(s.x, s.y, LIFT);
    this.blob.scale.set(r * 1.15, r * 1.15, 1);

    this.trim(time, s.x, s.y, Math.max(LIFT, s.z));
  }

  /** Cuts the flown path at `time`: shows whole segments up to it and shortens the one it falls in. */
  private trim(time: number, x: number, y: number, z: number): void {
    const last = this.times.length - 1;
    let i = Math.min(Math.max(0, this.cut), last);
    while (i < last && this.times[i + 1]! <= time) i++;
    while (i > 0 && this.times[i]! > time) i--;

    const buffer = (this.flown.getAttribute("instanceStart") as InterleavedBufferAttribute).data;
    const data = buffer.array;
    const endOf = (segment: number, ex: number, ey: number, ez: number) => {
      data[segment * 6 + 3] = ex;
      data[segment * 6 + 4] = ey;
      data[segment * 6 + 5] = ez;
    };
    const p = this.points;
    if (this.cut >= 0 && this.cut < last) {
      const j = (this.cut + 1) * 3;
      endOf(this.cut, p[j]!, p[j + 1]!, p[j + 2]!);
    }
    const partial = i < last && time > this.times[i]!;
    if (partial) endOf(i, x, y, z);
    this.cut = i;
    buffer.needsUpdate = true;
    this.flown.instanceCount = i + (partial ? 1 : 0);
    for (const l of this.flownLines) l.visible = this.flown.instanceCount > 0;
  }

  dispose(): void {
    for (const l of this.lines) {
      l.geometry.dispose();
      l.material.dispose();
    }
    this.disc.group.traverse((o) => {
      if (o instanceof Mesh) (o.material as MeshBasicMaterial).dispose();
    });
    this.blob.geometry.dispose();
    this.badge.dispose();
    this.root.remove(...this.lines, this.disc.group, this.blob);
  }
}

/** Cuts a polyline into the dashes of an SVG dash array. The line material itself knows only one dash length. */
function dashed(points: readonly number[], dash: string): LineSegmentsGeometry {
  const pattern = dash
    .split(/[\s,]+/)
    .filter(Boolean)
    .map((v) => Number(v) * DASH_SCALE);
  const out: number[] = [];
  let part = 0;
  let left = pattern[0] ?? Number.POSITIVE_INFINITY;
  for (let i = 0; i + 5 < points.length; i += 3) {
    const a = points.slice(i, i + 3) as [number, number, number];
    const b = points.slice(i + 3, i + 6) as [number, number, number];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    if (length === 0) continue;
    const at = (d: number) => a.map((v, k) => v + ((b[k]! - v) * d) / length);
    let done = 0;
    while (done < length) {
      const step = Math.min(left, length - done);
      if (part % 2 === 0) out.push(...at(done), ...at(done + step));
      done += step;
      left -= step;
      if (left <= 1e-9) {
        part = (part + 1) % pattern.length;
        left = pattern[part]!;
      }
    }
  }
  return new LineSegmentsGeometry().setPositions(out);
}
