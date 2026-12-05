// v6.8.8.6 session 2 (Gate B6), stage recall-0: the week's recall (g0-lib.mjs; counts only, a dry read, no model call).
// Session 4's "before": turns that asked for recall, gave up at the wait, found the language helper unloaded, or had no
// content word for the word gate (scripts/tai-store/g0Diagnostics.mjs recallWeek).
import { runPart } from './g0-lib.mjs';
export const run = (ctx) => runPart('recall', ctx);
