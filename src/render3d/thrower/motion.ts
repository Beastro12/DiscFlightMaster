import { Matrix4, Quaternion, Vector3 } from "three";
import type { Flight, ThrowInput } from "../../physics";
import backhand from "./backhand.json";
import forehand from "./forehand.json";
import { leadOf, RUN_UP, SOFT } from "./timing";

/**
 * How a good player throws: where every joint is at any moment before and after the release. Pure calculation.
 * All of it in metres, x to the target, y to the left, z up, the disc leaves at time 0.
 */

/** A bone of the figure: where it starts when the figure stands with its arms out, x to its left, y up, z ahead. */
export interface Bone {
  name: string;
  parent: number;
  at: readonly [number, number, number];
  tip: readonly [number, number, number];
}
/** Where every bone is and how it is turned, in the same order as the bones. */
export interface Pose {
  at: Vector3[];
  turn: Quaternion[];
  /** the disc in the hand, while it is there */
  disc: { at: Vector3; normal: Vector3; phase: number };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** 0 before `a`, 1 after `b`, soft in between */
const soft = (v: number, a: number, b: number) => {
  const f = clamp((v - a) / (b - a), 0, 1);
  return f * f * (3 - 2 * f);
};
const UP = new Vector3(0, 0, 1);
const v3 = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);

// --- the filmed throw ---
type Joint = "n" | `${"s" | "e" | "w" | "h" | "k" | "a" | "t"}${"R" | "L"}`;
type Joints = Record<Joint, Vector3>;
interface Film {
  joints: string[];
  ms: number[];
  mm: number[][];
  look: number[];
  nod: number[];
}
interface Body {
  joints: Joints;
  /** where the face points: degrees to the left of the target, and up */
  look: number;
  nod: number;
}
/** One number per key position, blended by a curve that passes through all of them without a kink. */
function between(film: Film, ms: number, of: (i: number) => number): number {
  const { ms: at } = film;
  const last = at.length - 1;
  const t = clamp(ms, at[0]!, at[last]!);
  let i = 0;
  while (i < last - 1 && at[i + 1]! <= t) i++;
  const [a, b] = [at[i]!, at[i + 1]!];
  const h = b - a;
  const f = (t - a) / h;
  const [p, q] = [of(i), of(i + 1)];
  const slope = (j: number) => {
    const [l, r] = [Math.max(0, j - 1), Math.min(last, j + 1)];
    return (of(r) - of(l)) / (at[r]! - at[l]!);
  };
  const [f2, f3] = [f * f, f * f * f];
  return (
    p * (2 * f3 - 3 * f2 + 1) +
    q * (3 * f2 - 2 * f3) +
    h * (slope(i) * (f3 - 2 * f2 + f) + slope(i + 1) * (f3 - f2))
  );
}
function bodyAt(film: Film, s: number): Body {
  const ms = s * 1000;
  const joints = {} as Joints;
  film.joints.forEach((name, j) => {
    const axis = (k: number) => between(film, ms, (i) => film.mm[i]![3 * j + k]!) / 1000;
    joints[name as Joint] = v3(axis(0), axis(1), axis(2));
  });
  return {
    joints,
    look: between(film, ms, (i) => film.look[i]!),
    nod: between(film, ms, (i) => film.nod[i]!),
  };
}

// --- turning bones ---
/** The turn that has these two directions as its left and up. The second gives way where they are not square. */
function facing(left: Vector3, up: Vector3): Quaternion {
  const x = left.clone().normalize();
  const z = x.clone().cross(up).normalize();
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, z.clone().cross(x), z));
}
/** The turn that brings direction `a` with side `b` to direction `c` with side `d`. */
function bring(a: Vector3, b: Vector3, c: Vector3, d: Vector3): Quaternion {
  const frame = (p: Vector3, q: Vector3) => {
    const x = p.clone().normalize();
    const z = x.clone().cross(q).normalize();
    return new Matrix4().makeBasis(x, z.clone().cross(x), z);
  };
  return new Quaternion().setFromRotationMatrix(frame(c, d).multiply(frame(a, b).transpose()));
}

/** Release of a throw, in the world of a right hand: the body never has to know of the left one. */
interface Release {
  at: Vector3;
  v: Vector3;
  normal: Vector3;
  /** rad/s, positive is counter-clockwise from above */
  spin: number;
  phase: number;
  /** direction over the ground, radians to the left */
  way: number;
}
/** from the rim in the palm to the middle of the disc, and from there to the wrist, metres */
const RIM = 0.088;
const PALM = 0.105;

/** from the hip to the ankle with a straight knee, metres */
const LEG = 0.9;

/** the last moment in the hand, in which the disc slips out of the fingers, seconds */
const SLIP = 0.025;

/** the speed of the filmed throw, m/s: slower throws swing slower */
const FILMED = 27;

/** a soft throw starts with the disc at the chest, as the film shows it here, and reaches back until `BACK`, seconds */
const CHEST = -0.07;
const BACK = -0.45;
/** from here on both feet stand in the film */
const PLANTED = -0.2;

export class Motion {
  private readonly r: Release;
  private readonly film: Film;
  private readonly side: 1 | -1;
  private readonly soft: boolean;
  private readonly pace: number;
  /** what the filmed hand lacks at the release: place and speed */
  private readonly gap: { stand: Vector3; up: number; rest: Vector3; v: Vector3; turn: number; spin: number };
  /** what he stands on at the release */
  private readonly floor: number;
  private readonly lower: number;
  private readonly lean: Quaternion;
  private readonly hand: number;
  readonly lead: number;
  /** the whole throw as in a mirror, for the other hand */
  readonly mirror: boolean;

  constructor(
    readonly bones: readonly Bone[],
    flight: Flight,
    input: ThrowInput,
    /** height of the ground under the feet, in the world of the field */
    private readonly ground: (x: number, y: number) => number = () => 0,
  ) {
    const s = flight.samples[0]!;
    this.mirror = input.hand === "left";
    this.film = input.throwType === "forehand" ? forehand : backhand;
    // where the middle of the disc lies from the hand at the release: a backhand has it on the left, a forehand on the right
    this.side = input.throwType === "forehand" ? -1 : 1;
    const m = this.mirror ? -1 : 1;
    this.r = {
      at: v3(s.x, m * s.y, s.z),
      v: v3(s.vx, m * s.vy, s.vz),
      normal: v3(s.nx, m * s.ny, s.nz).normalize(),
      spin: m * s.spin,
      phase: m * s.phase,
      way: Math.atan2(m * s.vy, s.vx),
    };
    this.hand = bones.findIndex((b) => b.name === "hand_r");
    this.floor = ground(s.x - 0.5, s.y);
    this.soft = input.speedMs < SOFT;
    this.lead = leadOf(input);
    this.pace = clamp(input.speedMs / FILMED, 0.5, 1.15);
    // he bends with the disc: about half of the hyzer comes from the hips
    const side = this.r.normal.clone().applyAxisAngle(UP, -this.r.way);
    const tilt = clamp(Math.atan2(side.y, side.z), -0.6, 0.9);
    this.lean = new Quaternion().setFromAxisAngle(v3(1, 0, 0), -0.5 * tilt);
    this.lower = 0;
    this.gap = { stand: v3(), up: 0, rest: v3(), v: v3(), turn: 0, spin: 0 };
    // the legs take a part of the height, the arm the rest
    this.lower = clamp((this.r.at.z - this.grip(0).at.z) * 0.55, -0.32, 0.05);
    const want = this.held();
    this.gap.turn = wrap(want.turn - this.grip(0).turn);
    // the man stands where the disc has to leave. A straight arm may not reach, so this takes a few rounds
    for (let i = 0; i < 4; i++) {
      const lack = want.at.clone().sub(this.draw(0).rim);
      this.gap.up += lack.z;
      this.gap.stand.add(lack.setZ(0));
    }
    this.gap.rest = want.at.clone().sub(this.draw(0).rim);
    const dt = 1e-3;
    const around = () => [this.draw(-dt), this.draw(dt)] as const;
    // the spin first: the hand turns with the disc, and that moves the rim
    const [a, b] = around();
    this.gap.spin = this.r.spin - wrap(b.turn - a.turn) / (2 * dt);
    const [c, d] = around();
    this.gap.v = want.v.clone().sub(d.rim.sub(c.rim).divideScalar(2 * dt));
  }

  /** The rim in the hand at the release, as the flight needs it: in the frame of the throw. */
  private held() {
    const { v, normal, spin, at, way } = this.r;
    const back = (p: Vector3) => p.clone().applyAxisAngle(UP, -way);
    const n = back(normal);
    const turn = (this.side * Math.PI) / 2;
    const out = this.direction(turn);
    const spun = n.clone().multiplyScalar(spin).cross(out).multiplyScalar(RIM);
    return { at: v3(0, 0, at.z).addScaledVector(out, -RIM), v: back(v).sub(spun), turn };
  }
  /** A direction in the plane of the disc, this far to the left of the way it flies. */
  private direction(turn: number): Vector3 {
    const n = this.r.normal.clone().applyAxisAngle(UP, -this.r.way);
    const ahead = v3(1, 0, 0).addScaledVector(n, -n.x).normalize();
    const left = n.cross(ahead);
    return ahead.multiplyScalar(Math.cos(turn)).addScaledVector(left, Math.sin(turn));
  }

  /** The moment in the film for this moment of the throw. */
  private filmTime(t: number): number {
    // the run-up is the same for every throw, the swing at the end is as quick as the disc
    const at = this.filmed(t);
    if (!this.soft) return Math.max(-RUN_UP, at);
    // from a stand: he reaches back from the chest and throws
    if (t > BACK) return at;
    const reach = this.filmed(BACK);
    return CHEST + (reach - CHEST) * soft(t, -this.lead, BACK);
  }
  private filmed(t: number): number {
    return t * (this.pace + (1 - this.pace) * soft(Math.abs(t), 0.3, 1));
  }

  /** The body as filmed, bent for this throw. */
  private body(t: number): Body {
    const film = this.filmTime(t);
    const body = bodyAt(this.film, film);
    const j = body.joints;
    for (const p of Object.values(j)) p.z += this.floor;
    if (this.soft && (t < BACK || film < PLANTED)) {
      const planted = bodyAt(this.film, PLANTED).joints;
      for (const name of ["aR", "tR", "aL", "tL"] as const) j[name].copy(planted[name]).z += this.floor;
    }
    const k = soft(film, -0.75, -0.25) * (1 - soft(t, 0.25, 0.9));
    const hip = j.hR.clone().add(j.hL).multiplyScalar(0.5);
    const lean = new Quaternion().slerp(this.lean, k);
    for (const name of ["n", "sR", "sL", "eR", "eL", "wR", "wL"] as const)
      j[name].sub(hip).applyQuaternion(lean).add(hip);
    for (const name of ["n", "sR", "sL", "eR", "eL", "wR", "wL", "hR", "hL"] as const)
      j[name].z += this.lower * k;
    return body;
  }

  /** The rim in the filmed hand: where it is and which way the middle of the disc lies from it. */
  private grip(t: number, body = this.body(t)): { at: Vector3; turn: number } {
    const { eR, wR } = body.joints;
    const n = this.r.normal.clone().applyAxisAngle(UP, -this.r.way);
    const fore = wR.clone().sub(eR);
    const ahead = this.direction(0);
    const left = this.direction(Math.PI / 2);
    const turn = Math.atan2(fore.dot(left), fore.dot(ahead));
    const fingers = fore.addScaledVector(n, -fore.dot(n)).normalize();
    return { at: wR.clone().addScaledVector(fingers, PALM), turn: turn + (this.side * Math.PI) / 2 };
  }

  /** How much of what is missing at the release is made up for at this moment, and how much of the speed. */
  private make(t: number, long: number, quick: number): [number, number] {
    const a = 1 - soft(Math.abs(t), 0, long);
    const s = Math.abs(t) / quick;
    return [a, s < 1 ? t * (1 - s) ** 2 * (1 + 2 * s) : 0];
  }

  /** The body at this moment in the frame of the throw, and the rim in its hand. */
  private draw(t: number) {
    const body = this.body(t);
    const j = body.joints;
    const grip = this.grip(t, body);
    const { stand, up } = this.gap;
    for (const p of Object.values(j)) p.add(stand);
    // on a slope one foot stands higher than the other
    for (const s of ["R", "L"] as const) {
      const { x, y } = this.home(j[`a${s}`].clone());
      const rise = this.ground(x, this.mirror ? -y : y) - this.floor;
      j[`a${s}`].z += rise;
      j[`t${s}`].z += rise;
    }
    // no leg is longer than it is: then the hips come down
    for (const s of ["R", "L"] as const) {
      const [hip, ankle] = [j[`h${s}`], j[`a${s}`]];
      const flat = Math.hypot(hip.x - ankle.x, hip.y - ankle.y);
      const high = Math.sqrt(Math.max(0, LEG * LEG - flat * flat));
      const down = hip.z - ankle.z - high;
      if (down > 0)
        for (const name of ["n", "sR", "sL", "eR", "eL", "wR", "wL", "hR", "hL"] as const) j[name].z -= down;
    }
    const [place] = this.make(t, t < 0 ? 0.3 / this.pace : 0.25, 1);
    const wrist = j.wR.clone().add(v3(0, 0, up * place));
    const [turned, spun] = this.make(t, t < 0 ? 0.16 / this.pace : 0.12, 0.06);
    const turn = grip.turn + this.gap.turn * turned + this.gap.spin * spun;
    const normal = this.r.normal.clone().applyAxisAngle(UP, -this.r.way);
    // the hand follows the disc as far as a wrist bends. The rest turns between the fingers
    const bent = 1.1 * Math.tanh(wrap(turn - grip.turn) / 1.1);
    const fingers = this.direction(grip.turn + bent - (this.side * Math.PI) / 2);
    const pose = this.build(body, wrist, fingers, this.side > 0 ? normal : this.direction(turn), t);
    // where the hand got to: an arm is only so long
    const rim = pose.at[this.hand]!.clone().addScaledVector(fingers, PALM);
    return { pose, rim, turn };
  }
  /** From the frame of the throw into the field. */
  private home(p: Vector3): Vector3 {
    return p.applyAxisAngle(UP, this.r.way).add(v3(this.r.at.x, this.r.at.y, 0));
  }

  /** Everything at this moment, in the world of the field. */
  at(t: number): Pose {
    const { pose, rim, turn } = this.draw(t);
    // the hand keeps the speed of its own swing. What the disc needs beyond that it gets while it slips out of the grip
    const [, slip] = this.make(t, 1, SLIP);
    const [rest] = this.make(t, 0.15, 1);
    const disc = rim
      .addScaledVector(this.gap.rest, rest)
      .addScaledVector(this.gap.v, slip)
      .addScaledVector(this.direction(turn), RIM);
    for (const p of [...pose.at, disc]) this.home(p);
    const way = new Quaternion().setFromAxisAngle(UP, this.r.way);
    for (const q of pose.turn) q.premultiply(way);
    return {
      ...pose,
      disc: {
        at: disc,
        normal: this.r.normal.clone(),
        phase: this.r.phase + turn - (this.side * Math.PI) / 2,
      },
    };
  }

  /** Lays the bones along the joints. */
  private build(body: Body, held: Vector3, fingers: Vector3, thumb: Vector3, t: number): Omit<Pose, "disc"> {
    const { bones } = this;
    const j = body.joints;
    const at: Vector3[] = [];
    const turn: Quaternion[] = [];
    const index = (name: string) => bones.findIndex((b) => b.name === name);
    const rest = (name: string) => v3(...bones[index(name)]!.at);
    const tip = (name: string) => v3(...bones[index(name)]!.tip);
    const along = (name: string) => tip(name).sub(rest(name));
    /** sets a bone: its turn, and its place from its parent unless given */
    const set: Setter = (name, q, place) => {
      const i = index(name);
      const { parent } = bones[i]!;
      turn[i] = q;
      at[i] =
        place?.clone() ??
        rest(name)
          .sub(v3(...bones[parent]!.at))
          .applyQuaternion(turn[parent]!)
          .add(at[parent]!);
      return at[i]!;
    };

    // trunk
    const hip = j.hR.clone().add(j.hL).multiplyScalar(0.5);
    const chest = j.sR.clone().add(j.sL).multiplyScalar(0.5);
    const spine = chest.clone().sub(hip).normalize();
    const low = facing(j.hL.clone().sub(j.hR), spine.clone().lerp(UP, 0.35));
    const high = facing(j.sL.clone().sub(j.sR), spine);
    const sockets = rest("thigh_l").add(rest("thigh_r")).multiplyScalar(0.5).sub(rest("pelvis"));
    set("pelvis", low, hip.sub(sockets.applyQuaternion(low)));
    set("spine_01", low.clone().slerp(high, 0.35));
    set("spine_02", low.clone().slerp(high, 0.7));
    set("spine_03", high);
    // the face looks where his looked, as far as a neck turns
    const level = new Quaternion().setFromAxisAngle(UP, (body.look * Math.PI) / 180);
    const head = level
      .multiply(new Quaternion().setFromAxisAngle(v3(0, 1, 0), (-body.nod * Math.PI) / 180))
      .multiply(facing(v3(0, 1, 0), UP));
    const most = 1.25;
    const far = high.angleTo(head);
    if (far > most) head.copy(high.clone().slerp(head, most / far));
    set("neck_01", high.clone().slerp(head, 0.4));
    set("head", head);

    // legs: the feet stand where they stood
    for (const [s, L] of [
      ["r", "R"],
      ["l", "L"],
    ] as const) {
      const ankle = j[`a${L}`];
      const toe = along(`foot_${s}`);
      const ahead = j[`t${L}`].clone().sub(ankle);
      // a knee bends the way the foot points, the more so the less it is bent
      const knee = j[`k${L}`].clone().addScaledVector(ahead, 0.2);
      this.limb(set, rest, [`thigh_${s}`, `calf_${s}`, `foot_${s}`], knee, ankle, low);
      const foot = bring(toe, v3(0, 1, 0), ahead, UP);
      set(`foot_${s}`, foot, ankle.clone());
      set(`ball_${s}`, foot.clone());
    }

    // arms: the shoulder gives a little, the elbow bends to where his was
    for (const [s, L] of [
      ["r", "R"],
      ["l", "L"],
    ] as const) {
      const collar = `clavicle_${s}`;
      const from = set(collar, high.clone());
      const line = rest(`upperarm_${s}`).sub(rest(collar)).applyQuaternion(high);
      const give = new Quaternion().setFromUnitVectors(
        line.clone().normalize(),
        j[`s${L}`].clone().sub(from).normalize(),
      );
      const angle = 2 * Math.acos(clamp(Math.abs(give.w), 0, 1));
      turn[index(collar)] = new Quaternion().slerp(give, Math.min(1, 0.45 / (angle || 1))).multiply(high);
      // an elbow hangs down and away from the body, the more so the less the film shows of it
      const out = L === "R" ? -1 : 1;
      const easy = v3(0.4 * out, -0.8, -0.35).applyQuaternion(high);
      const elbow = j[`e${L}`].clone().addScaledVector(easy, 0.07);
      const wrist = L === "R" ? held : j.wL;
      const end = this.limb(
        set,
        rest,
        [`upperarm_${s}`, `lowerarm_${s}`, `hand_${s}`],
        elbow,
        wrist,
        turn[index(collar)]!,
      );
      const arm = turn[index(`lowerarm_${s}`)]!;
      let hand = arm.clone();
      if (L === "R") {
        // backhand: thumb on top of the disc. Forehand: palm up, thumb to the outside
        const ahead = rest("middle_01_r").sub(rest("hand_r"));
        const thumbRest = rest("index_01_r").sub(rest("pinky_01_r"));
        const held = bring(ahead, thumbRest, fingers, thumb);
        const open = soft(t, 0.06, 0.35);
        hand = held.slerp(arm, open);
      }
      // the forearm turns with the hand: at the elbow not at all, at the wrist all of it
      const length = rest(`hand_${s}`).sub(rest(`lowerarm_${s}`));
      const hinge = at[index(`lowerarm_${s}`)]!;
      set(part(`lowerarm_${s}`, "half"), twist(arm, hand, length, 0.5), hinge);
      set(part(`lowerarm_${s}`, "end"), twist(arm, hand, length, 1), hinge);
      set(`hand_${s}`, hand, end);
      const grip = L === "R" ? 1 - 0.75 * soft(t, 0, 0.12) : 0.25;
      for (const finger of ["thumb", "index", "middle", "ring", "pinky"] as const)
        for (const k of [1, 2, 3] as const) {
          const name = `${finger}_0${k}_${s}`;
          const bone = bones[index(name)]!;
          const mother = turn[bone.parent]!.clone();
          // fingers close round the axis from the little finger to the index
          const axis = rest(`index_01_${s}`)
            .sub(rest(`pinky_01_${s}`))
            .normalize();
          // a forehand holds the disc on two straight fingers
          const straight =
            finger === "thumb" || (this.side < 0 && (finger === "index" || finger === "middle"));
          const curl = straight ? 0.1 * grip : [0.75, 1.05, 0.7][k - 1]! * grip;
          const sign = s === "r" ? -1 : 1;
          set(name, mother.multiply(new Quaternion().setFromAxisAngle(axis, sign * curl)));
        }
    }
    return { at, turn };
  }

  /**
   * Two bones from a joint to a goal, bent towards `middle`. Returns where the limb really ends.
   * An arm also turns about its own length, little by little: `root` is how the trunk would carry it along.
   */
  private limb(
    set: Setter,
    rest: (name: string) => Vector3,
    [upper, lower, end]: readonly [string, string, string],
    middle: Vector3,
    goal: Vector3,
    root: Quaternion,
  ): Vector3 {
    const [a, b, c] = [rest(upper), rest(lower), rest(end)];
    const [u, l] = [b.clone().sub(a), c.clone().sub(b)];
    const [lu, ll] = [u.length(), l.length()];
    const from = set(upper, new Quaternion());
    const way = goal.clone().sub(from);
    const most = lu + ll;
    // nor does it fold up completely
    let far = clamp(way.length(), 0.34 * most, most * 0.999);
    // an arm gets straight slowly: the last tenth of its length takes twice as much way. A foot has to stay where it is
    const over = way.length() - 0.88 * most;
    if (upper.startsWith("upperarm") && over > 0)
      far = 0.88 * most + 0.11 * most * Math.tanh(over / (0.11 * most));
    way.normalize();
    const pole = middle.clone().sub(from);
    pole.addScaledVector(way, -pole.dot(way)).normalize();
    const cos = (lu * lu + far * far - ll * ll) / (2 * lu * far);
    const out = lu * Math.sqrt(Math.max(0, 1 - cos * cos));
    const joint = from
      .clone()
      .addScaledVector(way, lu * cos)
      .addScaledVector(pole, out);
    const last = from.clone().addScaledVector(way, far);
    const [du, dl] = [joint.clone().sub(from), last.clone().sub(joint)];
    // the hinge stands square on both bones, in the figure at rest and in the throw
    const hinge = pole.clone().cross(way);
    const bent = bring(u, u.clone().cross(l), du, hinge);
    const carried = swing(root, u, du);
    // a limb that is nearly straight has no hinge to see: there it simply hangs on the trunk
    const k = soft(out, 0.015, 0.07);
    const full = twist(carried, bent, u, k, 1.6);
    set(upper, full, from);
    set(lower, swing(full, l, dl), joint);
    if (this.has(part(upper, "root"))) {
      set(part(upper, "root"), carried, from);
      set(part(upper, "half"), twist(carried, full, u, 0.5), from);
    }
    return last;
  }
  private has(name: string): boolean {
    return this.bones.some((b) => b.name === name);
  }
}

type Setter = (name: string, q: Quaternion, place?: Vector3) => Vector3;
/** "upperarm_r" and "half" make "upperarm_half_r" */
const part = (name: string, which: string): string => `${name.slice(0, -2)}_${which}${name.slice(-2)}`;
/** Turns `q` the shortest way until the direction `a` of the figure at rest points along `to`. */
function swing(q: Quaternion, a: Vector3, to: Vector3): Quaternion {
  const now = a.clone().applyQuaternion(q).normalize();
  return new Quaternion().setFromUnitVectors(now, to.clone().normalize()).multiply(q);
}
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
/** Turns `from` about its own length towards `to`, by this share. */
function twist(from: Quaternion, to: Quaternion, axis: Vector3, share: number, most = 7): Quaternion {
  const a = axis.clone().normalize();
  const angle = clamp(twisted(from, to, axis), -most, most);
  return from.clone().multiply(new Quaternion().setFromAxisAngle(a, share * angle));
}
/** How far one is turned against the other about their own length, radians. */
export function twisted(from: Quaternion, to: Quaternion, axis: Vector3): number {
  const d = from.clone().invert().multiply(to);
  const a = axis.clone().normalize();
  return wrap(2 * Math.atan2(a.x * d.x + a.y * d.y + a.z * d.z, d.w));
}
