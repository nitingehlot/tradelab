import { Job } from "../models/Job.js";
// Put a job on the queue.
// With dedupeKey: "insert only if no job with this key exists" (one atomic upsert).
// Returns true if a job was created, false if the slot was already taken.
export async function enqueue(
  type,
  payload = {},
  { runAt = new Date(), dedupeKey, maxAttempts = 3 } = {},
) {
  const doc = { type, payload, runAt, maxAttempts };
  if (dedupeKey) {
    const res = await Job.updateOne(
      { dedupeKey },
      { $setOnInsert: doc },
      { upsert: true },
    );
    return res.upsertedCount === 1;
  }
  await Job.create(doc);
  return true;
}
// Claim the oldest due job. findOneAndUpdate is atomic: it finds AND flips the
// status in one step, so two workers can never get the same job.
export function claimJob(workerId) {
  const now = new Date();
  return Job.findOneAndUpdate(
    { status: "queued", runAt: { $lte: now } },
    {
      $set: { status: "running", lockedAt: now, lockedBy: workerId },
      $inc: { attempts: 1 },
    },
    { sort: { runAt: 1 }, new: true },
  ).lean();
}
export async function completeJob(id) {
  await Job.updateOne(
    { _id: id },
    {
      $set: {
        status: "done",
        finishedAt: new Date(),
        lockedAt: null,
        lockedBy: null,
      },
    },
  );
}
// Failed: retry later with growing delay (30s, 60s, 120s...), or give up after maxAttempts.
export async function failJob(job, err) {
  const message = String(err?.message ?? err).slice(0, 500);
  const canRetry = job.attempts < job.maxAttempts;
  const set = canRetry
    ? {
        status: "queued",
        runAt: new Date(Date.now() + 2 ** job.attempts * 15_000),
        lockedAt: null,
        lockedBy: null,
        lastError: message,
      }
    : { status: "failed", finishedAt: new Date(), lastError: message };
  await Job.updateOne({ _id: job._id }, { $set: set });
}
// A worker that crashed mid-job leaves it 'running' forever. Put such jobs back.
export async function reclaimStuckJobs(olderThanMs = 5 * 60_000) {
  const res = await Job.updateMany(
    {
      status: "running",
      lockedAt: { $lt: new Date(Date.now() - olderThanMs) },
    },
    { $set: { status: "queued", lockedAt: null, lockedBy: null } },
  );
  return res.modifiedCount;
}
