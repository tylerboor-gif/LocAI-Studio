// ── telemetry/replay.ts (v6.8.8.7 session 1, Gate R, R2) — the conversation replay, run from TIA › Check-up ──
// The one measure of conversation every later session of v6.8.8.7 is held to. It types the replay's made-up sentences
// (scripts/probe/replay-script.json) through the real conversation (speedScript.ts part `replay`: the composer's path,
// routing, the models, memory, her voice), then reads LocAI's own turn records for them and judges each with the one judge
// the probe stage `replay-1` uses too (scripts/probe/probes/replay-lib.mjs). Nothing she says or does changes.
//   · The run is kept as one row in the launcher's telemetry store (kind `probe`, suite `conversation-replay`): when it
//     started and ended, how far it got and how it ended. Numbers and states only; the stage reads its window from it.
//   · A replay leaves nothing behind: what conversation c kept is removed when its memory window closes (memory.mjs, a
//     `replay` window), and an errand a sentence started is cancelled here.
//   · Texts stay on the Mac: the screen shows them; the export is Ty's own download.
import { runSpeedScript, REPLAY_SCRIPT, type SpeedScriptProgress } from './speedScript';
import { flushTelemetry, putBenchRun, telemetryTurns } from './client';
import { errandClose } from '../standing/client';
import { PERSONA_RECORD } from '../personaRecord';
import { setArrangementForRun } from '../router/intents';
import { planPccCalls, invalidatePccAccount, endPccOverride, type PccPlan } from '../brains/pccAccount';
import { judgeReplay, replayCsv, REPLAY_SUITE, type ReplayJudged, type ReplayRecord, type ReplayTurn } from '../../../../scripts/probe/probes/replay-lib.mjs';

export const REPLAY_TURNS = REPLAY_SCRIPT as unknown as readonly ReplayTurn[];
/** What Ty is told on the Check-up beside the button (a whole run: 28 answers spoken in full, 14 conversations, since session 2). */
export const REPLAY_LINE = 'about 8 minutes · she speaks each answer';
/* v6.8.8.7 s2 (Gate J3): the replay runs under an arrangement for that run only (router/intents.ts setArrangementForRun):
   "As she is" (today's live settings) or "Deep brain first, with tools" (deep-first, and the deep brain's tools on). Its
   private-cloud calls are estimated per arrangement: about one per sentence, a few more where a look-up or the calendar
   is said back. */
export type ReplayArrangement = 'as-is' | 'deep-first';
export const REPLAY_ARRANGEMENTS: ReadonlyArray<{ id: ReplayArrangement; label: string }> = Object.freeze([{ id: 'as-is', label: 'As she is' }, { id: 'deep-first', label: 'Deep brain first, with tools' }]);
export const replayCalls = (a: ReplayArrangement) => (a === 'deep-first' ? REPLAY_TURNS.length : Math.round(REPLAY_TURNS.length * 0.85));
/** What the run will spend and what the account has left, in words; and whether it may start (A4). */
export async function replayPlan(a: ReplayArrangement, plan: typeof planPccCalls = planPccCalls): Promise<PccPlan> {
  const p = await plan({ purpose: 'checkup', planned: replayCalls(a) });
  return p ?? { allowed: false, why: 'no-account', line: "LocAI could not read its account of private-cloud calls, so the replay does not start." };
}

export interface ReplayResult { progress: SpeedScriptProgress; since: number; records: ReplayRecord[]; judged: ReplayJudged[]; errandsCancelled: number }
export interface ReplayDeps {
  run?: typeof runSpeedScript; turns?: () => Promise<{ turns: ReplayRecord[] }>; flush?: () => Promise<void>;
  putRow?: (row: Record<string, unknown>) => Promise<unknown>; closeErrand?: (id: string) => Promise<unknown>; now?: () => number; ownerName?: string; endOverride?: typeof endPccOverride;
}

/** The run's row for the telemetry store (numbers and states only). Pure. */
export function replayRow(startedAt: number, p: Pick<SpeedScriptProgress, 'state' | 'done' | 'total'>, endedAt: number | null, arrangement?: ReplayArrangement) {
  return { id: `replay-${startedAt}`, kind: 'probe', suiteId: REPLAY_SUITE, at: startedAt, event: 'replay-run', runId: `replay-${startedAt}`, source: 'checkup', state: p.state,
    metrics: { startedAt, ...(endedAt != null ? { endedAt } : {}), done: p.done, total: p.total, ...(arrangement === 'deep-first' ? { deepFirst: 1 } : {}) } };
}
/** The errands the replay's own sentences started (each once). Pure. */
export function replayErrands(records: readonly ReplayRecord[], since: number): string[] {
  const texts = new Set(REPLAY_TURNS.map(t => t.text.trim().toLowerCase()));
  const ids = records.filter(r => r.at >= since && texts.has(String(r.text?.prompt ?? '').trim().toLowerCase()))
    .map(r => (r.route as { errand?: { id?: unknown } } | null | undefined)?.errand?.id).filter((x): x is string => typeof x === 'string' && !!x);
  return [...new Set(ids)];
}

/** Run the replay, judge it, and leave nothing behind. Never throws; Stop (the signal) ends it. */
export async function runConversationReplay(o: { signal?: AbortSignal; onProgress?: (p: SpeedScriptProgress) => void; deps?: ReplayDeps; arrangement?: ReplayArrangement;
  /** v6.8.8.7 s3 (F3): the run was granted on Ty's "Run it anyway"; its grant ends with it. */ override?: boolean } = {}): Promise<ReplayResult> {
  const d = o.deps ?? {}, now = d.now ?? (() => Date.now()), since = now();
  const putRow = d.putRow ?? putBenchRun;
  await putRow(replayRow(since, { state: 'running', done: 0, total: REPLAY_TURNS.length }, null, o.arrangement)).catch(() => undefined);
  // J3: this run's arrangement, for this run only; the live settings are back the moment it ends, however it ends.
  setArrangementForRun(o.arrangement === 'deep-first' ? { arrangement: 'deep-first', deepTools: true } : null);
  let progress: SpeedScriptProgress;
  try { progress = await (d.run ?? runSpeedScript)({ part: 'replay', signal: o.signal, onProgress: o.onProgress }); }
  finally { setArrangementForRun(null); if (o.override) await (d.endOverride ?? endPccOverride)('replay'); invalidatePccAccount(); }
  await (d.flush ?? flushTelemetry)().catch(() => undefined);
  const records = ((await (d.turns ?? (() => telemetryTurns(500) as unknown as Promise<{ turns: ReplayRecord[] }>))().catch(() => ({ turns: [] as ReplayRecord[] }))).turns ?? []).filter(r => r.at >= since);
  let errandsCancelled = 0;
  for (const id of replayErrands(records, since)) if (await (d.closeErrand ?? ((x: string) => errandClose(x, 'cancelled', 'tia')))(id).then(() => true, () => false)) errandsCancelled++;
  await putRow(replayRow(since, progress, now(), o.arrangement)).catch(() => undefined);
  const judged = judgeReplay(records, REPLAY_TURNS, { ownerName: d.ownerName ?? PERSONA_RECORD.boss.name, since });
  return { progress, since, records, judged, errandsCancelled };
}

/** Ty's export: one CSV line per sentence (the sentence, her reply, who answered, the deep brain and why, each check). */
export const replayExport = (r: Pick<ReplayResult, 'judged' | 'records' | 'since'>): string => replayCsv(r.judged, r.records, REPLAY_TURNS, { since: r.since });
