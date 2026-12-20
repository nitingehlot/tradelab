import { fetchAllNews } from './newsService.js';
import { rollupAll } from './rollupService.js';
import { runBotCycle, applySignalToUser } from './botService.js';
// job type -> function that does the work
export const handlers = {
news_fetch: () => fetchAllNews(),
rollup: () => rollupAll(),
bot_cycle: () => runBotCycle(),
bot_apply: (payload) => applySignalToUser(payload),
};