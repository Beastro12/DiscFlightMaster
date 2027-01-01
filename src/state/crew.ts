import { findShots, finished, lookAgain, type Shot, type Situation } from "./shots";

/** What a worker is asked: search the shots of one disc, or look again at one shot, set anew or exactly as it was. */
export interface Job {
  q: Situation;
  shot?: Shot;
  asIs?: boolean;
}
export function* work({ q, shot, asIs }: Job): Generator<undefined, Shot[]> {
  if (!shot) return yield* findShots(q);
  return [asIs ? lookAgain(q, shot) : finished(q, shot)];
}
