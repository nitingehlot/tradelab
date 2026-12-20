// Usage: npm run explain
// Shows how MongoDB executes queries, with and without an index.
import { connectDb, disconnectDb } from "../config/db.js";
import { Candle } from "../models/Candle.js";
// Walk the plan tree and collect stage names, e.g. ['LIMIT', 'FETCH', 'IXSCAN']
function stages(plan, out = []) {
  if (!plan) return out;
  out.push(plan.stage);
  if (plan.inputStage) stages(plan.inputStage, out);
  (plan.inputStages || []).forEach((s) => stages(s, out));
  return out;
}
function show(label, explain) {
  const s = explain.executionStats;
  console.log(`\n--- ${label}`);
  console.log(
    ` plan stages : ${stages(explain.queryPlanner.winningPlan).join(" > ")}`,
  );
  console.log(` documents returned : ${s.nReturned}`);
  console.log(` index keys examined: ${s.totalKeysExamined}`);
  console.log(` documents examined : ${s.totalDocsExamined}`);
  console.log(` time (ms) : ${s.executionTimeMillis}`);
}
await connectDb();
const total = await Candle.estimatedDocumentCount();
console.log(`candles collection has about ${total} documents`);
const from = new Date(Date.now() - 6 * 3600 * 1000);
const q = () =>
  Candle.find({ symbol: "BTCUSDT", interval: "1m", openTime: { $gte: from } });
// 1. The normal query: MongoDB picks the compound index.
show(
  "A. normal query (index available)",
  await q().sort({ openTime: 1 }).explain("executionStats"),
);
// 2. Same query, but we FORBID indexes with hint({ $natural: 1 }) = scan the whole collection.
show(
  "B. same query, forced collection scan",
  await q()
    .sort({ openTime: 1 })
    .hint({ $natural: 1 })
    .explain("executionStats"),
);
// 3. Sorting by a field with no index: MongoDB must load and sort in memory.
show(
  "C. sort by close price (no index for that sort)",
  await Candle.find({ symbol: "BTCUSDT", interval: "1m" })
    .sort({ c: -1 })
    .limit(10)
    .explain("executionStats"),
);
console.log(
  '\nHow to read this: compare "documents examined" with "documents returned".',
);
console.log("A good query examines about as many documents as it returns.");
await disconnectDb();
