import mongoose from "mongoose";
// We store headline + link only, never the full article text.
const newsSchema = new mongoose.Schema(
  {
    urlHash: { type: String, required: true }, // sha1 of the cleaned URL = dedupe key
    title: { type: String, required: true },
    source: { type: String, required: true },
    url: { type: String, required: true },
    publishedAt: { type: Date, required: true },
    symbols: { type: [String], default: [] }, // ['BTC', 'ETH'] mentioned in the title
    sentiment: { type: Number, default: 0 }, // crude keyword score: >0 positive, <0 negative
    fetchedAt: { type: Date, default: Date.now },
  },
  { collection: "news", versionKey: false },
);
// The same article arrives from many feeds and many fetches. The unique hash
// lets the DATABASE reject duplicates.
newsSchema.index({ urlHash: 1 }, { unique: true });
// Multikey index (one entry per array element): "latest news that mentions BTC".
newsSchema.index({ symbols: 1, publishedAt: -1 });
newsSchema.index({ publishedAt: -1 });
// TTL: forget headlines 14 days after we fetched them.
newsSchema.index({ fetchedAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 14 });
export const NewsItem = mongoose.model("NewsItem", newsSchema);
