import { airDensity } from "./atmosphere";
import { GROUND } from "./ground";
import type { AirInput, Disc, Flight, Sample, SimOptions, ThrowInput } from "./types";

const DEG = Math.PI / 180;
const RPM = (2 * Math.PI) / 60;

/** State vector layout: position 0-2, velocity 3-5, disc normal 6-8, transverse rate 9-11, spin 12, rim phase 13. */
const N = 14;
type State = Float64Array;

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
  const dt = options.dt ?? 1e-3;
  const every = options.sampleEvery ?? 4;
  const maxSteps = Math.round((options.maxTimeS ?? 30) / dt);
  const g = options.gravity ?? 9.81;
  const skip = options.skip ?? true;
  const profile = options.windProfile ?? { kind: "uniform" };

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
  const windAt = (z: number): number =>
    profile.kind === "uniform"
      ? 1
      : Math.log((Math.max(z, 0) + profile.roughnessM) / profile.roughnessM) /
        Math.log((profile.referenceHeightM + profile.roughnessM) / profile.roughnessM);

  let lastAlpha = 0;

  function derivative(s: State, out: State): void {
    const nx = s[6]!;
    const ny = s[7]!;
    const nz = s[8]!;
    const wx = s[9]!;
    const wy = s[10]!;
    const wz = s[11]!;
    const spin = s[12]!;
    const share = windAt(s[2]!);
    const ux = s[3]! - windX * share;
    const uy = s[4]! - windY * share;
    const uz = s[5]!;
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

  let state = release(input, side, Iz / It);
  let t = 0;
  const samples: Sample[] = [sampleOf(state, 0)];
  let landIndex = -1;
  let contacts = 0;

  // --- flight, with up to maxContacts skips ---
  let sliding = false;
  for (let i = 1; i <= maxSteps; i++) {
    const next = step(state);
    if (next[2]! <= 0) {
      const drop = state[2]! - next[2]!;
      const part = drop > 0 ? state[2]! / drop : 0;
      const hit = step(state, part * dt); // a real partial step: a straight blend would distort the wobble
      hit[2] = 0;
      const tHit = t + part * dt;
      contacts++;
      samples.push(sampleOf(hit, tHit));
      if (landIndex < 0) landIndex = samples.length - 1;
      if (!skip) break;
      const rebound = bounce(hit);
      state = hit;
      t = tHit;
      if (contacts >= GROUND.maxContacts || rebound < GROUND.minRebound) {
        sliding = true;
        break;
      }
      continue;
    }
    state = next;
    t += dt;
    if (i % every === 0) samples.push(sampleOf(state, t));
  }

  if (sliding) {
    const i = segment(tableA, 0);
    const f = (0 - tableA[i]!) / (tableA[i + 1]! - tableA[i]!);
    const cd0 = (tableD[i]! + f * (tableD[i + 1]! - tableD[i]!)) * cdScale;
    slide(state, t, g, (rho * area * cd0) / (2 * m), dt * every, samples);
  }

  const landed = landIndex >= 0;
  if (!landed) landIndex = samples.length - 1;
  return { samples, landIndex, landed, contacts, summary: summarise(samples, landIndex) };
}

/** Release state. The entered angles describe the mean disc axis; wobble is a cone around it. */
function release(input: ThrowInput, side: 1 | -1, inertiaRatio: number): State {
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
  // fixed starting direction of the wobble: sideways in the disc plane
  const bx = Math.sin(pitch) * Math.sin(hyzer);
  const by = side * Math.cos(hyzer);
  const bz = -Math.cos(pitch) * Math.sin(hyzer);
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

/** Ground contact: changes the state in place and returns the upward speed after it. */
function bounce(s: State): number {
  const down = Math.max(0, -s[5]!);
  const up = GROUND.restitution * down;
  const flat = Math.hypot(s[3]!, s[4]!);
  const keep = flat > 0 ? Math.max(0, 1 - (GROUND.bounceFriction * (down + up)) / flat) : 0;
  s[3] = s[3]! * keep;
  s[4] = s[4]! * keep;
  s[5] = up;
  s[6] = s[6]! * (1 - GROUND.flatten);
  s[7] = s[7]! * (1 - GROUND.flatten);
  s[8] = s[8]! * (1 - GROUND.flatten) + GROUND.flatten;
  s[9] = 0;
  s[10] = 0;
  s[11] = 0;
  s[12] = s[12]! * GROUND.spinKept;
  normalise(s);
  return up;
}

/**
 * Straight slide to rest: constant ground friction a plus air drag k v^2, solved exactly.
 * Without the drag a fast, low throw would slide far too long. Wind is ignored on the ground.
 */
function slide(s: State, t0: number, g: number, k: number, dtSample: number, samples: Sample[]): void {
  const v0 = Math.hypot(s[3]!, s[4]!);
  if (v0 < 1e-6) return;
  const a = GROUND.slideFriction * g;
  const drag = k > 1e-9;
  const w = Math.sqrt(a * k);
  const angle0 = drag ? Math.atan(v0 * Math.sqrt(k / a)) : 0;
  const T = drag ? angle0 / w : v0 / a;
  const speedAt = (t: number) => (drag ? Math.sqrt(a / k) * Math.tan(angle0 - w * t) : v0 - a * t);
  const distanceAt = (t: number) =>
    drag ? Math.log(Math.cos(angle0 - w * t) / Math.cos(angle0)) / k : v0 * t - (a * t * t) / 2;
  const dx = s[3]! / v0;
  const dy = s[4]! / v0;
  const count = Math.max(1, Math.ceil(T / dtSample));
  for (let i = 1; i <= count; i++) {
    const t = (T * i) / count;
    const v = i === count ? 0 : speedAt(t);
    const dist = distanceAt(t);
    const f = i / count;
    const nx = s[6]! * (1 - f);
    const ny = s[7]! * (1 - f);
    const nz = s[8]! * (1 - f) + f;
    const len = Math.hypot(nx, ny, nz);
    samples.push({
      t: t0 + t,
      x: s[0]! + dx * dist,
      y: s[1]! + dy * dist,
      z: 0,
      vx: dx * v,
      vy: dy * v,
      vz: 0,
      nx: nx / len,
      ny: ny / len,
      nz: nz / len,
      spin: s[12]! * (1 - f),
      phase: s[13]! + s[12]! * (t - (t * t) / (2 * T)),
      speed: v,
      alphaDeg: 0,
      wobbleDeg: 0,
    });
  }
}

function summarise(samples: Sample[], landIndex: number): Flight["summary"] {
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
  };
}
