# Second review: what the simulator can and cannot say

> **Since then:** the shared lift correction of 1.13, the Destroyer set on review texts and its limit by the Flick are gone. All drivers now share a lift and a drag set on six measured throws, each disc has its own level of turn and fade, and nine versions that show how sure an effect is ([DISCS.md](DISCS.md)). The findings on nose, launch and ranges still hold. Their metres were for the old Destroyer.

31 Dec 2026. An independent reviewer questioned every decision in the physics. Its question: does the simulator answer "I throw like this, which one thing should I work on, and what will it do to my shots?" Its main findings were then checked again with separate calculations.

Tags: VER checked at the source or by running it, INF calculated or concluded, UNV second-hand.

## Verdict
- **The mechanics hold.** A second full model, written from scratch, lands within 3 mm (reviewer).
- **The disc is not known well enough.** Its lift and stability allow quite different flights at 70 mph.
- **Moving one slider answers the wrong question.** A player who lowers the nose also adjusts launch and hyzer.

## What one change brings
39 discs, all within what the data allows: moment ±0.005, lift ±0.10, drag ±0.10, roll from spin ±0.003, damping ±35 % (one sigma each). "Alone" holds everything else still. "Re-tuned" lets launch and hyzer find the farthest throw that lands within 15 % of the line. Ranges are the middle 80 %. All INF.

**60 mph** (1,200 rpm, launch 8°, nose 0°, hyzer 8°, wobble 4°)

| Change | Alone | Re-tuned | Longer in |
|---|---|---|---|
| 2 mph more speed | 0 to +7 m | **+5 to +7 m** | 95 % of the discs |
| 100 rpm more spin | 0 to +2 m | **+1 to +2 m** | 100 % |
| Nose 2° lower | −12 to +7 m | **0 to +2 m** | 82 % |
| Wobble 2° less | 0 to +1 m | not known | 56 % |

**70 mph** (1,350 rpm, launch 9°, nose −1°, hyzer 10°, wobble 4°)

| Change | Alone | Re-tuned | Longer in |
|---|---|---|---|
| 2 mph more speed | −3 to +8 m | 0 to +7 m | 87 % |
| 100 rpm more spin | −1 to +4 m | 0 to +2 m | 95 % |
| Nose 2° lower | −21 to +9 m | not known | 64 % |
| Wobble 2° less | 0 to +1 m | not known | 74 % |

- Speed brings the most in 36 of 39 discs at 60 mph and in 33 of 39 at 70 mph.
- The best launch and hyzer are not known: 2 to 10° and −6 to 8° at 60 mph, wider at 70 mph.
- How hard each change is to learn is not in here. No source was found for that.

## Findings and what follows
| Finding | Checked again | Decision |
|---|---|---|
| Nose and launch act almost as one | Yes | Show changes "alone" and "re-tuned" |
| Most effects are smaller than the model's own error | Yes | Show ranges, and "not known" where the sign can flip |
| Lift ×1.13 is not pinned down by the three throws | In part: without it four of six known mismatches go away, 60 mph becomes 330 ft and two orders break | **Not removed yet.** The wind tunnel shows 4 to 31 % more lift than the table at 0 to 6°, and 14 to 33 % more drag. One number that mends four checks has misled this project before |
| The Destroyer breaks its own limit, the Flick | Yes, below 1° | Written down. The shift is not raised further |
| The Destroyer is more stable than a Firebird | Only against the uncorrected Firebird. With its correction the Firebird is the more stable one, yet both end equally far left at 60 mph with a measured release | New discs are not released yet |
| The moment table is coarse where drives fly | Yes: light smoothing moves 75 mph flat by 21 m, a 60 mph drive with a measured release by 1 m | No advice for flat throws above 65 mph |
| The published flight model turns the disc about twice too fast | Formula seen in the paper (its equation 11). The factor of 2.01 is the reviewer's | This engine is right. The paper's good match is no support for the moment table |
| Scatter from throw to throw is missing, about 14 m far and 10 m sideways | Not yet. The spreads are partly guessed | Add it, with the player's own spread |
| "10 % short" is not proven | Follows from the numbers | Called a hint everywhere |

## Not checked
The 2011 wind tunnel thesis was not in the reviewer's files. The quality of the project's own airflow calculations and the 3D view were left out.

## What would settle most of it
About ten throws of one Destroyer in calm air, every throw written down and not only the good ones, with release values and the landing point by laser.

# Third review: the whole project (1 Jan 2027)
Three reviewers side by side (code, functions, simulator), then five people with different eyes who read the reports and voted. INF unless tagged.

- **The engine is right.** A third engine, written from scratch, lands within 1 cm over 24 random throws.
- **The code is sound.** 2,222 random flights without an error. Its weakest point was saved data: two open tabs wiped each other's throws.
- **The disc numbers are the weak part,** mostly how much drivers turn and fade. They follow one source. Nobody has measured how close that source is to the field with hyzer and wind.
- **Trust it for:** which hand, which kind of shot, which way wind, nose, hyzer and slope push the disc.
- **Not yet for:** the exact release of a driver in wind, "9 of 10" as a real chance, choosing between two nearly equal discs.

**Decided:** the disc numbers stay frozen until somebody has thrown and measured, or another measured source arrives. Until then: repair what people run into, one player and one wind for the whole field, and a list of shots that says how to throw, how sure it is and where it misses.

**Repaired first**
| Found | Now |
|---|---|
| A shared link covered the settings of a phone and could not be closed | One line in a free corner, closable. Own throws are never touched by a link |
| Two tabs overwrote each other | Read again before every write, and a change shows in the other tab |
| The number at a landing moved down when two landed close, which reads as shorter | Moves sideways, with a thin line to its landing |
| "Trying throws" without end when neither hand was ticked | Says what to tick |
| "Thrown for this place" although no line gets there | Says so, and by how much |
| "With 2 to 3 m/s they would fit" about three measured throws | Wrong. They stay 9 to 16 % short |
| Nothing tested wind along a slope, or leaves | `tests/unit/wind-on-ground.test.ts`. Against a known answer: on a side slope the same throw, turned with the ground, feels the same air |
