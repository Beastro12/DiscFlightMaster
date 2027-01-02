import { type Found, type Job, work } from "./crew";
import type { Shot } from "./shots";
import ShotsWorker from "./shots.worker?worker&inline";

/** One worker for each processor but one, at most four. The picture needs the last one. */
const hands = (): number =>
  Math.min(4, Math.max(1, (typeof navigator === "undefined" ? 2 : navigator.hardwareConcurrency || 2) - 1));

/** Gives the jobs to workers, one after the other. Without workers: a few throws between two pictures. */
export function crew<J extends Job, F extends Found = Shot>(
  jobs: readonly J[],
  take: (job: J, found: F[]) => void,
  /** what is only known when the turn of a job comes */
  last: () => Partial<Job> = () => ({}),
): () => void {
  const queue = [...jobs];
  const stops: (() => void)[] = [];
  const here = () => {
    let timer = 0;
    const next = () => {
      const job = queue.shift();
      if (!job) return;
      const search = work({ ...job, ...last() });
      const step = () => {
        const { done, value } = search.next();
        if (done) take(job, value as F[]);
        timer = window.setTimeout(done ? next : step);
      };
      step();
    };
    timer = window.setTimeout(next);
    stops.push(() => clearTimeout(timer));
  };
  const beside = () => {
    const worker = new ShotsWorker();
    let job: J | undefined;
    const next = () => {
      job = queue.shift();
      if (job) worker.postMessage({ q: job.q, shot: job.shot, asIs: job.asIs, ...last() } satisfies Job);
      else worker.terminate();
    };
    worker.onmessage = ({ data }: MessageEvent<F[]>) => {
      const was = job!;
      next();
      take(was, data);
    };
    worker.onerror = () => {
      worker.terminate();
      if (job) queue.unshift(job);
      here();
    };
    stops.push(() => worker.terminate());
    next();
  };
  try {
    for (let i = Math.min(hands(), queue.length); i > 0; i--) beside();
  } catch {
    here();
  }
  return () => {
    queue.length = 0;
    for (const stop of stops) stop();
  };
}
