import mongoose from "mongoose";
// ONE signal per bot cycle. The LLM is called once, and its answer is shared by all users.
const botSignalSchema = new mongoose.Schema(
  {
    provider: { type: String, required: true },
    model: { type: String, default: "" },
    snapshot: { type: mongoose.Schema.Types.Mixed }, // exactly what the model was shown
    rawOutput: { type: String, default: "" }, // exactly what the model answered
    decisions: { type: mongoose.Schema.Types.Mixed, default: [] }, // validated decisions
    valid: { type: Boolean, default: false }, // false = output was garbage, everyone HOLDs
    error: { type: String, default: "" },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
botSignalSchema.index({ createdAt: -1 });
// One row per user per symbol per signal: what the bot actually did for THAT user
// after the guardrails ran.
const botDecisionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    signalId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "BotSignal",
      required: true,
    },
    symbol: { type: String, required: true },
    action: { type: String, enum: ["BUY", "SELL", "HOLD"], required: true }, // after guardrails
    requestedAction: { type: String, default: "HOLD" }, // what the model wanted
    confidence: { type: Number, default: 0 },
    reason: { type: String, default: "" }, // model's explanation (untrusted text, escape it in the UI)
    guardrailNote: { type: String, default: "" }, // why we changed or blocked it
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      default: null,
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
botDecisionSchema.index({ userId: 1, _id: -1 });
// A retried job must not create the same decision twice.
botDecisionSchema.index(
  { userId: 1, signalId: 1, symbol: 1 },
  { unique: true },
);
export const BotSignal = mongoose.model("BotSignal", botSignalSchema);
export const BotDecision = mongoose.model("BotDecision", botDecisionSchema);
