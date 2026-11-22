import {githubOwnerAction,readGitHubMetadata,type GitHubMetadata} from '../utils/githubClient';
import {isLegacyTicketFixture} from '../utils/tickets';
import {githubIssueBody,type TicketDraft} from '../utils/workHandoff';
import {GitHubReview,type GitHubPreview} from './GitHubReview';
// ── TicketIntake.tsx (v6.6.3 §3, §41, §42) — capture work in ~5 seconds ──────
// The global "＋ Ticket" pill and its sheet. Minimum fields: type + title.
// The ticket is written to Work Queue FIRST; the chosen route is a follow-on
// action that opens a prepared draft and never sends anything.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  estimateTicket, DEFAULT_DIAGNOSIS_POLICY, diagnosisModelsFor, type DiagnosisEvidence,
} from '../utils/ticketEstimate';
import { activeConversationId, conversationById } from '../utils/conversationStore';
import { rateOrNull } from '../utils/pricing';
import {
  ensureTicketDraftLoaded, getTicketDraft, patchTicketDraft, getTicketAttachments,
  setTicketAttachments, clearTicketDraft, subscribeTicketDraft, ticketDraftIsDirty,
  attachmentWarning, takeTicketSheetRequest, subscribeTicketSheetRequests,
} from '../utils/ticketDraft';
import { HubSheet } from './HubMissionControlUI';
import { Overlay } from './Overlay';
import { INTAKE_TYPES, TICKET_TYPE_ICON, TICKET_TYPE_LABEL, PRIORITY_LABEL, ensureTicketsLoaded, type TicketPriority, type TicketType, type HandoffIntent, type RouteDestination } from '../utils/tickets';
import { ATTACHMENT_ACCEPT, ATTACHMENT_LIMITS, attachmentProblem, saveAttachment } from '../utils/ticketAttachments';
import { captureTicketContext } from '../utils/appContext';
import { submitTicket } from '../utils/workHandoff';
import { useSharedProjects } from '../utils/projectStore';
import { loadProjects } from '../utils/projectChat';
import { repoStatus } from '../utils/hub';

export interface IntakeProvider { space: string; label: string; connected: boolean; local?: boolean }

export interface RouteChoice {
  destination: RouteDestination;
  destinationId?: string;
  intent: HandoffIntent;
  label: string;
  local?: boolean;
  provider?: string;
  model?: string;
}

const QUEUE: RouteChoice = { destination: 'queue', intent: 'discuss', label: 'Work Queue (defer)' };

function TicketThumb({ file }: { file: File }) {
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const next = URL.createObjectURL(file);
    if(image.current)image.current.src=next;
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return <img ref={image} className="ticket-thumb" alt="" />;
}

export function TicketPill({ providers, compact }: { providers: IntakeProvider[]; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  /* v6.8.8 Gate A — one of TIA's proposals on Today prefilled the draft and asked for the sheet: open it here. */
  useEffect(() => { const take = () => { if (takeTicketSheetRequest()) setOpen(true); }; take(); return subscribeTicketSheetRequests(take); }, []);
  useEffect(() => { if (!toast) return; const t = window.setTimeout(() => setToast(null), 4200); return () => window.clearTimeout(t); }, [toast]);
  return (
    <>
      <button type="button" className={`ticket-pill ${compact ? 'compact' : ''}`} onClick={() => setOpen(true)}
        title="Capture a bug, feature, task, maintenance item or new integration. It goes to Work Queue first." aria-label="New ticket">
        <span aria-hidden>＋</span><span className="ticket-pill-label">Ticket</span>
      </button>
      {open && <TicketIntakeSheet providers={providers} onClose={() => setOpen(false)} onDone={msg => { setOpen(false); setToast(msg); }} />}
      {toast && <Overlay><div className="ticket-toast" role="status" aria-live="polite">{toast}</div></Overlay>}
    </>
  );
}

export function TicketIntakeSheet({ providers, onClose, onDone, draftTicketId }: { draftTicketId?:string; providers: IntakeProvider[]; onClose: () => void; onDone: (message: string) => void }) {
  /* ── v6.6.5.1 §11 — THE DRAFT IS NOT OWNED BY THIS COMPONENT ──────────────
     Every field below used to be `useState` here, and this sheet is mounted as
     `{open && <TicketIntakeSheet/>}`. Closing the overlay unmounted it, and so
     did switching conversation, provider or space — each of which re-renders
     the topbar. The draft died with the component every time. It now lives in
     utils/ticketDraft.ts, outside React, and clears only on a successful
     create or an explicit discard. */
  useSyncExternalStore(subscribeTicketDraft, getTicketDraft, getTicketDraft);
  useEffect(() => { void ensureTicketDraftLoaded(); }, []);
  const d = getTicketDraft();
  const [githubMeta,setGithubMeta]=useState<GitHubMetadata>({labels:[],milestones:[]});
  const [githubPreview,setGithubPreview]=useState<GitHubPreview|null>(null);
  const [preparedGithub,setPreparedGithub]=useState<{draft:TicketDraft;route:Parameters<typeof submitTicket>[1]}|null>(null);
  useEffect(()=>{if(!isLegacyTicketFixture())void readGitHubMetadata().then(setGithubMeta).catch(()=>undefined);},[]);

  const type = d.type as TicketType;
  const setType = (v: TicketType) => patchTicketDraft({ type: v as never });
  const priority = d.priority as TicketPriority;
  const setPriority = (v: TicketPriority) => patchTicketDraft({ priority: v as never });
  const title = d.title;
  const setTitle = (v: string) => patchTicketDraft({ title: v });
  const description = d.description;
  const setDescription = (v: string) => patchTicketDraft({ description: v });
  const integrationKind = d.integrationKind;
  const setIntegrationKind = (v: 'model' | 'provider' | 'service') => patchTicketDraft({ integrationKind: v });
  const integrationTarget = d.integrationTarget;
  const setIntegrationTarget = (v: string) => patchTicketDraft({ integrationTarget: v });
  const files = getTicketAttachments();
  const setFiles = (v: File[] | ((prev: File[]) => File[])) =>
    setTicketAttachments(typeof v === 'function' ? v(getTicketAttachments()) : v);
  const route = (d.route as RouteChoice | undefined) ?? QUEUE;
  const setRoute = (v: RouteChoice | ((prev: RouteChoice) => RouteChoice)) =>
    patchTicketDraft({ route: typeof v === 'function' ? (v as (p: RouteChoice) => RouteChoice)(route) : v });
  const repoRootId = d.repoRootId;
  const setRepoRootId = (v: string) => patchTicketDraft({ repoRootId: v });
  const [fileError, setFileError] = useState('');
  const [roots, setRoots] = useState<Array<{ id: string; label: string }>>([]);
  const [sessions, setSessions] = useState<Array<{ id: string; name: string }>>([]);
  const [busy, setBusy] = useState(false);
  /* ── v6.6.5.1 §12/§14 — SAY WHAT IT WILL COST BEFORE IT RUNS ─────────────
     Recomputed locally whenever the body, model, attachments or repository
     selection change. Opening this preview calls nothing and costs nothing. */
  const policy = (d.diagnosisPolicy as typeof DEFAULT_DIAGNOSIS_POLICY | undefined) ?? DEFAULT_DIAGNOSIS_POLICY;
  const setPolicy = (fn: (p: typeof DEFAULT_DIAGNOSIS_POLICY) => typeof DEFAULT_DIAGNOSIS_POLICY) => {
    patchTicketDraft({ diagnosisPolicy: fn(policy) });
  };
  const [sendImages, setSendImages] = useState(true);
  const diagnosisModels = diagnosisModelsFor(String(route.provider ?? route.destinationId ?? ''));
  const SPACE_SURFACE: Record<string, string> = {
    xai: 'chat', gpt: 'gpt-chat', gemini: 'gemini-chat', claude: 'claude-chat',
    kimi: 'kimi-chat', deepseek: 'deepseek-chat', zai: 'zai-chat', alibaba: 'alibaba-chat',
  };
  const destSurface = SPACE_SURFACE[String(route.provider ?? route.destinationId ?? '')];
  const destModel = destSurface ? (conversationById(activeConversationId(destSurface) ?? '')?.config as { model?: string } | undefined)?.model : undefined;
  const diagnosisModel = d.diagnosisModel || destModel || route.model || diagnosisModels[0]?.id || '';
  const estimate = (() => {
    const provider = (route as { provider?: string }).provider ?? '';
    const model = diagnosisModel;
    if (!provider || !model) return null;
    const isImage = (f: File) => f.type.startsWith('image/');
    const evidence: DiagnosisEvidence = {
      repoRootId: repoRootId || undefined,
      repoLabel: roots.find(r => r.id === repoRootId)?.label,
      projectFiles: [], roundtableFiles: [],
      attachmentsSent: files
        .filter(f => sendImages || !isImage(f))
        .map(f => ({ name: f.name, bytes: f.size, isImage: isImage(f) })),
      attachmentsLocalOnly: sendImages ? [] : files.filter(isImage).map(f => ({ name: f.name, bytes: f.size })),
    };
    return estimateTicket({
      provider, model, title, description, evidence, policy,
      rate: rateOrNull(provider as never, model),
    });
  })();

  const [error, setError] = useState('');
  const [projects] = useSharedProjects();
  useEffect(() => {
    const existing = getTicketDraft().origin;
    if (!existing) patchTicketDraft({ origin: captureTicketContext() });
  }, []);
  const context = (d.origin as ReturnType<typeof captureTicketContext> | undefined) ?? captureTicketContext();
  const titleRef = useRef<HTMLInputElement>(null);
  useEffect(() => { titleRef.current?.focus(); void ensureTicketsLoaded(); }, []);
  useEffect(() => {
    let live = true;
    void repoStatus().then(r => { if (live && r.ok) setRoots((r.roots ?? []).map(x => ({ id: x.id, label: x.label }))); });
    void loadProjects('compare').then(list => { if (live) setSessions(list.map(p => ({ id: p.id, name: p.name })).reverse().slice(0, 12)); }).catch(() => undefined);
    return () => { live = false; };
  }, []);

  const choices: Array<{ group: string; items: RouteChoice[] }> = [
    { group: 'Defer', items: [QUEUE] },
    { group: 'Diagnose in Interact', items: providers.map(p => ({ destination: 'interact' as const, destinationId: p.space, provider: p.space, intent: 'diagnose' as const, label: `${p.label}${p.connected ? '' : ' (not connected)'}`, local: p.local })) },
    { group: 'Open in a Project', items: projects.slice(0, 20).map(p => ({ destination: 'project' as const, destinationId: p.id, intent: 'diagnose' as const, label: p.name })) },
    { group: 'Roundtable', items: [
      { destination: 'roundtable' as const, destinationId: 'new', intent: 'design-sprint' as const, label: 'New engineering design sprint' },
      ...sessions.map(s => ({ destination: 'roundtable' as const, destinationId: s.id, intent: 'discuss' as const, label: `Add to “${s.name}”` })),
    ] },
    { group: 'Hub', items: [{ destination: 'hub' as const, intent: 'build' as const, label: 'Draft a Mission Control job' }] },
  ];
  const keyOf = (c: RouteChoice) => `${c.destination}|${c.destinationId ?? ''}|${c.intent}`;
  const all = choices.flatMap(g => g.items);

  const addFiles = (incoming: File[]) => {
    const next = [...files, ...incoming];
    const problem = attachmentProblem(next.map(f => ({ name: f.name, size: f.size, type: f.type })));
    setFileError(problem ?? '');
    if (!problem) setFiles(next);
  };
  const pickFiles = (list: FileList | null) => addFiles(Array.from(list ?? []));

  const create = async () => {
    if (!title.trim()) { setError('Give the ticket a title.'); titleRef.current?.focus(); return; }
    setBusy(true); setError('');
    try {
      const attachmentIds: string[] = [];
      for (const f of files) attachmentIds.push((await saveAttachment(f)).id);
      const draft:TicketDraft = { type, title, description, reproduction: d.reproduction, acceptance: (d.acceptance ?? '').split(/\r?\n/).map(x => x.trim()).filter(Boolean), tags: (d.tags ?? '').split(',').map(x => x.trim()).filter(Boolean), priority, attachmentIds, repoRootId: repoRootId || undefined, integrationKind, integrationTarget, context, diagnosisPolicy: policy, diagnosisModel, attachmentEgress: files.map(f => ({ name: f.name, include: sendImages || !f.type.startsWith('image/') })) };
      const followRoute = route.destination === 'queue' ? undefined : {
          destination: route.destination, destinationId: route.destinationId, provider: route.provider, intent: route.intent,
          repoRootId: repoRootId || undefined, destinationLabel: route.label, localDestination: route.local,
          diagnosisPolicy: policy, diagnosisModel: diagnosisModel || undefined,
          includedAttachments: sendImages ? files.length : files.filter(f => !f.type.startsWith('image/')).length,
          attachmentEgress: files.map(f => ({ name: f.name, include: sendImages || !f.type.startsWith('image/') })),
        };
      if(!isLegacyTicketFixture()){
        draft.existingDraftId=draftTicketId??d.githubDraftId;
        const saved=await submitTicket(draft);if(!saved.ticket){setError(saved.error??'Draft unavailable');return;}
        draft.existingDraftId=saved.ticket.id;
        const operationId=d.githubOperationId??crypto.randomUUID();patchTicketDraft({githubOperationId:operationId,githubDraftId:saved.ticket.id});
        const preview=await githubOwnerAction<GitHubPreview>({action:'preview',operationId,operation:{kind:'create',title:draft.title,body:githubIssueBody(draft),labels:draft.tags??[],...(d.githubMilestone!==undefined?{milestone:d.githubMilestone}:{})}});
        setPreparedGithub({draft,route:followRoute});setGithubPreview(preview);return;
      }
      const res = await submitTicket(draft,followRoute);
      if (!res.ticket) { setError(res.error ?? 'Could not create the ticket.'); return; }
      if (!res.persisted) { onDone(`Ticket kept but NOT saved to disk yet — it was not routed. ${res.error ?? ''}`.trim()); return; }
      /* §11 — created is one of exactly two reasons the draft may clear. */
      void clearTicketDraft('created');
      const base = 'Added to Work Queue.';
      onDone(route.destination === 'queue' ? base
        : res.routed ? `${base} Opened ${route.label} — nothing was sent.`
          : `${base} Routing failed (${res.error ?? 'unknown'}); retry from Work Queue.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const approveGithub=async()=>{
    if(!preparedGithub||!githubPreview)return;setBusy(true);setError('');
    try{const res=await submitTicket({...preparedGithub.draft,githubApproval:{previewId:githubPreview.previewId}},preparedGithub.route);
      if(!res.persisted||!res.ticket?.github){setError(res.error??'UNSENT / NOT ON GITHUB');return;}
      await clearTicketDraft('created');onDone(`GitHub #${res.ticket.github.number} created: ${res.ticket.github.url}${res.routed?' · Opened unsent destination draft.':''}${res.error?' · '+res.error:''}`);
    }finally{setBusy(false);}
  };

  return (
    <HubSheet title={isLegacyTicketFixture()?"New ticket":"New GitHub issue"} anchor="topbar" onClose={onClose}
      footer={<>
        <span className="hub-fine ticket-foot-note">{isLegacyTicketFixture()?(route.destination === 'queue' ? 'Saved locally in Work Queue.' : 'Saved to Work Queue first, then opened as a draft. Nothing is sent.'):'UNSENT until approved on GitHub. Attachments stay local.'}</span>
        {/* §11 — Close keeps the draft; Discard is the explicit destructive
            action and says so. Conflating the two is how the draft used to die
            every time the overlay closed. */}
        <button className="btn btn-ghost" onClick={onClose} disabled={busy}
          title="Close this sheet. Your draft is kept until you create or discard it.">Close</button>
        {ticketDraftIsDirty() && (
          <button className="btn btn-ghost" disabled={busy}
            title="Throw this draft away. This cannot be undone."
            onClick={() => {
              if (typeof window !== 'undefined' && !window.confirm('Discard this ticket draft? Your text and attachments will be lost.')) return;
              void clearTicketDraft('discarded');
              onClose();
            }}>Discard draft</button>
        )}
        <button className="btn btn-primary" onClick={() => void create()} disabled={busy || !title.trim()}>{busy ? 'Preparing…' : isLegacyTicketFixture()?'Create Ticket':'Review GitHub issue'}</button>
      </>}>
      <div className="ticket-intake">
        {githubPreview&&<GitHubReview preview={githubPreview} busy={busy} onCancel={()=>{setGithubPreview(null);setPreparedGithub(null);patchTicketDraft({githubOperationId:undefined});}} onApprove={()=>void approveGithub()}/>}

        <div className="ticket-intake-top">
          <span className="ticket-crumb" title="Captured automatically (no keys or content)">▣ {context.page ?? 'LocAI'}{context.projectId ? ' · project' : ''}{context.hubJobId ? ' · Hub job' : ''}</span>
          <label className={`ticket-chip prio-${priority}`} title="Priority">
            <span aria-hidden>⚑</span>
            <select value={priority} onChange={e => setPriority(e.target.value as TicketPriority)} aria-label="Priority">
              {(['p0', 'p1', 'p2', 'p3'] as const).map(p => <option key={p} value={p}>{PRIORITY_LABEL[p]} priority</option>)}
            </select>
          </label>
        </div>
        <input ref={titleRef} className="ticket-title" placeholder="Ticket title…" value={title} maxLength={200}
          onChange={e => { setTitle(e.target.value); setError(''); }}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void create(); } }} />
        <textarea className="ticket-desc" rows={4} placeholder="Add description, steps to reproduce, or attach files…" value={description}
          onChange={e => setDescription(e.target.value)}
          onPaste={e => {
            const incoming = Array.from(e.clipboardData?.items ?? [])
              .filter(it => it.kind === 'file' && /^image\//.test(it.type))
              .map(it => it.getAsFile())
              .filter((f): f is File => !!f);
            if (!incoming.length) return;
            e.preventDefault();
            addFiles(incoming);
          }}
          onDrop={e => {
            const incoming = Array.from(e.dataTransfer?.files ?? []);
            if (!incoming.length) return;
            e.preventDefault();
            addFiles(incoming);
          }}
          onDragOver={e => { if (e.dataTransfer) e.preventDefault(); }}
          onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void create(); } }} />
        <details className="ticket-details"><summary>Reproduction, acceptance & tags</summary>
          <label className="hub-field"><span>Steps to reproduce</span><textarea rows={2} value={d.reproduction ?? ''} onChange={e => patchTicketDraft({ reproduction: e.target.value })} /></label>
          <label className="hub-field"><span>Acceptance criteria · one per line</span><textarea rows={2} value={d.acceptance ?? ''} onChange={e => patchTicketDraft({ acceptance: e.target.value })} /></label>
          {isLegacyTicketFixture()?<label className="hub-field"><span>Tags · comma separated</span><input value={d.tags ?? ''} onChange={e => patchTicketDraft({ tags: e.target.value })} /></label>:<><label className="hub-field"><span>GitHub labels · existing repository labels</span><select multiple aria-label="GitHub issue labels" value={(d.tags??'').split(',').filter(Boolean)} onChange={e=>patchTicketDraft({tags:Array.from(e.target.selectedOptions).map(x=>x.value).join(',')})}>{githubMeta.labels.map(l=><option key={l.id} value={l.name}>{l.name}</option>)}</select></label><label className="hub-field"><span>Milestone</span><select aria-label="GitHub issue milestone" value={d.githubMilestone??''} onChange={e=>patchTicketDraft({githubMilestone:e.target.value?Number(e.target.value):null})}><option value="">None</option>{githubMeta.milestones.filter(m=>m.state==='open').map(m=><option key={m.number} value={m.number}>{m.title}</option>)}</select></label></>}
        </details>
        {type === 'integration' && (
          <div className="ticket-integration">
            <select value={integrationKind} onChange={e => setIntegrationKind(e.target.value as typeof integrationKind)} aria-label="Integration kind">
              <option value="model">Model</option><option value="provider">Provider</option><option value="service">Service</option>
            </select>
            <input placeholder={integrationKind === 'model' ? 'e.g. xAI · Grok 4.7' : integrationKind === 'provider' ? 'e.g. MiniMax' : 'e.g. Linear'} value={integrationTarget} onChange={e => setIntegrationTarget(e.target.value)} />
          </div>
        )}
        {files.length > 0 && (
          <ul className="ticket-files">
            {files.map((f, i) => <li key={i} className="ticket-file-chip">{/^image\//.test(f.type) ? <TicketThumb file={f} /> : '📄'} {f.name} <span className="hub-fine">{Math.ceil(f.size / 1024)} KB</span> <button className="btn btn-ghost hub-link" onClick={() => setFiles(files.filter((_, k) => k !== i))} aria-label={`Remove ${f.name}`}>✕</button></li>)}
          </ul>
        )}
        {estimate && (
          <div className="ticket-estimate card-glass" data-estimate role="status">
            <div className="est-kicker">Diagnosis</div>
            <div className="est-line"><strong>{diagnosisModel || 'Choose a model'}</strong></div>
            <div className="est-line">~{estimate.inputTokens} input tokens · {estimate.baseUsd == null ? 'unpriced' : `<$${Math.max(0.01, estimate.baseUsd).toFixed(2)} base`}</div>
            <div className="est-line">{repoRootId ? 'Repository attached' : 'No repository'} · {files.length === 0 ? '0 attachments sent' : (sendImages ? `${files.length} included` : `${files.length} local only`)}</div>
            <div className="est-line">Max ${policy.spendCeilingUsd.toFixed(2)} · {policy.maxToolRounds} tool rounds</div>
            <div className="est-line">Memory {policy.memory ? 'on' : 'off'} · Code Interpreter {policy.codeInterpreter ? 'on' : 'off'}</div>
            {estimate.blocked && <div className="est-warn">{estimate.blocked}</div>}
            <div className="est-controls">
              {files.length > 0 && (
                <label className="hub-fine" title="Include eligible attachments on this diagnosis turn only.">
                  <input type="checkbox" checked={sendImages} onChange={e => setSendImages(e.target.checked)} />
                  {' '}{sendImages ? 'Include in diagnosis' : 'Local only'}
                </label>
              )}
              <label className="hub-fine">max $
                <input type="number" min={0} step={0.01} value={policy.spendCeilingUsd}
                  onChange={e => setPolicy(p => ({ ...p, spendCeilingUsd: Math.max(0, Number(e.target.value) || 0) }))} />
              </label>
              <label className="hub-fine">
                <input type="checkbox" checked={policy.codeInterpreter}
                  onChange={e => setPolicy(p => ({ ...p, codeInterpreter: e.target.checked }))} />
                {' '}code interpreter
              </label>
              <label className="hub-fine">
                <input type="checkbox" checked={policy.memory}
                  onChange={e => setPolicy(p => ({ ...p, memory: e.target.checked }))} />
                {' '}memory
              </label>
            </div>
            <div className="hub-fine">Estimated locally, not a bill.</div>
          </div>
        )}
        {attachmentWarning() && <div className="hub-fine" role="status">{attachmentWarning()}</div>}
        {fileError && <div className="hub-sheet-error" role="alert">{fileError}</div>}
        <div className="ticket-row">
          <label className="ticket-chip" title="Type">
            <span aria-hidden>{TICKET_TYPE_ICON[type]}</span>
            <select value={type} onChange={e => setType(e.target.value as TicketType)} aria-label="Type">
              {INTAKE_TYPES.map(t => <option key={t} value={t}>{TICKET_TYPE_LABEL[t]}</option>)}
            </select>
          </label>
          <label className="ticket-chip" title={`Screenshots, text, logs, Markdown or JSON · up to ${ATTACHMENT_LIMITS.maxCount} files, ${ATTACHMENT_LIMITS.maxFileBytes / 1048576} MB each, ${ATTACHMENT_LIMITS.maxTotalBytes / 1048576} MB total · stored locally`}>
            <span aria-hidden>📎</span> Attach
            <input type="file" multiple accept={ATTACHMENT_ACCEPT} hidden onChange={e => { pickFiles(e.target.files); e.target.value = ''; }} />
          </label>
          <label className="ticket-chip ticket-route" title="Where to go next. The ticket is always saved to Work Queue first.">
            <span aria-hidden>↗</span>
            <select value={keyOf(route)} onChange={e => setRoute(all.find(c => keyOf(c) === e.target.value) ?? QUEUE)} aria-label="Route">
              {choices.filter(g => g.items.length).map(g => (
                <optgroup key={g.group} label={g.group}>
                  {g.items.map(c => <option key={keyOf(c)} value={keyOf(c)}>{c.label}</option>)}
                </optgroup>
              ))}
            </select>
          </label>
          {route.destination === 'interact' && (
            <label className="ticket-chip" title="Diagnosis model for this turn only. Does not change the conversation's normal model.">
              <span aria-hidden>◉</span>
              <select value={diagnosisModel} onChange={e => patchTicketDraft({ diagnosisModel: e.target.value })} aria-label="Diagnosis model">
                {!diagnosisModel && <option value="">Choose model</option>}
                {diagnosisModels.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
              </select>
            </label>
          )}
          {route.destination !== 'queue' && roots.length > 0 && (
            <label className="ticket-chip" title="Optional: prepare repository context for diagnosis/planning (read-only)">
              <span aria-hidden>⌘</span>
              <select value={repoRootId} onChange={e => setRepoRootId(e.target.value)} aria-label="Repository">
                <option value="">No repository</option>
                {roots.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
              </select>
            </label>
          )}
        </div>
        {error && <div className="hub-sheet-error" role="alert">{error}</div>}
      </div>
    </HubSheet>
  );
}
