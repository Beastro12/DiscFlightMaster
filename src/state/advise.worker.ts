import type { Disc } from "../physics";
import { advise, type Question } from "./advice";

/** Flies the few thousand throws of an answer beside the page, so that the picture keeps moving. */
addEventListener(
  "message",
  ({ data: { question, disc } }: MessageEvent<{ question: Question; disc: Disc }>) => {
    for (const answer of advise(question, disc)) if (answer) postMessage(answer);
  },
);
