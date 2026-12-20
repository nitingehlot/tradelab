import mongoose from "mongoose";
import { Wallet } from "../models/Wallet.js";
import { Order } from "../models/Order.js";
import { LedgerEntry } from "../models/LedgerEntry.js";
import { baseAsset } from "../config/env.js";
import { costCents } from "../lib/money.js";
import { Errors, AppError } from "../lib/errors.js";

// The SAFE trade. Three protections, each fixing a real bug (see raceDemo.js):
// 1. Conditional atomic update -> two parallel trades cannot overspend
// 2. Transaction -> wallet, order and ledger change together or not at all
// 3. Idempotency key -> a retried request cannot trade twice

export async function executeTrade({
  userId,
  symbol,
  side,
  qtyUnits,
  priceCents,
  idempotencyKey,
  source = "manual",
  decisionId = null,
}) {
  if (!["BUY", "SELL"].includes(side))
    throw Errors.badRequest("side must be BUY or SELL");
  if (!Number.isInteger(qtyUnits) || qtyUnits <= 0)
    throw Errors.badRequest("Invalid quantity");
  if (!Number.isInteger(priceCents) || priceCents <= 0)
    throw Errors.badRequest("Invalid price");
  const asset = baseAsset(symbol);
  const total = costCents(qtyUnits, priceCents);
  if (total < 1) throw Errors.badRequest("Trade too small");
  const session = await mongoose.startSession();
  try {
    let order = null;
    let replayed = false;
    // withTransaction retries the whole callback automatically on transient errors
    // (for example a write conflict with another transaction), so keep it free of side effects.
    await session.withTransaction(async () => {
      replayed = false;
      // (3) Have we already processed this exact request?
      const existing = await Order.findOne({ userId, idempotencyKey }).session(
        session,
      );
      if (existing) {
        order = existing;
        replayed = true;
        return;
      }
      // (1) The check ("enough money?") lives INSIDE the update filter, so check and
      // change are one atomic step. If the filter does not match, nothing changes.
      const filter =
        side === "BUY"
          ? { userId, cashCents: { $gte: total } }
          : { userId, [`holdings.${asset}`]: { $gte: qtyUnits } };
      const update =
        side === "BUY"
          ? { $inc: { cashCents: -total, [`holdings.${asset}`]: qtyUnits } }
          : { $inc: { cashCents: total, [`holdings.${asset}`]: -qtyUnits } };
      const wallet = await Wallet.findOneAndUpdate(filter, update, {
        new: true,
        session,
      });
      if (!wallet)
        throw side === "BUY"
          ? Errors.insufficientFunds()
          : Errors.insufficientHoldings();
      // (2) Order + two ledger rows, in the same transaction as the wallet change.
      [order] = await Order.create(
        [
          {
            userId,
            symbol,
            side,
            qtyUnits,
            priceCents,
            totalCents: total,
            source,
            decisionId,
            idempotencyKey,
          },
        ],
        { session },
      );
      const sign = side === "BUY" ? 1 : -1;
      await LedgerEntry.create(
        [
          {
            userId,
            kind: side,
            asset: "USD",
            amount: -sign * total,
            orderId: order._id,
          },
          {
            userId,
            kind: side,
            asset,
            amount: sign * qtyUnits,
            orderId: order._id,
          },
        ],
        { session, ordered: true },
      );
    });
    const wallet = await Wallet.findOne({ userId }).lean();
    return {
      order: order.toObject ? order.toObject() : order,
      wallet,
      replayed,
    };
  } catch (err) {
    // Same key arrived twice at the same instant: the unique index rejected one of them.
    if (err.code === 11000) {
      const existing = await Order.findOne({ userId, idempotencyKey }).lean();
      if (existing) {
        const wallet = await Wallet.findOne({ userId }).lean();
        return { order: existing, wallet, replayed: true };
      }
    }
    if (err instanceof AppError) throw err;
    throw err;
  } finally {
    await session.endSession();
  }
}
