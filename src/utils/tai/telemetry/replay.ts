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
import { benchRuns, flushTelemetry, putBenchRun, telemetryTurns } from './client';
import { errandClose } from '../standing/client';
import { memoryList, memoryRemove } from '../memory/client';
import type { TaiMemory } from '../contracts/memory';
import { clearErrandQuestions } from '../errands/errand';
import { replayStarted, replayEnded } from './replayGate';
import { withdrawActions, type ActionRecord } from '../capabilities/actionRecords';
import { readTimers, cancelTimer, type TaiTimer } from '../standing/timers';
import { PERSONA_RECORD } from '../personaRecord';
import type { ToolWording } from '../turn/tools';
import { setArrangementForRun, deepSeatNow, liveSeatSettings, LIVE_DEEP_TOOL_LIST, type DeepSeatBrain } from '../router/intents';
import { seatedLocalModel } from '../localModels';   // v6.8.8.9 s1 Gate D (D3); s4 (G3)
import { paidChoice, paidModelOf } from '../brains/paidChoice';
import { priceFor } from '../../pricing';
import { estimateTextRequestUsd } from '../../inferenceBroker';
import { planPccCalls, invalidatePccAccount, endPccOverride, type PccPlan } from '../brains/pccAccount';
import { judgeReplay, replayCsv, REPLAY_SUITE, asIsRunBefore, allowanceOf, type ReplayAllowance, type ReplayJudged, type ReplayRecord, type ReplayTurn } from '../../../../scripts/probe/probes/replay-lib.mjs';

export const REPLAY_TURNS = REPLAY_SCRIPT as unknown as readonly ReplayTurn[];
/** What Ty is told on the Check-up beside the button (a whole run: 30 answers spoken in full, 15 conversations, since v6.8.8.8 s1 D3). */
export const REPLAY_LINE = 'about 8 minutes · she speaks each answer';
/* v6.8.8.9 s3 (0.2): the replay may run silent (on by default): the same turns and records, her answers shown, not spoken
   (telemetry/replayGate.ts replaySilent; the voice adapter holds each sentence). Ty's spoken runs took 16 and 18 minutes on
   12-14. The run line, its row and the export say which. */
export const REPLAY_SILENT_LINE = 'silent: her answers are shown, not spoken';
/** The line beside the button for a silent or a spoken run. Pure. */
export const replayLine = (silent: boolean): string => (silent ? `a few minutes · ${REPLAY_SILENT_LINE}` : REPLAY_LINE);
/* v6.8.8.7 s2 (Gate J3): the replay runs under an arrangement for that run only (router/intents.ts setArrangementForRun):
   "As she is" (today's live settings) or "Deep brain first, with tools" (deep-first, and the deep brain's tools on). Its
   private-cloud calls are estimated per arrangement: about one per sentence, a few more where a look-up or the calendar
   is said back. */
/* v6.8.8.8 s2 (P3): a third pill, "Deep brain first, short list", offered only while the private cloud sat in the deep seat.
   v6.8.8.8 s3 (A0, Ty 12-10): the private cloud is live on deep brain first with the short list, so "As she is" is that
   arrangement now and the short-list pill is gone (it would run the same settings twice). The older arrangement (the
   on-device decision first, then the cloud, no tools) stays measurable as "On-device decision first", offered only while
   the private cloud is in the deep seat. The paid model's two pills do not change; "Deep brain first, with tools" hands the
   full list. */
/* v6.8.8.9 s1 Gate D (D3): with a model on this Mac in the deep seat (his Deep brain is Qwen, no paid model chosen) the replay
   offers "As she is" (Qwen as she answers today, no tools) and "Deep brain first, short list" (her tools trial's settings).
   It makes no private-cloud call. */
/* v6.8.8.9 s2 (B5): with the local seat, one pill per wording of her tools (turn/tools.ts TOOL_WORDINGS) for that run only:
   "Deep brain first, short list" is today's (W0); "· W1" and "· W2" the two measured rewordings. */
export type ReplayArrangement = 'as-is' | 'deep-first' | 'on-device-first' | 'deep-first-short' | 'deep-first-short-w1' | 'deep-first-short-w2';
export const REPLAY_ARRANGEMENTS: ReadonlyArray<{ id: ReplayArrangement; label: string; only?: readonly DeepSeatBrain[] }> = Object.freeze([{ id: 'as-is', label: 'As she is' },
  { id: 'deep-first', label: 'Deep brain first, with tools', only: ['pcc', 'paid'] },
  { id: 'on-device-first', label: 'On-device decision first', only: ['pcc'] },
  { id: 'deep-first-short', label: 'Deep brain first, short list', only: ['local'] },
  { id: 'deep-first-short-w1', label: 'Deep brain first, short list · W1', only: ['local'] },
  { id: 'deep-first-short-w2', label: 'Deep brain first, short list · W2', only: ['local'] }]);
/** B5: the wording a pill holds for its run (the short-list pills only). Pure. */
export const pillWording = (a: ReplayArrangement): ToolWording | null => (a === 'deep-first-short' ? 'W0' : a === 'deep-first-short-w1' ? 'W1' : a === 'deep-first-short-w2' ? 'W2' : null);
/** P3: the pills offered for the seat. Pure. */
export const replayArrangementsFor = (seat: Pick<ReplaySeat, 'brain'>) => REPLAY_ARRANGEMENTS.filter(x => !x.only || x.only.includes(seat.brain));
/** P3: the arrangement a run truly uses: one not offered for the seat ("On-device decision first", once the paid model is
 *  chosen) is "As she is". Pure. */
export const offeredArrangement = (a: ReplayArrangement, seat: Pick<ReplaySeat, 'brain'>): ReplayArrangement => (replayArrangementsFor(seat).some(x => x.id === a) ? a : 'as-is');
/** P3: what a run sets for its own length (router/intents.ts setArrangementForRun). "As she is" holds the seat's live
 *  settings; "Deep brain first, with tools" the full list; A0: "On-device decision first" the older split, no tools. Pure. */
export function runSettings(a: ReplayArrangement, brain: DeepSeatBrain) {
  const w = pillWording(a);
  if (w) return { arrangement: 'deep-first' as const, deepTools: true, toolList: 'short' as const, wording: w };   // B5
  if (a === 'on-device-first') return { arrangement: 'split' as const, deepTools: false, toolList: LIVE_DEEP_TOOL_LIST[brain] };
  if (a === 'deep-first') return { arrangement: 'deep-first' as const, deepTools: true, toolList: 'full' as const };
  /* v6.8.8.9 s8 (0.3). Cause (Ty's 12-18 replay, "As she is", 17 of 30 for Gemma and 20 for Qwen against 26 to 28 with her
     tools an hour earlier): for the local seat this read the tables (no tools, the on-device decision first), not his switch
     "uses her tools", which was on. "As she is" now holds what a live turn reads (router/intents.ts liveSeatSettings). */
  return { ...liveSeatSettings(brain), toolList: LIVE_DEEP_TOOL_LIST[brain] };
}
/* v6.8.8.8 s1 (B4): by the arrangement the run will truly use: "As she is" with a seat whose live arrangement is deep brain
   first (the paid model since v6.8.8.7 L1) asks every sentence too (12-09: the line said about 24 where all 28 were asked). */
/* A0: read from the settings the run will hold (deep brain first asks every sentence). */
export const replayCalls = (a: ReplayArrangement, seat: Pick<ReplaySeat, 'brain'> = replaySeat()) => (runSettings(offeredArrangement(a, seat), seat.brain).arrangement === 'deep-first' ? REPLAY_TURNS.length : Math.round(REPLAY_TURNS.length * 0.85));
/* v6.8.8.7 s4 (M3): the run holds its arrangement whoever sits in the deep seat: the private cloud, or the paid model while
   "Apple + Paid Cloud" is selected. The line above the button says which brain that is and what the run will cost: calls
   of the private cloud's allowance, or dollars from the model's price record (about this size of prompt and answer: the
   replay's prompts carry her persona, memory and the conversation; a spoken answer is short). */
export const REPLAY_PAID_INPUT_CHARS = 12_000, REPLAY_PAID_OUTPUT_TOKENS = 600;
export interface ReplaySeat { brain: DeepSeatBrain; name: string; model: string | null; usdEach: number | null }
/** Who sits in the deep seat for the run, and a paid answer's price by its record. D3: the local seat (Qwen) when his Deep
 *  brain is Qwen and no paid model is chosen; it is named by its profile (scripts/local-models.json). */
export function replaySeat(): ReplaySeat {
  const c = paidChoice(), m = c ? paidModelOf(c.model) : undefined;
  if (!m && deepSeatNow() === 'local') { const l = seatedLocalModel(); return { brain: 'local', name: l.label + ' on this Mac', model: l.id, usdEach: null }; }   // v6.8.8.9 s4 (G3): the profile in the seat
  if (!m) return { brain: 'pcc', name: "Apple's private cloud", model: null, usdEach: null };
  const usdEach = estimateTextRequestUsd({ inputChars: REPLAY_PAID_INPUT_CHARS, maxOutputTokens: REPLAY_PAID_OUTPUT_TOKENS, rate: priceFor(m.provider, m.id).rate });
  return { brain: 'paid', name: m.label, model: m.id, usdEach };
}
/* v6.8.8.8 s1 (B4). Cause (12-08): Ty ran the replay on the wrong brain once; the choice of brain lives on another page (the
   brain cards), and the line under the pills said it in the middle of a sentence. Now one line directly above the button,
   in the brain's own colour, names the brain first, then the arrangement, then what the run will spend; the result and
   its export carry the same words. */
/** "This run: Apple's private cloud · As she is · about 24 private-cloud calls", or with a paid model "This run: Claude
 *  Sonnet 5.5 · Deep brain first, with tools · about $0.30". Pure over the seat. */
export function replayRunLine(a: ReplayArrangement, seat: ReplaySeat, /** 0.2: silent (the default) or spoken */ silent = true): string {
  const how = REPLAY_ARRANGEMENTS.find(x => x.id === offeredArrangement(a, seat))?.label ?? 'As she is', n = replayCalls(a, seat);
  const cost = seat.brain === 'local' ? '0 private-cloud calls' : seat.brain === 'paid' ? (seat.usdEach == null ? 'its price is not in its record' : `about $${(seat.usdEach * n).toFixed(2)}`) : `about ${n} private-cloud calls`;
  // s8 (0.3): the local seat's line says whether the run holds her tools (the clouds' arrangements always do).
  const tools = seat.brain === 'local' ? ` · tools ${runSettings(offeredArrangement(a, seat), 'local').deepTools ? 'on' : 'off'}` : '';
  return `This run: ${seat.name} · ${how}${tools} · ${silent ? 'silent' : 'spoken'} · ${cost}`;
}
/** What the run will spend and what the account has left, in words; and whether it may start (A4). With the paid model in
 *  the seat no private-cloud call is planned, so the account is not asked (M3). */
export async function replayPlan(a: ReplayArrangement, plan: typeof planPccCalls = planPccCalls, seat: ReplaySeat = replaySeat()): Promise<PccPlan> {
  if (seat.brain === 'local') return { allowed: true, why: null, line: 'It runs on this Mac: 0 private-cloud calls.' };   // D3
  if (seat.brain === 'paid') return { allowed: true, why: null, line: 'It spends money on your own key, not the private cloud\'s allowance.' };
  const p = await plan({ purpose: 'checkup', planned: replayCalls(a, seat) });
  return p ?? { allowed: false, why: 'no-account', line: "LocAI could not read its account of private-cloud calls, so the replay does not start." };
}

export interface ReplayResult { progress: SpeedScriptProgress; since: number; records: ReplayRecord[]; judged: ReplayJudged[]; errandsCancelled: number;
  /** v6.8.8.7 s5 (L5): the memories the run kept, withdrawn when it ended. */ memoriesWithdrawn: number;
  /** v6.8.8.8 s5 (Z2): their keeps' action records, marked withdrawn; (Z3) the timers it set, cancelled. */ actionsWithdrawn: number; timersCancelled: number;
  /** v6.8.8.8 s1 (B4): the run's own line as it was said above the button when it started, and the seat it named. */ runLine: string; runSeat: ReplaySeat;
  /** v6.8.8.8 s2 (P5): its private-cloud calls, and how many Apple on this Mac answered alone in the last "As she is" run (none with the paid model in the seat). */ allowance: ReplayAllowance | null;
  /** v6.8.8.9 s10 (Z3): the sentences another local model answered (its worker said so), left out of `judged`: not scored. */ notScored: string[] }
export interface ReplayDeps {
  run?: typeof runSpeedScript; turns?: () => Promise<{ turns: ReplayRecord[] }>; flush?: () => Promise<void>;
  putRow?: (row: Record<string, unknown>) => Promise<unknown>; closeErrand?: (id: string) => Promise<unknown>; now?: () => number; ownerName?: string; endOverride?: typeof endPccOverride;
  /** L5: the memory store's list (deleted ones left out) and its removal. */ memories?: () => Promise<TaiMemory[]>; removeMemory?: (id: string) => Promise<boolean>;
  /** P5: the replay runs LocAI keeps (their rows), to find the last "As she is" run. */ runs?: () => Promise<{ runs: Array<Record<string, unknown>> }>;
  /** v6.8.8.8 s5 (Z2): marks the keeps' action records withdrawn (capabilities/actionRecords.ts). */ withdrawActions?: typeof withdrawActions;
  /** v6.8.8.8 s5 (Z3): the timers running now, and their cancel. */ timers?: () => Promise<TaiTimer[] | null>; cancelTimer?: (id: string) => Promise<unknown>;
}

/** The run's row for the telemetry store (numbers and states only). A0: its marks say what the run truly held (deep brain
 *  first, the short list, the on-device decision first), read from its settings, so "As she is" on the private cloud is
 *  marked deep-first with the short list. Pure. */
export function replayRow(startedAt: number, p: Pick<SpeedScriptProgress, 'state' | 'done' | 'total'> & Partial<Pick<SpeedScriptProgress, 'code'>>, endedAt: number | null, arrangement?: ReplayArrangement, /** 0.2 */ silent?: boolean) {
  const brain = replaySeat().brain, paid = brain === 'paid', held = arrangement ? runSettings(arrangement, brain) : null;   // D3: the seat the run holds
  return { id: `replay-${startedAt}`, kind: 'probe', suiteId: REPLAY_SUITE, at: startedAt, event: 'replay-run', runId: `replay-${startedAt}`, source: 'checkup', state: p.state, ...(p.state === 'failed' ? { failCode: failCodeOf(p.code) } : {}),
    metrics: { startedAt, ...(endedAt != null ? { endedAt } : {}), done: p.done, total: p.total, ...(held?.arrangement === 'deep-first' ? { deepFirst: 1 } : {}), ...(held?.arrangement === 'deep-first' && held.deepTools && held.toolList === 'short' ? { shortList: 1 } : {}),
      ...(held?.arrangement === 'split' ? { onDeviceFirst: 1 } : {}), ...(paid ? { paidSeat: 1 } : {}), ...(brain === 'local' ? { localSeat: 1 } : {}),
      ...(held && 'wording' in held && held.wording ? { wording: Number(held.wording.slice(1)) } : {}), ...(silent ? { silent: 1 } : {}) } };   // B5: 0, 1 or 2; 0.2
}
/** v6.8.8.9 s4 (0.2): a failed run's code for its row (and the `replay` receipt): upper case letters, digits and _ only, at
 *  most 40; UNKNOWN when it gave none. Pure. */
export const failCodeOf = (code: string | undefined): string => { const c = String(code ?? '').toUpperCase().replace(/[^A-Z0-9_]/g, '_').slice(0, 40); return c || 'UNKNOWN'; };
/** The errands the replay's own sentences started (each once). Pure. */
export function replayErrands(records: readonly ReplayRecord[], since: number): string[] {
  const texts = new Set(REPLAY_TURNS.map(t => t.text.trim().toLowerCase()));
  const ids = records.filter(r => r.at >= since && texts.has(String(r.text?.prompt ?? '').trim().toLowerCase()))
    .map(r => (r.route as { errand?: { id?: unknown } } | null | undefined)?.errand?.id).filter((x): x is string => typeof x === 'string' && !!x);
  return [...new Set(ids)];
}

/* v6.8.8.7 s5 (L5, Ty 12-09). Cause: the store's replay window removes what it let in when it closes (memory.mjs), but a
   keep it did not record stayed in Ty's Memory: a correction's replacement, a keep that finished after the window closed,
   one past its limit. The replay itself now withdraws, in the finally that withdraws its errands, every memory it kept:
   each memory its own sentences' records name as kept or corrected, and every memory written from his ask (tai-learned)
   between the run's start and its end (inside the replay window no other keep of hers is let in). A memory that was
   already there (a duplicate, `already`) is never touched. */
/** The memories the run kept, each once. Pure. */
export function replayMemories(records: readonly ReplayRecord[], since: number, memories: readonly TaiMemory[], until: number): string[] {
  const texts = new Set(REPLAY_TURNS.map(t => t.text.trim().toLowerCase()));
  const named = records.filter(r => r.at >= since && texts.has(String(r.text?.prompt ?? '').trim().toLowerCase()))
    .map(r => (r.route as { kept?: { outcome?: unknown; memoryId?: unknown } } | null | undefined)?.kept)
    .filter(k => (k?.outcome === 'kept' || k?.outcome === 'corrected') && typeof k.memoryId === 'string' && !!k.memoryId).map(k => k!.memoryId as string);
  const written = memories.filter(m => !m.deletedAt && m.source === 'tai-learned' && m.createdAt >= since && m.createdAt <= until).map(m => m.id);
  return [...new Set([...named, ...written])];
}

/** Z2: which action records are the keeps of the withdrawn memories: `memory.remember`, on a turn one of them names
 *  (`turn:<id>` in its sources), or attempted inside the run's window (where no other keep of his is let in). Pure. */
export function keepRecordOf(memories: readonly TaiMemory[], withdrawnIds: readonly string[], since: number, until: number): (r: ActionRecord) => boolean {
  const ids = new Set(withdrawnIds), turns = new Set(memories.filter(m => ids.has(m.id)).flatMap(m => (m.sourceRefs ?? []).map(s => /^turn:(.+)$/.exec(String(s))?.[1]).filter((x): x is string => !!x)));
  return (r) => r.capabilityId === 'memory.remember' && ((!!r.turnId && turns.has(r.turnId)) || (r.attemptedAt >= since && r.attemptedAt <= until));
}
/** Run the replay, judge it, and leave nothing behind. Never throws; Stop (the signal) ends it. */
export async function runConversationReplay(o: { signal?: AbortSignal; onProgress?: (p: SpeedScriptProgress) => void; deps?: ReplayDeps; arrangement?: ReplayArrangement;
  /** v6.8.8.7 s3 (F3): the run was granted on Ty's "Run it anyway"; its grant ends with it. */ override?: boolean;
  /** v6.8.8.9 s3 (0.2): her answers shown, not spoken (the default). */ silent?: boolean } = {}): Promise<ReplayResult> {
  const d = o.deps ?? {}, now = d.now ?? (() => Date.now()), since = now();
  const putRow = d.putRow ?? putBenchRun, silent = o.silent !== false;
  const runSeat = replaySeat(), arrangement = offeredArrangement(o.arrangement ?? 'as-is', runSeat), runLine = replayRunLine(arrangement, runSeat, silent);   // B4: the words he saw above the button
  await putRow(replayRow(since, { state: 'running', done: 0, total: REPLAY_TURNS.length }, null, arrangement, silent)).catch(() => undefined);
  // J3: this run's arrangement, for this run only; the live settings are back the moment it ends, however it ends.
  /* v6.8.8.7 s4 (M5): "As she is" holds today's live settings for the seat in use, so Ty's trial (if on) never colours it. */
  const seat = deepSeatNow();
  setArrangementForRun(runSettings(arrangement, seat));   // P3: each pill's arrangement and list, for this run only
  let progress: SpeedScriptProgress;
  /* v6.8.8.7 s5 (F4): a replay leaves no errand open when it ends, however it ends (finished, stopped or failed): the
     errands its own sentences started are withdrawn here, and no errand question waits for his next turn. */
  let records: ReplayRecord[] = [], allRecords: ReplayRecord[] = [], errandsCancelled = 0, memoriesWithdrawn = 0, actionsWithdrawn = 0, timersCancelled = 0;
  replayStarted({ silent });   // U3: her standing speech waits until the replay ends (telemetry/replayGate.ts); 0.2: silent or spoken
  try { progress = await (d.run ?? runSpeedScript)({ part: 'replay', signal: o.signal, onProgress: o.onProgress }); }
  finally {
    setArrangementForRun(null); if (o.override) await (d.endOverride ?? endPccOverride)('replay'); invalidatePccAccount();
    await (d.flush ?? flushTelemetry)().catch(() => undefined);
    allRecords = (await (d.turns ?? (() => telemetryTurns(1000) as unknown as Promise<{ turns: ReplayRecord[] }>))().catch(() => ({ turns: [] as ReplayRecord[] }))).turns ?? [];   // P5: 1000, so the last "As she is" run is in them
    records = allRecords.filter(r => r.at >= since);
    for (const id of replayErrands(records, since)) if (await (d.closeErrand ?? ((x: string) => errandClose(x, 'cancelled', 'tia')))(id).then(() => true, () => false)) errandsCancelled++;
    clearErrandQuestions();
    // L5: and every memory it kept.
    const kept = (await (d.memories ?? (() => memoryList({ limit: 10000 })))().catch(() => [] as TaiMemory[])) ?? [];
    const until = now(), withdrawn: string[] = [];
    for (const id of replayMemories(records, since, kept, until)) if (await (d.removeMemory ?? memoryRemove)(id).then(r => r !== false, () => false)) { memoriesWithdrawn++; withdrawn.push(id); }
    // Z2: and each withdrawn keep's own action record (by the turn the memory names, or attempted inside the run's window).
    actionsWithdrawn = (d.withdrawActions ?? withdrawActions)(keepRecordOf(kept, withdrawn, since, until), 'A conversation replay kept this and withdrew it when it ended.');
    /* Z3. Cause (12-11: a reminder Ty did not set led his first turn): nothing a test makes may come due in his conversation.
       A timer the replay's sentences set waits for the replay to end (telemetry/replayGate.ts) and would then ring in his
       conversation; every timer set inside the run's window is cancelled, as its errands are withdrawn. */
    for (const t of (await (d.timers ?? readTimers)().catch(() => null)) ?? []) if (t.setAt >= since && t.setAt <= until && await (d.cancelTimer ?? ((id: string) => cancelTimer({ id })))(t.id).then(() => true, () => false)) timersCancelled++;
    replayEnded();
  }
  await putRow(replayRow(since, progress, now(), arrangement, silent)).catch(() => undefined);
  /* v6.8.8.9 s10 (Z3). Cause (Ty's close-9 run of 12-19): a model seated for a check was swapped under it and rows were scored
     under the wrong model's name. A sentence any of whose records another local model answered (its worker's own profile,
     route.localModelAsked) is not scored: it leaves `judged`, and the result names it. */
  const byOther = new Set(REPLAY_TURNS.filter(t => records.some(r => answeredByOtherModel(r) && String(r.text?.prompt ?? '').trim().toLowerCase() === t.text.trim().toLowerCase())).map(t => t.id));
  const judged = judgeReplay(records, REPLAY_TURNS, { ownerName: d.ownerName ?? PERSONA_RECORD.boss.name, since }).filter(j => !byOther.has(j.id));
  // P5: what the run spent of the private cloud's allowance, beside the last "As she is" run (the private cloud's seat only).
  let allowance: ReplayAllowance | null = null;
  if (runSeat.brain === 'pcc') {
    const rows = (await (d.runs ?? (() => benchRuns(REPLAY_SUITE)))().catch(() => ({ runs: [] }))).runs ?? [], ref = asIsRunBefore(rows, since);
    const refRecords = ref ? allRecords.filter(r => r.at >= ref.startedAt && r.at <= (ref.endedAt ?? since) + 60_000 && r.at < since) : [];
    allowance = allowanceOf(records, REPLAY_TURNS, since, ref && refRecords.length ? { records: refRecords, since: ref.startedAt } : null);
  }
  return { progress, since, records, judged, errandsCancelled, memoriesWithdrawn, actionsWithdrawn, timersCancelled, runLine, runSeat, allowance, notScored: [...byOther] };
}
/** Z3: a turn record answered by another local model than the one the page asked for (its worker's own profile). Pure. */
export const answeredByOtherModel = (r: { route?: unknown } | null | undefined): boolean => typeof (r?.route as { localModelAsked?: unknown } | null | undefined)?.localModelAsked === 'string';
/** Z3: the line under a replay's result when sentences were not scored. Pure. */
export const notScoredLine = (n: number): string | null => (n > 0 ? `${n} ${n === 1 ? 'sentence was' : 'sentences were'} answered by another model than the one seated for this run, and ${n === 1 ? 'is' : 'are'} not scored.` : null);

/** Ty's export: one CSV line per sentence (the sentence, her reply, who answered, the deep brain and why, each check). */
export const replayExport = (r: Pick<ReplayResult, 'judged' | 'records' | 'since'> & Partial<Pick<ReplayResult, 'runLine'>>): string => replayCsv(r.judged, r.records, REPLAY_TURNS, { since: r.since, ...(r.runLine ? { runLine: r.runLine } : {}) });
