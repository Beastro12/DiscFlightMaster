# DiscFlightMaster

An open-source disc golf flight simulator for the browser. Set the release, watch the disc turn and fade, compare up to five throws.

**Try it: https://beastro12.github.io/DiscFlightMaster/** On a phone, hold it sideways. Add it to the home screen to use it like an app.

The flight comes from aerodynamics (lift, drag and pitching moment against angle of attack), stepped through time. No turn or fade is drawn from flight numbers.

> **How accurate is it?** The disc is an *estimated* Destroyer: published Innova Wraith data, with its lift raised to fit three measured throws and its stability set from player reviews. It flies about 10 % shorter than four laser-measured Destroyer throws it was not fitted to. Those may have been good throws, so that is a hint, not a measured error. What the model can and cannot say is in [docs/REVIEW.md](docs/REVIEW.md). See [docs/PHYSICS.md](docs/PHYSICS.md) and the accuracy page in the app.

## What it does
- Speed, spin, launch, aim, nose, hyzer, wobble and release height; backhand or forehand, right or left hand
- Wind, elevation and temperature
- 3D fairway with photographed trees, grass and sky. Four views: behind the throw, from the tee, close to the disc, and free. Slow motion and scrubbing
- Aim with four arrows on the picture. Auto mode throws again after every change; switch it off to set up a throw first
- Top view, side view, and speed, spin and height over time
- Up to five throws side by side, saved in your browser, shared as a link
- Metric or imperial
- Import your own throws and compare them with distances you measured

No account, no server, no tracking.

## Keyboard
| Key | Action |
|---|---|
| Space | Play or pause |
| ← → | Move 0.1 s (with Shift: 1 s) |
| C | Next camera |
| 1-5 | Select a throw |
| Arrows, + and − | Move the free camera, when the 3D view has focus |

C and 1-5 can be switched off below the settings.

## Run it
Needs Node 22.

```bash
npm ci
npm run dev
```

`npm run check` runs types, lint, unit tests and the build. `npm run e2e` drives the built app in Chromium (first time: `npx playwright install chromium`).

## Add a disc
Add a JSON file in `src/data/discs/`, with a source for every number and the golf disc it comes from, and list it in `src/data/discs/index.ts`.

## Documents
[Plan](docs/PLAN.md) · [Physics](docs/PHYSICS.md) · [Data catalogue](docs/DATA_CATALOGUE.md) · [Third-party data](NOTICE.md)

## Licence
GPL-3.0. Not affiliated with any disc maker or measuring-device maker.
