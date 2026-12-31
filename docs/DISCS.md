# Discs: what they must do, and what they do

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

**My translation into numbers** (INF: judgement, to be corrected by field experience). Thrown flat, nose 0°, launch 9°, 1,100 rpm, no wind. Right hand, backhand. All in percent of the distance flown. "Right" is the farthest point to the right, "ends" is the landing point.

| Disc | Speed | Distance | Right | Ends |
|---|---|---|---|---|
| Wraith | 60 mph | 300-400 ft | 1 to 10 % | 3 to 20 % left |
| Firebird | 55 mph | 250-350 ft | at most 1 % | at least 15 % left |
| Teebird | 55 mph | 250-350 ft | at most 3 % | 3 to 15 % left |
| Roadrunner | 55 mph | 250-350 ft | at least 8 % | right, or at most 3 % left |
| Buzzz | 50 mph | 200-300 ft | at most 5 % | 5 % right to 12 % left |
| Roc | 50 mph | 200-300 ft | at most 2 % | 8 to 20 % left |
| Aviar | 45 mph | 150-250 ft | at most 4 % | 0 to 12 % left |

And between discs:
- Firebird fades at least 1.3 times as much as the Teebird, in percent of the distance.
- Roadrunner with 15° of hyzer at 55 mph stands up: ends between 12 % right and 12 % left.
- Roadrunner with less power, 45 mph: at most 8 % right, ends between 3 % right and 10 % left.
- Slower than its speed, every disc turns less (Innova): at 10 mph less, no disc goes farther right.

**The rule.** The airflow data of a disc is not touched, except for one number: the level of turn and fade. It may differ by at most 0.005 from one correction shared by all discs. That is how exact such data is (mean error 0.004, largest 0.011, both read from a figure, INF; the text of the paper says 0.022 for the largest, VER, Giljarhus 2022). A disc that fails is not shown in the app.

## Results
Run `node scripts/run.mjs scripts/discs.ts`, or with `SCAN=1` for every level. All INF.

**First look, thrown flat, as the table above says.** Number of checks that fail, for each level of turn and fade (× 0.001):

| Disc | 0 | 2.5 | 5 | 7.5 | 10 | 12.5 | 15 | 17.5 | 20 | 22.5 | 25 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Wraith | 4 | 3 | 2 | 3 | 3 | **0** | **0** | 2 | 2 | 2 | 3 |
| Firebird | **0** | **0** | **0** | **0** | **0** | 1 | 1 | 1 | 1 | 1 | 1 |
| Teebird | **0** | 1 | 1 | 1 | 1 | 1 | 2 | 2 | 2 | 2 | 2 |
| Roadrunner | 2 | 1 | 1 | 2 | 2 | 4 | 4 | 4 | 4 | 4 | 4 |
| Buzzz | 3 | 3 | 3 | 3 | 3 | 2 | 2 | 2 | 2 | 1 | **0** |
| Roc | 2 | 2 | 2 | 2 | 1 | **0** | **0** | **0** | **0** | 1 | 1 |
| Aviar | 2 | 2 | 2 | 2 | 2 | **0** | **0** | **0** | **0** | 1 | 1 |

- One correction of 0.0125 for all lets the Wraith, Roc and Aviar pass without anything of their own. The Firebird needs 0.01: at 0.0125 it is 7 ft short. The Destroyer has 0.015.
- **Teebird, Roadrunner and Buzzz pass at no level within 0.005 of that. They are not shown.** Their data files stay, so the reason can be found.
- That is five of eight, the least this method was allowed to reach.

**Second look: my yardstick was too simple.** "Flat" was taken literally. Measured drives leave the hand with a median of 8.5° of hyzer, 90 % of them between 3 and 13.5° (P, 129 backhand drives of one experienced player). With the median release every disc needs about 0.004 less correction. The differences between the discs stay. So the release explains a part of the correction and nothing of the differences.

**Third look: the discs next to each other, thrown as measured** (hyzer 8.5°, launch 5.5°, nose 0.5°, 1,270 rpm). Metres far, and where it ends in percent of that:

| Disc | 50 mph | 60 mph | 70 mph |
|---|---|---|---|
| Destroyer | 74 m, 23 % left | 108 m, 23 % left | 144 m, 12 % left |
| Wraith | 78 m, 22 % left | 115 m, 19 % left | 157 m, 8 % right |
| Firebird | 56 m, 20 % left | 78 m, 22 % left | 101 m, 23 % left |
| Roc | 56 m, 13 % left | 78 m, 15 % left | 99 m, 15 % left |
| Aviar | 64 m, 14 % left | 84 m, 14 % left | 100 m, 14 % left |

**Two things a player would laugh at:** at 50 and 60 mph the Firebird, known for the hardest fade, ends no farther left than the Destroyer. And the Aviar, a putter, flies farther than the Firebird up to 65 mph. Passing my table was not enough, because the table never compared these discs with each other. **So the new discs are not released yet.**

## Flight numbers alone: tested, not good enough
`node scripts/run.mjs scripts/flight_numbers.ts` leaves out one disc at a time and predicts it from the others: speed picks the nearest disc for the airflow, turn plus fade set where a flat throw lands.

| | Limit set beforehand | Result |
|---|---|---|
| Middle error in distance | 8 m | 4.8 m |
| Middle error sideways | 10 m | 3.8 m |
| On the wrong side | none | **1 of 20 throws** |
| Largest errors | | 36 m far, 26 m sideways |

Not passed, so "type any flight numbers" is not built. The Destroyer and the Wraith have almost the same numbers and land 10 m apart. The Firebird comes out 15 to 36 m too long, because its low glide has no place in this method.
