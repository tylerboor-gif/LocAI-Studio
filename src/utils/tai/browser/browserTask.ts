// ── browser/browserTask.ts (v6.8.7.1) — one LocAI Browser task: its id and the steps the execution view shows ──
import { currentExecution, publishExecution, type ExecutionState } from '../hands/events';
import { putBenchRun } from '../telemetry/client';

export const newBrowserTaskId = () => `browse-${crypto.randomUUID().slice(0, 12)}`;

/** Stable telemetry names for v6.8.7.2 (labels and numbers only; no URL, title or page text). */
export type BrowserTelemetryEvent = 'browser.open' | 'browser.step' | 'browser.refused' | 'browser.frame' | 'browser.search' | 'browser.fetch' | 'browser.takeover' | 'browser.approval';
export function emitBrowserEvent(event: BrowserTelemetryEvent, taskId: string, metrics: Record<string, number | boolean> = {}) {
  const source = typeof __LOCAI_SOURCE__ === 'undefined' ? { commit: 'unknown', tree: 'unknown', dirty: true } : __LOCAI_SOURCE__;
  return putBenchRun({ id: `browser-${crypto.randomUUID()}`, kind: 'probe', suiteId: 'locai-browser', at: Date.now(), event, runId: taskId, source, metrics }).catch(() => null);
}

export function recordBrowserStep(s: { taskId: string; step: number; caption: string; origin: string; title: string; state: ExecutionState; goal?: string }) {
  publishExecution({ taskId: s.taskId, step: s.step, caption: s.caption, origin: s.origin, title: s.title, state: s.state, environment: 'browser', ...(s.goal ? { goal: s.goal } : {}) });
  void emitBrowserEvent('browser.step', s.taskId, { step: s.step, done: s.state === 'done', stopped: s.state === 'stopped' });
}

/** v6.8.7.1 Gate 5: the Interact tier listens for Stop (aborts the pending step, ends the task's approval). */
const stopListeners = new Set<(taskId: string, state: 'paused' | 'stopped') => void>();
export function onBrowserTaskStop(fn: (taskId: string, state: 'paused' | 'stopped') => void) { stopListeners.add(fn); return () => { stopListeners.delete(fn); }; }

/** Voice supervision ("hold on", "stop") through the existing owner-utterance path: a browser task pauses or stops. */
export function pauseBrowserTaskForOwner(state: 'paused' | 'stopped') {
  const v = currentExecution();
  if (!v || v.environment !== 'browser' || v.state === 'stopped' || v.state === 'done') return false;
  // v6.8.7.1.3: the listeners first (the step in flight is aborted and the task marked paused), then the view repaints,
  // so it can offer Resume for a paused task at once.
  for (const fn of stopListeners) { try { fn(v.taskId, state); } catch { /* a listener never blocks Stop */ } }
  publishExecution({ taskId: v.taskId, state, caption: state === 'stopped' ? 'You stopped TAI.' : 'You paused TAI.' });
  void emitBrowserEvent('browser.takeover', v.taskId, { stopped: state === 'stopped' });
  return true;
}
