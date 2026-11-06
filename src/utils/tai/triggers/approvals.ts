// One approval workflow for Activity and Automations. Canonical arguments come from an atomic launcher claim,
// never from the stale rendered card. The claim is consumed only at the dispatch boundary, after all queue waits.
import * as api from './client';
import { dispatchCapability, confirmCapabilityRun } from '../capabilities/dispatch';
import { actionStatesFor } from '../capabilities/actionState';
import { bindTurnOrigin, closeTurnOrigin } from '../origin/turnOrigin';

export async function decideTriggerPending(id: string, approved: boolean): Promise<string> {
  const { pending: p, claim } = await api.claimTriggerPending(id, approved ? 'approved' : 'declined');
  const turnId = `trigger-review-${p.id}`;
  if (!approved) {
    // Record the owner's decline through the same dispatcher/Activity pipeline; no side effect can execute.
    const r = await dispatchCapability({ id: p.capabilityId, args: p.args, requestedBy: 'owner-intent', turnId,
      callerAlwaysAsks: true, approve: async () => ({ approved: false, by: `owner (trigger ${p.name})` }), why: `Declined pending action ${p.id} from trigger ${p.name}` });
    await r.pendingVerification;
    return `Declined: ${p.title} (${p.name}). No action executed.`;
  }
  if (!claim) throw new Error('The launcher did not return an approval claim. Nothing was dispatched.');
  try {
    const t = (await api.triggersView()).triggers.find(t => t.id === p.triggerId);
    if (!t) throw new Error('The originating automation was removed.');
    bindTurnOrigin(turnId, { kind: 'trigger', triggerId: p.triggerId, name: p.name, allowCloud: t.allowEgress });
    const r = await dispatchCapability({ id: p.capabilityId, args: p.args, requestedBy: 'owner-intent', turnId,
      confirmation: confirmCapabilityRun(p.capabilityId, p.args), beforeExecute: async () => { await api.authorizeTriggerPending(p.id, claim); },
      why: `Owner approved pending action ${p.id} from trigger ${p.name}` });
    await r.pendingVerification;
    const verified = actionStatesFor(turnId).find(a => a.activityId === r.activityId)?.state;
    const status = r.status === 'ran' ? verified === 'verified' ? 'verified' : verified === 'failed' ? 'failed' : 'unknown' : r.status;
    await api.completeTriggerPending(p.id, claim, status, r.reason, r.activityId);
    return `${p.title}: ${status === 'verified' ? 'done and verified' : status === 'unknown' ? 'execution outcome unknown; check Activity' : r.reason}.`;
  } catch (e) {
    // A lost response after dispatch is UNKNOWN, never permission to retry the action.
    await api.completeTriggerPending(p.id, claim, 'unknown', String((e as Error).message)).catch(() => undefined);
    throw e;
  } finally { closeTurnOrigin(turnId); }
}
