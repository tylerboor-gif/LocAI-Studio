import { putBenchRun } from '../telemetry/client';

export type HandsEvent = 'intent' | 'receipt' | 'started' | 'observed' | 'proposed' | 'approved' | 'dispatch' | 'result' | 'reconciled' | 'mail' | 'paused' | 'step' | 'denied' | 'restored' | 'camera-request' | 'camera-on' | 'camera-off' | 'gesture-sample' | 'gesture-accepted'
  /* v6.8.7.3 D7, the replicator (numbers and flags only; the pickup-b probes read these) */ | 'replica-standby' | 'replica-lift' | 'replica-spot' | 'replica-gesture' | 'replica-look'
  /* v6.8.7.3 Desk Lab rework (deskProtocol.ts DeskRecords; the desk-1 probes read these) */ | 'desk-calibrated' | 'desk-sample' | 'desk-relearn' | 'desk-object' | 'desk-select' | 'desk-lift' | 'desk-hold' | 'desk-debug' | 'desk-replay' | 'desk-tai' | 'desk-look' | 'desk-decision' | 'desk-highlight' | 'desk-side' | 'desk-name';
/** Existing local telemetry store, fixed labels/numbers only. No image, terms or owner text. */
export function emitHandsEvent(event: HandsEvent, runId: string, metrics: Record<string, number | boolean> = {}, suiteId: 'hands-workspace' | 'hands-native' = 'hands-workspace') {
  const source = typeof __LOCAI_SOURCE__ === 'undefined' ? { commit: 'unknown', tree: 'unknown', dirty: true } : __LOCAI_SOURCE__;
  const row = { id: `hands-${crypto.randomUUID()}`, kind: 'probe', suiteId, at: Date.now(), event, runId, source, metrics };
  return putBenchRun(row).catch(() => null); // Missing evidence stays UNKNOWN; an outage never authorizes another action.
}

/* ── v6.8.7.1 D4: the one execution view ─────────────────────────────────────────────────────────────────────────────
 * What TAI is doing right now, for MiniTAI, TAI Activity and voice supervision. One in-memory object (no new store):
 * the durable record of each step is the Activity ledger (hands/activity.ts). Captions here are TAI's summary; proof is
 * the frame LocAI captured (frameId), never anything TAI wrote. */
export type ExecutionState = 'working' | 'waiting-approval' | 'paused' | 'stopped' | 'done' | 'uncertain';
export interface ExecutionBox { x: number; y: number; w: number; h: number }
export interface ExecutionView {
  taskId: string; actor: 'TAI'; goal: string; step: number; caption: string;
  environment: 'browser' | 'native-window'; origin: string; title: string; state: ExecutionState;
  frameId: string | null; frameAt: number | null; highlight: ExecutionBox | null; updatedAt: number;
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
  for (const fn of [...executionListeners]) { try { fn(); } catch { /* a view */ } }
  return execution;
}
export function clearExecution(taskId?: string) {
  if (taskId && execution?.taskId !== taskId) return;
  execution = null;
  for (const fn of [...executionListeners]) { try { fn(); } catch { /* a view */ } }
}
