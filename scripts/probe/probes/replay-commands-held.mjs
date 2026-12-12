// v6.8.8.8 session 7B (Gate L): stage replay-1, the on-device command read as it runs live (form simple) on the held set
// (never tuned on), reported apart (replay-commands-lib.mjs; its own step, so --only replay-commands-held runs it). On this
// Mac only; no private-cloud call.
import { runForm } from './replay-commands-lib.mjs';
export const run = runForm('simple', 'held');
