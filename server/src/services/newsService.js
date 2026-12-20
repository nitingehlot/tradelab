import Parser from "rss-parser";
import { NewsItem } from "../models/NewsItem.js";
import { ASSETS } from "../config/env.js";
import { hashUrl, sentimentScore, detectAssets } from "../lib/newsUtils.js";
const parser = new Parser({
  timeout: 10_000,
  headers: { "User-Agent": "TradeLab-Teaching/1.0" },
});
// Public RSS feeds. Feed URLs change over time. If one starts failing, the
// collector logs it and carries on with the others, then you replace the URL.
export const FEEDS = [
  { source: "CoinDesk", url: "https://www.coindesk.com/arc/outboundfeeds/rss" },
  { source: "Cointelegraph", url: "https://cointelegraph.com/rss" },
  { source: "Decrypt", url: "https://decrypt.co/feed" },
  {
    source: "Google News",
    url: "https://news.google.com/rss/search?q=bitcoin+OR+ethereum+OR+solana+when:1d&hl=en-US&gl=US&ceid=US: en",
  },
];
// One RSS item -> one document (or null if the item is unusable).
export function itemToDoc(source, item) {
  if (!item?.title || !item?.link) return null;
  const publishedAt = new Date(item.isoDate || item.pubDate || Date.now());
  if (Number.isNaN(publishedAt.getTime())) return null;
  const title = item.title.trim().slice(0, 300);
  return {
    urlHash: hashUrl(item.link),
    title,
    source,
    url: item.link,
    publishedAt,
    symbols: detectAssets(title, ASSETS),
    sentiment: sentimentScore(title),
  };
}
export async function fetchFeed(feed) {
  const parsed = await parser.parseURL(feed.url);
  return parsed.items
    .slice(0, 30)
    .map((item) => itemToDoc(feed.source, item))
    .filter(Boolean);
}
// $setOnInsert = "only write these fields if the document is NEW".
// An article we already have is left exactly as it was.
export async function saveNews(docs) {
  if (docs.length === 0) return 0;
  const ops = docs.map(({ urlHash, ...rest }) => ({
    updateOne: {
      filter: { urlHash },
      update: { $setOnInsert: rest },
      upsert: true,
    },
  }));
  const res = await NewsItem.bulkWrite(ops, { ordered: false });
  return res.upsertedCount;
}
// Fetch every feed in parallel. allSettled = one broken feed does not stop the others.
export async function fetchAllNews() {
  const results = await Promise.allSettled(FEEDS.map(fetchFeed));
  let saved = 0;
  const failed = [];
  for (let i = 0; i < results.length; i++) {
    if (results[i].status === "fulfilled")
      saved += await saveNews(results[i].value);
    else {
      failed.push(FEEDS[i].source);
      console.warn(
        `[news] ${FEEDS[i].source} failed: ${results[i].reason?.message}`,
      );
    }
  }
  console.log(`[news] saved ${saved} new items, ${failed.length} feeds failed`);
  return { saved, failed };
}
