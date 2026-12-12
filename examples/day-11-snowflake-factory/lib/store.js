import { performance } from "node:perf_hooks";
import { Generator, fault } from "./generator.js";
export const WORKERS = [0, 1, 2];
export function validate(body) {
  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body) ||
    Object.keys(body).some((key) => !["worker", "count"].includes(key)) ||
    ![...WORKERS, "all"].includes(body.worker) ||
    ![1, 128].includes(body.count)
  )
    throw fault(
      "Choose worker 0, 1, 2 or all, and a batch of 1 or 128.",
      "INVALID_BATCH",
    );
  return body;
}
// Locks are local to this Harper database, NOT a multi-region consensus service.
// A durable high-water timestamp owns each whole millisecond bucket. No per-ID I/O.
export async function issueWorker(
  store,
  worker,
  count,
  clock = Date.now,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
) {
  const deadline = performance.now() + 250;
  for (;;) {
    const started = performance.now();
    const result = await store.transaction({}, async () => {
      const row = await store.Clock.lock(`v1:${worker}`, {
        timeout: 5000,
        scope: "node",
      });
      const now = clock();
      if (
        row.lastMs !== undefined &&
        row.lastMs !== null &&
        now <= row.lastMs
      ) {
        const gap = row.lastMs - now + 1;
        if (gap > 100)
          throw fault(
            "Clock is behind saved state. Generation is paused; try again when the clock recovers.",
            "CLOCK_BACKWARD",
            503,
          );
        return { waitMs: gap };
      }
      const generator = new Generator(worker);
      const generationStart = performance.now();
      const ids = Array.from({ length: count }, () => generator.next(now));
      const generationMs = performance.now() - generationStart;
      // Keep only twelve recent specimens per logical worker. High-water marks never expire.
      row.update({
        lastMs: now,
        recent: JSON.stringify(
          [...(row.recent ? JSON.parse(row.recent) : []), ...ids].slice(-12),
        ),
        count,
        generationMs,
        revision: (row.revision || 0) + 1,
      });
      await row.save();
      return { worker, ids, generationMs, timestamp: now };
    });
    if (!result.waitMs)
      return {
        ...result,
        persistenceMs: Math.max(
          0,
          performance.now() - started - result.generationMs,
        ),
      };
    if (performance.now() + result.waitMs > deadline)
      throw fault(
        "This worker is busy or waiting for its clock. Please try again.",
        "WORKER_BUSY",
        503,
      );
    await sleep(Math.max(1, result.waitMs));
  }
}
