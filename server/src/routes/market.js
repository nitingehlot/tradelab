import { Router } from "express";
import { z } from "zod";
import { validate } from "../middleware/validate.js";
import { Candle } from "../models/Candle.js";
import { NewsItem } from "../models/NewsItem.js";
import { snapshotForClients } from "../services/marketCache.js";
import { SYMBOLS, ASSETS } from "../config/env.js";

const router = Router(); // public: market data is not secret
router.get("/prices", (_req, res) =>
  res.json({ prices: snapshotForClients() }),
);
const candleSchema = z.object({
  symbol: z.string().refine((s) => SYMBOLS.includes(s), "Unknown symbol"),
  interval: z.enum(["1m", "1h"]).default("1m"),
  limit: z.coerce.number().int().min(1).max(500).default(120),
});
router.get("/candles", validate(candleSchema, "query"), async (req, res) => {
  const { symbol, interval, limit } = req.valid.query;
  // Uses the unique compound index: equality, equality, then sort.
  const rows = await Candle.find({ symbol, interval })
    .sort({ openTime: -1 })
    .limit(limit)
    .select("openTime o h l c v -_id")
    .lean();
  res.json({ symbol, interval, candles: rows.reverse() }); // oldest first for charts
});
const newsSchema = z.object({
  asset: z
    .string()
    .optional()
    .refine((a) => !a || ASSETS.includes(a), "Unknown asset"),
  limit: z.coerce.number().int().min(1).max(50).default(15),
});
router.get("/news", validate(newsSchema, "query"), async (req, res) => {
  const { asset, limit } = req.valid.query;
  const filter = asset ? { symbols: asset } : {};
  const items = await NewsItem.find(filter)
    .sort({ publishedAt: -1 })
    .limit(limit)
    .select("title source url publishedAt symbols sentiment -_id")
    .lean();
  res.json({ items });
});
export default router;
