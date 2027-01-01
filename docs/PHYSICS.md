# Physics

Tags: **VER** checked at the source · **INF** own calculation or conclusion · **UNV** not confirmed · **P** project decision.

## Axes and angles
- x downrange, y left, z up. SI units inside the engine.
- **n** is the unit normal out of the flight plate.
- Launch: flight path against the horizon. Nose: disc plane against the flight path, nose-up positive. Hyzer: outer edge down is positive, for every hand and throw type.
- A right-hand backhand spins clockwise seen from above. Left-hand forehand is the same throw. The other two are exact mirror images (tested).

## Equations
Rigid-body dynamics of a spinning symmetric disc (standard mechanics):

```
L     = It w + Iz Ω n            angular momentum, w perpendicular to n
dn/dt = w × n
It dw/dt = τ − Iz Ω (w × n)
m dv/dt  = F + m g
```

Aerodynamics, with air-relative velocity u = v − wind, q = ½ρ|u|², A = πd²/4:

```
α     = −asin(û·n)
lift  = q A CL(α)     perpendicular to u, in the plane of u and n
drag  = q A CD(α)     against u
pitch = q A d CM(α)   about x̂ × n, x̂ = airflow projected on the disc
damping    = q A d Cmq · w d / (2|u|)
spin decay = q A d Cnr · Ω
```

RK4 with a fixed step: 1 ms, and 0.5 ms above 1,400 rpm, where a wobble is faster. The table lookups are linear.

**Why a disc turns and fades.** The air pushes the front of the disc down at low α and up at high α. A spinning disc does not pitch, it answers 90° later in the spin, so it rolls. Early in the flight α is low: the disc rolls to one side (turn). As it slows, α grows, the moment changes sign and the disc rolls back (fade). Nothing in the code says "turn" or "fade".

## Numbers in use
| Quantity | Destroyer | Basis |
|---|---|---|
| CL, CD, CM against α | Wraith tables | VER, Giljarhus et al. 2022 / shotshaper |
| Lift, drag, moment shift | ×1.086, ×0.939, +0.0108 | INF, set on filmed flights of this disc, see calibration |
| Mass, diameter, height | 175 g, 21.1 cm, 1.4 cm | VER, PDGA listing |
| Iz/m, It/m | 7.465e-3, 3.755e-3 m² | VER for the Wraith; own Destroyer estimate brackets it (INF) |
| Cmq | −0.21 | INF, calculated: unsteady vortex lattice for a thin circular wing at the wobble frequency, `scripts/wobble_damping.py`. Its steady lift slope is 1.85 against the exact 1.79 |
| Cnr | −1.9e-5 s/rad | INF, skin friction gives −1.1 to −2.8e-5 |
| Side force, roll from spin | 0 | About 0 without spin (VER, Kamaruddin). No driver data with spin. A Frisbee's roll value was tried and does not fit three measured driver throws (INF) |

## The ground
**Shape** (`src/physics/terrain.ts`). Height as a function of place: a slope ahead of the tee up to 260 m, a slope to the side up to 100 m either way, a raised tee on a bank about twice as long as it is high, and one hill or valley across the whole field, a wave from foot to foot. All bends are rounded. The 3D view draws the same function on the graphics chip, and a test compares the two.

- The launch angle stays against the horizon, not against the slope.
- The wind is given at 2 m above the ground, wherever the disc is. It follows the long slope and has an upward part there. It does not follow the bank of a raised tee: in front of it the wind of tee height counts.
- **Wind over the hill** is faster at the top and slower in a valley, by the rule of the American building code for ridges ([ASCE 7-10, section 26.8](https://design.medeek.com/resources/DOCUMENTS/ASCE7-10_SEC26.8.pdf), UNV, its numbers read in an extract): 1.45 times height over half-length, less towards the foot and with height above the ground. Near the ground it also follows the slope. The code is made for gusts on gentle hills. Behind a steep hill real air swirls back, and that is not in the model.
- On a slope the state is turned so that the ground is level, the contact is calculated, and the state is turned back.

**Cover** (`src/physics/ground.ts`). A rigid-body collision at the edge gives tipping, skipping, rolling and loss of spin. **All numbers are estimates**, no measurement of a golf disc on any ground was found:

| | Bounce | Friction | Rolling | Layer |
|---|---|---|---|---|
| Short grass | 0.25 | 0.5 | 0.15 | |
| Long grass | 0.1 | 0.8 | 0.45 | 15 cm, a tenth of the drag of snow |
| Hard, dry ground | 0.45 | 0.4 | 0.05 | |
| Loose snow | 0 | 0.5 | 0.8 | 10 cm, drag from pushing snow of 150 kg/m³ aside |
| Ice, trodden snow | 0.4 | 0.08 | 0.03 | |

**Trees** (`src/physics/trees.ts`). One list of trees, for the flight and for the picture, so a disc hits what the eye sees. Width of crown and trunk at every height are measured in the pictures of the trees.

- **Trunk:** the same collision as with the ground, with the bark as the wall. A graze turns the disc a little, a full hit throws it back or flips it.
- **Crown:** the disc gets through and loses 20 % of its speed per metre where all is leaves, less in an open crown.
- **All three numbers are estimates:** bounce 0.35, friction 0.4, loss 20 % per metre. No measurement of a golf disc against a tree was found. The loss is set on what the owner sees: "gets through, much shorter" (P).
- Single branches, moving leaves and a disc that hangs in a tree are not in the model.

**Basket.** It measures, it does not catch: a disc that flies into the chains is named and flies on. Nothing is known about when chains hold a disc. Size by the [PDGA basket rules](https://www.pdga.com/node/257026).

## Calibration
Per disc, on flights of that disc: the standard, the rule and the results are in [DISCS.md](DISCS.md). In short: three numbers per disc (lift, drag, level of turn and fade), set on flights at 40 to 70 mph that The Disc Lab calculated from filmed throws, each flight also predicted from the other three.

The earlier way, one lift correction of 1.13 for all discs from three Wraith throws and a Destroyer set on reviews, is gone. Why: [REVIEW.md](REVIEW.md) and [DISCS.md](DISCS.md).

## Validation
`node scripts/run.mjs scripts/reality.ts` compares the model with what is known and was not used to set it: the owner's own throws, the rule of course designers for slopes, a distance record, the order of the discs, a filmed wobble, the measured loss of spin.

Three measured Wraith throws in a tail wind (VER, Giljarhus et al. 2022): **15 to 20 % short**. Open, see [DISCS.md](DISCS.md).

Other checks run in CI: vacuum range, free wobble frequency, gyroscopic precession, step-size independence, mirror symmetry also on slopes, and 20 random throws, six of them wobbling, against a separate Python model (`scripts/crosscheck_model.py`).

## Known weak spots
1. **High speed.** Above 70 mph there are no flights to compare with, except one distance record.
2. **Tail wind.** Three measured throws went farther than the model says.
3. **Ground.** The order of the covers is safe, the metres are not. See "The ground".
4. **Wobble.** Damping is calculated for a thin disc. Its rhythm agrees with a filmed drive. How fast it dies out was never measured on a golf disc. The start direction of the wobble is fixed; it moves the landing by about 1 ft at 5° and 5 ft at 10°. Alone it costs hardly any distance. What comes with it in real throws does, see [CALCULATIONS.md](CALCULATIONS.md).
5. **Point of the moment.** The tables are used as if the moment was measured about the centre of the disc. The abstract of the wind tunnel study says so (UNV, [Kamaruddin, Potts and Crowther 2018](https://shura.shu.ac.uk/14521/1/Potts%20-%20Aerodynamic%20Performance%20of%20Flying%20Discs%20-%20(AM).pdf), only the abstract was open to us). If it was 1 mm off, the moment changes by 0.005 times the lift coefficient, about 0.002 in flight: a fifth of the correction the Destroyer got. The fit on filmed flights takes most of that up (INF).
6. **Spin.** The driver tables are for a disc that does not spin. That spin leaves lift, drag and moment alone was only shown on Frisbees. Side force and rolling moment from spin are left out. The independent review put their possible effect at 20 to 60 ft sideways. The three numbers per disc take up most of it for flat throws. Our own airflow calculation failed its check, and the roll measured on a Frisbee does not carry over to a driver, see [CALCULATIONS.md](CALCULATIONS.md).
7. **Humidity** and the air pressure of the day are ignored (1 m or less).
8. **Wind** is steady in the flight that is drawn. Gusts only widen the range beside it. Between trees it drops to 35 to 60 %, from tables for forests, not from a measured fairway.
8. **Terrain** is one even slope with at most one hill or valley across it. No round mounds, no shelter behind trees or hills. The wind over the hill is a rule of thumb.
9. **Trees.** What a hit does is an estimate, and close to a trunk a centimetre decides. The range next to the distance shows that: some versions of the disc meet the tree and some do not.
