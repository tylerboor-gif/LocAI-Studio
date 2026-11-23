import {GitHubIssueDetail} from './GitHubIssueDetail';
import {connectGitHub} from '../utils/githubClient';
import {refreshGitHubTickets,isLegacyTicketFixture,useTicketSyncError,peekWorkQueueFocus,takeWorkQueueFocus,subscribeWorkQueueFocus} from '../utils/tickets';
import {patchTicketDraft} from '../utils/ticketDraft';
// ── WorkQueue.tsx (v6.6.3 §12, §13, §34, §37, §40) — the canonical backlog ──
// Work Queue OWNS the ticket. Routing creates references and a prepared draft
// elsewhere; nothing here sends a prompt or runs a job. "Build workplan" opens
// a Hub DRAFT with the ticket contract and waits for the Lead planner — no
// sample-app assumptions. The disposable sample fixture lives under Demo.
import { useEffect, useMemo, useRef, useState } from 'react';
import { confirmDraftTicket } from '../utils/workHandoff';
import {
  ensureTicketsLoaded, editTicket, useTickets, isTicketPersistPending, pendingPersistCount, retryTicketPersistence, deferTickets, reopenTickets, ownerCloseTickets, ownerResolveTickets, setTicketsReleaseBucket,
  TICKET_TYPE_ICON, TICKET_TYPE_LABEL, PRIORITY_LABEL, ticketMatchesFilter, TICKET_FILTERS,
  type HandoffIntent, type RouteDestination, type TicketFilter, type Ticket, type TicketType, type TicketPriority,
} from '../utils/tickets';
import { ensureJobsLoaded, repoStatus } from '../utils/hub';
import { requestWorkHandoff, relatedTicketSuggestions, type WorkHandoffInput } from '../utils/workHandoff';
import { fixWithHubOffer } from '../utils/hubBuild';
import { loadAttachment, saveAttachment, attachmentProblem, ATTACHMENT_ACCEPT } from '../utils/ticketAttachments';
import { providerOpsSnapshot } from '../utils/providerOps';
import type { ProviderConnection } from '../utils/providerConnections';
import { useSharedProjects } from '../utils/projectStore';
import { loadProjects } from '../utils/projectChat';
import { TicketIntakeSheet, type IntakeProvider } from './TicketIntake';

const ago = (at: number) => {
  const s = Math.max(0, Math.round((Date.now() - at) / 1000));
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
};

interface RouteTarget { destination: RouteDestination; destinationId?: string; intent: HandoffIntent; workflow?: 'self-heal'; label: string; local?: boolean; disabled?: boolean }

export function WorkQueue({ providers = [], connections = [] }: { catalogs?: Record<string, Array<{ id: string }>>; providers?: IntakeProvider[]; connections?: ProviderConnection[] }) {
  const [tickets, ready] = useTickets();
  const syncError=useTicketSyncError();
  const [intakeDraftId,setIntakeDraftId]=useState<string|undefined>();
  const [projects] = useSharedProjects();
  const [filter, setFilter] = useState<TicketFilter>('open');
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [openId, setOpenId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [intake, setIntake] = useState(false);
  const [roots, setRoots] = useState<Array<{ id: string; label: string }>>([]);
  const [repoRootId, setRepoRootId] = useState('');
  const [includeDiagnoses, setIncludeDiagnoses] = useState(false);
  const [sessions, setSessions] = useState<Array<{ id: string; name: string }>>([]);
  const [busy, setBusy] = useState(false);
  const [repairIds, setRepairIds] = useState<string[] | null>(null);
  const [repairOriginalIds, setRepairOriginalIds] = useState<string[]>([]);
  const [repairEdit, setRepairEdit] = useState<{ id: string; title: string; description: string; reproduction: string; acceptance: string } | null>(null);
  const [editing, setEditing] = useState<Pick<Ticket, 'id' | 'title' | 'description' | 'type' | 'priority' | 'attachmentIds'> & { reproduction: string; acceptance: string; tags: string; releaseBucket: string } | null>(null);
  const [attachmentNames, setAttachmentNames] = useState<Record<string, string>>({});

  useEffect(() => { void ensureTicketsLoaded(); void ensureJobsLoaded(); }, []);
  /* v6.8.8 Gate A — "Open in Work Queue" from one of TIA's proposals on Today: select that GitHub issue here, where Ty
     resolves or closes it with the owner actions above. Waits for the issue to be listed (one refresh if it is not). */
  const focusRefreshed = useRef(false);
  useEffect(() => {
    const take = (fromRequest = false) => {
      const n = peekWorkQueueFocus(); if (n == null) return;
      const t = tickets.find(x => x.github?.number === n);
      if (!t) { if (fromRequest || !focusRefreshed.current) { focusRefreshed.current = true; void refreshGitHubTickets(); } return; }
      takeWorkQueueFocus(); focusRefreshed.current = false;
      setFilter('all'); setOpenId(t.id); setSelected({ [t.id]: true });
      setNotice(`Issue #${n} is selected, from TIA’s proposal. Resolve or close it with the actions here; nothing was changed on GitHub.`);
    };
    take();
    return subscribeWorkQueueFocus(() => take(true));
  }, [tickets]);
  useEffect(() => {
    void repoStatus().then(r => { if (r.ok) setRoots((r.roots ?? []).map(x => ({ id: x.id, label: x.label }))); });
    void loadProjects('compare').then(list => setSessions(list.map(p => ({ id: p.id, name: p.name })).reverse().slice(0, 12))).catch(() => undefined);
  }, []);

  const counts = useMemo(() => Object.fromEntries(TICKET_FILTERS.map(([f]) => [f, tickets.filter(t => ticketMatchesFilter(t, f)).length])) as Record<TicketFilter, number>, [tickets]);
  const visible = useMemo(() => tickets.filter(t => ticketMatchesFilter(t, filter)).sort((a, b) => a.priority.localeCompare(b.priority) || b.updatedAt - a.updatedAt), [tickets, filter]);
  const selectedIds = tickets.filter(t => selected[t.id]).map(t => t.id);
  const [resolving, setResolving] = useState(false);
  const [resolveEv, setResolveEv] = useState({ fixedInVersion: '', regressionId: '', receipt: '', note: '' });

  /* v6.6.6.6 Gate K2 — ONE routing authority, grouped by PURPOSE. Repair with
     Hub is its own primary action, so it is not repeated here; the ticket
     inspector no longer carries a second copy of this router. */
  const targets: Array<{ group: string; items: RouteTarget[] }> = [
    { group: 'Discuss with model/provider', items: providers.flatMap(p => [
      { destination: 'interact' as const, destinationId: p.space, intent: 'diagnose' as const, label: `Diagnose with ${p.label}${p.connected ? '' : ' (not connected)'}`, local: p.local, disabled: !p.connected },
      { destination: 'interact' as const, destinationId: p.space, intent: 'discuss' as const, label: `Discuss with ${p.label}${p.connected ? '' : ' (not connected)'}`, local: p.local, disabled: !p.connected },
    ]) },
    { group: 'Open in Project', items: projects.slice(0, 30).map(p => ({ destination: 'project', destinationId: p.id, intent: 'diagnose', label: p.name })) },
    { group: 'Open in Roundtable', items: [
      { destination: 'roundtable', destinationId: 'new', intent: 'design-sprint', label: 'New engineering design sprint' },
      ...sessions.map(s => ({ destination: 'roundtable' as const, destinationId: s.id, intent: 'discuss' as const, label: `Add to “${s.name}”` })),
    ] },
  ];
  const keyOf = (t: RouteTarget) => `${t.destination}|${t.destinationId ?? ''}|${t.intent}|${t.workflow ?? 'generic'}`;
  const allTargets = targets.flatMap(g => g.items);

  const route = async (ids: string[], t: RouteTarget, extra: Partial<WorkHandoffInput> = {}) => {
    if (!ids.length) return;
    if (t.disabled) { setNotice('That provider is not connected.'); return; }
    setBusy(true);
    const r = await requestWorkHandoff({
      ticketIds: ids, destination: t.destination, destinationId: t.destinationId, provider: t.destination === 'interact' ? t.destinationId : undefined,
      intent: t.intent, workflow: t.workflow, repoRootId: repoRootId || undefined, destinationLabel: t.label, localDestination: t.local,
      includeDiagnoses: t.destination === 'hub' || t.destination === 'roundtable' ? true : includeDiagnoses,
      ...extra,
    });
    setBusy(false);
    setNotice(r.ok
      ? `Opened ${t.label} with ${ids.length} ticket${ids.length === 1 ? '' : 's'}${t.destination === 'hub' && repoRootId ? ' as a contained code job' : ''} — nothing was sent.`
      : `Routing failed: ${r.error}. The tickets are unchanged; try again.`);
  };

  /* v6.8.7.5 Gate 7 — "Fix with the Hub": ONE GitHub ticket starts a Hub job whose brief is the issue (title and body are
     the ask, its checklist the acceptance lines), as a code job on the ticket's repository. No preset, no hand set-up.
     The repository is the one chosen above, else the ticket's own, else this app's repository when it is registered. */
  const fixRoot = (t?: Ticket) => repoRootId || t?.repoRootId || roots.find(r => r.id === 'self')?.id || (roots.length === 1 ? roots[0].id : '');
  const fixOffer = (ids: string[]) => { const picked = tickets.filter(t => ids.includes(t.id)); return fixWithHubOffer(picked, fixRoot(picked[0]) || undefined); };
  const fixWithHub = async (ids: string[]) => {
    const picked = tickets.filter(t => ids.includes(t.id)), offer = fixWithHubOffer(picked, fixRoot(picked[0]) || undefined);
    if (!offer.enabled) { setNotice(offer.reason ?? 'This ticket cannot start a Hub job.'); return; }
    setBusy(true);
    const r = await requestWorkHandoff({ ticketIds: [picked[0].id], destination: 'hub', intent: 'build', repoRootId: fixRoot(picked[0]), destinationLabel: 'Fix with the Hub', start: 'fix-with-hub' });
    setBusy(false);
    setNotice(r.ok ? `Started a Hub job from ${picked[0].github ? `issue #${picked[0].github.number}` : picked[0].id}. The Lead is planning; nothing runs and nothing leaves this Mac until you press Go and approve the sheet.` : `Not started: ${r.error}. The ticket is unchanged.`);
  };
  /* One GitHub ticket → Fix with the Hub. Several tickets (or a ticket that is not a GitHub issue) keep the older bundle flow. */
  const fixOne = (ids: string[]) => ids.length === 1 && !!tickets.find(t => t.id === ids[0])?.github;

  const openRepairBundle = (ids: string[]) => {
    if (!repoRootId) { setNotice('Choose a repository before starting a code repair.'); return; }
    setAttachmentNames({});
    setRepairOriginalIds([...ids]);
    setRepairIds([...ids]);
  };
  const repairTickets = repairIds ? tickets.filter(t => repairIds.includes(t.id)) : [];
  const related = repairIds ? relatedTicketSuggestions(repairIds, tickets) : [];
  useEffect(() => {
    if (!repairIds) return;
    const ids = tickets.filter(t => repairIds.includes(t.id)).flatMap(t => t.attachmentIds);
    let live = true;
    void Promise.all(ids.map(async id => [id, (await loadAttachment(id))?.name ?? id] as const)).then(rows => {
      if (live) setAttachmentNames(Object.fromEntries(rows));
    });
    return () => { live = false; };
  }, [repairIds, tickets]);
  const confirmRepairBundle = async () => {
    if (!repairIds?.length || !repoRootId) return;
    const selectedProviders = new Set(repairTickets.map(t => t.provider ?? t.context?.provider).filter(Boolean));
    const snapshots = connections.filter(c => selectedProviders.has(c.id) || selectedProviders.has(c.name)).map(providerOpsSnapshot);
    const ids = [...repairIds];
    const original = [...repairOriginalIds];
    setRepairIds(null);
    await route(ids, { destination: 'hub', intent: 'build', workflow: 'self-heal', label: 'Repair with Hub' }, {
      repairBundle: {
        selectedTicketIds: ids,
        addedRelatedTicketIds: ids.filter(id => !original.includes(id)),
        removedTicketIds: original.filter(id => !ids.includes(id)),
        repoRootId,
        confirmedAt: Date.now(),
      },
      providerOpsSnapshots: snapshots,
    });
  };

  const setRelease = () => {
    const bucket = window.prompt('Release bucket for the selected tickets (e.g. vNext, v6.6.4). Empty clears it. This is a label only — no version is bumped.', '');
    if (bucket === null) return;
    setTicketsReleaseBucket(selectedIds, bucket);
    setNotice(bucket.trim() ? `Release set to ${bucket.trim()} on ${selectedIds.length} ticket(s).` : 'Release cleared.');
  };

  const open = tickets.find(t => t.id === openId) ?? null;
  const startEdit = (ticket: Ticket) => setEditing({ id: ticket.id, title: ticket.title, description: ticket.description, reproduction: ticket.reproduction ?? '',
    acceptance: ticket.acceptance.join('\n'), tags: (ticket.tags ?? []).join(', '), type: ticket.type, priority: ticket.priority, attachmentIds: [...ticket.attachmentIds], releaseBucket: ticket.releaseBucket ?? '' });

  return (
    <div className="wq">
      <header className="wq-head">
        <div>
          <div className="hub-kicker">Work Queue</div>
          <div className="hub-fine">GitHub Issues is the source of truth. Routing opens an unsent draft; jobs never start automatically.</div>
        </div>
        <span style={{ flex: 1 }} />
        {roots.length > 0 && (
          <label className="ticket-chip" title="Prepare read-only repository context when routing; a Hub route stages a FIXED COPY of it (the original is never written)">
            <span aria-hidden>⌘</span>
            <select value={repoRootId} onChange={e => setRepoRootId(e.target.value)} aria-label="Repository">
              <option value="">No repository</option>
              {roots.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
            </select>
          </label>
        )}
        {!isLegacyTicketFixture()&&<><button className="btn btn-ghost" onClick={()=>void connectGitHub().then(()=>refreshGitHubTickets()).catch(e=>setNotice(e instanceof Error?e.message:'Connection refused.'))}>Connect GitHub…</button><button className="btn btn-ghost" onClick={()=>void refreshGitHubTickets()}>Refresh issues</button><span className="hub-fine">{tickets.filter(t=>t.github).length} GitHub issues · {tickets.filter(t=>t.localKind==='unsent').length} unsent drafts</span></>}
        <button className="btn btn-primary" onClick={() => {setIntakeDraftId(undefined);setIntake(true);}}>＋ New ticket</button>
      </header>

      {syncError&&<div className="hub-attention" role="alert">{syncError} GitHub content may be stale. Drafts are not issues.</div>}
      <nav className="wq-filters" aria-label="Filters">
        {TICKET_FILTERS.map(([f, label]) => (
          <button key={f} type="button" className={`hub-cap ${filter === f ? 'on' : ''}`} aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {label} <span className="hub-count">{counts[f]}</span>
          </button>
        ))}
        {!ready && <span className="hub-fine">loading…</span>}
      </nav>

      {selectedIds.length > 0 && (
        <div className="wq-bulk" role="toolbar" aria-label="Selected tickets">
          <strong>{selectedIds.length} selected</strong>
          {/* v6.6.6.6 Gate K1 — ONE contextual action bar, in this order. */}
          {/* v6.6.6.9 WS-E1 — a thinking-surface draft routes only after the owner confirms it. */}
          {tickets.some(t => selectedIds.includes(t.id) && t.awaitingOwnerReview) && (
            <button className="btn btn-primary" data-wq-action="confirm-draft" onClick={() => {if(isLegacyTicketFixture()){for(const id of selectedIds)confirmDraftTicket(id);setNotice('Draft confirmed — it can now be routed.');}else {const draft=tickets.find(t=>selectedIds.includes(t.id)&&t.localKind==='unsent');if(!draft)return;patchTicketDraft({title:draft.title,description:draft.description,type:(['bug','feature','task','maintenance','integration'] as const).find(t=>t===draft.type)??'task',priority:draft.priority,reproduction:draft.reproduction,acceptance:draft.acceptance.join('\n'),tags:'',githubDraftId:draft.id,githubOperationId:undefined});setIntakeDraftId(draft.id);setIntake(true);}}}
              title="This ticket was drafted by a thinking surface at your request. Review/edit it, then confirm to allow routing or repair.">{isLegacyTicketFixture()?`Confirm draft${selectedIds.length===1?'':'s'}`:'Review and publish unsent draft…'}</button>
          )}
          {fixOne(selectedIds) && <button className="btn btn-primary" data-wq-action="fix" disabled={busy || !fixOffer(selectedIds).enabled} onClick={() => void fixWithHub(selectedIds)} title={fixOffer(selectedIds).reason ?? 'Start a Hub job whose brief is this issue, on a fixed copy of its repository. The Lead plans first; nothing runs and nothing leaves this Mac until you press Go and approve the sheet.'}>Fix with the Hub</button>}
          {!fixOne(selectedIds) && selectedIds.length > 1 && <span className="hub-fine" data-wq-fix-many>Fix with the Hub takes one ticket per job for now. Several tickets keep the older flow: Repair with Hub opens a bundle you set up by hand.</span>}
          {!fixOne(selectedIds) && <button className="btn btn-primary" data-wq-action="repair" disabled={busy || !repoRootId || tickets.some(t => selectedIds.includes(t.id) && t.awaitingOwnerReview)} onClick={() => openRepairBundle(selectedIds)} title={repoRootId ? 'Review an editable Repair Bundle, then stage a contained copy in Hub. No provider call.' : 'Choose a repository first.'}>Repair with Hub</button>}
          <label className="ticket-chip ticket-route" data-wq-action="discuss">
            <span aria-hidden>↗</span>
            <select value="" disabled={busy} aria-label="Discuss / Diagnose" onChange={e => { const t = allTargets.find(x => keyOf(x) === e.target.value); if (t) void route(selectedIds, t); }}>
              <option value="">Discuss / Diagnose…</option>
              {targets.filter(g => g.items.length).map(g => (
                <optgroup key={g.group} label={g.group}>{g.items.map(t => <option key={keyOf(t)} value={keyOf(t)} disabled={!!t.disabled}>{t.label}</option>)}</optgroup>
              ))}
            </select>
          </label>
          {isLegacyTicketFixture()?<>
          <button className="btn btn-ghost" data-wq-action="release" onClick={setRelease}>Set release…</button>
          <button className="btn btn-ghost" data-wq-action="resolve" onClick={() => setResolving(r => !r)} aria-expanded={resolving}>Resolve ticket{selectedIds.length === 1 ? '' : 's'}…</button>
          <button className="btn btn-ghost" data-wq-action="defer" onClick={() => { deferTickets(selectedIds); setNotice('Deferred.'); }}>Defer</button>
          </>:<button className="btn btn-ghost" onClick={()=>{setOpenId(selectedIds[0]);setNotice('Review one remote issue at a time. No bulk overwrite or automatic closure.');}}>Review issue changes…</button>}
          <button className="btn btn-ghost hub-link" data-wq-action="clear" onClick={() => { setSelected({}); setResolving(false); }}>Clear selection</button>
          <label className="hub-fine wq-bulk-opt" title="Off by default so a second model forms an independent opinion">
            <input type="checkbox" checked={includeDiagnoses} onChange={e => setIncludeDiagnoses(e.target.checked)} /> include earlier diagnoses
          </label>
          {isLegacyTicketFixture()&&resolving && (
            <div className="wq-resolve" data-resolve-form role="group" aria-label="Resolve tickets with evidence">
              <label className="hub-field"><span>Fixed in version</span><input data-resolve-field="fixedInVersion" value={resolveEv.fixedInVersion} onChange={e => setResolveEv(v => ({ ...v, fixedInVersion: e.target.value }))} placeholder="e.g. 6.6.6.6" /></label>
              <label className="hub-field"><span>Regression / test ID</span><input data-resolve-field="regressionId" value={resolveEv.regressionId} onChange={e => setResolveEv(v => ({ ...v, regressionId: e.target.value }))} placeholder="Bench claim id" /></label>
              <label className="hub-field"><span>Build / receipt</span><input data-resolve-field="receipt" value={resolveEv.receipt} onChange={e => setResolveEv(v => ({ ...v, receipt: e.target.value }))} placeholder="fingerprint or receipt" /></label>
              <label className="hub-field wq-resolve-note"><span>Note</span><input data-resolve-field="note" value={resolveEv.note} onChange={e => setResolveEv(v => ({ ...v, note: e.target.value }))} placeholder="What fixed it (optional)" /></label>
              <button className="btn btn-primary" data-resolve-confirm onClick={() => {
                ownerResolveTickets(selectedIds, resolveEv);
                setNotice(`Resolved ${selectedIds.length} ticket${selectedIds.length === 1 ? '' : 's'}${resolveEv.regressionId ? ` — linked to ${resolveEv.regressionId}` : ''}.`);
                setResolveEv({ fixedInVersion: '', regressionId: '', receipt: '', note: '' }); setResolving(false); setSelected({}); setOpenId(null);
              }}>Resolve {selectedIds.length}</button>
            </div>
          )}
        </div>
      )}
      {pendingPersistCount() > 0 && (
        <div className="hub-recovery" role="alert">
          <strong>{pendingPersistCount()} ticket(s) not saved to disk</strong>
          <span className="hub-fine">They stay here and cannot be routed until stored. LocAI is retrying.</span>
          <button className="btn btn-ghost" onClick={() => void retryTicketPersistence().then(ok => setNotice(ok ? 'Saved.' : 'Still not saved; retrying.'))}>Retry now</button>
        </div>
      )}
      {notice && <div className="hub-attention" role="status"><span className="hub-fine">{notice}</span></div>}

      {repairIds && (
        <section className="wq-repair-bundle" data-repair-bundle aria-label="Repair Bundle">
          <div className="hub-kicker">Repair Bundle · {repairIds.length} selected</div>
          <p className="hub-fine">Editable scope for repository <strong>{roots.find(r => r.id === repoRootId)?.label ?? repoRootId}</strong>. Confirming opens Hub and stages a contained copy. No provider call happens here.</p>
          {repairTickets.map(ticket => <article key={ticket.id} className="wq-diagnosis">
            <div><strong>{ticket.id} · {ticket.title}</strong> <span className={`wq-prio prio-${ticket.priority}`}>{PRIORITY_LABEL[ticket.priority]}</span></div>
            <div className="hub-fine">{TICKET_TYPE_LABEL[ticket.type]}{ticket.releaseBucket ? ` · ${ticket.releaseBucket}` : ''} · {ticket.diagnoses.length} diagnoses · {ticket.attachmentIds.length} attachments</div>
            {ticket.reproduction && <div className="hub-fine">Reproduce: {ticket.reproduction}</div>}
            {ticket.acceptance.length > 0 && <div className="hub-fine">Accept when: {ticket.acceptance.join(' · ')}</div>}
            {ticket.attachmentIds.length > 0 && <div className="hub-fine">Local evidence: {ticket.attachmentIds.map(id => attachmentNames[id] ?? id).join(', ')} — retained locally; not sent automatically.</div>}
            {repairEdit?.id === ticket.id ? <div className="wq-repair-edit" data-repair-ticket-edit>
              <label className="hub-field"><span>Title</span><input value={repairEdit.title} onChange={e => setRepairEdit({ ...repairEdit, title: e.target.value })} /></label>
              <label className="hub-field"><span>Description</span><textarea rows={3} value={repairEdit.description} onChange={e => setRepairEdit({ ...repairEdit, description: e.target.value })} /></label>
              <label className="hub-field"><span>Reproduction</span><textarea rows={2} value={repairEdit.reproduction} onChange={e => setRepairEdit({ ...repairEdit, reproduction: e.target.value })} /></label>
              <label className="hub-field"><span>Acceptance — one item per line</span><textarea rows={3} value={repairEdit.acceptance} onChange={e => setRepairEdit({ ...repairEdit, acceptance: e.target.value })} /></label>
              <div className="wq-actions"><button className="btn btn-ghost btn-sm" type="button" onClick={() => setRepairEdit(null)}>Cancel edit</button><button className="btn btn-primary btn-sm" type="button" disabled={!repairEdit.title.trim()} onClick={() => {
                editTicket(ticket.id, { title: repairEdit.title.trim(), description: repairEdit.description.trim(), reproduction: repairEdit.reproduction.trim() || undefined, acceptance: repairEdit.acceptance.split(/\r?\n/).map(x => x.trim()).filter(Boolean) });
                setRepairEdit(null);
              }}>Save ticket</button></div>
            </div> : <button className="hub-linkbtn" type="button" disabled={!!ticket.github} title={ticket.github?'Edit the GitHub issue through its reviewed detail first':undefined} onClick={() => setRepairEdit({ id: ticket.id, title: ticket.title, description: ticket.description, reproduction: ticket.reproduction ?? '', acceptance: ticket.acceptance.join('\n') })}>Navigate / Edit ticket</button>}
            <button className="hub-linkbtn" type="button" onClick={() => setRepairIds(repairIds.filter(id => id !== ticket.id))}>Remove from bundle</button>
          </article>)}
          {related.length > 0 && <div><div className="hub-kicker">Related tickets — suggestions only</div>{related.map(ticket => <button key={ticket.id} className="hub-chip" type="button" onClick={() => setRepairIds([...repairIds, ticket.id])}>＋ {ticket.id} · {ticket.title}</button>)}</div>}
          {new Set(repairTickets.map(t => t.releaseBucket).filter(Boolean)).size > 1 && <div className="hub-attention">This bundle spans release buckets. Consider splitting it or use Self-Building with a Build Plan for release-sized work.</div>}
          <div className="wq-actions"><button className="btn btn-ghost" onClick={() => setRepairIds(null)}>Cancel</button><button className="btn btn-primary" disabled={!repairIds.length || busy} onClick={() => void confirmRepairBundle()}>Confirm bundle → Hub</button></div>
        </section>
      )}

      <div className="wq-body">
        <ul className="wq-list" aria-label="Tickets">
          {visible.map(t => (
            <li key={t.id} className={`wq-row prio-${t.priority} ${openId === t.id ? 'open' : ''}`}>
              <input type="checkbox" checked={!!selected[t.id]} onChange={e => setSelected(s => ({ ...s, [t.id]: e.target.checked }))} aria-label={`Select ${t.title}`} />
              <button type="button" className="wq-main" onClick={() => setOpenId(openId === t.id ? null : t.id)}>
                <span className="wq-icon" title={TICKET_TYPE_LABEL[t.type]}>{TICKET_TYPE_ICON[t.type]}</span>
                <span className="wq-title">{t.github?`#${t.github.number} · `:!isLegacyTicketFixture()?t.localKind==='orphan'?'Legacy local reference · ':'UNSENT / NOT ON GITHUB · ':''}{t.title}</span>
                <span className="wq-meta">
                  <span className={`wq-prio prio-${t.priority}`}>{PRIORITY_LABEL[t.priority]}</span>
                  <span className={`wq-status s-${t.status}`}>{t.status}</span>
                  {isTicketPersistPending(t.id) && <span className="wq-tag wq-unsaved" title="Kept in memory; not yet on disk; cannot be routed">not saved</span>}
                  {t.releaseBucket && <span className="wq-tag">{t.releaseBucket}</span>}
                  {(t.repoRootId || t.context?.page) && <span className="wq-tag">{t.repoRootId ? `repo ${t.repoRootId}` : t.context?.page}</span>}
                  {t.diagnoses.length > 0 && <span className="wq-tag" title="Diagnoses attached">🩺 {t.diagnoses.length}</span>}
                  {t.attachmentIds.length > 0 && <span className="wq-tag" title="Attachments">📎 {t.attachmentIds.length}</span>}
                  {t.jobId && <span className="wq-tag" title="Linked Hub job">◆ job</span>}
                  <span className="hub-fine">{ago(t.updatedAt)}</span>
                </span>
              </button>
            </li>
          ))}
          {!visible.length && (
            <li className="hub-empty small">
              {tickets.length ? 'Nothing matches this filter.' : 'No tickets yet. Use ＋ Ticket in the top bar from anywhere, or ＋ New ticket here — a title and a type are enough.'}
            </li>
          )}
        </ul>

        {open?.github&&<aside className="wq-detail" aria-label="GitHub issue detail"><GitHubIssueDetail key={open.github.number} ticket={open} onSelect={()=>setSelected({[open.id]:true})}/></aside>}
        {open&&!open.github && (
          <aside className="wq-detail" aria-label="Ticket detail">
            <div className="hub-kicker">{TICKET_TYPE_ICON[open.type]} {TICKET_TYPE_LABEL[open.type]} · {PRIORITY_LABEL[open.priority]} · {open.status}</div>
            <strong>{open.title}</strong>
            {['resolved', 'closed'].includes(open.status) && <div className="hub-attention" data-ticket-history>Resolved history · no active routing. Reopen explicitly to resume work.</div>}
            {open.localKind==='orphan'&&!isLegacyTicketFixture()?<div className='hub-attention'>Read-only legacy local ID. Existing job/evidence links survive; no matching GitHub issue is fabricated.</div>:editing?.id === open.id ? <div className="wq-repair-edit" data-ticket-editor>
              <label className="hub-field"><span>Title</span><input value={editing.title} onChange={e => setEditing({ ...editing, title: e.target.value })} /></label>
              <label className="hub-field"><span>Description</span><textarea rows={3} value={editing.description} onChange={e => setEditing({ ...editing, description: e.target.value })} /></label>
              <label className="hub-field"><span>Reproduction</span><textarea rows={2} value={editing.reproduction} onChange={e => setEditing({ ...editing, reproduction: e.target.value })} /></label>
              <label className="hub-field"><span>Acceptance criteria · one per line</span><textarea rows={2} value={editing.acceptance} onChange={e => setEditing({ ...editing, acceptance: e.target.value })} /></label>
              <label className="hub-field"><span>Type</span><select value={editing.type} onChange={e => setEditing({ ...editing, type: e.target.value as TicketType })}>{Object.entries(TICKET_TYPE_LABEL).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
              <label className="hub-field"><span>Priority</span><select value={editing.priority} onChange={e => setEditing({ ...editing, priority: e.target.value as TicketPriority })}>{Object.entries(PRIORITY_LABEL).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
              <label className="hub-field"><span>Tags · comma separated</span><input value={editing.tags} onChange={e => setEditing({ ...editing, tags: e.target.value })} /></label>
              <label className="hub-field"><span>Release bucket</span><input value={editing.releaseBucket} onChange={e => setEditing({ ...editing, releaseBucket: e.target.value })} /></label>
              <label className="hub-field"><span>Attach evidence</span><input type="file" accept={ATTACHMENT_ACCEPT} multiple onChange={e => { const files = Array.from(e.target.files ?? []); const problem = attachmentProblem(files); if (problem) { setNotice(problem); return; } void Promise.all(files.map(saveAttachment)).then(saved => setEditing(current => current?.id === open.id ? { ...current, attachmentIds: [...current.attachmentIds, ...saved.map(x => x.id)] } : current)); }} /></label>
              {editing.attachmentIds.map(id => <button key={id} type="button" className="hub-linkbtn" onClick={() => setEditing({ ...editing, attachmentIds: editing.attachmentIds.filter(x => x !== id) })}>Remove linked evidence {id}</button>)}
              {['resolved', 'closed'].includes(open.status) && <div className="hub-fine">Editing resolved history is an explicit owner action. Status and resolution evidence remain unchanged.</div>}
              <div className="wq-actions"><button className="btn btn-ghost btn-sm" onClick={() => setEditing(null)}>Cancel</button><button className="btn btn-primary btn-sm" data-save-ticket disabled={!editing.title.trim()} onClick={() => {
                editTicket(open.id, { title: editing.title, description: editing.description, reproduction: editing.reproduction.trim() || undefined,
                  acceptance: editing.acceptance.split(/\r?\n/).map(x => x.trim()).filter(Boolean), tags: editing.tags.split(',').map(x => x.trim()).filter(Boolean),
                  type: editing.type, priority: editing.priority, attachmentIds: editing.attachmentIds, releaseBucket: editing.releaseBucket.trim() || undefined });
                setEditing(null); setNotice(isLegacyTicketFixture()?'Saved canonical Work Queue ticket.':'Saved unsent draft; not on GitHub.');
              }}>Save ticket</button></div>
            </div> : <button className="btn btn-ghost btn-sm" data-edit-ticket onClick={() => startEdit(open)}>Edit ticket</button>}
            {open.integrationTarget && <div className="hub-fine">{open.integrationKind} · {open.integrationTarget}</div>}
            {open.description && <p className="wq-desc">{open.description}</p>}
            {open.acceptance.length > 0 && <><div className="hub-kicker">Acceptance</div><ul>{open.acceptance.map((a, i) => <li key={i}>{a}</li>)}</ul></>}
            {(isLegacyTicketFixture()||open.localKind!=='orphan')&&!['resolved', 'closed'].includes(open.status) && <><div className="hub-kicker">Route this ticket</div>
            <div className="wq-route-pills">
              {/* v6.6.6.6 Gate K2 — no second router here: routing lives in the one selection bar. */}
              {open.github && <button className="btn btn-primary btn-sm" data-inspector-fix disabled={busy || !fixOffer([open.id]).enabled} title={fixOffer([open.id]).reason ?? 'Start a Hub job whose brief is this issue. The Lead plans first; nothing runs and nothing leaves this Mac until you press Go and approve the sheet.'} onClick={() => void fixWithHub([open.id])}>Fix with the Hub</button>}
              <button className="btn btn-ghost btn-sm" data-inspector-select onClick={() => setSelected({ [open.id]: true })}>Select to route / resolve</button>
            </div></>}
            <div className="hub-kicker">Diagnoses ({open.diagnoses.length}) — kept side by side</div>
            <div className="wq-diagnoses">
              {open.diagnoses.map(d => (
                <div key={d.id} className="wq-diagnosis">
                  <div className="hub-fine">{d.provider ?? '?'} {d.model ?? ''} · {d.surface} · {d.confidence ?? 'unknown'} confidence{d.independent === false ? ' · saw earlier diagnoses' : ''} · {new Date(d.at).toLocaleString()}</div>
                  {d.rootCause && <p><strong>Root cause:</strong> {d.rootCause}</p>}
                  {d.proposedFix && <p><strong>Proposed fix:</strong> {d.proposedFix}</p>}
                  {d.evidence.length > 0 && <div className="hub-fine">Evidence: {d.evidence.map(e => e.path ? `${e.path}:${e.from ?? ''}${e.to ? `-${e.to}` : ''}${e.fingerprint ? ` (${e.fingerprint.slice(0, 8)})` : ''}` : e.detail).join(' · ')}</div>}
                  {!d.rootCause && <pre className="hub-pre">{d.raw.slice(0, 1600)}</pre>}
                </div>
              ))}
              {!open.diagnoses.length && <span className="hub-fine">None yet. Route to a model, then use “Attach latest reply as diagnosis”.</span>}
            </div>
            <div className="hub-kicker">Route history</div>
            {open.routes.length ? open.routes.slice().reverse().slice(0, 12).map(r => (
              <div key={r.id} className="hub-fine">{new Date(r.at).toLocaleString()} · {r.destination}{r.destinationId ? ` ${r.destinationId}` : ''} · {r.intent ?? ''} · {r.outcome ?? 'pending'}{r.error ? ` — ${r.error}` : ''}</div>
            )) : <span className="hub-fine">Not routed yet.</span>}
            {isLegacyTicketFixture()&&<div className="wq-actions">
              {open.status === 'deferred' || open.status === 'resolved'
                ? <button className="btn btn-ghost btn-sm" onClick={() => reopenTickets([open.id])}>Reopen</button>
                : open.status !== 'closed' && <button className="btn btn-ghost btn-sm" onClick={() => deferTickets([open.id])}>Defer</button>}
              {open.status !== 'closed' && (
                <button className="btn btn-ghost btn-sm" title="Owner-only administrative close" onClick={() => {
                  const note = window.prompt('Close this ticket? Closing is an owner decision. Note (optional):', '');
                  if (note !== null) ownerCloseTickets([open.id], note.trim() || 'Closed by the owner.');
                }}>Close…</button>
              )}
            </div>}
          </aside>
        )}
      </div>


      {intake && <TicketIntakeSheet draftTicketId={intakeDraftId} providers={providers} onClose={() => setIntake(false)} onDone={msg => { setIntake(false); setNotice(msg); }} />}
    </div>
  );
}
