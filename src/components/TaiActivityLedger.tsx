/**
 * v6.8.6.2 Gate F — TAI Activity (a TAI Tuning area). What TIA DID: every create, send and delete a capability ran, every
 * refusal of those (spend included) and every duplicate stop — grouped by day, with an effect chip, an outcome chip and the
 * time. A row expands in place (no card-in-card) to why, the approval, the verification evidence, links and the undo path.
 * Model costs are in the Global Ledger; an entry links to its receipts and never copies amounts. Entries are never edited;
 * deleting them is an explicit owner action with a confirmation. Retention: forever by default (90 days · 1 year · forever).
 */
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { activityAppend, activityRevision, subscribeActivity, activityDelete, activityExport, activityList, type ActivityEntry } from '../utils/tai/activity/client';
import { pendingSummary, recoverPendingActivity, subscribePendingActivity, pendingActivityRevision, pendingSetAside, pendingDismiss } from '../utils/tai/capabilities/pendingActivity';
import { actionRecordIssues, actionRecords, actionRecordsRevision, actionState, subscribeActionRecords } from '../utils/tai/capabilities/actionRecords';
import { groupHandsHistory } from '../utils/tai/hands/history';
import type { ParkingTerms } from '../utils/tai/hands/pilot';
import { Surface, SurfaceHead, Button, ButtonRow, Field, Segmented } from './ui';
import { BrowserEvidenceFrame } from './BrowserEvidenceFrame';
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
export const EFFECT_LABEL: Record<string, string> = { create: 'Creates', send: 'Sends', delete: 'Deletes', spend: 'Spends', unknown: 'Unknown effect', read: 'Reads', interact: 'Types and presses' };
const simulated = (e: ActivityEntry) => (e.method === 'simulation' || (e.method === 'macos-accessibility' && e.capabilityId.startsWith('hands.native.'))) && e.evidence?.simulation === true;
/** v6.8.7.1.1: no outcome stays "Checking…" past this. A check takes seconds (retries included); after two minutes with
 *  no outcome written, the entry reads "Uncertain · check it" with that reason. The record itself is unchanged. */
export const CHECKING_DEADLINE_MS = 2 * 60_000;
const stillChecking = (e: ActivityEntry, now: number) => now - e.createdAt < CHECKING_DEADLINE_MS;
/** v6.8.8.3 Gate C: a read that ran (a web page read, a LocAI Browser step, a desk look) changed nothing, so it carries no
 *  outcome badge: not "Unverified · no verifier", and not "Uncertain" for a check that was never due. A read whose own
 *  status is uncertain or failed still says so. */
export const quietRead = (e: Pick<ActivityEntry, 'effect' | 'status'>) => e.effect === 'read' && e.status === 'ran';
const outcomeKey = (e: ActivityEntry, now = Date.now()) => { if (quietRead(e)) return 'read'; const k = e.status === 'ran' ? (e.verification.spec || e.outcome !== 'unverified' ? e.outcome ?? 'checking' : 'unverified') : e.status === 'failed' ? 'failed' : e.status; return k === 'checking' && !stillChecking(e, now) ? 'uncertain' : k; };
const outcomeLabel = (e: ActivityEntry) => { const k = outcomeKey(e); if (k === 'read') return 'Read'; return k === 'unverified' && !e.verification.spec ? 'Unverified · no verifier' : OUTCOME_CHIP[k]?.label ?? k; };
const outcomeReasonOf = (e: ActivityEntry) => quietRead(e) ? null : e.outcomeReason ?? (outcomeKey(e) === 'uncertain' && (e.outcome ?? 'checking') === 'checking' ? 'No outcome was recorded within two minutes.' : null);
/** Days on screen at once. */
export const DAYS_SHOWN = 7;
const KIND_CHIPS = [{ id: 'create', label: 'Created' }, { id: 'send', label: 'Sent' }, { id: 'delete', label: 'Deleted' }, { id: 'interact', label: 'Typed or pressed' }, { id: 'read', label: 'Read' }, { id: 'spend', label: 'Spent' }, { id: 'unknown', label: 'Other' }, { id: 'simulation', label: 'Practice' }];
const OUTCOME_CHIPS = [{ id: 'verified', label: 'Verified' }, { id: 'needs-owner-look', label: 'Needs your look' }, { id: 'unverified', label: 'Unverified' }, { id: 'uncertain', label: 'Uncertain' }, { id: 'failed', label: 'Failed' }, { id: 'refused', label: 'Refused' }, { id: 'declined', label: 'Declined' }, { id: 'duplicate', label: 'Duplicate' }, { id: 'cancelled', label: 'Cancelled' }, { id: 'checking', label: 'Checking' }];
const dayKey = (ms: number) => new Date(ms).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
const time = (ms: number) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

function download(name: string, text: string, type: string) {
  const blob = new Blob([text], { type }), url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function TaiActivityLedger({ focusId, onOpenMemory }: { focusId?: string | null; onOpenMemory?: () => void }) {
  const [entries, setEntries] = useState<ActivityEntry[] | null>(null), [error, setError] = useState('');
  const [kind, setKind] = useState<string>('all'), [outcome, setOutcome] = useState<string>('all'), [query, setQuery] = useState(''), [page, setPage] = useState(0);
  const [open, setOpen] = useState<string | null>(focusId ?? null);
  const [confirmDelete, setConfirmDelete] = useState<string[] | null>(null), [undoing, setUndoing] = useState<string | null>(null), [note, setNote] = useState('');
  const loadSequence = useRef(0);
  const load = useCallback(async () => {
    const sequence = ++loadSequence.current;
    try { const list = await activityList({ limit: 500 }); if (sequence !== loadSequence.current) return; setEntries(list); setError(''); }
    catch (e) { if (sequence !== loadSequence.current) return; setError(`TIA Activity is not reachable: ${String((e as Error).message ?? e).slice(0, 160)}`); setEntries([]); }
  }, []);
  // v6.8.6.3 Gate A (A03): actions that ran but are not in this list yet. Opening TAI Activity retries them (records only).
  useSyncExternalStore(subscribePendingActivity, pendingActivityRevision, pendingActivityRevision);
  const pending = pendingSummary();
  // v6.8.6.6 Gate 2a: outcomes that could not be written this session, and attempts whose outcome is uncertain.
  useSyncExternalStore(subscribeActionRecords, actionRecordsRevision, actionRecordsRevision);
  const outcomeIssues = actionRecordIssues();
  const laterChecks = new Map((entries ?? []).filter(e => simulated(e) && e.status === 'ran' && e.evidence?.originalActionId && e.evidence?.confirmation).map(e => [String(e.evidence!.originalActionId), e]));
  const keyFor = (e: ActivityEntry) => simulated(e) && laterChecks.has(String(e.evidence?.actionId)) ? 'verified' : outcomeKey(e);
  const labelFor = (e: ActivityEntry) => simulated(e) ? laterChecks.has(String(e.evidence?.actionId)) ? 'Confirmed later' : e.status === 'ran' ? 'Recorded simulation' : outcomeLabel(e) : outcomeLabel(e);
  const uncertain = actionRecords().filter(r => actionState(r) === 'uncertain' && !laterChecks.has(r.actionId));
  const [recovering, setRecovering] = useState(false);
  const recover = useCallback(async () => {
    setRecovering(true);
    try { const ids = await recoverPendingActivity(activityAppend, r => clearRecordingIssue(r.activityId)); if (ids.length) void load(); }
    finally { setRecovering(false); }
  }, [load]);
  const ledgerRevision = useSyncExternalStore(subscribeActivity, activityRevision, activityRevision);
  useEffect(() => { void load(); }, [load, ledgerRevision]);
  useEffect(() => { void load(); if (pendingSummary().unrecorded > 0) void recover(); }, [load, recover]);
  // v6.8.7.1.1: while an entry is still being checked, look again each half minute (its deadline turns it Uncertain).
  const [, setTick] = useState(0);
  const anyChecking = (entries ?? []).some(e => e.status === 'ran' && (e.outcome ?? 'checking') === 'checking' && stillChecking(e, Date.now()));
  useEffect(() => { if (!anyChecking) return; const t = setInterval(() => setTick(n => n + 1), 30_000); return () => clearInterval(t); }, [anyChecking]);
  const focusedReceipt = useRef<string | null>(null);
  useEffect(() => { if (focusId) setOpen(focusId); }, [focusId]);
  useEffect(() => {
    if (!focusId) return;
    if (focusedReceipt.current !== focusId && entries?.some(e => e.id === focusId)) {
      [...document.querySelectorAll<HTMLElement>('[data-tai-activity-entry]')].find(el => el.getAttribute('data-tai-activity-entry') === focusId || !!el.querySelector(`[data-hands-step-receipt="${focusId}"]`))?.querySelector('button')?.focus();
      focusedReceipt.current = focusId;
    }
  }, [focusId, entries]);
  const words = query.trim().toLowerCase();
  const shown = useMemo(() => (entries ?? []).filter(e => (kind === 'all' || (kind === 'simulation' ? simulated(e) : !simulated(e) && e.effect === kind)) && (outcome === 'all' || keyFor(e) === outcome)
    && (!words || `${e.title} ${e.why.paraphrase} ${e.inputs}`.toLowerCase().includes(words))), [entries, kind, outcome, words]);
  // The chips offer only what is in the list, so neither row grows long.
  const kinds = useMemo(() => { const have = new Set<string>((entries ?? []).map(e => simulated(e) ? 'simulation' : e.effect)); return [{ id: 'all', label: 'All' }, ...KIND_CHIPS.filter(k => have.has(k.id))]; }, [entries]);
  const outcomes = useMemo(() => { const have = new Set<string>((entries ?? []).map(e => keyFor(e))); return [{ id: 'all', label: 'All' }, ...OUTCOME_CHIPS.filter(o => have.has(o.id))]; }, [entries, laterChecks]);
  useEffect(() => { setPage(0); }, [kind, outcome, words]);
  const groups = useMemo(() => groupHandsHistory(shown), [shown]);
  const allDays = useMemo(() => { const m = new Map<string, typeof groups>(); for (const group of groups) { const k = dayKey(group.entries[0].createdAt); m.set(k, [...(m.get(k) ?? []), group]); } return [...m.entries()]; }, [groups]);
  // A timeline, never a long scrolling list: DAYS_SHOWN days at a time, newest first, with Earlier and Later. The focused receipt's page is shown.
  const pages = Math.max(1, Math.ceil(allDays.length / DAYS_SHOWN));
  const focusPage = useMemo(() => { const i = focusId ? allDays.findIndex(([, list]) => list.some(g => g.id === focusId || g.entries.some(e => e.id === focusId))) : -1; return i < 0 ? null : Math.floor(i / DAYS_SHOWN); }, [focusId, allDays]);
  useEffect(() => { if (focusPage != null) setPage(focusPage); }, [focusPage]);
  const days = allDays.slice(Math.min(page, pages - 1) * DAYS_SHOWN, Math.min(page, pages - 1) * DAYS_SHOWN + DAYS_SHOWN);
  const undo = async (e: ActivityEntry) => {
    const eventId = String(e.undo?.args?.eventId ?? '');
    if (!eventId) return;
    const r = await deleteCreatedEvent(eventId, confirmCapabilityRun('sense.calendar.delete-created', { eventId }), { why: `Undo “${e.title}”` });
    setUndoing(null); setNote(r.deleted ? 'Deleted. The deletion is in your Activity list too.' : `Nothing was deleted: ${r.reason ?? 'unknown reason'}`); void load();
  };
  const selectedGroup = groups.find(g => g.id === open || g.entries.some(e => e.id === open));
  const selectedEntry = selectedGroup?.entries.find(e => e.id === open) ?? selectedGroup?.entries.at(-1);
  const inspector = (e: ActivityEntry) => {
    const approved = simulated(e) && e.evidence?.approvedTerms ? e.evidence.approvedTerms as ParkingTerms : null;
    return (<dl className="tai-activity-detail" data-tai-activity-detail={e.id}>
          <dt>Why</dt><dd>{e.why.paraphrase || '—'}{e.why.turnId ? ` · turn ${e.why.turnId.slice(0, 24)}` : ''} · asked by {e.why.requestedBy === 'owner-intent' ? 'you' : e.why.requestedBy} · {e.why.origin?.startsWith('remote:') ? `from ${e.why.origin.slice(7)}` : e.why.origin?.startsWith('trigger:') ? 'by a trigger' : 'at this Mac'}</dd>
          <dt>Where</dt><dd>{[e.where.app && `LocAI ${e.where.app === 'senses' ? 'Senses' : e.where.app}`, e.where.module, e.where.shortcut && `shortcut “${e.where.shortcut}”`].filter(Boolean).join(' · ') || 'LocAI'}</dd>
          {typeof e.evidence?.actor === 'string' && <><dt>Execution</dt><dd>Task {String(e.evidence.taskId ?? '—')} · {String(e.evidence.actor)} · {e.capabilityId} · step {String(e.evidence.currentStep ?? '—')} · {String(e.evidence.outcome ?? e.status)} · owner control: {String(e.evidence.ownerControl ?? '—')}</dd><dt>Source evidence</dt><dd>{String(e.evidence.source ?? '—')}{e.evidence.applicationName ? ` · ${e.evidence.applicationName}` : ''}{e.evidence.windowId ? ` · window ${e.evidence.windowId}` : ''}{e.evidence.document ? ` · ${e.evidence.document}` : ''} · observation {String(e.evidence.observationId ?? '—')} · revision {String(e.evidence.observationRevision ?? '—')}</dd></>}
          {e.method === 'locai-browser' && <><dt>Page</dt><dd>{String(e.evidence?.title || '—')} · {String(e.evidence?.origin || '—')} · task {String(e.evidence?.taskId ?? '—')} · step {String(e.evidence?.step ?? '—')}</dd>
            <dt>Proof</dt><dd>{e.evidence?.capturedBy === 'locai' && typeof e.evidence.frameId === 'string'
              ? <BrowserEvidenceFrame taskId={String(e.evidence.taskId)} frameId={e.evidence.frameId} sha256={String(e.evidence.sha256 ?? '')} capturedAt={Number(e.evidence.capturedAt)} title={String(e.evidence.title ?? '')} />
              : `No frame was captured${e.evidence?.frameError ? `: ${String(e.evidence.frameError)}` : '.'}`}</dd>
            <dt>TIA’s summary</dt><dd data-tai-summary>{String(e.evidence?.taiSummary ?? '—')}</dd></>}
          <dt>Approval</dt><dd>{e.approval ? `${e.approval.policy} · ${e.approval.by}${e.approval.at ? ` · ${time(e.approval.at)}` : ''}${e.approval.what ? ` · ${e.approval.what}` : ''}` : 'None needed'}</dd>
          <dt>Inputs</dt><dd>{e.inputs || '—'}{e.evidence?.recovered === true && !approved ? ' · Recovered earlier receipt; complete trip terms were not retained in that record.' : ''}</dd>
          {approved && <><dt>Approved booking</dt><dd>
            <p>{approved.airport} · {approved.lot}</p><p>{approved.arrival} / {approved.departure} · {approved.timezone}</p>
            <p>{approved.vehicle} · {approved.options.join(', ') || 'no options'}</p>
            <p>{(approved.amountMinor / 100).toFixed(2)} {approved.currency} total · {(approved.feesMinor / 100).toFixed(2)} fees included</p><p>{approved.materialTerms}</p>
          </dd></>}
          <dt>Result</dt><dd>{simulated(e) && e.evidence?.stepKind === 'proposed' ? 'Proposed only; no action executed' : simulated(e) && e.evidence?.stepKind === 'observed' ? 'Observed; no action executed' : e.status === 'ran' ? 'Ran' : OUTCOME_CHIP[e.status]?.label ?? e.status}{e.reason ? ` · ${e.reason}` : ''}</dd>
          <dt>Verification</dt><dd>{simulated(e) && laterChecks.has(String(e.evidence?.actionId)) ? `A later read-only simulation check matched confirmation ${laterChecks.get(String(e.evidence?.actionId))!.evidence!.confirmation}. The original attempt outcome is preserved.` : e.verification.spec ? `${outcomeLabel(e)}${outcomeReasonOf(e) ? ` · ${outcomeReasonOf(e)}` : ''} · checked through ${e.verification.spec} (${e.verification.channel} channel)` : outcomeReasonOf(e) ? `${outcomeLabel(e)} · ${outcomeReasonOf(e)}` : quietRead(e) ? 'A read: nothing was changed, so there is nothing to verify.' : 'No verifier for this capability.'}{e.evidenceRefs.length ? ` · evidence ${e.evidenceRefs.join(', ')}` : ''}</dd>
          <dt>Receipt</dt><dd>{e.id}{simulated(e) ? ` · simulated action ${e.evidence?.actionId ?? 'task step'}` : ''}</dd>
          <dt>Links</dt><dd>{e.globalLedgerRefs.length ? `Global Ledger receipts ${e.globalLedgerRefs.join(', ')}` : 'No model cost (local or $0 lanes)'}{e.events.some(x => x.memoryId) ? <> · <button type="button" className="locai-pill tai-pill-tertiary" onClick={onOpenMemory} disabled={!onOpenMemory}>Remembered (open TIA memory)</button></> : null}</dd>
          <dt>Undo</dt><dd>{!e.undo || e.undo.kind === 'none' ? 'No undo.' : e.undo.kind === 'manual' ? e.undo.instructions : e.undo.args?.eventId
            ? (undoing === e.id
              ? <span className="tai-activity-confirm" role="alertdialog" aria-label={`Delete ${e.title}`} data-tai-activity-undo-confirm>Delete “{e.title}” from your calendar? <button type="button" className="locai-pill tai-pill-danger" onClick={() => void undo(e)}>Delete</button><button type="button" className="locai-pill tai-pill-tertiary" onClick={() => setUndoing(null)}>Keep</button></span>
              : <button type="button" className="locai-pill" onClick={() => setUndoing(e.id)} data-tai-activity-undo={e.id}>Undo (asks first)</button>)
            : 'Undo needs the event id; delete it in Calendar.'}</dd>
        </dl>); };
  return <Surface className="tai-activity" aria-labelledby="tai-activity-h" data-tai-activity>
    <SurfaceHead id="tai-activity-h" title="Activity history" help="What TIA did, by day, with each receipt." actions={<><span className="tai-chip is-passive" data-tai-activity-count>{entries ? groups.some(g => g.run) ? `${groups.length} items · ${entries.length} receipts` : `${entries.length} ${entries.length === 1 ? 'entry' : 'entries'}` : 'Loading…'}</span><Button variant="quiet" onClick={() => void load()}>Refresh</Button></>} />
    <div className="tai-activity-controls" data-tai-activity-filters>
      <Field width="md" type="search" aria-label="Search activity" placeholder="Search what TIA did" value={query} onChange={e => setQuery(e.target.value)} data-tai-activity-search />
      {kinds.length > 1 && <Segmented label="Kind" tabs={kinds} value={kinds.some(k => k.id === kind) ? kind : 'all'} onChange={setKind} className="tai-activity-chips" />}
      {outcomes.length > 1 && <Segmented label="Outcome" tabs={outcomes} value={outcomes.some(o => o.id === outcome) ? outcome : 'all'} onChange={setOutcome} className="tai-activity-chips" />}
    </div>
    <ButtonRow>
      <Button variant="quiet" onClick={async () => download('tai-activity.json', await activityExport('json'), 'application/json')} data-tai-activity-export="json">Export JSON</Button>
      <Button variant="quiet" onClick={async () => download('tai-activity.csv', await activityExport('csv'), 'text/csv')} data-tai-activity-export="csv">Export CSV</Button>
      <Button variant="quiet" disabled={!shown.length} onClick={() => setConfirmDelete(shown.map(e=>e.id))}>Delete shown…</Button>
    </ButtonRow>
    {confirmDelete && <div className="tai-activity-confirm" role="alertdialog" aria-label="Delete activity entries" data-tai-activity-confirm>
      <span>Delete {confirmDelete.length} {confirmDelete.length === 1 ? 'entry' : 'entries'} from TIA Activity? This cannot be undone. Memories and Global Ledger receipts are not affected.</span>
      <button type="button" className="locai-pill tai-pill-danger" onClick={async () => { await activityDelete(confirmDelete); setConfirmDelete(null); void load(); }}>Delete</button>
      <button type="button" className="locai-pill tai-pill-tertiary" onClick={() => setConfirmDelete(null)}>Keep</button>
    </div>}
    {(pending.unrecorded > 0 || pending.storageError) && <div className="tai-activity-banner" role="alert" data-tai-activity-unrecorded={pending.unrecorded}>
      <p className="tai-fine">{pending.unrecorded > 0 ? `${pending.unrecorded} ${pending.unrecorded === 1 ? 'action TIA ran is' : 'actions TIA ran are'} not in this list yet. LocAI kept ${pending.unrecorded === 1 ? 'it' : 'them'} on this Mac and keeps trying to add ${pending.unrecorded === 1 ? 'it' : 'them'}; nothing is run again.` : ''}{pending.storageError ? ` ${pending.storageError}` : ''}</p>
      {pending.unrecorded > 0 && <button type="button" className="locai-pill" disabled={recovering} onClick={() => void recover()} data-tai-activity-recover>{recovering ? 'Adding…' : 'Try again now'}</button>}
    </div>}
    {pending.setAside > 0 && <div className="tai-activity-banner" role="status" data-tai-activity-set-aside={pending.setAside}>
      <p className="tai-fine">{pending.setAside === 1 ? 'One action TIA ran couldn’t be recorded' : `${pending.setAside} actions TIA ran couldn’t be recorded`}. TIA Activity refused {pending.setAside === 1 ? 'its record' : 'their records'}, so LocAI has stopped trying. Nothing is run again.</p>
      <ul className="tai-activity-set-aside">{pendingSetAside().map(r => <li key={r.activityId} data-tai-activity-set-aside-row={r.activityId}>
        <span>{r.entry.title || r.title} · {new Date(r.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}, {time(r.at)}{r.entry.status === 'uncertain' ? ' · outcome unknown' : ''}</span>
        <Button variant="quiet" onClick={() => pendingDismiss(r.activityId)} data-tai-activity-dismiss={r.activityId}>Dismiss</Button>
      </li>)}</ul>
      {pending.setAside > 1 && <Button variant="quiet" onClick={() => pendingDismiss()} data-tai-activity-dismiss-all>Dismiss all</Button>}
    </div>}
    {(outcomeIssues.length > 0 || uncertain.length > 0) && <div className="tai-activity-banner" role="alert" data-tai-activity-uncertain={uncertain.length}>
      <p className="tai-fine">{uncertain.length > 0 ? `${uncertain.length === 1 ? `TIA can't confirm whether “${uncertain[0].title}” happened` : `TIA can't confirm whether ${uncertain.length} actions happened`}. Check ${uncertain.length === 1 ? 'it' : 'them'} before asking again; TIA won't retry on her own.` : ''}
        {outcomeIssues.length > 0 ? ` ${outcomeIssues[0].problem}` : ''}</p>
    </div>}
    {error && <p className="tai-fine" role="status">{error}</p>}
    {note && <p className="tai-fine" role="status">{note}</p>}
    {entries && !shown.length && !error && <p className="tai-fine">{entries.length ? 'Nothing matches these filters.' : 'Nothing yet. What TIA does appears here as it happens.'}</p>}
    <div className="tai-activity-browser"><div className="tai-activity-browser-list">
    {days.map(([day, list]) => <div key={day} className="tai-activity-day" data-tai-activity-day={day}>
      <h4>{day}</h4>
      <ul className="tai-activity-list">{list.map(group => {
        const e = group.entries.at(-1)!, k = keyFor(e), isOpen = group.id === open || group.entries.some(step => step.id === open);
        return <li key={group.id} className="tai-activity-row" data-tai-activity-entry={e.id} data-hands-run={group.run ?? undefined} data-open={isOpen ? 'true' : 'false'}>
          <button type="button" className="tai-activity-summary" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : group.id)}>
            <span className="tai-activity-title">{group.run ? e.method === 'macos-accessibility' ? 'Native simulation run' : 'Parking simulation run' : e.title}</span>
            <span className="tai-chip" data-effect={e.effect}>{simulated(e) ? 'Simulation' : EFFECT_LABEL[e.effect] ?? e.effect}</span>
            {k !== 'read' && <span className="tai-chip" data-state={OUTCOME_CHIP[k]?.state ?? 'unknown'} data-tai-activity-outcome={k}>{labelFor(e)}</span>}
            <time className="tai-activity-time" dateTime={new Date(e.createdAt).toISOString()}>{time(e.createdAt)}</time>
          </button>
          {isOpen && group.run && <ol aria-label="Run steps" data-hands-timeline>{group.entries.map(step => <li key={step.id}>
            <Button variant="quiet" data-hands-step-receipt={step.id} onClick={() => setOpen(step.id)}>{time(step.createdAt)} · {step.title} · {outcomeLabel(step)}</Button>
            <p className="ui-note"><span className="tai-summary-label">TIA’s summary:</span> {step.reason} {step.evidence?.source ? `Source: ${step.evidence.source} · observation ${step.evidence.observationId ?? 'none'}` : ''}</p>
          </li>)}</ol>}
        </li>;
      })}</ul>
    </div>)}
    {pages > 1 && <ButtonRow className="tai-activity-pager" data-tai-activity-pager>
      <Button variant="quiet" size="sm" disabled={page <= 0} onClick={() => setPage(n => Math.max(0, n - 1))}>Later</Button>
      <span className="tai-fine">{days.length ? `${days[0][0]} to ${days[days.length - 1][0]}` : ''}</span>
      <Button variant="quiet" size="sm" disabled={page >= pages - 1} onClick={() => setPage(n => Math.min(pages - 1, n + 1))}>Earlier</Button>
    </ButtonRow>}
    </div><Surface as="aside" level={2} className="tai-activity-inspector" data-tai-avoid aria-label="Action inspector"><h4>{selectedEntry?.title ?? 'Action inspector'}</h4>{selectedEntry ? inspector(selectedEntry) : <p>Select an action or simulation to inspect its origin, exact approval, result, verification and undo.</p>}</Surface></div>
  </Surface>;
}
