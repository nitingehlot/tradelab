// Usage: npm run news:once
// Fetches every RSS feed once and reports what happened. Run it twice: the second run
// should save (almost) nothing, because duplicates are rejected by the unique url hash.
import { connectDb, disconnectDb } from "../config/db.js";
import { fetchAllNews } from "../services/newsService.js";
import { NewsItem } from "../models/NewsItem.js";
await connectDb();
const result = await fetchAllNews();
console.log(result);
console.log("Total stored:", await NewsItem.countDocuments());
const latest = await NewsItem.find()
  .sort({ publishedAt: -1 })
  .limit(5)
  .select("title source symbols sentiment -_id")
  .lean();
console.table(latest);
await disconnectDb();
