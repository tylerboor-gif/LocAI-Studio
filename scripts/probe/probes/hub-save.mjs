// v6.8.8 Gate S — stage hub-save, one part (`hub-save-run`): what the Hub's job saves cost on Ty's Mac, and the screen
// freezes beside them. Ty does one free action that changes a job (no model call, no spend); the page measured every
// save of this run and wrote the numbers to LocAI's local telemetry store (suite `hub-save`, src/utils/hubSaveStats.ts).
// The probe only reads: never spends, creates, sends or changes a job.
//
// Numbers and flags only: how many jobs are stored and how many characters; per save the time to serialise and to write;
// how many saves ran; the start-up read; the one-time move to one record per job (part 2), which also measured what the
// old whole-block serialise costs; long tasks since the first save. Plus, as for hub-tai, the scripts Chrome named in the
// five longest freezes (file and function names only). Reported, never judged: the code is about what was seen.
import { launcher, sleep as realSleep } from './launcher-client.mjs';
import { freezesOf, newestRow, nowOf, say, yes, count } from './hub-rows.mjs';

export const SUITE = 'hub-save';
export const OWNER_TIME = 'Expected owner time: about 2 minutes. No spend: the action below makes no model call.';
/** The free action, by its full path. Archiving is a flag on the job: its artifacts, spend, checks and history are kept. */
export const WHERE = 'Hub › Mission Control › job list › Recent › ⌫ (Archive) on a finished job';
export const ASK = `Now, in LocAI: ${WHERE}. Pick an old finished job you do not need in Recent (it moves to ▸ Archive with everything kept; there is no model call). Wait two seconds, then answer y.`;
export const COUNTS = ['format', 'jobsStored', 'storedChars', 'saves', 'savesNothingToWrite', 'savesFailed', 'savesOver50Ms',
  'savedCharsLast', 'savedCharsWorst', 'recordsLast', 'recordsWorst', 'recordsDeleted',
  'serializeLastMs', 'serializeWorstMs', 'serializeMedianMs', 'serializeTotalMs', 'queueLastMs', 'queueWorstMs', 'queueMedianMs',
  'writeLastMs', 'writeWorstMs', 'writeMedianMs', 'writeTotalMs', 'saveWorstMs',
  'loadFormat', 'loadJobs', 'loadChars', 'loadReadMs', 'loadDecodeMs',
  'movedJobs', 'movedChars', 'moveSerializeMs', 'moveWriteMs', 'moveVerifyMs', 'longTasks', 'longTaskWorstMs'];
export const FLAGS = ['moved', 'moveMerged'];
export const metricsOf = (row, rows = row ? 1 : 0) => ({ rows, ...Object.fromEntries(COUNTS.map(k => [k, count(row?.metrics?.[k])])), ...Object.fromEntries(FLAGS.map(k => [k, row?.metrics?.[k] === true])) });

export const WAIT_MS = 30_000;
const EVERY_MS = 2_000;

/** pass SAVES_MEASURED: a save after the question, with its numbers. fail NO_SAVE_AFTER_YOUR_ACTION / SAVE_FAILED. */
export function classify(row, rows, askedAt) {
  const metrics = metricsOf(row, rows);
  if (!row || !(row.at >= askedAt) || !metrics.saves && !metrics.savesFailed && !metrics.savesNothingToWrite) return { status: 'fail', code: 'NO_SAVE_AFTER_YOUR_ACTION', metrics };
  if (metrics.savesFailed) return { status: 'fail', code: 'SAVE_FAILED', metrics };
  return { status: 'pass', code: metrics.format === 2 ? 'SAVES_MEASURED_ONE_RECORD_PER_JOB' : 'SAVES_MEASURED_ONE_BLOCK', metrics };
}

export async function run(ctx) {
  say(ctx, OWNER_TIME);
  const ping = await launcher(ctx, '/tai/telemetry/retention');
  if (ping.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!ctx.ask) return { status: 'not-run', code: 'OWNER_CHECK_NEEDED' };
  const askedAt = nowOf(ctx);
  if (!yes(await ctx.ask(`${ASK} [y/s]`))) return { status: 'not-run', code: 'OWNER_SKIPPED' };
  const t0 = nowOf(ctx), limit = ctx.waitMs ?? WAIT_MS;
  let row = null, rows = 0;
  for (let said = false; ;) {
    row = await newestRow(ctx, SUITE);
    rows = row ? 1 : 0;
    if (row && row.at >= askedAt) break;
    if (nowOf(ctx) - t0 >= limit) break;
    if (!said) { say(ctx, `Waiting up to ${Math.round(limit / 1000)} s for the page's save numbers after your action. If nothing comes, restart LocAI so it runs this commit.`); said = true; }
    await (ctx.sleep ?? realSleep)(ctx.everyMs ?? EVERY_MS);
  }
  const out = classify(row, rows, askedAt);
  return { ...out, metrics: { ...out.metrics, waitedMs: Math.round(nowOf(ctx) - t0) }, ...freezesOf(row) };
}
