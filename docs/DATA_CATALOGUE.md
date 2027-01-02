# Data catalogue

What was found, how good it is, and what we use. Tags: **VER** read at the source · **UNV** second-hand or abstract only.
**Golf discs only.** A number in the model may come from the disc itself, or from another golf disc where that gives something the disc itself has no data for. The disc is always named. Frisbees, Ultimate discs and balls are listed apart at the end and set nothing on a disc.

Grades: **A** measured, method documented · **B** measured, limited · **C** anecdotal or second-hand · **D** not usable here.
**What a grade may do (2 Jan 2027).** Measured data sets numbers and passes or fails a check. A calculation sets a number only with a range as wide as its doubt. An opinion, grade C and everything the owner tells from experience, raises a question and nothing more. What the owner measured with a sensor or a laser is measured.

## Aerodynamics
| Source | What it gives | Grade | Used for |
|---|---|---|---|
| Giljarhus, Gooding, Njærheim 2022, Sports Engineering 25:26, doi 10.1007/s12283-022-00390-5, CC BY 4.0, VER | CFD for Innova Wraith, Firebird, Roadrunner. Against wind tunnel, −5 to 15°, read from its figure 5: mean absolute difference CL 0.026, CD 0.008, CM 0.004; largest 0.063, 0.013, 0.011. (The paper's text prints other values: means of 0.0004, 0.0068, 0.0032, which are signed, and largest errors of 0.044, 0.013 and **0.022**. So the largest moment error is 0.011 to 0.022) | A | Shape of the curves for Destroyer, Wraith, Firebird, Teebird, Roadrunner |
| shotshaper, github.com/kegiljarhus/shotshaper, GPL-3.0, commit c99e7a5, VER | The tables behind that paper, −90 to 90°, inertia, 3 measured tracks | A | Tables, inertia, validation throws. No code copied |
| Kamaruddin 2011, PhD, University of Manchester, VER | Wind tunnel, 7 golf discs without spin, −5 to 15° | A | Plausible range for the moment curve. No open licence: numbers cited only |
| Kamaruddin et al. 2018, accepted manuscript, VER | Driver trims at 4°; side force and roll about 0 without spin | A | Side force set to 0 |
| Lee et al. 2018, Sensors 18:3564, CC BY 4.0, VER | Spin of a real golf driver in flight (Surf, 21.5 cm, 160 g, 15 g sensor under it), nine throws of 70-80 m, figure 11a measured in pixels: 2.6-3.1 % lost per second. Its other coefficients come from Frisbees and calculations: not used | B | Check of our spin loss |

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

## Disc geometry
| Source | What it gives | Grade |
|---|---|---|
| PDGA listing, Destroyer, approved 26 Jun 2007, VER | 21.1 cm wide, 1.4 cm high, rim 1.2 cm deep and 2.2 cm wide, max 175.1 g | A |

## Throws
| Source | What it gives | Grade | Used for |
|---|---|---|---|
| Giljarhus 2022, three Wraith throws, VER | Release values and measured tracks: 24.2-24.7 m/s, 128-148 rad/s, 4.8 m/s tailwind | A, but only 3 throws | Lift and drag of all drivers, and the check of them |
| **The Disc Lab**, thedisclab.com, about 2019, VER as published | Several filmed throws per mold, two 175 g Star Destroyers among them, several cameras around the tee. A flight model fitted to each mold. Published: flights at 40, 50, 60 and 70 mph for every mold (calculated), and three filmed throws of an Innova Tern with height and time (measured) | A for the three filmed throws, B for the calculated flights: the number of throws and their speeds are not given, and the filmed throws turn more than they say | The filmed throws: lift and drag of all drivers. The flat flights: where each disc bends, second-hand, see [DISCS.md](DISCS.md). No licence stated: none of their data is copied here, credit given, permission to be asked |
| Koch et al. 2024, doi 10.1063/5.0229599, disc VER (abstract), numbers UNV (news summary) | **Midrange** (Discraft Buzzz), not a driver. Advanced players about 57 mph and 1,100 rpm; novices 45 mph and 750 rpm | C | Comparison only. The spin of the test throw, 1,100 rpm, lies inside Immonen's backhands and the owner's drives |
| Kallio and Merelä 2025, Finnish Disc Golf Association, VER | **Driver** (Discraft Force, 177 g with sensor). Release speed of 21 competitive players, backhand and forehand, with run-up and from the knees. Sensor in the disc, ±3 km/h | B | Realistic speeds. No distances measured. Not used for tuning |
| Merelä 2023, coursework at XAMK, VER | Review of throwing technique and skill learning, in Finnish. No flight data | C | Background |
| Leppilahti 2019, BSc, University of Jyväskylä, VER | **Driver** (Prodigy D4, 179 g with markers). Ten cameras, eight players who throw 120 m by their own word: 35.7 ± 3 m/s and 21.0 ± 3 turns/s, best 41.2 m/s and 24.2 | C | Not used: the best is 92 mph, above the radar record. Tervonen 2025 calls the difference surprising as well |
| Tervonen 2025, BSc, University of Jyväskylä, VER | **Driver** (Discraft Undertaker, 175 g). Ten players, 27.1-35.8 m/s, sensor checked against video within 5 % | B | Realistic speeds |
| Immonen 2016, MSc, University of Eastern Finland, VER | **Golf disc, model not named**, with a small light on it. Speed and spin of 44 throws by five throwers, filmed at 240 pictures per second. No distances | B | Realistic pairs of speed and spin |
| Pozzy 2001, Disc Golf World News no. 57, UNV (quoted by Kallio and Merelä) | 1 km/h more gives about 1.4 m | C | Comparison only; may be the radar study below |
| Radar study from 2000, UNV (second-hand) | About +7.2 ft per mph from 45 to 70 mph, mostly speed-9 discs | C | Comparison only |
| Reports of players, among them a [radar event of 2000](https://bestdiscgolfdiscs.com/using-science-to-increase-your-drive-distance/) and an [old forum](https://www.pdga.com/files/discussion/archive/t-24370.html), UNV | 5.5 to 8 ft per mph | C, opinion | 5.5 ft per mph (`FIELD_SPEED` in `src/state/advice.ts`) is only the lower edge of the range the advice shows for the gain from more speed. The upper edge is the model |
| Forum post, one player, two cameras, 2003, VER as a post | 31.1 m/s to 155 yd; sidearm 22 m/s to 105 yd | C | Comparison only |
| 2002 Pro Worlds distance check, VER | Average 378 ft for 36 players, 14 of them rollers, no speeds | B− | Comparison only |

## Terrain, wind and records
| Source | What it gives | Grade | Used for |
|---|---|---|---|
| PDGA course design pages, UNV (read as summaries) | A hole plays three times its climb longer, more above 10 % | B, from many throws, no data shown | Check of the slopes |
| Record of 2012, 255 m with 6.5 m/s behind, UNV (Wikipedia) | One throw, release not published | C | Check of fast throws in a tail wind |
| ASCE 7-10 section 26.8, building code, UNV (its numbers read in an extract of a [copy](https://design.medeek.com/resources/DOCUMENTS/ASCE7-10_SEC26.8.pdf)) | Wind over a ridge: 1.45 times height over half-length faster at the top, fading over 1.5 half-lengths and with height | B, made for gusts on buildings | Wind over a hill or through a valley |
| Belcher and Hunt 1998, wind over hills, UNV (read as a summary) | Wind follows gentle hills, simple theory holds below 10° | A | Wind follows the slope |

## Turf
| Source | What it gives | Grade | Used for |
|---|---|---|---|
| Haake 1989, PhD, Aston University, [chapters](https://archive.lib.msu.edu/tic/thesdiss/haake1989c.pdf), VER | Golf balls shot at 18 real greens: spring and damper of the turf, four hits on film, a sled for friction | A for turf, nothing on discs | How soft and how grippy our grass is |
| R&A, An Investigation into Ball-Turf Impact Characteristics, VER | Stiffness of fairways and greens, 2.2 to 8.7 MPa, and how little they spring back | A for turf, nothing on discs | Fairway as stiff as a green; turf hardly springs back |

## Film
| Source | What it gives | Grade | Used for |
|---|---|---|---|
| Film of a drive from the side, 120 pictures per second, one experienced player, VER (own measurement) | Eight pictures of free flight: 38.6 wobbles per second, 5.4°. A second drive: about 96 km/h, path rising 6°, hardly any wobble; speed within about 10 % | B | Check of the wobble rhythm |

## Not golf discs: kept apart
These may test the engine on a known answer. They never set or support a number of a golf disc.

| Source | Object | What it gives | Used for |
|---|---|---|---|
| Hummel 2003, MSc, UC Davis, VER | Frisbee | Coefficients and damping from one 15 m throw. Its text and its printed code treat spin loss differently | Its filmed throw and its simulation test the engine |
| Potts and Crowther 2002, as printed in Hummel 2003, VER | Frisbee | Wind tunnel tables, roll against spin | Tests the engine. Tried on a driver, does not fit, not used |
| Sasakawa and Sakurai 2008, as printed in Leppilahti 2019, VER for the print | Frisbee | Release values and distance of two groups, 30 and 51 m | Tests the engine |
| Weizman, Tan, Fuss 2020, doi 10.3390/proceedings2020049066, VER | Frisbee | Wobble of 17-26° settles in about 1 s at 4-6 turns per second | Nothing. An earlier check with it is withdrawn |
| Immonen 2022, Lorenz 2005/2007, Lissaman and Hubbard 2010 | Mostly Frisbees | Shape studies, sensors, range limits | Background |
| FIFA natural pitch rating, table of qualities, VER | Football | Rolls 4-10 m on excellent grass, 3-15 m on poor grass | **Rolling resistance of the ground, the one stand-in left.** Nothing measured with golf discs was found. Acts only after landing |
| Penn State ball roll report, VER | Football | About 6 m and 10.5 m on two artificial pitches | Comparison only |

## Gaps
- No published aerodynamics for the Destroyer.
- No measured lift, drag, side force or roll of any **spinning** golf disc.
- No measurement of how fast a golf disc's wobble settles.
- No open table pairing **measured** release speed with **measured** distance.
- No throw of a Destroyer with release values and measured landing. The standard is calculated from film.
- No measured effect of wind on an ordinary drive.
- No friction, bounce or skip data for golf discs on grass, hard ground, snow or ice.
- Not reached: NASA technical report 20070014641 (server refused three times), Turner 2025 (thesis), Potts 2005, Crowther and Potts 2007, Hummel and Hubbard 2002, Honeycutt 2020.

## Not used on purpose
TechDisc throw data, simulator output and code. Its terms do not allow building a similar product from the service, and its distances are simulated, not measured.
