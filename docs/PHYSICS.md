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

RK4 with a fixed 1 ms step. The table lookups are linear.

**Why a disc turns and fades.** The air pushes the front of the disc down at low α and up at high α. A spinning disc does not pitch, it answers 90° later in the spin, so it rolls. Early in the flight α is low: the disc rolls to one side (turn). As it slows, α grows, the moment changes sign and the disc rolls back (fade). Nothing in the code says "turn" or "fade".

## Numbers in use
| Quantity | Destroyer | Basis |
|---|---|---|
| CL, CD, CM against α | Wraith tables | VER, Giljarhus et al. 2022 / shotshaper |
| Lift | ×1.13 | INF, fitted to three measured Wraith throws |
| Moment shift | +0.015 | INF, see calibration |
| Mass, diameter, height | 175 g, 21.1 cm, 1.4 cm | VER, PDGA listing |
| Iz/m, It/m | 7.465e-3, 3.755e-3 m² | VER for the Wraith; own Destroyer estimate brackets it (INF) |
| Cmq | −0.21 | INF, calculated: unsteady vortex lattice for a thin circular wing at the wobble frequency, `scripts/wobble_damping.py`. Its steady lift slope is 1.85 against the exact 1.79 |
| Cnr | −1.9e-5 s/rad | INF, skin friction gives −1.1 to −2.8e-5 |
| Side force, roll from spin | 0 | About 0 without spin (VER, Kamaruddin). No driver data with spin. A Frisbee's roll value was tried and does not fit three measured driver throws (INF) |

## Calibration
Done in this order on 31 Dec 2026, measurements first.

**1. Lift and drag, from three measured Wraith throws** (`node scripts/run.mjs scripts/tune_wraith.ts`). Landing point and flight time of each throw are weighed by how uncertain the release and wind were. The throws alone cannot separate more lift from more drag, so the published table is trusted to 10 %, its own distance from the wind tunnel. Result (INF): **lift ×1.13 ± 0.07, drag ×1.00 ± 0.08**. This is a correction fitted to three throws. The cause is not known; missing spin effects are one candidate. **Weaker than it looks:** a second review fitted the whole tracks, and any lift from 1.0 to 1.25 fits as well, depending on the tail wind. See [REVIEW.md](REVIEW.md).

**2. Stability of the Destroyer.** No measurement exists. Reviews (UNV) ask for a shift of about +0.018. That puts the zero-moment angle near 0°, more stable than the Flick (12/3/1/5), the most stable driver in the wind tunnel data at 1° (VER). A Destroyer is not more stable than a Flick, so the shift stops at that limit: **+0.015, zero-moment angle 0.9°**. **The limit holds for that angle only.** Below 1°, where a drive turns, the model's Destroyer is pushed up more than the Flick (moment at 0°: −0.0025 against −0.007). So the shift also hides an error of the table, and it is not raised further.

**3. 60 mph is a result, no longer a target.** Reference throw: 60 mph, 1,100 rpm, launch 9°, nose 0°, hyzer 0°, released 1 m up. Carry **352 ft**, 5 ft right, finishing 61 ft left, 33 ft high, 7.5 s (INF).

| Shift, lift ×1.13 | Zero-moment angle | 60 mph | 70 mph |
|---|---|---|---|
| 0.012 | 2.0° | 378 ft, ends 16 ft left | 463 ft, turns over |
| **0.015** | **0.9°** | **352 ft, ends 61 ft left** | **488 ft, ends 51 ft right** |
| 0.018 | −0.1° | 334 ft, ends 80 ft left | about 430 ft, ends 65 ft left |

## Validation
Three measured Wraith throws (VER, Giljarhus et al. 2022), flown with the published release values:

| Throw | Measured flight | Plain Wraith | Error | Lands early by | Landing points apart |
|---|---|---|---|---|---|
| 1 | 90.4 m | 82.1 m | −9 % | 1.2 s | 14 m |
| 6 | 89.5 m | 78.3 m | −13 % | 1.2 s | 16 m |
| 15 | 106.8 m | 97.2 m | −9 % | 1.1 s | 13 m |

- The tracks are cut at touchdown. Earlier versions counted the slide as flight.
- **The model flies too short and lands too early.** With the stated uncertainty of the release values, 5 to 20 % short is plausible. All three throws come from one day and one thrower.
- With the lift correction the same throws are off by −4, −6 and +4 %, land 0.8, 0.8 and 0.2 s early, and 9, 10 and 4 m apart. The goals were 5 % and 0.5 s, so **distance nearly passes and time does not**. No believable mix of lift and drag meets both.
- **Untouched test: failed, but a weak test.** All four landed within 3 m of each other, which ordinary throws hardly do, so they may be the good ones. Four Destroyers on hyzer into a headwind were laser-measured at 122-125 m (P). The model's middle 80 % for typical releases of that player is 100-122 m without wind, 95-118 m at 2 m/s and 82-113 m at 4 m/s. The releases of those four throws were not recorded.
- These are Wraith throws. They cannot test how the Destroyer differs.

Other checks run in CI: vacuum range, free wobble frequency, gyroscopic precession, step-size independence, mirror symmetry, and 14 random throws against a separate Python model (`scripts/crosscheck_model.py`).

## Known weak spots
1. **High speed.** Thrown flat at 70 mph the disc finishes right, and at 75 mph it turns over. With 5° of hyzer it holds up at 70 mph, not at 75. Reviews say a Destroyer holds up there.
2. **Speed to distance.** The model gains 12 ft per mph on average between 55 and 70 mph. Pozzy 2001, Disc Golf World News no. 57, as quoted by Kallio and Merelä 2025, says 1.4 m per km/h, which is 7.4 (UNV, original not read). Between the speeds measured in that study the model gains 1.7-2.1 m per km/h from 77 to 93 km/h and 2.1-2.6 from 99 to 119 (INF). Too steep, and most of all at high speed.
3. **Ground.** Tipping, skipping, rolling and spin loss follow from a rigid-body collision at the edge. Rolling resistance comes from footballs on real pitches. Bounce and friction in `src/physics/ground.ts` are assumptions; no data was found.
4. **Wobble.** Damping is calculated for a thin disc. Its rhythm agrees with a filmed drive. How fast it dies out was never measured on a golf disc. The start direction of the wobble is fixed; it moves the landing by about 1 ft at 5° and 5 ft at 10°. 10° costs the model no distance, against experience.
5. **Spin.** The driver tables are for a disc that does not spin. That spin leaves lift, drag and moment alone was only shown on Frisbees. Side force and rolling moment from spin are left out. The independent review put their possible effect at 20 to 60 ft sideways. This is the largest known gap. Our own airflow calculation failed its check, and the roll measured on a Frisbee does not carry over to a driver, see [CALCULATIONS.md](CALCULATIONS.md).
6. **Humidity** is ignored (about 1 ft).
