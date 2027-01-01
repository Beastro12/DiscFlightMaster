import { Vector3 } from "three";
import type { Terrain } from "../physics";

const DEG = Math.PI / 180;
interface Spot {
  x: number;
  y: number;
  z: number;
}

/** The free part of a picture: how far it reaches from its middle, as tangents, and the lens, degrees. */
export interface Room {
  fov: number;
  side: number;
  top: number;
  bottom: number;
}

/** the camera never stands nearer to what it shows, metres */
const NEAREST = 16;

/**
 * Where a camera has to stand that looks this way (`az` round the field, `down` below the horizon, radians), so that
 * every point is in the free part of the picture and the camera is as near as it can be. Solved exactly: each edge of
 * the picture is a plane through the eye, so each point only limits where the eye may be.
 */
export function seeAll(
  points: readonly Spot[],
  az: number,
  down: number,
  room: Room,
): { eye: Vector3; at: Vector3; fov: number } {
  const ahead = new Vector3(Math.cos(down) * Math.cos(az), Math.cos(down) * Math.sin(az), -Math.sin(down));
  const right = new Vector3(Math.sin(az), -Math.cos(az), 0);
  const up = right.clone().cross(ahead);
  // for each direction across the picture: the tightest limits, and how near the eye may come
  const [r, u] = [
    {
      dir: right,
      over: room.side,
      under: room.side,
      a: Number.NEGATIVE_INFINITY,
      b: Number.POSITIVE_INFINITY,
    },
    { dir: up, over: room.top, under: room.bottom, a: Number.NEGATIVE_INFINITY, b: Number.POSITIVE_INFINITY },
  ];
  const p = new Vector3();
  let [near, far] = [Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];
  for (const { x, y, z } of points) {
    p.set(x, y, z);
    const deep = p.dot(ahead);
    near = Math.min(near, deep);
    far = Math.max(far, deep);
    for (const e of [r, u]) {
      const at = p.dot(e.dir);
      e.a = Math.max(e.a, at - e.over * deep);
      e.b = Math.min(e.b, at + e.under * deep);
    }
  }
  const deep = Math.min(near - NEAREST, ...[r, u].map((e) => (e.b - e.a) / (e.over + e.under)));
  const eye = ahead.clone().multiplyScalar(deep);
  for (const e of [r, u]) eye.addScaledVector(e.dir, (e.a + e.over * deep + (e.b - e.under * deep)) / 2);
  return { eye, at: eye.clone().addScaledVector(ahead, (near + far) / 2 - deep), fov: room.fov };
}

/** the box changes in steps, so that a slider does not move the camera all the time, metres */
const STEP = { along: 10, across: 6, up: 3 } as const;
/** the least it shows */
const LEAST = { along: 50, across: 9, up: 9 };
/** the way the throws go is rounded to this, and kept until they go this far beside it, degrees */
const [TURN, KEEP] = [15, 13];

/** The corners of a box round all paths and the tee, turned the way the throws go. */
export function frameBox(
  paths: readonly (readonly Spot[])[],
  was: number,
  land: Terrain,
): { points: Spot[]; along: number } {
  const ends = paths.map((p) => p[p.length - 1]).filter((p) => p !== undefined);
  const way = Math.atan2(
    ends.reduce((s, p) => s + p.y, 0),
    ends.reduce((s, p) => s + p.x, 0),
  );
  const turned = way / DEG;
  const off = Math.abs(((turned - was + 540) % 360) - 180);
  const along = ends.length === 0 || off < KEEP ? was : Math.round(turned / TURN) * TURN;
  const [c, s] = [Math.cos(along * DEG), Math.sin(along * DEG)];
  const tee = land.height(0, 0);
  const low = { a: -3, b: -LEAST.across, z: tee };
  const high = { a: LEAST.along, b: LEAST.across, z: tee + LEAST.up };
  for (const path of paths)
    for (const p of path) {
      const [a, b] = [p.x * c + p.y * s, p.y * c - p.x * s];
      low.a = Math.min(low.a, a);
      high.a = Math.max(high.a, a);
      low.b = Math.min(low.b, b);
      high.b = Math.max(high.b, b);
      low.z = Math.min(low.z, p.z);
      high.z = Math.max(high.z, p.z);
    }
  const down = (v: number, step: number) => Math.floor(v / step) * step;
  const upTo = (v: number, step: number) => Math.ceil(v / step) * step;
  const box = {
    a: [low.a, upTo(high.a, STEP.along)],
    b: [down(low.b, STEP.across), upTo(high.b, STEP.across)],
    z: [low.z, upTo(high.z, STEP.up)],
  };
  const points: Spot[] = [];
  for (const a of box.a)
    for (const b of box.b) for (const z of box.z) points.push({ x: a * c - b * s, y: a * s + b * c, z });
  return { points, along };
}
