/**
 * v6.8.6.2 Gate E — the turn's verification chip. It lives inside the turn's existing row (passed into TaiConversation
 * as a render prop, so TAI's own components never import a launcher transport): Checking…, then Verified, Unverified,
 * Failed or Needs your look. Tapping it opens the Activity entry. When the outcome is not Verified, the one follow-up
 * line sits beside it in the same row (no orphaned text). No new visual state for TAI.
 */
import { useSyncExternalStore } from 'react';
import { subscribeVerificationChips, verificationChipFor, verificationChipsRevision, recordingIssueFor } from '../utils/tai/capabilities/verify';
import { subscribeActionStates, actionStatesRevision, actionStatesFor, ACTION_STATE_LABEL, actionSentence } from '../utils/tai/capabilities/actionState';

const LABEL: Record<string, { label: string; state: string }> = {
  checking: { label: 'Checking…', state: 'checking' }, verified: { label: 'Verified', state: 'ready' }, unverified: { label: 'Unverified', state: 'unknown' },
  failed: { label: 'Failed', state: 'failed' }, 'needs-owner-look': { label: 'Needs your look', state: 'ask' },
};

export function TaiVerificationChip({ turnId, onOpen }: { turnId: string; onOpen?: (activityId: string) => void }) {
  useSyncExternalStore(subscribeVerificationChips, verificationChipsRevision, verificationChipsRevision);
  const chip = verificationChipFor(turnId);
  // v6.8.6.3 Gate A (A03): an action that ran but is not in TAI Activity yet says so on its turn (never silent).
  const issue = recordingIssueFor(turnId);
  // v6.8.6.3 Stage 3 F0.3: before (or without) verification, the action's dispatcher-set state: waiting for approval,
  // approved, doing it, not done, failed, outcome unknown. Never derived from the reply's words.
  useSyncExternalStore(subscribeActionStates, actionStatesRevision, actionStatesRevision);
  const actions = chip ? [] : actionStatesFor(turnId);
  if (!chip && !issue && !actions.length) return null;
  const l = chip ? LABEL[chip.state] ?? LABEL.unverified : null;
  return <span className="tai-turn-chips tai-verify" data-tai-verify={chip?.state ?? 'unrecorded'} data-tai-verify-turn={turnId}>
    {chip && l && <button type="button" className="tai-chip tai-verify-chip" data-state={l.state} title={`${chip.title}: ${chip.reason}${onOpen ? ' · Open in TAI Activity' : ''}`} disabled={!onOpen} onClick={() => onOpen?.(chip.activityId)}>
      {chip.retrying && chip.state === 'checking' ? 'Checking again…' : l.label}
    </button>}
    {actions.map(a => <span key={`${a.capabilityId}-${a.activityId ?? ''}`} className="tai-chip" data-tai-action-state={a.state} data-state={a.state === 'refused' || a.state === 'failed' ? 'failed' : a.state === 'unknown' ? 'unknown' : a.state === 'awaiting-approval' ? 'ask' : 'checking'} title={actionSentence(a)}>{a.state === 'unknown' && a.detail === 'not checked automatically' ? 'Done · not checked' : ACTION_STATE_LABEL[a.state]}</span>)}
    {issue && <span className="tai-chip" data-state="failed" data-tai-unrecorded={issue.activityId} title={`${issue.title}: ${issue.reason}`}>Not recorded yet</span>}
    {chip?.followUp && <span className="tai-verify-line" data-tai-verify-line>{chip.followUp}</span>}
  </span>;
}
