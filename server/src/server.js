import http from "node:http";
import { Server } from "socket.io";
import { createApp } from "./app.js";
import { connectDb } from "./config/db.js";
import { env, isTrue } from "./config/env.js";
import {
  snapshotForClients,
  startMarketCache,
} from "./services/marketCache.js";
import { startPriceCollector } from "./services/priceCollector.js";
import { startWorker } from './services/worker.js';
import { startScheduler } from './services/scheduler.js';
import { handlers } from './services/handlers.js';


// after the collector line:
if (isTrue(env.RUN_WORKERS)) {
startWorker(handlers);
startScheduler();
}

await connectDb();
const server = http.createServer(createApp());
const io = new Server(server, { cors: { origin: env.CLIENT_ORIGIN } });
await startMarketCache();
setInterval(() => io.emit("prices", snapshotForClients()), 1000); // 1 second mein ek baar sabko
if (isTrue(env.RUN_COLLECTOR)) startPriceCollector();
server.listen(env.PORT, () =>
  console.log(`[server] listening on :${env.PORT}`),
);
