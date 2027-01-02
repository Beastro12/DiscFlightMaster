// The model against what is known about real discs. Run: node scripts/run.mjs scripts/reality.ts
// Two kinds of lines. Only the first can fail, and it makes the script end with an error:
//   ok / MISMATCH   measured, filmed or calculated from the laws of motion. Says what, on which disc
//   look            what a player reports, or a flight somebody calculated from film. It tells us where to look. It sets
//                   no number and passes no test: "agrees" proves nothing, "differs" is a question
// Which source is which: docs/DATA_CATALOGUE.md.
import { DISCS, destroyer, wraith } from "../src/data/discs";
import { flyPublishedThrow, PUBLISHED } from "../src/data/validation";
import { type AirInput, type Cover, type Disc, type GroundInput, LEVEL, simulate, SURFACES, type ThrowInput } from "../src/physics";
import { farthest } from "../src/state/advice";
import { type Between, rangeOf } from "../src/state/range";
import { DEFAULT_AIR, DEFAULT_THROW, STARTER_THROW, WITH_WOBBLE } from "../src/state/fields";

const MPH = 0.44704;
const KMH = 1 / 3.6;
const flight = (base: ThrowInput) => (t: Partial<ThrowInput> = {}, a: Partial<AirInput> = {}, disc: Disc = destroyer, g: Partial<GroundInput> = {}) => {
  const s = simulate({ ...base, ...t }, disc, { ...DEFAULT_AIR, ...a }, { skip: false, dt: 2e-3, ground: { ...LEVEL, ...g } }).summary;
  return { carry: s.carryM, right: s.maxRightM, end: s.landingY, high: s.apexM, time: s.airTimeS };
};
/** the ordinary throw of an experienced player */
const own = flight({ ...STARTER_THROW, wobbleDeg: 0 });
type F = ReturnType<typeof own>;
const m = (v: number) => v.toFixed(0);
const say = (f: F) => `${m(f.carry)} m, ends ${m(Math.abs(f.end))} ${f.end < 0 ? "RIGHT" : "left"}, turned ${m(f.right)}, ${f.high.toFixed(1)} high`;
let bad = 0;
const check = (what: string, ok: boolean, detail: string) => {
  if (!ok) bad++;
  console.log(`${ok ? "ok      " : "MISMATCH"}  ${what}\n            ${detail}`);
};
let differs = 0;
const look = (what: string, agrees: boolean, detail: string) => {
  if (!agrees) differs++;
  console.log(`look ${agrees ? "agrees " : "differs"}  ${what}\n            ${detail}`);
};
const rises = (v: number[]) => v.every((x, i) => i === 0 || x > v[i - 1]!);

// 1. Measured throws
// Three Wraiths by drone. The release and the wind were measured too, each with the error they state, so each throw is
// also flown with every release inside that error, and the wind up to twice its error off. The measured landing has to
// lie among those
const near = PUBLISHED.throws.map((p) => {
  const plain = flyPublishedThrow(DISCS.wraith!, p);
  const far = [-1, 1].flatMap((v) =>
    [-1, 0, 1].flatMap((nose) =>
      [-1, 1].flatMap((roll) =>
        [-1, 0, 1].flatMap((launch) =>
          [-2, -1, 0, 1, 2].map((blow) => {
            const r = flyPublishedThrow(DISCS.wraith!, { ...p, speedMs: p.speedMs + 0.6 * v, noseDeg: p.noseDeg + 2 * nose, hyzerDeg: p.hyzerDeg + 5 * roll, launchDeg: p.launchDeg + 2 * launch }, PUBLISHED.tailwindMs + blow);
            return { m: r.modelM, miss: r.missM };
          }),
        ),
      ),
    ),
  );
  return { id: p.id, measured: plain.measuredM, model: plain.modelM, low: Math.min(...far.map((f) => f.m)), high: Math.max(...far.map((f) => f.m)), best: Math.min(...far.map((f) => f.miss)) };
});
check("three Wraiths by drone: the measured distance is inside what the stated errors of the release allow", near.every((n) => n.low < n.measured && n.high > n.measured), near.map((n) => `throw ${n.id}: ${m(n.measured)} m, model ${m(n.model)} (${m(n.low)} to ${m(n.high)}), nearest landing ${n.best.toFixed(1)} m off`).join(" | "));
const flat = own({ hyzerDeg: 0 });
look("a player: own Destroyer, flat at full power, 97 km/h, ends near the line: within 12 m", Math.abs(flat.end) < 12, say(flat));
// The Disc Lab filmed throws of two Destroyers and calculated these flat flights from them. Ours turn over sooner on
// purpose: the throws that were really measured are less stable than such calculated flights. See docs/DISCS.md
const filmed = [40, 50, 60, 70].map((mph) => own({ speedMs: mph * MPH, spinRpm: 20 * mph, launchDeg: 10, noseDeg: 0, hyzerDeg: 0, heightM: 1.5 }));
look("The Disc Lab, calculated: flat Destroyers fade up to 50 mph, near the line at 60 and turn over at 70", filmed[0]!.end > 3 && filmed[1]!.end > 3 && Math.abs(filmed[2]!.end) < 12 && filmed[3]!.end < -30, filmed.map(say).join(" | "));

const rest = simulate(STARTER_THROW, destroyer, DEFAULT_AIR, { ground: LEVEL });
const [touch, stop] = [rest.samples[rest.landIndex]!, rest.samples.at(-1)!];
const skid = Math.hypot(stop.x - touch.x, stop.y - touch.y);
look("a player: a normal full-power drive moves on 5 to 10 m on short, dry grass", skid > 4 && skid < 11, `${skid.toFixed(1)} m`);
// A drive of normal height, the hyzer chosen anew for the wind. A drive that stays low gains nothing: it drops too early
const high = (windMs: number) =>
  [...Array(28).keys()].map((i) => ({ hyzerDeg: 2 * i - 24, ...own({ launchDeg: 10, noseDeg: 0, hyzerDeg: 2 * i - 24 }, { windMs, windFromDeg: 180 }) })).filter((f) => f.end > 0).reduce((a, b) => (b.carry > a.carry ? b : a));
const [still, behind] = [high(0), high(4.5)];
look("a player: a drive with 4.5 m/s behind goes farther, and the disc is more stable (it wants less hyzer)", behind.carry > still.carry + 2 && behind.hyzerDeg < still.hyzerDeg, `${m(behind.carry)} m with hyzer ${behind.hyzerDeg}, calm ${m(still.carry)} m with hyzer ${still.hyzerDeg}`);
// Four Destroyers with hyzer into a headwind of unknown speed, by laser range finder 122 to 125 m. The disc is
// set on this among other things. Release values are the averages and spread of the same player from another day, so a range is compared.
const quantile = (v: number[], q: number) => [...v].sort((a, b) => a - b)[Math.round(q * (v.length - 1))]!;
const lasered = [0, 2, 4].map((windMs) => {
  const far = [-1, 0, 1].flatMap((v) =>
    [-1, 0, 1].flatMap((l) =>
      [-1, 0, 1].flatMap((n) =>
        [6, 9, 12, 15].map((hyzerDeg) => {
          const t = { ...STARTER_THROW, speedMs: (99 + 2.3 * v) * KMH, spinRpm: 1300, launchDeg: 9 + 1.3 * l, noseDeg: 1.4 * n, hyzerDeg, wobbleDeg: 4.6 };
          return simulate(t, destroyer, { ...DEFAULT_AIR, windMs }, { ground: LEVEL, dt: 2e-3 }).summary.totalM;
        }),
      ),
    ),
  );
  return { windMs, low: quantile(far, 0.1), mid: quantile(far, 0.5), high: quantile(far, 0.9) };
});
check("four Destroyers by laser, 122 to 125 m, headwind of unknown speed: inside what 8 of 10 such throws do, in a light wind at least", lasered.slice(0, 2).every((l) => l.low < 122 && l.high > 125), lasered.map((l) => `${l.windMs} m/s: ${m(l.mid)} (${m(l.low)} to ${m(l.high)})`).join(" | "));
// A low, fast drive a player threw in the app: 105 m and 11 m right is "about like that", and "it varies too much" for the ground
const lowThrow = { ...STARTER_THROW, speedMs: 105 * KMH, spinRpm: 1360, launchDeg: 2.5, aimDeg: 1, noseDeg: -1, hyzerDeg: 7, wobbleDeg: 2 };
const low = own(lowThrow);
look("a player: 105 km/h, launch 2.5, nose -1, hyzer 7 goes about 105 m and ends about 11 m right: within 12 m", Math.abs(low.carry - 105) < 12 && Math.abs(low.end + 11) < 12, say(low));
const lowRange = rangeOf(destroyer, lowThrow, DEFAULT_AIR, LEVEL);
const usualRange = rangeOf(destroyer, STARTER_THROW, DEFAULT_AIR, LEVEL);
const wide = (r: Between) => `${m(r.low)} to ${m(r.high)} m`;
look("a player: after a low drive the metres on the ground vary too much for one number, after a normal one less", lowRange.ground.high - lowRange.ground.low > 1.5 * (usualRange.ground.high - usualRange.ground.low), `low ${wide(lowRange.ground)}, normal ${wide(usualRange.ground)}`);
// Fairway drivers at the speed of an experienced player, 60 mph
const fairway = (["teebird", "firebird"] as const).map((id) => ({ id, far: farthest(DISCS[id]!, { ...STARTER_THROW, speedMs: 60 * MPH, wobbleDeg: 0 }, { air: DEFAULT_AIR }).carry }));
look("a player: fairway drivers go 110 m when thrown for it at 60 mph: within 8 m", fairway.every((f) => Math.abs(f.far - 110) < 8), fairway.map((f) => `${f.id} ${m(f.far)} m`).join(", "));
// Tail wind as a player throws it: higher on purpose, nose down, a stable disc that turns right and comes back
const lofted = (["destroyer", "firebird"] as const).map((id) => {
  const at = (windMs: number) =>
    [...Array(24).keys()]
      .map((i) => own({ launchDeg: 14, noseDeg: -2, hyzerDeg: 2 * i - 30 }, { windMs, windFromDeg: 180 }, DISCS[id]!))
      .filter((f) => f.end > 0)
      .reduce((a, b) => (b.carry > a.carry ? b : a));
  return { id, calm: at(0), wind: at(4.5) };
});
look("a player: thrown high with the nose down into 4.5 m/s of tail wind: farther, turns right and comes back, the stable disc gains more", lofted.every((l) => l.wind.carry > l.calm.carry + 4 && l.wind.right > 4 && l.wind.end > 0) && lofted[1]!.wind.carry - lofted[1]!.calm.carry > lofted[0]!.wind.carry - lofted[0]!.calm.carry, lofted.map((l) => `${l.id} ${m(l.calm.carry)} to ${m(l.wind.carry)} m, turned ${m(l.wind.right)}, ends ${m(l.wind.end)} left`).join(" | "));
const wobbling = (wobbleDeg: number) => {
  const more = wobbleDeg - STARTER_THROW.wobbleDeg;
  const with_ = Object.fromEntries(Object.entries(WITH_WOBBLE).map(([k, v]) => [k, STARTER_THROW[k as keyof typeof WITH_WOBBLE] + v * more]));
  return [own({ wobbleDeg }).carry, own({ wobbleDeg, ...with_ }).carry] as const;
};
const [clean, bad10] = [wobbling(2.5), wobbling(10)];
look("a player: a wobble of 10 degrees costs more than 25 m: within a third, with the rest of the release that comes with it", clean[1] - bad10[1] > 25 * 0.67, `${m(clean[1])} to ${m(bad10[1])} m with the rest of the release, ${m(clean[0])} to ${m(bad10[0])} m with the wobble alone`);

// 2. Course design: a hole plays three times its climb longer, more above 10 % (PDGA)
const calm = { air: DEFAULT_AIR };
const from = { ...STARTER_THROW, wobbleDeg: 0 };
const level = farthest(destroyer, from, calm);
const slope = (uphillPct: number) => {
  const ground = { ...LEVEL, uphillPct };
  const t = { ...from, launchDeg: from.launchDeg + uphillPct / 2 };
  const b = farthest(destroyer, t, { ...calm, ground });
  const { landingZ } = simulate({ ...t, launchDeg: b.launchDeg, hyzerDeg: b.hyzerDeg }, destroyer, DEFAULT_AIR, { skip: false, ground }).summary;
  return (level.carry - b.carry) / landingZ;
};
const climbs = [-8, 8].map(slope);
look("rule of course designers (PDGA): a slope of 8 % costs or gives about 3 m for each metre of height, 2 to 4", climbs.every((c) => c > 2 && c < 4), climbs.map((c) => c.toFixed(1)).join(" downhill, ") + " uphill");

// 3. Which way: this follows from the laws of motion and the measured air forces
const speeds = [80, 90, 100, 110].map((v) => farthest(destroyer, { ...from, speedMs: v * KMH, spinRpm: 13 * v }, calm));
check("faster is farther, 80 to 110 km/h, each with its best angles", rises(speeds.map((b) => b.carry)), speeds.map((b) => m(b.carry)).join(", "));
// spin and hyzer: scripts/variables.ts, 40 m out. At the landing a disc that has turned over hides what they do
const nose = [-3, 0, 3, 6].map((noseDeg) => own({ noseDeg }));
check("nose up: higher and more fade, and far up it is shorter", rises(nose.map((x) => x.high)) && rises(nose.map((x) => x.end)) && nose[3]!.carry < nose[1]!.carry, nose.map(say).join(" | "));
const wind = (windMs: number, windFromDeg: number) => farthest(destroyer, from, { air: { ...DEFAULT_AIR, windMs, windFromDeg } }).carry;
const [head, tail] = [wind(4, 0), wind(4, 180)];
check("4 m/s of headwind, thrown for it: shorter", head < level.carry - 3, `${m(head)} m, ${m(level.carry)} calm. Tail wind ${m(tail)} m for the longest throw, which stays low`);
// The record of 2012: 255 m, measured with 6.5 m/s behind. The release was not published. 40 m/s is what the fastest arms reach
const fast = { ...from, speedMs: 40, spinRpm: 1500, launchDeg: 10, hyzerDeg: 16, noseDeg: 0 };
// a throw this fast has more than one good angle, so the search starts from several and the best one counts
const best = (air: AirInput) =>
  Math.max(...[4, 10, 16].flatMap((launchDeg) => [4, 16, 28].map((hyzerDeg) => farthest(destroyer, fast, { air }, { launchDeg, hyzerDeg }).carry)));
const record = best({ ...DEFAULT_AIR, windMs: 6.5, windFromDeg: 180 });
const without = best(DEFAULT_AIR);
look("distance record of 2012 with 6.5 m/s behind, 255 m: within a tenth for a throw of 40 m/s", Math.abs(record / 255 - 1) < 0.1 && record > without + 10, `${m(record)} m, ${m(without)} without wind`);
const into = own({}, { windMs: 4 });
const calmThrow = own();
check("the same throw into a headwind turns more", into.end < calmThrow.end && into.right >= calmThrow.right, `${say(into)} | calm ${say(calmThrow)}`);
const thin = own({}, { elevationM: 1600 });
check("high altitude: more fade", thin.end > calmThrow.end, say(thin));

// Discs next to each other, thrown with hyzer, flat and with anhyzer. For years only flat flights were looked at, and with
// hyzer our Firebird flew shorter than the Buzzz. What the air does to them was calculated and measured, so this can fail:
// the Firebird has less drag for its lift, and it is more stable
const pair = [8.5, 0, -10].map((hyzerDeg) => [DISCS.firebird!, DISCS.buzzz!].map((d) => own({ hyzerDeg }, {}, d)));
check("Firebird and Buzzz at 97 km/h with hyzer, flat, with anhyzer: the Firebird ends further left each time, and is farther as soon as it does not fade all the way", pair.every(([f, z]) => f!.end > z!.end || z!.carry < 0.8 * f!.carry) && pair.slice(1).every(([f, z]) => f!.carry > z!.carry), pair.map(([f, z]) => `${say(f!)} against ${say(z!)}`).join(" | "));
// What players agree on
const known = ["destroyer", "wraith", "firebird", "roadrunner", "teebird", "buzzz", "roc", "aviar"];
const each = Object.fromEntries(known.map((id) => [id, DISCS[id]!] as const).map(([id, d]) => [id, own({ speedMs: 85 * KMH, spinRpm: 1150, hyzerDeg: 5 }, {}, d)]));
const list = Object.entries(each).map(([id, x]) => `${id} ${m(x.carry)} m/${m(x.end)}`).join(", ");
const drivers = ["destroyer", "wraith", "firebird", "roadrunner", "teebird"];
look("players: Firebird fades harder than the other drivers", drivers.every((id) => id === "firebird" || each[id]!.end / each[id]!.carry < each.firebird!.end / each.firebird!.carry), list);
look("players: Roadrunner ends farthest right", Object.entries(each).every(([id, x]) => id === "roadrunner" || x.end > each.roadrunner!.end), list);
look("players: distance drivers go farther than midranges", Math.min(each.destroyer!.carry, each.wraith!.carry) > Math.max(each.buzzz!.carry, each.roc!.carry), list);

// Ground. How soft turf is was measured with golf balls, what a disc does on it was not: only the order can fail
const spots = (from: number, to: number) => {
  const list: { ran: number; hop: number }[] = [];
  for (let k = 0; k < 90; k++) {
    const r = (j: number) => Math.abs((Math.sin(k * 12.9898 + j * 78.233) * 43758.5453) % 1);
    const f = simulate({ ...DEFAULT_THROW, speedMs: 19 + 9 * r(1), spinRpm: 900 + 500 * r(2), launchDeg: 3 + 12 * r(3), noseDeg: 5 * r(4) - 2, hyzerDeg: 45 * r(5) - 15, wobbleDeg: 3 }, destroyer, DEFAULT_AIR, { ground: LEVEL });
    const [a, b] = [f.samples[f.landIndex]!, f.samples.at(-1)!];
    const tilt = (Math.acos(Math.min(1, Math.abs(a.nz))) * 180) / Math.PI;
    if (tilt >= from && tilt < to) list.push({ ran: Math.hypot(b.x - a.x, b.y - a.y), hop: Math.max(...f.samples.slice(f.landIndex).map((q) => q.z)) });
  }
  const mid = (v: number[]) => [...v].sort((a, b) => a - b)[v.length >> 1]!;
  return { ran: mid(list.map((l) => l.ran)), hop: mid(list.map((l) => l.hop)) };
};
const [level0, some20, steep] = [spots(0, 15), spots(15, 30), spots(30, 50)];
check("a steep landing skips higher and shorter than a moderate one, a flat one stays down", steep.hop > some20.hop && steep.ran < some20.ran && level0.hop < some20.hop, [level0, some20, steep].map((q, i) => `${["flat", "15 to 30°", "over 30°"][i]}: ${q.ran.toFixed(1)} m on, ${q.hop.toFixed(2)} m high`).join(" | "));
const slide = (cover: Cover) => {
  const f = simulate(STARTER_THROW, destroyer, DEFAULT_AIR, { ground: { ...LEVEL, cover } });
  const [a, b] = [f.samples[f.landIndex]!, f.samples.at(-1)!];
  return Math.hypot(b.x - a.x, b.y - a.y);
};
const covers = ["snow", "long", "grass", "hard", "ice"] as const;
const slid = covers.map(slide);
check("metres after the landing: snow least, then long grass, short grass, hard ground, ice", covers.length === Object.keys(SURFACES).length && rises(slid), covers.map((c, i) => `${c} ${slid[i]!.toFixed(1)}`).join(", "));

// Wobble. A film at 120 pictures per second shows 8 pictures of a drive in free flight, from the side: 38.6 wobbles per
// second (37.1 to 40.0). The spin of that throw was not measured, but the same player spins 1,168 to 1,360 rpm.
const rhythm = (spinRpm: number) => {
  const run = simulate({ ...DEFAULT_THROW, spinRpm, wobbleDeg: 5.4 }, destroyer, DEFAULT_AIR, { skip: false, sampleEvery: 1 });
  const tilt = run.samples.slice(0, 250).map((s) => Math.atan2(-s.nx, s.nz));
  const tops = run.samples.slice(1, 249).filter((_, i) => tilt[i + 1]! > tilt[i]! && tilt[i + 1]! >= tilt[i + 2]!);
  return (tops.length - 1) / (tops.at(-1)!.t - tops[0]!.t);
};
const [slow, quick] = [rhythm(1168), rhythm(1360)];
check("wobble rhythm of a filmed drive, 37.1 to 40.0 per second", slow < 40 && quick > 37.1, `${slow.toFixed(1)} to ${quick.toFixed(1)} per second at 1,168 to 1,360 rpm`);

// Lee 2018: a golf driver (Surf, 21.5 cm, 160 g and a 15 g sensor under it), nine throws of 70 to 80 m, about 1,000 rpm.
// It lost 2.6 to 3.1 % of its spin per second. Release speeds are not given: every throw here that flies as far and as long.
const surf = { ...wraith, massKg: 0.175, diameterM: 0.215 };
const loss: number[] = [];
for (let speedMs = 17; speedMs <= 25; speedMs++)
  for (const launchDeg of [8, 11, 14, 17, 20])
    for (const noseDeg of [-2, 2, 6])
      for (const hyzerDeg of [0, 15]) {
        const run = simulate({ ...DEFAULT_THROW, speedMs, launchDeg, noseDeg, hyzerDeg, spinRpm: 1003 }, surf, DEFAULT_AIR, { skip: false, dt: 2e-3 });
        const [a, b] = [run.samples[0]!, run.samples[run.landIndex]!];
        const far = Math.hypot(b.x, b.y);
        if (far < 70 || far > 80 || b.t < 3.6 || b.t > 5.3) continue;
        loss.push((200 * (Math.abs(a.spin) - Math.abs(b.spin))) / (Math.abs(a.spin) + Math.abs(b.spin)) / b.t);
      }
loss.sort((a, b) => a - b);
const middle = loss[loss.length >> 1]!;
check(
  "spin loss of a golf driver with a sensor, 2.8 % per second: within a third",
  Math.abs(middle / 2.77 - 1) < 1 / 3,
  `${middle.toFixed(1)} % per second, ${loss[0]!.toFixed(1)} to ${loss.at(-1)!.toFixed(1)} over ${loss.length} throws`,
);

// After landing: no long crawl. A disc on grass is not seen creeping at walking pace for seconds (own judgement).
const crawl = [80, 97, 115].map((kmh) => {
  const run = simulate({ ...STARTER_THROW, speedMs: kmh * KMH }, destroyer, DEFAULT_AIR);
  const ground = run.samples.slice(run.landIndex);
  const slowAt = ground.filter((s) => s.speed < 2);
  return { total: ground.at(-1)!.t - ground[0]!.t, slow: slowAt.length ? ground.at(-1)!.t - slowAt[0]!.t : 0 };
});
look("own judgement, after landing: under 1.5 s at walking pace", crawl.every((c) => c.slow < 1.5), crawl.map((c) => `${c.total.toFixed(1)} s on the ground, ${c.slow.toFixed(1)} s slow`).join(" | "));
console.log(`\n${bad} mismatch${bad === 1 ? "" : "es"}. Worth a look: ${differs}`);
if (bad) process.exitCode = 1;
