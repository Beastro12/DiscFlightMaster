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
| Lift, drag, pitch moment without spin | Published Wraith CFD | Calculated and checked in a wind tunnel | Own CFD on the same shape must reproduce it first |
| Lift, drag, moment **with spin** | Assumed equal to no spin | **Guess** | CFD with a turning disc |
| **Rolling moment from spin** | 0 | **Guess, large effect** | CFD with a turning disc |
| **Side force from spin** | 0 | **Guess, large effect** | CFD with a turning disc |
| Wobble damping | −0.21 | Calculated, solver checked | Compare with CFD of a rocking disc if feasible |
| Wobble scale | Under 2° elite, 2-3° great, 3-5° good to decent, 5° bad, 10° really bad, more not seen | Owner's experience (P) | Slider ends at 12°. Open question: 10° should hurt more than it does now, see below |
| Spin loss | −1.9e-5 s/rad | Calculated by hand | Take the torque from the same CFD |
| Wind with height | Standard profile over short grass | Calculated | Done |
| Landing, skip, roll | Rigid-body collision | Calculated | Done |
| Grass bounce 0.25, friction 0.5, rolling 0.08 | Picked | **Guess** | Cannot be calculated: needs a drop test and a slide test, or filmed landings |
| **Stability shift for the Destroyer** (+0.012) | Tuned to 60 mph = 350 ft | **Tuned** | CFD on the Wraith shape with changed rim shows what is possible; the true value needs a Destroyer 3D scan or measured throws |

## Order
1. Reproduce the published Wraith results with our own CFD. If that fails, stop and say so.
2. Turn the disc: roll, side force, spin torque, and lift, drag and moment at several spin ratios.
3. Put the results in the disc file, refit the one remaining tuned number, and compare with the three measured throws again.
4. Change the rim of the shape towards Destroyer dimensions and see how the moment curve moves.

## Open question: why a bad wobble hardly shortens the flight
By the owner's scale 10° is really bad (P). The model says 10° takes away most of the fade but hardly any distance (INF). The reason is known: in the model a wobble dies out within a few tenths of a second, so its extra drag acts only briefly. Possible explanations, none confirmed:
- the real wobble lasts longer or drags more than steady tables show: to be checked with an airflow calculation of a rocking disc;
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

So the model is probably not stable enough at high speed. The next tuning has to meet all three rows, after the spin forces are in.

## Realistic ranges
| Input | Found | Grade |
|---|---|---|
| Speed | Most players 45-70 mph; radar record 89.5 mph (2013); a 103 mph claim is unofficial | UNV |
| Spin | Novices about 750 rpm, advanced about 1,100 rpm (Koch 2024, news summary). An old forum figure of 2,300 rpm is a calculation, not a measurement. Experienced player: about 1,300 rpm backhand is very good, 1,400 a stretch goal, forehand 730-790 rpm | UNV, P |
| Nose | Slightly down for distance; nose up stalls and fades early. A coach calls +1° to −6° a solid range; consistency matters more than extreme nose-down | UNV, P |
| Launch, hyzer | No measured range found | Gap |
| Wobble | Under 3° great, 5° bad, 10° really bad | P, agrees with a forum post |

## Reality check
`node scripts/run.mjs scripts/reality.ts` compares the model with known disc behaviour. On 31 Dec 2026 it found five mismatches:
- 70 mph and 75 mph flat, distance falling above 70 mph, and a 10 mph headwind: **one cause, too little stability at high airspeed**.
- 10° wobble costs no distance: cause still open.

Hypothesis for the next tuning (INF, not in use): shift +0.015 with 10 % less drag gives 348 ft at 60 mph, 399 at 65 and 464 at 70 mph with 38 ft of turn and a finish 12 ft left. It still turns over at 75 mph. It waits for the spin forces, because they change stability too.

## First measured distances (P, corrected 31 Dec 2026)
An earlier version of this section used 125-130 m as range-finder data. That was wrong: those figures were eyeballed or best throws. The measured data is:

**Four Destroyers of three stabilities, hyzer, into a headwind of unknown speed: 122-125 m by laser range finder.** Release values were not recorded for these throws. The same player's sensor averages from another day: about 99 km/h, 1,300 rpm, nose 0°, launch 9°, hyzer 6-15°, wobble 4.6°.

Model with those releases, distance to rest (INF):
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

Next: the CFD with a spinning disc shows whether spin changes lift or drag. Nothing is retuned before that.

Direction checks that hold: +1.9 m per km/h near 90 km/h, longer with nose down than nose level, shorter with nose up and wobble.
