import { putBenchRun } from '../telemetry/client';

export type HandsEvent = 'intent' | 'receipt' | 'started' | 'observed' | 'proposed' | 'approved' | 'dispatch' | 'result' | 'reconciled' | 'mail' | 'paused' | 'step' | 'denied' | 'restored' | 'camera-request' | 'camera-on' | 'camera-off' | 'gesture-sample' | 'gesture-accepted'
  /* v6.8.7.3 D7, the replicator (numbers and flags only; the pickup-b probes read these) */ | 'replica-standby' | 'replica-lift' | 'replica-spot' | 'replica-gesture' | 'replica-look'
  /* v6.8.7.3 Desk Lab rework (deskProtocol.ts DeskRecords; the desk-1 probes read these) */ | 'desk-calibrated' | 'desk-sample' | 'desk-relearn' | 'desk-object' | 'desk-select' | 'desk-lift' | 'desk-hold' | 'desk-debug' | 'desk-replay' | 'desk-tai' | 'desk-look' | 'desk-decision' | 'desk-highlight' | 'desk-side' | 'desk-name'
  /* v6.8.8 D0, only with the Desk Lab's measuring switch on (desk-3-capture-measure reads it) */ | 'desk-side-measure'
  /* v6.8.8 D1, guided capture and the turntable (the probe stage desk-3 reads them) */ | 'desk-capture' | 'desk-turntable'
  /* v6.8.8 D2, every open-hand move that started on the copy (the probe stage desk-3, part handling, reads it) */ | 'desk-shove'
  /* v6.8.8 D2, Mini TAI's placements counted (TaiAppHost from tai/dockStats.ts; desk-3 part dock reads it) */ | 'tai-dock'
  /* v6.8.8.1 Gate D: a 3D copy drawn (its Gaussians, load time and frame rate beside the hand tracker's) and turned */ | 'desk-shape' | 'desk-orient';
/* v6.8.7.4 D0: the two once-a-second readings (`gesture-sample`, `desk-sample`) used to be a stored row each: two rows a
 * second for as long as the Desk Lab ran (479 in one of Ty's sessions). They are now kept in the page and stored together
 * as one `sample-batch` row every ten seconds, and when the camera stops or the page is hidden. The probes that read them
 * unpack a batch back into its seconds (`sourceRows`, scripts/probe/probes/hands-workspace-evidence.mjs). */
export const SAMPLE_BATCH_MS = 10_000;
const BATCHED: ReadonlySet<HandsEvent> = new Set<HandsEvent>(['gesture-sample', 'desk-sample']);
type Suite = 'hands-workspace' | 'hands-native';
let batch: { runId: string; suiteId: Suite; samples: Array<{ event: HandsEvent; at: number; metrics: Record<string, number | boolean> }>; timer: ReturnType<typeof setTimeout> | null } | null = null;
function batchSample(event: HandsEvent, runId: string, metrics: Record<string, number | boolean>, suiteId: Suite) {
  if (batch && (batch.runId !== runId || batch.suiteId !== suiteId)) flushHandsSamples();
  batch ??= { runId, suiteId, samples: [], timer: null };
  batch.samples.push({ event, at: Date.now(), metrics });
  batch.timer ??= setTimeout(flushHandsSamples, SAMPLE_BATCH_MS);
}
/** Store the seconds collected so far as one row. Nothing collected: nothing stored. */
export function flushHandsSamples(): void {
  const b = batch; batch = null;
  if (!b) return;
  if (b.timer) clearTimeout(b.timer);
  if (!b.samples.length) return;
  const source = typeof __LOCAI_SOURCE__ === 'undefined' ? { commit: 'unknown', tree: 'unknown', dirty: true } : __LOCAI_SOURCE__;
  void putBenchRun({ id: `hands-${crypto.randomUUID()}`, kind: 'probe', suiteId: b.suiteId, at: b.samples[b.samples.length - 1]!.at, event: 'sample-batch', runId: b.runId, source, metrics: { samples: b.samples.length }, samples: b.samples }).catch(() => null);
}
if (typeof addEventListener === 'function') addEventListener('pagehide', flushHandsSamples);

/** Existing local telemetry store, fixed labels/numbers only. No image, terms or owner text. */
export function emitHandsEvent(event: HandsEvent, runId: string, metrics: Record<string, number | boolean> = {}, suiteId: 'hands-workspace' | 'hands-native' = 'hands-workspace') {
  if (BATCHED.has(event)) { batchSample(event, runId, metrics, suiteId); return Promise.resolve(null); }
  if (event === 'camera-off') flushHandsSamples();   // the run's last seconds are stored before its end
  const source = typeof __LOCAI_SOURCE__ === 'undefined' ? { commit: 'unknown', tree: 'unknown', dirty: true } : __LOCAI_SOURCE__;
  const row = { id: `hands-${crypto.randomUUID()}`, kind: 'probe', suiteId, at: Date.now(), event, runId, source, metrics };
  return putBenchRun(row).catch(() => null); // Missing evidence stays UNKNOWN; an outage never authorizes another action.
}

/* ── v6.8.7.1 D4: the one execution view ─────────────────────────────────────────────────────────────────────────────
 * What TIA is doing right now, for MiniTAI, TAI Activity and voice supervision. One in-memory object (no new store):
 * the durable record of each step is the Activity ledger (hands/activity.ts). Captions here are TIA's summary; proof is
 * the frame LocAI captured (frameId), never anything TIA wrote. */
export type ExecutionState = 'working' | 'waiting-approval' | 'paused' | 'stopped' | 'done' | 'uncertain';
export interface ExecutionBox { x: number; y: number; w: number; h: number }
export interface ExecutionView {
  taskId: string; actor: 'TAI'; goal: string; step: number; caption: string;
  environment: 'browser' | 'native-window'; origin: string; title: string; state: ExecutionState;
  frameId: string | null; frameAt: number | null; highlight: ExecutionBox | null; updatedAt: number;
  /** v6.8.8.8 s10 (H7): what her hands are doing in his app, for the stage's action look (absent: no hands act). */
  act?: 'type' | 'press';
}
let execution: ExecutionView | null = null;
const executionListeners = new Set<() => void>();
export const currentExecution = (): ExecutionView | null => execution;
export function subscribeExecution(fn: () => void): () => void { executionListeners.add(fn); return () => { executionListeners.delete(fn); }; }
/** Publish a change to the current task (a new taskId replaces the view). Returns the view now shown. */
export function publishExecution(patch: Partial<ExecutionView> & { taskId: string }): ExecutionView {
  const base: ExecutionView = execution && execution.taskId === patch.taskId ? execution
    : { taskId: patch.taskId, actor: 'TAI', goal: '', step: 0, caption: '', environment: 'browser', origin: '', title: '', state: 'working', frameId: null, frameAt: null, highlight: null, updatedAt: 0 };
  execution = { ...base, ...patch, actor: 'TAI', updatedAt: Date.now() };
  changedExecution();
  return execution;
}
export function clearExecution(taskId?: string) {
  if (taskId && execution?.taskId !== taskId) return;
  execution = null;
  changedExecution();
}
/** A task that ended without saying how (an error, Stop between steps) is shown as stopped, not left working. */
export function settleExecution(taskId: string, caption = 'Stopped.'): void {
  if (execution?.taskId === taskId && execution.state === 'working') publishExecution({ taskId, state: 'stopped', caption });
}

/* ── v6.8.8.6 Gate V (V1): one working state ───────────────────────────────────────────────────────────────────────────
 * Ty, 12-02: "TIA should show her 'working' visual state when she is doing a job like this." The view above is one slot:
 * the browser task Mini TIA and the live view show. Her other long jobs (gathering a model's facts, writing minutes, a
 * Hub job she started, practice and the sleep pass, a mail, reminders, contacts or calendar read, "save this") mark
 * themselves here, beside it, through the same listeners. `currentWork()` is what she is working on now: the working
 * view first, else the newest job; null when nothing is. The stage and Mini TIA show the look of a turn's "doing"
 * (`processing`) while it is not null (TaiCompanion's `working`). In memory only; nothing is stored. */
export interface WorkingNow { id: string; caption: string; since: number }
const jobs = new Map<string, { caption: string; since: number }>();
let working: WorkingNow | null = null, inFront: WorkingNow | null = null;
/** v6.8.8.11 s2 (Gate A, Ty 12-22: no background text in the stage's corner). Work that goes on by itself beside the conversation: a
 *  Hub job of hers, a model's facts being gathered. */
const beside = (id: string): boolean => /^(?:hub|packet):/.test(id);
function changedExecution() {
  const e = execution && execution.state === 'working' ? { id: execution.taskId, caption: execution.caption || execution.goal, since: execution.updatedAt } : null;
  const newest = (only: (id: string) => boolean) => { let n: WorkingNow | null = e; if (!n) for (const [id, j] of jobs) if (only(id) && (!n || j.since >= n.since)) n = { id, caption: j.caption, since: j.since }; return n; };
  const next = newest(() => true), front = newest(id => !beside(id));
  // The same object while nothing a reader shows has changed (useSyncExternalStore compares snapshots by reference).
  const same = (a: WorkingNow | null, b: WorkingNow | null) => (a && b ? a.id === b.id && a.caption === b.caption : a === b);
  if (!same(next, working)) working = next;
  if (!same(front, inFront)) inFront = front;
  for (const fn of [...executionListeners]) { try { fn(); } catch { /* a view */ } }
}
export const currentWork = (): WorkingNow | null => working;
/** The same, without the work that goes on beside the conversation: a Hub job begun since never hides a read he is waiting on. */
export const foregroundWork = (): WorkingNow | null => inFront;
/** Mark a job as working (again: its caption changes). `id` is the job's own; the same id ends it. */
export function beginWork(id: string, caption: string): void {
  const j = jobs.get(id);
  if (j && j.caption === caption) return;
  jobs.set(id, { caption, since: j?.since ?? Date.now() });
  changedExecution();
}
export function endWork(id: string): void { if (jobs.delete(id)) changedExecution(); }
/** Runs `work` marked as working, and ends the mark however it ends. Same value, same error. */
export async function whileWorking<T>(id: string, caption: string, work: () => Promise<T>): Promise<T> {
  beginWork(id, caption);
  try { return await work(); } finally { endWork(id); }
}
export function resetWorkForTests(): void { jobs.clear(); execution = null; working = null; inFront = null; }
