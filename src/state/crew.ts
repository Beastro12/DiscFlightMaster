import { type Far, findFarthest } from "./far";
import { findShots, finished, lookAgain, type Shot, type Situation } from "./shots";

/**
 * What a worker is asked: search the shots of one disc, or look again at one shot, set anew or exactly as it was. Or the
 * farthest line of one disc, unless others have gone `beat` metres already.
 */
export interface Job {
  q: Situation;
  shot?: Shot;
  asIs?: boolean;
  beat?: number;
}
export type Found = Shot | Far;
export function* work({ q, shot, asIs, beat }: Job): Generator<undefined, Found[]> {
  if (beat !== undefined) {
    const far = yield* findFarthest(q, beat);
    return far ? [far] : [];
  }
  if (!shot) return yield* findShots(q);
  return [asIs ? lookAgain(q, shot) : finished(q, shot)];
}
