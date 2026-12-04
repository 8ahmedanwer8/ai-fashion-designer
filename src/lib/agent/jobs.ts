/**
 * Background work started by a synchronous action (e.g. converting art to
 * embroidery threads, which has to decode and process the image). Actions
 * apply their instant part immediately and register the rest here; an AI turn
 * awaits `settleJobs()` before its self-check, so the result is in the render
 * the reviewer sees and inside the turn's single undo step.
 */
const pending = new Set<Promise<unknown>>();

export function trackJob<T>(job: Promise<T>): Promise<T> {
  pending.add(job);
  job.finally(() => pending.delete(job)).catch(() => {});
  return job;
}

export async function settleJobs(): Promise<void> {
  while (pending.size) await Promise.allSettled(Array.from(pending));
}
