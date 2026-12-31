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

Check against an experienced player's own release averages (P, INF): with launch 6-12° and hyzer 0-10° the model carries 105-134 m where the player reports 101-130 m. The reported session distances come from a simulator, so this is a plausibility check, not proof, and they are not used for tuning.

## First measured distances (P, 31 Dec 2026)
An experienced player measured controlled backhand drives with a **range finder**: 125-130 m at 103-105 km/h, about 1,300 rpm, nose −1 to −3°, wobble 2-5°. Not recorded: disc, launch, hyzer, wind, side offset.

Model over those releases, with launch 6-12° and hyzer 0-10° filled in (INF), distance to where the disc rests:

| Settings | Median | 10 to 90 % |
|---|---|---|
| In use | 129 m | 115-142 m |
| Shift 0.015, drag ×0.9 | 128 m | 117-141 m |
| Shift 0.018, drag ×0.8, lift ×0.95 | 126 m | 118-133 m |

The distance agrees, for all three. So it supports lift and drag together, but **cannot tell which stability is right**: the three differ in where they land sideways (middle value 3, 17 and 25 m left). Side offset with a known disc, launch and hyzer is what decides.
