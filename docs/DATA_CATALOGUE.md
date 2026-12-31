# Data catalogue

What was found, how good it is, and what we use. Tags: **VER** read at the source · **UNV** second-hand or abstract only.
Grades: **A** measured, method documented · **B** measured, limited · **C** anecdotal or second-hand · **D** not usable here.

## Aerodynamics
| Source | What it gives | Grade | Used for |
|---|---|---|---|
| Giljarhus, Gooding, Njærheim 2022, Sports Engineering 25:26, doi 10.1007/s12283-022-00390-5, CC BY 4.0, VER | CFD for Innova Wraith, Firebird, Roadrunner. Against wind tunnel, −5 to 15°, read from its figure 5: mean absolute difference CL 0.026, CD 0.008, CM 0.004; largest 0.063, 0.013, 0.011. (The paper's text prints smaller values, which are signed means) | A | Base of the Destroyer model |
| shotshaper, github.com/kegiljarhus/shotshaper, GPL-3.0, commit c99e7a5, VER | The tables behind that paper, −90 to 90°, inertia, 3 measured tracks | A | Tables, inertia, validation throws. No code copied |
| Kamaruddin 2011, PhD, University of Manchester, VER | Wind tunnel, 7 golf discs without spin, −5 to 15° | A | Plausible range for the moment curve. No open licence: numbers cited only |
| Kamaruddin et al. 2018, accepted manuscript, VER | Driver trims at 4°; side force and roll about 0 without spin | A | Side force set to 0 |
| Hummel 2003, MSc, UC Davis, VER | Frisbee coefficients and rate damping from one 15 m throw | B/C | Structure of the damping terms; its filmed throw is a known answer for the engine, its simulation is met within 8 cm |
| Potts and Crowther 2002, as printed in Hummel 2003, VER | Frisbee wind tunnel tables, roll moment against spin | B | Roll from spin pushes a Frisbee's nose down. Tried on a driver and rejected: does not fit three measured throws |
| Lee et al. 2018, Sensors 18:3564, CC BY 4.0, VER | Spin decay of a real driver disc, plot only | B | Not used yet; plot needs digitising |
| Sasakawa and Sakurai 2008, Sports Biomechanics 7(3), as printed in Leppilahti 2019, VER for the print | Frisbee forehands for distance: release values and distance of a skilled and a beginner group | B | Known answer for the engine on 50 m flights |
| Weizman, Tan, Fuss 2020, doi 10.3390/proceedings2020049066, VER | Wobble 17-26° at release settles in about 1 s on a slow Frisbee, 0.5-4° left; spin decays faster while wobbling | C | Check of the wobble damping |
| Immonen 2022, Lorenz 2005/2007, Lissaman and Hubbard 2010 | Shape studies, instrumented Frisbee, range limits | C | Background |

Wind tunnel values, Kamaruddin 2011, table 5.6 (VER), slopes per degree:

| Disc | CL at 0° | CL slope | CD at 0° | CM at 0° | CM slope | Zero-moment angle |
|---|---|---|---|---|---|---|
| Aviar | 0.152 | 0.044 | 0.083 | −0.018 | 0.002 | 8° |
| Buzzz | 0.099 | 0.041 | 0.061 | −0.033 | 0.004 | 8° |
| Roc | 0.053 | 0.043 | 0.067 | −0.015 | 0.003 | 8° |
| Flick | 0.100 | 0.038 | 0.076 | −0.007 | 0.008 | 1° |
| Storm | 0.107 | 0.045 | 0.057 | −0.026 | 0.004 | 7° |
| Wraith | 0.143 | 0.040 | 0.055 | −0.020 | 0.006 | 4° |
| Quarter K | 0.138 | 0.039 | 0.065 | −0.038 | 0.005 | 7° |

**Conflict on record:** Hummel's text and printed code treat spin decay differently. At 60 mph that means about 10 s or 69 s for the spin to fall by two thirds. We use our own skin-friction estimate instead.

## Disc geometry
| Source | What it gives | Grade |
|---|---|---|
| PDGA listing, Destroyer, approved 26 Jun 2007, VER | 21.1 cm wide, 1.4 cm high, rim 1.2 cm deep and 2.2 cm wide, max 175.1 g | A |

## Throws
| Source | What it gives | Grade | Used for |
|---|---|---|---|
| Giljarhus 2022, three Wraith throws, VER | Release values and measured tracks: 24.2-24.7 m/s, 128-148 rad/s, 4.8 m/s tailwind | A, but only 3 throws | Validation |
| Koch et al. 2024, doi 10.1063/5.0229599, UNV (news summary; paper not opened) | Advanced players about 57 mph and 1,100 rpm; novices 45 mph and 750 rpm | B | Default spin |
| Kallio and Merelä 2025, Finnish Disc Golf Association, VER | Release speed of 21 competitive players, backhand and forehand, with run-up and from the knees. Sensor in the disc, ±3 km/h | B | Realistic speeds. No distances measured. Not used for tuning |
| Merelä 2023, coursework at XAMK, VER | Review of throwing technique and skill learning, in Finnish. No flight data | C | Background |
| Leppilahti 2019, BSc, University of Jyväskylä, VER | Ten cameras, eight players who throw 120 m by their own word: 35.7 ± 3 m/s and 21.0 ± 3 turns/s, best 41.2 m/s and 24.2 | C | Not used: the best is 92 mph, above the radar record. Tervonen 2025 calls the difference surprising as well |
| Tervonen 2025, BSc, University of Jyväskylä, VER | Ten players, 27.1-35.8 m/s, sensor checked against video within 5 % | B | Realistic speeds |
| Immonen 2016, MSc, University of Eastern Finland, VER | Speed and spin of 44 throws by five throwers, filmed at 240 pictures per second. No distances | B | Realistic pairs of speed and spin |
| Pozzy 2001, Disc Golf World News no. 57, UNV (quoted by Kallio and Merelä) | 1 km/h more gives about 1.4 m | C | Comparison only; may be the radar study below |
| Radar study from 2000, UNV (second-hand) | About +7.2 ft per mph from 45 to 70 mph, mostly speed-9 discs | C | Comparison only |
| Forum post, one player, two cameras, 2003, VER as a post | 31.1 m/s to 155 yd; sidearm 22 m/s to 105 yd | C | Comparison only |
| 2002 Pro Worlds distance check, VER | Average 378 ft for 36 players, 14 of them rollers, no speeds | B− | Comparison only |

## Ground and film
| Source | What it gives | Grade | Used for |
|---|---|---|---|
| FIFA natural pitch rating system, table of qualities, VER | A football rolls 4-10 m on an excellent natural pitch, 3-15 m on a poor one | A | Rolling resistance |
| Penn State soccer ball roll report, VER | About 6 m and 10.5 m on two artificial pitches | A | Comparison only |
| Film of a drive from the side, 120 pictures per second, one experienced player, VER (own measurement) | Eight pictures of free flight: 38.6 wobbles per second, 5.4°. A second drive: about 96 km/h, path rising 6°, hardly any wobble; speed within about 10 % | B | Check of the wobble rhythm |

## Gaps
- No published aerodynamics for the Destroyer.
- No open table pairing **measured** release speed with **measured** distance.
- No measured turn, fade, flight time or height for a Destroyer.
- No friction, bounce or skip data for golf discs on grass.
- Not reached: NASA technical report 20070014641 (server refused three times), Turner 2025 (thesis), Potts 2005, Crowther and Potts 2007, Hummel and Hubbard 2002, Honeycutt 2020.

## Not used on purpose
TechDisc throw data, simulator output and code. Its terms do not allow building a similar product from the service, and its distances are simulated, not measured.
