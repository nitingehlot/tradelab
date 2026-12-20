import { Router } from "express";
import { authRequired } from "../middleware/auth.js";
import { getPricesByAsset } from "../services/marketCache.js";
import {
  getBuyAndHoldReturns,
  getLeaderboard,
  getPortfolio,
} from "../services/portfolioService.js";

const router = Router();
router.get("/portfolio", authRequired, async (req, res) => {
  const portfolio = await getPortfolio(req.userId, getPricesByAsset(60_000));
  res.json({ portfolio });
});
router.get("/leaderboard", authRequired, async (_req, res) => {
  const prices = getPricesByAsset(60_000);
  const [rows, buyAndHold7d] = await Promise.all([
    getLeaderboard(prices),
    getBuyAndHoldReturns(prices, 7),
  ]);
  res.json({ leaderboard: rows, buyAndHold7d });
});
export default router;
