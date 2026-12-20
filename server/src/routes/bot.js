import { Router } from "express";
import { z } from "zod";
import { authRequired } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { BotDecision, BotSignal } from "../models/Bot.js";
const router = Router();
router.use(authRequired);
const pageSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  before: z.string().optional(),
});
// The decision log: what the bot did for ME, and why.
router.get("/decisions", validate(pageSchema, "query"), async (req, res) => {
  const { limit, before } = req.valid.query;
  const filter = {
    userId: req.userId,
    ...(before ? { _id: { $lt: before } } : {}),
  };
  const rows = await BotDecision.find(filter)
    .sort({ _id: -1 })
    .limit(limit)
    .lean();
  res.json({
    decisions: rows,
    nextBefore: rows.length === limit ? rows[rows.length - 1]._id : null,
  });
});
// What the model last said for everyone (without the raw prompt data).
router.get("/signal/latest", async (_req, res) => {
  const signal = await BotSignal.findOne()
    .sort({ _id: -1 })
    .select("provider model valid error decisions createdAt")
    .lean();
  res.json({ signal });
});
export default router;
