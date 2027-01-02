# DiscFlightMaster

An open-source disc golf simulator for the browser. Choose a disc, a throw and a place, change any part of it, and see what happens. Compare up to five throws.

**Try it: https://beastro12.github.io/DiscFlightMaster/** On a phone, hold it sideways. Add it to the home screen to use it like an app.

The flight comes from aerodynamics (lift, drag and pitching moment against angle of attack), stepped through time. No turn or fade is drawn from flight numbers.

> **How accurate is it?** Ten throws of golf discs have been measured well enough to test a simulator: three Wraiths by drone, three Terns on film, four Destroyers by laser. The lift and drag of every driver are set on six of them, and each of the six is predicted to 1 to 3 m along its path from the other five. With the wind as reported the three Wraiths land 8 to 14 % short. How far each disc turns and fades comes second-hand, from flat flights that [The Disc Lab](https://thedisclab.com) calculated from film. Midranges and putters get lift and drag from a wind tunnel; nobody has published a measured throw of one. The ground is as soft as turf was measured to be with golf balls, but nobody has measured a disc landing on it. The app shows a range beside every distance. See the accuracy page in the app and [docs/DISCS.md](docs/DISCS.md).

## What it does
- 28 discs, from putters to distance drivers, with search and your own bag on top. Set the weight and the wear of the one in your hand
- Speed, spin, launch, aim, nose, hyzer, wobble and release height; backhand or forehand, right or left hand
- Eighteen places to start from, or your own: slope ahead and to the side, raised tee, short or long grass, hard ground, snow or ice
- Wind, elevation and temperature
- "What should I work on?": farther, straighter or more even. One answer, or two when they are close, and a tap flies it next to your throw
- "Which shot should I throw?" Put a basket on the field and get up to five shots that reach it, side by side: backhand or forehand, hyzer, straight, turnover or flex, each with the disc from your bag that does it best. In words: which is best here, which are about equal, how to throw it, and where it misses. Turn the wind and all of them are worked out again
- "My farthest line" (Coach, Farthest): the five discs of your bag that go farthest here at full power, counted as the middle one of your throws, with the launch, hyzer and aim for each
- Your own backhand and forehand numbers, saved, and how much they vary from throw to throw. Until you enter them, the shots are for the throw on the field
- "Start with this throw": the app then opens with that disc and release, and takes its speed, spin, nose, wobble and height as your numbers. It is kept in this browser, and leaves it only in a link or a file that you make
- One place and one wind for all throws: turn the wind once and every throw meets it. A place for one throw alone is one tap away
- Put one hill or valley across the field
- Put real trees on the field, with a lane through them. The trees stop the disc, and the app tells where it hit one
- A mando: a post the disc has to pass on the side you choose. It tells by how much a throw passes or misses it, and the shots for a basket go round it
- "Throw it for this place": launch and hyzer that fly farthest with this slope and wind. With a basket, aim, launch and hyzer that land at it
- A bad wobble brings the rest of a bad release along, as in real throws, or comes alone
- 3D fairway with photographed trees, grass and sky. Ready views: Flight, Tee and Close. Your own: Stay, Look and Follow. Slow motion and scrubbing
- Look at a flight from behind, from the tee, from close by, from the side or from above, or press Fit to get every throw into the picture
- Point at a number under the field and see what it does: the same throw with this number lower and higher. Drag the number to change it. On a phone: hold it, then slide.
- Pull the landing to another spot, and the app finds the throw that lands there: with other angles, or with other aim and power. Or it says that nothing does, and how near you get
- Freeze the disc along its flight, to see it turn over and fade
- Put the camera anywhere: drag to turn, two fingers or the right mouse button to move, pinch or wheel to zoom, double tap to go there. Then it can Stay, Look after the disc or Follow it, and one place can be kept
- Every distance comes with a range: what the disc versions that fit the same filmed flights say about this throw
- Show the lines behind the disc, whole or not at all, thick or thin, and hide any throw
- Hide the path and the result until the disc has landed, with "Path before the throw" under Lines
- Aim with a thumb pad on the picture: sideways turns the throw, up and down changes the launch, a double tap aims straight. Nothing flies until you press Throw. Switch Auto on and every change flies at once
- Top view, side view, and speed, spin and height over time
- One throw on the field, the last five you threw, or all that you keep: one click
- Up to five throws side by side, saved in your browser, shared as a link
- Coach: which shot to throw, how far your discs go, what to work on, how to reach a spot, and your own numbers, in one place
- Metric or imperial
- Your own throws: type them into a table with one row for each, or import them, and compare them with the distances and times you measured. Ten measured throws of one disc make it "My Destroyer", or whichever disc it is
- Everything you entered goes into one file, and back, also on another phone

No account, no server, no tracking.

**Does a flight look wrong, or do you have measured throws?** See [CONTRIBUTING.md](CONTRIBUTING.md). Field experience is worth more here than the model.

## Keyboard
| Key | Action |
|---|---|
| Space | Play or pause |
| ← → | Move 0.1 s (with Shift: 1 s) |
| C | Next camera |
| F | Fit every shown throw in |
| L | Lines: off, behind the disc, whole |
| H | Hide everything but the field and the numbers, and back |
| 1-5 | Select a throw |
| Arrows, + and − | Turn and zoom your own camera, with Shift move it, when the 3D view has focus |

Letters and numbers can be switched off behind "⋯", under "Keys for the field".

## Run it
Needs Node 22.

```bash
npm ci
npm run dev
```

`npm run check` runs types, lint, unit tests and the build. `npm run model` compares the flights with what is known about real discs. `npm run e2e` drives the built app in Chromium (first time: `npx playwright install chromium`).

## Add a disc
Add a row to `BAG` in `scripts/build_discs.py` and run it. `scripts/standard.ts` then sets lift, drag, turn and fade on flights of that disc, and `scripts/bag.ts` says whether a second source agrees. See [docs/DISCS.md](docs/DISCS.md).

The flights behind the settings belong to others and are not in this repository, so `standard.ts` stops without them. What you can do without: [send measured throws](CONTRIBUTING.md) of your disc, or type ten of them into the app, which makes it a disc of your own. The Python scripts need numpy.

## Documents
[Plan](docs/PLAN.md) · [Physics](docs/PHYSICS.md) · [Discs](docs/DISCS.md) · [Data catalogue](docs/DATA_CATALOGUE.md) · [Third-party data](NOTICE.md)

## Licence
GPL-3.0. Not affiliated with any disc maker or measuring-device maker.
