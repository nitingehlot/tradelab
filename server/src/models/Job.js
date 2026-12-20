import mongoose from "mongoose";
// A job queue built on one MongoDB collection.
const jobSchema = new mongoose.Schema(
  {
    type: { type: String, required: true }, // 'bot_cycle', 'bot_apply', 'news_fetch', 'rollup'
    payload: { type: mongoose.Schema.Types.Mixed, default: {} },
    status: {
      type: String,
      enum: ["queued", "running", "done", "failed"],
      default: "queued",
    },
    runAt: { type: Date, default: Date.now },
    lockedAt: { type: Date, default: null },
    lockedBy: { type: String, default: null },
    attempts: { type: Number, default: 0 },
    maxAttempts: { type: Number, default: 3 },
    lastError: { type: String, default: "" },
    dedupeKey: { type: String, default: undefined }, // e.g. 'bot:2026-10-12T10:15' - one job per time slot
    finishedAt: { type: Date, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
// Workers ask: "oldest queued job whose runAt has passed".
jobSchema.index({ status: 1, runAt: 1 });
// Unique + sparse: jobs WITHOUT a dedupeKey are not indexed (so they never clash),
// jobs WITH one can exist only once. Two servers trying to schedule the same
// time slot cannot both succeed. The database acts as the lock.
jobSchema.index({ dedupeKey: 1 }, { unique: true, sparse: true });
// Clean up finished jobs after 7 days.
jobSchema.index(
  { finishedAt: 1 },
  {
    expireAfterSeconds: 60 * 60 * 24 * 7,
    partialFilterExpression: { finishedAt: { $type: "date" } },
  },
);
export const Job = mongoose.model("Job", jobSchema);
