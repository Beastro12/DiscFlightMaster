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
| Moment shift | +0.012 | INF, see calibration |
| Mass, diameter, height | 175 g, 21.1 cm, 1.4 cm | VER, PDGA listing |
| Iz/m, It/m | 7.465e-3, 3.755e-3 m² | VER for the Wraith; own Destroyer estimate brackets it (INF) |
| Cmq | −0.21 | INF, calculated: unsteady vortex lattice for a thin circular wing at the wobble frequency, `scripts/wobble_damping.py`. Its steady lift slope is 1.85 against the exact 1.79 |
| Cnr | −1.9e-5 s/rad | INF, skin friction gives −1.1 to −2.8e-5 |
| Side force, roll from spin | 0 | About 0 without spin (VER, Kamaruddin). No driver data with spin |

## Calibration
Target (P): 60 mph carries about 350 ft on flat ground without wind. **This is a design target. No measured source found confirms it.**

Reference throw: 60 mph, 1,100 rpm, launch 9°, nose 0°, hyzer 0°, released 1 m up. Result (INF): carry **347 ft**, 12 ft right, then finishing 34 ft left, 29 ft high, 7.3 s.

One target cannot fix three unknowns. `node scripts/run.mjs scripts/calibrate.ts` lists other settings that also give 340-360 ft:

| Moment shift | Drag | Lift | 50 mph | 60 mph | 70 mph |
|---|---|---|---|---|---|
| 0.009 | ×1 | ×0.9 | 243 ft | 344 ft, ends 5 ft left | 387 ft, turns over |
| **0.012** | **×1** | **×1** | **252 ft** | **347 ft, ends 34 ft left** | **483 ft, turns over late** |
| 0.012 | ×0.85 | ×0.9 | 255 ft | 357 ft, ends 44 ft left | 501 ft, ends right |
| 0.015 | ×0.85 | ×1 | 261 ft | 358 ft, ends 69 ft left | 484 ft, ends 4 ft left |

The setting in use changes only one number and puts the zero-moment angle at 2.0°. Wind tunnel values are 4° for the Wraith and 1° for the more stable Flick (VER, Kamaruddin 2011), so 2° is a sensible place for a Destroyer (INF).

## Validation
Three measured Wraith throws (VER, Giljarhus et al. 2022), flown with the published release values:

| Throw | Measured flight | Plain Wraith | Error | Lands early by | Landing points apart |
|---|---|---|---|---|---|
| 1 | 90.4 m | 82.1 m | −9 % | 1.2 s | 14 m |
| 6 | 89.5 m | 78.3 m | −13 % | 1.2 s | 16 m |
| 15 | 106.8 m | 97.2 m | −9 % | 1.1 s | 13 m |

- The tracks are cut at touchdown. Earlier versions counted the slide as flight.
- **The model flies too short and lands too early.** With the stated uncertainty of the release values, 5 to 20 % short is plausible. All three throws come from one day and one thrower.
- More lift fits better than less drag: lift ×1.1 gives −5, −8 and 0 % and shortens the time error to 0.4-0.9 s. Not in use, because the reason is not known yet.
- These are Wraith throws. They cannot test how the Destroyer differs.

Other checks run in CI: vacuum range, free wobble frequency, gyroscopic precession, step-size independence, mirror symmetry, and 14 random throws against a separate Python model (`scripts/crosscheck_model.py`).

## Known weak spots
1. **High speed.** Thrown flat at 65 mph or more the disc turns over and does not come back. Real drivers do turn more with speed, but where it happens here is not verified.
2. **Speed to distance.** The model gains 12 ft per mph on average between 55 and 70 mph, 9 to 18 per step. A second-hand report of a radar study says about 7 (UNV).
3. **Ground.** Tipping, skipping, rolling and spin loss follow from a rigid-body collision at the edge. The bounce, friction and rolling resistance of grass in `src/physics/ground.ts` are assumptions; no data was found.
4. **Wobble.** Damping is calculated for a thin disc, not measured on a golf disc. The start direction of the wobble is fixed and shifts the landing by a few metres.
5. **Spin.** Side force and rolling moment from spin are left out. The independent review put their possible effect at 20 to 60 ft sideways. This is the largest known gap and is being calculated, see [CALCULATIONS.md](CALCULATIONS.md).
6. **Humidity** is ignored (about 1 ft).
