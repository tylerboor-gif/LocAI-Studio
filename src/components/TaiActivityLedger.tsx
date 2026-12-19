/**
 * v6.8.6.2 Gate F — TAI Activity (a TAI Tuning area). What TIA DID: every create, send and delete a capability ran, every
 * refusal of those (spend included) and every duplicate stop — grouped by day, with an effect chip, an outcome chip and the
 * time. A row expands in place (no card-in-card) to why, the approval, the verification evidence, links and the undo path.
 * Model costs are in the Global Ledger; an entry links to its receipts and never copies amounts. Entries are never edited;
 * deleting them is an explicit owner action with a confirmation. Retention: forever by default (90 days · 1 year · forever).
 */
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { activityAppend, activityRevision, subscribeActivity, activityDelete, activityExport, activityList, type ActivityEntry } from '../utils/tai/activity/client';
import { pendingSummary, recoverPendingActivity, subscribePendingActivity, pendingActivityRevision, pendingSetAside, pendingDismiss } from '../utils/tai/capabilities/pendingActivity';
import { actionRecordIssues, actionRecords, actionRecordsRevision, actionState, subscribeActionRecords } from '../utils/tai/capabilities/actionRecords';
import { groupHandsHistory } from '../utils/tai/hands/history';
import { taiJobs } from '../utils/tai/jobs/client';
import type { JobQueue } from '../utils/tai/jobs/queue';
import { sleepStatus, type SleepStatus } from '../utils/tai/sleep/client';
import type { ParkingTerms } from '../utils/tai/hands/pilot';
import { Surface, Button, ButtonRow, Field, IconButton, Stat, StatStrip, StackedBars, HueLegend, MiniBar, ChipFilter, Badge, Popover, type Tone } from './ui';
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
/* v6.8.8.3 corrective G2. Cause of "Scanned object 1 · Uncertain · check it" after a scan that worked (Ty, 11-28): the scan's
   record (senses/deskScan.ts scanActivity) has no verifier (`verification.spec` null) and no outcome field, and outcomeKey
   read a missing outcome as "checking" whenever spec was null, so after CHECKING_DEADLINE_MS it turned "Uncertain". An
   outcome is only awaited when a verifier is due: with no verifier and no outcome written, a step that ran is "Unverified
   · no verifier" (grey), and "Uncertain · check it" is kept for a verifier's outcome that was never written. */
const outcomeKey = (e: ActivityEntry, now = Date.now()) => {
  if (quietRead(e)) return 'read';
  // v6.8.8.9 s6 (M1b): an uncertain entry closed later with its real outcome shows that outcome.
  const k = e.status === 'ran' ? (e.verification.spec ? e.outcome ?? 'checking' : e.outcome && e.outcome !== 'checking' ? e.outcome : 'unverified') : e.status === 'failed' ? 'failed' : e.status === 'uncertain' && e.outcome && e.outcome !== 'checking' ? e.outcome : e.status;
  return k === 'checking' && !stillChecking(e, now) ? 'uncertain' : k;
};
const outcomeLabel = (e: ActivityEntry) => { const k = outcomeKey(e); if (k === 'read') return 'Read'; return k === 'unverified' && !e.verification.spec ? 'Unverified · no verifier' : OUTCOME_CHIP[k]?.label ?? k; };
const outcomeReasonOf = (e: ActivityEntry) => quietRead(e) ? null : e.outcomeReason ?? (outcomeKey(e) === 'uncertain' && (e.outcome ?? 'checking') === 'checking' ? 'Its check was due, and no outcome was recorded within two minutes.' : null);
/** Outcomes that need Ty's look (the amber card and the "Needs a look" chip). */
export const NEEDS_LOOK = new Set(['needs-owner-look', 'uncertain', 'interrupted']);
/** A badge is coloured only when it carries news: Failed red, Needs a look amber, Verified green; everything else grey. */
export const outcomeTone = (k: string): Tone => (k === 'failed' ? 'bad' : NEEDS_LOOK.has(k) ? 'warn' : k === 'verified' ? 'good' : 'neutral');
/** Days of activity on the page; older days open in the "All days" popover. */
export const DAYS_SHOWN = 7;
const KIND_LABEL: Record<string, string> = { read: 'Reads', create: 'Creates', send: 'Sends', delete: 'Deletes', interact: 'Typed or pressed', spend: 'Spent', simulation: 'Practice', unknown: 'Other' };
const KIND_ONE: Record<string, string> = { read: 'read', create: 'create', send: 'send', delete: 'delete', interact: 'typed or pressed', spend: 'spend', simulation: 'practice', unknown: 'other' };
const kindCount = (k: string, n: number) => `${n} ${n === 1 ? KIND_ONE[k] : KIND_LABEL[k].toLowerCase()}`;
const KIND_ORDER = ['read', 'create', 'send', 'delete', 'interact', 'spend', 'simulation', 'unknown'];
const dayKey = (ms: number) => new Date(ms).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
const time = (ms: number) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
/** "Fri 3:12 PM", or just the time when it is today (G2b item 6: a past record never reads as current work). */
const whenLast = (ms: number, now = Date.now()) => ms >= startOfDay(now) ? time(ms) : `${new Date(ms).toLocaleDateString('en-US', { weekday: 'short', ...(now - ms > 6 * 86_400_000 ? { month: 'short', day: 'numeric' } : {}) })}, ${time(ms)}`;
const startOfDay = (ms: number) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function download(name: string, text: string, type: string) {
  const blob = new Blob([text], { type }), url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** TIA › Activity (v6.8.8.3 corrective G2, to the locked reference docs/reference/tia-design/activity.dc.html): a visual
 *  strip first (this week's actions by kind, what needs Ty in amber, what failed in red, what she worked on last), then
 *  Conversations beside one row of kind chips with counts, a search and the days, each folded into one summary line (a
 *  mini stacked bar and counts) and opened in place. Reads carry no badge; a badge is coloured only for Failed, Needs a
 *  look and Verified. The inspector appears only when an action is picked (four fields; the full receipt on demand).
 *  Retention ("Keep") lives in Abilities. */
export function TaiActivityLedger({ focusId, onOpenMemory, conversations, jobs, queue = taiJobs, readSleep = sleepStatus }: { focusId?: string | null; onOpenMemory?: () => void; /** the Conversations card, beside the list */ conversations?: ReactNode; /** Hub jobs and trigger approvals, above the days */ jobs?: ReactNode;
  /** G2b item 6: what is running now (her jobs, the Hub's among them) and whether a sleep pass (practice runs inside one) is running. */
  queue?: JobQueue; readSleep?: () => Promise<SleepStatus> }) {
  const [entries, setEntries] = useState<ActivityEntry[] | null>(null), [error, setError] = useState('');
  const [kind, setKind] = useState<string>('all'), [query, setQuery] = useState('');
  const [open, setOpen] = useState<string | null>(focusId ?? null), [openDays, setOpenDays] = useState<ReadonlySet<string>>(() => new Set([dayKey(Date.now())]));
  const [allDays, setAllDays] = useState(false), [receipt, setReceipt] = useState(false);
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
  useSyncExternalStore(queue.subscribe, () => queue.version, () => queue.version);
  // A sleep pass (and the practice inside it) runs in the launcher; read its state while Activity is open, every 30 s.
  const [sleepNow, setSleepNow] = useState<SleepStatus | null>(null);
  useEffect(() => { let live = true; const read = () => { readSleep().then(st => { if (live) setSleepNow(st); }, () => { if (live) setSleepNow(null); }); };
    read(); const t = setInterval(read, 30_000); return () => { live = false; clearInterval(t); }; }, [readSleep]);
  const outcomeIssues = actionRecordIssues();
  // v6.8.8.3 corrective G2: memoized (a new Map every render re-ran the memos below it and, with focusId set, looped).
  const laterChecks = useMemo(() => new Map((entries ?? []).filter(e => simulated(e) && e.status === 'ran' && e.evidence?.originalActionId && e.evidence?.confirmation).map(e => [String(e.evidence!.originalActionId), e])), [entries]);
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
  const kindOf = (e: ActivityEntry) => (simulated(e) ? 'simulation' : e.effect);
  const looks = (e: ActivityEntry) => NEEDS_LOOK.has(keyFor(e));
  const shown = useMemo(() => (entries ?? []).filter(e => (kind === 'all' || (kind === 'look' ? looks(e) : kindOf(e) === kind))
    && (!words || `${e.title} ${e.why.paraphrase} ${e.inputs}`.toLowerCase().includes(words))), [entries, kind, words, laterChecks]);
  // One row of chips with counts: All, Needs a look, and the kinds in the list.
  const chips = useMemo(() => {
    const all = entries ?? [], n = (f: (e: ActivityEntry) => boolean) => all.filter(f).length;
    return [{ id: 'all', label: 'All', count: all.length }, ...(all.some(looks) ? [{ id: 'look', label: 'Needs a look', count: n(looks), hue: 'look' }] : []),
      ...KIND_ORDER.filter(k => all.some(e => kindOf(e) === k)).map(k => ({ id: k, label: KIND_LABEL[k], count: n(e => kindOf(e) === k), hue: k }))];
  }, [entries, laterChecks]);
  const groups = useMemo(() => groupHandsHistory(shown), [shown]);
  const days = useMemo(() => { const m = new Map<string, typeof groups>(); for (const group of groups) { const k = dayKey(group.entries[0].createdAt); m.set(k, [...(m.get(k) ?? []), group]); } return [...m.entries()]; }, [groups]);
  // The focused receipt's day opens.
  useEffect(() => { if (!focusId) return; const d = days.find(([, list]) => list.some(g => g.id === focusId || g.entries.some(e => e.id === focusId))); if (d) setOpenDays(o => o.has(d[0]) ? o : new Set([...o, d[0]])); }, [focusId, days]);
  const toggleDay = (d: string, on?: boolean) => setOpenDays(o => { const n = new Set(o); if (on ?? !n.has(d)) n.add(d); else n.delete(d); return n; });
  // The visual strip: this week's actions by kind, what needs Ty, what failed, and what she worked on last.
  const now = Date.now(), weekStart = startOfDay(now) - 6 * 86_400_000;
  const week = useMemo(() => Array.from({ length: 7 }, (_, i) => {
    const from = weekStart + i * 86_400_000, list = (entries ?? []).filter(e => e.createdAt >= from && e.createdAt < from + 86_400_000);
    return { id: dayKey(from), short: new Date(from).toLocaleDateString('en-US', { weekday: 'short' }), name: dayKey(from), segments: KIND_ORDER.map(k => ({ id: k, hue: k, value: list.filter(e => kindOf(e) === k).length })) };
  }), [entries, weekStart]);
  const weekTotal = (entries ?? []).filter(e => e.createdAt >= weekStart).length;
  const needing = (entries ?? []).filter(looks), needCount = needing.length + pending.setAside + uncertain.length;
  const failedWeek = (entries ?? []).filter(e => e.createdAt >= weekStart && keyFor(e) === 'failed');
  const failedKinds = [...new Set(failedWeek.map(e => KIND_LABEL[kindOf(e)]?.toLowerCase() ?? 'actions'))];
  const latest = (entries ?? []).slice().sort((a, b) => b.createdAt - a.createdAt)[0] ?? null;
  /* G2b item 6 [T]: "Working on" is only work running now: an action in progress, a running job (a Hub job among them),
     or a sleep pass (practice runs inside one). The newest record is never shown as current work. */
  const running: Array<{ id: string; title: string; hue: string; line: string }> = [
    ...actionRecords().filter(r => actionState(r) === 'in-progress').map(r => ({ id: `a:${r.actionId}`, title: r.title, hue: 'interact', line: 'Running now' })),
    ...queue.jobs().filter(j => j.state === 'running').sort((a, b) => (b.startedAt ?? b.createdAt) - (a.startedAt ?? a.createdAt))
      .map(j => ({ id: `j:${j.id}`, title: j.title, hue: j.hub ? 'cloud' : 'read', line: `${j.hub ? 'Hub job' : 'Job'} · ${j.progress.trim() || 'Working'}` })),
    ...(sleepNow?.state === 'running' ? [{ id: 'sleep', title: 'Sleep pass', hue: 'simulation', line: sleepNow.open ? `Step ${sleepNow.open.done} of ${sleepNow.open.steps}` : 'Running now' }] : []),
  ];
  const stillChecks = (entries ?? []).filter(e => keyFor(e) === 'checking').length;
  const showMe = () => { setKind('look'); const d = needing[0] ? dayKey(needing[0].createdAt) : null; if (d) toggleDay(d, true); };
  const undo = async (e: ActivityEntry) => {
    const eventId = String(e.undo?.args?.eventId ?? '');
    if (!eventId) return;
    const r = await deleteCreatedEvent(eventId, confirmCapabilityRun('sense.calendar.delete-created', { eventId }), { why: `Undo “${e.title}”` });
    setUndoing(null); setNote(r.deleted ? 'Deleted. The deletion is in your Activity list too.' : `Nothing was deleted: ${r.reason ?? 'unknown reason'}`); void load();
  };
  const selectedGroup = groups.find(g => g.id === open || g.entries.some(e => e.id === open));
  const selectedEntry = selectedGroup?.entries.find(e => e.id === open) ?? selectedGroup?.entries.at(-1);
  /** The full receipt, on demand (the "Receipt" button): every field the record keeps. */
  const detail = (e: ActivityEntry) => {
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
          <dt>Inputs</dt><dd>{e.inputs || '—'}{e.evidence?.recovered === true && !approved ? ' · Recovered earlier receipt; complete trip terms were not retained in that record.' : ''}</dd>
          {approved && <><dt>Approved booking</dt><dd>
            <p>{approved.airport} · {approved.lot}</p><p>{approved.arrival} / {approved.departure} · {approved.timezone}</p>
            <p>{approved.vehicle} · {approved.options.join(', ') || 'no options'}</p>
            <p>{(approved.amountMinor / 100).toFixed(2)} {approved.currency} total · {(approved.feesMinor / 100).toFixed(2)} fees included</p><p>{approved.materialTerms}</p>
          </dd></>}
          <dt>Verification</dt><dd>{verification(e)}{e.evidenceRefs.length ? ` · evidence ${e.evidenceRefs.join(', ')}` : ''}</dd>
          <dt>Receipt</dt><dd>{e.id}{simulated(e) ? ` · simulated action ${e.evidence?.actionId ?? 'task step'}` : ''}</dd>
          <dt>Links</dt><dd>{e.globalLedgerRefs.length ? `Global Ledger receipts ${e.globalLedgerRefs.join(', ')}` : 'No model cost (local or $0 lanes)'}{e.events.some(x => x.memoryId) ? <> · <Button variant="quiet" size="sm" onClick={onOpenMemory} disabled={!onOpenMemory}>Remembered (open TIA memory)</Button></> : null}</dd>
        </dl>); };
  const verification = (e: ActivityEntry) => simulated(e) && laterChecks.has(String(e.evidence?.actionId)) ? `A later read-only simulation check matched confirmation ${laterChecks.get(String(e.evidence?.actionId))!.evidence!.confirmation}. The original attempt outcome is preserved.` : e.verification.spec ? `${outcomeLabel(e)}${outcomeReasonOf(e) ? ` · ${outcomeReasonOf(e)}` : ''} · checked through ${e.verification.spec} (${e.verification.channel} channel)` : outcomeReasonOf(e) ? `${outcomeLabel(e)} · ${outcomeReasonOf(e)}` : quietRead(e) ? 'A read: nothing was changed, so there is nothing to verify.' : 'No verifier for this capability.';
  /** The inspector: four fields, shown only when an action is picked. */
  const inspector = (e: ActivityEntry) => <Surface as="aside" className="tai-activity-inspector" aria-label="Action inspector" data-tai-avoid data-tai-activity-inspector={e.id}>
    <div className="tai-activity-inspector-head"><span className="ui-dot" data-hue={kindOf(e)} aria-hidden="true" /><h4>{e.title}</h4>
      <Button variant="quiet" size="sm" onClick={() => setReceipt(true)} data-tai-activity-receipt>Receipt</Button><IconButton icon="close" label="Close the inspector" onClick={() => setOpen(null)} /></div>
    <div className="tai-activity-fields">
      <div><span className="ui-stat-label">Where it came from</span><p>{e.why.requestedBy === 'owner-intent' ? (e.why.paraphrase || 'You asked') : e.why.origin?.startsWith('trigger:') ? 'An automation' : 'TIA, on her own'}{e.why.origin?.startsWith('remote:') ? ` · from ${e.why.origin.slice(7)}` : ''}</p></div>
      <div><span className="ui-stat-label">Approval</span><p>{e.approval ? `${e.approval.what || e.approval.policy}${e.approval.at ? ` · ${time(e.approval.at)}` : ''}` : quietRead(e) ? 'None needed: a read' : 'None needed'}</p></div>
      <div><span className="ui-stat-label">Result</span><p>{simulated(e) && e.evidence?.stepKind === 'proposed' ? 'Proposed only; no action executed' : simulated(e) && e.evidence?.stepKind === 'observed' ? 'Observed; no action executed' : e.status === 'ran' ? (quietRead(e) ? 'Read' : labelFor(e)) : OUTCOME_CHIP[e.status]?.label ?? e.status}{e.reason ? ` · ${e.reason}` : ''}</p></div>
      <div><span className="ui-stat-label">Undo</span><div>{!e.undo || e.undo.kind === 'none' ? <p>Nothing to undo</p> : e.undo.kind === 'manual' ? <p>{e.undo.instructions}</p> : e.undo.args?.eventId
        ? (undoing === e.id
          ? <span className="tai-activity-confirm" role="alertdialog" aria-label={`Delete ${e.title}`} data-tai-activity-undo-confirm>Delete “{e.title}” from your calendar? <Button variant="danger" size="sm" onClick={() => void undo(e)}>Delete</Button><Button variant="quiet" size="sm" onClick={() => setUndoing(null)}>Keep</Button></span>
          : <Button size="sm" onClick={() => setUndoing(e.id)} data-tai-activity-undo={e.id}>Undo (asks first)</Button>)
        : <p>Undo needs the event id; delete it in Calendar.</p>}</div></div>
    </div>
    {selectedGroup?.run && <ol className="tai-activity-steps" aria-label="Run steps" data-hands-timeline>{selectedGroup.entries.map(step => <li key={step.id}>
      <Button variant="quiet" size="sm" data-hands-step-receipt={step.id} onClick={() => setOpen(step.id)}>{time(step.createdAt)} · {step.title} · {outcomeLabel(step)}</Button>
    </li>)}</ol>}
  </Surface>;
  const dayLine = ([day, list]: [string, typeof groups]) => {
    const flat = list.flatMap(g => g.entries), isOpen = openDays.has(day);
    const counts = KIND_ORDER.map(k => ({ k, n: flat.filter(e => kindOf(e) === k).length })).filter(x => x.n);
    return <Surface key={day} className="tai-activity-day" data-tai-activity-day={day} data-open={isOpen ? 'true' : 'false'}>
      <button type="button" className="tai-activity-dayline" aria-expanded={isOpen} onClick={() => toggleDay(day)}>
        <span className="tai-activity-dayname">{day}</span>
        <MiniBar label={counts.map(c => kindCount(c.k, c.n)).join(', ')} segments={counts.map(c => ({ id: c.k, hue: c.k, value: c.n }))} />
        <span className="tai-activity-daysum">{counts.map(c => kindCount(c.k, c.n)).join(' · ')}</span>
        <span className="tai-activity-daycta">{isOpen ? 'Fold' : `Show ${list.length}`}</span>
      </button>
      {isOpen && <ul className="tai-activity-list">{list.map(group => {
        const e = group.entries.at(-1)!, k = keyFor(e), picked = group.id === open || group.entries.some(step => step.id === open);
        return <li key={group.id} className="tai-activity-row" data-tai-activity-entry={e.id} data-hands-run={group.run ?? undefined} data-open={picked ? 'true' : 'false'}>
          <button type="button" className="tai-activity-summary" aria-pressed={picked} onClick={() => setOpen(picked ? null : group.id)}>
            <span className="ui-dot" data-hue={kindOf(e)} aria-hidden="true" />
            <span className="tai-activity-title">{group.run ? e.method === 'macos-accessibility' ? 'Native simulation run' : 'Parking simulation run' : e.title}</span>
            {k !== 'read' && <Badge tone={outcomeTone(k)} data-state={OUTCOME_CHIP[k]?.state ?? 'unknown'} data-tai-activity-outcome={k}>{labelFor(e)}</Badge>}
            <time className="tai-activity-time" dateTime={new Date(e.createdAt).toISOString()}>{time(e.createdAt)}</time>
          </button>
        </li>;
      })}</ul>}
    </Surface>;
  };
  return <div className="tai-activity" data-tai-activity>
    <StatStrip className="tai-activity-strip" data-tai-activity-strip>
      <Stat className="is-wide" label="This week" value={weekTotal} unit={weekTotal === 1 ? 'action' : 'actions'} data-tai-activity-week>
        <StackedBars label="Actions by day this week" days={week} selected={[...openDays].find(d => week.some(w => w.id === d)) ?? null} onPick={d => toggleDay(d, true)} />
        <HueLegend label="Kinds" items={KIND_ORDER.filter(k => week.some(d => d.segments.some(x => x.id === k && x.value))).map(k => ({ hue: k, label: KIND_LABEL[k] }))} />
      </Stat>
      <Stat label="Needs your look" value={needCount} tone={needCount ? 'warn' : 'neutral'} data-tai-activity-needs={needCount}
        hint={needing[0] ? `“${needing[0].title}”: ${outcomeReasonOf(needing[0]) ?? labelFor(needing[0])}` : pending.setAside ? `${plural(pending.setAside, 'action')} ran but couldn’t be recorded` : uncertain.length ? `TIA can’t confirm whether “${uncertain[0].title}” happened` : 'Nothing waits for you'}
        action={needing.length ? <Button size="sm" onClick={showMe} data-tai-activity-show-me>Show me</Button> : undefined} />
      <Stat label="Failed this week" value={failedWeek.length} tone={failedWeek.length ? 'bad' : 'neutral'} data-tai-activity-failed={failedWeek.length}
        hint={failedWeek.length ? `${failedWeek.length === 1 ? 'one' : failedWeek.length === 2 ? 'both' : 'all'} ${failedKinds.join(' and ')}` : 'Nothing failed'} />
      <Stat label="Working on" value={<span className="tai-activity-latest">{running[0] ? running[0].title : 'Nothing running'}</span>} data-tai-activity-latest data-tai-activity-running={running.length}
        hint={running[0]
          ? <span className="tai-activity-latest-line"><span className="ui-dot" data-hue={running[0].hue} aria-hidden="true" />{running[0].line}{running.length > 1 ? ` · ${running.length - 1} more` : ''}</span>
          : latest ? <span className="tai-activity-latest-line tai-fine" data-tai-activity-last>Last: {latest.title} · {whenLast(latest.createdAt, now)}{stillChecks ? ` · ${plural(stillChecks, 'check')} still checking` : ''}</span> : undefined} />
    </StatStrip>
    {(pending.unrecorded > 0 || pending.storageError) && <div className="tai-activity-banner" role="alert" data-tai-activity-unrecorded={pending.unrecorded}>
      <p className="tai-fine">{pending.unrecorded > 0 ? `${pending.unrecorded} ${pending.unrecorded === 1 ? 'action TIA ran is' : 'actions TIA ran are'} not in this list yet. LocAI kept ${pending.unrecorded === 1 ? 'it' : 'them'} on this Mac and keeps trying to add ${pending.unrecorded === 1 ? 'it' : 'them'}; nothing is run again.` : ''}{pending.storageError ? ` ${pending.storageError}` : ''}</p>
      {pending.unrecorded > 0 && <Button size="sm" disabled={recovering} onClick={() => void recover()} data-tai-activity-recover>{recovering ? 'Adding…' : 'Try again now'}</Button>}
    </div>}
    {pending.setAside > 0 && <div className="tai-activity-banner" role="status" data-tai-activity-set-aside={pending.setAside}>
      <p className="tai-fine">{pending.setAside === 1 ? 'One action TIA ran couldn’t be recorded' : `${pending.setAside} actions TIA ran couldn’t be recorded`}. TIA Activity refused {pending.setAside === 1 ? 'its record' : 'their records'}, so LocAI has stopped trying. Nothing is run again.</p>
      <ul className="tai-activity-set-aside">{pendingSetAside().map(r => <li key={r.activityId} data-tai-activity-set-aside-row={r.activityId}>
        <span>{r.entry.title || r.title} · {new Date(r.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}, {time(r.at)}{r.entry.status === 'uncertain' ? ' · outcome unknown' : ''}</span>
        <Button variant="quiet" size="sm" onClick={() => pendingDismiss(r.activityId)} data-tai-activity-dismiss={r.activityId}>Dismiss</Button>
      </li>)}</ul>
      {pending.setAside > 1 && <Button variant="quiet" size="sm" onClick={() => pendingDismiss()} data-tai-activity-dismiss-all>Dismiss all</Button>}
    </div>}
    {(outcomeIssues.length > 0 || uncertain.length > 0) && <div className="tai-activity-banner" role="alert" data-tai-activity-uncertain={uncertain.length}>
      <p className="tai-fine">{uncertain.length > 0 ? `${uncertain.length === 1 ? `TIA can't confirm whether “${uncertain[0].title}” happened` : `TIA can't confirm whether ${uncertain.length} actions happened`}. Check ${uncertain.length === 1 ? 'it' : 'them'} before asking again; TIA won't retry on her own.` : ''}
        {outcomeIssues.length > 0 ? ` ${outcomeIssues[0].problem}` : ''}</p>
    </div>}
    <div className="tai-activity-columns">
      {conversations && <div className="tai-activity-conversations">{conversations}</div>}
      <div className="tai-activity-main">
        <div className="tai-activity-controls" data-tai-activity-filters>
          {chips.length > 1 && <ChipFilter label="Show" chips={chips} value={chips.some(c => c.id === kind) ? kind : 'all'} onChange={setKind} />}
          <Field width="md" type="search" aria-label="Search activity" placeholder="Search what TIA did" value={query} onChange={e => setQuery(e.target.value)} data-tai-activity-search />
          <ButtonRow className="tai-activity-tools">
            <Button variant="quiet" size="sm" onClick={async () => download('tai-activity.csv', await activityExport('csv'), 'text/csv')} data-tai-activity-export="csv">Export CSV</Button>
            <Button variant="quiet" size="sm" onClick={async () => download('tai-activity.json', await activityExport('json'), 'application/json')} data-tai-activity-export="json">Export JSON</Button>
            <Button variant="quiet" size="sm" disabled={!shown.length} onClick={() => setConfirmDelete(shown.map(e => e.id))} data-tai-activity-delete-shown>Delete shown…</Button>
          </ButtonRow>
        </div>
        {confirmDelete && <div className="tai-activity-confirm" role="alertdialog" aria-label="Delete activity entries" data-tai-activity-confirm>
          <span>Delete {confirmDelete.length} {confirmDelete.length === 1 ? 'entry' : 'entries'} from TIA Activity? This cannot be undone. Memories and Global Ledger receipts are not affected.</span>
          <Button variant="danger" size="sm" onClick={async () => { await activityDelete(confirmDelete); setConfirmDelete(null); void load(); }}>Delete</Button>
          <Button variant="quiet" size="sm" onClick={() => setConfirmDelete(null)}>Keep</Button>
        </div>}
        {jobs}
        {error && <p className="tai-fine" role="status">{error}</p>}
        {note && <p className="tai-fine" role="status">{note}</p>}
        {entries && !shown.length && !error && <p className="tai-fine">{entries.length ? 'Nothing matches.' : 'Nothing yet. What TIA does appears here as it happens.'}</p>}
        {/* v6.8.8.9 s9 (C4) [Ty, 12-13: "the Activity card opens beside its rows"]: the rows and a picked row's card side by
            side (the card first in the reading order, so on a narrow window it sits above the rows, never below them: s9A F1). */}
        <div className="tai-activity-split" data-tai-activity-split={selectedEntry ? 'beside' : 'rows'}>
          {selectedEntry && inspector(selectedEntry)}
          <div className="tai-activity-rows" data-tai-activity-rows>
            {days.slice(0, DAYS_SHOWN).map(dayLine)}
            {days.length > DAYS_SHOWN && <Button variant="secondary" size="sm" className="tai-activity-all-days" onClick={() => setAllDays(true)} data-tai-activity-all-days>All {days.length} days</Button>}
          </div>
        </div>
      </div>
    </div>
    {allDays && <Popover title="All days" meta={plural(days.length, 'day')} label="All days of activity" onClose={() => setAllDays(false)} className="tai-activity-days-popover" data-tai-activity-days-popover>{days.map(dayLine)}</Popover>}
    {receipt && selectedEntry && <Popover title={selectedEntry.title} meta="Receipt" label="Receipt" onClose={() => setReceipt(false)} className="tai-activity-receipt" data-tai-activity-receipt-popover>{detail(selectedEntry)}</Popover>}
  </div>;
}
