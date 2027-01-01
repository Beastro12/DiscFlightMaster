import { Color, type Group, Vector3 } from "three";
import type { Flight, Terrain } from "../physics";
import { bladeWords } from "../state/fan";
import type { Fan } from "../state/fanned";
import type { Units } from "../state/units";
import { overlap } from "./aside";
import type { Box } from "./CameraRig";
import { ORDER } from "./environment";
import { PATH_STEP, pathOf } from "./RunVisual";
import { bladeLabel, type ScreenSprite } from "./sprites";
import { Trail } from "./Trail";

interface Line {
  trail: Trail;
  label: ScreenSprite;
  end: Vector3;
  points: readonly number[];
  /** place among the values: the outermost first get a label */
  rank: number;
}

/** Where a label may stand, as the corner or edge that touches the landing: below it, to a side, above. */
const SPOTS = [
  [0.5, 1.3],
  [1.02, 1.2],
  [-0.02, 1.2],
  [1.1, 0.5],
  [-0.1, 0.5],
  [0.5, -0.4],
  [0.5, 2.5],
  [1.02, 2.4],
  [-0.02, 2.4],
  // both ends at the same place, as with spin: one more row, and farther aside
  [0.5, 3.7],
  [2.1, 1.2],
  [-1.1, 1.2],
] as const;
/** points of lines that one in between may cover */
const FEW = 2;

/** The lines of a fan, each with its value and distance at the landing. The throw itself is drawn by its own visual. */
export class FanLines {
  private readonly lines = new Map<Flight, Line>();
  private of: Fan["run"] | null = null;
  private key: Fan["key"] | null = null;
  private units: Units | null = null;
  private done = false;

  constructor(
    private readonly root: Group,
    private readonly holes: readonly Vector3[],
  ) {}

  show(fan: Fan | null, land: Terrain, units: Units, perPixel: number, thick: number, sharp: number): void {
    if (!fan || fan.run !== this.of || fan.key !== this.key || units !== this.units) this.clear();
    if (!fan) return;
    [this.of, this.key, this.units] = [fan.run, fan.key, units];
    for (const blade of fan.blades) {
      if (blade.mine || this.lines.has(blade.flight)) continue;
      const { flight } = blade;
      const { times, points } = pathOf(flight, land, PATH_STEP, flight.landIndex);
      // lower values towards white, higher ones towards the deep colour of the throw
      const { bright, color } = fan.run.style;
      const low = blade.value < fan.blades.find((b) => b.mine)!.value;
      const tint = low
        ? new Color(bright).lerp(new Color("#ffffff"), 0.6)
        : new Color(bright).lerp(new Color(color), 0.35);
      const trail = new Trail(times, points, `#${tint.getHexString()}`, this.holes);
      trail.mesh.renderOrder = ORDER.paths - 1;
      const label = bladeLabel(
        bladeWords(fan.key, blade, units),
        `#${tint.getHexString()}`,
        ORDER.badges - 2,
      );
      label.sprite.visible = false;
      this.root.add(trail.mesh, label.sprite);
      const end = label.sprite.position.clone().fromArray(points, points.length - 3);
      this.lines.set(flight, { trail, label, end, points, rank: 0 });
    }
    this.done = fan.words !== null;
    const ordered = [...fan.blades].sort((a, b) => a.value - b.value);
    const middle = (ordered.length - 1) / 2;
    ordered.forEach((b, i) => {
      const line = this.lines.get(b.flight);
      if (line) line.rank = -Math.abs(i - middle);
    });
    for (const { trail } of this.lines.values()) {
      trail.setWidth(4.6 * thick, 0.9, true);
      trail.update(1e3, perPixel, 1, 3.2, sharp);
    }
  }

  /**
   * All of them when there is room, else the two ends alone: a few in between would only raise the question which. The
   * wind has no ends, so there it is as many as fit. Each stands where it covers the fewest lines.
   */
  placeLabels(
    place: (item: ScreenSprite, at: Vector3) => Box | null,
    taken: Box[],
    width: number,
    paths: readonly (readonly [number, number])[],
  ): void {
    const list = [...this.lines.values()].sort((a, b) => a.rank - b.rank);
    for (const { label } of list) label.sprite.visible = false;
    if (!this.done) return;
    const put = ({ label, end }: Line, most: number): boolean => {
      const { sprite } = label;
      sprite.position.copy(end);
      let best: { box: Box; x: number; y: number; covered: number } | null = null;
      for (const [x, y] of SPOTS) {
        sprite.center.set(x, y);
        const box = place(label, end);
        if (!box) return false;
        if (box.x < 4 || box.x + box.w > width - 4 || box.y < 4 || taken.some((t) => overlap(t, box, 2)))
          continue;
        const covered = paths.filter(
          ([a, b]) => a > box.x && a < box.x + box.w && b > box.y && b < box.y + box.h,
        ).length;
        if (covered <= most && (!best || covered < best.covered)) best = { box, x, y, covered };
      }
      if (!best) return false;
      sprite.center.set(best.x, best.y);
      sprite.visible = true;
      taken.push(best.box);
      return true;
    };
    const ends = this.key === "wind" ? 0 : 2;
    for (const line of list.slice(0, ends)) put(line, Number.POSITIVE_INFINITY);
    const before = taken.length;
    const between = list.slice(ends).map((line) => put(line, FEW));
    if (ends === 0 || between.every(Boolean)) return;
    taken.length = before;
    for (const { label } of list.slice(ends)) label.sprite.visible = false;
  }

  /** Every third point of its lines on the screen, for labels that keep clear of them. */
  *points(): Generator<Vector3> {
    for (const { points } of this.lines.values())
      for (let i = 0; i < points.length; i += 9)
        yield this.at.set(points[i]!, points[i + 1]!, points[i + 2]!);
  }
  private readonly at = new Vector3();

  get open(): boolean {
    return this.lines.size > 0;
  }

  private clear(): void {
    for (const { trail, label } of this.lines.values()) {
      trail.mesh.removeFromParent();
      trail.dispose();
      label.dispose();
    }
    this.lines.clear();
    this.of = this.key = this.units = null;
  }
  dispose(): void {
    this.clear();
  }
}
