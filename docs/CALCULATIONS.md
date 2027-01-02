# Calculate, do not guess

The rule for every number that affects a flight:

0. **Research first.** Look up what players and studies already know about the subject, and what range is realistic, before any formula or control is built.
1. **Measured** data for this disc, if it exists.
2. Otherwise **calculated** from the laws of physics, with the method checked against a known answer first.
3. Otherwise **unknown**: said openly, with the range and what it does to the flight. Never a value picked to look right.

## Every flight variable
| Variable | Now | Status | How it gets settled |
|---|---|---|---|
| Diameter, height, weight | PDGA listing | Measured | Done |
| Gravity, air density | Standard formulas | Calculated | Done |
| Equations of motion | Re-derived independently, agree to millimetres | Checked | Done |
| Inertia | Wraith shape, computed from its 3D scan | Calculated for a Wraith | Recompute for Destroyer dimensions |
| Lift, drag, pitch moment: shape of the curves | Published CFD or wind tunnel of each disc | Calculated or measured | Done |
| **Lift and drag: level** | Drivers ×1.12 and ×1.04, one rule for all. Slow discs as in the wind tunnel | **Set on six measured throws** of a Wraith and a Tern, each also predicted from the other five, see [DISCS.md](DISCS.md) | More measured throws, of other discs |
| **Turn and fade: level** | One number per disc | Second-hand: where flat flights bend that The Disc Lab calculated from film, moved by what the six measured throws ask for | Measured throws of each disc |
| Lift, drag, moment **with spin** | Assumed equal to no spin | **Unknown for a driver.** Only shown on Frisbees, see "A Frisbee is not a driver" | Own CFD failed its check. Needs a wind tunnel, a much larger calculation or measured throws |
| **Rolling moment from spin** | 0 | **Unknown for a driver, large effect.** A Frisbee's value is known and does not fit driver throws, see "Roll from spin" | Measured throws, or a driver spinning in a wind tunnel |
| **Side force from spin** | 0 | **Unknown, large effect** | Same |
| Wobble damping | −0.21 | Calculated, solver checked, rhythm agrees with a filmed drive. **How fast it dies out was never measured on a golf disc**, see below | A film of the first second of flight |
| Wobble scale | Under 2° elite, 2-3° great, 3-5° good to decent, 5° bad, 10° really bad, more not seen | Opinion of a player (P). Used for words on the screen only, it sets no number | Slider ends at 10°, up to 12° can be typed. What it costs: see "What a bad wobble costs" |
| Spin loss | −1.9e-5 s/rad | Calculated by hand, **checked on another golf driver**, see "Spin loss" | Done, small effect |
| Wind with height | Standard profile over short grass | Calculated | Done |
| Landing, skip, roll | The ground as a soft layer | Calculated | Done |
| Short and long grass: how soft, how it grips | See "The ground as a soft layer" | **Turf measured with golf balls, never with a disc** | Ten filmed landings |
| Hard ground, snow, ice | Same | Snow calculated from its weight, the other two **estimated** | Filmed landings |
| Leaves | 12 % of the speed per metre, 5 to 22 % possible | Calculated | A disc thrown through a crown, filmed |
| Slopes and raised tees | Exact geometry | Calculated, **agrees with the rule of course designers**, see "Slopes" | Done |

## Own airflow calculation: failed its check
Before calculating a spinning disc, the method had to reproduce the published Wraith table without spin. Limits were fixed beforehand: lift 0.03, drag 0.008, moment 0.004. One finer mesh was allowed, then stop (INF).

| Angle | Mesh | Lift, own / published | Drag, own / published | Moment, own / published |
|---|---|---|---|---|
| 0° | 0.7 million cells | 0.091 / 0.109 ok | 0.038 / 0.042 ok | −0.018 / −0.018 ok |
| 5° | 0.7 million | 0.280 / 0.321 **fail** | 0.063 / 0.075 **fail** | 0.010 / 0.007 ok |
| 5° | 1.75 million | 0.277 / 0.321 **fail** | 0.062 / 0.075 **fail** | 0.011 / 0.007 ok |
| 10° | 0.7 million | 0.493 / 0.560 **fail** | 0.113 / 0.128 **fail** | 0.038 / 0.036 ok |
| 10° | 1.75 million | 0.494 / 0.560 **fail** | 0.114 / 0.128 **fail** | 0.037 / 0.036 ok |

A finer mesh did not close the gap. So nothing from this calculation is used, and the forces caused by spin stay unknown.

**Second look (31 Dec 2026).** The yardstick was another calculation, not a measurement. Against the wind tunnel values of the Wraith (Kamaruddin 2011, `docs/DATA_CATALOGUE.md`):

| | Own | Wind tunnel |
|---|---|---|
| Lift at 0°, growth per degree | 0.091, **0.040** | 0.143, **0.040** |
| Drag at 0° | 0.038 | 0.055 |
| Moment at 0°, growth per degree | −0.018, **0.0056** | −0.020, **0.006** |

The growth agrees, the level does not (INF). It may be good for the difference between two shapes. That needs its own test first, see `docs/ACCURACY.md`. Still nothing from it is used.

### Forces from spin, calculated (31 Dec 2026)
The same Wraith shape, spinning. Change against the still disc (INF). Roll in the units of `spinRoll`: positive pushes the nose **down**.

| Nose up | Rim speed / flight speed | Lift | Drag | Moment | Roll |
|---|---|---|---|---|---|
| 0° | 0.45 | +0.002 | +0.001 | −0.0007 | **+0.0027** |
| 5° | 0.45 | +0.006 | +0.003 | −0.0014 | +0.0007 |
| 10° | 0.45 | +0.005 | +0.003 | −0.0013 | −0.0004 |
| 5° | 0.80 | +0.010 | +0.005 | −0.0027 | +0.0009 |

The runs were not fully settled: lift still moved by 0.002 to 0.003 in the last steps, so the changes in lift are good to about half their size. Roll was steady to about 5 %.

Spin loss from the same runs: −1.5e-5 to −1.6e-5 s/rad at 26.9 m/s. The model uses −1.9e-5, estimated another way at 22 m/s. They agree within the stated range.

The next numbers are from the old discs, before 2 Jan 2027.

Flown in a copy of the engine, forecast written first: 3 to 7 m longer at 97 km/h. Result: **13 m longer**, 9 m of it from the roll. The forecast was too low.

| Test, rule set before | Without | With | Speaks |
|---|---|---|---|
| Three measured Wraith throws, chi² must drop clearly | 10.5 | 11.2 (roll alone 12.6) | against |
| Laser-measured hyzer throws, 122-125 m, no wind | 110 m | 119 m | for |
| The same, 4 m/s headwind | 94 m | 115 m | for |
| 70 mph flat should fade back | 16 m right | 31 m right, 34 m shorter | against |

**Verdict: open. Not used.** The first test failed by the rule. The sign is the one measured on a Frisbee and the opposite of what the Wraith throws prefer. An earlier version of `docs/ACCURACY.md` called this roll "probably not what the model lacks" after one run at 5°, where it is smallest. That was too early.

## A Frisbee is not a driver (P, 31 Dec 2026)
Frisbees, Ultimate and disc golf are very different things, and nothing that is only close to disc golf belongs in the source data (P). The numbers agree: a Frisbee is 27 cm wide with a deep, blunt rim and flies at about 14 m/s; a driver is 21 cm with a sharp wing and flies at about 27 m/s. The front is pushed up from 9° on a Frisbee (VER, Hummel 2003) and from about 4° on a driver (VER, Kamaruddin 2018).

**Rule:** a number comes from the disc itself, or from another golf disc where that gives something the disc itself has no data for (P). Frisbees and balls may test the engine, never set or support a number of a golf disc. Every number in `src/data/discs` names the golf disc behind it, the app shows it, and a test refuses anything else.

Where the model leaned on something else:

| Place | Leaned on | Now |
|---|---|---|
| Lift, drag and moment do not change with spin | Giljarhus 2022 calculated its drivers without spin, because of tests and a calculation on Frisbee-like discs (VER, pages 1 and 3) | **Still in the model: nothing better exists.** Named in the data files and in the app. Lift ×1.12 comes from six thrown, spinning drivers, so it may hide part of the error (INF) |
| Wobble dies out within a second | A Frisbee with sensors | Damping is calculated, not taken from it. **Check withdrawn**: it flew a Frisbee's body with a driver's airflow, so it showed nothing about either |
| "A real wobble does not last longer than in the model" | The same Frisbee | **Withdrawn, open again**, see "What a bad wobble costs" |
| Default spin 1,100 rpm | A midrange (Koch 2024), called "advanced players" here | Now backed by measured golf disc backhands (Immonen 2016) and the owner's drives |
| Rolling on grass | Footballs | Gone since 2 Jan 2027: rolling is calculated now, see "The ground as a soft layer" |
| Spin lost to wobble | The same Frisbee | Only used to estimate a size, then left out |
| Roll from spin | A Frisbee in a wind tunnel | Tried, does not fit, not used |

## Roll from spin: measured on a Frisbee, does not fit a driver (31 Dec 2026)
**The clue.** A small roll from spin of −0.0025 to −0.005 (nose pushed up) mends four of five mismatches in the reality check at once. Written down beforehand, what would prove it wrong: a measured force with the other sign, or the laser-measured throws ending up shorter than today.

**1. What was measured.** Potts and Crowther spun a Frisbee in a wind tunnel, table printed in Hummel 2003, page 82-83 (VER). Hummel's text and code give the sign: negative pushes the front down.

| Rim speed / flight speed | 0.17 | 0.35 | 0.45 | 0.69 | 1.04 |
|---|---|---|---|---|---|
| Roll coefficient, mean of 0-8° (INF from the table) | +0.0009 | +0.0003 | −0.0006 | −0.0040 | about −0.010 |

A drive starts near 0.45 and ends near 0.8. So a Frisbee's nose is pushed **down**, more and more as it slows: about +0.001 to +0.009 in our units. **The opposite of the clue.** No such measurement of a golf driver was found.

**2. The engine on a known answer.** Hummel's filmed throw f2302 (1.5 s, 15 m) flown with the published Frisbee tables. State after 1.45 s (INF; film measured in the pixels of figures 3-6 and 3-10, ±0.03 m):

| | Film | Hummel's own simulation | Engine with the roll table | Without | Other sign |
|---|---|---|---|---|---|
| Distance | 14.83 m | 14.76 m | 14.94 m | 14.84 m | 14.75 m |
| Height in the film's frame | 0.46 m | 0.69 m | 0.46 m | 0.63 m | 0.78 m |
| Side | −1.35 m | −1.62 m | −1.64 m | −1.63 m | −1.63 m |

The engine agrees with the published simulation within 0.08 m when the roll is left out. The film's height fits the measured roll (1 cm off, at 1.1 s as well), its distance fits no roll. One short throw: weak support for the sign, no proof.

A longer known answer: forehands with a Frisbee, thrown for distance, group averages of Sasakawa and Sakurai 2008 (VER as printed in Leppilahti 2019, table 1). Launch 12.8 and 14.2°, side tilt 10.4 and 14.1°, taken as outer edge down (the direction is not stated there). Model results are INF:

| | Speed, spin | Measured | With the roll table | Without | Other sign |
|---|---|---|---|---|---|
| Skilled | 21.7 m/s, 12.9 turns/s | 51.4 ± 6.6 m | 52.4 m | 44.1 m | 36.7 m |
| Beginners | 20.7 m/s, 9.7 turns/s | 30.0 ± 7.6 m | 46.2 m | 39.9 m | 34.8 m |

The skilled group agrees well with the measured roll. The beginners do not fit any version. Their wobble was not recorded; that may be the reason, not checked. With the edge tilted the other way the skilled group gives 44.8, 45.3 and 40.7 m, so the match depends on that reading. **For a Frisbee the wind tunnel sign holds. For a driver it does not, as follows.**

**3. The same table on a driver** (old discs, before 2 Jan 2027, as are steps 4 and 5). It does not carry over:
- Three measured Wraith throws, best lift and drag each time: chi² 10.1 without it, 16.1 with half of it, 25.9 with all of it. No stability shift from 0 to 0.032 rescues it.
- Reality check: 9 to 10 mismatches instead of 5.

**4. What the driver throws allow** (script no longer in the project, replaced by `scripts/standard.ts`):

| Roll from spin | −0.01 | −0.0075 | −0.005 | −0.0025 | 0 | +0.0025 | +0.005 | +0.0075 |
|---|---|---|---|---|---|---|---|---|
| chi² | 10.7 | 8.8 | 8.1 | 8.5 | 10.5 | 13.6 | 18.0 | 23.6 |

They lean to the sign of the clue, but only by about 1.5 sigma: three throws, one day, one thrower.

**5. The test that was kept out.** With −0.0025 to −0.0075 every setting that stops the disc from turning over at 70 to 75 mph brings the four laser-measured throws down to 104 m or less. Now 109-111 m, measured 122-125 m.

**Verdict: the value stays 0.** The clue failed two of its own tests. It mended the picture at high speed by making everything shorter. What would settle it: about ten throws of one driver with release values and landing point of the same throw.

## What each input does
`node scripts/run.mjs scripts/sensitivity.ts`, all model results (INF), run on 2 Jan 2027. Carry and side of the landing, one input changed at a time. The throw it starts from is flat, with no hyzer, and nose level. Carry of that throw: 80 km/h 85 m, 100 km/h 113 m, 115 km/h 91 m. At 115 km/h it is shorter than at 100, because the disc turns over.

**What one experienced player's throws cover** (5 to 95 % of 129 backhand drives, P):

| Change | 80 km/h | 100 km/h | 115 km/h |
|---|---|---|---|
| spin 1168 to 1360 rpm | +1 m, 1 m left | +13 m, 1 m left | +9 m, 5 m right |
| launch 2.4 to 9.2° | +17 m, 12 m left | +42 m, 32 m right | +27 m, 16 m right |
| nose −3.5 to 3.1° | −15 m, 21 m left | +43 m, 5 m right | +31 m, 22 m right |
| hyzer 3 to 13.5° | −6 m, 10 m left | −15 m, 55 m left | +22 m, 9 m right |
| wobble 2.6 to 7.7° | −0 m, 1 m right | −8 m, 4 m left | −3 m, 1 m left |

**What players throw at all:**

| Change | 80 km/h | 100 km/h | 115 km/h |
|---|---|---|---|
| spin 750 to 1500 rpm | +4 m, 5 m left | +52 m, 13 m right | +39 m, 22 m right |
| launch 0 to 15° | +33 m, 14 m left | +72 m, 24 m right | +53 m, 34 m right |
| nose −5 to 5° | −9 m, 27 m left | +39 m, 8 m left | +45 m, 34 m right |
| hyzer −10 to 25° | −25 m, 46 m left | +35 m, 62 m left | +83 m, 10 m left |
| wobble 0 to 10° | −0 m, 3 m right | −18 m, 9 m left | −6 m, 2 m left |
| height 0.8 to 1.6 m | +1 m, 1 m left | +4 m, 3 m right | +2 m, 1 m right |
| headwind 0 to 5 m/s | −6 m, 49 m right | −46 m, 21 m left | −25 m, 11 m left |
| tailwind 0 to 5 m/s | −10 m, 1 m left | +11 m, 43 m left | +72 m, 14 m right |
| wind from the right 0 to 5 m/s | +6 m, 5 m left | −29 m, 23 m left | −13 m, 10 m left |
| elevation 0 to 1600 m | −0 m, 4 m left | +21 m, 22 m left | +24 m, 12 m right |
| temperature 0 to 30 °C | −0 m, 3 m left | +28 m, 8 m right | +12 m, 6 m right |

- At 80 km/h nose, launch and hyzer decide the flight, and spin and wobble hardly change the distance.
- At 100 and 115 km/h a flat throw is close to turning over. There a change in any input, spin too, can move the landing by tens of metres. Nothing measured says how far a flat disc turns at those speeds.
- Spin: wind tunnel tests on Frisbees found lift and drag independent of spin (Potts and Crowther, UNV, quoted by later papers). For a driver this is an assumption, not a finding. The missing side forces are a further unknown, up to about 20 m sideways.

## Spin loss: checked on a golf driver (31 Dec 2026)
Lee 2018 put a 15 g sensor under a golf driver (Surf, 21.5 cm, 160 g) and threw it 70-80 m, nine times. Figure 11a, measured in pixels: 5,650-6,250 °/s at release, **2.77 % lost per second** (2.57-3.10) (VER). The model with that weight and width, all throws that fly as far and as long: **2.2 %** (1.7-2.4) (INF).

- Right size, about a fifth low. The sensor under the disc brakes too, so a clean disc loses less than measured. How much less is not known.
- Matching the measurement exactly needs −2.45e-5. On the old discs (before 2 Jan 2027) that changed a 60 mph drive by 0.3 m and a 75 mph drive by 1.5 m, and none of the mismatches. **So the number stays.**

## Wobble against a filmed drive (31 Dec 2026)
| Check | Measured | Model (INF) |
|---|---|---|
| **Rhythm.** Film of a drive, 120 pictures per second, eight pictures in free flight. Tilt seen from the side: 8.5, −0.5, 3.8, 7.7, 0.0, 2.3, 7.8° | 38.6 wobbles per second (37.1-40.0), size 5.4° (4.7-6.1) | 38.1-44.4 at the 1,168-1,360 rpm this player throws. Spin of that throw not known; the film says about 1,160 |

**How fast it settles: calculated, not measured on any golf disc.**

**Spin lost to wobble: left out, not known for a golf disc.** Only a size estimate exists, from a Frisbee whose spin fell faster while it wobbled (Weizman 2020). Carried over to a driver with 10° wobble (INF, old discs, before 2 Jan 2027): 7 rpm after one second, no change in distance. Worst case, all assumptions against us: 80 rpm, 0.8 m shorter, 3 m sideways.

The film is too short (0.05 s) to measure the decay: anything from none to 12 per second fits, the model has about 4 per second.

## The ground as a soft layer (2 Jan 2027)
**Why.** Until now the ground was a hard surface and a touch took no time. In one picture a disc lost 40 % of its spin and turned 13°. One in seven to one in five of the discs that came down at an angle jumped over 1 m. Flat landings slid 20 m. All five grounds were estimates.

**What is measured, VER, read at the source.** All of it with golf balls. It describes the turf and never sets a number of a disc.
- Haake 1989, thesis at Aston: turf answers as a spring and a damper on the area that is pressed in. Per kilogram of ball: spring 1e9 and damper 2e6 on a firm green, half of both on a soft one. Times the 45.9 g of a ball that is 4.6e7 N/m³ and 9.2e4 Ns/m³. Only the upper 8 mm spring back.
- The same thesis, four balls filmed while they hit: 7 to 12 mm deep, 6 to 9 thousandths of a second long, and the ground pulled back with 0.50 to 0.67 of what it pushed up. A sled on golf balls needed 0.45 to 0.93.
- A test for the R&A: fairways are about as stiff as greens, and give back 0.7 to 3.1 of the 9 to 15 mm they were pressed in. So turf hardly springs back.

**How it works now** (`press` in `src/physics/ground.ts`). Eight places on the part of the rim that is in the ground are each pushed out by the spring and the damper and held back by friction. Blades and snow have to be pushed aside: half their density times the area in front times the speed squared. Steps of 0.0004 s; with 0.0001 s the metres change by less than 0.1 in the middle.

| | Spring, N/m³ | Damper, Ns/m³ | Friction | Rolling | Layer to push aside |
|---|---|---|---|---|---|
| Short grass | 3.4e7, between soft and firm green | 6.9e4 | 0.5 | 0.03, calculated | 4 cm, 12 kg/m³ |
| Long grass | 2.3e7, soft green | 4.6e4 | 0.75 | 0.1, estimate | 15 cm, 15 kg/m³ |
| Hard ground | 1.5e8, estimate | 1.5e5 | 0.4 | 0.1, estimate | none |
| Loose snow | 2e6, estimate | 4e4 | 0.5 | 0.08, calculated | 10 cm, 150 kg/m³ |
| Ice, trodden snow | 1.5e8, estimate | 1.5e5 | 0.08 | 0.01, estimate | none |

**Checked on a known answer** (`scripts/turf.ts`, runs with every check). The same law with a golf ball of 19 m/s on a firm green: it leaves with 3.6 m/s, Haake measured at most about 3.5. 11 mm deep on a firm and 16 mm on a soft one, his films show 7 to 12. The touch lasts 2.4 to 4.5 thousandths of a second, about half of the 6 to 9 he filmed. So our discs probably let go of the ground a little too soon.

**Written down before the run, and what came out.** 240 mixed throws of six discs on each ground. Metres from the first touch to rest, middle value:

| Short grass, tilt at the landing | Before | Now | Highest hop now, middle and one in ten |
|---|---|---|---|
| Flat, 0 to 15° | 20 | 7.3 | 0.05 and 0.09 m |
| 15 to 30° | 10.7 | 8.9 | 0.27 and 1.1 m |
| 30 to 45° | 4.8 | 5.7 | 0.39 and 0.85 m |

- A flat landing gets clearly shorter: yes. A steep one skips higher and shorter than a moderate one: yes, in the middle value. The highest single hops belong to the moderate ones.
- Snow stops a disc at once: 1.0 m. Harder ground skips farther: 13.6 m against 7.1. Long grass 2.8, ice 31.
- A touch never adds energy, on any ground, at 300 random landings (`tests/unit/behaviour.test.ts`).

**How sure.** Nobody has measured a golf disc on any ground, so only the order of the five can be relied on. The ranges in the app now also fly with 0.7 to 1.4 times the friction, 0.6 to 1.6 times the firmness and 0.5 to 1.8 times the density of blades and leaves.

## What a bad wobble costs (2 Jan 2027)
**The question.** Players, the owner among them, tell that a 10° wobble is really bad and costs more than 25 m (opinion). It raises the question and sets no number. In the model the wobble alone costs about 1 m (`scripts/reality.ts`: 124 m at 2.5°, 123 m at 10°). It dies out within a few tenths of a second, so its extra drag acts only briefly.

**The damping decides how much that could be.** Carry lost by 10° against 2.5°, Destroyer, the app's first throw (INF):

| Damping | Lost |
|---|---|
| As calculated | 1 m |
| A quarter of it | 7 m |
| A tenth | 16 m |
| None | 33 m |

How fast a wobble dies out was never measured on a golf disc. So this row is open. The value stays the calculated one.

**What comes with a wobble costs more.** In 129 backhand drives of one experienced player, measured with a sensor, within a session, one degree more wobble goes with (INF):

| | Per degree of wobble | Alone, from 2.5 to 10°, costs |
|---|---|---|
| Speed | −0.36 km/h | 6 m |
| Nose | +0.47° | 13 m |
| Hyzer | +0.87° | 4 m |
| Launch | −0.26° | 18 m |
| Spin | none | 0 m |
| **All together, with the wobble itself** | | **18 m** |

The single costs do not add up, because each changes how much the others matter. The check in `scripts/reality.ts` gives the same 18 m (128 to 110 m).

- **Weak:** the links are loose (correlation 0.16 to 0.30), it is one player, and only 6 of the drives wobble more than 8°. 10° lies beyond the data.
- An earlier range of 14 to 26 m from redrawing the throws belongs to the old discs and was not run again.
- **What would prove it wrong:** measured drives with a big wobble that keep their speed and nose, and still land short.
- **In the app** the wobble slider brings the rest of the release along. It can be switched off to see the wobble alone.

## Slopes (31 Dec 2026)
**Known.** Course designers count a hole three times its climb longer, and more above 10 % (UNV, PDGA course design pages, read as summaries): [player skill levels](https://www.pdga.com/node/269511), [course design](https://www.pdga.com/node/269561). Players say: downhill a disc has more time to turn and to fade, so it lands farther to both sides.

**Expected before the run:** a factor of 2 to 4, more fade downhill. **Result** (INF, `scripts/terrain.ts`, launch and hyzer chosen anew for every slope, nothing was set on this):

| | Metres lost per metre of climb, 5 to 20 %, up and down |
|---|---|
| Destroyer, 97 km/h | 2.9 to 3.1 |
| Destroyer, 80 km/h | 3.0 to 3.1 |
| Teebird, 90 km/h | 3.0 to 3.2 |
| Buzzz, 80 km/h | 2.4 to 2.6 |

The same throw without a new launch angle, Destroyer 97 km/h, carry and landing to the left: level 124 m, 5 left; 10 % down 137 m, 27 left; 10 % up 61 m, it flies into the slope; from a tee 25 m up 143 m, 45 left.

## Rollers (2 Jan 2027)
At the distance contest of the 2002 Pro Worlds 36 pros averaged 115 m, and 14 of them threw rollers, no shorter than the others (VER, see DATA_CATALOGUE). Nobody wrote down how hard that ground was. In the model the best roller at 60 mph goes 77 to 81 % of the best throw through the air on short grass and about 120 % on hard ground. So the contest lies between the two. The rolling drag of grass is calculated, not set on this: a disc on its edge stands 0.25 mm deep in the soil and always climbs out of its own dent.

## Every variable (1 Jan 2027)
`node scripts/run.mjs scripts/variables.ts`. For each input: which way and about how much, written down before the run, with its source. It runs with every check.

Six of the first 24 expectations failed. One was a fault of the app: wear had the wrong sign. Five were mine, a true rule measured at the wrong place: a headwind turns a disc more *before* the fade, so a throw with much hyzer can still end further left. They are now checked where the source says they hold.

**New in the flight (INF unless marked)**

| What | How | Size |
|---|---|---|
| Wind between trees | Below 12 m a lane keeps 30 % of the open wind, plus 0.75 % per metre of gap. Full again at 24 m. From fire services' tables of wind under trees ([Andrews 2012](https://www.fs.usda.gov/rm/pubs/rmrs_gtr266.pdf)) | Destroyer into 6 m/s: 122 instead of 87 m (old discs, before 2 Jan 2027). Range of landing places in `scripts/variables.ts`: 27 m instead of 36 |
| Gusts | Around the average, one standard deviation is 17 % along the wind and 13 % across, over the time of a flight. From the roughness of short grass. Only in the range, never in the flight that is drawn | Destroyer in 6 m/s: range 30 m wide, 18 in calm air |
| Weight | 120 to 200 g, light discs lose more speed and turn more | 150 instead of 175 g: 2 to 9 m further right at 60 mph (old discs, before 2 Jan 2027) |
| Wear | One step moves turn and fade by 0.0025, roughly one point of turn: 42 discs, flat at 50 mph, 9 % of the distance per point | Middle 8 %. How much a disc changes after how many rounds has not been measured |

Not known: how many rounds make one step of wear, and the wind at chest height in a real lane.

**Left out.** Humidity and air pressure of the day: 1 m or less. Stiffness of a disc in the cold: no measurement found.

## The basket finder (1 Jan 2027)
It used to aim the landing at the basket, at full power. A Teebird for a basket at 85 m then came to rest 23 m away. Now 45 combinations of launch and hyzer are each solved for aim and power until the disc comes to **rest** there. Of each kind of line (hyzer, straight, turnover, flex) the best four are thrown with the spread of a real player, 40 times for the best of them. First is the one that most often ends within 10 m.

The spread is that of one experienced player (P): 2.3 km/h, 1.5° nose and launch, 3° hyzer, 37 rpm. For the direction nothing was found, it is taken equal to the launch.

## My farthest line (2 Jan 2027)
Code: `src/state/far.ts` (one disc), `src/state/farthest.ts` (the bag). Check: `scripts/farthest.ts`.

**What it looks for.** For each disc of the bag, backhand and forehand: the launch, hyzer and aim that bring the disc to rest farthest from the tee, down the line. The line goes to the basket when there is one, otherwise straight ahead. It is full power. What counts is not one perfect throw. It is the middle one of many, thrown the way this player throws, with a disc that is not exactly known and a gust. A line that only works when everything is exact is nobody's farthest line. The app also shows where half of the throws end.

**How it searches.**
1. 45 pairs of launch and hyzer (5 and 9) are each aimed so that the throw as planned ends on the line.
2. The farthest of each kind (hyzer, straight, turnover, flex) is a start, because the farthest on paper is often one that forgives nothing. From the best three starts it moves launch and hyzer in smaller and smaller steps.
3. Each of those is thrown 40 times. A line that is far behind after 14 is dropped. Then lines a little lower or with a little more hyzer are tried around the best one.
4. The one that wins is thrown 100 times with fresh luck. Those throws give the number on the screen, because the best of many is partly the luckiest one.
5. In the bag the fast discs go first. A slower disc that cannot get into the list of five is dropped early.

**What it leaves out.** A line that goes on along the ground for more than 30 % of the way: what slides or rolls that far is luck. Only when no line stays under that, as can happen on ice, are they all used. A throw that misses the mando counts as 0 m.

**The check** (`node scripts/run.mjs scripts/farthest.ts`, a minute or two). Written down before the first run: the quick search is at most 2 m shorter in the middle than a slow one that tries every launch in steps of 2 and hyzer in steps of 5, over twelve discs, arms, winds and places. Also: more speed goes farther, uphill and head wind shorter, downhill farther, and a left-hander gets the mirror. `npm run model` runs all but the slow comparison.

**Comparison with the slow search** (INF, run on 2 Jan 2027, Destroyer unless named). Middle of the same 40 throws, metres at rest down the line:

| Place | Quick search | Slow search |
|---|---|---|
| Destroyer, calm | 117.6 | 117.4 |
| Firebird, calm | 110.2 | 110.4 |
| Roadrunner, calm | 112.7 | 112.7 |
| Buzzz, calm | 94.3 | 95.1 |
| Aviar, calm | 86.2 | 85.8 |
| Head wind 6 m/s | 89.0 | 88.1 |
| Teebird, tail wind 6 m/s | 130.3 | 128.5 |
| Wind from the left 6 m/s | 124.5 | 121.6 |
| Teebird, uphill 10 % | 91.7 | 91.7 |
| Between trees 12 m apart | 110.7 | 106.7 |

The quick search is nowhere more than 0.8 m shorter. The app shows a lower number in wind and trees, because it uses 100 other throws: 120 m for the Teebird in the tail wind, 111 m with wind from the left, 104 m between the trees.

**How much luck is left.** Forty throws are few when the wind comes from the side. There the search takes a line that is 124 m with its own forty throws and 111 m with a hundred others. Among seven lines tried by hand the best of those hundred is 114 m. So the app calls everything under 3 m a tie.

**One expectation was wrong.** I had written down that the throws of a player who varies half as much end closer together. On the same line they do. But the search gives this player another line, a turnover with more distance, 120 m against 118, and its throws spread as wide as before: who is steadier can take a bolder line. The check now asks for both things apart.

## Which shot should I throw (1 Jan 2027)
Code: `src/state/shots.ts` (one disc), `src/state/options.ts` (the whole bag), `src/state/numbers.ts` (the player). Test: `scripts/shots.ts`.

- **Question (P):** the same spot and wind, but another shot: a forehand, a hyzer, a turnover, another disc. Which one, and what if the wind turns?
- **Search:** for each disc in the bag, backhand and forehand: 5 launch and 9 hyzer angles. Aim and power are set so that the disc comes to rest at the basket, at most with the full power of this player. Kept is the best of each kind: hyzer, straight, turnover, flex. The name comes from the path, not from the release.
- **Chance:** 40 throws that vary as the player's do, with a disc that is not exactly known and a gust. Counted is who stops within 10 m, the putting circle. The shots that are shown are thrown another 100 times with fresh luck, because the best of many is partly the luckiest one.
- **How good the search is:** the mando gave a fault away. With the post 96 of 100, without it 90, and a post cannot make a shot easier. Checked against 400 throws of every line in 140 cases (old discs, before 2 Jan 2027): the quick search was 2.2 of 100 worse than the best line on average, and 22 at worst. Now every line that comes near is thrown eight times and the best two forty times: 0.7 on average, 11 at worst.
- **How much throws vary:** 81 drives of one experienced player (P). For the direction no numbers were found. It is taken to vary as much as the launch (INF).
- **A mando** is a post that the disc has to pass on one side, as on a real course. It does not change a flight. A planned line that goes past it on the wrong side is dropped, and a throw that misses it counts as missed, wherever it lies. So a line can be asked for: round a post on the left is a backhand turnover or a forehand hyzer.
- **Forehand until the player enters their own:** 0.91 of the backhand speed, measured on 21 competitive players (Kallio and Merelä 2025), and 750 rpm of one experienced player (P).
- **Not proven:** no source says how often players land within 10 m at each distance. Real throws also miss by misjudging wind and distance. So the app shows no chance as a number, only an order and words.
- **Words (ultra review):** "Best here", "About equal" within 10 of 100, "Less likely", "Long shot" below half of the best one. When nothing works more often than it fails, the list says that none is safe. When the wind turns, a shot is called more or less likely only from 20 of 100 on. Of pairs that are less than 10 apart, which one is better is nearly a toss, as soon as the disc is a little different than assumed (INF, review).
- **Order among equals:** first what does not hang on the exact disc (the same throw ends near the basket with 8 of 10 versions of it), then the slower disc, then less power (in steps of 5 %), then the flatter throw. Players say the same: the slowest disc that gets there.
- **How to throw it, and where it misses:** start and swing are measured against the straight line to the basket. The misses are the farthest fifth of 100 throws: short, long, left or right. One word when it tells 60 % of them, two when they tell 80 %, else "on all sides".
- **Left hand:** has the same luck in the mirror. So both hands get the same shots in the same words.

**Nineteen situations, the answer written down before the first run, no mismatch** (bag: Destroyer, Firebird, Teebird, Roadrunner, Buzzz, Aviar; 97 km/h backhand, 88 km/h forehand):

| Situation | Expected | Model |
|---|---|---|
| 40 and 60 m, calm | A slow disc is named first, with less than full power | Aviar, 60 and 93 % power |
| 105 m, calm | A driver | Teebird first, 50 of 100, Destroyer 59 and Firebird 46 "about equal" or less likely. At 60 m 96 to 100 |
| 170 m | Nobody gets there, so no shot | No shot |
| 80 m, 6 m/s head wind | Harder, a more stable disc | Firebird, 33 of 100 after 90 in calm air |
| 80 m, 6 m/s from the side | Harder, from both sides | Firebird, 80 from one side and 60 from the other |
| Lane between trees | Harder, some hit a trunk | Aviar straight, 33 of 100, 17 hit a trunk |
| Basket 20 m to the left behind trees | Backhand hyzer or forehand turnover | Backhand hyzer |
| Basket 20 m to the right behind trees | Forehand hyzer or backhand turnover | Forehand hyzer |
| Left round a mando, 12 m aside | Forehand hyzer or backhand turnover, less often than without | Forehand hyzer, 79 of 100 after 90 |
| Right round a mando, 12 m aside | Backhand hyzer or forehand turnover, not more often than without | Backhand hyzer, 87 of 100 after 90 |
| Uphill, downhill by 10 % | The same shot needs more, less power | Yes, 9 % more uphill, 11 % less downhill |
| Left-hander, mirrored wind | The same shots in the same words, left and right swapped | Yes, every line |
| Half the variation | More often near the basket | Yes, 100 of 100 after 90 at 80 m |
| Wind turns from head to tail, same throw | Worse than a new choice | 74 of 100, the new choice 96 |

## Hill, valley and trees (1 Jan 2027)
`node scripts/run.mjs scripts/places.ts`, all INF, Destroyer, standard throw of 97 km/h unless another is named. The script ends with an error when an expectation does not hold.

| Expected before the run | Result |
|---|---|
| A valley in front of a level landing changes the carry by under 2 m in calm air | 0 m, 10 and 15 m deep |
| A hill higher than the path stops the disc | 3 m high at 60 m: flown over. 6 m: stops at 53 m. 10 m: at 42 m |
| Hit in the middle of a trunk: comes back | Turned by 144°, from 24 to 10 m/s |
| Grazed: turned by less than 30° | 12° on one side, 20° on the other. The spin makes the difference |
| A hit never gives energy | Holds at every place of the trunk |
| The narrower the gap, the more hits | Of 300 mixed throws a trunk stopped 114 at 4 m, 76 at 8, 46 at 15, 20 at 30 |
| None through a trunk, none hangs | Holds, the script reports nothing that was not expected |

**Leaves (2 Jan 2027).** They used to take 20 % of the speed per metre, set on what one player sees ("gets through, much shorter"). An opinion no longer sets a number, so this is calculated (INF):
- About 120 g of leaves stand in a cubic metre of crown and have to be pushed aside. That takes 2 % of the speed per metre.
- Thin twigs take more. A disc meets one about every 2 m and loses roughly a fifth of its speed to it.
- Together 12 % per metre. Anything from 5 to 22 % is possible, and the ranges in the app fly with that.

A fir in the middle of the path takes a throw of 112 m down to 87, a broad tree to 64.

**Wind over a hill was the weak spot.** Left out or not, that was the question. With a hill of 6 m, in a 6 m/s headwind the faster air over the top moves the landing by 10 m of carry and 17 m to the side. In a tail wind it is 1 m or less, with wind from the side 1 m. The limit set before the run was 3 m, so the rule of the building code went in, with a note in the app.

## Tail wind (2 Jan 2027)
**Known.** Players tell that with 4 to 5 m/s behind, a full-power Destroyer goes farther and flies more stable (opinion, the owner's too). In a tail wind a disc flies as if thrown slower, and drops sooner ([Ultiworld](https://discgolf.ultiworld.com/2022/05/18/tuesday-tips-managing-wind-in-disc-golf/), UNV, read as a summary).

**Today's model** (`scripts/reality.ts`, INF, 4.5 m/s behind unless stated). These lines are opinions, so they are printed as "look" and decide nothing.
- The app's first throw with hyzer chosen anew: 116 m calm with 4° hyzer, 121 m with wind and 2° anhyzer. Farther and more stable, as players tell.
- Thrown high with the nose down: Destroyer 107 to 121 m, Firebird 102 to 112 m. The stable disc does not gain more, which differs from what players tell.
- The longest throw there is, which stays low, with 4 m/s behind: 122 m against 125 m calm. It gains nothing.

**It depends on the height of the drive** (old discs, before 2 Jan 2027; INF, Destroyer, 97 km/h, 4.5 m/s behind, hyzer chosen anew):

| Drive | Calm | Tail wind | Hyzer |
|---|---|---|---|
| Launch 4°, nose 0°, 4 m high | 125 m | 115 m | 8° less |
| Launch 8°, nose 0°, 8 m high | 125 m | 125 m | 6° less |
| Launch 12°, nose 0°, 11 m high | 113 m | 123 m | 6° less |
| Exactly the standard throw, nothing adjusted | 122 m | 105 m | the same |

My first check looked only at the longest throw, which stays low, and that one gains nothing. Hence the button "Throw it for this place".

**Three measured Wraith throws** (24 m/s, 4.8 m/s behind). What follows was true until 2 Jan 2027, since then see "Ten measured throws" in [DISCS.md](DISCS.md). They went 15 to 20 % farther than the model. One round was spent on them:
- With the disc as set and the releases as published, a weaker wind is not enough: 2 m/s leaves −14, −14 and −9 %, 3 m/s −14, −16 and −12 %.
- They fit with 1.5 to 3 m/s of wind **and** releases within about two standard errors of those published. With 4.8 m/s they do not.
- Set on both sources at once (lift 1.29, drag 1.00, level 0.0174), they still ask for 2.6 m/s, and the plain comparison is −11, −15 and −9 %.
- Kept out one at a time, that combined disc is closer on the three throws (−12, −16, −5 %) and worse on the calm flights (1.1, 1.6, 2.1 and 4.7 m instead of 0.3, 0.7, 0.9 and 1.7).
- **Not adopted.** It is within the limits, but it would lift only the Wraith. No other disc has such throws, so the gap to the Destroyer would come from the source and not from the disc. The likeliest cause is a wind weaker than reported (INF). Settled only by new throws in a measured tail wind.

**What is known at the far end.** The record of 2012 was 255 m with 6.5 m/s behind (UNV, [Simon Lizotte, Wikipedia](https://en.wikipedia.org/wiki/Simon_Lizotte)). The release was not published. For 40 m/s, about what the fastest arms reach, the best throw of the model carries 241 m in that wind and 193 without. Nothing was set on it (INF).

## What to work on (1 Jan 2027)
"I throw like this. Which one thing brings me the most?" `src/state/advice.ts` changes one value of the throw at a time, flies it with the ten versions of the disc that fit the same filmed flights, and compares.

- **A step** is what one in four throws already does better: two thirds of the standard deviation of 81 drives of one experienced player (P). 1.5 km/h more speed, 1° less nose, 2° less hyzer, 1° less launch, 25 rpm more spin. So all steps are about equally hard (INF, from one player).
- **Farther:** after every step launch and hyzer are set anew, as a player would. These two are not ranked: a better angle costs no training, so it stands above the list.
- **Straighter:** metres nearer to the line, with the aim held. A better aim stands above the list for the same reason.
- **More even:** 32 throws with the normal spread of everything, and again with one thing spread half as much.
- **One answer** when the same thing is on top in at least 8 of 10 tries, two when they are close, none when a step helps one version of the disc and harms another.

**Speed to distance is open.** Players report 5.5 to 8 ft per mph (UNV, [radar event of 2000](https://bestdiscgolfdiscs.com/using-science-to-increase-your-drive-distance/), [old forum](https://www.pdga.com/files/discussion/archive/t-24370.html)). The model says 9 to 12 when launch and hyzer are best each time (INF). No measurement with golf discs was found. So speed is tried twice in the ranking, with 5.5 ft per mph and with the model, and its gain is always shown as that range.

**Wobble is shown and not ranked:** players tell that it costs more than the model shows (opinion), and nothing measured settles it.

Seven typical players, `node scripts/run.mjs scripts/advice.ts`. What was expected is written at the top of that file, and nothing missed it:

| Player | Farther | Straighter | More even |
|---|---|---|---|
| Beginner, 40 mph, nose +4°, Teebird | Speed, 2 to 3 m. First better angles: 7 to 11 m | Less hyzer, about 1 m | Speed, 1 m |
| Beginner, 45 mph, nose +3°, Destroyer | Speed, 2 to 3 m. First better angles: 8 to 13 m | Nose lower or less hyzer, about 1 m | Speed, 1 m |
| Club player, 52 mph, Wraith | Speed, 2 to 3 m. First better angles: 4 to 12 m | Less hyzer or nose lower, 2 to 4 m | Nose, 1 to 2 m |
| 60 mph, nose +0.5°, Destroyer (the app's first throw) | Speed, 2 to 3 m. Other angles are not sure to help | Nothing is sure | Nose, 2 to 3 m |
| 60 mph, nose −2°, Destroyer | Speed, 2 to 3 m. Other angles are not sure to help | Nothing is sure | Nose, 2 to 3 m |
| Forehand, 55 mph, Firebird | Speed, 2 to 3 m. First better angles: 6 to 9 m | Nose lower, 2 to 4 m | Nose or launch, 1 to 2 m |
| 70 mph, nose −2°, Destroyer | Speed, 2 to 3 m. Other angles are not sure to help | Nothing is sure: a small change decides if it turns over | Nose, 3 to 4 m |

What it leaves out: hill, trees and basket, pain and technique, and that a player who throws faster may also wobble more.

## Realistic ranges
| Input | Found | Grade |
|---|---|---|
| Speed | Most players 45-70 mph; radar record 89.5 mph (2013); a 103 mph claim is unofficial | UNV |
| Speed, competitive players | Backhand with run-up: men (PDGA rating 1000 ± 19) 119 ± 7 km/h, women (931 ± 31) 93 ± 6. Forehand 110 ± 8 and 83 ± 8. From the knees 82 % and 87 % of that (Kallio and Merelä 2025). Ten men who throw over 110 m by their own word: 98-129 km/h, mean 111 (Tervonen 2025). Both with golf drivers | VER |
| Speed against spin | 24 backhands of five throwers: 20-28.5 m/s with 720-1,310 rpm, 1.2-1.7 m per turn. 20 forehands: 19-30 m/s with 580-960 rpm, 1.3-2.3 m per turn (Immonen 2016, golf disc, model not named). The app's first throw has 1.27 m per turn | VER |
| Spin | With a midrange: novices about 750 rpm, advanced about 1,100 rpm (Koch 2024, news summary). An old forum figure of 2,300 rpm is a calculation, not a measurement. Experienced player: about 1,300 rpm backhand is very good, 1,400 a stretch goal, forehand 730-790 rpm | UNV, P |
| Nose | Slightly down for distance; nose up stalls and fades early. A coach calls +1° to −6° a solid range; consistency matters more than extreme nose-down | UNV, P |
| Launch, hyzer | No measured range found | Gap |
| Wobble | Under 3° great, 5° bad, 10° really bad | Opinion (P), agrees with a forum post. Words on the screen and the slider range only |

## Reality check
`node scripts/run.mjs scripts/reality.ts` compares the model with measured throws and with what players tell. Since 2 Jan 2027 it has two kinds of lines. Measured or calculated from the laws of motion: can fail. Opinion, the owner's included: printed as "look", can neither fail nor pass. No mismatch, and five of fifteen opinions differ: a flat Destroyer at full power ends 29 m right where a player says near the line, The Disc Lab's flat flights bend less, a low fast drive goes 84 m and not 105, a Teebird goes 121 m and not 110, and a stable disc thrown high in a tail wind gains no more than a less stable one, against what a player tells.

## First measured distances (P, corrected 31 Dec 2026)
An earlier version of this section used 125-130 m as range-finder data. That was wrong: those figures were eyeballed or best throws. The measured data is:

**Four Destroyers of three stabilities, hyzer, into a headwind of unknown speed: 122-125 m by laser range finder.** Release values were not recorded for these throws. The same player's sensor averages from another day: about 99 km/h, 1,300 rpm, nose 0°, launch 9°, hyzer 6-15°, wobble 4.6°.

Model with those releases before any correction, distance to rest (INF):
| Headwind | Median | 10 to 90 % |
|---|---|---|
| 0 m/s | 110 m | 101-118 m |
| 2 m/s | 105 m | 92-118 m |
| 4 m/s | 94 m | 77-116 m |

**The model is short by roughly 10 %** (a hint, not proven: the four throws lie within 3 m, so they may be picked good ones, while the model's number is a middle one). The three published Wraith throws are also 10-13 % short. Two independent measured sets with the same error point at lift or drag, not at stability.

Tested so far (INF):
| Idea | Wraith throws | Hyzer, 0-2 m/s | Verdict |
|---|---|---|---|
| Lift from the wind tunnel instead of CFD | −10 to −13 % | 113-114 m | Does not explain it |
| Lift and drag from the wind tunnel | −13 to −16 % | 101-106 m | Worse |
| 12 % less drag | −3 to −9 % | 113-118 m | Helps both, but no reason known: the wind tunnel shows more drag, not less |

The independent review added a second clue: on the Wraith throws the model lands 1.1-1.2 s too early. **Lift ×1.1 to ×1.2 improves distance, flight time and landing point together** (INF), and moves the hyzer throws to 114-119 m. Less drag alone leaves the time wrong. So missing lift is now the main suspect.

**Outcome:** the drivers are set on six other measured throws now, see [DISCS.md](DISCS.md). The four throws were kept out of that tuning, so they are a test. With the same releases as above, distance to rest (INF, 108 throws, now in `scripts/reality.ts`):

| Headwind | Median | 10 to 90 % |
|---|---|---|
| 0 m/s | 121 m | 108-136 m |
| 2 m/s | 118 m | 103-131 m |
| 4 m/s | 99 m | 90-114 m |

The measured 122 to 125 m lie inside the range of such throws in no wind or a light one, and outside it at 4 m/s.

Direction checks that hold today: with its best angles a Destroyer carries 88, 110, 132 and 152 m at 80, 90, 100 and 110 km/h, about 2 m more per km/h. With the other inputs of the app's first throw, nose 3° down carries 96 m against 125 m level, because the disc turns over. Nose 6° up carries 100 m.
