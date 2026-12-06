// v6.8.8.6 session 4 (Gate M), stage night-1: the last 24 hours of sleep, as counts and codes (g0-lib.mjs; a dry read, no
// model call, changes nothing). Per pass: steps, changes, private-cloud calls, times it stopped for a conversation, the
// heavier step's stop code, and the codes of what was not kept; memories made by source and kind; conversations the
// noticer took in against those it skipped as scripted (scripts/tai-store/nightReport.mjs).
import { runPart } from './g0-lib.mjs';
export const run = (ctx) => runPart('night', ctx);
