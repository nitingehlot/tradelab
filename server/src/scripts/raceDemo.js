// Usage: npm run race
// Breaks the naive trade on purpose, then shows the safe one surviving the same attacks.
import { connectDb, disconnectDb } from "../config/db.js";
import { LedgerEntry } from "../models/LedgerEntry.js";
import { Order } from "../models/Order.js";
import { User } from "../models/User.js";
import { Wallet } from "../models/Wallet.js";
import { reconcileUser } from "../services/reconcileService.js";
import { executeTrade } from "../services/tradeService.js";
import { naiveTrade } from "../services/tradeService.naive.js";
import { createUserWithWallet, deposit } from "../services/walletService.js";

const PRICE = 6_500_000; // $65,000.00 per BTC, in cents
const ONE_TENTH_BTC = 10_000_000; // 0.1 BTC in 1e-8 units = $6,500
let counter = 0;
async function freshUser(label) {
  const user = await createUserWithWallet({
    email: `${label}-${Date.now()}-${counter++}@race.test`,
    name: label,
    passwordHash: "x",
  });
  await deposit({
    userId: user._id,
    cents: 10_000_00,
    idempotencyKey: `seed-${user._id}`,
  }); // $10,000
  return user;
}
async function attack(tradeFn, label) {
  console.log(`\n=== ${label} ===`);
  const user = await freshUser(label);
  // ATTACK 1: 10 parallel buys of $6,500 each with only $10,000 in the wallet.
  // At most ONE can succeed legitimately.
  const results = await Promise.allSettled(
    Array.from({ length: 10 }, (_, i) =>
      tradeFn({
        userId: user._id,
        symbol: "BTCUSDT",
        side: "BUY",
        qtyUnits: ONE_TENTH_BTC,
        priceCents: PRICE,
        idempotencyKey: `race-${user._id}-${i}`,
      }),
    ),
  );
  const ok = results.filter((r) => r.status === "fulfilled").length;
  const wallet = await Wallet.findOne({ userId: user._id }).lean();
  console.log(
    `Attack 1 (parallel buys): ${ok}/10 succeeded. Cash left: $${(wallet.cashCents / 100).toFixed(2)}`,
  );
  console.log(
    wallet.cashCents < 0
      ? " -> NEGATIVE BALANCE. Money was created from nothing."
      : " -> balance is fine.",
  );
  // ATTACK 2: an order that fails halfway (invalid "source" value makes the Order insert fail
  // AFTER the wallet update). Does the wallet still change?
  const user2 = await freshUser(`${label}-partial`);
  const before = await Wallet.findOne({ userId: user2._id }).lean();
  await tradeFn({
    userId: user2._id,
    symbol: "BTCUSDT",
    side: "BUY",
    qtyUnits: 1_000_000,
    priceCents: PRICE,
    idempotencyKey: `partial-${user2._id}`,
    source: "bogus",
  }).catch((e) =>
    console.log(
      `Attack 2 (failure halfway): trade threw "${e.message.slice(0, 60)}..."`,
    ),
  );
  const after = await Wallet.findOne({ userId: user2._id }).lean();
  console.log(
    ` cash before $${(before.cashCents / 100).toFixed(2)}, after $${(
      after.cashCents / 100
    ).toFixed(2)}`,
  );
  const problems = [
    ...(await reconcileUser(user._id)),
    ...(await reconcileUser(user2._id)),
  ];
  console.log(
    problems.length === 0
      ? "Reconcile: wallet and ledger match."
      : `Reconcile: ${problems.length} MISMATCH(ES):`,
  );
  if (problems.length) console.table(problems);
  return [user._id, user2._id];
}
await connectDb();
const ids = [];
ids.push(...(await attack(naiveTrade, "naive")));
ids.push(...(await attack(executeTrade, "safe")));
// clean up demo data
await Promise.all([
  User.deleteMany({ _id: { $in: ids } }),
  Wallet.deleteMany({ userId: { $in: ids } }),
  Order.deleteMany({ userId: { $in: ids } }),
  LedgerEntry.deleteMany({ userId: { $in: ids } }),
]);
await disconnectDb();
