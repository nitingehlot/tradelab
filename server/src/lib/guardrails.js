import { z } from "zod";
// ---- 1. Shape of what the LLM is allowed to say --------------------------
export const decisionSchema = z.object({
  symbol: z.string(),
  action: z.enum(["BUY", "SELL", "HOLD"]),
  sizePercent: z.number().min(0).max(100),
  confidence: z.number().min(0).max(1),
  reason: z.string().max(400),
});
export const llmOutputSchema = z.object({
  decisions: z.array(decisionSchema).max(20),
});
// LLMs often wrap JSON in ```json fences or add a sentence before it.
export function extractJson(text) {
  if (typeof text !== "string") throw new Error("Model returned no text");
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1] : text;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1)
    throw new Error("No JSON object found in model output");
  return JSON.parse(candidate.slice(start, end + 1));
}

// Returns { ok: true, decisions } or { ok: false, error }. Never throws.
export function parseLlmOutput(text, allowedSymbols) {
  try {
    const json = extractJson(text);
    const parsed = llmOutputSchema.parse(json);
    const decisions = parsed.decisions.filter((d) =>
      allowedSymbols.includes(d.symbol),
    );
    return { ok: true, decisions };
  } catch (err) {
    return { ok: false, error: String(err.message).slice(0, 300) };
  }
}
// ---- 2. Rules that apply to every user, no matter what the model says ------
export const RISK = {
  low: { maxPercent: 5 },
  medium: { maxPercent: 10 },
  high: { maxPercent: 20 },
};
export const MIN_CONFIDENCE = 0.6;
export const MIN_TRADE_CENTS = 1000; // $10
export const COOLDOWN_MS = 30 * 60 * 1000; // at most one bot trade per coin per 30 min
/**
 * Turn a raw model decision into something we are willing to execute.
 * Pure function: no database, no clock (now is passed in). Easy to unit test.
 *
 * ctx = { riskLevel, cashCents, holdingUnits, priceCents, lastBotTradeAt (Date|null), now (Date) }
 * returns { action, qtyUnits, note }
 */
export function applyGuardrails(decision, ctx) {
  const hold = (note) => ({ action: "HOLD", qtyUnits: 0, note });
  if (decision.action === "HOLD") return hold("Model chose HOLD");
  if (decision.confidence < MIN_CONFIDENCE)
    return hold(`Confidence ${decision.confidence} below ${MIN_CONFIDENCE}`);
  if (!ctx.priceCents || ctx.priceCents <= 0) return hold("No valid price");
  if (ctx.lastBotTradeAt && ctx.now - ctx.lastBotTradeAt < COOLDOWN_MS) {
    return hold("Cooldown: traded this coin recently");
  }
  const cap = RISK[ctx.riskLevel]?.maxPercent ?? RISK.low.maxPercent;
  const percent = Math.min(decision.sizePercent, cap);
  let note =
    percent < decision.sizePercent
      ? `Size capped from ${decision.sizePercent}% to ${cap}%`
      : "";
  let qtyUnits;
  if (decision.action === "BUY") {
    const budget = Math.floor((ctx.cashCents * percent) / 100);
    qtyUnits = unitsForBudget(budget, ctx.priceCents);
  } else {
    qtyUnits = Math.floor((ctx.holdingUnits * percent) / 100);
  }
  if (qtyUnits <= 0) return hold(note || "Nothing to trade");
  if (costCents(qtyUnits, ctx.priceCents) < MIN_TRADE_CENTS) {
    return hold("Trade smaller than the $10 minimum");
  }
  return { action: decision.action, qtyUnits, note };
}
