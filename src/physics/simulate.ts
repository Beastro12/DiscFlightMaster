import { airDensity, shelter, shelterAt } from "./atmosphere";
import { type Body, clearance, like, plough, press, SURFACES, TOUCH_STEP } from "./ground";
import { LEVEL, type Terrain, terrain } from "./terrain";
import { hitTrunk, leavesAt, type Tree, woodOf } from "./trees";
import type { AirInput, Disc, Flight, Sample, SimOptions, ThrowInput, TreeHit } from "./types";

const DEG = Math.PI / 180;
const RPM = (2 * Math.PI) / 60;

/**
 * Standard logarithmic wind over short grass (roughness 3 cm). The entered speed is the wind at 2 m, about where a
 * hand-held meter is held.
 */
const OPEN_GRASS = { kind: "log", referenceHeightM: 2, roughnessM: 0.03 } as const;

/** State vector layout: position 0-2, velocity 3-5, disc normal 6-8, transverse rate 9-11, spin 12, rim phase 13. */
const N = 14;
type State = Float64Array;
type V3 = readonly [number, number, number];
const UP: V3 = [0, 0, 1];

/** +1 for right-hand backhand and left-hand forehand (clockwise from above), -1 for the mirror throws. */
export function throwSide(t: Pick<ThrowInput, "throwType" | "hand">): 1 | -1 {
  return (t.throwType === "backhand") === (t.hand === "right") ? 1 : -1;
}

/**
 * Deterministic flight of a spinning axisymmetric disc. Same inputs give the same flight.
 *
 * Rotation is written for the disc normal n, its transverse rate w (w perpendicular to n) and the spin O:
 *   L = It w + Iz O n,  dn/dt = w x n,  It dw/dt = torque - Iz O (w x n)
 * See docs/PHYSICS.md for the equations and their sources.
 */
export function simulate(input: ThrowInput, disc: Disc, air: AirInput, options: SimOptions = {}): Flight {
  const dt = options.dt ?? (input.spinRpm > 1400 ? 5e-4 : 1e-3); // a fast wobble needs finer steps
  const every = options.sampleEvery ?? Math.round(4e-3 / dt);
  const maxSteps = Math.round((options.maxTimeS ?? 30) / dt);
  const g = options.gravity ?? 9.81;
  const skip = options.skip ?? true;
  const profile = options.windProfile ?? OPEN_GRASS;

  const ground = options.ground ?? LEVEL;
  const land = terrain(ground);
  const { unsure } = options;
  const surface = unsure ? like(SURFACES[ground.cover], unsure) : SURFACES[ground.cover];

  const side = throwSide(input);
  const m = disc.massKg;
  const d = disc.diameterM;
  const area = (Math.PI * d * d) / 4;
  const It = m * disc.inertiaPerMass.transverse;
  const Iz = m * disc.inertiaPerMass.axial;
  const rho = airDensity(air.elevationM, air.temperatureC);
  const { alphaDeg: tableA, CL: tableL, CD: tableD, CM: tableM } = disc.aero;
  const { cmShift, cdScale, clScale } = disc.adjust;

  // Wind vector: where the air moves TO. Headwind blows towards the tee (-x), wind from the right blows left (+y).
  const from = air.windFromDeg * DEG;
  const windX = -air.windMs * Math.cos(from);
  const windY = air.windMs * Math.sin(from);
  /** share of the entered wind at a height above the ground. In front of a raised tee the wind entered blows at the
   * height of the tee, not down on the field. */
  const open = (z: number, below: number): number =>
    profile.kind === "uniform"
      ? 1
      : Math.log((Math.max(z, 0) + profile.roughnessM) / profile.roughnessM) /
        Math.log((profile.referenceHeightM + below + profile.roughnessM) / profile.roughnessM);

  // trees take wind away
  const kept = shelter(ground);
  const windAt = (z: number, below: number): number =>
    kept === 1 ? open(z, below) : open(z, below) * shelterAt(kept, z);

  let lastAlpha = 0;

  function derivative(s: State, out: State): void {
    const nx = s[6]!;
    const ny = s[7]!;
    const nz = s[8]!;
    const wx = s[9]!;
    const wy = s[10]!;
    const wz = s[11]!;
    const spin = s[12]!;
    let share: number;
    let blowX = windX;
    let uz = s[5]!;
    if (land.flat) share = windAt(s[2]!, 0);
    else {
      const above = s[2]! - land.height(s[0]!, s[1]!);
      share = windAt(above, land.below(s[0]!));
      // near a long slope the air moves along it, so wind up the slope also blows upwards
      const [ahead, left] = land.lie(s[0]!, s[1]!);
      const [faster, rises] = land.over(s[0]!, above);
      blowX *= 1 + faster;
      uz -= share * (blowX * (ahead + rises) + windY * left);
    }
    const ux = s[3]! - blowX * share;
    const uy = s[4]! - windY * share;
    const V = Math.sqrt(ux * ux + uy * uy + uz * uz);

    let fx = 0;
    let fy = 0;
    let fz = 0;
    let tx = 0;
    let ty = 0;
    let tz = 0;
    let dSpin = 0;

    if (V > 1e-6) {
      const ax = ux / V;
      const ay = uy / V;
      const az = uz / V;
      const sn = Math.max(-1, Math.min(1, ax * nx + ay * ny + az * nz));
      const alpha = -Math.asin(sn) / DEG;
      lastAlpha = alpha;
      const i = segment(tableA, alpha);
      const f = Math.max(0, Math.min(1, (alpha - tableA[i]!) / (tableA[i + 1]! - tableA[i]!)));
      const CL = (tableL[i]! + f * (tableL[i + 1]! - tableL[i]!)) * clScale;
      const CD = (tableD[i]! + f * (tableD[i + 1]! - tableD[i]!)) * cdScale;
      const CM = tableM[i]! + f * (tableM[i + 1]! - tableM[i]!) + cmShift;
      const qA = 0.5 * rho * V * V * area;
      const qAd = qA * d;

      fx = -qA * CD * ax;
      fy = -qA * CD * ay;
      fz = -qA * CD * az;

      const cs = Math.sqrt(1 - sn * sn);
      if (cs > 1e-9) {
        // lift direction: perpendicular to the airflow, in the plane of airflow and normal
        const lift = (qA * CL) / cs;
        fx += lift * (nx - sn * ax);
        fy += lift * (ny - sn * ay);
        fz += lift * (nz - sn * az);
        // airflow direction projected on the disc
        const px = (ax - sn * nx) / cs;
        const py = (ay - sn * ny) / cs;
        const pz = (az - sn * nz) / cs;
        const pitch = qAd * CM;
        tx = pitch * (py * nz - pz * ny);
        ty = pitch * (pz * nx - px * nz);
        tz = pitch * (px * ny - py * nx);
        const roll = (qAd * disc.spinRoll * spin * d) / (2 * V);
        tx += roll * px;
        ty += roll * py;
        tz += roll * pz;
      }
      const damp = (qAd * disc.pitchDamping * d) / (2 * V);
      tx += damp * wx;
      ty += damp * wy;
      tz += damp * wz;
      dSpin = (qAd * disc.spinDecay * spin) / Iz;
    }

    const dnx = wy * nz - wz * ny;
    const dny = wz * nx - wx * nz;
    const dnz = wx * ny - wy * nx;
    const h = Iz * spin;
    out[0] = s[3]!;
    out[1] = s[4]!;
    out[2] = s[5]!;
    out[3] = fx / m;
    out[4] = fy / m;
    out[5] = fz / m - g;
    out[6] = dnx;
    out[7] = dny;
    out[8] = dnz;
    out[9] = (tx - h * dnx) / It;
    out[10] = (ty - h * dny) / It;
    out[11] = (tz - h * dnz) / It;
    out[12] = dSpin;
    out[13] = spin;
  }

  const k1 = new Float64Array(N);
  const k2 = new Float64Array(N);
  const k3 = new Float64Array(N);
  const k4 = new Float64Array(N);
  const tmp = new Float64Array(N);

  function step(s: State, h = dt): State {
    derivative(s, k1);
    for (let i = 0; i < N; i++) tmp[i] = s[i]! + (h / 2) * k1[i]!;
    derivative(tmp, k2);
    for (let i = 0; i < N; i++) tmp[i] = s[i]! + (h / 2) * k2[i]!;
    derivative(tmp, k3);
    for (let i = 0; i < N; i++) tmp[i] = s[i]! + h * k3[i]!;
    derivative(tmp, k4);
    const next = new Float64Array(N);
    for (let i = 0; i < N; i++) next[i] = s[i]! + (h / 6) * (k1[i]! + 2 * (k2[i]! + k3[i]!) + k4[i]!);
    normalise(next);
    return next;
  }

  /** The same for the very short steps of a touch, with two slopes instead of four. Changes `s` itself. */
  function nudge(s: State, h: number): void {
    derivative(s, k1);
    for (let i = 0; i < N; i++) tmp[i] = s[i]! + (h / 2) * k1[i]!;
    derivative(tmp, k2);
    for (let i = 0; i < N; i++) s[i] = s[i]! + h * k2[i]!;
    normalise(s);
  }

  function sampleOf(s: State, t: number): Sample {
    derivative(s, tmp); // refreshes lastAlpha
    const lt = It * Math.hypot(s[9]!, s[10]!, s[11]!);
    return {
      t,
      x: s[0]!,
      y: s[1]!,
      z: s[2]!,
      vx: s[3]!,
      vy: s[4]!,
      vz: s[5]!,
      nx: s[6]!,
      ny: s[7]!,
      nz: s[8]!,
      spin: s[12]!,
      phase: s[13]!,
      speed: Math.hypot(s[3]!, s[4]!, s[5]!),
      alphaDeg: lastAlpha,
      wobbleDeg: Math.atan2(lt, Math.abs(Iz * s[12]!)) / DEG,
    };
  }

  const radius = d / 2;
  const body = { m, It, Iz, radius, height: disc.heightM };
  /** the way straight out of the ground under the disc */
  const up = (q: State): V3 => {
    if (land.flat) return UP;
    const [a, b] = land.slope(q[0]!, q[1]!);
    const k = 1 / Math.sqrt(1 + a * a + b * b);
    return [-a * k, -b * k, k];
  };
  /** nearest distance between the disc and the ground */
  const gap = (q: State): number => {
    if (land.flat) return clearance(q[2]!, q[8]!, radius, disc.heightM);
    const u = up(q);
    const high = (q[2]! - land.height(q[0]!, q[1]!)) * u[2];
    return clearance(high, q[6]! * u[0] + q[7]! * u[1] + q[8]! * u[2], radius, disc.heightM);
  };
  /** one short step on or near the ground. True while the disc touches it */
  const touch = (q: State, h: number): boolean => {
    const low = gap(q);
    if (low > 0 && (!surface.layer || low > surface.layer.deep)) return false;
    const u = up(q);
    if (!land.flat) tip(q, u, 1);
    const high = land.flat ? q[2]! : (q[2]! - land.height(q[0]!, q[1]!)) * u[2];
    const on = low <= 0 && press(q, high, body, surface, h);
    plough(q, low, h, body, surface);
    if (!land.flat) tip(q, u, -1);
    normalise(q);
    return on;
  };
  /** From the first touch on: short steps near the ground, because a touch is over in a few thousandths of a second. */
  const bounce = (q: State): { next: State; on: boolean } => {
    if (gap(q) > 0.01 - q[5]! * dt) {
      const next = step(q);
      return { next, on: touch(next, dt) };
    }
    const n = Math.ceil(dt / TOUCH_STEP);
    const next = q.slice();
    let on = false;
    for (let i = 0; i < n; i++) {
      nudge(next, dt / n);
      on = touch(next, dt / n) || on;
    }
    return { next, on };
  };

  const wood = options.wood ?? woodOf(ground);
  const trees: TreeHit[] = [];
  /** the trees whose leaves it has been in, and the one it is in now */
  const met = new Map<Tree, TreeHit>();
  /** The trees around the disc after one step: trunks throw it back, leaves slow it down. */
  const meet = (q: State, now: number): void => {
    let thick = 0;
    for (const tree of wood!.near(q[0]!, q[1]!)) {
      const above = q[2]! - land.height(tree.x, tree.y);
      const speed = Math.hypot(q[3]!, q[4]!, q[5]!);
      const note = (part: TreeHit["part"]): TreeHit => ({
        t: now,
        part,
        distanceM: Math.hypot(q[0]!, q[1]!),
        heightM: q[2]! - land.height(q[0]!, q[1]!),
        before: speed,
        after: speed,
      });
      if (hitTrunk(q, tree, above, body, tip)) {
        normalise(q);
        const after = Math.hypot(q[3]!, q[4]!, q[5]!);
        const last = trees[trees.length - 1];
        // the edge can touch several times in a row: that is one hit
        if (last?.part === "trunk" && now - last.t < 0.1) last.after = after;
        else trees.push({ ...note("trunk"), before: speed, after });
      }
      const loss = leavesAt(q, tree, above) * (unsure?.dense ?? 1);
      if (!loss) continue;
      thick = Math.max(thick, loss);
      let hit = met.get(tree);
      if (!hit) {
        hit = note("leaves");
        met.set(tree, hit);
        trees.push(hit);
      }
      hit.after = speed;
    }
    if (!thick) return;
    const keep = Math.exp(-thick * Math.hypot(q[3]!, q[4]!, q[5]!) * dt);
    for (const i of [3, 4, 5, 9, 10, 11, 12]) q[i] = q[i]! * keep;
  };

  let state = release(input, side, Iz / It, (options.wobbleStartDeg ?? 0) * DEG);
  let t = 0;
  const samples: Sample[] = [sampleOf(state, 0)];
  let ended = false;
  let landIndex = -1;
  let contacts = 0;
  let lastTouch = Number.NEGATIVE_INFINITY;
  const most = options.mostGround ?? Number.POSITIVE_INFINITY;
  /** it has gone on over the ground farther than somebody wants to know */
  const tooFar = (s: State): boolean => {
    if (most === Number.POSITIVE_INFINITY) return false;
    const { x, y } = samples[landIndex]!;
    return Math.hypot(s[0]! - x, s[1]! - y) > most * Math.hypot(x, y);
  };

  for (let i = 1; i <= maxSteps; i++) {
    if (landIndex >= 0) {
      const { next, on } = bounce(state);
      if (wood) meet(next, t + dt);
      if (on) {
        if (t - lastTouch > 0.05) contacts++;
        lastTouch = t;
      }
      state = next;
      t += dt;
      if (i % every === 0) samples.push(sampleOf(state, t));
      if (tooFar(state)) {
        samples.push(sampleOf(state, t));
        break;
      }
      if (settled(state, land)) {
        rest(state, t, body, dt * every, samples, land);
        ended = true;
        break;
      }
      continue;
    }
    const next = step(state);
    if (wood) meet(next, t + dt);
    if (gap(next) <= 0) {
      // first touch: find the moment inside this step
      const before = gap(state);
      const part = before > 0 ? before / (before - gap(next)) : 0;
      state = step(state, part * dt); // a real partial step: a straight blend would distort the wobble
      t += part * dt;
      samples.push(sampleOf(state, t));
      landIndex = samples.length - 1;
      contacts = 1;
      lastTouch = t;
      if (!skip) {
        ended = true;
        break;
      }
      continue;
    }
    state = next;
    t += dt;
    if (i % every === 0) samples.push(sampleOf(state, t));
  }

  const landed = landIndex >= 0;
  if (!landed) landIndex = samples.length - 1;
  return { samples, landIndex, landed, ended, contacts, trees, summary: summarise(samples, landIndex, land) };
}

/** Release state. The entered angles describe the mean disc axis; wobble is a cone around it. */
function release(input: ThrowInput, side: 1 | -1, inertiaRatio: number, start: number): State {
  const s = new Float64Array(N);
  const launch = input.launchDeg * DEG;
  const pitch = (input.launchDeg + input.noseDeg) * DEG;
  const hyzer = input.hyzerDeg * DEG;
  const wobble = input.wobbleDeg * DEG;
  const spin = -side * input.spinRpm * RPM;

  s[2] = input.heightM;
  s[3] = input.speedMs * Math.cos(launch);
  s[5] = input.speedMs * Math.sin(launch);

  // mean axis: pitched up with launch + nose, then rolled so the outer edge drops for hyzer
  const ax = -Math.sin(pitch) * Math.cos(hyzer);
  const ay = side * Math.sin(hyzer);
  const az = Math.cos(pitch) * Math.cos(hyzer);
  // starting direction of the wobble, in the plane across the mean axis: from sideways (0) towards forward (90 degrees)
  const across = Math.cos(start);
  const ahead = Math.sin(start);
  const bx = across * Math.sin(pitch) * Math.sin(hyzer) + ahead * Math.cos(pitch);
  const by = across * side * Math.cos(hyzer);
  const bz = -across * Math.cos(pitch) * Math.sin(hyzer) + ahead * Math.sin(pitch);
  const c = Math.cos(wobble);
  const k = Math.sin(wobble);
  s[6] = ax * c + bx * k;
  s[7] = ay * c + by * k;
  s[8] = az * c + bz * k;
  // transverse rate that puts the angular momentum on the mean axis
  const rate = inertiaRatio * spin * Math.tan(wobble);
  s[9] = rate * (ax * k - bx * c);
  s[10] = rate * (ay * k - by * c);
  s[11] = rate * (az * k - bz * c);
  s[12] = spin;
  // Aim turns the whole release about the vertical, velocity, disc and wobble together. Right is towards -y.
  const [ca, sa] = [Math.cos(input.aimDeg * DEG), -Math.sin(input.aimDeg * DEG)];
  for (const i of [3, 6, 9]) {
    const [x, y] = [s[i]!, s[i + 1]!];
    s[i] = ca * x - sa * y;
    s[i + 1] = sa * x + ca * y;
  }
  return s;
}

/** Keep n a unit vector and w perpendicular to it. */
function normalise(s: State): void {
  const len = Math.sqrt(s[6]! * s[6]! + s[7]! * s[7]! + s[8]! * s[8]!);
  s[6] = s[6]! / len;
  s[7] = s[7]! / len;
  s[8] = s[8]! / len;
  const along = s[9]! * s[6]! + s[10]! * s[7]! + s[11]! * s[8]!;
  s[9] = s[9]! - along * s[6]!;
  s[10] = s[10]! - along * s[7]!;
  s[11] = s[11]! - along * s[8]!;
}

/** Index of the table segment that holds a. */
function segment(table: number[], a: number): number {
  let lo = 0;
  let hi = table.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (table[mid]! <= a) lo = mid;
    else hi = mid;
  }
  return lo;
}

/** Turns the state so that `u` points straight up (way 1), or back again (way -1). */
function tip(s: State, u: V3, way: 1 | -1): void {
  const [a, b] = [u[0] * way, u[1] * way];
  const c = u[2];
  const k = 1 / (1 + c);
  for (const i of [3, 6, 9]) {
    const [x, y, z] = [s[i]!, s[i + 1]!, s[i + 2]!];
    const along = a * x + b * y;
    s[i] = x - a * (z + k * along);
    s[i + 1] = y - b * (z + k * along);
    s[i + 2] = c * z + along;
  }
}

/**
 * True when only the last bit is left: lying flat with chatter that no one would see, or standing still on its edge.
 * A disc that stops upright would stand there for ever, because the ground holds it against small tilts. Real ones
 * fall over.
 */
function settled(s: State, land: Terrain): boolean {
  const speed = Math.hypot(s[3]!, s[4]!, s[5]!);
  if (speed >= 0.25) return false;
  const [a, b] = land.slope(s[0]!, s[1]!);
  const facing = Math.abs(s[8]! - a * s[6]! - b * s[7]!) / Math.sqrt(1 + a * a + b * b);
  if (facing > 0.985) return s[2]! - land.height(s[0]!, s[1]!) < 0.05;
  return speed < 0.02 && Math.abs(s[12]!) < 0.5 && Math.hypot(s[9]!, s[10]!, s[11]!) < 0.2;
}

/** Lets the disc tip over its low edge until it lies flat, faster and faster as it falls. */
function rest(s: State, t0: number, body: Body, dtSample: number, samples: Sample[], land: Terrain): void {
  const { radius, height } = body;
  const [a, b] = land.slope(s[0]!, s[1]!);
  const k = 1 / Math.sqrt(1 + a * a + b * b);
  const up = [-a * k, -b * k, k] as const;
  const n = [s[6]!, s[7]!, s[8]!] as const;
  const along = n[0] * up[0] + n[1] * up[1] + n[2] * up[2];
  const face = along < 0 ? -1 : 1;
  const from = Math.acos(Math.min(1, Math.abs(along)));
  // the way the upper side faces, in the plane of the ground
  const lean = n.map((v, i) => v * face - Math.abs(along) * up[i]!);
  const size = Math.hypot(...lean) || 1;
  const middle = (tilt: number) => radius * Math.sin(tilt) + (height / 2) * Math.cos(tilt);
  const spare = (s[2]! - land.height(s[0]!, s[1]!)) * k - middle(from);
  const T = from > 0.5 ? 0.45 : 0.25;
  const count = Math.ceil(T / dtSample);
  for (let i = 1; i <= count; i++) {
    const f = i / count;
    const left = 1 - f;
    const tilt = from * (1 - f * f);
    const [c, q] = [Math.cos(tilt), Math.sin(tilt) / size];
    const gone = T * (f - (f * f) / 2);
    const fallen = (radius * (c - Math.cos(from))) / size;
    const x = s[0]! + s[3]! * gone - lean[0]! * fallen;
    const y = s[1]! + s[4]! * gone - lean[1]! * fallen;
    const [vx, vy] = [s[3]! * left, s[4]! * left];
    samples.push({
      t: t0 + T * f,
      x,
      y,
      z: land.height(x, y) + (middle(tilt) + spare * left) / k,
      vx,
      vy,
      vz: 0,
      nx: face * (c * up[0] + q * lean[0]!),
      ny: face * (c * up[1] + q * lean[1]!),
      nz: face * (c * up[2] + q * lean[2]!),
      spin: s[12]! * left,
      phase: s[13]! + s[12]! * gone,
      speed: Math.hypot(vx, vy),
      alphaDeg: 0,
      wobbleDeg: 0,
    });
  }
}

function summarise(samples: Sample[], landIndex: number, ground: Terrain): Flight["summary"] {
  const land = samples[landIndex]!;
  const rest = samples[samples.length - 1]!;
  let apex = samples[0]!;
  let left = 0;
  let right = 0;
  for (let i = 0; i <= landIndex; i++) {
    const p = samples[i]!;
    if (p.z > apex.z) apex = p;
    if (p.y > left) left = p.y;
    if (-p.y > right) right = -p.y;
  }
  return {
    carryM: Math.hypot(land.x, land.y),
    totalM: Math.hypot(rest.x, rest.y),
    apexM: apex.z,
    apexT: apex.t,
    airTimeS: land.t,
    landingY: land.y,
    maxLeftM: left,
    maxRightM: right,
    landingSpeedMs: land.speed,
    landingZ: ground.height(land.x, land.y),
  };
}
