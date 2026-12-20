import os from "node:os";
import { sleep } from "./binanceClient.js";
import { claimJob, completeJob, failJob } from "./jobService.js";
// handlers = { jobType: async (payload, job) => {...} }
// Loop forever: claim a job, run it, mark it done or failed, repeat.
export function startWorker(handlers, { pollMs = 2000 } = {}) {
  const workerId = `${os.hostname()}:${process.pid}`;
  let stopped = false;
  (async function loop() {
    while (!stopped) {
      try {
        const job = await claimJob(workerId);
        if (!job) {
          await sleep(pollMs);
          continue;
        }
        const handler = handlers[job.type];
        if (!handler) {
          await failJob(
            { ...job, attempts: job.maxAttempts },
            new Error(`No handler for ${job.type}`),
          );
          continue;
        }
        try {
          await handler(job.payload, job);
          await completeJob(job._id);
        } catch (err) {
          console.error(
            `[worker] ${job.type} failed (attempt ${job.attempts}):`,
            err.message,
          );
          await failJob(job, err);
        }
      } catch (err) {
        // database hiccup: wait, then keep going
        console.error("[worker] loop error:", err.message);
        await sleep(5000);
      }
    }
  })();
  return () => {
    stopped = true;
  };
}
