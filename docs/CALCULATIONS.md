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
| **Lift, drag, moment: level** | Three numbers per disc | **Set on filmed flights of that disc**, each also predicted from the others, see [DISCS.md](DISCS.md) | More measured throws |
| Lift, drag, moment **with spin** | Assumed equal to no spin | **Unknown for a driver.** Only shown on Frisbees, see "A Frisbee is not a driver" | Own CFD failed its check. Needs a wind tunnel, a much larger calculation or measured throws |
| **Rolling moment from spin** | 0 | **Unknown for a driver, large effect.** A Frisbee's value is known and does not fit driver throws, see "Roll from spin" | Measured throws, or a driver spinning in a wind tunnel |
| **Side force from spin** | 0 | **Unknown, large effect** | Same |
| Wobble damping | −0.21 | Calculated, solver checked, rhythm agrees with a filmed drive. **How fast it dies out was never measured on a golf disc**, see below | A film of the first second of flight |
| Wobble scale | Under 2° elite, 2-3° great, 3-5° good to decent, 5° bad, 10° really bad, more not seen | Owner's experience (P) | Slider ends at 10°, up to 12° can be typed. What it costs: see "What a bad wobble costs" |
| Spin loss | −1.9e-5 s/rad | Calculated by hand, **checked on another golf driver**, see "Spin loss" | Done, small effect |
| Wind with height | Standard profile over short grass | Calculated | Done |
| Landing, skip, roll | Rigid-body collision | Calculated | Done |
| Rolling on grass | 0.15 | **Stand-in**: from footballs, not from discs. Acts only after landing, see below | Filmed landings |
| Bounce, friction, rolling for five kinds of ground | [PHYSICS.md](PHYSICS.md) | **Guess**, the drag of loose snow is calculated from its weight | Cannot be calculated: needs a drop test and a slide test, or filmed landings |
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
| Lift, drag and moment do not change with spin | Giljarhus 2022 calculated its drivers without spin, because of tests and a calculation on Frisbee-like discs (VER, pages 1 and 3) | **Still in the model: nothing better exists.** Named in the data files and in the app. Lift ×1.13 comes from three thrown, spinning drivers, so it may hide part of the error (INF) |
| Wobble dies out within a second | A Frisbee with sensors | Damping is calculated, not taken from it. **Check withdrawn**: it flew a Frisbee's body with a driver's airflow, so it showed nothing about either |
| "A real wobble does not last longer than in the model" | The same Frisbee | **Withdrawn, open again**, see "What a bad wobble costs" |
| Default spin 1,100 rpm | A midrange (Koch 2024), called "advanced players" here | Now backed by measured golf disc backhands (Immonen 2016) and the owner's drives |
| Rolling on grass | Footballs | Kept as a named stand-in: no golf disc data found, and it does not touch the flight |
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

**3. The same table on a driver.** It does not carry over:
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
`node scripts/run.mjs scripts/sensitivity.ts`, all model results (INF). Carry and side of the landing, one input changed at a time. Carry of the standard throw: 80 km/h 79 m, 100 km/h 114 m, 115 km/h 157 m.

**What one experienced player's throws cover** (5 to 95 % of 129 backhand drives, P):

| Change | 80 km/h | 100 km/h | 115 km/h |
|---|---|---|---|
| spin 1168 to 1360 rpm | +2 m, same line | +1 m, 1 m left | −2 m, 11 m left |
| launch 2.4 to 9.2° | +7 m, 14 m left | −7 m, 22 m left | +57 m, 14 m right |
| nose −3.5 to 3.1° | −11 m, 12 m left | −27 m, 34 m left | +25 m, 31 m left |
| hyzer 3 to 13.5° | −8 m, 2 m left | −5 m, 13 m left | −16 m, 40 m left |
| wobble 2.6 to 7.7° | −0 m, 1 m right | +1 m, 6 m right | −2 m, 10 m right |

**What players throw at all:**

| Change | 80 km/h | 100 km/h | 115 km/h |
|---|---|---|---|
| spin 750 to 1500 rpm | +8 m, 2 m left | +6 m, 8 m left | +37 m, 29 m left |
| launch 0 to 15° | +28 m, 21 m left | +21 m, 26 m left | +64 m, 2 m left |
| nose −5 to 5° | −14 m, 19 m left | −28 m, 49 m left | +28 m, 34 m left |
| hyzer −10 to 25° | −33 m, 17 m left | −35 m, 62 m left | +27 m, 81 m left |
| wobble 0 to 10° | −0 m, 2 m right | +3 m, 12 m right | −5 m, 19 m right |
| height 0.8 to 1.6 m | +1 m, 1 m left | +1 m, 1 m left | +1 m, 1 m left |
| headwind 0 to 5 m/s | −12 m, 4 m left | −3 m, 76 m right | −76 m, 8 m left |
| tailwind 0 to 5 m/s | −8 m, 8 m right | −1 m, 1 m right | −9 m, 44 m left |
| wind from the right 0 to 5 m/s | +12 m, 11 m left | +12 m, 13 m left | −37 m, 2 m left |
| elevation 0 to 1600 m | +0 m, same line | +2 m, 6 m left | −8 m, 41 m left |
| temperature 0 to 30 °C | +1 m, same line | +1 m, 6 m left | +1 m, 34 m left |

- Nose, launch and hyzer decide the flight. **Spin and wobble move the curve, hardly the distance.**
- The rows at 115 km/h jump because the disc turns over there. That is the known weak spot at high speed, not a finding.
- Spin: wind tunnel tests on Frisbees found lift and drag independent of spin (Potts and Crowther, UNV, quoted by later papers). For a driver this is an assumption, not a finding. The missing side forces are a further unknown, up to about 20 m sideways.

## Spin loss: checked on a golf driver (31 Dec 2026)
Lee 2018 put a 15 g sensor under a golf driver (Surf, 21.5 cm, 160 g) and threw it 70-80 m, nine times. Figure 11a, measured in pixels: 5,650-6,250 °/s at release, **2.77 % lost per second** (2.57-3.10) (VER). The model with that weight and width, all throws that fly as far and as long: **2.2 %** (1.7-2.4) (INF).

- Right size, about a fifth low. The sensor under the disc brakes too, so a clean disc loses less than measured. How much less is not known.
- Matching the measurement exactly needs −2.45e-5. That changes a 60 mph drive by 0.3 m and a 75 mph drive by 1.5 m, and none of the mismatches. **So the number stays.**

## Wobble against a filmed drive (31 Dec 2026)
| Check | Measured | Model (INF) |
|---|---|---|
| **Rhythm.** Film of a drive, 120 pictures per second, eight pictures in free flight. Tilt seen from the side: 8.5, −0.5, 3.8, 7.7, 0.0, 2.3, 7.8° | 38.6 wobbles per second (37.1-40.0), size 5.4° (4.7-6.1) | 38.1-44.4 at the 1,168-1,360 rpm this player throws. Spin of that throw not known; the film says about 1,160 |

**How fast it settles: calculated, not measured on any golf disc.**

**Spin lost to wobble: left out, not known for a golf disc.** Only a size estimate exists, from a Frisbee whose spin fell faster while it wobbled (Weizman 2020). Carried over to a driver with 10° wobble (INF): 7 rpm after one second, no change in distance. Worst case, all assumptions against us: 80 rpm, 0.8 m shorter, 3 m sideways.

The film is too short (0.05 s) to measure the decay: anything from none to 12 per second fits, the model has about 4 per second.

## Rolling on grass (31 Dec 2026)
- **Problem:** after landing the disc crept on its edge at walking pace for about 2 s. Cause: rolling resistance 0.08 was a guess, and too low.
- **Measured:** a football let off a ramp rolls 4 to 10 m on good natural grass, 3 to 15 m on poor pitches (FIFA natural pitch rating, VER). A football is about as wide as a disc.
- **Calculated:** a hollow ball from a ramp of 0.9 to 1 m (height UNV) starts at about 3.3 m/s. Stopping after 10 m needs a resistance of 0.09-0.10, after 4 m 0.23-0.25. Used: 0.15.
- A disc rolls on a thin rim that cuts into the grass, so its real value is more likely higher than lower.
- **Effect:** over 60 mixed throws the time below 2 m/s falls from 1.9 to about 0.9 s (middle value). The distance on the ground changes by less than 1 m. Carry does not change.
- **Still open:** steep hyzer landings skip up to 2 m high in the model. Bounce hardly changes that, more friction lowers it a little. Not checked against any film.

## What a bad wobble costs (31 Dec 2026)
**The question.** By the owner's scale 10° is really bad, and it costs more than 25 m (P). In the model the wobble alone costs nothing: it dies out within a few tenths of a second, so its extra drag acts only briefly.

**Not the damping.** Distance lost by 10° against 2.5° (INF): damping as calculated 0 m, a quarter of it 3 m, a tenth 6 m, none at all 8 m. Even a wobble that never settles does not explain 25 m.

**What comes with it does.** In 129 backhand drives of one experienced player, within a session, one degree more wobble goes with (INF):

| | Per degree of wobble | From 2.5 to 10° costs |
|---|---|---|
| Speed | −0.36 km/h | 7 m |
| Nose | +0.47° | 12 m |
| Hyzer | +0.87° | 6 m |
| Launch | −0.26° | gives 4 m back |
| Spin | none | 0 m |
| **Together** | | **20 m, 14 to 26** (middle 80 % of 300 redraws of the throws) |

- **Weak:** the links are loose (correlation 0.16 to 0.30), it is one player, and only 6 of the drives wobble more than 8°. 10° lies beyond the data.
- **5 m short of what the owner sees.** A wobble that lasts longer than calculated could be the rest.
- **What would prove it wrong:** drives with a big wobble that keep their speed and nose, and still land short.
- **In the app** the wobble slider brings the rest of the release along. It can be switched off to see the wobble alone.

## Slopes (31 Dec 2026)
**Known.** Course designers count a hole three times its climb longer, and more above 10 % (UNV, PDGA course design pages, read as summaries): [player skill levels](https://www.pdga.com/node/269511), [course design](https://www.pdga.com/node/269561). Players say: downhill a disc has more time to turn and to fade, so it lands farther to both sides.

**Expected before the run:** a factor of 2 to 4, more fade downhill. **Result** (INF, `scripts/terrain.ts`, launch and hyzer chosen anew for every slope, nothing was set on this):

| | Metres lost per metre of climb, 5 to 20 % |
|---|---|
| Destroyer, 97 km/h | 2.7 to 3.1 |
| Destroyer, 80 km/h | 2.8 to 3.2 |
| Teebird, 90 km/h | 2.4 to 2.6 |
| Buzzz, 80 km/h | 2.9 to 3.0 |

The same throw without a new launch angle, Destroyer 97 km/h: level 122 m, 21 m left; 10 % down 134 m, 44 left; 10 % up 63 m, it flies into the slope; from a tee 25 m up 141 m, 63 left.

## The five grounds (31 Dec 2026)
The owner sees 5 to 10 m on short, dry grass after a full drive (P). The model: 9 m for that throw. Metres from the first touch to rest, middle of 45 mixed throws, many of them faster and flatter: loose snow 1.1, long grass 4.2, short grass 16.5, hard ground 19.5, ice 28 (INF from estimated numbers). Only the order is known: discs stay where they land in snow, and overstable drivers skip farthest on hard ground.

Two faults found on the way. A disc that rolled to a stop exactly on its edge stood there for ever: now it topples. Loose snow without its own drag let a disc slide 9 m: now it has to push the snow aside.

**Rollers (1 Jan 2027).** At the distance contest of the 2002 Pro Worlds 36 pros averaged 115 m, and 14 of them threw rollers, no shorter than the others (VER, see DATA_CATALOGUE). Our rollers went 250 m on hard ground. Resistance to rolling is now 0.2 on short grass and 0.15 on hard ground. The best roller then goes as far as the best throw through the air on grass, and about a quarter farther on hard ground. Still rough: one contest, and the owner does not throw rollers (P).

## Every variable (1 Jan 2027)
`node scripts/run.mjs scripts/variables.ts`. For each input: which way and about how much, written down before the run, with its source. It runs with every check.

Six of the first 24 expectations failed. One was a fault of the app: wear had the wrong sign. Five were mine, a true rule measured at the wrong place: a headwind turns a disc more *before* the fade, so a throw with much hyzer can still end further left. They are now checked where the source says they hold.

**New in the flight (INF unless marked)**

| What | How | Size |
|---|---|---|
| Wind between trees | Below 12 m a lane keeps 30 % of the open wind, plus 0.75 % per metre of gap. Full again at 24 m. From fire services' tables of wind under trees ([Andrews 2012](https://www.fs.usda.gov/rm/pubs/rmrs_gtr266.pdf)) | Destroyer into 6 m/s: 122 instead of 87 m |
| Gusts | Around the average, one standard deviation is 17 % along the wind and 13 % across, over the time of a flight. From the roughness of short grass. Only in the range, never in the flight that is drawn | Destroyer in 6 m/s: range 27 m wide, 14 in calm air |
| Weight | 120 to 200 g, light discs lose more speed and turn more | 150 instead of 175 g: 2 to 9 m further right at 60 mph |
| Wear | One step moves turn and fade by 0.0015, roughly one point of turn: 24 discs, flat at 60 mph, 10 % of the distance per point | Middle 6 %, more for a disc that is close to turning over |

Not known: how many rounds make one step of wear, and the wind at chest height in a real lane.

**Left out.** Humidity and air pressure of the day: 1 m or less. Stiffness of a disc in the cold: no measurement found.

## The basket finder (1 Jan 2027)
It used to aim the landing at the basket, at full power. A Teebird for a basket at 85 m then came to rest 23 m away. Now 45 combinations of launch and hyzer are each solved for aim and power until the disc comes to **rest** there. Of each kind of line (hyzer, straight, turnover, flex) the best four are thrown with the spread of a real player, 40 times for the best of them. First is the one that most often ends within 10 m.

The spread is that of one experienced player (P): 2.3 km/h, 1.5° nose and launch, 3° hyzer, 37 rpm. For the direction nothing was found, it is taken equal to the launch.

## Which shot should I throw (1 Jan 2027)
Code: `src/state/shots.ts` (one disc), `src/state/options.ts` (the whole bag), `src/state/numbers.ts` (the player). Test: `scripts/shots.ts`.

- **Question (P):** the same spot and wind, but another shot: a forehand, a hyzer, a turnover, another disc. Which one, and what if the wind turns?
- **Search:** for each disc in the bag, backhand and forehand: 5 launch and 9 hyzer angles. Aim and power are set so that the disc comes to rest at the basket, at most with the full power of this player. Kept is the best of each kind: hyzer, straight, turnover, flex. The name comes from the path, not from the release.
- **Chance:** 40 throws that vary as the player's do, with a disc that is not exactly known and a gust. Counted is who stops within 10 m, the putting circle. The shots that are shown are thrown another 100 times with fresh luck, because the best of many is partly the luckiest one.
- **How good the search is:** the mando gave a fault away. With the post 96 of 100, without it 90, and a post cannot make a shot easier. Checked against 400 throws of every line in 140 cases: the quick search was 2.2 of 100 worse than the best line on average, and 22 at worst. Now every line that comes near is thrown eight times and the best two forty times: 0.7 on average, 11 at worst.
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
| 40 and 60 m, calm | A slow disc is named first, with less than full power | Aviar, 69 and 88 % power |
| 105 m, calm | A driver | Firebird and Destroyer about equal, 57 and 61 of 100. At 60 m nearly all |
| 80 m, 6 m/s head wind | Harder, a more stable disc | 49 of 100 after 97 in calm air, Firebird |
| 80 m, 6 m/s from the side | Harder, from both sides | 80 and 66 of 100 |
| Lane of 10 m between trees | Harder, some hit a trunk | 56 of 100, straight shots with a putter in front, 17 hit a trunk |
| Basket 20 m to the left behind trees | Backhand hyzer or forehand turnover | Backhand hyzer |
| Basket 20 m to the right behind trees | Forehand hyzer or backhand turnover | Forehand hyzer |
| Left round a mando, 12 m aside | Forehand hyzer or backhand turnover, less often than without | Forehand hyzer, 81 of 100 after 97 |
| Right round a mando, 12 m aside | Backhand hyzer or forehand turnover, not more often than without | Backhand hyzer, 96 of 100. The best line without the post goes round it by itself |
| Uphill, downhill by 10 % | The same shot needs more, less power | Yes |
| Left-hander, mirrored wind | The same shots in the same words, left and right swapped | Yes, every line |
| Half the variation | More often near the basket | Yes |
| Wind turns from head to tail, same throw | Worse than a new choice | 36 of 100, the new choice 97 |

## Hill, valley and trees (1 Jan 2027)
`node scripts/run.mjs scripts/places.ts`, all INF, Destroyer, standard throw of 97 km/h unless another is named. The script ends with an error when an expectation does not hold.

| Expected before the run | Result |
|---|---|
| A valley in front of a level landing changes the carry by under 2 m in calm air | 0 m, 10 and 15 m deep |
| A hill higher than the path stops the disc | 3 m high at 60 m: flown over. 6 m: stops at 54 m. 10 m: at 42 m |
| Hit in the middle of a trunk: comes back | Turned by 145°, from 24 to 10 m/s |
| Grazed: turned by less than 30° | 11° on one side, 19° on the other. The spin makes the difference |
| A hit never gives energy | Holds at every place of the trunk |
| The narrower the gap, the more hits | Of 300 mixed throws a trunk stopped 123 at 4 m, 83 at 8, 38 at 15, 22 at 30 |
| None through a trunk, none hangs | 0 of 1,200 |

**Leaves.** A fir in the middle of the path takes a throw of 111 m down to 75, a broad tree to 56.

**Wind over a hill was the weak spot.** Left out or not, that was the question. In a headwind the faster air over the top moves the landing by up to tens of metres, because it makes the disc turn over more. In a tail wind it is 1 to 3 m, with wind along the hill nothing. The limit set before the run was 3 m, so the rule of the building code went in, with a note in the app.

## Tail wind (31 Dec 2026)
**Known.** With 4 to 5 m/s behind, an own full-power Destroyer goes farther and flies more stable (P). In a tail wind a disc flies as if thrown slower, and drops sooner ([Ultiworld](https://discgolf.ultiworld.com/2022/05/18/tuesday-tips-managing-wind-in-disc-golf/), UNV, read as a summary).

**It depends on the height of the drive** (INF, Destroyer, 97 km/h, 4.5 m/s behind, hyzer chosen anew):

| Drive | Calm | Tail wind | Hyzer |
|---|---|---|---|
| Launch 4°, nose 0°, 4 m high | 125 m | 115 m | 8° less |
| Launch 8°, nose 0°, 8 m high | 125 m | 125 m | 6° less |
| Launch 12°, nose 0°, 11 m high | 113 m | 123 m | 6° less |
| Exactly the standard throw, nothing adjusted | 122 m | 105 m | the same |

At launch 10° every version of the disc gains, 2 to 13 m. So the owner's "farther and more stable" is what the model does for a drive of normal height. My first check looked only at the longest throw, which stays low, and that one gains nothing. Hence the button "Throw it for this place".

**Three measured Wraith throws** (24 m/s, 4.8 m/s behind) still went 15 to 20 % farther than the model. One round was spent on them:
- With the disc as set and the releases as published, a weaker wind is not enough: 2 m/s leaves −14, −14 and −9 %, 3 m/s −14, −16 and −12 %.
- They fit with 1.5 to 3 m/s of wind **and** releases within about two standard errors of those published. With 4.8 m/s they do not.
- Set on both sources at once (lift 1.29, drag 1.00, level 0.0174), they still ask for 2.6 m/s, and the plain comparison is −11, −15 and −9 %.
- Kept out one at a time, that combined disc is closer on the three throws (−12, −16, −5 %) and worse on the calm flights (1.1, 1.6, 2.1 and 4.7 m instead of 0.3, 0.7, 0.9 and 1.7).
- **Not adopted.** It is within the limits, but it would lift only the Wraith. No other disc has such throws, so the gap to the Destroyer would come from the source and not from the disc. The likeliest cause is a wind weaker than reported (INF). Settled only by new throws in a measured tail wind.

**What is known at the far end.** The record of 2012 was 255 m with 6.5 m/s behind (UNV, [Simon Lizotte, Wikipedia](https://en.wikipedia.org/wiki/Simon_Lizotte)). The release was not published. For 40 m/s, about what the fastest arms reach, the best throw of the model carries about 246 m in that wind and 219 without. Nothing was set on it (INF).

## What to work on (1 Jan 2027)
"I throw like this. Which one thing brings me the most?" `src/state/advice.ts` changes one value of the throw at a time, flies it with the ten versions of the disc that fit the same filmed flights, and compares.

- **A step** is what one in four throws already does better: two thirds of the standard deviation of 81 drives of one experienced player (P). 1.5 km/h more speed, 1° less nose, 2° less hyzer, 1° less launch, 25 rpm more spin. So all steps are about equally hard (INF, from one player).
- **Farther:** after every step launch and hyzer are set anew, as a player would. These two are not ranked: a better angle costs no training, so it stands above the list.
- **Straighter:** metres nearer to the line, with the aim held. A better aim stands above the list for the same reason.
- **More even:** 32 throws with the normal spread of everything, and again with one thing spread half as much.
- **One answer** when the same thing is on top in at least 8 of 10 tries, two when they are close, none when a step helps one version of the disc and harms another.

**Speed to distance is open.** Players report 5.5 to 8 ft per mph (UNV, [radar event of 2000](https://bestdiscgolfdiscs.com/using-science-to-increase-your-drive-distance/), [old forum](https://www.pdga.com/files/discussion/archive/t-24370.html)). The model says 9 to 12 when launch and hyzer are best each time (INF). No measurement with golf discs was found. So speed is tried twice in the ranking, with 5.5 ft per mph and with the model, and its gain is always shown as that range.

**Wobble is shown and not ranked:** the model shows less of it than players see.

Seven typical players, `node scripts/run.mjs scripts/advice.ts`. What was expected is written at the top of that file, and nothing missed it:

| Player | Farther | Straighter | More even |
|---|---|---|---|
| Beginner, 40 mph, nose +4°, Teebird | Speed, 2 m. First better angles: 7 to 9 m | Nose lower or less hyzer, under 1 m | Speed |
| Beginner, 45 mph, nose +3°, Destroyer | Speed, 2 to 3 m. First better angles: 12 to 16 m | Nose lower, 1 m | Speed |
| Club player, 52 mph, Wraith | Speed, 2 to 3 m. First better angles: 13 to 16 m | Nose lower, 2 m | Speed or nose |
| 60 mph, nose +0.5°, Destroyer (the app's first throw) | Speed, 2 to 3 m. First better angles: 3 to 8 m | Nose lower or less hyzer, up to 7 m | Nose, 2 to 3 m |
| 60 mph, nose −2°, Destroyer | Speed, 2 to 4 m. First better angles: 7 to 12 m | Nose lower or less hyzer, 2 to 8 m | Nose, 2 to 3 m |
| Forehand, 55 mph, Firebird | Speed, 2 m. First better angles: 13 to 19 m | Nose lower or a lower throw, 2 to 3 m | Launch or nose |
| 70 mph, nose −2°, Destroyer | Speed, 2 to 3 m. Other angles are not sure to help | Nothing is sure: a small change decides if it turns over | Nose, 3 to 4 m |

What it leaves out: hill, trees and basket, pain and technique, and that a player who throws faster may also wobble more.

## The thrower (1 Jan 2027)
A picture, not a lesson, and not a part of the flight: the disc is calculated first, and the thrower is bent to fit. The form is always the same. What is set badly shows in the disc.

**Where the motion comes from.** No free recording of a disc golf throw was found (INF, one search).
- Backhand: one filmed full drive of an experienced player, from the side with one camera. 33 points of the body were read from every picture and lifted to three dimensions with bones of fixed length, feet that stand still and a body in balance. What is towards or away from the camera is the weak side. The arm is a blur from 0.05 to 0.13 s after the release, there the swing is carried on evenly.
- While reaching back the far shoulder is hidden. The film then gave 114° between shoulders and hips, which no spine does. It is limited to 54°, the most that was measured.
- Forehand: drawn by hand after a study of two players (`scripts/forehand.ts`). Cross step, right foot, left foot, release. Least sure of all.
- A soft throw, under 60 km/h, comes from a stand with the same swing.

| Backhand at 63 mph | Here | Measured players | |
|---|---|---|---|
| Shoulders against hips, most | 52° | 18 to 54° | limited to it |
| The same at the release | about 0° | in line again | fits |
| Elbow opens, peak | 1,700 °/s | 1,900 to 2,500 °/s | a little slow: 120 pictures a second and smoothing take the top off |
| Order of the peaks | hips, chest, elbow | trunk, upper arm, elbow, wrist | fits |
| Elbow at the release | 126° | nearly straight | less straight |

Measured players: University of Waterloo 2026, rated 902 to 996, full drives with a Destroyer (VER).

**How disc and hand meet.** The thrower stands where the disc has to leave. Legs take about half of a low or high release, the arm the rest, and the trunk leans with half of the hyzer. Place, direction, speed and spin of the disc at the release are the ones of the flight: within 1 cm, 1° and 2 % over 200 mixed throws (`tests/unit/thrower.test.ts`). In the last 0.025 s the disc gets ahead of the swing and slips out of the fingers by a few centimetres.

**Not drawn:** rollers, overhead throws, releases under 0.4 m or over 2 m. Then the disc flies by itself. In auto mode, on slow devices and for who asked for less motion there is no run-up.

## Realistic ranges
| Input | Found | Grade |
|---|---|---|
| Speed | Most players 45-70 mph; radar record 89.5 mph (2013); a 103 mph claim is unofficial | UNV |
| Speed, competitive players | Backhand with run-up: men (PDGA rating 1000 ± 19) 119 ± 7 km/h, women (931 ± 31) 93 ± 6. Forehand 110 ± 8 and 83 ± 8. From the knees 82 % and 87 % of that (Kallio and Merelä 2025). Ten men who throw over 110 m by their own word: 98-129 km/h, mean 111 (Tervonen 2025). Both with golf drivers | VER |
| Speed against spin | 24 backhands of five throwers: 20-28.5 m/s with 720-1,310 rpm, 1.2-1.7 m per turn. 20 forehands: 19-30 m/s with 580-960 rpm, 1.3-2.3 m per turn (Immonen 2016, golf disc, model not named). The app's first throw has 1.27 m per turn | VER |
| Spin | With a midrange: novices about 750 rpm, advanced about 1,100 rpm (Koch 2024, news summary). An old forum figure of 2,300 rpm is a calculation, not a measurement. Experienced player: about 1,300 rpm backhand is very good, 1,400 a stretch goal, forehand 730-790 rpm | UNV, P |
| Nose | Slightly down for distance; nose up stalls and fades early. A coach calls +1° to −6° a solid range; consistency matters more than extreme nose-down | UNV, P |
| Launch, hyzer | No measured range found | Gap |
| Wobble | Under 3° great, 5° bad, 10° really bad | P, agrees with a forum post |

## Reality check
`node scripts/run.mjs scripts/reality.ts` compares the model with known disc behaviour: the owner's own throws, filmed flights, the slope rule of course designers, a distance record, and what every player agrees on. No mismatch on 31 Dec 2026. Close to the limit: a bad wobble costs 20 m where the owner sees more than 25. Not in the check, because the cause is not known: the three measured throws in a tail wind.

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

**Outcome:** the Destroyer has its own numbers from filmed flights now, see [DISCS.md](DISCS.md). The four throws were kept out of that tuning, so they are a test. With the same releases as above, distance to rest (INF, 108 throws, now in `scripts/reality.ts`):

| Headwind | Median | 10 to 90 % |
|---|---|---|
| 0 m/s | 117 m | 108-129 m |
| 2 m/s | 113 m | 101-131 m |
| 4 m/s | 115 m | 92-129 m |

The measured 122 to 125 m lie at the upper end, where the best quarter of the model's throws starts. That fits four picked throws. It is still a hint that the model may be a few metres short.

Direction checks that hold: +1.9 m per km/h near 90 km/h, longer with nose down than nose level, shorter with nose up and wobble.
