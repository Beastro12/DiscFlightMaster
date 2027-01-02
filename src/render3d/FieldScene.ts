import {
  CanvasTexture,
  Color,
  DirectionalLight,
  FogExp2,
  Group,
  type Material,
  Mesh,
  MeshBasicMaterial,
  NeutralToneMapping,
  PMREMGenerator,
  Scene,
  type Texture,
  Vector3,
  Vector4,
  WebGLRenderer,
} from "three";
import { discOf, plainId } from "../data/discs/own";
import { basketSpot, type Flight, type GroundInput, isWinter } from "../physics";
import type { Fan } from "../state/fanned";
import { mandoLeft, sameLand } from "../state/fields";
import type { Viewpoint } from "../state/look";
import type { Pulling } from "../state/pulling";
import type { CameraMode, Run } from "../state/store";
import { show, type Units } from "../state/units";
import { overlap, stepAside } from "./aside";
import { type Box, CameraRig, type Covered, type Onlooker, type Place } from "./CameraRig";
import { type DiscGeometry, discGeometry, forgetStamps } from "./disc";
import {
  addEnvironment,
  HAZE,
  Land,
  type Large,
  ORDER,
  reflections,
  skyTexture,
  standing,
} from "./environment";
import { FanLines } from "./Fan";
import { Frozen } from "./Frozen";
import { enlarge } from "./film";
import { Grid } from "./Grid";
import { EXPOSURE, makeCanvas, Pictures, SUN, SUN_LIGHT } from "./light";
import { basket, MANDO_M, mando, plant } from "./props";
import { type Drawn, type Held, RunVisual } from "./RunVisual";
import { basketFlag, mandoFlag, pullRing, type ScreenSprite, tether } from "./sprites";
import { HOLES } from "./Trail";
import { type Figure, loadFigure } from "./thrower/figure";
import { Motion } from "./thrower/motion";
import { canThrow } from "./thrower/timing";
import { SHADE_AREA, type Sight, Trees } from "./trees";

export interface FieldState {
  runs: readonly Run[];
  active: Run;
  units: Units;
  mode: CameraMode;
  /** seconds since release */
  time: number;
  /** seconds until the release, as a negative number, while the thrower runs up */
  runUp?: number;
  /** a throw that waits for the button: the thrower stands ready with the disc in his hand */
  waits?: boolean;
  /** draw the thrower, when he has been loaded */
  thrower?: boolean;
  /** flight time covered by one picture, for motion blur of the spin. 0 or absent for a sharp still. */
  exposure?: number;
  /** show the whole path instead of the part already flown */
  whole?: boolean;
  /** nothing in the picture may give the landing away before the disc is there */
  secret?: boolean;
  /** keep the camera still: the flight view stays in the overview */
  still?: boolean;
  /** the selected throw with one number lower and higher */
  fan?: Fan | null;
  /** where the landing of the selected throw is pulled to */
  pull?: Pick<Pulling, "to" | "room" | "from"> | null;
  /** which lines there are. Without it: behind the disc, clear, with the flight it started as */
  look?: Look;
}
export interface Look {
  lines: "off" | "trail" | "whole";
  clear: boolean;
  ground: boolean;
  start: boolean;
  /** the disc of the selected throw at every half second */
  frozen: boolean;
}
const LOOK: Look = { lines: "trail", clear: true, ground: false, start: true, frozen: false };

export interface FieldOptions {
  /** called when the pictures have arrived */
  onChange?: () => void;
}

/** Width of a disc, m, for how large a far one is drawn: the same for all, they differ by 3 %. */
const LIKE_LIFE = 0.211;
/** from the middle of the ring of a pulled landing to its edge, css pixels */
const RING = 22;
/** metres above the foot of the basket where the point of its marker is */
const FLAG_M = 1.7;

/**
 * The 3D field. Knows nothing about the page or the store: give it a state and it draws that moment. With
 * `smooth: false` the picture depends on the state alone, which is what a frame-by-frame video export needs.
 */
export class FieldScene {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly root = new Group();
  private readonly sky: Mesh;
  private readonly rig: CameraRig;
  private readonly grid: Grid;
  private readonly trees: Trees;
  private readonly large: Large[];
  private readonly land = new Land();
  private ground: GroundInput | null = null;
  private readonly target = basket();
  /** says where the basket is and how far, when there is one to throw at */
  private flag: ScreenSprite | null = null;
  /** the post the disc has to go round, when there is one, and the marker over it */
  private readonly posts = { left: mando(true), right: mando(false) };
  private post = this.posts.left;
  private postFlag: ScreenSprite | null = null;
  /** one shape per kind of disc, made when it is first thrown */
  private readonly shapes = new Map<string, DiscGeometry>();
  private readonly blobMaterial: MeshBasicMaterial;
  private readonly visuals = new Map<number, RunVisual>();
  private readonly holes = Array.from({ length: HOLES }, () => new Vector3());
  private readonly fan = new FanLines(this.root, this.holes);
  private readonly frozen = new Frozen(this.root);
  private readonly ring = pullRing(ORDER.badges - 2);
  private readonly tether = tether(ORDER.badges - 3);
  /** the room a pulled landing has: the cameras that frame throws hold all of it, and keep still */
  private room: Pulling["room"] | null = null;
  private shown: Pick<FieldState, "runs" | "active"> | null = null;
  private units: Units | null = null;
  private readonly pictures = new Pictures();
  private readonly paint = new Vector4(25, 0, 0, 0);
  private reflected: Texture;
  private photo: HTMLImageElement | undefined;
  /** where the discs are in the picture, pixels, and how much room each gets: no line is drawn there */
  private width = 1;
  private buttons: readonly Box[] = [];
  private height = 1;
  private readonly probe = new Vector3();

  /** Throws when WebGL is not available. */
  constructor(canvas: HTMLCanvasElement, options: FieldOptions) {
    // Asking for the context here avoids the error three.js logs when there is none.
    const context = canvas.getContext("webgl2", { antialias: true, alpha: false, stencil: true });
    if (!context) throw new Error("WebGL is not available");
    this.renderer = new WebGLRenderer({ canvas, context, antialias: true });
    this.renderer.setClearColor(HAZE);
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.toneMappingExposure = EXPOSURE;
    this.scene.fog = new FogExp2(new Color(HAZE).getHex(), 0.0016);
    this.scene.add(this.root);
    this.reflected = bakeReflections(this.renderer);
    this.scene.environment = this.reflected;
    this.scene.environmentIntensity = 2.3;
    const sun = new DirectionalLight(SUN_LIGHT, Math.PI);
    sun.position.copy(SUN);
    this.scene.add(sun);
    const sky = { value: skyTexture(this.pictures, (image) => (this.photo = image)) };
    this.trees = new Trees(this.root, this.pictures, sky, this.land);
    const { sky: dome, large } = addEnvironment(
      this.root,
      this.pictures,
      sky,
      this.trees.shade.texture,
      SHADE_AREA,
      this.paint,
      this.land,
      this.trees.wind,
    );
    this.sky = dome;
    this.large = [...large, ...this.trees.large];
    this.pictures.whenDone(() => {
      this.restore();
      options.onChange?.();
    });
    this.posts.right.visible = false;
    this.root.add(this.target, this.posts.left, this.posts.right);
    this.grid = new Grid(this.root, this.paint);
    this.blobMaterial = new MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false });
    this.rig = new CameraRig();
    this.root.add(this.ring.sprite, this.tether.sprite);
  }

  resize(
    width: number,
    height: number,
    pixelRatio: number,
    covered: Covered = { left: 0, right: 0, below: 0, buttons: [] },
  ): void {
    this.buttons = covered.buttons;
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    // clears the picture, so only when there is something to change
    const size = `${this.width} ${this.height} ${pixelRatio}`;
    if (size !== this.sized) {
      this.sized = size;
      this.renderer.setPixelRatio(pixelRatio);
      this.renderer.setSize(this.width, this.height, false);
    }
    this.rig.setSize(this.width, this.height, covered);
    if (this.shown) this.fit(this.shown);
  }

  /** Makes again what is drawn once and then kept: when the photos arrive, or the graphics memory was lost. */
  restore(): void {
    this.reflected.dispose();
    this.reflected = bakeReflections(this.renderer, this.photo);
    this.scene.environment = this.reflected;
    this.trees.invalidate();
  }

  /** Calls back when all photos of the field are in place. */
  whenReady(call: () => void): void {
    if (this.pictures.complete) call();
    else this.pictures.whenDone(call);
  }

  /** For a computer without a graphics chip: leaves out the standing grass and half of the wood, or brings them back. */
  simplify(on: boolean): void {
    for (const o of this.root.children) if (o.name === "plants") o.visible = !on;
    this.trees.thin(on);
  }

  /** Puts the large photographs in place of the small ones, as they arrive. */
  sharpen(arrived: () => void): void {
    void this.pictures.sharpen(this.renderer, this.large, arrived);
  }

  /** Waits until the graphics chip has done what it was told: reading one dot needs the whole picture. */
  finish(): void {
    const gl = this.renderer.getContext();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  }

  // --- the thrower ---
  private him: Figure | null = null;
  private motion: { of: Flight; with: Motion } | null = null;
  private gone = false;
  /** Fetches the thrower. The field is there without him. */
  async loadThrower(): Promise<void> {
    const figure = await loadFigure();
    if (this.gone) return figure.dispose();
    this.him = figure;
    figure.root.visible = false;
    this.root.add(figure.root);
  }
  /** Puts him in his place for this moment. Says where the cameras find him, and the disc while it is in his hand. */
  private placeThrower(state: FieldState): { onlooker: Onlooker; hand: Held | null } | null {
    const { him, land } = this;
    if (!him) return null;
    const { entry, flight } = state.active;
    him.root.visible = state.thrower === true && canThrow(entry.throw);
    if (!him.root.visible) return null;
    if (this.motion?.of !== flight)
      this.motion = {
        of: flight,
        with: new Motion(him.data.bones, flight, entry.throw, standing(land.shape)),
      };
    const motion = this.motion.with;
    const time = state.waits ? -motion.lead : state.runUp || state.time;
    const pose = motion.at(time);
    him.set(pose, motion.mirror, land.shape);
    const left = motion.mirror ? -1 : 1;
    const side = entry.throw.throwType === "forehand" ? -left : left;
    const world = (p: Vector3) => p.clone().setY(p.y * left);
    const { at, normal, phase } = pose.disc;
    return {
      onlooker: { time, at: world(pose.at[0]!), side: side > 0 ? 1 : -1 },
      hand: time < 0 ? { at: world(at), normal: world(normal), phase: phase * left } : null,
    };
  }

  // --- the landing as something to take hold of ---
  /** Where a place on the field is in the picture as it was drawn last, css pixels. */
  onScreen({ x, y }: { x: number; y: number }): { x: number; y: number } {
    const p = new Vector3(x, y, this.land.shape.height(x, y)).project(this.rig.camera);
    return { x: ((p.x + 1) / 2) * this.width, y: ((1 - p.y) / 2) * this.height };
  }
  groundAt(x: number, y: number): { x: number; y: number } | null {
    return this.rig.groundAt(x, y);
  }
  /** True when this point of the picture is on the landing marker of the selected throw, or this near. */
  isMarker(x: number, y: number, near: number): boolean {
    const v = this.shown && this.visuals.get(this.shown.active.entry.id);
    if (!v?.badge.sprite.visible) return false;
    const tip = this.onScreen(v.landing);
    const { width, height, sprite } = v.badge;
    const left = tip.x - sprite.center.x * width;
    const [dx, dy] = [Math.max(left - x, x - left - width, 0), Math.max(tip.y - y, y - tip.y - height, 0)];
    return Math.hypot(dx, dy) <= near;
  }

  // --- the visitor's own camera ---
  /** Changes the camera at once, so that the first move of a finger already counts. */
  setMode(mode: CameraMode, active: Run, time: number): void {
    this.rig.setMode(mode, active, time);
  }
  turn(dx: number, dy: number): void {
    this.rig.turn(dx, dy);
    this.clearView(false);
  }
  move(dx: number, dy: number): void {
    this.rig.move(dx, dy);
    this.clearView(false);
  }
  zoom(by: number): void {
    this.rig.zoom(by);
    this.clearView(false);
  }
  goTo(x: number, y: number): boolean {
    return this.rig.goTo(x, y);
  }
  /** Steps back, looking the same way, until every shown throw is in the picture. */
  showAll(): void {
    this.rig.showAll();
    this.clearView();
  }
  /** The next move of the camera glides. */
  glide(): void {
    this.rig.hold();
  }
  get viewpoint(): Viewpoint {
    return this.rig.viewpoint;
  }
  set viewpoint(v: Viewpoint) {
    this.rig.viewpoint = v;
    this.clearView();
  }
  private cleared = 0;
  /** Trees between the camera and the disc step aside: while it moves a few times a second, and at the end. */
  clearView(now = true): void {
    const at = performance.now();
    if (!this.shown || (!now && at - this.cleared < 200)) return;
    this.cleared = at;
    this.arrangeTrees(this.shown);
  }

  /** Draws the labels again, for when the web font arrives after the first picture. */
  redrawText(): void {
    this.grid.invalidate();
    forgetStamps();
    for (const v of this.visuals.values()) v.dispose();
    this.visuals.clear();
    this.shown = null;
  }

  /** Draws one moment. `dt` is the real time since the last call. Returns true while the camera is still moving. */
  render(state: FieldState, dt = 0, smooth = false): boolean {
    this.sync(state);
    const over = state.time >= this.end;
    this.rig.setPhase(state.whole || state.still ? "plan" : over ? "rest" : "flight");
    const thrown = this.placeThrower(state);
    const easing = this.rig.update(state.active, state.time, dt, smooth, thrown?.onlooker);
    const held = (v: RunVisual) =>
      !thrown?.hand || v.run.past ? null : v.run === state.active ? thrown.hand : "other";
    const { camera } = this.rig;
    this.sky.position.copy(camera.position);

    const perPixel = (2 * Math.tan((camera.fov * Math.PI) / 360)) / this.height;
    const chased = this.visuals.get(state.active.entry.id);
    const near = state.mode === "follow" && chased && chased.position.distanceTo(camera.position) < 6;
    const clear =
      (state.mode === "close" || near) && !state.whole && !over && chased
        ? 0.92 * chased.position.clone().sub(camera.position).dot(camera.getWorldDirection(this.probe))
        : 3.2;
    const chasing = !this.rig.resting && ["flight", "close", "follow"].includes(state.mode);
    const k = this.renderer.getPixelRatio();
    const look = state.look ?? LOOK;
    // on a phone everything is smaller, lines too
    const thick = Math.min(1, Math.max(0.74, Math.min(this.height, this.width) / 740));
    let hole = 0;
    const fan = state.fan?.run === state.active ? state.fan : null;
    for (const v of this.visuals.values()) {
      const other = fan !== null && v.run !== state.active;
      const big = v.run === state.active ? 1 : 0.85;
      const past = v.run.past === true;
      const secret = state.secret === true && !past && state.time < v.landsAt;
      const shown = v.run.entry.visible;
      const path = shown && look.lines !== "off";
      const drawn: Drawn = {
        path,
        whole: look.lines === "whole" && !secret,
        clear: look.clear ? thick : 0,
        ground: shown && look.ground,
        // in a camera that flies along it is only there for who asked to see whole lines
        start:
          path &&
          !fan &&
          (look.start || this.room !== null) &&
          !secret &&
          (!chasing || look.lines === "whole"),
        mark: shown && !other,
        pale: other,
      };
      // one that was thrown before lies where it stopped, with its whole line
      v.update(
        past ? v.end : state.time,
        state.exposure ?? 0,
        past || (state.whole ?? false),
        perPixel,
        clear,
        drawn,
        k,
        (at) => {
          // Life size, because big things look slow. Position and tilt stay true.
          const pixel = perPixel * Math.max(0.5, at.distanceTo(camera.position));
          return { scale: Math.max(1, enlarge(LIKE_LIFE / pixel) * big), pixel };
        },
        held(v),
      );
      const at = this.probe.copy(v.position).project(camera);
      this.holes[hole++]?.set(
        ((at.x + 1) / 2) * this.width * k,
        ((at.y + 1) / 2) * this.height * k,
        at.z < 1 ? Math.max(5, 0.75 * v.wide) * k : 0,
      );
    }
    for (; hole < HOLES; hole++) this.holes[hole]!.z = 0;
    this.fan.show(fan, this.land.shape, state.units, perPixel, thick, k);
    const own = this.visuals.get(state.active.entry.id);
    // big discs beside the flying one would make it look slow, so not while the camera flies along
    const still = look.frozen && !fan && state.secret !== true && (state.whole === true || over || !chasing);
    this.frozen.show(
      still && own && state.active.entry.visible ? state.active : null,
      state.whole || over || look.lines === "whole" ? Number.POSITIVE_INFINITY : state.time,
      (id) => this.shapeOf(id),
      { camera, perPixel, width: this.width, height: this.height, thick },
      own?.position,
    );
    this.placeRing(state.pull ?? null, state.active, perPixel);
    this.placeSprites(perPixel, state.mode);
    if (chased) this.trees.watch(chased.position);
    const { windMs, windFromDeg } = state.active.entry.air;
    const from = (windFromDeg * Math.PI) / 180;
    this.trees.blow(-windMs * Math.cos(from), windMs * Math.sin(from), state.time);
    this.trees.update(this.renderer);
    this.renderer.render(this.scene, camera);
    for (const v of this.retired.splice(0)) v.dispose();
    return easing;
  }

  dispose(): void {
    this.gone = true;
    this.him?.dispose();
    this.him?.root.removeFromParent();
    this.pictures.close();
    this.trees.dispose();
    for (const v of [...this.visuals.values(), ...this.retired]) v.dispose();
    this.fan.dispose();
    this.frozen.dispose();
    this.ring.dispose();
    this.tether.dispose();
    this.grid.dispose();
    this.flag?.dispose();
    this.postFlag?.dispose();
    for (const s of this.shapes.values()) s.dispose();
    this.reflected.dispose();
    forgetStamps();
    this.blobMaterial.map?.dispose();
    this.blobMaterial.dispose();
    this.root.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      o.geometry.dispose();
      for (const m of [o.material].flat() as (Material & { map?: { dispose(): void } | null })[]) {
        m.map?.dispose();
        m.dispose();
      }
    });
    this.renderer.dispose();
    // browsers allow only a few live contexts, so give this one back at once
    this.renderer.forceContextLoss();
  }

  /**
   * What is replaced goes after the next picture, not before it. The graphics chip forgets a kind of line with the last
   * one that is drawn so, and would have to learn it again for every step of a slider.
   */
  private readonly retired: RunVisual[] = [];
  private retire(v: RunVisual): void {
    v.hide();
    this.retired.push(v);
  }

  private shapeOf(discId: string): DiscGeometry {
    // weight and wear do not show
    const id = plainId(discId);
    let shape = this.shapes.get(id);
    if (!shape) {
      shape = discGeometry(discOf(id));
      this.shapes.set(id, shape);
    }
    return shape;
  }

  private sync({ runs: all, active, units, mode, time, secret = false, pull = null }: FieldState): void {
    if ((pull?.room ?? null) !== this.room) {
      this.room = pull?.room ?? null;
      if (this.shown) {
        this.fit(this.shown);
        this.rig.hold();
      }
    }
    if (all !== this.asked || active !== this.shown?.active) {
      this.asked = all;
      // one field, so only throws over this lie of the land. The maps and tables show all of them
      this.here = all.filter((r) => sameLand(r.entry.ground, active.entry.ground));
    }
    const runs = this.here;
    this.setGround(active.entry.ground);
    if (secret !== this.secret) {
      this.secret = secret;
      this.shown = null;
    }
    if (runs !== this.shown?.runs || active !== this.shown.active) {
      const live = new Set(runs.map((r) => r.entry.id));
      for (const [id, v] of this.visuals) {
        if (live.has(id)) continue;
        this.retire(v);
        this.visuals.delete(id);
      }
      const byDepth = [...runs].sort((a, b) => Number(a === active) - Number(b === active));
      byDepth.forEach((run, place) => {
        let v = this.visuals.get(run.entry.id);
        if (v?.run !== run) {
          if (v) this.retire(v);
          v = new RunVisual(
            run,
            this.root,
            this.shapeOf(run.entry.discId),
            this.blobMaterial,
            this.holes,
            this.land.shape,
          );
          this.visuals.set(run.entry.id, v);
        }
        v.setProminence(run === active, place);
      });
      this.shown = { runs, active };
      this.end = Math.max(
        ...runs.filter((r) => !r.past).map((r) => r.flight.samples[r.flight.samples.length - 1]!.t),
      );
      this.fit(this.shown);
      this.rig.hold();
      this.units = null;
    }
    if (units !== this.units) {
      this.grid.set(units, runs, active, this.land.shape, secret);
      this.units = units;
      const { basketM } = active.entry.ground;
      this.flag?.dispose();
      this.flag = basketM > 0 ? basketFlag(show("distance", units, basketM), ORDER.labels) : null;
      if (this.flag) this.root.add(this.flag.sprite);
      this.postFlag?.dispose();
      this.postFlag =
        active.entry.ground.mandoM > 0 ? mandoFlag(mandoLeft(active.entry.ground), ORDER.labels) : null;
      if (this.postFlag) this.root.add(this.postFlag.sprite);
    }
    if (this.rig.setMode(mode, active, time)) this.clearView();
  }
  private sized = "";
  private secret = false;

  private asked: readonly Run[] | null = null;
  private here: readonly Run[] = [];
  private setGround(ground: GroundInput): void {
    if (this.ground && sameLand(ground, this.ground) && ground.cover === this.ground.cover) return;
    this.ground = ground;
    const { land, root } = this;
    land.set(ground);
    for (const o of root.children) if (o.name === "hill") o.visible = !land.shape.flat;
    [this.target.position.x, this.target.position.y] = basketSpot(ground);
    plant(this.target, land.shape);
    this.post.visible = false;
    this.post = this.posts[mandoLeft(ground) ? "left" : "right"];
    this.post.visible = ground.mandoM > 0;
    this.post.position.set(ground.mandoM, -ground.mandoSideM, 0);
    plant(this.post, land.shape);
    this.trees.setWood(ground);
    this.trees.setWinter(isWinter(ground.cover));
    this.rig.setLand(land.shape, ground.basketM > 0 ? basketSpot(ground) : null);
  }

  private end = 0;
  private fit({ runs, active }: Pick<FieldState, "runs" | "active">): void {
    const flights = this.drawn({ runs, active });
    const paths = this.secret ? anyFlight(active.entry.throw.aimDeg) : flights.map(outline);
    this.rig.fit(this.room ? [this.corners(this.room)] : paths);
    this.arrangeTrees({ runs, active });
  }

  /** the ground a landing can be pulled over, last its middle: that is the way it all goes */
  private corners({ x, y }: Pulling["room"]): { x: number; y: number; z: number }[] {
    const { shape } = this.land;
    const at = (a: number, b: number) => ({ x: a, y: b, z: shape.height(a, b) });
    return [at(0, 0), ...x.flatMap((a) => y.map((b) => at(a, b))), at((x[0] + x[1]) / 2, (y[0] + y[1]) / 2)];
  }
  /** The ring where the disc should land, and a line to where it does land when that is another place. */
  private placeRing(pull: FieldState["pull"], active: Run, perPixel: number): void {
    const { ring, tether, land } = this;
    ring.sprite.visible = pull != null;
    tether.sprite.visible = false;
    if (!pull) return;
    const { x, y } = pull.to;
    ring.sprite.position.set(x, y, land.shape.height(x, y));
    ring.sprite.scale.set(ring.width * perPixel, ring.height * perPixel, 1);
    const [a, b] = [this.onScreen(pull.to), this.onScreen(this.visuals.get(active.entry.id)!.landing)];
    const long = Math.hypot(b.x - a.x, b.y - a.y) - RING;
    if (long < 6) return;
    const way = Math.atan2(a.y - b.y, b.x - a.x);
    tether.sprite.visible = true;
    tether.sprite.position.copy(ring.sprite.position);
    tether.sprite.material.rotation = way;
    // it begins at the edge of the ring
    tether.sprite.center.set(-RING / long, 0.5);
    tether.sprite.scale.set(long * perPixel, tether.height * perPixel, 1);
  }

  /** every flight there is a line for, the one the selected throw started as included */
  private drawn({ runs, active }: Pick<FieldState, "runs" | "active">): Flight[] {
    const flights: Flight[] = runs.map((r) => r.flight);
    if (active.start && sameLand(active.entry.ground, active.entry.start.ground)) flights.push(active.start);
    return flights;
  }

  private arrangeTrees({ runs, active }: Pick<FieldState, "runs" | "active">): void {
    const flights = this.drawn({ runs, active });
    const { eye } = this.rig;
    const fromTee = flights.flatMap((f) =>
      f.samples.filter((_, i) => i % 25 === 0).map((p): Sight => [eye, new Vector3(p.x, p.y, p.z)]),
    );
    this.trees.arrange(
      flights,
      [...fromTee, ...this.rig.sights(active.flight, flights)],
      this.rig.overviewSights(flights),
    );
  }

  /** Sizes labels and badges for the screen and stacks badges that share a spot. */
  private placeSprites(perPixel: number, mode: CameraMode): void {
    const taken: Box[] = [...this.buttons];
    const place = (item: ScreenSprite, at: Vector3): Box | null => {
      item.sprite.scale.set(item.width * perPixel, item.height * perPixel, 1);
      const p = this.probe.copy(at).project(this.rig.camera);
      if (p.z > 1 || Math.abs(p.x) > 1.05 || Math.abs(p.y) > 1.1) return null;
      const x = ((p.x + 1) / 2) * this.width - item.sprite.center.x * item.width;
      const bottom = ((1 - p.y) / 2) * this.height + item.sprite.center.y * item.height;
      return { x, y: bottom - item.height, w: item.width, h: item.height };
    };

    const badges = [...this.visuals.values()].sort(
      (a, b) => b.badge.sprite.renderOrder - a.badge.sprite.renderOrder,
    );
    for (const { badge, lead, landing, landed } of badges) {
      badge.sprite.visible = false;
      lead.sprite.visible = false;
      if (!landed) continue;
      badge.sprite.position.copy(landing);
      badge.sprite.center.set(0.5, 1);
      const box = place(badge, landing);
      badge.sprite.visible = box !== null;
      if (!box) continue;
      // Aside, never up or down: the height in the picture says how far it went
      const aside = stepAside(box, taken, this.width);
      box.x += aside;
      badge.sprite.center.x = 0.5 - aside / badge.width;
      taken.push(box);
      if (Math.abs(aside) < badge.width / 2) continue;
      lead.sprite.position.copy(landing);
      lead.sprite.center.set(aside > 0 ? 0 : 1, 0.5);
      lead.sprite.scale.set(Math.abs(aside) * perPixel, lead.height * perPixel, 1);
      lead.sprite.visible = true;
    }
    // no distance behind the ring. The marker itself may be in it
    if (this.ring.sprite.visible) {
      const { x, y } = this.onScreen(this.ring.sprite.position);
      const { width: w, height: h } = this.ring;
      taken.push({ x: x - w / 2, y: y - h / 2, w, h });
    }
    if (this.fan.open) this.fan.placeLabels(place, taken, this.width, this.pathsOnScreen());
    for (const [flag, { x, y, z }, high] of [
      [this.flag, this.target.position, FLAG_M],
      [this.postFlag, this.post.position, MANDO_M + 0.2],
    ] as const) {
      if (!flag) continue;
      const { sprite } = flag;
      const box = place(flag, sprite.position.set(x, y, z + high));
      // the disc is what the eye follows: the marker makes room for it
      const disc = this.holes.find((h) => {
        if (!box || h.z === 0) return false;
        const k = this.renderer.getPixelRatio();
        const at = { x: h.x / k - 6, y: this.height - h.y / k - 6, w: 12, h: 12 };
        return overlap(at, box, 0);
      });
      sprite.visible = box !== null && !disc && !this.buttons.some((b) => overlap(b, box, 0));
      if (sprite.visible) taken.push(box!);
    }
    this.placeLabels(place, taken, mode);
  }

  /** Picks the spot on the arcs where most labels are readable. Keeps the current one unless another is clearly better. */
  private placeLabels(
    place: (item: ScreenSprite, at: Vector3) => Box | null,
    taken: readonly Box[],
    mode: CameraMode,
  ): void {
    const { grid } = this;
    // while the camera follows a disc labels would jump from side to side
    const search = mode === "stay" || this.rig.resting;
    const paths = search ? this.pathsOnScreen() : [];
    const layouts = (grid.labels[0]?.spots ?? []).map((_, spot) => {
      const used = [...taken];
      return grid.labels.map(({ item, spots }) => {
        const box = this.inSight(spots[spot]!) ? place(item, spots[spot]!) : null;
        if (
          !box ||
          box.x < 0 ||
          box.y < 0 ||
          box.x + box.w > this.width ||
          used.some((t) => overlap(t, box, 3))
        )
          return false;
        if (paths.some(([x, y]) => x > box.x && x < box.x + box.w && y > box.y && y < box.y + box.h))
          return false;
        used.push(box);
        return true;
      });
    });
    const score = layouts.map((l) => l.filter(Boolean).length);
    const best = score.indexOf(Math.max(...score));
    if (!search) grid.spot = 0;
    else if (score[best]! > score[grid.spot]! + 1 || score[grid.spot] === 0) grid.spot = best;
    grid.labels.forEach(({ item, spots }, i) => {
      item.sprite.position.copy(spots[grid.spot]!);
      item.sprite.visible = layouts[grid.spot]![i]!;
    });
  }

  /** False for a place behind a hill, or down in a valley behind its edge. */
  private inSight(at: Vector3): boolean {
    const { shape } = this.land;
    if (shape.flat) return true;
    const from = this.rig.camera.position;
    for (let f = 0.04; f < 0.97; f += 0.04) {
      const [x, y] = [from.x + f * (at.x - from.x), from.y + f * (at.y - from.y)];
      if (from.z + f * (at.z + 0.3 - from.z) < shape.height(x, y)) return false;
    }
    return true;
  }

  private pathsOnScreen(): [number, number][] {
    const out: [number, number][] = [];
    for (const { points } of this.visuals.values())
      for (let i = 0; i < points.length; i += 3) {
        const p = this.probe.set(points[i]!, points[i + 1]!, points[i + 2]!).project(this.rig.camera);
        if (p.z < 1) out.push([((p.x + 1) / 2) * this.width, ((1 - p.y) / 2) * this.height]);
      }
    for (const at of this.fan.points()) {
      const p = at.project(this.rig.camera);
      if (p.z < 1) out.push([((p.x + 1) / 2) * this.width, ((1 - p.y) / 2) * this.height]);
    }
    return out;
  }
}

/** About 150 points of a flight, for a picture that has to hold it. */
function outline({ samples }: Flight): Place[] {
  const step = Math.max(1, Math.floor(samples.length / 150));
  return samples.filter((_, i) => i % step === 0);
}
/** Room for any ordinary throw in this direction: a frame that fits the flight would tell where it goes. */
function anyFlight(aimDeg: number): Place[][] {
  return [-17, 17].map((off) => {
    const a = (-(aimDeg + off) * Math.PI) / 180;
    return [
      { x: 60 * Math.cos(a), y: 60 * Math.sin(a), z: 14 },
      { x: 140 * Math.cos(a), y: 140 * Math.sin(a), z: 0 },
    ];
  });
}

/** What glossy plastic mirrors: the sky, the sun and the grass. */
function bakeReflections(renderer: WebGLRenderer, sky?: HTMLImageElement): Texture {
  const source = reflections(sky);
  const baker = new PMREMGenerator(renderer);
  const { texture } = baker.fromEquirectangular(source);
  baker.dispose();
  source.dispose();
  return texture;
}

function blobTexture(): CanvasTexture {
  const [canvas, ctx] = makeCanvas(64, 64);
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgb(10 18 6 / 0.85)");
  g.addColorStop(0.72, "rgb(10 18 6 / 0.8)");
  g.addColorStop(1, "rgb(10 18 6 / 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new CanvasTexture(canvas);
}
