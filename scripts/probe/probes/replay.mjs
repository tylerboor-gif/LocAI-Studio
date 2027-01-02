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
import { judgeReplay, replayMetrics, replayVerdict, REPLAY_SUITE, asIsRunBefore, allowanceOf, recordsBySentence } from './replay-lib.mjs';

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
  return r ? { state: String(r.state ?? 'unknown'), startedAt: r.metrics.startedAt, endedAt: Number.isFinite(r.metrics.endedAt) ? r.metrics.endedAt : null, done: r.metrics.done ?? 0, total: r.metrics.total ?? 0,
    ...(typeof r.failCode === 'string' && /^[A-Z0-9_]{1,40}$/.test(r.failCode) ? { failCode: r.failCode } : {}) } : null;   // v6.8.8.9 s4 (0.2)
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
/** P3: whether the run at `startedAt` held her tools as the one list (v6.9.1 s1: `spine`), or the short list before it (1), or not (0). Pure. */
export const lastRunShort = (rows, startedAt) => ((Array.isArray(rows) ? rows : []).some((x) => x?.suiteId === REPLAY_SUITE && x?.event === 'replay-run' && x?.metrics?.startedAt === startedAt && (x.metrics.spine || x.metrics.shortList)) ? 1 : 0);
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

/* v6.8.8.9 s2 (0.2): the judge's two holes closed (f2 `inWords`, h1 says what the thing is), so the stored runs are
   re-judged with this build's judge beside the run read: the newest finished run before it with a model on this Mac in the
   seat (`priorLocal…`), and every finished run on the private cloud the store still holds (`priorPcc…` the newest; `pccBest
   Right` the best; `pccRunsRejudged` how many). A run whose records the store no longer holds reads with `found` under
   its cases. Numbers only. Pure. */
const finishedRuns = (rows) => (Array.isArray(rows) ? rows : []).filter((x) => x?.suiteId === REPLAY_SUITE && x?.event === 'replay-run' && x?.state === 'finished' && Number.isFinite(x?.metrics?.startedAt))
  .sort((a, b) => b.metrics.startedAt - a.metrics.startedAt);
export function priorRuns(rows, current, records, script, o = {}) {
  const judgeOf = (row) => {
    const run = { startedAt: row.metrics.startedAt, endedAt: Number.isFinite(row.metrics.endedAt) ? row.metrics.endedAt : null };
    const rs = inWindow(records, run, o.now ?? Date.now()), judged = judgeReplay(rs, script, { ownerName: o.ownerName, since: run.startedAt });
    const m = replayMetrics(judged, script, rs, { since: run.startedAt });
    return { right: m.right, found: m.found, missMask: m.missMask, shortList: row.metrics.spine || row.metrics.shortList ? 1 : 0 };
  };
  const before = finishedRuns(rows).filter((x) => x.metrics.startedAt < current.startedAt), out = {};
  const local = before.find((x) => x.metrics.localSeat);
  if (local) { const j = judgeOf(local); Object.assign(out, { priorLocalRight: j.right, priorLocalFound: j.found, priorLocalMissMask: j.missMask, priorLocalShortList: j.shortList }); }
  const pcc = before.filter((x) => !x.metrics.localSeat && !x.metrics.paidSeat).map(judgeOf).filter((j) => j.found > 0);
  out.pccRunsRejudged = pcc.length;
  if (pcc.length) Object.assign(out, { priorPccRight: pcc[0].right, priorPccFound: pcc[0].found, priorPccMissMask: pcc[0].missMask, priorPccShortList: pcc[0].shortList, pccBestRight: Math.max(...pcc.map((j) => j.right)) });
  return out;
}

/* v6.8.8.9 s2 (A5): how much of each prompt the newest run's turns found cached and how long they read, for the first turn
   of each of the replay's conversations and for the later turns apart (the turn record's `qwen.cachedPromptTokens` and
   `qwen.promptReadMs`; a turn with no local or deep-seat reading has none). Medians; -1 when there is none. Pure. */
export function promptReadMetrics(records, script, since = 0) {
  const by = recordsBySentence(records, script, since), first = new Set(), seen = new Set();
  for (const t of script) if (!seen.has(t.conversation)) { seen.add(t.conversation); first.add(t.id); }
  const med = (xs) => { const v = xs.filter(Number.isFinite).sort((a, b) => a - b); if (!v.length) return -1; const k = v.length >> 1; return Math.round(v.length % 2 ? v[k] : (v[k - 1] + v[k]) / 2); };
  const part = (ids) => { const q = ids.flatMap((id) => by.get(id) ?? []).map((r) => r?.qwen).filter((x) => x && (Number.isFinite(x.cachedPromptTokens) || Number.isFinite(x.promptReadMs)));
    return { n: q.length, cached: med(q.map((x) => x.cachedPromptTokens)), readMs: med(q.map((x) => x.promptReadMs)), uncached: q.filter((x) => !(x.cachedPromptTokens > 0)).length }; };
  const firstIds = [...first], laterIds = script.map((t) => t.id).filter((id) => !first.has(id));
  const a = part(firstIds), b = part(laterIds);
  return { firstTurnsRead: a.n, firstCachedMedian: a.cached, firstReadMsMedian: a.readMs, firstUncached: a.uncached, laterTurnsRead: b.n, laterCachedMedian: b.cached, laterReadMsMedian: b.readMs, laterUncached: b.uncached,
    ...warmReadMetrics('first', firstIds.flatMap((id) => by.get(id) ?? [])), ...warmReadMetrics('later', laterIds.flatMap((id) => by.get(id) ?? [])) };
}
/* v6.8.8.9 s3 (A4): for first turns and later turns apart, what the warm read before each turn had become (its state), where
   the turn's request first differed from it (the kind), whether it carried the turn's tools, and how many had nothing
   cached. Counts only, from the turn record's `qwen.warmRead` (qwenResponder.ts). Pure. */
export const WARM_STATES = Object.freeze(['none', 'pending', 'read', 'remembered', 'yielded', 'refused', 'failed']);
export const WARM_DIFFERS = Object.freeze(['none', 'system-fixed', 'system-slow', 'earlier-owner', 'earlier-reply', 'this-turn']);
const camel = (s) => s.replace(/-(\w)/g, (_, c) => c.toUpperCase()).replace(/^\w/, (c) => c.toUpperCase());
export function warmReadMetrics(prefix, records) {
  const q = records.map((r) => r?.qwen).filter((x) => x && (Number.isFinite(x.cachedPromptTokens) || Number.isFinite(x.promptReadMs) || x.warmRead)), out = {};
  for (const st of WARM_STATES) out[`${prefix}Warm${camel(st)}`] = q.filter((x) => (x.warmRead?.state ?? 'none') === st).length;
  for (const k of WARM_DIFFERS) out[`${prefix}Differs${camel(k)}`] = q.filter((x) => x.warmRead?.differs?.kind === k).length;
  out[`${prefix}ToolsDiffer`] = q.filter((x) => x.warmRead?.differs?.toolsSame === false).length;
  out[`${prefix}NothingCached`] = q.filter((x) => !(x.cachedPromptTokens > 0)).length;
  return out;
}
/** v6.8.8.9 s2 (0.2, A5): step `replay-rejudge` (part of `replay`): the newest run's prompt reading, first turns and later
 *  turns apart, then the stored runs before it re-judged with this build's judge. No call; numbers only. */
export async function runRejudge(ctx) {
  const rows = await launcher(ctx, `/tai/telemetry/bench?suite=${REPLAY_SUITE}&limit=50`);
  if (rows.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!rows.ok) return { status: 'fail', code: `HTTP_${rows.status || 'ERROR'}` };
  const runRow = lastRun(rows.body?.runs);
  if (!runRow) return { status: 'not-run', code: 'NO_REPLAY_RUN' };
  const read = await readTurns(ctx, 1000); if (read.notRun) return read.notRun;
  const script = ctx.replayScript ?? loadReplayScript(ctx.root), now = (ctx.now ?? Date.now)(), records = inWindow(read.turns, runRow, now);
  const ownerName = ctx.ownerName ?? await ownerNameOf(ctx.root).catch(() => '');
  const metrics = { ...promptReadMetrics(records, script, runRow.startedAt), ...priorRuns(rows.body?.runs, runRow, read.turns, script, { ownerName, now }) };
  const out = ctx.out ?? process.stdout;
  try { out.write(`  prompt reading: first turns ${metrics.firstReadMsMedian} ms with ${metrics.firstCachedMedian} cached tokens (medians, ${metrics.firstUncached} of ${metrics.firstTurnsRead} uncached); later turns ${metrics.laterReadMsMedian} ms with ${metrics.laterCachedMedian} cached\n`); } catch { /* no terminal */ }
  return { status: 'pass', code: 'REJUDGED', metrics };
}
