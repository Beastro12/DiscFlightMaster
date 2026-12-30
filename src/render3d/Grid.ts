import { type Group, Vector3 } from "three";
import { LineGeometry } from "three/examples/jsm/lines/LineGeometry.js";
import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
import type { Run } from "../state/store";
import { show, type Units } from "../state/units";
import { ORDER } from "./environment";
import { lineMaterial } from "./RunVisual";
import { distanceLabel, type ScreenSprite } from "./sprites";

const STEP_M = { metric: 25, imperial: 100 * 0.3048 } as const;
/** half the opening angle of the distance arcs */
const SPAN = (32 * Math.PI) / 180;
/** where on the arcs the labels can stand, best first. Positive is the side this kind of throw does not fade to. */
const LABEL_ANGLES = [15, -15, 24, -24].map((d) => (d * Math.PI) / 180);

export interface Label {
  item: ScreenSprite;
  /** possible places, in the same order for every label */
  spots: Vector3[];
}

/** Centre line and distance arcs around the tee, with labels in the current unit. */
export class Grid {
  labels: Label[] = [];
  private lines: LineSegments2[] = [];
  private readonly arcMaterial = lineMaterial("#f4f8ee", 1.6, true);
  private readonly centreMaterial = lineMaterial("#f4f8ee", 1.2, true);
  private key = "";
  /** index of the spots in use */
  spot = 0;

  constructor(private readonly root: Group) {}

  /** Rebuilds only when the unit, the reach or the label side changes. */
  set(units: Units, runs: readonly Run[], active: Run): void {
    const step = STEP_M[units];
    const reach = Math.max(...runs.map((r) => r.flight.summary.totalM));
    const count = Math.max(units === "metric" ? 5 : 4, Math.ceil(reach / step) + 1);
    const { hand, throwType } = active.entry.throw;
    const side = (hand === "right") === (throwType === "backhand") ? -1 : 1;
    const key = `${units} ${count} ${side}`;
    if (key === this.key) return;
    this.key = key;
    this.spot = 0;
    this.clear();

    for (let i = 1; i <= count; i++) {
      const r = i * step;
      const parts = 48;
      const arc: number[] = [];
      for (let j = 0; j <= parts; j++) {
        const a = -SPAN + (2 * SPAN * j) / parts;
        arc.push(r * Math.cos(a), r * Math.sin(a), 0.01);
      }
      this.add(arc, this.arcMaterial);
      const item = distanceLabel(show("distance", units, r), ORDER.labels);
      const spots = LABEL_ANGLES.map((a) => new Vector3(r * Math.cos(a), side * r * Math.sin(a), 0));
      this.labels.push({ item, spots });
      this.root.add(item.sprite);
    }
    this.add([0.4, 0, 0.01, count * step, 0, 0.01], this.centreMaterial);
  }

  /** Makes the next `set` draw everything again. */
  invalidate(): void {
    this.key = "";
  }

  dispose(): void {
    this.clear();
    this.arcMaterial.dispose();
    this.centreMaterial.dispose();
  }

  private add(points: number[], material: Grid["arcMaterial"]): void {
    const line = new LineSegments2(new LineGeometry().setPositions(points), material);
    line.renderOrder = ORDER.marks;
    line.frustumCulled = false;
    this.lines.push(line);
    this.root.add(line);
  }

  private clear(): void {
    for (const l of this.lines) {
      l.geometry.dispose();
      l.removeFromParent();
    }
    for (const l of this.labels) l.item.dispose();
    this.lines = [];
    this.labels = [];
  }
}
