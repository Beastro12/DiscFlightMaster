# Helping

The simulator gets better from people who throw real discs.

## A flight looks wrong
Open an issue. What makes it useful:
- the link from the **Share link** button, so the throws can be thrown again
- what you expected, and how you know: your own throws, a video, a measurement
- disc, weight, how worn it is, and the wind

"My Destroyer fades 10 m more than this at 100 m" is a good report. Please do not paste distances from another simulator: they are calculated too, so they prove nothing here.

## Your own measured throws
The page "How accurate is it?" reads them from a file or from the keyboard and compares each one with the model. Ten throws of one disc make it your disc. They stay in your browser. If you want to give them to the project, save them to a file there and attach it to an issue. An issue is public: leave names out.

What is missing most: throws in wind, throws uphill and downhill, forehands, putters at full power, and how far a disc skips on different ground.

## Another disc
See "Add a disc" in [README.md](README.md). A disc is shown only when it passes both tests in [docs/DISCS.md](docs/DISCS.md).

## Code
- `npm ci`, then `npm run dev`
- Before a pull request: `npm run check`, `npm run model` and `npm run e2e`
- Every number needs a source or a calculation that was checked on a known answer. The rules are in [CLAUDE.md](CLAUDE.md), the reasons in [docs/CALCULATIONS.md](docs/CALCULATIONS.md)
- Only golf discs as source data. No data from services that do not allow it
