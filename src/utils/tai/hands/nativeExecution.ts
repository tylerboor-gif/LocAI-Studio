import { emitHandsEvent } from './events';
// Supervised local native acceptance adapter. Authority is a fixed dummy plan;
// AX operations and observation contracts remain independent of this fixture.
import { nativeConsentGrant, nativeInvoke } from '../nativeClient';
import { inspectWindow, stopWindowInspections, invalidateWindowObservations, type ObservedControl, type WindowObservation } from './observation';
import { actionRecords, beginAction, finishAction, paramsDigest } from '../capabilities/actionRecords';
import { pendingBegin, pendingEnd, pendingClear, pendingSummary, pendingUnrecorded, failureCode } from '../capabilities/pendingActivity';
import { activityEvent, activityAppend, type ActivityEntryInput } from '../activity/client';
import { HANDS_FAILURES, HandsStepError, failureMetrics } from './diagnostics';
/** v6.8.7 R3: shown in Native capabilities and the Mini while the executor waits for the owner's hands to be still. */
export const WAITING_TO_LET_GO = 'Waiting for you to let go of the mouse and keyboard';

export const NATIVE_DUMMY_PLAN = [
  { operation: 'type', role: 'AXTextField', label: 'Vehicle note (dummy)', value: 'DUMMY-VEHICLE' },
  { operation: 'select', role: 'AXRadioButton', label: 'Covered' },
  { operation: 'scroll', role: 'AXButton', label: 'Review dummy request' },
  { operation: 'press', role: 'AXButton', label: 'Review dummy request' },
  { operation: 'press', role: 'AXButton', label: 'Confirm simulation' },
] as const;
export interface NativeExecutionView {
  id: string; actor: 'tai'; capability: 'hands.native-rehearsal'; target: string; currentStep: number;
  state: 'running' | 'paused' | 'uncertain' | 'confirmed'; detail: string; observationId: string | null;
}
let view: NativeExecutionView | null = null, active: AbortController | null = null;
const listeners = new Set<() => void>();
export const nativeExecutionPresence = () => view;
export const nativeExecutionBusy = () => active !== null;
export const subscribeNativeExecution = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
function publish(next: NativeExecutionView) { view = next; for (const fn of listeners) fn(); }
export function stopNativeExecution() {
  stopWindowInspections();
  if (!active) return;
  active.abort();
  if (view) void emitHandsEvent('paused', view.id, { native: true, currentStep: view.currentStep, ...failureMetrics(null, true) }, 'hands-native');
  if (view?.state === 'running') publish({ ...view, state: 'paused', detail: 'Stopped. Check the last native attempt before resuming; no queued step will run.' });
  const stoppedAt = Date.now(), taskId = view?.id;
  void nativeInvoke('senses', 'handsExecutor', 'release', {}, { deadlineMs: 2000 }).then(() => { if (taskId) void emitHandsEvent('paused', taskId, { native: true, stopAcknowledged: true, stopAckMs: Date.now() - stoppedAt, ...failureMetrics(null, true) }, 'hands-native'); }).catch(() => {});
  void invalidateWindowObservations().catch(() => {});
}
function controlFor(o: WindowObservation, step: typeof NATIVE_DUMMY_PLAN[number]): ObservedControl {
  const matches = o.controls.filter(c => c.role === step.role && [c.label, c.description, c.value].includes(step.label));
  if (matches.length !== 1 || !matches[0].enabled) throw new Error('The expected dummy control is absent, ambiguous or disabled. Take over.');
  return matches[0];
}
function verified(o: WindowObservation, index: number): boolean {
  const step = NATIVE_DUMMY_PLAN[index];
  if (index === 0) return controlFor(o, step).value === 'DUMMY-VEHICLE';
  if (index === 1) return String(controlFor(o, step).value) === '1';
  if (index === 2) {
    const b = controlFor(o, step).bounds, w = o.window.bounds;
    return !!b && b.y >= w.y && b.y + b.height <= w.y + w.height;
  }
  const texts = o.controls.flatMap(c => [c.label, c.description, String(c.value ?? '')]);
  if (index === 3) return texts.includes('Review simulation') && texts.includes('DUMMY-VEHICLE') && texts.includes('Covered');
  return texts.includes('Simulation confirmed') && texts.some(t => t.includes('NATIVE-FAKE-001'));
}
async function append(entry: ActivityEntryInput) {
  pendingEnd(entry, null);
  try { await activityAppend(entry, AbortSignal.timeout(3000)); pendingClear(entry.id); }
  catch (e) { pendingUnrecorded(entry, null, String((e as Error).message), failureCode(e)); throw new Error('The native step receipt could not be saved. Execution is paused.'); }
}
/** Called only by the owner's approval button for this exact displayed five-step plan. */
export async function runNativeRehearsal(target: string, document: string, taskId = `native-${crypto.randomUUID()}`): Promise<void> {
  if (active) throw new Error('A native rehearsal is already running.');
  const controller = new AbortController(), signal = controller.signal; active = controller;
  const revision = 0, approvedAt = Date.now(), deadline = approvedAt + 60000;
  const task = { id: taskId, actor: 'tai' as const, capability: 'hands.native-rehearsal' as const, target, currentStep: 0, state: 'running' as const, detail: 'Checking the approved local rehearsal window.', observationId: null };
  publish(task);
  void emitHandsEvent('started', taskId, { native: true, resumed: !!actionRecords().find(r => r.actionId.startsWith(taskId + ':')) }, 'hands-native');
  let leaseId = '';
  const invoke = async <T>(operation: string, args: Record<string, unknown>, beforeDispatch?: () => void) => {
    signal.throwIfAborted();
    const grant = await nativeConsentGrant('hands-native-action', { purpose: 'native-rehearsal', bind: { ...args, operation } });
    signal.throwIfAborted();
    beforeDispatch?.();
    // v6.8.7 R3: acquire first waits up to 15 s for the owner to let go of the mouse and keyboard.
    return (await nativeInvoke<T>('senses', 'handsExecutor', operation, args, { consentRef: grant.consentRef, signal, deadlineMs: operation === 'acquire' ? 22000 : 5000 })).result;
  };
  const observe = () => inspectWindow({ target, taskId, taskRevision: revision, includeOCR: false, document, applicationBundleId:'com.google.Chrome' }, signal);
  try {
    // Release cannot queue behind a previous run and then silently invalidate a new lease.
    await nativeInvoke('senses', 'handsExecutor', 'release', {}, { signal, deadlineMs: 2000 }); signal.throwIfAborted();
    publish({ ...task, detail: WAITING_TO_LET_GO });
    const lease = await invoke<{ leaseId: string }>('acquire', { target, taskId, taskRevision: revision, document }); leaseId = lease.leaseId;
    for (let index = 0; index < NATIVE_DUMMY_PLAN.length; index++) {
      signal.throwIfAborted(); if (Date.now() > deadline) throw new Error('The native rehearsal time budget expired.');
      const step = NATIVE_DUMMY_PLAN[index], logicalId = `${taskId}:${index}`;
      const attempts = actionRecords().filter(r => r.actionId === logicalId || r.actionId.startsWith(logicalId + ':'));
      const actionId = attempts.length ? `${logicalId}:${attempts.length + 1}` : logicalId, activityId = `act-${taskId}-${index}-${attempts.length + 1}`;
      const o = await observe(); signal.throwIfAborted();
      // Stable IDs survive a repeated request. An uncertain step is inspected, never blindly repeated.
      const prior = attempts.at(-1);
      if (prior && !(prior.outcome === 'failed' && prior.detail?.startsWith('Not dispatched:'))) {
        const source = JSON.parse(prior.params);
        if (source.target !== target || source.document !== document) throw new Error('This task belongs to a different source window. It cannot be resumed here.');
        if (prior.outcome === 'completed') continue;
        if (!verified(o, index)) throw new HandsStepError('VERIFY_MISMATCH', 'A previous native attempt remains uncertain. Inspect it with the owner; no repeat was sent.', { step: index });
        if (!finishAction(prior.actionId, 'completed', 'Reconciled from a fresh dummy fixture observation.')) throw new Error('The reconciled action outcome could not be saved.');
        await activityEvent(prior.activityId, 'verification', { outcome: 'verified', reason: 'Fresh AX evidence reconciled this dummy effect.', evidenceRefs: [o.id], basis: 'macos-accessibility' });
        void emitHandsEvent('reconciled', taskId, { native: true, step: index, persisted: true, verified: true }, 'hands-native');
        continue;
      }
      const control = controlFor(o, step);
      void emitHandsEvent('observed', taskId, { native: true, step: index, controls: o.controls.length }, 'hands-native');
      const args = { target, taskId, taskRevision: revision, leaseId, observationId: o.id, controlId: control.id, actionId, intentRef: actionId, ...('value' in step ? { value: step.value } : {}) };
      const entry: ActivityEntryInput = { id: activityId, capabilityId: `hands.native.${step.operation}`, title: `Native rehearsal · ${step.operation}`, method: 'macos-accessibility', effect: 'unknown', status: 'uncertain', reason: 'Native attempt prepared; outcome not yet known. Simulation only.',
        why: { turnId: null, sessionId: null, paraphrase: 'Run the approved five dummy native steps', requestedBy: 'owner-intent', origin: 'local' }, where: { app: 'senses', shortcut: null, module: 'handsExecutor' },
        approval: { policy: 'exact dummy plan', by: 'owner', at: approvedAt, what: `${index + 1}/5 · ${step.operation} · ${step.label}${'value' in step ? ` · ${step.value}` : ''}` },
        inputs: 'Local fixture and dummy values only.', verification: { spec: 'fresh AX effect check', channel: 'accessibility' }, duplicateKey: actionId, undo: null, money: null, globalLedgerRefs: [],
        evidence: { simulation: true, taskId, actor: 'tai', capability: `hands.${step.operation}`, currentStep: index, outcome: 'uncertain', actionId, observationId: o.id, observationRevision: o.revision, observedAt: o.capturedAt, source: o.source, applicationBundleId:o.application.bundleId, applicationName:o.application.name, windowId:o.window.id, document, ownerControl: 'stop' } };
      pendingBegin(entry, null);
      if (pendingSummary().storageError) throw new Error('A durable pending receipt could not be saved. No native step was sent.');
      beginAction({ actionId, activityId, capabilityId: entry.capabilityId, title: entry.title, paramsDigest: paramsDigest(args), params: JSON.stringify({ taskId, index, target, document }),
        approval: { by: 'owner', at: approvedAt, policy: 'exact native dummy plan' }, attemptedAt: Date.now(), turnId: null });
      publish({ ...task, currentStep: index + 1, detail: `${step.operation}: ${step.label}`, observationId: o.id });
      let dispatched = false;
      try {
        signal.throwIfAborted();
        const result = await invoke<{ attempted: boolean; outcome: string }>(step.operation, args, () => { dispatched = true; void emitHandsEvent('dispatch', taskId, { native: true, step: index, intentSaved: true }, 'hands-native'); });
        signal.throwIfAborted();
        if (!result.attempted || result.outcome !== 'attempted') throw new HandsStepError('AX_ACTION_REFUSED', 'The native adapter could not confirm dispatch.', { step: index });
        const after = await observe(); signal.throwIfAborted();
        if (!verified(after, index)) throw new HandsStepError('VERIFY_MISMATCH', 'The expected native effect was not observed. No retry will be sent.', { step: index });
        if (!finishAction(actionId, 'completed', 'Expected effect observed in a fresh AX snapshot of the dummy fixture.')) throw new Error('The native outcome could not be saved.');
        await append({ ...entry, status: 'ran', reason: 'Expected dummy effect observed through fresh AX. No real reservation or charge.', evidence: { ...entry.evidence, outcome: 'verified', verificationObservationId: after.id } });
        void emitHandsEvent('receipt', taskId, { native: true, step: index, persisted: true, verified: true }, 'hands-native');
      } catch (e) {
        finishAction(actionId, dispatched ? 'uncertain' : 'failed', dispatched ? 'Native step outcome is uncertain; inspect before retrying.' : 'Not dispatched: stopped before the native invoke.');
        await append({ ...entry, status: dispatched ? 'uncertain' : 'cancelled', reason: dispatched ? 'Native attempt stopped or lacked a verified result. Inspect before retrying. No automatic repeat.' : 'Stopped before native dispatch. No effect was attempted.' });
        throw e;
      }
    }
    await emitHandsEvent('result', taskId, { native: true, confirmed: true, verifiedSteps: 5 }, 'hands-native');
    publish({ ...task, currentStep: 5, state: 'confirmed', detail: 'All five native dummy effects verified. No real reservation or charge.', observationId: view?.observationId ?? null });
  } catch (e) {
    const metrics = failureMetrics(e, signal.aborted);
    void emitHandsEvent('denied', taskId, { native: true, cancelled: signal.aborted, ...metrics }, 'hands-native');
    // v6.8.7 R3: an owner-input pause or the 15 s wait for them to let go is a pause with its reason, not an uncertain effect.
    const ownerPause = [HANDS_FAILURES.indexOf('OWNER_INPUT_PAUSE') + 1, HANDS_FAILURES.indexOf('OWNER_INPUT_WAIT_TIMEOUT') + 1].includes(Number(metrics.failure));
    publish({ ...view!, state: signal.aborted || ownerPause ? 'paused' : 'uncertain', detail: String((e as Error).message) });
    throw e;
  } finally {
    if (leaseId) await nativeInvoke('senses', 'handsExecutor', 'release', {}, { deadlineMs: 2000 }).catch(() => {});
    if (active === controller) active = null;
  }
}

/** Recovery projects existing durable action records; it never replays a native call. */
export function recoverNativeExecution() {
  if (view) return;
  const records = actionRecords().filter(r => r.capabilityId.startsWith('hands.native.'));
  const last = records.at(-1); if (!last) return;
  try {
    const saved = JSON.parse(last.params);
    if (typeof saved.taskId !== 'string' || typeof saved.target !== 'string' || !Number.isInteger(saved.index)) return;
    const complete = records.filter(r => r.actionId.startsWith(saved.taskId + ':') && r.outcome === 'completed').length === 5;
    publish({ id: saved.taskId, actor: 'tai', capability: 'hands.native-rehearsal', target: saved.target, currentStep: saved.index + 1,
      state: complete ? 'confirmed' : 'uncertain', observationId: null,
      detail: complete ? 'Earlier native dummy run verified. No real reservation or charge.' : 'Earlier native run stopped. Resume only after a fresh inspection; no action is replayed automatically.' });
  } catch { /* malformed history cannot authorize execution */ }
}
export function dismissNativeExecution() { if (!active) { view = null; for (const fn of listeners) fn(); } }
