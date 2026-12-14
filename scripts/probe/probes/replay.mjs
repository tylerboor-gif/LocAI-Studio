// v6.8.8.7 session 1, Gate R (R3) — stage `replay-1`, step `replay`: the last conversation replay, read back. It finds the
// run's row in LocAI's telemetry store (kind `probe`, suite conversation-replay: when it started and ended and how it ended),
// reads LocAI's own turn records in that window, and judges them with the one judge the Check-up screen uses
// (replay-lib.mjs). It posts numbers only: cases found and right, the missed cases as a bitmask, per conversation how many
// were right, replies cancelled before any sound, the median time to first sound, and the private-cloud calls the turns made
// and the ones that failed. A record's text is compared inside the judge and never leaves this Mac.
// The step's verdict is about the run, not her score: PASS when every scripted sentence was found exactly once and the run
// was not stopped. Her score (`right`) is the number later sessions must beat. No model call.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { launcher } from './launcher-client.mjs';
import { readTurns } from './onit-lib.mjs';
import { bundleApp } from './pickup-lib.mjs';
import { judgeReplay, replayMetrics, replayVerdict, REPLAY_SUITE, asIsRunBefore, allowanceOf } from './replay-lib.mjs';

export const loadReplayScript = (root) => JSON.parse(readFileSync(join(root, 'scripts', 'probe', 'replay-script.json'), 'utf8')).turns;
/** What the whole stage costs, said before anything runs (the reader comparison and the three lanes are its later steps). */
/* v6.8.8.7 s2 (Gate A4): by default the stage reads the last replay only and spends no call; the readers and the three ways to
   Apple's cloud run only when asked for (--with-calls), each asking the launcher's account first. */
export const STAGE_ESTIMATE = "replay-1: reads the last conversation replay. About 1 minute, $0, no private-cloud call. (With --with-calls it also asks today's reading and the private cloud with tools about the replay's sentences, and tries Apple's cloud three ways: about 4 minutes and about 30 private-cloud calls, each part only when LocAI's account allows it.)";
/** Records are written as each reply ends; the window runs a little past the run's end so the last one is in it. */
export const AFTER_END_MS = 60_000;

/** The newest replay run's row ({ state, startedAt, endedAt }), or null. Pure. */
export function lastRun(rows) {
  const r = (Array.isArray(rows) ? rows : []).filter((x) => x?.suiteId === REPLAY_SUITE && x?.event === 'replay-run' && Number.isFinite(x?.metrics?.startedAt))
    .sort((a, b) => b.metrics.startedAt - a.metrics.startedAt)[0];
  return r ? { state: String(r.state ?? 'unknown'), startedAt: r.metrics.startedAt, endedAt: Number.isFinite(r.metrics.endedAt) ? r.metrics.endedAt : null, done: r.metrics.done ?? 0, total: r.metrics.total ?? 0 } : null;
}
/** v6.8.8.7 s2 (Gate J2): the stored run the stricter judge is measured on first, with no call: the replay of 12-08 that
 *  ended at about 02:27 UTC on 4039c6ca (21 of 24 under session 1's judge). The newest run that started before this
 *  moment is that run. */
export const BASELINE_BEFORE = Date.UTC(2026, 11, 8, 2, 40);
/** The newest replay run that started before `t`, or null. Pure. */
export function runBefore(rows, t) {
  const r = (Array.isArray(rows) ? rows : []).filter((x) => x?.suiteId === REPLAY_SUITE && x?.event === 'replay-run' && Number.isFinite(x?.metrics?.startedAt) && x.metrics.startedAt < t)
    .sort((a, b) => b.metrics.startedAt - a.metrics.startedAt)[0];
  return r ? { state: String(r.state ?? 'unknown'), startedAt: r.metrics.startedAt, endedAt: Number.isFinite(r.metrics.endedAt) ? r.metrics.endedAt : null, done: r.metrics.done ?? 0, total: r.metrics.total ?? 0 } : null;
}
/** P3: whether the run at `startedAt` held the short list (1) or not (0): since v6.8.8.8 s3 (A0) "As she is" on the private cloud does. Pure. */
export const lastRunShort = (rows, startedAt) => ((Array.isArray(rows) ? rows : []).some((x) => x?.suiteId === REPLAY_SUITE && x?.event === 'replay-run' && x?.metrics?.startedAt === startedAt && x.metrics.shortList) ? 1 : 0);
/** The run's records: those inside its window. Pure. */
export const inWindow = (records, run, now) => (Array.isArray(records) ? records : []).filter((r) => r?.at >= run.startedAt && r.at <= (run.endedAt ?? now) + AFTER_END_MS);

/** The owner's name as her persona record holds it (the app's own copy, read at run time). */
const ownerNameOf = async (root) => (await bundleApp(root, "import { PERSONA_RECORD } from './src/utils/tai/personaRecord'; export const OWNER = PERSONA_RECORD.boss.name;", 'replay-owner')).OWNER;

export async function run(ctx) {
  (ctx.out ?? process.stdout).write(`${STAGE_ESTIMATE}\n`);
  return judgeStored(ctx, (runs) => lastRun(runs));
}
/** v6.8.8.7 s2 (Gate J2): step `replay-baseline`: the stored run of 12-08 re-judged with this build's judge, no call. Its
 *  sentences are the ones that run had (the four added since read as not found and are not counted in `right`'s base:
 *  `scriptCases` says how many the run could have had). */
export async function runBaseline(ctx) {
  return judgeStored(ctx, (runs) => runBefore(runs, BASELINE_BEFORE), { baseline: true });
}
async function judgeStored(ctx, pick, o = {}) {
  const rows = await launcher(ctx, `/tai/telemetry/bench?suite=${REPLAY_SUITE}&limit=50`);
  if (rows.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!rows.ok) return { status: 'fail', code: `HTTP_${rows.status || 'ERROR'}` };
  const runRow = pick(rows.body?.runs);
  if (!runRow) return { status: 'not-run', code: o.baseline ? 'NO_BASELINE_RUN' : 'NO_REPLAY_RUN' };
  const read = await readTurns(ctx, 1000); if (read.notRun) return read.notRun;
  const script = ctx.replayScript ?? loadReplayScript(ctx.root), records = inWindow(read.turns, runRow, (ctx.now ?? Date.now)());
  const ownerName = ctx.ownerName ?? await ownerNameOf(ctx.root).catch(() => '');
  const judged = judgeReplay(records, script, { ownerName, since: runRow.startedAt });
  /* v6.8.8.8 s1 (B2): the run's own numbers first, then the judge's: a receipt keeps 64 numbers a step (receipt.mjs), so
     if a run ever has more, the last of the judge's are the ones left out, never these. */
  /* v6.8.8.8 s2 (P5): the calls this run made and how many Apple on this Mac answered alone under "As she is" (the newest
     finished such run before it, from the same records); -1 when there is none to compare with. */
  const refRun = o.baseline ? null : asIsRunBefore(rows.body?.runs, runRow.startedAt), refRecords = refRun ? inWindow(read.turns, refRun, (ctx.now ?? Date.now)()) : [];
  const allowance = allowanceOf(records, script, runRow.startedAt, refRun && refRecords.length ? { records: refRecords, since: refRun.startedAt } : null);
  const metrics = { runDone: runRow.done, runTotal: runRow.total, runStopped: runRow.state === 'stopped',
    ...(runRow.endedAt != null ? { runMs: Math.max(0, Math.round(runRow.endedAt - runRow.startedAt)) } : {}), runShortList: lastRunShort(rows.body?.runs, runRow.startedAt),
    runPccCalls: allowance.calls, runPccCallsAppleAlone: allowance.appleAloneCalls ?? -1, runAppleAloneSentences: allowance.appleAloneSentences ?? -1,
    ownerNameRead: !!ownerName, ...replayMetrics(judged, script, records, { since: runRow.startedAt }) };
  if (o.baseline) {
    // The run of 12-08 had the 24 sentences of session 1; the added ones were never said in it.
    const had = judged.filter((j) => j.found > 0).length;
    return { status: runRow.state === 'finished' ? 'pass' : 'fail', code: runRow.state === 'finished' ? 'BASELINE_RESCORED' : 'BASELINE_RUN_NOT_FINISHED', metrics: { ...metrics, scriptCases: had } };
  }
  return { ...replayVerdict(metrics, runRow), metrics };
}
