# Discs: what they must do, and what they do

**In short (2 Jan 2027):** 42 discs worked out, 28 of them shown. Ten throws of golf discs have been measured well enough to test them, and those count most. Drivers: calculated airflow, corrected by six of these throws. Midranges and putters: airflow from the wind tunnel. How far each one turns and fades comes from a second-hand source, moved by what the measured throws say.

Tags: VER checked at the source, INF calculated or concluded, UNV second-hand, P project owner.

## Known behaviour, written before any fit (31 Dec 2026)
**What players see.** Average of all reviews on Infinite Discs, read 31 Dec 2026 (VER as reviews). They match the makers' numbers, so the numbers do describe what players see.

| Disc | Maker: speed, glide, turn, fade | Reviewers | Ratings |
|---|---|---|---|
| Destroyer | 12 / 5 / −1 / 3 | 12 / 5 / −1 / 3 | 571 |
| Wraith | 11 / 5 / −1 / 3 | 11 / 5 / −1.1 / 2.9 | 458 |
| Firebird | 9 / 3 / 0 / 4 | 9 / 3.1 / 0 / 3.9 | 337 |
| Roadrunner | 9 / 5 / −4 / 1 | 9 / 5.1 / −3.7 / 1.1 | 141 |
| Teebird | 7 / 5 / 0 / 2 | 7 / 5 / −0.1 / 2 | 378 |
| Buzzz | 5 / 4 / −1 / 1 | 5 / 4.2 / −0.7 / 1 | 597 |
| Roc | 4 / 4 / 0 / 3 | 4 / 4.1 / −0.1 / 2.5 | 173 |
| Aviar | 2 / 3 / 0 / 1 | 2.1 / 3 / −0.1 / 1 | 243 |

**What makers and players say** (VER as text)
- Turn is the move to the right early in the flight, fade the move to the left at the end (Innova). **Nobody gives either in metres.**
- Firebird: thrown flat with enough power it flies straight until a strong fade hooks it to the ground. Wraith: a little right early, a noticeable hook at the end. Roadrunner: straight or a hyzer flip with less power, a roller for bigger arms (Innova).
- Buzzz: light, level throws fade slightly; dead straight with a mild fade (UDisc).
- Distance: putters 150 to 200 ft for average players, up to 250. Midranges up to 300 ft for amateurs. Fairway drivers 250 to 350 ft (UDisc).

## What counts as a source (2 Jan 2027)
| Mark | What it is | What it may do |
|---|---|---|
| **Measured on that disc** | Three Wraiths by drone with release and wind ([Giljarhus 2022](https://link.springer.com/article/10.1007/s12283-022-00390-5)), three Terns on film (The Disc Lab), four Destroyers by laser without the wind. Wind tunnel: Buzzz, Roc, Aviar. Sizes: PDGA | Set numbers, pass or fail a check |
| **Measured on something else** | Wind tunnel of another golf disc, turf under golf balls | Set a number where the disc itself has none, and only for what was measured |
| **Calculated** | Airflow of Wraith, Firebird, Roadrunner, Teebird. The Disc Lab's flat flights, calculated from film | Set a number, with a range as wide as the doubt |
| **Opinion** | Makers' numbers, reviews, what players tell, the owner's experience included | Raise a question. It sets nothing and passes no check |

Until now the owner's experience could pass or fail a check, and The Disc Lab's flat flights were "the standard". That was wrong twice: they are calculated, and no disc had ever been checked on a throw with hyzer.

## Ten measured throws (2 Jan 2027)
`STANDARD=<folder> node scripts/run.mjs scripts/measured.ts`. All results INF.

**The question.** Which lift, drag and level do the six throws with a known release ask for, if each release may be off by as much as its measurement is?

- **Lift ×1.12 (± 0.08), drag ×1.04 (± 0.07)** on top of the calculated airflow, the same for both discs.
- **Both discs turn more** than The Disc Lab's flat flights say: level lower by 0.0043 ± 0.0010 for the Tern and 0.0089 ± 0.0036 for the Wraith.
- **The wind of the Wraith study comes out 2.1 m/s weaker** than reported. The paper states an error of 1 m/s.
- With that, all six paths fit to 0.3 to 1.0 m, and no release had to move by more than 1.8 times its error.

**Each throw predicted from the other five**, metres off along the path, release as written down, in the wind the other throws ask for:

| | Tern 1 | Tern 3 | Tern 5 | Wraith 1 | Wraith 6 | Wraith 15 |
|---|---|---|---|---|---|---|
| New | 1.5 | 1.6 | 3.1 | 2.9 | 1.9 | 1.2 |
| Before 2 Jan 2027 | 3.1 | 4.4 | 9.6 | 5.2 | 5.2 | 10.3 |

**Is a force missing?** All eight discs with an airflow of their own had to be made more stable than their table to follow The Disc Lab. That looked like a missing force. Each candidate was added once: a steeper moment, drag from lift, roll from spin, and four more. The misfit fell from 43.3 to 40.7 at best. So none is needed, and none went in.

**With the wind as reported** the Wraiths still land 9 to 12 m short, 8 to 14 %. The measured distance lies inside what the errors of release and wind allow (`scripts/reality.ts`). Model or wind: not decided.

**Four Destroyers by laser**, 122 to 125 m into a headwind nobody measured: inside the range of such throws up to 2 m/s of wind, outside at 4.

## How a disc is set
**The rule, the same for every driver**
1. Airflow of the disc, or of the most similar golf disc that has one.
2. Lift ×1.12 and drag ×1.04, from the six measured throws.
3. The level of turn and fade is set on where three flat flights of that disc bend, 40 to 60 mph. [The Disc Lab](https://thedisclab.com) calculated them from filmed throws (VER as published, credit given, **none of their files or tables are in this project**).
4. That level is moved down by what the measured throws ask for: Tern 0.0043, Wraith 0.0062, Destroyer 0.0023, all others 0.0042.

**Discs up to speed 5** keep lift and drag of the wind tunnel and the level of step 3, from 40 and 50 mph. No midrange or putter was ever measured in flight, and two drivers cannot speak for them.

**How sure.** Every disc has nine versions: lift and drag up to 0.08 and 0.07 off (slow discs 10 %), the level off by as much as steps 3 and 4 leave open, 16, 20 and 24 rpm per mph, a roll from spin of −0.002, 0 and 0.002, three strengths of damping. "Likely 108 to 125 m" is what eight of the ten versions say about this throw (`src/state/range.ts`). Each version also meets another ground and other leaves, see "The ground as a soft layer" in [CALCULATIONS.md](CALCULATIONS.md).

## Firebird and Buzzz side by side
For weeks I looked only at flat flights. With hyzer the old Firebird flew shorter than the Buzzz, and a player noticed. At 97 km/h, all else as in the first throw of the app:

| Hyzer | Firebird | Buzzz |
|---|---|---|
| 8.5° | 101 m, 20 left (93 to 109) | 95 m, 5 left (84 to 99) |
| 0° | 109 m, 6 left | 91 m, 15 right |
| 20° | 81 m, 19 left | 82 m, 17 left |
| −10° | 97 m, 23 right | 69 m, 15 right |

The Firebird is farther as soon as it does not fade all the way. The ranges overlap at 8.5°, and no measured throw of either exists. So "farther by 6 m" is an estimate, not a fact.

## Routes to more discs, compared before choosing (1 Jan 2027)
| Route | Verdict |
|---|---|
| A formula from flight numbers | No. Left out one disc at a time, 1 of 20 throws ended on the wrong side |
| Calculating the air around each shape | No. The own runs missed the wind tunnel by more than two discs differ |
| **The airflow of a similar golf disc, its level from flights of the disc** | **Yes for drivers** |
| **Wind tunnel** | **Yes for midranges and putters**, see below |

**Fast discs.** A disc without a table of its own took the one, out of four (Wraith, Firebird, Roadrunner, Teebird), that predicted its kept-out flights best.

## Slow discs
The flat flights of The Disc Lab put an Aviar at 109 m at 60 mph. With the lift and drag a wind tunnel measured it is 86 m. Three things speak for the wind tunnel (INF):
- To fly like that the Aviar needs 44 % less drag than was measured on it (CD at 0° 0.048 instead of 0.085), at every speed. Then a putter would have the drag of a Teebird.
- In all seven tables of golf discs there are, drag follows the width of the rim: **CD at 0° = 0.011 + 0.065 / rim width in cm**. Each disc left out once: at most 13 % off. A thin, blunt rim drags more.
- Nobody has measured a putter that goes as far as a fairway driver.

At 40 mph both agree on the distance, because lift and drag are too low together. Nobody knows yet why the source is low there, it was asked.

**So for discs up to speed 5:** lift as in the wind tunnel, drag from the rim, and only the level of turn and fade is set on their flights, on where they bend at 40 and 50 mph. Their nine versions also carry 10 % more and less drag.

## Results: 28 of 42 discs shown
`STANDARD=<folder with the flights> FIT=1 node scripts/run.mjs scripts/standard.ts`, then `node scripts/run.mjs scripts/bag.ts`. All INF. "Off to the side": on a flat flight of The Disc Lab that was kept out, metres, middle of the path. A shown disc may be off by 3 m. The Tern is the exception: its real throws count more, and they disagree with the slowest of these flights.

**Distance and fairway drivers**

| Disc | Airflow | Lift | Drag | Level | Off to the side at 40, 50, 60 mph | Flat at 60 mph: metres, and % of them to the right | Shown |
|---|---|---|---|---|---|---|---|
| Destroyer | Wraith | 1.12 | 1.04 | 0.0078 | 0.4, 0.5, 0.6 | 126, 20 | yes |
| Wraith | own | 1.12 | 1.04 | 0.0079 | 0.1, 0.6, 1.2 | 125, 19 | yes |
| Firebird | own | 1.12 | 1.04 | -0.0002 | 0.3, 0.6, 1.4 | 100, -16 | yes |
| Roadrunner | own | 1.12 | 1.04 | -0.0005 | 0.4, 1.9, 1.1 | 74, 29 | yes |
| Teebird | own | 1.12 | 1.04 | -0.0020 | 0.5, 0.4, 1.3 | 115, 3 | yes |
| Tern | Wraith | 1.12 | 1.04 | 0.0021 | 5.7, 0.8, 1.9 | 90, 33 | yes |
| Shryke | Wraith | 1.12 | 1.04 | 0.0044 | 0.7, 0.6, 2.4 | 104, 38 | yes |
| Boss | Wraith | 1.12 | 1.04 | 0.0130 | 0.2, 0.5, 1.0 | 106, -13 | no |
| Beast | Teebird | 1.12 | 1.04 | -0.0083 | 0.9, 0.6, 1.9 | 97, 35 | no |
| Mamba | Firebird | 1.12 | 1.04 | -0.0192 | 0.1, 1.0, 0.5 | 70, 26 | yes |
| Force | Teebird | 1.12 | 1.04 | -0.0045 | 0.4, 1.0, 2.1 | 125, 27 | no |
| Nuke | Roadrunner | 1.12 | 1.04 | 0.0077 | 0.6, 0.3, 1.1 | 107, 39 | yes |
| PD | Teebird | 1.12 | 1.04 | 0.0013 | 0.2, 0.5, 1.1 | 105, -16 | yes |
| Thunderbird | Wraith | 1.12 | 1.04 | 0.0091 | 0.7, 0.4, 1.3 | 120, 8 | yes |
| Valkyrie | Teebird | 1.12 | 1.04 | -0.0003 | 0.6, 0.4, 1.2 | 109, -9 | no |
| Sidewinder | Roadrunner | 1.12 | 1.04 | 0.0040 | 0.2, 0.4, 0.7 | 87, 34 | yes |
| TL | Firebird | 1.12 | 1.04 | -0.0098 | 0.0, 0.1, 0.3 | 103, 36 | yes |
| Eagle | Firebird | 1.12 | 1.04 | -0.0062 | 0.1, 0.3, 0.6 | 117, 16 | yes |
| Leopard | Firebird | 1.12 | 1.04 | -0.0130 | 0.2, 0.4, 0.8 | 85, 31 | yes |
| Undertaker | Wraith | 1.12 | 1.04 | 0.0046 | 1.0, 0.4, 2.0 | 107, 38 | yes |
| FD | Teebird | 1.12 | 1.04 | -0.0068 | 0.3, 0.3, 1.0 | 106, 37 | no |
| Felon | Firebird | 1.12 | 1.04 | -0.0033 | 0.2, 0.2, 0.6 | 107, -3 | yes |
| Escape | Teebird | 1.12 | 1.04 | -0.0098 | 1.0, 0.7, 1.9 | 91, 33 | no |
| Explorer | Teebird | 1.12 | 1.04 | -0.0056 | 0.5, 0.3, 0.9 | 118, 37 | yes |
| River Pro | Firebird | 1.12 | 1.04 | -0.0116 | 0.2, 0.4, 1.1 | 90, 33 | yes |

**Midranges and putters**

| Disc | Airflow | Lift | Drag | Level | Off to the side at 40, 50 mph | Flat at 60 mph: metres, and % of them to the right | Shown |
|---|---|---|---|---|---|---|---|
| Buzzz | own | 1.00 | 1.00 | 0.0240 | 0.5, 2.0 | 98, 11 | yes |
| Roc | own | 1.00 | 1.00 | 0.0099 | 0.4, 1.4 | 88, -3 | yes |
| Aviar | own | 1.00 | 1.00 | 0.0127 | 0.4, 0.6 | 84, 0 | yes |
| Roc3 | Roc | 1.00 | 0.86 | 0.0080 | 0.7, 1.8 | 102, 9 | no |
| Mako3 | Buzzz | 1.00 | 0.95 | 0.0169 | 2.0, 5.1 | 83, 31 | no |
| Comet | Roc | 1.00 | 0.98 | 0.0011 | 0.4, 0.8 | 80, 28 | yes |
| MD3 | Roc | 1.00 | 0.86 | 0.0141 | 0.2, 0.8 | 92, -17 | no |
| Truth | Roc | 1.00 | 0.81 | 0.0056 | 0.4, 1.1 | 105, 28 | yes |
| Compass | Roc | 1.00 | 0.92 | 0.0074 | 0.3, 0.8 | 98, 12 | yes |
| Aviar3 | Aviar | 1.00 | 0.90 | 0.0130 | 0.7, 1.6 | 92, 0 | yes |
| Zone | Roc | 1.00 | 0.98 | 0.0141 | 0.1, 0.3 | 85, -15 | yes |
| Luna | Aviar | 1.00 | 0.82 | 0.0133 | 0.3, 0.8 | 97, -0 | no |
| Challenger | Aviar | 1.00 | 0.90 | 0.0078 | 0.5, 1.2 | 91, 31 | no |
| P2 | Aviar | 1.00 | 0.90 | 0.0148 | 0.3, 0.5 | 88, -8 | yes |
| Judge | Aviar | 1.00 | 0.82 | 0.0147 | 0.3, 0.7 | 94, -8 | no |
| Pure | Aviar | 1.00 | 0.90 | 0.0035 | 0.4, 0.5 | 80, 33 | no |
| Harp | Aviar | 1.00 | 0.82 | 0.0183 | 0.4, 1.0 | 89, -20 | no |

**The 14 that are held back** failed one of two tests of 1 Jan 2027: their own flights, or the maker's numbers and what players report. The second test was an opinion, so it no longer decides anything (`scripts/bag.ts` prints it as "look"). Beast, Force, FD and Roc3 pass everything now. They stay back until somebody has looked at them one by one.

## Open
- **Measured throws of other discs.** Eight throws each of a Firebird, a Buzzz and a Destroyer, with release, landing point and wind, would settle more than any further search.
- **The wind in the Wraith study.** See "Ten measured throws".
- **Your own disc.** Plastic, weight, wear and run change a disc. The filmed discs are a few of each mold.
- **Above 60 mph** no flight is used, and there is nothing measured to compare with except a distance record, see [CALCULATIONS.md](CALCULATIONS.md).

## Tried before and dropped
- **One correction for all discs.** 15 m off for the Wraith on its own flights.
- **The Destroyer set on review texts.** They ask for a disc that holds up at 70 mph thrown flat. Reviews are opinions.
- **Three numbers per disc, set on The Disc Lab's flights** (until 2 Jan 2027). It followed one calculated source and missed the measured throws by up to 10 m.
- **Any disc from its flight numbers alone.** Left out one disc at a time: 4.8 m in the middle, but 1 of 20 throws ended on the wrong side and the largest miss was 36 m. Not good enough, so it was not built.
