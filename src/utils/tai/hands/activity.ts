import { emitHandsEvent } from './events';
// Simulations use the real Activity store and its existing durable pending journal.
// No fake success is a real purchase, a cost receipt, or a verified memory.
import { activityAppend, type ActivityEntryInput } from '../activity/client';
import { actionRecords, actionState, findAction, paramsDigest, type ActionRecord } from '../capabilities/actionRecords';
import { pendingBegin, pendingEnd, pendingClear, pendingUnrecorded, pendingSummary, failureCode } from '../capabilities/pendingActivity';
import type { HandsTask, PilotRecordKind } from './pilot';

export const handsActivityId = (actionId: string, suffix = '') => `act-hands-${paramsDigest({ actionId, suffix }).slice(2)}`;
function entryFor(t: HandsTask, kind: PilotRecordKind): ActivityEntryInput {
  const action = t.actionId ? findAction(t.actionId) : null;
  const attempted = kind === 'intent' || kind === 'result';
  const key = attempted ? t.actionId! : kind === 'reconciled' ? `${t.actionId}:reconciled` : kind === 'started' ? `${t.id}:${t.revision}:started` : `${t.id}:${t.revision}:${kind}:${crypto.randomUUID()}`;
  const terms = t.proposal?.terms ?? t.terms;
  return {
    id: handsActivityId(key), createdAt: Date.now(), capabilityId: 'hands.fixture.commit', method: 'simulation', effect: 'create',
    title: ['observed', 'proposed', 'approved', 'dispatch', 'denied'].includes(kind) ? `Simulation · ${kind}` : kind === 'started' ? 'Parking simulation started' : kind === 'reconciled' ? 'Simulation outcome checked' : kind === 'paused' ? 'Parking simulation paused' : kind === 'step' ? `Simulation · ${t.page ?? 'search'}` : kind === 'mail' ? 'Simulation email checked' : 'Parking simulation attempt',
    status: kind === 'denied' ? 'refused' : kind === 'paused' ? 'cancelled' : kind === 'intent' || (kind === 'result' && t.phase === 'uncertain') ? 'uncertain' : 'ran',
    reason: kind === 'intent' ? 'Simulated attempt prepared; result not yet known.' : `${t.detail} No real reservation or charge.`,
    why: { turnId: null, sessionId: null, paraphrase: t.goal.slice(0, 200), requestedBy: 'owner-intent', origin: 'local' },
    where: { app: null, shortcut: null, module: 'parking-simulation' },
    approval: action?.approval ? { ...action.approval, what: `Exact proposal ${action.paramsDigest}, revision ${t.revision}` } : t.approval ? { policy: 'exact simulation', by: 'owner', at: t.approval.at, what: `Revision ${t.revision} · ${t.proposal?.digest}` } : null,
    inputs: terms ? `${terms.airport} · ${terms.lot} · ${terms.arrival} / ${terms.departure} ${terms.timezone} · ${terms.amountMinor} ${terms.currency} minor units · simulation only`.slice(0, 400) : 'Earlier simulation; exact trip terms are unavailable.',
    verification: { spec: null, channel: null }, duplicateKey: null, undo: null, money: null, globalLedgerRefs: [],
    evidence: { simulation: true, stepKind: kind, observationId: t.observation?.id ?? null, source: t.observation?.surface?.source ?? 'deterministic-fixture', observedAt: t.observation?.at ?? null, proposedTarget: t.observation?.surface?.label ?? null, taskId: t.id, revision: t.revision, actionId: t.actionId, originalActionId: kind === 'reconciled' ? t.actionId : null, confirmation: t.confirmation, proposalDigest: t.proposal?.digest ?? action?.paramsDigest ?? null, ...(action && t.proposal ? { approvedTerms: t.proposal.terms } : {}) },
  };
}
async function appendDurably(entry: ActivityEntryInput) {
  pendingEnd(entry, null);
  try { await activityAppend(entry, AbortSignal.timeout(3000)); pendingClear(entry.id); return true; }
  catch (e) {
    if (/already exists/i.test(String((e as Error).message))) { pendingClear(entry.id); return true; }
    pendingUnrecorded(entry, null, String((e as Error).message), failureCode(e)); return false;
  }
}
export async function recordHandsActivity(kind: PilotRecordKind, task: HandsTask) {
  if (!task.started && !task.actionId) return;
  const entry = entryFor(task, kind);
  if (kind === 'intent') {
    pendingBegin(entry, null);
    if (pendingSummary().storageError) throw new Error('The simulation receipt could not be saved. Nothing was submitted.');
    return;
  }
  const persisted = await appendDurably(entry);
  void emitHandsEvent('receipt', task.id, { persisted, result: kind === 'result', confirmed: task.phase === 'confirmed', uncertain: task.phase === 'uncertain' });
  return entry.id;
}
/** Recover pre-Activity simulations without replaying a single fake effect. */
export async function recoverHandsActivity(task: HandsTask | null) {
  if (!task || task.activityBackfilled) return false;
  for (const r of actionRecords().filter(r => r.capabilityId === 'hands.fixture.commit' && !r.activityId.startsWith('act-hands-'))) {
    const state = actionState(r);
    if (state === 'in-progress') continue;
    if (!await appendDurably(legacyEntry(r, state))) return false;
    if (state === 'uncertain' && task?.actionId === r.actionId && task.phase === 'confirmed' && task.confirmation) await recordHandsActivity('reconciled', task);
  }
  return !pendingSummary().storageError;
}
function legacyEntry(r: ActionRecord, state: ReturnType<typeof actionState>): ActivityEntryInput {
  return {
    id: handsActivityId(r.actionId), createdAt: r.attemptedAt, capabilityId: r.capabilityId, method: 'simulation', effect: 'create', title: 'Parking simulation attempt',
    status: state === 'completed' ? 'ran' : state === 'failed' ? 'failed' : 'uncertain', reason: `${r.detail ?? 'Earlier simulation recovered from its durable action record.'} No real reservation or charge.`,
    why: { turnId: r.turnId, sessionId: null, paraphrase: 'Recovered local parking simulation', requestedBy: 'owner-intent', origin: 'local' },
    where: { app: null, shortcut: null, module: 'parking-simulation' },
    approval: r.approval ? { ...r.approval, what: `Recorded exact-parameter digest ${r.paramsDigest}` } : null,
    inputs: r.params, verification: { spec: null, channel: null }, duplicateKey: null, undo: null, money: null, globalLedgerRefs: [],
    evidence: { simulation: true, taskId: r.actionId.startsWith('hands-fixture:') ? r.actionId.split(':')[1] : null, actionId: r.actionId, proposalDigest: r.paramsDigest, recovered: true },
  };
}
