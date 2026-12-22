// ── insights/checkRunStore.ts (v6.8.8.11 session 5, Gate C4; Ty 12-22, locked) — the one check run, kept by LocAI, not by a page ──
//
// Cause: a check-up's run and a conversation replay's lived in the Check-up page's own React state (insights/useCheckRun.ts and
// ConversationReplay.tsx), each with an effect that aborted the run when its component went away. Changing the tab, or anything
// that unmounted the page, ended a replay minutes in. The run lives here now, in a module the page only reads: nothing a page does
// ends it. Only his Stop does, or the run itself finishing or failing.
//
// The rules of a run are as they were (v6.8.8.9 s9, K1 and K2): nothing starts without his click; every run is her as she is set up
// now; a check-up asks the launcher for the brain's subjects, a replay seats the brain for its run (insights/runSeat.ts) and holds
// the local seat; All runs one brain after another. Her answers are shown, not spoken, unless he turns Spoken on. While it runs her
// stage and Mini TIA show it (jobs/background.ts), from any page, with its Stop.
import { evalsCancel, evalsDismiss, evalsList, evalsProgress, evalsRun, evalsStatus, type EvalProgress, type EvalsList, type EvalsStatus } from './client';
import { ALL, type CheckBrain, type CheckId } from './checkPlan';
import { seatForRun } from './runSeat';
import { holdSeat, seatHeldLine } from '../brains/seatHold';   // v6.8.8.9 s10 (Z3)
import { replayCalls, runConversationReplay, type ReplayArrangement, type ReplayDeps, type ReplayResult } from '../telemetry/replay';
import { overridePccCalls, type planPccCalls, type PccPlan } from '../brains/pccAccount';
import { PCC_ID } from '../brains/brainList';
import type { SpeedScriptProgress } from '../telemetry/speedScript';
import { endBackground, markBackground } from '../jobs/background';   // v6.8.8.11 s2 (Gate A)

export const CHECK_PROGRESS_EVERY_MS = 1500;
/** One finished (or stopped) run for one brain: what the result cards show, one card per brain (K4). */
export interface BrainRun { check: CheckId; brainId: string; name: string; at: number; state: 'done' | 'stopped' | 'failed'; checkup?: EvalProgress; replay?: ReplayResult;
  /** v6.8.8.10 s2 (0.4): the local profile the check-up ran on (its export's file name names it) */ localModel?: string }
export interface CheckRunDeps {
  runReplay?: typeof runConversationReplay; replayDeps?: ReplayDeps; seat?: typeof seatForRun; /** s10 (Z3) */ hold?: typeof holdSeat; everyMs?: number;
  plan?: typeof planPccCalls; override?: typeof overridePccCalls; now?: () => number;
}
export interface RunningNow { brainId: string; name: string; index: number; count: number; checkup?: EvalProgress; replay?: SpeedScriptProgress }
export interface CheckRunState {
  status: EvalsStatus | null; list: EvalsList | null; error: string | null;
  check: CheckId; picked: string; /** a replay's answers are spoken too (off by default) */ spoken: boolean;
  running: boolean; now: RunningNow | null; startedAt: number | null; runs: BrainRun[]; failed: EvalProgress | null; watched: EvalProgress | null; overrideLine: string | null;
  /** how many runs have ended since LocAI opened: the page reads its numbers again when it grows */ ended: number;
  /** Workbench › Try another arrangement: its own choices and last result (one run at a time with the checks above) */
  trial: { arrangement: ReplayArrangement; spoken: boolean; running: boolean; progress: SpeedScriptProgress | null; result: ReplayResult | null; overrideLine: string | null };
}
const FRESH: CheckRunState = Object.freeze({ status: null, list: null, error: null, check: 'quick', picked: ALL, spoken: false, running: false, now: null, startedAt: null, runs: [], failed: null, watched: null, overrideLine: null, ended: 0,
  trial: { arrangement: 'as-is', spoken: false, running: false, progress: null, result: null, overrideLine: null } }) as CheckRunState;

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
const NOT_ANSWERING = "LocAI isn't answering, so a check can't start right now.";
const sleep = (ms: number, signal: AbortSignal) => new Promise<void>(res => { const t = setTimeout(res, ms); signal.addEventListener('abort', () => { clearTimeout(t); res(); }, { once: true }); });
/** Where a run is, in words. Pure. */
export function progressLineOf(now: RunningNow | null, firstRun?: boolean): string | null {
  return !now ? null : `${now.count > 1 ? `${now.name} (${now.index} of ${now.count})` : now.name}: ${now.replay
    ? (now.replay.state === 'running' ? `sentence ${Math.min(now.replay.done + 1, now.replay.total)} of ${now.replay.total}…` : 'reading her answers…')
    : now.checkup ? (now.checkup.preparing || firstRun ? 'getting ready (first time only)…' : `${now.checkup.done} of ${now.checkup.total ?? now.checkup.steps?.reduce((n, s) => n + s.samples, 0) ?? '?'} questions…`) : 'starting…'}`;
}

export function createCheckRunner(deps: CheckRunDeps = {}) {
  let s: CheckRunState = FRESH, d = deps, stopper: AbortController | null = null, trialStopper: AbortController | null = null;
  const listeners = new Set<() => void>();
  /** Her stage and Mini say it from any page, with its Stop (the same words, count and start the card has). */
  const mark = () => {
    if (s.running) {
      const one = s.now?.replay ?? s.now?.checkup, total = one?.total ?? 0;
      const level = s.now && total > 0 ? (s.now.index - 1 + Math.min(1, one!.done / total)) / Math.max(1, s.now.count) : undefined;
      markBackground('checkup-running', { line: progressLineOf(s.now, s.status?.firstRun) ?? 'Starting.', since: s.startedAt, ...(level !== undefined ? { level } : {}), cancel: stop });
    } else if (s.trial.running) {
      const p = s.trial.progress;
      markBackground('checkup-running', { line: p && p.total > 0 ? `Trying another arrangement: sentence ${Math.min(p.done + 1, p.total)} of ${p.total}…` : 'Trying another arrangement.', since: s.startedAt, ...(p && p.total > 0 ? { level: Math.min(1, p.done / p.total) } : {}), cancel: stopTrial });
    } else endBackground('checkup-running');
  };
  const set = (patch: Partial<CheckRunState>) => { const was = s.running || s.trial.running; s = { ...s, ...patch }; if (was || s.running || s.trial.running) mark(); for (const f of [...listeners]) f(); };
  const setTrial = (patch: Partial<CheckRunState['trial']>) => set({ trial: { ...s.trial, ...patch } });
  const clock = () => (d.now ?? Date.now)();
  const busy = () => !!stopper || !!trialStopper;

  async function runOne(check: CheckId, spoken: boolean, b: CheckBrain, index: number, count: number, signal: AbortSignal, override: boolean): Promise<BrainRun> {
    const at = clock(), where = { brainId: b.id, name: b.name, index, count };
    set({ now: where });
    if (check === 'replay') {
      /* v6.8.8.9 s10 (Z3): a replay for a model on this Mac holds the seat for its run, so nothing else (keep-ready, the
         probe) can swap the model under it; another owner's hold stops the run before it seats anything. */
      const hold = b.id.startsWith('local:') ? await (d.hold ?? holdSeat)('replay') : { release: async () => undefined, held: false };
      if (!hold) throw new Error(seatHeldLine(null));   // shown as the run's error; nothing was seated
      const putBack = (d.seat ?? seatForRun)(b.id);
      try {
        const r = await (d.runReplay ?? runConversationReplay)({ signal, onProgress: p => set({ now: { ...where, replay: p } }), arrangement: 'as-is', silent: !spoken, ...(override && b.id === PCC_ID ? { override: true } : {}), ...(d.replayDeps ? { deps: d.replayDeps } : {}) });
        return { check, brainId: b.id, name: b.name, at, state: r.progress.state === 'finished' ? 'done' : r.progress.state === 'stopped' ? 'stopped' : 'failed', replay: r };
      } finally { putBack(); await hold.release(); }
    }
    let p = await evalsRun({ size: check, subjects: b.subjects, ...(b.localModel ? { localModel: b.localModel } : {}), ...(override && b.id === PCC_ID ? { override: true } : {}) });
    p = await follow(p, signal, x => set({ now: { ...where, checkup: x } }));
    if (p.state === 'failed') set({ failed: p });
    return { check, brainId: b.id, name: b.name, at, state: p.state === 'done' ? 'done' : p.state === 'failed' ? 'failed' : 'stopped', checkup: p, ...(b.localModel ? { localModel: b.localModel } : {}) };
  }
  /** Follows a check-up until it ends or he stops it (then the launcher is told). */
  async function follow(p: EvalProgress, signal: AbortSignal, at: (p: EvalProgress) => void): Promise<EvalProgress> {
    const next = progressReader(evalsProgress);
    at(p);
    while (p.state === 'running') {
      await sleep(d.everyMs ?? CHECK_PROGRESS_EVERY_MS, signal);
      if (signal.aborted) { await evalsCancel(p.runId).catch(() => undefined); return evalsProgress(p.runId).catch(() => ({ ...p, state: 'cancelled' as const })); }
      p = await next(p); at(p);
    }
    return p;
  }
  /** Reads what this Mac can check, and picks up a check-up that already runs (started before LocAI was reloaded, or by the probe):
   *  it is shown with its progress and its Stop, and nothing else starts until it ends. */
  async function refresh(): Promise<void> {
    try {
      const [status, list] = await Promise.all([evalsStatus(), evalsList()]);
      set({ status, list, failed: status.failed ?? null, ...(s.error === NOT_ANSWERING ? { error: null } : {}) });
      if (status.running) void watch(status.running);
    } catch { set({ error: NOT_ANSWERING }); }
  }
  async function watch(first: EvalProgress): Promise<void> {
    if (busy()) return;
    if (first.state !== 'running') { set({ watched: first }); return; }
    const ac = stopper = new AbortController();
    set({ running: true, startedAt: first.startedAt ?? clock() });
    try {
      const p = await follow(first, ac.signal, x => set({ now: { brainId: '', name: 'A check-up', index: 1, count: 1, checkup: x } }));
      set({ watched: p, ...(p.state === 'failed' ? { failed: p } : {}) });
    } finally { stopper = null; set({ running: false, now: null, startedAt: null, ended: s.ended + 1 }); }
  }
  async function begin(chosen: readonly CheckBrain[], override: boolean): Promise<void> {
    if (busy() || !chosen.length) return;
    const ac = stopper = new AbortController(), { check, spoken } = s, order = [...chosen];
    set({ running: true, error: null, startedAt: clock() });
    try {
      for (let i = 0; i < order.length && !ac.signal.aborted; i++) {
        const b = order[i]!;
        const r = await runOne(check, spoken, b, i + 1, order.length, ac.signal, override).catch((e): BrainRun => { set({ error: String((e as Error)?.message ?? e) }); return { check, brainId: b.id, name: b.name, at: clock(), state: 'failed' }; });
        set({ runs: [r, ...s.runs.filter(x => !(x.check === r.check && x.brainId === r.brainId))] });
        if (r.state === 'stopped') break;
      }
    } finally { stopper = null; set({ running: false, now: null, startedAt: null, ended: s.ended + 1 }); }
  }
  /** The account's word on the private cloud's calls (`plan`) holds: a refused run does not start. */
  function start(chosen: readonly CheckBrain[], plan: PccPlan | null): void { if (plan && !plan.allowed) return; set({ overrideLine: null }); void begin(chosen, false); }
  /** M1 (Ty, 12-08): "Run it anyway" for the private cloud's calls when the checks' budget refuses them (never Apple's limit). */
  function runAnyway(chosen: readonly CheckBrain[], plan: PccPlan | null): void {
    if (busy() || !plan || plan.allowed || !plan.overridable) return;
    if (s.check !== 'replay') { void begin(chosen, true); return; }
    void (d.override ?? overridePccCalls)({ kind: 'replay', planned: replayCalls('as-is', { brain: 'pcc' }) }).then(g => {
      set({ overrideLine: g ? g.line : 'LocAI could not read its account of private-cloud calls, so the replay does not start.' });
      if (g?.granted) void begin(chosen, true);
    });
  }
  function stop(): void { stopper?.abort(); }
  async function dismissFailed(): Promise<void> { const id = s.failed?.runId; set({ failed: null }); if (id) await evalsDismiss(id).catch(() => undefined); }

  /* ── Workbench › Try another arrangement: the same replay under another arrangement, one run at a time with the checks ── */
  function beginTrial(run: typeof runConversationReplay, granted: boolean): void {
    if (busy()) return;
    const ac = trialStopper = new AbortController(), t = s.trial;
    set({ startedAt: clock(), trial: { ...t, running: true, result: null, progress: null } });
    void run({ signal: ac.signal, onProgress: p => setTrial({ progress: p }), arrangement: t.arrangement, silent: !t.spoken, ...(granted ? { override: true } : {}) })
      .then(r => setTrial({ result: r, progress: r.progress }), () => undefined).finally(() => { trialStopper = null; set({ startedAt: null, trial: { ...s.trial, running: false } }); });
  }
  function stopTrial(): void { trialStopper?.abort(); }

  return {
    get: () => s, subscribe: (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; },
    /** tests' stand-ins for this runner */ setDeps: (next: CheckRunDeps) => { d = next; },
    refresh, start, runAnyway, stop, dismissFailed, beginTrial, stopTrial, setTrial,
    setCheck: (check: CheckId) => set({ check }), setPicked: (picked: string) => set({ picked }), setSpoken: (spoken: boolean) => set({ spoken }),
    /** Tests only: ends whatever runs and forgets everything. */
    reset: () => { stopper?.abort(); trialStopper?.abort(); stopper = trialStopper = null; s = FRESH; endBackground('checkup-running'); for (const f of [...listeners]) f(); },
  };
}
export type CheckRunner = ReturnType<typeof createCheckRunner>;
/** LocAI's one runner: whatever page is open, or none. */
export const checkRunner: CheckRunner = createCheckRunner();
