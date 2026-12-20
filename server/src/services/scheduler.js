import { env } from "../config/env.js";
import { enqueue, reclaimStuckJobs } from "./jobService.js";
// "Which 15-minute slot are we in?" = floor(now / 15min). Same slot number for every
// server, so the dedupeKey is identical and only ONE job per slot can ever exist,
// even if you run three copies of this server.
const slot = (ms) => Math.floor(Date.now() / ms);
const MIN = 60_000;
export function startScheduler() {
  const tick = async () => {
    try {
      await enqueue("news_fetch", {}, { dedupeKey: `news:${slot(15 * MIN)}` });
      await enqueue("rollup", {}, { dedupeKey: `rollup:${slot(60 * MIN)}` });
      await enqueue(
        "bot_cycle",
        {},
        {
          dedupeKey: `bot:${slot(env.BOT_INTERVAL_MIN * MIN)}`,
          maxAttempts: 2,
        },
      );
      await reclaimStuckJobs();
    } catch (err) {
      console.error("[scheduler]", err.message);
    }
  };
  tick();
  const timer = setInterval(tick, MIN);
  return () => clearInterval(timer);
}
