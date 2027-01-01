# Discs: what they must do, and what they do

**In short (1 Jan 2027):** 42 discs worked out, 28 of them shown. Drivers fly like filmed flights of that same disc. Midranges and putters take lift and drag from the wind tunnel. Every disc shown also agrees with a second source.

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

That held for the first seven discs. Since 1 Jan 2027 slow discs are set another way and every disc has a second test, see below.

What is not published there is assumed: 20 rpm for each mph of release speed. So every disc also gets nine versions, with 16, 20 and 24 rpm per mph, a roll from spin of −0.002, 0 and 0.002, and three strengths of damping. All nine follow the same flights. Where they disagree, the app shows a range: "Likely 115 to 130 m" is what eight of the ten versions say about this throw (`src/state/range.ts`). Of 260 mixed throws the shown number always lay inside its range. The range is wide, more than a quarter of the distance, for 30 of 82 throws that stay under 3.5 m and for 18 of 52 that turn over, and for 2 of the other 126. The metres on the ground are only shown as a range, because they vary too much for one number (P).

## Routes to more discs, compared before choosing (1 Jan 2027)
| Route | Verdict |
|---|---|
| A formula from flight numbers | No. Left out one disc at a time, 1 of 20 throws ended on the wrong side |
| Calculating the air around each shape | No. The own runs missed the wind tunnel by more than two discs differ |
| **The flights of the disc, with the airflow table of a similar golf disc** | **Yes for drivers** |
| **Wind tunnel** | **Yes for midranges and putters**, see below |

**Fast discs.** A disc without a table of its own takes the one, out of four (Wraith, Firebird, Roadrunner, Teebird), that predicts its kept-out flights best. Lift, drag and level are then set as before.

## Slow discs
The flights of The Disc Lab put an Aviar at 109 m at 60 mph. With the lift and drag a wind tunnel measured it is 86 m. Three things speak for the wind tunnel (INF):
- To fly like that the Aviar needs 44 % less drag than was measured on it (CD at 0° 0.048 instead of 0.085), at every speed. Then a putter would have the drag of a Teebird.
- In all seven tables of golf discs there are, drag follows the width of the rim: **CD at 0° = 0.011 + 0.065 / rim width in cm**. Each disc left out once: at most 13 % off. A thin, blunt rim drags more.
- The owner sees more than 40 m between putter and distance driver at full power (P). With the tunnel it is 41 m, with the film source 18 m.

At 40 mph both agree on the distance, because lift and drag are too low together. Nobody knows yet why the source is low there, it was asked.

**So for discs up to speed 5:** lift as in the wind tunnel, drag from the rim, and only the level of turn and fade is set on their flights, on where they bend at 40 and 50 mph. Their nine versions also carry 10 % more and less drag.

## Two tests for every disc
Limits fixed before the run, `scripts/bag.ts`:
1. **Its own flights**, each kept out once: at most 3 m off up to 60 mph, 8 m at 70 mph, along the whole path. Slow discs: to the side only.
2. **A second source.** Side: where a flat throw ends at 50 and 60 mph, against the maker's numbers. What a point of turn or fade is worth comes from the other discs. At most 15 % of the distance off. Distance: each disc thrown at 60 mph as it suits it, as a share of the Destroyer. Players report 90 to 107 % for distance drivers, 80 to 97 % for fairway drivers, 65 to 85 % for midranges, 55 to 75 % for putters. A little more at both ends is allowed.

A disc that fails one of them is **held back**, not bent until it fits. The makers' numbers are opinions too. Failing means only that two sources disagree, not which one is right.

## Results: 28 of 42 discs shown
`STANDARD=<folder with the flights> FIT=1 node scripts/run.mjs scripts/standard.ts`, then `node scripts/run.mjs scripts/bag.ts`. All INF. Under the speeds: metres off on a flight that was kept out.

**Distance and fairway drivers**

| Disc | Table | Lift | Drag | Level | 40 mph | 50 mph | 60 mph | 70 mph | Side against its numbers | Distance | Shown |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Destroyer | own | 1.09 | 0.94 | 0.0108 | 0.6 | 0.4 | 2.3 | 4.7 | 1 % right | 100 % | yes |
| Wraith | own | 1.06 | 0.97 | 0.0143 | 0.3 | 0.7 | 0.9 | 1.7 | 12 % left | 93 % | yes |
| Firebird | own | 1.25 | 1.01 | 0.0069 | 0.5 | 0.7 | 0.7 | 2.2 | 10 % left | 87 % | yes |
| Roadrunner | own | 1.15 | 0.97 | 0.0048 | 0.8 | 1.5 | 0.6 | 1.0 | 6 % left | 98 % | yes |
| Teebird | own | 1.00 | 1.08 | 0.0006 | 0.5 | 0.6 | 1.2 | 1.9 | 8 % left | 84 % | yes |
| Tern | Firebird | 1.23 | 0.93 | -0.0057 | 0.9 | 1.5 | 1.2 | 2.0 | 2 % right | 105 % | yes |
| Shryke | Teebird | 0.89 | 0.87 | -0.0054 | 0.7 | 2.0 | 1.3 | 1.5 | 4 % right | 95 % | yes |
| Boss | Firebird | 1.20 | 0.86 | 0.0059 | 0.4 | 0.2 | 0.5 | 0.9 | 16 % left | 95 % | **no:** turn against its numbers |
| Beast | Teebird | 0.96 | 0.82 | -0.0051 | 0.9 | 2.1 | 3.3 | 1.2 | 4 % right | 105 % | **no:** misses its own flights |
| Mamba | Firebird | 1.04 | 0.90 | -0.0159 | 0.7 | 1.0 | 0.4 | 0.5 | 4 % left | 102 % | yes |
| Force | Teebird | 0.99 | 0.96 | -0.0005 | 1.2 | 1.9 | 3.9 | 10.2 | 7 % right | 92 % | **no:** misses its own flights |
| Nuke | Roadrunner | 0.87 | 0.83 | 0.0088 | 0.7 | 0.6 | 0.8 | 1.2 | 10 % right | 90 % | yes |
| PD | Teebird | 1.16 | 1.08 | 0.0066 | 0.6 | 1.3 | 2.0 | 4.7 | 11 % left | 89 % | yes |
| Thunderbird | Teebird | 1.04 | 1.03 | 0.0004 | 0.9 | 1.0 | 1.2 | 1.4 | 4 % left | 89 % | yes |
| Valkyrie | Teebird | 1.22 | 1.13 | 0.0045 | 1.0 | 0.6 | 1.4 | 2.1 | 33 % left | 89 % | **no:** turn against its numbers |
| Sidewinder | Roadrunner | 1.00 | 0.93 | 0.0067 | 0.4 | 0.4 | 0.8 | 0.7 | 5 % left | 92 % | yes |
| TL | Firebird | 1.10 | 1.07 | -0.0061 | 0.3 | 0.5 | 0.8 | 1.5 | 6 % left | 88 % | yes |
| Eagle | Firebird | 1.09 | 1.01 | -0.0018 | 0.3 | 0.6 | 1.0 | 2.7 | 14 % left | 88 % | yes |
| Leopard | Firebird | 1.25 | 1.10 | -0.0070 | 0.6 | 0.9 | 1.0 | 1.4 | 1 % right | 93 % | yes |
| Undertaker | Teebird | 1.12 | 1.13 | -0.0033 | 1.0 | 0.8 | 2.1 | 2.4 | 4 % right | 89 % | yes |
| FD | Teebird | 1.26 | 1.12 | -0.0009 | 0.9 | 1.4 | 3.6 | 5.4 | 6 % left | 95 % | **no:** misses its own flights |
| Felon | Firebird | 0.97 | 0.92 | -0.0001 | 0.1 | 0.2 | 0.5 | 1.0 | 8 % right | 86 % | yes |
| Escape | Wraith | 1.05 | 0.90 | 0.0053 | 1.5 | 1.5 | 1.5 | 1.4 | 20 % right | 105 % | **no:** turn against its numbers |
| Explorer | Teebird | 0.99 | 0.98 | -0.0022 | 0.3 | 0.4 | 2.4 | 4.6 | 0 % right | 92 % | yes |
| River Pro | Firebird | 1.12 | 1.06 | -0.0075 | 0.5 | 0.9 | 0.9 | 1.4 | 6 % right | 90 % | yes |

**Midranges and putters** (metres to the side)

| Disc | Table | Lift | Drag | Level | 40 mph | 50 mph | Side against its numbers | Distance | Shown |
|---|---|---|---|---|---|---|---|---|---|
| Buzzz | own | 1.00 | 1.00 | 0.0240 | 0.5 | 2.0 | 4 % left | 76 % | yes |
| Roc | own | 1.00 | 1.00 | 0.0099 | 0.4 | 1.4 | 6 % right | 70 % | yes |
| Aviar | own | 1.00 | 1.00 | 0.0127 | 0.4 | 0.6 | 4 % left | 68 % | yes |
| Roc3 | Roc | 1.00 | 0.86 | 0.0080 | 0.7 | 1.8 | 16 % right | 79 % | **no:** turn against its numbers |
| Mako3 | Buzzz | 1.00 | 0.95 | 0.0169 | 2.0 | 5.1 | 28 % right | 81 % | **no:** turn against its numbers |
| Comet | Roc | 1.00 | 0.98 | 0.0011 | 0.4 | 0.8 | 6 % right | 72 % | yes |
| MD3 | Roc | 1.00 | 0.86 | 0.0141 | 0.2 | 0.8 | 18 % left | 77 % | **no:** turn against its numbers |
| Truth | Roc | 1.00 | 0.81 | 0.0056 | 0.4 | 1.1 | 10 % right | 83 % | yes |
| Compass | Roc | 1.00 | 0.92 | 0.0074 | 0.3 | 0.8 | 8 % right | 75 % | yes |
| Aviar3 | Aviar | 1.00 | 0.90 | 0.0130 | 0.7 | 1.6 | 2 % right | 74 % | yes |
| Zone | Roc | 1.00 | 0.98 | 0.0141 | 0.1 | 0.3 | 8 % left | 70 % | yes |
| Luna | Aviar | 1.00 | 0.82 | 0.0133 | 0.3 | 0.8 | 9 % right | 80 % | **no:** too far for a putter |
| Challenger | Aviar | 1.00 | 0.90 | 0.0078 | 0.5 | 1.2 | 28 % right | 75 % | **no:** turn against its numbers |
| P2 | Aviar | 1.00 | 0.90 | 0.0148 | 0.3 | 0.5 | 12 % left | 74 % | yes |
| Judge | Aviar | 1.00 | 0.82 | 0.0147 | 0.3 | 0.7 | 12 % left | 79 % | **no:** too far for a putter |
| Pure | Aviar | 1.00 | 0.90 | 0.0035 | 0.4 | 0.5 | 20 % right | 75 % | **no:** turn against its numbers |
| Harp | Aviar | 1.00 | 0.82 | 0.0183 | 0.4 | 1.0 | 12 % left | 78 % | **no:** too far for a putter |

**Checked on real film.** Three filmed throws of a Tern, 48 to 55 mph with 9 to 29° of hyzer, are published with height and time. Set on two of them, the engine predicts the third to 0.7, 1.8 and 2.3 m. So the engine is right also for throws that are not flat (INF, three throws).

**Against the owner's throws (P).** An own Destroyer, flat at full power, ends near the line. The model: 131 m, 10 m right, at 97 km/h.

## Open
- **Tail wind.** The Wraith set on its own flights lands 15 to 20 % short of the three throws a drone filmed in a tail wind of 4.8 m/s. With 2 to 3 m/s it is still 9 to 16 % short; only a weaker wind and other releases together would fit. Setting the disc on both sources was tried and not adopted, see "Tail wind" in [CALCULATIONS.md](CALCULATIONS.md).
- **Your own disc.** Plastic, weight, wear and run change a disc. The filmed discs are a few of each mold.
- **Above 70 mph** there is no flight to compare with, except a distance record, see [CALCULATIONS.md](CALCULATIONS.md).

## Tried before and dropped
- **One correction for all discs.** 15 m off for the Wraith on its own flights.
- **The Destroyer set on review texts.** They ask for a disc that holds up at 70 mph thrown flat. The filmed ones turn over there, and so does the owner's experience point.
- **Any disc from its flight numbers alone.** Left out one disc at a time: 4.8 m in the middle, but 1 of 20 throws ended on the wrong side and the largest miss was 36 m. Not good enough, so it was not built.
