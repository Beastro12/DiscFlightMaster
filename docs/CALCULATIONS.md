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
| Lift, drag, pitch moment without spin | Published Wraith CFD, lift ×1.13 | Calculated, checked in a wind tunnel; lift **fitted to 3 measured throws** | More measured throws |
| Lift, drag, moment **with spin** | Assumed equal to no spin | **Unknown** | Own CFD failed its check. Needs a wind tunnel, a much larger calculation or measured throws |
| **Rolling moment from spin** | 0 | **Unknown, large effect** | Same |
| **Side force from spin** | 0 | **Unknown, large effect** | Same |
| Wobble damping | −0.21 | Calculated, solver checked | Compare with CFD of a rocking disc if feasible |
| Wobble scale | Under 2° elite, 2-3° great, 3-5° good to decent, 5° bad, 10° really bad, more not seen | Owner's experience (P) | Slider ends at 10°, up to 12° can be typed. Open question: 10° should hurt more than it does now, see below |
| Spin loss | −1.9e-5 s/rad | Calculated by hand | Digitise the published plot of a real driver |
| Wind with height | Standard profile over short grass | Calculated | Done |
| Landing, skip, roll | Rigid-body collision | Calculated | Done |
| Grass bounce 0.25, friction 0.5, rolling 0.08 | Picked | **Guess** | Cannot be calculated: needs a drop test and a slide test, or filmed landings |
| **Stability shift for the Destroyer** | +0.015 | **Estimated** from reviews, capped by the most stable driver in the wind tunnel | Measured throws with release data |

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

## Open question: why a bad wobble hardly shortens the flight
By the owner's scale 10° is really bad (P). The model says 10° takes away most of the fade but hardly any distance (INF). The reason is known: in the model a wobble dies out within a few tenths of a second, so its extra drag acts only briefly. Possible explanations, none confirmed:
- the real wobble lasts longer or drags more than steady tables show: our airflow calculation is not good enough to check it;
- a bad wobble comes with a bad release, so the lost speed and spin do most of the damage;
- ~~the measured number is defined differently from ours~~: ruled out. A forum post describes the measured wobble as the half-angle of the cone, the same as here (UNV, search summary). The same thread rates 3 or less great, 4-5 good, 10 or more poor, which agrees with the owner.

The number is not adjusted to fit until one of these is shown.

## What a Destroyer must do (for the next tuning)
Distance at one speed is not enough. Reviews describe the disc like this (UNV, search summaries, 31 Dec 2026):
| Player | Known behaviour | Model now (INF) |
|---|---|---|
| Under 350 ft power | Hardly any turn, early and strong fade | 50 mph: no turn, ends 45 ft left. Fits |
| About 350 ft | Design target (P) | 60 mph: 347 ft, 12 ft of turn. Fits |
| 400 ft and more | Slight, controlled turn, then a pronounced fade | 70 mph flat: turns over, ends 124 ft right. **Does not fit** |

Those were the settings before 31 Dec 2026. With the present ones: 50 mph ends 56 ft left (fits), 60 mph gives 352 ft with 5 ft of turn (fits), 65 mph ends 34 ft left (fits), 70 mph ends 51 ft right (**does not fit**).

**Conflict, not split:** more stability would fix the last row, but the disc would then be more stable than any driver in the wind tunnel, and the measured hyzer throws would fall even shorter. Spin forces are a likely missing piece (INF).

## Realistic ranges
| Input | Found | Grade |
|---|---|---|
| Speed | Most players 45-70 mph; radar record 89.5 mph (2013); a 103 mph claim is unofficial | UNV |
| Spin | Novices about 750 rpm, advanced about 1,100 rpm (Koch 2024, news summary). An old forum figure of 2,300 rpm is a calculation, not a measurement. Experienced player: about 1,300 rpm backhand is very good, 1,400 a stretch goal, forehand 730-790 rpm | UNV, P |
| Nose | Slightly down for distance; nose up stalls and fades early. A coach calls +1° to −6° a solid range; consistency matters more than extreme nose-down | UNV, P |
| Launch, hyzer | No measured range found | Gap |
| Wobble | Under 3° great, 5° bad, 10° really bad | P, agrees with a forum post |

## Reality check
`node scripts/run.mjs scripts/reality.ts` compares the model with known disc behaviour. After the tuning of 31 Dec 2026, five mismatches remain, two causes:
- 70 and 75 mph flat, distance falling above 70 mph, and a 10 mph headwind (ends 60 ft right, on the limit): too little stability at high airspeed. Smaller than before, not gone. A player's higher spin at higher speed was tested and changes little.
- 10° wobble costs no distance: cause still open.

## First measured distances (P, corrected 31 Dec 2026)
An earlier version of this section used 125-130 m as range-finder data. That was wrong: those figures were eyeballed or best throws. The measured data is:

**Four Destroyers of three stabilities, hyzer, into a headwind of unknown speed: 122-125 m by laser range finder.** Release values were not recorded for these throws. The same player's sensor averages from another day: about 99 km/h, 1,300 rpm, nose 0°, launch 9°, hyzer 6-15°, wobble 4.6°.

Model with those releases before the lift correction, distance to rest (INF):
| Headwind | Median | 10 to 90 % |
|---|---|---|
| 0 m/s | 110 m | 101-118 m |
| 2 m/s | 105 m | 92-118 m |
| 4 m/s | 94 m | 77-116 m |

**The model is short by roughly 10 %.** The three published Wraith throws are also 10-13 % short. Two independent measured sets with the same error point at lift or drag, not at stability.

Tested so far (INF):
| Idea | Wraith throws | Hyzer, 0-2 m/s | Verdict |
|---|---|---|---|
| Lift from the wind tunnel instead of CFD | −10 to −13 % | 113-114 m | Does not explain it |
| Lift and drag from the wind tunnel | −13 to −16 % | 101-106 m | Worse |
| 12 % less drag | −3 to −9 % | 113-118 m | Helps both, but no reason known: the wind tunnel shows more drag, not less |

The independent review added a second clue: on the Wraith throws the model lands 1.1-1.2 s too early. **Lift ×1.1 to ×1.2 improves distance, flight time and landing point together** (INF), and moves the hyzer throws to 114-119 m. Less drag alone leaves the time wrong. So missing lift is now the main suspect.

**Outcome:** lift ×1.13 is in use, see [PHYSICS.md](PHYSICS.md). These four throws were kept out of the tuning. They remain the test, and the model still fails it: median 111 m without wind, 105 m at 2 m/s.

Direction checks that hold: +1.9 m per km/h near 90 km/h, longer with nose down than nose level, shorter with nose up and wobble.
