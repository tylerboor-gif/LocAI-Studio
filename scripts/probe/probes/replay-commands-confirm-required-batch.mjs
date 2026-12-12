// v6.8.8.8 session 7B (Gate F, F5): stage replay-1, the on-device command read, form confirmRequiredBatch on the first set (replay-commands-lib.mjs; a part of replay-commands, so --only replay-commands runs it). On this Mac only; no private-cloud call.
import { runForm } from './replay-commands-lib.mjs';
export const run = runForm('confirmRequiredBatch', 'first');
