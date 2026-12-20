// Tiny technical indicators. Input: array of closing prices, oldest first.
export function sma(values, period) {
if (values.length < period) return null;
const slice = values.slice(-period);
return slice.reduce((a, b) => a + b, 0) / period;
}
// Percent change between the value `periodsAgo` steps back and the latest value.
export function pctChange(values, periodsAgo) {
if (values.length <= periodsAgo) return null;
const past = values[values.length - 1 - periodsAgo];
const now = values[values.length - 1];
if (!past) return null;
return ((now - past) / past) * 100;
}
// Simple RSI over the last `period` changes (0-100). Below 30 = oversold, above 70 = overbought.
export function rsi(values, period = 14) {
if (values.length <= period) return null;
let gains = 0;
let losses = 0;
for (let i = values.length - period; i < values.length; i++) {
const diff = values[i] - values[i - 1];
if (diff >= 0) gains += diff;
else losses -= diff;
}
if (losses === 0) return 100;
const rs = gains / losses;
return 100 - 100 / (1 + rs);
}
export const round = (n, digits = 2) =>
n === null || n === undefined ? null : Number(n.toFixed(digits));