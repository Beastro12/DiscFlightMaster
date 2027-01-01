import { readFileSync } from "node:fs";
import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { discOf } from "../../src/data/discs/own";
import { simulate, type ThrowInput, terrain } from "../../src/physics";
import { standing } from "../../src/render3d/environment";
import { flightFilm } from "../../src/render3d/film";
import { readFigure } from "../../src/render3d/thrower/figure";
import { Motion, type Pose } from "../../src/render3d/thrower/motion";
import { canThrow, leadOf, SOFT } from "../../src/render3d/thrower/timing";
import { DEFAULT_AIR, DEFAULT_GROUND, STARTER_THROW } from "../../src/state/fields";
import { sampleAt } from "../../src/state/sampling";

const file = readFileSync("src/render3d/thrower/figure.bin");
const { bones } = readFigure(
  file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer,
);
const bone = (name: string) => bones.findIndex((b) => b.name === name);
const DEG = Math.PI / 180;

/** The same throws every time: every setting somewhere in its range. */
function mixed(count: number): ThrowInput[] {
  let seed = 7;
  const next = (lo: number, hi: number) => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return lo + ((hi - lo) * seed) / 2147483648;
  };
  return Array.from({ length: count }, (_, i) => ({
    ...STARTER_THROW,
    hand: i % 2 ? "left" : "right",
    throwType: i % 4 < 2 ? "backhand" : "forehand",
    speedMs: next(10, 36),
    spinRpm: next(400, 1700),
    hyzerDeg: next(-40, 45),
    noseDeg: next(-8, 10),
    launchDeg: next(-5, 25),
    aimDeg: next(-30, 30),
    heightM: next(0.45, 1.95),
  }));
}
const throwOf = (t: ThrowInput) => {
  const flight = simulate(t, discOf("destroyer"), DEFAULT_AIR, { ground: DEFAULT_GROUND });
  return { flight, motion: new Motion(bones, flight, t) };
};
const spot = (p: Pose, name: string) => p.at[bone(name)]!;
const angle = (a: Vector3, b: Vector3) => a.angleTo(b) / DEG;

describe("the thrower", () => {
  it("lets the disc go exactly as the numbers say", () => {
    for (const t of mixed(200)) {
      const { flight, motion } = throwOf(t);
      const s = flight.samples[0]!;
      const m = motion.mirror ? -1 : 1;
      const [before, now] = [motion.at(-0.0002), motion.at(0)];
      const title = JSON.stringify(t);
      expect(now.disc.at.distanceTo(new Vector3(s.x, m * s.y, s.z)), title).toBeLessThan(0.01);
      const v = now.disc.at.clone().sub(before.disc.at).divideScalar(0.0002);
      const want = new Vector3(s.vx, m * s.vy, s.vz);
      expect(Math.abs(v.length() / want.length() - 1), title).toBeLessThan(0.02);
      expect(angle(v, want), title).toBeLessThan(1);
      expect(angle(now.disc.normal, new Vector3(s.nx, m * s.ny, s.nz)), title).toBeLessThan(0.1);
      const turned = Math.atan2(
        Math.sin(now.disc.phase - before.disc.phase),
        Math.cos(now.disc.phase - before.disc.phase),
      );
      expect(turned / 0.0002 / (m * s.spin), title).toBeGreaterThan(0.9);
      expect(turned / 0.0002 / (m * s.spin), title).toBeLessThan(1.1);
    }
  });

  it("keeps a standing foot where it stands, and both feet out of the ground", () => {
    for (const t of mixed(60)) {
      const { motion } = throwOf(t);
      const title = JSON.stringify(t);
      for (const foot of ["foot_r", "foot_l"]) {
        let from: Vector3 | null = null;
        for (let a = -motion.lead; a < 0.8; a += 0.02) {
          const p = spot(motion.at(a), foot);
          expect(p.z, title).toBeGreaterThan(0.09);
          // an ankle this low is a foot flat on the ground
          if (p.z > 0.104) from = null;
          else if (from)
            expect(Math.hypot(p.x - from.x, p.y - from.y), `${foot} ${a} ${title}`).toBeLessThan(0.05);
          else from = p.clone();
        }
      }
    }
  });

  it("bends knees and elbows as a body can, with arms and legs as long as they are", () => {
    const long = (a: string, b: string) =>
      new Vector3(...bones[bone(a)]!.at).distanceTo(new Vector3(...bones[bone(b)]!.at));
    for (const t of mixed(60)) {
      const { motion } = throwOf(t);
      for (let a = -motion.lead; a < 1.3; a += 0.05) {
        const p = motion.at(a);
        // a knee and an elbow fold until about 30 degrees are left between the bones
        for (const [x, y, z, least] of [
          ["thigh_r", "calf_r", "foot_r", 30],
          ["thigh_l", "calf_l", "foot_l", 30],
          ["upperarm_r", "lowerarm_r", "hand_r", 30],
          ["upperarm_l", "lowerarm_l", "hand_l", 30],
        ] as const) {
          const title = `${y} ${a.toFixed(2)} ${JSON.stringify(t)}`;
          const [u, v, w] = [spot(p, x), spot(p, y), spot(p, z)];
          expect(angle(u.clone().sub(v), w.clone().sub(v)), title).toBeGreaterThan(least);
          expect(Math.abs(u.distanceTo(v) - long(x, y)), title).toBeLessThan(0.005);
          expect(Math.abs(w.distanceTo(v) - long(y, z)), title).toBeLessThan(0.03);
        }
      }
    }
  });

  it("works from the hips up, as fast as measured players", () => {
    // 58 to 67 mph with a Destroyer, Waterloo 2026: elbow 1900 to 2500, chest against the hips about 500 to 650 deg/s
    const { motion } = throwOf({ ...STARTER_THROW, speedMs: 28 });
    const peak = (of: (p: Pose, q: Pose) => number) => {
      let [most, when] = [0, 0];
      for (let a = -0.25; a < 0.03; a += 0.005) {
        const v = of(motion.at(a), motion.at(a + 0.005)) / 0.005;
        if (v > most) [most, when] = [v, a];
      }
      return { most, when };
    };
    const open = (p: Pose) =>
      angle(
        spot(p, "upperarm_r").clone().sub(spot(p, "lowerarm_r")),
        spot(p, "hand_r").clone().sub(spot(p, "lowerarm_r")),
      );
    const chest = peak((p, q) => p.turn[bone("spine_03")]!.angleTo(q.turn[bone("spine_03")]!) / DEG);
    const elbow = peak((p, q) => open(q) - open(p));
    expect(chest.when).toBeLessThan(elbow.when);
    expect(elbow.most).toBeGreaterThan(1300);
    expect(elbow.most).toBeLessThan(2600);
    expect(chest.most).toBeGreaterThan(800);
    expect(chest.most).toBeLessThan(1400);
    // the shoulders turn 18 to 54 degrees against the hips
    const twist = peak((p, q) => 0.005 * (p.turn[bone("spine_03")]!.angleTo(q.turn[bone("pelvis")]!) / DEG));
    expect(twist.most).toBeGreaterThan(30);
    expect(twist.most).toBeLessThan(65);
  });

  it("is not drawn for a roller or an overhead throw, and walks up only for a full throw", () => {
    expect(canThrow({ ...STARTER_THROW, hyzerDeg: -75 })).toBe(false);
    expect(canThrow({ ...STARTER_THROW, heightM: 2.2 })).toBe(false);
    expect(canThrow(STARTER_THROW)).toBe(true);
    expect(leadOf({ speedMs: SOFT - 1 })).toBeLessThan(leadOf({ speedMs: SOFT + 1 }));
  });

  it("stands on the pad, also on a hillside", () => {
    const ground = { ...DEFAULT_GROUND, sidePct: 10 };
    const t = { ...STARTER_THROW };
    const flight = simulate(t, discOf("destroyer"), DEFAULT_AIR, { ground });
    const floor = standing(terrain(ground));
    const motion = new Motion(bones, flight, t, floor);
    for (const a of [-1.7, -0.05, 0.3]) {
      const p = spot(motion.at(a), "foot_r");
      expect(p.z - floor(p.x, p.y)).toBeGreaterThan(0.09);
      expect(p.z - floor(p.x, p.y)).toBeLessThan(0.13);
    }
  });

  it("does not stand between the flight camera and the disc, and the camera does not fly through anybody", () => {
    const limbs = [
      ["pelvis", "head", 0.2],
      ["thigh_r", "calf_r", 0.1],
      ["thigh_l", "calf_l", 0.1],
      ["upperarm_r", "lowerarm_r", 0.06],
      ["lowerarm_r", "hand_r", 0.05],
      ["upperarm_l", "lowerarm_l", 0.06],
      ["lowerarm_l", "hand_l", 0.05],
    ] as const;
    /** how near two stretches of line come to each other, measured in small steps */
    const near = (a: Vector3, b: Vector3, c: Vector3, d: Vector3) => {
      let least = Number.POSITIVE_INFINITY;
      for (let i = 0; i <= 12; i++) {
        const p = c.clone().lerp(d, i / 12);
        const way = b.clone().sub(a);
        const f = Math.min(1, Math.max(0, p.clone().sub(a).dot(way) / way.lengthSq()));
        least = Math.min(least, a.clone().addScaledVector(way, f).distanceTo(p));
      }
      return least;
    };
    let [hidden, looked] = [0, 0];
    for (const t of mixed(200).filter(
      ({ speedMs, hyzerDeg, launchDeg }) => speedMs > 17 && Math.abs(hyzerDeg) < 25 && launchDeg < 18,
    )) {
      const { flight, motion } = throwOf(t);
      const m = motion.mirror ? -1 : 1;
      const side = (t.throwType === "forehand" ? -m : m) as 1 | -1;
      for (const aspect of [956 / 369, 440 / 760]) {
        const film = flightFilm(flight, aspect, undefined, side);
        for (let a = 0.03; a < 1.2; a += 0.03) {
          const eye = film(a).position;
          const pose = motion.at(a);
          const at = (name: string) =>
            spot(pose, name)
              .clone()
              .setY(spot(pose, name).y * m);
          expect(eye.distanceTo(at("head")), `${a} ${JSON.stringify(t)}`).toBeGreaterThan(0.6);
          const s = sampleAt(flight, a);
          const disc = new Vector3(s.x, s.y, s.z);
          looked++;
          if (limbs.some(([x, y, thick]) => near(eye, disc, at(x), at(y)) < thick)) hidden++;
        }
      }
    }
    expect(hidden / looked).toBeLessThan(0.03);
  });

  it("the disc is not smaller on screen than in the flight without the thrower", () => {
    for (const speedMs of [20, 28, 34]) {
      const { flight } = throwOf({ ...STARTER_THROW, speedMs });
      const farthest = (side: 0 | 1) => {
        const film = flightFilm(flight, 956 / 369, undefined, side);
        let most = 0;
        for (let a = 0; a < 4; a += 0.05) {
          const s = sampleAt(flight, a);
          most = Math.max(most, film(a).position.distanceTo(new Vector3(s.x, s.y, s.z)));
        }
        return most;
      };
      expect(farthest(1)).toBeLessThan(1.1 * farthest(0));
    }
  });
});
