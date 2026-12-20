// Usage: npm run bot:once
// Runs ONE bot cycle right now (no waiting for the 15-minute schedule) and prints the result.
// Needs some candles in the database first: npm run backfill -- 2
import { connectDb, disconnectDb } from "../config/db.js";
import { runBotCycle, applySignalToUser } from "../services/botService.js";
import { BotSignal } from "../models/Bot.js";
import { Job } from "../models/Job.js";
await connectDb();
const result = await runBotCycle();
console.log("Cycle result:", result);
const signal = await BotSignal.findById(result.signalId).lean();
console.log("\nSnapshot the model saw:");
console.dir(signal.snapshot, { depth: 4 });
console.log("\nRaw model output:\n", signal.rawOutput);
console.log("\nValidated decisions:");
console.table(signal.decisions);
// Run the per-user jobs inline so you can see the effect without starting the worker.
const jobs = await Job.find({
  type: "bot_apply",
  "payload.signalId": result.signalId,
}).lean();
for (const job of jobs) {
  console.log(
    "Applying to user",
    job.payload.userId,
    await applySignalToUser(job.payload),
  );
}
await disconnectDb();
