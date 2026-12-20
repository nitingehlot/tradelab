// A fake "LLM" that follows simple rules. It lets students run the whole bot
// pipeline with no API key, no internet and no quota, and it makes tests repeatable.
// It returns a STRING of JSON, exactly like a real model would.
export function mockLlmAnswer(snapshot) {
  const decisions = snapshot.coins.map((c) => {
    const news = c.newsScore ?? 0;
    const rsi = c.rsi14;
    const move = c.change1hPct ?? 0;
    let action = "HOLD";
    let confidence = 0.5;
    let reason = "No clear signal, staying out.";
    if (rsi !== null && rsi < 35 && news >= 0) {
      action = "BUY";
      confidence = 0.7;
      reason = `RSI ${rsi} is low and news is not negative.`;
    } else if (rsi !== null && rsi > 65 && news <= 0) {
      action = "SELL";
      confidence = 0.7;
      reason = `RSI ${rsi} is high and news is not positive.`;
    } else if (news >= 2 && move > 0) {
      action = "BUY";
      confidence = 0.65;
      reason = "Positive headlines and price rising.";
    } else if (news <= -2) {
      action = "SELL";
      confidence = 0.65;
      reason = "Several negative headlines.";
    }
    return {
      symbol: c.symbol,
      action,
      sizePercent: action === "HOLD" ? 0 : 10,
      confidence,
      reason,
    };
  });
  return JSON.stringify({ decisions });
}
