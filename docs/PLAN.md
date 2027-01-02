# DiscFlightMaster: plan

**The goal now (P, 31 Dec 2026):** a disc golf simulator where you change the disc, the throw, the surroundings and the ground, and see what happens. Get that right first.
1. **Simulator:** any disc, throw, wind, air, ground and slope, compared side by side.
2. **Then "What to work on":** which one thing in my throw brings the most, and how sure that is. Built: `src/state/advice.ts` calculates, `src/ui/WorkOn.tsx` shows it. What it answers is in [CALCULATIONS.md](CALCULATIONS.md).

**Open, needs measurements or a decision**
- **Speed against distance:** nobody has published a controlled measurement with golf discs. The app gives a range. Ten measured throws of one disc would settle it for that disc.
- **Peak height:** never compared with film. The best throws in the model stay low.
- **Bounce off a trunk, speed lost in leaves:** calculated or estimated, not measured. **Metres on the ground:** from turf measured with golf balls, never with a disc.
- **Fourteen discs are held back.** They failed a test of 1 Jan 2027, and part of that test was an opinion, which now decides nothing. Some pass everything today, see [DISCS.md](DISCS.md). Ten throws of each in the field would settle it.

**Kept for later:** plastic, use without internet, video export, a cloud of landing points, real holes.

What follows is the first plan, kept for its reasons.

> This is the plan the project started with. The numbers in it were replaced on 31 Dec 2026: see [PHYSICS.md](PHYSICS.md) for the settings in use. 60 mph = 350 ft is a result now, not a target.

Claim tags: **VER** checked at the source · **INF** my calculation or conclusion · **UNV** not confirmed · **P** project owner decided.

## Context
You want an open-source disc golf flight simulator in the browser: set release stats, watch the flight, compare throws. (P)
Turn and fade must come out of real aerodynamics, not a curve drawn from flight numbers. (P)
The repo holds only a README. No app code exists. Approved 30 Dec 2026.

**In one line:** a tested TypeScript physics engine, built on measured Wraith data, adjusted to fly like a Destroyer, shown in a Three.js app on GitHub Pages.

## 1. Decisions (all P)
| Topic | Choice |
|---|---|
| Disc | Destroyer, 12/5/-1/3. One disc in v1, stored as a data object |
| Calibration target | 60 mph gives about 350 ft, clean, flat, no wind |
| Inputs | Speed, spin, launch, nose, hyzer, wobble; BH/FH; RH/LH; wind; elevation/air density |
| Views | 3D with tee and follow cameras plus scrubbable replay; top and side; numbers and charts |
| Landing | Simple skip |
| Wobble | Real physics; damping rate labelled as an estimate |
| Units | Toggle, metric first |
| Compare and share | Up to 5 flights, saved in the browser, shareable by URL. No accounts, no server |
| Stack | TypeScript, Vite, Three.js, Preact |
| Hosting, licence | GitHub Pages, GPL-3.0 |
| Devices | Desktop first, fully usable on phone, keyboard, contrast, colour-blind safe, reduced motion |

## 2. What the research showed

### Background claims checked
| Claim | Verdict |
|---|---|
| TechDisc reports speed, spin, launch, nose, hyzer, wobble | **Right** (VER). Two catches: nose is measured against the flight path, not the horizon. Its flight distance is **simulated**, not measured |
| Hummel 2003 is a common start | **Right, but not the best base** (VER). It is a Frisbee, and the damping comes from one 15 m throw. Driver data exists, see below |
| Newer or driver-specific data and open models may exist | **Yes** (VER). shotshaper (GPL-3.0) and Kamaruddin's wind tunnel thesis |
| Driver is about 21.1 cm, 165-175 g, wide low rim | **Right** (VER, PDGA). Destroyer: 21.1 cm, 1.4 cm high, 2.2 cm rim, max 175.1 g |

### TechDisc
No code, algorithm, scraped throws or simulator output from TechDisc is used here. Its terms of service (section 4) do not allow reverse engineering or using the service to build a similar product (VER). Its flight distances are simulated, so they would not be a reference anyway (VER). Players can compare the model with **their own** exported release stats and field distances.

### Data we build on
| Source | Gives us | Limit |
|---|---|---|
| Giljarhus 2022 + shotshaper tables (CC BY 4.0 / GPL-3.0), VER | Wraith lift, drag, moment from -90 to 90°, inertia, 3 measured throws | CFD, checked against wind tunnel; not a Destroyer |
| Kamaruddin 2011, wind tunnel, VER | Wraith trim 4°, Flick (12/3/1/5) trim 1°, lift and drag values | No open licence: we cite numbers, never copy the document |
| PDGA approval, VER | Destroyer dimensions and weight | No aerodynamics |
| Hummel 2003, VER | Damping structure | Frisbee. Its text and code disagree on spin decay (about 10 s vs 69 s at 60 mph) |
| Koch 2024, via a news summary, UNV | Advanced players about 57 mph, 1,100 rpm, with a midrange (Buzzz) | Paper itself not opened |

### What fit, what did not, what changes
| Finding | Course change |
|---|---|
| **No published Destroyer aerodynamics found.** Wraith is the closest sibling | Wraith is the base. Destroyer is labelled "estimated" in the app |
| Raw Wraith data at 60 mph turns over: 253 ft, finishing right (INF) | Shift the moment curve so the disc is more stable |
| Shift of +0.012 (trim about 2°, between Wraith and Flick): **348 ft**, 23 ft apex, 6.9 s, at 1,100 rpm, launch 10°, nose -3°, hyzer 8° (INF) | This is the starting calibration |
| The same disc thrown flat drifts 37 ft right, then fades back 16 ft (INF) | Turn and fade do emerge from the physics |
| **The 3 measured Wraith throws do not support that shift.** They fit best with none (rms 8.5 m vs 13.4 m) (INF) | The shift rests on your 350 ft target, not on measurement. The app and docs say so. A plain Wraith ships as test data |
| No measured source confirms 60 mph gives 350 ft. The one player test suggests nearer 390 ft (weak) | 350 ft stays the **design target** (P), never shown as a verified fact |
| Our distance grows 11-13 ft per mph (INF). A radar study says about 7 (UNV, second-hand) | Known weak spot. Reported on the validation page, not hidden |
| TechDisc distances are simulated (VER) | Your TechDisc export supplies **inputs** only. Your field distances are the truth |
| No skip or grass friction data found | Skip constants are assumptions, set in one place |
| Table `dd2` was first taken for a Discmania disc. It is the Wraith (VER) | Every number gets a source line and a second look before it enters the data files |

**Where this is weakest:** one target number cannot pin down lift, drag and moment at once. Several settings give 350 ft. Your field throws are what decide between them.

## 3. Physics model
State: position, velocity, disc axis **n**, tumbling rate **w**, spin **Ω**. This is full 6-DOF for a spinning symmetric disc. Only the rim marking's rotation angle is left out of the forces, because symmetry makes it irrelevant. It is tracked for drawing.

- Air-relative velocity: `u = v - wind`, `q = ½ρ|u|²`, `A = πd²/4`
- Angle of attack: `α = -asin(û·n)`
- Forces: lift `qA·CL(α)` perpendicular to **u** in the disc's plane of symmetry; drag `qA·CD(α)` against **u**; gravity
- Pitch moment: `qAd·CM(α)` about the axis `x̂×n`, where **x̂** is the airflow direction projected on the disc
- Damping: `qAd·Cmq·w·d/(2|u|)`. Spin decay: `qAd·Cnr·Ω`
- Rotation: `dn/dt = w×n`, `It·dw/dt = τ - Iz·Ω·(w×n)`
- Integrator: RK4, fixed 1 ms step. Halving the step moved distance by about 0.01 ft or less (INF)

**Why it turns and fades:** the moment tries to pitch the disc. Spin converts that into roll. Fast flight has low α, so the disc rolls one way (turn). As it slows, α rises, the moment flips sign, and it rolls back (fade).

| Parameter | Start value | Basis |
|---|---|---|
| CL, CD, CM tables | Wraith, CM shifted +0.012 | VER tables, INF shift |
| Mass, diameter | 175 g, 0.211 m | VER |
| Iz/m, It/m | 7.465e-3, 3.755e-3 m² | VER for Wraith. My Destroyer estimate, 7.0-8.1e-3 and 3.5-4.0e-3, brackets them (INF) |
| Pitch damping Cmq | -0.35 | INF, strip theory gives about -0.31. A 10° wobble falls to 2.6° in 0.2 s |
| Spin decay Cnr | -1.9e-5 s/rad | INF, skin friction range -1.1 to -2.8e-5 |
| Side force, spin-induced roll | 0, slot kept in the data object | VER near zero without spin. With spin: unknown for drivers |
| Air density | Standard atmosphere from elevation and temperature | Humidity ignored |
| Wind | Uniform with height | Simplification; overstates wind near the ground |

- **Angles:** the common convention, so your own numbers can be typed in as they are. Nose relative to flight path, launch relative to horizon, hyzer positive. For forehand or left hand the picture mirrors.
- **Wobble:** half-angle of the cone around the release axis, fixed starting phase. The entered angles are the average attitude, so wobble does not secretly change the aim.
- **Skip:** on contact, a bounce with restitution and friction, at most 3 contacts, then a slide to rest. Carry and total distance are shown separately. The 350 ft target is **carry**.

## 4. Architecture
```
src/physics/    pure engine: simulate(throw, disc, air) -> Flight. No DOM, no Three.js, no clock, no randomness
src/data/       discs/destroyer.json, discs/wraith.json, each value with its source and tag
src/state/      throws, units, playback, localStorage, URL encoding
src/render3d/   Three.js field, disc, trail, cameras
src/render2d/   top view, side view, charts (own SVG)
src/ui/         Preact controls, stats, compare list, validation page
tests/          physics, regression, browser tests
docs/           PLAN.md, DATA_CATALOGUE.md, PHYSICS.md
```
- **One flow:** inputs → `simulate` → a finished list of samples → every view reads the same samples. Views never do physics.
- **Playback** is one time value, so replay, scrubbing, charts and cameras stay in sync. Video export can later step that same value frame by frame.
- **URL:** versioned `#` fragment with inputs and disc id only. The flight is recomputed. Bad values are clamped and reported.
- **Deterministic:** same browser, same input, identical result. Across browsers tiny rounding differences are possible; the limit is 1 mm.
- **Reuse:** shotshaper's data tables with attribution. Its code is not copied. My scratch model is a cross-check for the TypeScript engine.
- **Tools:** Vitest, Playwright, GitHub Actions. A rule in CI blocks `src/physics` from importing UI code.

## 5. Calibration and validation
**Tests that block a release**
1. Theory: vacuum range matches the formula; gyroscopic precession and wobble frequency match theory; halving the step changes distance by under 1 cm.
2. Same input twice gives an identical flight. LH mirrors RH exactly.
3. Trends:
   - more spin: less right turn
   - more nose-up (from 0°): more drag, higher, shorter
   - more speed: more turn
   - headwind: more turn
   - thinner air: less lift and drag
   - wobble: dies out
4. Destroyer, reference throw: carry 350 ft ± 10, apex 15-35 ft, 6-8 s. Thrown flat: goes right first, then back left.
5. Wraith, 3 published throws: carry within 20% of measured, the accuracy the paper itself claims.
6. TypeScript engine agrees with my separate Python model within 0.5%.

**Reference throw:** my first angles (launch 10°, nose -3°) sit inside a range from TechDisc's help pages. M1 picks them again from our own model and the published driver simulation (best launch 9°, Kamaruddin 2011), then recalibrates.

**Calibration:** fit the moment shift, drag scale and lift scale. Bounds come from the Wraith and Flick wind tunnel values. Report the whole range that hits the target, not one magic answer.

**Your data:** import a TechDisc CSV, enter the real landing distance and side offset per throw, see predicted vs actual. Ten or more throws, tape or laser measured, noting wind. Hold back a third to test the fit. Column names are undocumented (VER), so the importer lets you map columns until I see a real export.

## 6. Milestones
Each ends with a report (where we are, what is next), a QA block, and a **private preview page** for you to click. Work is pushed to `claude/confident-fermat-88v9tv` only.

| | Build | You check in the browser |
|---|---|---|
| **M0** Foundation | Plan, data catalogue, GPL-3.0, attributions, disc files, project skeleton, CI | Docs are readable on GitHub. Every disc number has a source |
| **M1** Physics | Engine, all tests in section 5, bare page with inputs and results | Reference throw shows about 350 ft / 107 m. Raise spin: less turn. Same input: same numbers |
| **M2** 3D and replay | Field with distance marks, disc, trail, tee and follow cameras, play, scrub, speed | Watch the disc turn then fade. Drag the slider back and the disc follows exactly. Switch cameras mid-flight |
| **M3** Views and stats | Top view, side view, stats, charts for speed, spin and height, unit toggle | Peak height in the side view equals the stat. Toggle units: numbers convert, flight does not change |
| **M4** Compare and share | Up to 5 flights, save, name, delete, share URL | Open a copied link in a private window: same flights, same numbers. Reload: saved throws remain |
| **M5** Conditions | BH/FH, RH/LH, wind, elevation, temperature, wobble, skip | RH to LH mirrors the path. Headwind adds turn. 10° wobble visibly settles. Carry and total differ on a skip |
| **M6** Validation | Validation page, CSV import, field distances, recalibration | Page shows model vs 3 Wraith throws, errors included. Load your CSV and see predicted vs actual |
| **M7** Finish | Phone layout, keyboard, contrast, reduced motion, README, Pages workflow | Whole flow works on your phone and by keyboard alone. Public link loads |

**Order of work:** M0 and M1 run first, in sequence, because everything depends on them. After M1, agents work in parallel: 3D, 2D and charts, state and sharing. I review and test each result before merging it in.

**Needed from the project owner**
- M6: TechDisc CSV and field distances. Without them M6 ships the importer, and calibration stays "design target".
- M7: merge to `main` and switch Pages on (Settings → Pages → GitHub Actions). I open a pull request only if you ask.

**Left out of v1:** video export, more discs, roll, trees, terrain, accounts.

## 7. Verification
```bash
npm ci
```
```bash
npm run check
```
```bash
npm run dev
```
`check` runs types, lint, physics tests and the build. Playwright then drives the built app on desktop and phone sizes: enter the reference throw, play, scrub, compare 5, reload, open a share link. I look at screenshots at every milestone.

## 8. Risks
| Risk | Response |
|---|---|
| The Destroyer is an estimate | Labelled in the app; your field data replaces it |
| Near 70 mph and flat, the disc turns over suddenly (426 ft at 65, 372 at 70) (INF) | Real discs do this too, but our speed may be off. Shown on the validation page |
| Slow phones | Not supported (P): the field is made for a good phone, with every pixel of its screen |
| Preview page may block saved throws (UNV) | Test in M1. Otherwise check M4 on Pages |

## Sources
- Giljarhus, Gooding, Njærheim 2022, Sports Engineering 25:26, doi 10.1007/s12283-022-00390-5
- shotshaper, github.com/kegiljarhus/shotshaper, commit c99e7a5
- Kamaruddin 2011, PhD, Manchester, tables 4.1 and 5.6; Kamaruddin et al. 2018, accepted manuscript
- Hummel 2003, MSc, UC Davis
- Weizman, Tan, Fuss 2020, doi 10.3390/proceedings2020049066
- Koch et al. 2024, doi 10.1063/5.0229599 (paper not opened)
- PDGA approved discs: Destroyer, approved 26 Jun 2007
- TechDisc help pages, techdisc.freshdesk.com
- TechDisc terms of service, last updated 26 Feb 2023, sections 1, 4 and 7
- Full list with grades and gaps goes to `docs/DATA_CATALOGUE.md`
- Not reached: Turner 2025 thesis, Potts 2005, Crowther and Potts 2007, Honeycutt 2020

## Changes since approval
| Change | Why |
|---|---|
| Reference throw is now 60 mph, 1,100 rpm, **launch 9°, nose 0°, hyzer 0°** | Section 5 promised angles from independent sources. 9° is the best launch in Kamaruddin's driver simulation; nose and hyzer 0 are simply neutral. It carries 347 ft with the shift unchanged (INF) |
| The three-throw comparison is now a position error over the shared flight time | Section 2 quotes landing-based numbers (8.5 vs 13.4 m). The independent review could not reproduce the old landing numbers; ignore them. It also showed that Wraith throws cannot test a Destroyer shift, so "do not back the shift" was the wrong conclusion |
| Every number that affects a flight follows the rule in [CALCULATIONS.md](CALCULATIONS.md): measured, else calculated, else openly unknown | Decision of the project owner (P) |
| Wobble damping calculated, landing as a rigid-body collision, standard wind profile | Replaces three guesses |
| No line ahead of the disc, real disc shape and size, no blue | Feedback on the first preview (P) |
| 2 Jan 2027: the ground is a soft layer, not a rigid-body collision | See [CALCULATIONS.md](CALCULATIONS.md) |
| 2 Jan 2027: lift and drag of the drivers are set on measured throws | See [DISCS.md](DISCS.md) |
| 2 Jan 2027: an opinion, the project owner's included, sets no number and passes no check | It only raises a question (P) |

## Order from here (P, 31 Dec 2026)
1. Settle every flight variable first, see [CALCULATIONS.md](CALCULATIONS.md). What is worth measuring next, and why: [ACCURACY.md](ACCURACY.md).
2. Then redesign the animation once, from the final flight logic. **Done on 31 Dec 2026**, see below.

## How fast it looks (31 Dec 2026)
The owner saw slow motion (P), yet 6.0 s of flight showed as 6.0 s (VER). The cause was the picture, not the clock. Big things look slow, and so does an empty field seen from high up (UNV, from work on size and speed and on racing games).

Standard throw, slowest moment in the air, calculated from the camera path (INF). First version against the cameras of today, which fly above the disc:

| Measure | First | Goal | Flight | Close |
|---|---|---|---|---|
| Disc drawn, times real size | up to 9 | 1 | 1 | 1 |
| Ground passing under the camera, rad/s | 1.0 | 1.5 or more | 1.9 | 1.8 |
| Trees passing per second | 0.5-1 | 5 or more | 5 or more | 5 or more |

- The goal for the ground was 3 rad/s while the camera stayed low. It flew **under** the disc for 85 % of the standard throw, up to 3.6 m, and showed its underside against the sky. The owner wants to look down on the disc (P), so the camera is higher and the ground passes more slowly. To make up for it the camera stays closer, 6 to 12 m instead of up to 33 m, and the disc needs no enlarging.
- `tests/unit/film.test.ts` holds these goals for six ordinary throws on a desktop and a phone picture, and for ten throws that the camera is above the disc at every moment.
- **Trees** are out of the way by default: they make room for every flight shown. Switched on, they stand still and stop the disc.
- **Known limits:** in the Flight view the disc flies straight away from you for the first 2 s and hardly moves across the picture. That is what a thrower sees. The ground and trees carry the speed. The still Tee view has to draw a disc at the far end larger than it is, as a dot of 4 pixels.
- **Other works read:** three open browser games (SeanHazley/disc-golf, Bynzski/disc-it, Zabonkybro/disc-golf, VER). All follow 5 to 9 m behind, low, with a 48 to 58 degree lens and trees close by. None states a licence, so ideas only, no code.

## Camera views (31 Dec 2026)
The owner asked for viewing angles like the best games and simulators (P). Measured on public store pictures and films of HYZR and True Disc Golf, and one App Store picture of TechDisc (VER for what the pictures show, INF for metres, worked out from the size of the disc and the horizon). No service was used and no design copied.

| | Others | Flight view here |
|---|---|---|
| Start | on the throw line, eye height, 1-3 m behind the disc | 3 m behind, 1.9 m high |
| Horizon at the start, from the top | 42-50 % | 37 % |
| In flight | one move, 20-35 m behind, 3-5 m high | one move, 6-12 m behind, always 0.9-1.9 m **above the disc** (P) |
| Landing | about 10 m away, 3-4 m high, horizon 23-28 % | about 7 m, 3 m, from 24 % |
| Disc at rest, from the top | about 58 % | 57-59 % |

- **Flight** (first choice): the view above. Two seconds after the disc has stopped it steps back and shows the whole path.
- **Tee:** stands still behind and above the tee with the whole path in view.
- **Close:** about 1.3 m behind the disc and 0.6 m above it, to see the stamp turn, wobble and tilt.
- **Side** and **Above:** far enough away that the whole of every shown throw is in the picture. Trees in the way are cut open, and looking down from high the haze gets thinner.
- **Fit:** brings every shown throw into the picture, from where you look now, and hands the camera over to you.
- **Yours:** turn, move and zoom yourself, or keep one place and go back to it.
- `tests/unit/frame.test.ts` holds that Side, Above and Fit show every landing: all places, 200 mixed throws, five sizes of the picture.
- `tests/unit/film.test.ts` holds these numbers, and that no camera flies through a tree.

## Screen (31 Dec 2026)
Asked for by the owner (P):
- **On a phone the picture has the whole screen.** Numbers and buttons are two lines at its lower edge, the settings slide over it in four parts: from the right when held sideways, from below when upright. Measured on the owner's phone the old layout left the field 27 % of the screen (956 × 369 inside Edge, 62 px kept clear for the camera island); now 70 % is free. `tests/e2e/phone.spec.ts` holds this at seven screen sizes.
- **In a wide window the field fills it too** (1 Jan 2027). Measured at 1440 × 900 the old page gave the field 40 % of the window, 31 % without the card on it, and was 2.4 windows long. Now 62 to 78 % is free, depending on the window, and the page does not scroll. Six words at the top open their part at the right, a second click closes it. The numbers of the throw and the line to play it stand in a bar below. Key H leaves only field and bar. `tests/e2e/desk.spec.ts` holds that nothing covers anything else at five sizes, and that all of the old page is at most two clicks away.
- **The numbers under the field are the controls** (1 Jan 2027, approved by the owner). `src/ui/Release.tsx`.
  - Rest on one for a quarter of a second, or hold it with a finger: the field shows **what it does**. Seven lines, the throw and three steps to each side, all else the same. Three steps of what one of four throws reaches (`TYPICAL_STEP`, measured) hold about 19 of 20 throws of an experienced player. Each line ends with its value and distance, or only the two ends do where there is no room. `src/state/fan.ts`.
  - Wind opens by direction instead: the same wind from eight sides, and 4 m/s when none is set. Aim only turns the picture and the spread of the release height was never measured, so these two have no fan.
  - Spin shows next to nothing, and the sentence says so. Wobble brings the rest of a bad release along, as its slider does, and says that real throws lose more than the model.
  - Drag one sideways to change it, with Shift ten times finer, or use the arrow keys. Then it waits for the Throw button. "was 96.8" puts the old value back. A click opens the settings as before.
  - No fan in the middle of a flight, while the result is a secret, or while shots of a list are on the field.
  - `tests/unit/fan.test.ts`: each line is the flight that the same number gives when it is set by hand, and one step brings what "Work on" says it brings (within 15 cm, that screen flies in coarser steps of time).
- **The landing can be pulled** (1 Jan 2027, approved by the owner). `src/state/pull.ts`, `pulling.ts`, `src/ui/Pull.tsx`.
  - It turns "what happens if" round into "how do I get it there". Same physics, searched backwards: no flight changes.
  - Click the landing marker, or the button under the numbers. The view goes to Above, because behind the thrower one pixel at 120 m is about 2 m. Pull the ring; on a phone slide anywhere, so that the finger hides nothing. Arrow keys move it by 1 m, with Shift by 5 m, Escape puts all back.
  - Two numbers may change at a time: launch and hyzer, or aim and power. Three give no clear answer. Nose, wobble and height stay. Spin goes along with the speed.
  - The answer is the throw with little change, in typical steps (`TYPICAL_STEP`), that lands within 1 m. One step may cost 15 cm beside the spot. Without that price a Mamba got 18 km/h more for the last 75 cm.
  - The line that was pulled to the spot stays when it is let go, also where another throw would need less. Only when that line does not get there does it look for another one.
  - "Not possible" is often the right answer. Then a sentence says how near it gets and what the other two numbers do.
  - It aims at the landing, not at where the disc stops: how far a disc goes on the ground is an estimate.
  - Checked with 28 discs, 12 spots each, both ways (672): every one lands within 1 m, or nothing does. Against a slow search over everything, also over hills, past trees, by the mando and in wind: nothing lands more than 1 m nearer.
- **Frozen discs:** a switch under Lines. The chosen throw shows its disc at every half second, or every second one where they are crowded, with its true tilt and a dark underside. Larger than life, 36 points wide, so they are left out while the camera flies behind the disc: there they would make the flight look slow.
- **Throws are chips at the top left:** choose, hide, show only this one. The line of the chosen throw can be hidden too, its disc stays.
- **Your own camera** (`src/render3d/own.ts`, `gestures.ts`): any place above the ground. Stay keeps place and direction, Look turns after the disc and zooms like television, Follow keeps distance and angle. It keeps its place for the next throw.
- **No thrower (P, 2 Jan 2027).** A figure that ran up and threw was live for one day. The owner had it taken out, so the disc flies by itself again and the Flight camera starts 3.4 m behind the tee.
- **Path off** hides everything that tells the result before the landing: line, marker, numbers, table, maps, curves, and the frame of the picture, which would otherwise fit the flight.
- **Numbers inside the picture**, so nobody scrolls to see them. A small strip leaves out the release height; it is in the settings and the table.
- **One, the last five, or all.** The owner wants one disc on the field when they ask for it, and the last five drawn (P). "One" shows the throw in hand. "Last 5" writes down every press of Throw: the throw in hand flies, the four before it lie where they stopped, each with its own number, colour, wind and place. It never touches the throws that are kept, and "Keep" moves one over. "All" is what there was: every kept throw in the air at once. A browser tab remembers the last five until it is closed.
- **Coach.** Which shot, what to work on, how to reach a spot and my numbers stood in three places. They are one part of the settings now (P).
- **Clear lines, or quiet ones.** The owner first asked for discreet lines, then to see them better (P). Clear ones are thick with a dark edge and come first, the thin ones are one switch away. Neither is ever drawn across a disc: measured in five cameras at four moments with five throws, no point of the disc was covered (VER). Lines can be off, behind the disc, or whole. In the Close camera the line behind the disc is not seen, because the camera stands on it. The red line is the hardest to see on grass for eyes that lack red (colour distance 4 to 8, others 11 and more), there its dark edge has to do.
- **Five colours as far apart as possible**, checked for colour-blind eyes (difference of 10 or more on white, 8 or more on the field), each with a number and a dash pattern.
- **The disc carries its own stamp, the flying disc golf master (P).** He sits cross-legged on his disc and makes one hover over each hand; basket chains close the ring between "DISC FLIGHT MASTER" and the flight numbers. Drawn for this app, not a maker's art. One drawing in `src/ui/emblem.ts` for the disc in flight, the disc card, the logo and the icons (`scripts/icon.ts`). Small sizes show only his head. It keeps to what disc makers ask of a hot stamp (UNV, several makers' guides): under half of the plate covered, no solid spot wider than 13 mm, no line under 0.7 mm. The first full drawing had 26 % and 7 mm (INF). Light foil on dark plastic, dark foil on light plastic.
- **The drawn disc has the PDGA sizes of a Destroyer:** 21.1 cm wide, 1.4 cm high, rim 2.2 cm wide and 1.2 cm deep. At 175 g that shape needs plastic of 1.11 g/cm³, and it turns 5 % more easily than the value the flight uses, 7.06 against 7.47 × 10⁻³ m² (INF). `tests/unit/disc.test.ts` holds this.
- **Nothing flies by itself (P).** A change, another disc, another place or a new throw waits for the Throw button. Auto mode, off until somebody switches it on, throws at once. Two exceptions: the one throw a first visit begins with, and buttons that say "throw".
- **One player.** The shots and the advice are for "My numbers". Who has saved none gets the throw on the field, and the line above the list says which of the two it is. A friend's link never becomes somebody's numbers. Of the throw type that is not known the speed is taken over at 0.91 (forehand against backhand, see CALCULATIONS.md).
- **The shot list speaks in words**, in an order that holds when the disc is a little different. Chances as "9 of 10" are gone: the real ones are lower, and nobody has measured them for a place like this.
- **One place.** Wind, air and ground are the same for all throws, because the question is "same shot, now the wind turned". One box frees the selected throw from that. A link whose throws stand in different places keeps them.
- **Reset and Undo.** "Reset" brings the throw back and keeps hand and place; pressed once more it brings back the place. What wipes more than one value can be undone until something else changes.
- **Aim.** Left and right turn the throw against the target line, up and down change the launch. The wind stays with the field, so aiming to the side also changes the wind on the disc.

## Graphics (31 Dec 2026)
**Decision: stay with Three.js.** The plain look came from missing light, shadow and real surfaces, not from the engine. Unity, Unreal and Godot would add a large download or a server that streams pictures (UNV). WebGPU runs in the big browsers (VER) and Three.js can switch to it later, but nothing here needs it.

- **Trees** are scanned models, photographed from 16 sides with sun, sky and their own shadows already on them. See `scripts/pictures`. A model has up to four million triangles, its picture sixteen.
- **Ground:** scanned grass, fairway and rough, with the shadow of every tree and of the disc where the sun puts them. Lines are painted on the grass.
- **Steady ground:** measured on 249 pictures of a flight against the place the ground should have. It jumped by 14 pixels (median) while it was one big rectangle, now by 0.08 (VER). `tests/unit/ground.test.ts` guards the cause.
- **Sky** is a photo. Its sun, the light, the shadows and the haze all agree.
- **Small and large pictures (2 Jan 2027).** At three pixels a point the source pictures were the limit: a fir 20 m away fills 1,269 pixels, and its photograph had 560. So every picture comes twice. The small ones, 2.7 MB, are there for the first throw, which waits at most 4 s. The large ones, 11.7 MB, follow one after the other where a graphics chip draws the field. They take about 105 MB of its memory (INF). `tests/unit/pictures.test.ts` holds 15 MB and 150 MB.
- **The leaves of the trees** had been photographed without their masks, so twigs were solid green paddles. Now light goes between the needles. The crowns kept their outline. They look an eighth less full, three kinds measured and all by the same share (VER). `dense` in `TREE_KINDS` stays: only the ratio between the kinds comes from the pictures. How much leaves brake does not depend on these pictures. Since 2 Jan 2027 it is calculated, see "Hill, valley and trees" in [CALCULATIONS.md](CALCULATIONS.md).
- **Standing plants:** 76,000 cards with photographed grass, ferns and low leaves, in a patch that goes along with the camera. They hide each other, never a disc or a line. They and the crowns bend with the wind that is set.
- **Nothing shakes or swims:** in six pictures of one slow turn, pieces of the picture move by the same step to 0.1 pixel (median), 0.06 before. Close to the camera 0.55 of the contrast changes from one picture to the next once the turn is taken out, 0.42 before: there is more fine detail to change (VER here, at two pixels a point).
- **Speed:** without a graphics card a picture costs twice what it did before the standing plants, 0.7 s against 0.35 s on the same phone picture (VER here). On a real graphics chip it is not measured (UNV): open the page with `?speed`, throw, and it says how many pictures a second were drawn and what one costs the chip. Every device gets the full field at up to three pixels a point, moving or not. Only under ten pictures a second, as on a computer without a graphics chip, the app draws less until that is over.
- **Hill:** one hill or valley can lie across the whole field.
- **Not in it:** round mounds, single branches, and a basket that catches the disc.
