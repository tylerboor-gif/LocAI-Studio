// ── useCheckRun.ts (v6.8.8.9 session 9, Gates K1 and K2) — the Check-up's one run: a check, a brain (or All), one Start, one Stop ──
// Board "Check-up › run a check". Nothing starts without his click. Every run is her as she is set up now and silent: a
// check-up asks the launcher's check-up for the brain's subjects; a replay seats the brain for its run (insights/runSeat.ts)
// under "As she is", her answers shown, not spoken. All runs the check's brains one after another; Stop ends the one
// running and starts no other. The run lives in the Check-up page (TaiModelsLens), so switching tabs never stops it.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { evalsCancel, evalsDismiss, evalsList, evalsProgress, evalsRun, evalsStatus, type EvalProgress, type EvalsList, type EvalsStatus } from '../../utils/tai/insights/client';
import { ALL, allOf, checkBrains, pickFor, runLine, type CheckBrain, type CheckId } from '../../utils/tai/insights/checkPlan';
import { seatForRun } from '../../utils/tai/insights/runSeat';
import { holdSeat, seatHeldLine } from '../../utils/tai/brains/seatHold';   // v6.8.8.9 s10 (Z3)
import { replayCalls, replayPlan, runConversationReplay, REPLAY_PAID_INPUT_CHARS, REPLAY_PAID_OUTPUT_TOKENS, type ReplayDeps, type ReplayResult, type ReplaySeat } from '../../utils/tai/telemetry/replay';
import { overridePccCalls, planPccCalls, type PccPlan } from '../../utils/tai/brains/pccAccount';
import { PCC_ID, type BrainEntry } from '../../utils/tai/brains/brainList';
import { paidModelOf } from '../../utils/tai/brains/paidChoice';
import { priceFor } from '../../utils/pricing';
import { estimateTextRequestUsd } from '../../utils/inferenceBroker';
import type { SpeedScriptProgress } from '../../utils/tai/telemetry/speedScript';
import { endBackground, markBackground } from '../../utils/tai/jobs/background';   // v6.8.8.11 s2 (Gate A)

export const CHECK_PROGRESS_EVERY_MS = 1500;
/** One finished (or stopped) run for one brain: what the result tabs show, one row or card per brain (K4). */
export interface BrainRun { check: CheckId; brainId: string; name: string; at: number; state: 'done' | 'stopped' | 'failed'; checkup?: EvalProgress; replay?: ReplayResult;
  /** v6.8.8.10 s2 (0.4): the local profile the check-up ran on (its export's file name names it) */ localModel?: string }
export interface CheckRunDeps {
  runReplay?: typeof runConversationReplay; replayDeps?: ReplayDeps; seat?: typeof seatForRun; /** s10 (Z3) */ hold?: typeof holdSeat; everyMs?: number;
  plan?: typeof planPccCalls; override?: typeof overridePccCalls; now?: () => number;
}
const PCC_SEAT: ReplaySeat = { brain: 'pcc', name: "Apple's private cloud", model: null, usdEach: null };
/* v6.8.8.11 s2 (Gate A). Cause: a progress read that failed kept the last answer ("running"), for ever. After the launcher
   restarted (it keeps a run in memory only) the card, and now her stage, said a check was running until the page was reloaded.
   A few missed reads are a busy launcher; this many in a row (about 15 s) is a run nobody has any more: it failed. */
export const CHECK_LOST_AFTER = 10;
export const CHECK_LOST_LINE = 'LocAI lost track of this check (its launcher restarted or stopped answering), so it is counted as not finished.';
/** Reads a run's progress; after CHECK_LOST_AFTER misses in a row the run reads as failed, with the reason. */
export function progressReader(read: (runId: string) => Promise<EvalProgress>): (p: EvalProgress) => Promise<EvalProgress> {
  let missed = 0;
  return async p => { try { const next = await read(p.runId); missed = 0; return next; } catch { return ++missed >= CHECK_LOST_AFTER ? { ...p, state: 'failed', reason: CHECK_LOST_LINE } : p; } };
}
const sleep = (ms: number, signal: AbortSignal) => new Promise<void>(res => { const t = setTimeout(res, ms); signal.addEventListener('abort', () => { clearTimeout(t); res(); }, { once: true }); });
/** The paid brain's dollars for one replay, from its price record (replay.ts replaySeat's estimate). Pure over the record. */
export function replayPaidUsd(brains: readonly BrainEntry[]): number | null {
  const p = brains.find(b => b.kind === 'paid' && b.key), m = p ? paidModelOf(p.key) : undefined;
  const rate = m ? priceFor(m.provider, m.id).rate : null;
  if (!rate) return null;
  const each = estimateTextRequestUsd({ inputChars: REPLAY_PAID_INPUT_CHARS, maxOutputTokens: REPLAY_PAID_OUTPUT_TOKENS, rate });
  return each == null ? null : each * replayCalls('as-is', { brain: 'paid' });
}

export function useCheckRun(visible: boolean, brains: readonly BrainEntry[], onFinished?: () => void, deps: CheckRunDeps = {}) {
  const [status, setStatus] = useState<EvalsStatus | null>(null);
  const [list, setList] = useState<EvalsList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [check, setCheck] = useState<CheckId>('quick');
  const [picked, setPicked] = useState<string>(ALL);
  const [running, setRunning] = useState(false);
  const [now, setNow] = useState<{ brainId: string; name: string; index: number; count: number; checkup?: EvalProgress; replay?: SpeedScriptProgress } | null>(null);
  const [runs, setRuns] = useState<BrainRun[]>([]);
  const [failed, setFailed] = useState<EvalProgress | null>(null);
  const [watched, setWatched] = useState<EvalProgress | null>(null);
  const [replayPccPlan, setReplayPccPlan] = useState<PccPlan | null>(null);
  const [overrideLine, setOverrideLine] = useState<string | null>(null);
  const stopper = useRef<AbortController | null>(null), current = useRef<string | null>(null);
  const finished = useRef(onFinished); finished.current = onFinished;
  const d = useRef(deps); d.current = deps;
  useEffect(() => () => stopper.current?.abort(), []);

  useEffect(() => {
    if (!visible) return;
    let live = true;
    Promise.all([evalsStatus(), evalsList()]).then(([s, l]) => { if (!live) return; setStatus(s); setList(l); setFailed(s.failed ?? null); if (s.running) void watch(s.running); })
      .catch(() => { if (live) setError("LocAI isn't answering, so a check can't start right now."); });
    return () => { live = false; };
  }, [visible]);

  const options = useMemo(() => checkBrains(check, { list, brains, replayPccCalls: replayCalls('as-is', { brain: 'pcc' }), replayPaidUsd: replayPaidUsd(brains) }), [check, list, brains]);
  const pick = pickFor(picked, options);
  const chosen = useMemo(() => (pick === ALL ? options : options.filter(b => b.id === pick)), [pick, options]);
  const withPcc = chosen.some(b => b.id === PCC_ID);
  // The private cloud's account for the run, said before he presses Start (A4): the check-up's from the launcher's list, the replay's asked.
  useEffect(() => {
    if (check !== 'replay' || !withPcc || running) return;
    let live = true; setReplayPccPlan(null);
    void replayPlan('as-is', d.current.plan ?? planPccCalls, PCC_SEAT).then(p => { if (live) setReplayPccPlan(p); });
    return () => { live = false; };
  }, [check, withPcc, running]);
  const pccPlan: PccPlan | null = !withPcc ? null : check === 'replay' ? replayPccPlan : (list?.privateCloud?.plan ? { why: null, ...list.privateCloud.plan } : null);

  const runOne = useCallback(async (b: CheckBrain, index: number, count: number, signal: AbortSignal, override: boolean): Promise<BrainRun> => {
    const at = (d.current.now ?? Date.now)();
    setNow({ brainId: b.id, name: b.name, index, count });
    if (check === 'replay') {
      /* v6.8.8.9 s10 (Z3): a replay for a model on this Mac holds the seat for its run, so nothing else (keep-ready, the
         probe) can swap the model under it; another owner's hold stops the run before it seats anything. */
      const hold = b.id.startsWith('local:') ? await (d.current.hold ?? holdSeat)('replay') : { release: async () => undefined, held: false };
      if (!hold) throw new Error(seatHeldLine(null));   // shown as the run's error; nothing was seated
      const putBack = (d.current.seat ?? seatForRun)(b.id);
      try {
        const r = await (d.current.runReplay ?? runConversationReplay)({ signal, onProgress: p => setNow({ brainId: b.id, name: b.name, index, count, replay: p }), arrangement: 'as-is', silent: true, ...(override && b.id === PCC_ID ? { override: true } : {}), ...(d.current.replayDeps ? { deps: d.current.replayDeps } : {}) });
        return { check, brainId: b.id, name: b.name, at, state: r.progress.state === 'finished' ? 'done' : r.progress.state === 'stopped' ? 'stopped' : 'failed', replay: r };
      } finally { putBack(); await hold.release(); }
    }
    let p = await evalsRun({ size: check, subjects: b.subjects, ...(b.localModel ? { localModel: b.localModel } : {}), ...(override && b.id === PCC_ID ? { override: true } : {}) });
    current.current = p.runId;
    const next = progressReader(evalsProgress);
    setNow({ brainId: b.id, name: b.name, index, count, checkup: p });
    while (p.state === 'running') {
      await sleep(d.current.everyMs ?? CHECK_PROGRESS_EVERY_MS, signal);
      if (signal.aborted) { await evalsCancel(p.runId).catch(() => undefined); p = await evalsProgress(p.runId).catch(() => ({ ...p, state: 'cancelled' as const })); break; }
      p = await next(p);
      setNow({ brainId: b.id, name: b.name, index, count, checkup: p });
    }
    current.current = null;
    if (p.state === 'failed') setFailed(p);
    return { check, brainId: b.id, name: b.name, at, state: p.state === 'done' ? 'done' : p.state === 'failed' ? 'failed' : 'stopped', checkup: p, ...(b.localModel ? { localModel: b.localModel } : {}) };
  }, [check]);

  /** A check-up already running when the page opened (started before, from here or by the probe): shown with its progress
   *  and its Stop, as one he starts here; nothing else starts until it ends. */
  const watch = useCallback(async (first: EvalProgress) => {
    if (stopper.current) return;
    if (first.state !== 'running') { setWatched(first); return; }
    const ac = new AbortController(); stopper.current = ac; setRunning(true);
    let p = first;
    const next = progressReader(evalsProgress);
    try {
      while (p.state === 'running') {
        setNow({ brainId: '', name: 'A check-up', index: 1, count: 1, checkup: p });
        await sleep(d.current.everyMs ?? CHECK_PROGRESS_EVERY_MS, ac.signal);
        if (ac.signal.aborted) { await evalsCancel(p.runId).catch(() => undefined); break; }
        p = await next(p);
      }
      if (p.state === 'failed') setFailed(p);
      setWatched(p);
    } finally { setRunning(false); setNow(null); stopper.current = null; if (first.state === 'running') finished.current?.(); }
  }, []);
  const begin = useCallback(async (override: boolean) => {
    if (running || stopper.current || !chosen.length) return;
    const ac = new AbortController(); stopper.current = ac;
    setRunning(true); setError(null);
    const order = [...chosen];
    try {
      for (let i = 0; i < order.length && !ac.signal.aborted; i++) {
        const r = await runOne(order[i]!, i + 1, order.length, ac.signal, override).catch((e): BrainRun => { setError(String((e as Error)?.message ?? e)); return { check, brainId: order[i]!.id, name: order[i]!.name, at: Date.now(), state: 'failed' }; });
        setRuns(rs => [r, ...rs.filter(x => !(x.check === r.check && x.brainId === r.brainId))]);
        if (r.state === 'stopped') break;
      }
    } finally { setRunning(false); setNow(null); stopper.current = null; finished.current?.(); }
  }, [running, chosen, runOne, check]);
  const start = useCallback(() => { if (pccPlan && !pccPlan.allowed) return; setOverrideLine(null); void begin(false); }, [begin, pccPlan]);
  /** M1 (Ty, 12-08): "Run it anyway" for the private cloud's calls when the checks' budget refuses them (never Apple's limit). */
  const runAnyway = useCallback(() => {
    if (running || !pccPlan || pccPlan.allowed || !pccPlan.overridable) return;
    if (check !== 'replay') { void begin(true); return; }
    void (d.current.override ?? overridePccCalls)({ kind: 'replay', planned: replayCalls('as-is', { brain: 'pcc' }) }).then(g => {
      setOverrideLine(g ? g.line : 'LocAI could not read its account of private-cloud calls, so the replay does not start.');
      if (g?.granted) void begin(true);
    });
  }, [running, pccPlan, check, begin]);
  const stop = useCallback(() => stopper.current?.abort(), []);
  const dismissFailed = useCallback(async () => { const id = failed?.runId; setFailed(null); if (id) await evalsDismiss(id).catch(() => undefined); }, [failed]);

  const progressLine = !now ? null : `${now.count > 1 ? `${now.name} (${now.index} of ${now.count})` : now.name}: ${now.replay
    ? (now.replay.state === 'running' ? `sentence ${Math.min(now.replay.done + 1, now.replay.total)} of ${now.replay.total}…` : 'reading her answers…')
    : now.checkup ? (now.checkup.preparing || status?.firstRun ? 'getting ready (first time only)…' : `${now.checkup.done} of ${now.checkup.total ?? now.checkup.steps?.reduce((n, s) => n + s.samples, 0) ?? '?'} questions…`) : 'starting…'}`;
  const lastCheckup = runs.find(r => r.checkup)?.checkup ?? watched ?? status?.last ?? null;
  /* v6.8.8.11 s2 (Gate A): while a run goes on, her stage shows it (Check-up running): the words, count, start and Stop this
     page already has. The page stays mounted when he leaves it (App's KeepAlive), so the run and its mark go on. */
  const startedAt = useRef<number | null>(null);
  useEffect(() => {
    if (!running) { startedAt.current = null; endBackground('checkup-running'); return; }
    startedAt.current ??= now?.checkup?.startedAt ?? (d.current.now ?? Date.now)();
    const one = now?.replay ?? now?.checkup, total = one?.total ?? 0;
    const level = now && total > 0 ? (now.index - 1 + Math.min(1, one!.done / total)) / Math.max(1, now.count) : undefined;
    markBackground('checkup-running', { line: progressLine ?? 'Starting.', since: startedAt.current, ...(level !== undefined ? { level } : {}), cancel: stop });
  }, [running, now, progressLine, stop]);
  useEffect(() => () => endBackground('checkup-running'), []);
  return { status, list, error, check, setCheck, picked: pick, setPicked, options, all: allOf(options), line: runLine(check, pick, options), start, stop, running, now, progressLine, runs, lastCheckup, failed, dismissFailed, pccPlan, runAnyway, overrideLine };
}
export type CheckRun = ReturnType<typeof useCheckRun>;
