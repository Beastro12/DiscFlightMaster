import { answerer, type PullJob } from "./pull";

/** Looks for the throw behind a pulled landing beside the page, so that the picture keeps moving. */
const answer = answerer((found) => postMessage(found), 12);
addEventListener("message", ({ data }: MessageEvent<PullJob>) => answer(data));
