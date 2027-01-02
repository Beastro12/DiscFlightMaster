# How to work on this project

Disc golf flight simulator. Physics in `src/physics` (pure, no UI imports), data in `src/data`, views in `src/render2d`, `src/render3d`, `src/ui`. Read `docs/CALCULATIONS.md` before touching anything that affects a flight.

## The goal (P)
1. **First:** a disc golf simulator where you can change the disc, the throw, the surroundings and the terrain, and see what happens if x is applied in y conditions. Get that right.
2. **Then:** a player sees "I throw like this. If I work on one thing, which one, and what will it do to my shots?"

Shots are realistic and accurate in both. Everything is judged by that.
- Work already done is no reason to keep something. Ask of each part: would we build it this way today?
- Stop refining when the next step no longer changes what the player sees or decides.

## Reporting to the owner (P)
- **Send few messages. While working, write nothing between steps,** unless a decision from the owner is needed or something is blocked.
- **When a topic is finished, one message** with: the answer first, why, what it changes for the owner, what is still open.
- Several finished topics go into one message, each under its own heading.
- Enough context that it can be understood without scrolling back.
- Name what was missed or taken out without being asked: silence counts as hiding it.
- Before something is handed over: a short QA block. CHECKED: which stated wishes were verified. ASSUMED: what was not said. DIVERGED: where the work leaves these rules, and why.
- Plan first for every larger step, and wait for the go-ahead. Ask with a question card, not in running text.
- Every third turn one short line that reminds the owner to look at their usage.

## How to write (P)
The owner asked for this after the timeline page was rewritten in the manner of Orwell. It holds for every message, plan, question, page and document the owner reads.
- Use the short word, and the everyday one. Explain a technical word in the same sentence, or do without it.
- One thought to a sentence. Cut every word that can go.
- Say who did it: "I blamed other work", not "other work was blamed". Own a mistake in the first person.
- Write whole sentences, not notes: "The next remark overtook them", not "Overtaken by next remark".
- Be concrete. Give the number, the disc, the place: "The backhand lands 32 m shorter", not "performance drops in wind".
- No stock phrases, no worn pictures, no praise of the work.
- Plain does not mean vague. Keep every fact, doubt and limit, and say what is not known.
- Leave the owner's own words as they were written.
- Before sending, read it once as somebody who was not there. Rewrite what they would have to read twice.

## Before starting on any subject
1. **Research it.** What do players, makers and studies already know? What values are normal, good, bad, impossible?
2. **Write down what the result should look like** before calculating: sign, size, and what happens at the extremes.
3. **Say what would prove it wrong.** Then look for that first.

## Every number
- Measured, else calculated with a method checked on a known answer, else openly unknown with its effect on the flight. Never picked because it looks right. What may do what: "What counts as a source" in `docs/DISCS.md`.
- Zero is also a value. "Left out" needs a size estimate before it counts as harmless.
- One target cannot fix several unknowns. Check a tuning at 45, 60 and 70+ mph, with wind, spin and nose changes, not at one point.
- Only golf discs in the source data. A Frisbee, an Ultimate disc or a ball may test the engine, never set or support a number of a golf disc. Name the disc behind every number (`on` in `src/data/discs`).
- Another golf disc may stand in only where it gives something this disc has no data for. No gain, no wider net.
- Tag claims: VER checked at the source, INF calculated or concluded, UNV second-hand, P project owner.

## Before showing anything
- Run `npm run model`: the model against known disc behaviour, every disc against a second source, every variable, the places and the advice. A mismatch is reported first, not buried.
- Ask: would a player who has thrown 10,000 discs laugh at this? Check slider ranges, defaults, words and pictures with that eye.
- Design in rounds: the idea in one sentence, a sketch, what is wrong with it in writing, the next round. Judge it at the size and place where it is seen. Never show the first thing that works (P).
- The place where it is seen (P): an iPhone 17 Pro Max held sideways, in a browser with its own bar and the camera island at one side. That leaves about 956 × 369.
- Look at the real thing: watch the animation as a user does, not only still frames or passing tests.
- Passing tests show that the code does what was written, not that it is right.

## When the owner corrects something
- The remark is one case of a wider fault. Name the fault, search everywhere for the same one, fix all of them, add a check.
- Measured data decides. Experience, the owner's included, says where to look: it raises a question, and never sets a number or passes a check (P: "My notes are not source of truth"). If it disagrees with the model, find out why.

## Mechanics
- `npm run check` and `npm run e2e` must pass **before** a push; chain them so that a failure stops the push.
- Order of work: settle the flight variables first, then the animation.
- Do not use the TechDisc service, its data or its simulator. See `docs/PLAN.md`.
- Commits and docs are public: no personal details.

## Mistakes already made here
| Mistake | Lesson |
|---|---|
| Wobble slider to 25° when 10° is already terrible | Look up realistic ranges first |
| Disc tuned to one distance, turned over at 70 mph | Check known behaviour over the whole range |
| Spin side forces set to 0 and called small | Estimate the effect on the landing, not the size of the number |
| Damping guessed, then guessed again | Calculate, and check the method on a known answer |
| Disc drawn like a flat token on a rail | Judge the motion, not the feature list |
| Pushed with a failing test | Let the check gate the push |
| Cameras worked out on paper, while every good game flies from behind the thrower | Put pictures of the best examples next to ours first |
| Clock said to hold on slow devices, then froze on one that needed over a second per picture | Try a claim at its worst case before making it |
| Grass shook under a moving camera: it was one rectangle of 3 km, and the graphics chip rounds places on it to 7 cm. Judged on a sheet of still frames, so not seen | Measure how far things move between two pictures that follow each other |
| One number mended four of five checks at once. The measurement had the other sign, and the throws kept out of the tuning got worse | A good fit is a clue, not a cause. Write down what would prove it wrong, and keep some measured throws out |
| "Spin hardly changes lift and drag" taken over from the driver study, which had it from Frisbees. An explanation for the wobble struck out because of a Frisbee | Follow a claim to the disc it was measured on, also when it only rules something out |
| Flight looked like slow motion with a correct clock: disc drawn up to 9 times too big, camera 10 m up, empty field | Measure what the eye sees, see "How fast it looks" in `docs/PLAN.md`. Never speed up the clock |
| Camera kept low to look fast, so it flew under the disc for 85 % of the flight | When one goal of the picture is tuned, check the others: is the disc seen as a player wants to see it? |
| A new input (aim) sent discs through trees that no throw had reached before | A new range for an input means checking everything that assumed the old one |
| The same new input broke the fit script, which then printed only NaN. `scripts/` was not in the type check. It is now | Every folder with code belongs in the checks. After a new input, run every script once |
| Discs judged on perfectly flat throws, which hardly anyone makes, and each on its own | Judge at measured releases, and put the discs next to each other |
| "Nose 2° lower brings 5 m", with launch and hyzer held still. Re-tuned it brings 0 to 2 m | Say what a change brings when the player adjusts the rest, and as a range over the discs the data allows |
| One table (Wraith) used as the truth for every driver, and one shared correction for all discs. Then flights somebody had calculated from film became "the standard", and they missed the measured throws by up to 10 m | Ask of every standard if it was measured or calculated. Measured throws first, also when there are only ten |
| "A flat Destroyer at 70 mph fades back" used as a check, from review texts. The filmed discs of The Disc Lab turn over there too | Ask who measured a yardstick before calling the model wrong |
| A limit taken from another disc (Flick), checked at one angle only | A limit has to hold over the whole range that is flown |
| "Roll from spin is not the cause", written after one of four calculations, at the angle where it is smallest | Wait for the whole range before writing a verdict |
| A disc that rolled to a stop on its edge stood there for ever. Found by a test over many throws, not by the drive I looked at | Fly a wide mix of throws after every change to the ground |
| "Thrown for it, a tail wind is longer" written down as a yardstick without a source. The model disagreed, and it was the yardstick that was wrong | A yardstick needs a source as much as a number does |
| Tail wind judged only by the longest throw, which stays low. It hid that a drive of normal height does gain, as the owner says | Compare as a player would throw it, at several heights, not only at the optimum |
| The cross-check script had not run since the settings moved, and nobody saw it, because no check started it | A script that proves something belongs in the checks |
| The docs promised a range where the disc versions disagree. The app showed one number | Look a promise up on the screen, not in the file |
| Sizes of the phone layout checked at the bare screen, never with a browser bar and the camera island. The field got 27 % of the owner's screen | Measure at the size that is left where it is used |
| Two parts of the app shared one style name, and the accuracy page could not scroll any more | A name for one screen has to say which screen, and every page gets opened after a change of styles |
| "Keep pushing" read as a git push, and unfinished work went up | A word with two meanings gets the reading that changes the least, or a question |
| A range beside a number did not hold that number: 89 m next to "90 to 103", because only the drawn flight met a tree | Two numbers on one screen have to agree. Check them together, also at the edges |
| New lines of words made the card over the field grow until it covered the buttons | After every new line of text: look at the longest case, at every size of screen |
| Follow pressed after a throw, the usual moment, put the camera 130 m behind the tee. Tested only from a place near the disc | Try a button in every state it can be pressed in: before, during and after a throw |
| A browser test ran out of time twice. First blamed on my other work, it was a new test beside it that checked a million places one by one | Failed twice is not chance. Time it in the old and the new version before running it again |
| The cost of a bad wobble searched for in the wobble. It was in the owner's own drives: a bad wobble comes with less speed and the nose up | Ask what else changes with an input in real throws |
| While a suggestion flew, the settings and the list showed it as the player's own throw, and one click into the name renamed that throw | What is only tried out never shows up where something is kept or changed |
| Publishing failed again on a slow machine at GitHub. The first repair gave tests their own clock, and did not ask why a picture took a second: the phone tests drew six dots for every one they needed | After a repair, ask what made it slow in the first place. Measure the margin, not only the pass |
| Discs kept to those with their own airflow table, for weeks, without testing if that is needed. It is not | Write down all routes and test them before choosing one. Keep asking if the first choice still holds |
| "16 of 16 discs pass" read as proof. It showed that we can match one source. At full power that source had a putter 40 m farther than the wind tunnel and the owner | A fit says nothing about the source. Ask a second one |
| The finder aimed the landing at the basket, and the disc slid 23 m past | Aim at what the player wants in the end: where the disc lies |
| Four yardsticks broke when very understable discs joined the list. They were measured at the landing, where a disc that has turned over cannot go further right | Measure an effect where it can still show, and over every disc |
| A button that keeps a shot worked in the unit tests. In the app the list put its shots back over the kept throw at once | After a button that ends something, look at what is still running beside it |
| Wear built in with the wrong sign, seen only because the expectation was written down first | Every new input gets its line in `scripts/variables.ts` before it gets a slider |
| The list of shots said 90 of 100, and 96 with an obstacle in the way. The quick search had missed the better line, and every check had passed | Ask what cannot be: an extra limit never makes the best answer better. Measure a shortcut against the slow, complete way |
| The mando made every link unreadable that had been shared before it. The unit tests read only links of older kinds and of today | Keep one real link of each kind in the tests, and add the newest before a new input goes in |
| Every change threw the disc at once, and that was written down as the setting of everybody. The owner wants to set things up first | What starts by itself is off until somebody asks for it. A default is never saved as a choice |
| The accuracy page said three measured throws fit a weaker wind. Checked with a wind that the code never used | Before a check counts, see that the thing varied really changes the result |
| Two tabs wiped each other's throws, found by a reviewer, not by a test | Ask of everything that is saved: what if it is open twice? |
| Gaps in what was measured were filled with the best value: an empty wobble counted as 0, which no throw has | Not known is its own value. It is shown as such and flown with an ordinary one |
| A line of words moved to another corner and became white on white. Every browser test passed | After moving something, look at a picture of it, and tap it. There the same line had lost its taps as well |
| Speeds of the body looked right and the shoulders turned 114° against the hips. Seen only when every number of the study was put next to the figure | Compare with all that was measured, not only with what was easy to check |
| A camera moved back to show the thrower, and the disc got smaller on a phone than it had ever been | When something new comes into the picture, measure what was there before once more |
| A closed panel came back open when the page was closed right after the click: it was saved with the next picture, not with the click | Save at the moment of the change, and test it by reloading at once |
| Two buttons were both called "Throw": one throws, one opens the settings. Seen by the tests, and a screen reader would have read the same word twice | Every button gets a name that no other button has |
| A browser test missed the number it pointed at, now and then. Not chance: the bar made room for a range that arrives seconds later, and every number slid up to 50 px | What fills in later gets its room from the start. A test that misses sometimes has found something |
| Publishing failed twice on one click that had its own limit of 3 s, in a test that had passed for weeks. A click waits for two or three pictures, and there one takes a second | A test with a limit of its own gets the margin of the slowest machine, not of this one |
| The discs along the line came out black: an edge drawn as a larger copy of a hollow shape shows its inside | Look at the first picture of every new shape from above, from below and from the side |
| The search for a pulled landing hit every spot, and for one disc it asked for 18 km/h more to win the last 75 cm. "Lands within 1 m" had passed for all 672 | Check the answer as well as the hit: would a player do that for this? |
| The kinds of line were translated for the graphics chip again at every step of every slider, for weeks: the last line of its kind was thrown away before the new one was drawn. Seen only when the time of a picture was measured next to the old way | Measure what a picture costs while something changes, not only while it stands still |
| The landing was pulled and the line followed well, then became another kind of shot at the moment of letting go. All numbers were right and all tests passed. A film showed it | What is seen while the hand moves is what has to be there when it lets go. Film a movement to its end |
| The picture was blurry on the owner's phone for weeks whenever something moved. The judge of speed took the time a finger rested for a slow picture, went down to a fifth of the sharpness and never came back. Its tests only asked if slow devices are helped | Test a guard on those it must leave alone. What steps down has to be able to step up |
| The fir twigs were solid green paddles for days: the scans came without the masks that cut out the needles, and the trees were only judged small and far away | Look at a new picture at full size and close up before it goes into the field |
| Brown stripes ran over the grass beside the wood, because the map of the shade ends there. I had looked from five cameras behind the disc, and a failing test about something else showed it from above | After a change to the field, look from every camera in the menu, and upright as well |
| The finer field passed every test here, and publishing stopped at GitHub on one that ran out of time. A processor now needs twice as long for a picture, and twelve more tests stood at 72 to 84 of their 90 seconds. I had only asked if they pass | After the picture gets dearer, read how long the slowest tests take at GitHub, and give them room before the release |
| To give the tests room I drew fewer dots, measured one start of the page, and sent it off. At GitHub they were as slow as before: the 76,000 blades of grass cost the same at any number of dots | Measure a repair on the thing that failed, under the conditions where it failed. Here: all tests, on two cores |
| The Firebird flew shorter than the Buzzz on a throw with hyzer, for days. All checks were flat throws, because the source only had flat ones | Check where the source is silent: with hyzer, flat and with anhyzer, and the discs next to each other |
| The same source was dropped for putters, because it disagreed with the wind tunnel, and kept for drivers | A source that fails once is doubted everywhere |
| What the owner feels passed and failed my checks, and set how much leaves slow a disc | An opinion gets its own list, "look", which cannot pass or fail |
| The documents gave another rolling number than the code | Numbers of the engine stand in one document only, and the others point to it |
| Landing of a disc that had dived used as a yardstick, three times over | Measure on the way, 40 m out, when a disc may turn over |
| The new soft ground let a rolling disc creep for ever. Found by the mixed throws again, not by my five | A brake that fades with speed never stops anything. Look at the last second of a movement too |
| "Spin moves the curve, hardly the distance" stood in the app for a day after the new discs had made it wrong: 52 m between 750 and 1500 rpm on a flat throw at 100 km/h | After a change to the engine, read every sentence of the app that says what a throw does |
