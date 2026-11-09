/**
 * v6.8.6.2 Gate F — TAI Activity (a TAI Tuning area). What TAI DID: every create, send and delete a capability ran, every
 * refusal of those (spend included) and every duplicate stop — grouped by day, with an effect chip, an outcome chip and the
 * time. A row expands in place (no card-in-card) to why, the approval, the verification evidence, links and the undo path.
 * Model costs are in the Global Ledger; an entry links to its receipts and never copies amounts. Entries are never edited;
 * deleting them is an explicit owner action with a confirmation. Retention: forever by default (90 days · 1 year · forever).
 */
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { activityAppend, activityDelete, activityExport, activityList, activitySetRetention, activityStatus, type ActivityEffect, type ActivityEntry, type ActivityRetention } from '../utils/tai/activity/client';
import { pendingSummary, recoverPendingActivity, subscribePendingActivity, pendingActivityRevision } from '../utils/tai/capabilities/pendingActivity';
import { actionRecordIssues, actionRecords, actionRecordsRevision, actionState, subscribeActionRecords } from '../utils/tai/capabilities/actionRecords';
import { clearRecordingIssue } from '../utils/tai/capabilities/verify';
import { deleteCreatedEvent } from '../utils/tai/senses/calendar';
import { confirmCapabilityRun } from '../utils/tai/capabilities/dispatch';

export const OUTCOME_CHIP: Record<string, { label: string; state: string }> = {
  verified: { label: 'Verified', state: 'ready' }, unverified: { label: 'Unverified', state: 'unknown' }, failed: { label: 'Failed', state: 'failed' },
  'needs-owner-look': { label: 'Needs your look', state: 'ask' }, checking: { label: 'Checking…', state: 'checking' },
  refused: { label: 'Refused', state: 'missing' }, duplicate: { label: 'Stopped as duplicate', state: 'ask' }, declined: { label: 'Declined', state: 'missing' }, cancelled: { label: 'Cancelled', state: 'missing' },
  // v6.8.6.6 Gate 2a: an attempt whose outcome LocAI cannot confirm (older builds wrote "interrupted" for the same truth).
  interrupted: { label: 'Uncertain · check it', state: 'ask' }, uncertain: { label: 'Uncertain · check it', state: 'ask' },
};
export const EFFECT_LABEL: Record<string, string> = { create: 'Creates', send: 'Sends', delete: 'Deletes', spend: 'Spends', unknown: 'Unknown effect' };
const outcomeKey = (e: ActivityEntry) => e.status === 'ran' ? (e.verification.spec || e.outcome !== 'unverified' ? e.outcome ?? 'checking' : 'unverified') : e.status === 'failed' ? 'failed' : e.status;
const outcomeLabel = (e: ActivityEntry) => { const k = outcomeKey(e); return k === 'unverified' && !e.verification.spec ? 'Unverified · no verifier' : OUTCOME_CHIP[k]?.label ?? k; };
const dayKey = (ms: number) => new Date(ms).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
const time = (ms: number) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

function download(name: string, text: string, type: string) {
  const blob = new Blob([text], { type }), url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function TaiActivityLedger({ focusId, onOpenMemory }: { focusId?: string | null; onOpenMemory?: () => void }) {
  const [entries, setEntries] = useState<ActivityEntry[] | null>(null), [error, setError] = useState('');
  const [effect, setEffect] = useState<ActivityEffect | ''>(''), [outcome, setOutcome] = useState('');
  const [open, setOpen] = useState<string | null>(focusId ?? null), [retention, setRetention] = useState<ActivityRetention>('forever');
  const [confirmDelete, setConfirmDelete] = useState<string[] | null>(null), [undoing, setUndoing] = useState<string | null>(null), [note, setNote] = useState('');
  const load = useCallback(async () => {
    try { const [list, st] = await Promise.all([activityList({ limit: 500 }), activityStatus()]); setEntries(list); setRetention(st.retention); setError(''); }
    catch (e) { setError(`TAI Activity is not reachable: ${String((e as Error).message ?? e).slice(0, 160)}`); setEntries([]); }
  }, []);
  // v6.8.6.3 Gate A (A03): actions that ran but are not in this list yet. Opening TAI Activity retries them (records only).
  useSyncExternalStore(subscribePendingActivity, pendingActivityRevision, pendingActivityRevision);
  const pending = pendingSummary();
  // v6.8.6.6 Gate 2a: outcomes that could not be written this session, and attempts whose outcome is uncertain.
  useSyncExternalStore(subscribeActionRecords, actionRecordsRevision, actionRecordsRevision);
  const outcomeIssues = actionRecordIssues();
  const uncertain = actionRecords().filter(r => actionState(r) === 'uncertain');
  const [recovering, setRecovering] = useState(false);
  const recover = useCallback(async () => {
    setRecovering(true);
    try { const ids = await recoverPendingActivity(activityAppend, r => clearRecordingIssue(r.activityId)); if (ids.length) void load(); }
    finally { setRecovering(false); }
  }, [load]);
  useEffect(() => { void load(); if (pendingSummary().unrecorded > 0) void recover(); }, [load, recover]);
  useEffect(() => { if (focusId) setOpen(focusId); }, [focusId]);
  const shown = useMemo(() => (entries ?? []).filter(e => (!effect || e.effect === effect) && (!outcome || outcomeKey(e) === outcome)), [entries, effect, outcome]);
  const days = useMemo(() => { const m = new Map<string, ActivityEntry[]>(); for (const e of shown) { const k = dayKey(e.createdAt); m.set(k, [...(m.get(k) ?? []), e]); } return [...m.entries()]; }, [shown]);
  const undo = async (e: ActivityEntry) => {
    const eventId = String(e.undo?.args?.eventId ?? '');
    if (!eventId) return;
    const r = await deleteCreatedEvent(eventId, confirmCapabilityRun('sense.calendar.delete-created', { eventId }), { why: `Undo “${e.title}”` });
    setUndoing(null); setNote(r.deleted ? 'Deleted. The deletion is in your Activity list too.' : `Nothing was deleted: ${r.reason ?? 'unknown reason'}`); void load();
  };
  const selectedEntry = shown.find(e => e.id === open);
  const inspector = (e: ActivityEntry) => (<dl className="tai-activity-detail" data-tai-activity-detail={e.id}>
          <dt>Why</dt><dd>{e.why.paraphrase || '—'}{e.why.turnId ? ` · turn ${e.why.turnId.slice(0, 24)}` : ''} · asked by {e.why.requestedBy === 'owner-intent' ? 'you' : e.why.requestedBy} · {e.why.origin?.startsWith('remote:') ? `from ${e.why.origin.slice(7)}` : e.why.origin?.startsWith('trigger:') ? 'by a trigger' : 'at this Mac'}</dd>
          <dt>Where</dt><dd>{[e.where.app && `LocAI ${e.where.app === 'senses' ? 'Senses' : e.where.app}`, e.where.module, e.where.shortcut && `shortcut “${e.where.shortcut}”`].filter(Boolean).join(' · ') || 'LocAI'}</dd>
          <dt>Approval</dt><dd>{e.approval ? `${e.approval.policy} · ${e.approval.by}${e.approval.at ? ` · ${time(e.approval.at)}` : ''}${e.approval.what ? ` · ${e.approval.what}` : ''}` : 'None needed'}</dd>
          <dt>Result</dt><dd>{e.status === 'ran' ? 'Ran' : OUTCOME_CHIP[e.status]?.label ?? e.status}{e.reason ? ` · ${e.reason}` : ''}</dd>
          <dt>Verification</dt><dd>{e.verification.spec ? `${outcomeLabel(e)}${e.outcomeReason ? ` · ${e.outcomeReason}` : ''} · checked through ${e.verification.spec} (${e.verification.channel} channel)` : 'No verifier for this capability.'}{e.evidenceRefs.length ? ` · evidence ${e.evidenceRefs.join(', ')}` : ''}</dd>
          <dt>Links</dt><dd>{e.globalLedgerRefs.length ? `Global Ledger receipts ${e.globalLedgerRefs.join(', ')}` : 'No model cost (local or $0 lanes)'}{e.events.some(x => x.memoryId) ? <> · <button type="button" className="locai-pill tai-pill-tertiary" onClick={onOpenMemory} disabled={!onOpenMemory}>Remembered (open TAI memory)</button></> : null}</dd>
          <dt>Undo</dt><dd>{!e.undo || e.undo.kind === 'none' ? 'No undo.' : e.undo.kind === 'manual' ? e.undo.instructions : e.undo.args?.eventId
            ? (undoing === e.id
              ? <span className="tai-activity-confirm" role="alertdialog" aria-label={`Delete ${e.title}`} data-tai-activity-undo-confirm>Delete “{e.title}” from your calendar? <button type="button" className="locai-pill tai-pill-danger" onClick={() => void undo(e)}>Delete</button><button type="button" className="locai-pill tai-pill-tertiary" onClick={() => setUndoing(null)}>Keep</button></span>
              : <button type="button" className="locai-pill" onClick={() => setUndoing(e.id)} data-tai-activity-undo={e.id}>Undo (asks first)</button>)
            : 'Undo needs the event id; delete it in Calendar.'}</dd>
        </dl>);
  return <section className="ttune-card tai-activity" aria-labelledby="tai-activity-h" data-tai-activity>
    <header className="tai-activity-head">
      <h3 id="tai-activity-h">TAI Activity</h3>
      <span className="tai-chip is-passive" data-tai-activity-count>{entries ? `${entries.length} ${entries.length === 1 ? 'entry' : 'entries'}` : 'Loading…'}</span>
      <button type="button" className="locai-pill tai-pill-tertiary" onClick={() => void load()}>Refresh</button>
    </header>
    <div className="tai-activity-controls">
      <label className="hub-field"><span>Effect</span><select value={effect} onChange={e => setEffect(e.target.value as ActivityEffect | '')} data-tai-activity-filter="effect">
        <option value="">All</option>{(['create', 'send', 'delete', 'spend', 'unknown'] as const).map(x => <option key={x} value={x}>{EFFECT_LABEL[x]}</option>)}</select></label>
      <label className="hub-field"><span>Outcome</span><select value={outcome} onChange={e => setOutcome(e.target.value)} data-tai-activity-filter="outcome">
        <option value="">All</option>{['verified', 'unverified', 'failed', 'needs-owner-look', 'checking', 'refused', 'duplicate'].map(x => <option key={x} value={x}>{OUTCOME_CHIP[x].label}</option>)}</select></label>
      <label className="hub-field"><span>Keep</span><select value={retention} onChange={async e => { const v = e.target.value as ActivityRetention; try { await activitySetRetention(v); setRetention(v); void load(); } catch (x) { setNote(String((x as Error).message)); } }} data-tai-activity-retention>
        <option value="forever">Forever</option><option value="1-year">1 year</option><option value="90-days">90 days</option></select></label>
      <div className="tai-activity-actions">
        <button type="button" className="locai-pill tai-pill-tertiary" onClick={async () => download('tai-activity.json', await activityExport('json'), 'application/json')} data-tai-activity-export="json">Export JSON</button>
        <button type="button" className="locai-pill tai-pill-tertiary" onClick={async () => download('tai-activity.csv', await activityExport('csv'), 'text/csv')} data-tai-activity-export="csv">Export CSV</button>
        <button type="button" className="locai-pill tai-pill-tertiary" disabled={!shown.length} title={shown.length ? undefined : 'Nothing to delete'} onClick={() => setConfirmDelete(shown.map(e => e.id))}>Delete shown…</button>
      </div>
    </div>
    {confirmDelete && <div className="tai-activity-confirm" role="alertdialog" aria-label="Delete activity entries" data-tai-activity-confirm>
      <span>Delete {confirmDelete.length} {confirmDelete.length === 1 ? 'entry' : 'entries'} from TAI Activity? This cannot be undone. Memories and Global Ledger receipts are not affected.</span>
      <button type="button" className="locai-pill tai-pill-danger" onClick={async () => { await activityDelete(confirmDelete); setConfirmDelete(null); void load(); }}>Delete</button>
      <button type="button" className="locai-pill tai-pill-tertiary" onClick={() => setConfirmDelete(null)}>Keep</button>
    </div>}
    {(pending.unrecorded > 0 || pending.storageError) && <div className="tai-activity-banner" role="alert" data-tai-activity-unrecorded={pending.unrecorded}>
      <p className="tai-fine">{pending.unrecorded > 0 ? `${pending.unrecorded} ${pending.unrecorded === 1 ? 'action TAI ran is' : 'actions TAI ran are'} not in this list yet. LocAI kept ${pending.unrecorded === 1 ? 'it' : 'them'} on this Mac and keeps trying to add ${pending.unrecorded === 1 ? 'it' : 'them'}; nothing is run again.` : ''}{pending.storageError ? ` ${pending.storageError}` : ''}</p>
      {pending.unrecorded > 0 && <button type="button" className="locai-pill" disabled={recovering} onClick={() => void recover()} data-tai-activity-recover>{recovering ? 'Adding…' : 'Try again now'}</button>}
    </div>}
    {(outcomeIssues.length > 0 || uncertain.length > 0) && <div className="tai-activity-banner" role="alert" data-tai-activity-uncertain={uncertain.length}>
      <p className="tai-fine">{uncertain.length > 0 ? `${uncertain.length === 1 ? `TAI can't confirm whether “${uncertain[0].title}” happened` : `TAI can't confirm whether ${uncertain.length} actions happened`}. Check ${uncertain.length === 1 ? 'it' : 'them'} before asking again; TAI won't retry on his own.` : ''}
        {outcomeIssues.length > 0 ? ` ${outcomeIssues[0].problem}` : ''}</p>
    </div>}
    {error && <p className="tai-fine" role="status">{error}</p>}
    {note && <p className="tai-fine" role="status">{note}</p>}
    {entries && !shown.length && !error && <p className="tai-fine">{entries.length ? 'Nothing matches these filters.' : 'Nothing yet. When TAI creates, sends or deletes something for you, it appears here.'}</p>}
    <div className="tai-activity-browser"><div className="tai-activity-browser-list">
    {days.map(([day, list]) => <div key={day} className="tai-activity-day" data-tai-activity-day={day}>
      <h4>{day}</h4>
      <ul className="tai-activity-list">{list.map(e => { const k = outcomeKey(e), isOpen = open === e.id; return <li key={e.id} className="tai-activity-row" data-tai-activity-entry={e.id} data-open={isOpen ? 'true' : 'false'}>
        <button type="button" className="tai-activity-summary" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : e.id)}>
          <span className="tai-activity-title" title={e.title}>{e.title}</span>
          <span className="tai-chip" data-effect={e.effect}>{EFFECT_LABEL[e.effect] ?? e.effect}</span>
          <span className="tai-chip" data-state={OUTCOME_CHIP[k]?.state ?? 'unknown'} data-tai-activity-outcome={k}>{outcomeLabel(e)}</span>
          <time className="tai-activity-time" dateTime={new Date(e.createdAt).toISOString()}>{time(e.createdAt)}</time>
        </button>

      </li>; })}</ul>
    </div>)}
    </div><aside className="tai-activity-inspector" aria-label="Action inspector"><h4>{selectedEntry?.title ?? 'Action inspector'}</h4>{selectedEntry ? inspector(selectedEntry) : <p>Select an action to inspect its origin, exact approval, result, verification and undo.</p>}</aside></div>
  </section>;
}
