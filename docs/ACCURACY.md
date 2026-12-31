# Plan for a more accurate flight

> Written before each disc got its own settings from filmed flights ([DISCS.md](DISCS.md)). Steps 2 and 5 are done that way. The table of what moves the landing still holds in order, its metres are for the old Destroyer. Ten measured throws are still worth the most.

Tags as everywhere: VER checked at the source, INF calculated or concluded, UNV second-hand or assumed, P project owner. All tables: `node scripts/run.mjs scripts/accuracy.ts` (INF).

## The answer first
- **Four numbers of the disc carry nearly all of the error:** its turn and fade level, its lift level, its drag level and the roll that spin causes. Everything else together costs about 5 m.
- **Ten varied throws with release values, laser distance and side** would cut the error that lies in the disc from about 21 m to about 3 m in distance, and from about 23 m to about 4 m sideways.
- After that the release values are the limit. With the nose known to 1° no simulator can place a single throw better than about 7 m. So averages are compared, never one throw.

## Where the error comes from
Each unknown is moved by as much as the sources disagree. Effect on the landing:

| The disc | 80 km/h | 97 km/h | 105 km/h |
|---|---|---|---|
| **turn and fade, level** (0.005) | 6 m, 3 m sideways | **14 m, 16 m sideways** | 23 m, 38 m sideways |
| **lift, level** (0.025) | 4 m, 1 m | **9 m, 7 m** | 17 m, 23 m |
| **drag, level** (0.007) | 4 m, 1 m | **8 m, 1 m** | 11 m, 2 m |
| **roll from spin** (0.002) | 3 m, 2 m | **8 m, 5 m** | 13 m, 9 m |
| turn and fade, growth with the angle (25 %) | 4 m, 1 m | 4 m, 0 m | 4 m, 0 m |
| lift and drag, growth with the angle (6, 10 %) | 1 m each, 1 m | 2 m each, 1 m | 2 m each, 1 m |
| damping (30 %), spin loss (25 %), inertia (5 %), weight (2 g) | under 1 m | under 1 m | up to 1 m |
| **together** | 10 m, 4 m | **20 m, 18 m** | 34 m, 46 m |

| The throw and the air, at 97 km/h | Effect |
|---|---|
| nose, 1° | 5 m, 4 m sideways |
| launch, 1° | 3 m, 2 m sideways |
| speed, 0.4 m/s | 3 m, 1 m sideways |
| hyzer, 1.5° | 2 m, 4 m sideways |
| wind, 0.5 m/s | 1 m, 2 m sideways |
| spin 30 rpm, wobble 1° | under 1 m |
| **together** | **7 m, 6 m sideways** |

## What to measure
Error that is left in the disc for a new throw, distance / side:

| Measured per throw | Now | 10 throws | 20 | 40 | 40, all alike |
|---|---|---|---|---|---|
| distance | 21 / 23 m | 4.2 / 10.4 m | 3.5 / 9.9 m | 2.9 / 9.5 m | 2.8 / 11.8 m |
| **distance and side** | 21 / 23 m | **3.2 / 4.3 m** | 2.6 / 3.4 m | 2.1 / 2.8 m | 2.5 / 3.9 m |
| and the time in the air | 21 / 23 m | 3.0 / 3.5 m | 2.3 / 2.7 m | 1.8 / 2.1 m | 2.1 / 3.2 m |
| and the path from film | 21 / 23 m | 2.5 / 3.0 m | 1.9 / 2.3 m | 1.4 / 1.7 m | 1.2 / 1.5 m |

- The first ten throws do most of the work. The side matters more than more throws.
- Film of the whole path is worth little here. The time in the air is worth a phone on a tripod.

**Where this can be wrong**
- It takes small steps in a straight line. Near a turn-over (105 km/h and up) the real effect is larger.
- It assumes that the model has the right shape and only its numbers are off. Step 2 tests that.
- The accuracy of the release values is assumed (UNV). A sensor that is always 1° off in the nose would hide in the lift and moment numbers. The fit would then be right for that sensor only.

## Steps
**1. One evening with one disc.**
- One Destroyer, always the same. Weight, width, height, rim width, height of the parting line and dome, plus a photo exactly from the side.
- 20 throws, speeds and hyzers spread on purpose, wind under 1 m/s. Release values, landing spot by laser, phone film of release and landing in one shot.
- The side comes from a second laser distance, from a mark 50 m beside the tee.

**2. Fit four numbers, test on throws the fit has not seen.**
- Every third throw is kept out. Passed when the kept-out throws are off by at most 8 m in distance and 7 m sideways in the middle, and at most 3 m on average in one direction.
- Not passed: the shape of the model is wrong, not its numbers. Then the cause is looked for, and nothing is tuned.
- `scripts/reality.ts` must not get worse at 45, 60 and 70+ mph.

**3. Airflow calculation, for the difference between two discs.**
- The old verdict "failed" was measured against another calculation. Against the wind tunnel, the growth of lift with the angle is the same (0.040 per degree), and lift, drag and moment are off by a nearly constant amount. An amount that is constant drops out when two shapes are compared. So it may answer: how does this Destroyer differ from the measured Wraith?
- Passed when it gets the difference between two golf discs right that were both measured. Otherwise it stays out.
- All four spinning runs are done (INF). They make a standard drive at 97 km/h 13 m longer. Whether that is right is **open**: they close most of the gap on the laser-measured throws, fit the three Wraith throws slightly worse, and make the turn-over at 60 to 75 mph worse. So they stay out for now. The throws of step 1 decide. See "Forces from spin" in `docs/CALCULATIONS.md`.

**4. Show the uncertainty.** The app says how sure it is: a range beside the distance, from the table above, and a smaller one once step 2 is passed.

**5. More discs.** From disc to disc the growth of the moment differs up to four times (0.002 to 0.008 per degree in the wind tunnel, VER), so another disc needs that number too. Flight numbers are opinions of the maker, with no common standard (Giljarhus 2022, VER), so they are a starting point, never the source.
- Learn from the seven golf discs with wind tunnel values how speed, glide, turn, fade and the PDGA sizes go with lift, drag and moment level and the growth of the moment. Seven discs are few, so expect a rough guess. Test by leaving one disc out each time and predicting it.
- A disc gets into the list with a label: measured, or estimated from its numbers. Ten measured throws turn the second into the first.

**6. Wobble, separately.** Players lose distance with 10° of wobble (P), the model does not. That is not one of these numbers but something missing. It needs a film of the first two seconds of a badly wobbling drive.

## What is not worth the time now
Better damping, spin loss, inertia or weight. Each moves the landing by about a metre or less.
