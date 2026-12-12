// v6.8.8.8 session 7B (Gate F, F5): stage replay-1, the on-device command read, form confirmRequiredBatch on the held set (never tuned on), reported apart (replay-commands-lib.mjs; a part of replay-commands-held, so --only replay-commands-held runs it). On this Mac only; no private-cloud call.
import { runForm } from './replay-commands-lib.mjs';
export const run = runForm('confirmRequiredBatch', 'held');
