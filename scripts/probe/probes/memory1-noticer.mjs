// v6.8.8.3 Gate E1, stage memory-1: the noticer's stored decisions for the last sessions (g0-lib.mjs; counts and reason
// codes only, a dry read). It names why no fact or preference was noticed: how many of Ty's turns there were, how many
// were shown to the model and why the rest were not (dropped…), what the model proposed, what was kept, why the rest
// was refused (refused…), and whether the noticer ran at all (sessionsStored, queued, hoursSinceLastSession).
import { runPart } from './g0-lib.mjs';
export const run = (ctx) => runPart('notice-log', ctx);
