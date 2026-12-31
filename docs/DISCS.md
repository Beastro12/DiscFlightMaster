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

## The standard: flights of the disc itself (31 Dec 2026)
[The Disc Lab](https://thedisclab.com) filmed real throws of each mold and fitted a flight model to them. They publish flat flights at 40, 50, 60 and 70 mph (VER as published). Those flights are calculated from film, not measured one by one. They are used here as the standard, with credit. **None of their files or tables are in this project**, only our own fitted numbers.

**The rule, fixed before the first run**
1. The airflow table of a disc gives the shape of the curves. Three numbers set its level: lift, drag, and turn and fade.
2. The three numbers are set on the four flights of that disc, along the whole path.
3. Then each flight is kept out once and predicted from the other three. Passed: at most 3 m off up to 60 mph, 8 m at 70 mph.
4. A disc that fails is not shown.

What is not published there is assumed: 20 rpm for each mph of release speed. So every disc also gets nine versions, with 16, 20 and 24 rpm per mph, a roll from spin of −0.002, 0 and 0.002, and three strengths of damping. All nine follow the same flights. Where they disagree, the app shows a range: "Likely 115 to 130 m" is what eight of the ten versions say about this throw (`src/state/range.ts`). Of 260 mixed throws the shown number always lay inside its range. The range is wide, more than a quarter of the distance, for 30 of 82 throws that stay under 3.5 m and for 18 of 52 that turn over, and for 2 of the other 126. The metres on the ground are only shown as a range, because they vary too much for one number (P).

## Results
`STANDARD=<folder with the flights> node scripts/run.mjs scripts/standard.ts`. All INF. Metres off on a flight that was kept out, middle of the whole path:

| Disc | Lift | Drag | Level | 40 mph | 50 mph | 60 mph | 70 mph | Shown |
|---|---|---|---|---|---|---|---|---|
| Destroyer | 1.086 | 0.939 | 0.0108 | 0.6 | 0.4 | 2.3 | 4.7 | yes |
| Wraith | 1.062 | 0.967 | 0.0143 | 0.3 | 0.7 | 0.9 | 1.7 | yes |
| Firebird | 1.250 | 1.013 | 0.0069 | 0.5 | 0.7 | 0.7 | 2.2 | yes |
| Roadrunner | 1.149 | 0.973 | 0.0048 | 0.8 | 1.5 | 0.6 | 1.0 | yes |
| Teebird | 1.005 | 1.082 | 0.0006 | 0.5 | 0.6 | 1.2 | 1.9 | yes |
| Buzzz | 1.244 | 1.038 | 0.0275 | 1.2 | 1.9 | 2.2 | 5.1 | yes |
| Roc | 1.342 | 0.993 | 0.0122 | 0.5 | 0.8 | 1.2 | 1.7 | yes |
| Aviar | 0.658 | 0.560 | 0.0105 | 1.9 | 1.4 | 3.0 | 6.3 | **no** |

**The Aviar passes on paper and is still not shown.** It needs 44 % less drag than its wind tunnel table has. No disc is that far from its table, so the two sources contradict each other: probably two different molds of the same name (INF).

**Checked on real film.** Three filmed throws of a Tern, 48 to 55 mph with 9 to 29° of hyzer, are published with height and time. Set on two of them, the engine predicts the third to 0.7, 1.8 and 2.3 m. So the engine is right also for throws that are not flat (INF, three throws).

**Against the owner's throws (P).** An own Destroyer, flat at full power, ends near the line. The model: 131 m, 10 m right, at 97 km/h.

**The discs next to each other**, thrown as an experienced player does (97 km/h, 1,270 rpm, launch 5.5°, nose 0.5°, hyzer 8.5°):

| Destroyer | Wraith | Firebird | Roadrunner | Teebird | Buzzz | Roc |
|---|---|---|---|---|---|---|
| 121 m, 17 left | 107 m, 24 left | 90 m, 22 left | 103 m, 23 right | 98 m, 18 left | 101 m, 15 left | 95 m, 18 left |

The Firebird fades hardest for its distance and the Roadrunner goes farthest right, as every player says.

## Open
- **Tail wind.** The Wraith set on its own flights lands 15 to 20 % short of the three throws a drone filmed in a tail wind of 4.8 m/s. With 2 to 3 m/s it would fit. Setting the disc on both sources was tried and not adopted, see "Tail wind" in [CALCULATIONS.md](CALCULATIONS.md).
- **Your own disc.** Plastic, weight, wear and run change a disc. The filmed discs are a few of each mold.
- **Above 70 mph** there is no flight to compare with, except a distance record, see [CALCULATIONS.md](CALCULATIONS.md).

## Tried before and dropped
- **One correction for all discs.** 15 m off for the Wraith on its own flights.
- **The Destroyer set on review texts.** They ask for a disc that holds up at 70 mph thrown flat. The filmed ones turn over there, and so does the owner's experience point.
- **Any disc from its flight numbers alone.** Left out one disc at a time: 4.8 m in the middle, but 1 of 20 throws ended on the wrong side and the largest miss was 36 m. Not good enough, so it was not built.
