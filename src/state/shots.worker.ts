import { type Job, work } from "./crew";

/** Flies the throws behind the list of shots beside the page, so that the picture keeps moving. */
addEventListener("message", ({ data }: MessageEvent<Job>) => {
  const search = work(data);
  let step = search.next();
  while (!step.done) step = search.next();
  postMessage(step.value);
});
