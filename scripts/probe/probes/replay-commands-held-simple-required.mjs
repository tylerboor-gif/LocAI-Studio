// v6.8.8.8 session 7 (Gate A, A3; Gate V, V2): stage replay-1, the on-device command read, form simpleRequired on the held set (never tuned on), reported apart from the first (replay-commands-lib.mjs; a part of replay-commands, so `--only replay-commands` runs it). On this Mac only; no private-cloud call.
import { runForm } from './replay-commands-lib.mjs';
export const run = runForm('simpleRequired', 'held');
