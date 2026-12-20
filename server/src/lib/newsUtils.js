import crypto from "node:crypto";
// Remove tracking junk so the same article always gets the same hash.
export function normalizeUrl(raw) {
  try {
    const u = new URL(raw);
    u.hash = "";
    u.search = ""; // utm_source=... and friends
    u.hostname = u.hostname.toLowerCase();
    return u.toString().replace(/\/+$/, "");
  } catch {
    return String(raw).trim();
  }
}
export const hashUrl = (raw) =>
  crypto.createHash("sha1").update(normalizeUrl(raw)).digest("hex");
const POSITIVE = [
  "surge",
  "rally",
  "soar",
  "gain",
  "record high",
  "approve",
  "adopt",
  "bullish",
  "inflow",
  "partnership",
  "upgrade",
  "breakout",
];
const NEGATIVE = [
  "crash",
  "plunge",
  "hack",
  "exploit",
  "ban",
  "lawsuit",
  "bearish",
  "sell-off",
  "selloff",
  "fraud",
  "liquidat",
  "outflow",
  "collapse",
  "probe",
];
// Very crude: count positive words minus negative words. Good enough to teach
// the pipeline; the LLM reads the headline properly later.
export function sentimentScore(title) {
  const t = title.toLowerCase();
  const pos = POSITIVE.filter((w) => t.includes(w)).length;
  const neg = NEGATIVE.filter((w) => t.includes(w)).length;
  return pos - neg;
}
const COIN_PATTERNS = {
  BTC: /\b(bitcoin|btc)\b/i,
  ETH: /\b(ethereum|ether|eth)\b/i,
  SOL: /\b(solana|sol)\b/i,
};
export function detectAssets(title, allowedAssets) {
  return allowedAssets.filter((a) => COIN_PATTERNS[a]?.test(title));
}
