import { type Group, Vector3, type Vector4 } from "three";
import type { Terrain } from "../physics";
import type { Run } from "../state/store";
import { show, type Units } from "../state/units";
import { ORDER } from "./environment";
import { distanceLabel, type ScreenSprite } from "./sprites";

const STEP_M = { metric: 25, imperial: 100 * 0.3048 } as const;
/** half the opening angle of the distance arcs */
const SPAN = (32 * Math.PI) / 180;
/** where on the arcs the labels can stand, best first. Positive is the side this kind of throw does not fade to. */
const LABEL_ANGLES = [9, -9, 15, -15].map((d) => (d * Math.PI) / 180);

export interface Label {
  item: ScreenSprite;
  /** possible places, in the same order for every label */
  spots: Vector3[];
}

/** Centre line and distance arcs around the tee, painted on the grass, with labels in the current unit. */
export class Grid {
  labels: Label[] = [];
  private key = "";
  /** index of the spots in use */
  spot = 0;

  constructor(
    private readonly root: Group,
    /** what the grass needs to know to paint the lines: step, reach, half the angle */
    private readonly paint: Vector4,
  ) {}

  /** Rebuilds only when the unit, the reach or the label side changes. */
  set(units: Units, runs: readonly Run[], active: Run, land: Terrain, secret = false): void {
    const step = STEP_M[units];
    // lines that end where the disc ends would tell how far it goes
    const reach = secret ? 190 : Math.max(...runs.map((r) => r.flight.summary.totalM));
    const count = Math.max(units === "metric" ? 5 : 4, Math.ceil(reach / step) + 1);
    const { hand, throwType } = active.entry.throw;
    const side = (hand === "right") === (throwType === "backhand") ? -1 : 1;
    const key = `${units} ${count} ${side}`;
    if (key === this.key) {
      for (const { spots } of this.labels) for (const p of spots) p.z = land.height(p.x, p.y);
      return;
    }
    this.key = key;
    this.spot = 0;
    this.dispose();
    this.paint.set(step, count * step, SPAN, 0);

    for (let i = 1; i <= count; i++) {
      const r = i * step;
      const item = distanceLabel(show("distance", units, r), ORDER.labels);
      const spots = LABEL_ANGLES.map((a) => {
        const [x, y] = [r * Math.cos(a), side * r * Math.sin(a)];
        return new Vector3(x, y, land.height(x, y));
      });
      this.labels.push({ item, spots });
      this.root.add(item.sprite);
    }
  }

  /** Makes the next `set` draw everything again. */
  invalidate(): void {
    this.key = "";
  }

  dispose(): void {
    for (const l of this.labels) l.item.dispose();
    this.labels = [];
  }
}
