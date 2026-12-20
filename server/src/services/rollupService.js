import { Candle } from "../models/Candle.js";
import { SYMBOLS } from "../config/env.js";
const HOUR = 3600 * 1000;
export const floorToHour = (ms) => Math.floor(ms / HOUR) * HOUR;
// Turn 1-minute candles into 1-hour candles INSIDE MongoDB (no data goes to Node):
// $match pick the minutes in the time range
// $sort oldest first, so $first = open and $last = close
// $group one group per hour -> open, high, low, close, volume, count
// $match keep only (almost) complete hours
// $project reshape into the candle document format
// $merge write into the candles collection; the unique index decides
// "insert new" or "replace existing", so re-running is harmless
export async function rollupHourly({ symbol, from, to }) {
  await Candle.aggregate([
    {
      $match: {
        symbol,
        interval: "1m",
        openTime: { $gte: new Date(from), $lt: new Date(to) },
      },
    },
    { $sort: { openTime: 1 } },
    {
      $group: {
        _id: { $dateTrunc: { date: "$openTime", unit: "hour" } },
        o: { $first: "$o" },
        h: { $max: "$h" },
        l: { $min: "$l" },
        c: { $last: "$c" },
        v: { $sum: "$v" },
        n: { $sum: 1 },
      },
    },
    { $match: { n: { $gte: 55 } } },
    {
      $project: {
        _id: 0,
        symbol: { $literal: symbol },
        interval: { $literal: "1h" },
        openTime: "$_id",
        o: 1,
        h: 1,
        l: 1,
        c: 1,
        v: 1,
      },
    },
    {
      $merge: {
        into: "candles",
        on: ["symbol", "interval", "openTime"],
        whenMatched: "replace",
        whenNotMatched: "insert",
      },
    },
  ]);
}
// Roll up the last 48 hours for every coin. Safe to run as often as you like.
export async function rollupAll(lookbackHours = 48) {
  const to = floorToHour(Date.now()); // never roll up the hour that is still in progress
  const from = to - lookbackHours * HOUR;
  for (const symbol of SYMBOLS) await rollupHourly({ symbol, from, to });
}
