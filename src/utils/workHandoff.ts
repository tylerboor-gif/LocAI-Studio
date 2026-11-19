import {githubOwnerAction, type GitHubIssue} from './githubClient';
import {isLegacyTicketFixture,applyGitHubTicket} from './tickets';
// ── workHandoff.ts (v6.6.3 §5–§11, §16–§18, §43) — ONE WORK-ITEM HANDOFF BUS ──
//
// Work Queue owns the ticket. Routing creates references and a prepared draft
// — never a second ticket, never a paid send. App owns the actual transition
// (registerHandoffHandler); surfaces that mount lazily read their pending
// handoff from here.
//
//   submitTicket()        validate → upsert → AWAIT persist → (optional) route
//   requestWorkHandoff()  route event → prepared seed → App transition → outcome

import {
  attachTicketDiagnosis, type TicketDiagnosis,
  getTickets, upsertTicket, flushTickets, newTicket, recordTicketRoute, updateTicketRoute,
  isTicketPersistPending, markTicketPersistPending,
  TICKET_TYPE_LABEL, PRIORITY_LABEL,
  type Ticket, type TicketType, type TicketPriority, type RouteDestination, type HandoffIntent, type HandoffWorkflow, type TicketContext,
} from './tickets';
import { buildRepairRequest, draftTicketFields, parseTicketBlock, isExplicitTicketRequest, type RepairRequest, type SurfaceTicketDraft } from './handoffEnvelope';
import type { ProviderOpsSnapshot } from './providerOps';

// ── Repository dossier (§16) ────────────────────────────────────────────────

export interface DossierExcerpt { ticketId: string; path: string; from: number; to: number; fingerprint: string; stale?: boolean; excerpt: string }
export interface RepoDossier {
  rootId: string;
  label: string;
  builtAt: number;
  fileCount: number;
  tree: string[];
  scripts: Record<string, string>;
  excerpts: DossierExcerpt[];
}

type Fetcher = (url: string) => Promise<{ ok: boolean; body: Record<string, unknown> }>;
const defaultFetcher: Fetcher = async (url) => {
  try {
    const res = await fetch(url);
    return { ok: res.ok, body: await res.json().catch(() => ({})) as Record<string, unknown> };
  } catch (e) {
    return { ok: false, body: { error: `The local launcher is not reachable (npm run dev). ${e instanceof Error ? e.message : ''}`.trim() } };
  }
};
let fetcher: Fetcher = defaultFetcher;
/** Test seam: replace the launcher transport. */
export function setDossierFetcher(fn: Fetcher | null): void { fetcher = fn ?? defaultFetcher; }

const dossierCache = new Map<string, RepoDossier>();
const queryFor = (t: Ticket) => `${t.title} ${t.description.slice(0, 240)} ${t.reproduction ?? ''}`.replace(/\s+/g, ' ').trim();

/**
 * Prepared ONCE per (root, ticket set, ticket revision) and reused by every
 * provider that diagnoses the same tickets. Each provider can still search
 * and read for itself afterwards.
 */
export async function prepareRepoDossier(ticketIds: string[], rootId: string, { excerptsPerTicket = 4 } = {}): Promise<RepoDossier | { error: string }> {
  const list = getTickets().filter(t => ticketIds.includes(t.id));
  const cacheKey = `${rootId}|${list.map(t => `${t.id}@${t.updatedAt}`).sort().join(',')}`;
  const hit = dossierCache.get(cacheKey);
  if (hit) return hit;
  const summary = await fetcher(`/launcher/repo/index-summary?root=${encodeURIComponent(rootId)}`);
  if (!summary.ok) return { error: String(summary.body.error ?? 'Could not prepare the repository.') };
  const excerpts: DossierExcerpt[] = [];
  for (const t of list) {
    const r = await fetcher(`/launcher/repo/index-search?root=${encodeURIComponent(rootId)}&limit=${excerptsPerTicket}&q=${encodeURIComponent(queryFor(t))}`);
    if (!r.ok) continue;
    for (const h of (r.body.hits as Array<Record<string, unknown>> | undefined) ?? []) {
      excerpts.push({ ticketId: t.id, path: String(h.path), from: Number(h.from), to: Number(h.to), fingerprint: String(h.fingerprint ?? ''), stale: !!h.stale, excerpt: String(h.excerpt ?? '').slice(0, 2400) });
    }
  }
  const allTree = ((summary.body.tree as string[] | undefined) ?? []);
  const hitDirs = new Set(excerpts.map(e => e.path.split('/').slice(0, -1).join('/')));
  const tree = [
    ...allTree.filter(p => !p.includes('/') || /(^|\/)(package\.json|tsconfig[^/]*\.json|README\.md)$/.test(p)),
    ...allTree.filter(p => hitDirs.has(p.split('/').slice(0, -1).join('/'))),
  ].filter((p, i, a) => a.indexOf(p) === i).slice(0, 150);
  const dossier: RepoDossier = {
    rootId, label: String(summary.body.label ?? rootId), builtAt: Date.now(),
    fileCount: Number(summary.body.files ?? allTree.length), tree,
    scripts: (summary.body.scripts as Record<string, string> | undefined) ?? {},
    excerpts,
  };
  dossierCache.set(cacheKey, dossier);
  return dossier;
}

export function dossierMarkdown(d: RepoDossier): string {
  const scripts = Object.entries(d.scripts).slice(0, 30).map(([k, v]) => `- \`${k}\`: \`${v}\``).join('\n');
  const ex = d.excerpts.map(e => `#### ${e.path}:${e.from}-${e.to}  (sha256 ${e.fingerprint.slice(0, 12)}${e.stale ? ', changed since indexing' : ''})\n\`\`\`\n${e.excerpt}\n\`\`\``).join('\n\n');
  return [
    `### Prepared repository: ${d.label} (${d.fileCount} indexed files)`,
    `Relevant tree slice:\n${d.tree.map(p => `- ${p}`).join('\n') || '- (none)'}`,
    scripts ? `Package scripts:\n${scripts}` : '',
    ex ? `Ranked source excerpts (the files on disk are truth; re-read before relying on them):\n\n${ex}` : 'No ranked excerpts matched; search the repository directly.',
  ].filter(Boolean).join('\n\n');
}

// ── Seeds ───────────────────────────────────────────────────────────────────

export function ticketBlock(t: Ticket, { includeDiagnoses = false } = {}): string {
  const lines = [
    `## Ticket ${t.id} — ${t.title}`,
    `Type: ${TICKET_TYPE_LABEL[t.type] ?? t.type} · Priority: ${PRIORITY_LABEL[t.priority]} · Status: ${t.status}${t.releaseBucket ? ` · Release: ${t.releaseBucket}` : ''}`,
    t.type === 'integration' && (t.integrationKind || t.integrationTarget) ? `Integration: ${t.integrationKind ?? 'unspecified'} · ${t.integrationTarget ?? ''}` : '',
    t.description ? `Description:\n${t.description}` : '',
    t.reproduction ? `Reproduction:\n${t.reproduction}` : '',
    t.acceptance.length ? `Acceptance criteria:\n${t.acceptance.map(a => `- ${a}`).join('\n')}` : '',
    t.context?.page ? `Captured on: ${t.context.page}${t.context.provider ? ` · ${t.context.provider}` : ''}${t.context.model ? ` · ${t.context.model}` : ''} (LocAI ${t.context.appVersion ?? ''})` : '',
    t.attachmentIds.length ? `Attachments: ${t.attachmentIds.length} (kept locally; not included unless shown below)` : '',
  ];
  if (includeDiagnoses && t.diagnoses.length) {
    lines.push(`Earlier diagnoses (${t.diagnoses.length}, each independent — they may disagree):\n${t.diagnoses.map((d, i) => `### Diagnosis ${i + 1} · ${d.provider ?? '?'} ${d.model ?? ''} · ${d.surface} · confidence ${d.confidence ?? 'unknown'}\nRoot cause: ${d.rootCause ?? '(unstructured)'}\nProposed fix: ${d.proposedFix ?? '(none)'}\nEvidence: ${d.evidence.map(e => e.path ? `${e.path}:${e.from ?? ''}${e.to ? `-${e.to}` : ''}` : e.detail).join('; ') || '(none cited)'}`).join('\n\n')}`);
  }
  return lines.filter(Boolean).join('\n');
}

const DIAGNOSE_INSTRUCTIONS = `You are diagnosing the ticket(s) below against the prepared repository evidence.
- Identify the root cause FROM EVIDENCE. Cite files as path:line or path:from-to.
- Do NOT modify files. Do not propose running installs or network commands.
- If the evidence is insufficient, say which files you would need and why.
Answer with these headings:
Root cause:
Proposed fix:
Confidence: low | medium | high
Evidence:`;

export function buildSeed(intent: HandoffIntent, tickets: Ticket[], opts: { dossier?: RepoDossier | null; includeDiagnoses?: boolean; attachmentsText?: string[] } = {}): string {
  const blocks = tickets.map(t => ticketBlock(t, { includeDiagnoses: opts.includeDiagnoses === true })).join('\n\n');
  const repo = opts.dossier ? `\n\n${dossierMarkdown(opts.dossier)}` : '';
  const att = opts.attachmentsText?.length ? `\n\n### Attached text evidence\n${opts.attachmentsText.join('\n\n')}` : '';
  switch (intent) {
    case 'diagnose': return `${DIAGNOSE_INSTRUCTIONS}\n\n${blocks}${att}${repo}`;
    case 'design-sprint': return designSprintBrief(tickets, opts);
    case 'verify': return `Verify whether the following ticket(s) are resolved. Check each acceptance criterion against the evidence and say pass / fail / cannot tell.\n\n${blocks}${att}${repo}`;
    case 'build': return hubGoal(tickets, opts);
    default: return `Let's discuss the following work item(s). Nothing needs to change yet.\n\n${blocks}${att}${repo}`;
  }
}

export function designSprintBrief(tickets: Ticket[], opts: { dossier?: RepoDossier | null; includeDiagnoses?: boolean } = {}): string {
  return [
    'ENGINEERING DESIGN SPRINT',
    'Analyze the selected tickets and the repository evidence. Reconcile competing root-cause hypotheses (do not average them).',
    'Produce a specialized build plan: scope, dependencies, affected files, tests, risks, explicit acceptance gates, and the required verification profile (script names only).',
    'One designated builder writes BUILD_PLAN.md to this Roundtable\'s files. Do not change product source. Nothing is executed here.',
    '',
    tickets.map(t => ticketBlock(t, { includeDiagnoses: opts.includeDiagnoses !== false })).join('\n\n'),
    opts.dossier ? `\n${dossierMarkdown(opts.dossier)}` : '',
  ].join('\n');
}

/**
 * Hub goal: the ticket contract plus EVERY diagnosis side by side. The Lead
 * reconciles them against source; LocAI never pre-collapses them (§18).
 */
export function hubGoal(tickets: Ticket[], opts: { dossier?: RepoDossier | null; planFiles?: string[]; releaseBucket?: string } = {}): string {
  const bucket = opts.releaseBucket ?? tickets.find(t => t.releaseBucket)?.releaseBucket;
  return [
    `Resolve the following ${tickets.length === 1 ? 'ticket' : `${tickets.length} tickets`} in a CONTAINED COPY of the repository.`,
    'Diagnoses below are independent and may conflict: reconcile them against the source, then plan executable tasks.',
    'Every change is verified by the approved verification profile; the original repository is never modified.',
    bucket ? `Target release: ${bucket}` : '',
    opts.planFiles?.length ? `Design/build plan files supplied as sources: ${opts.planFiles.join(', ')}. Follow them where they agree with the source.` : '',
    '',
    tickets.map(t => ticketBlock(t, { includeDiagnoses: true })).join('\n\n'),
    opts.dossier ? `\n${dossierMarkdown(opts.dossier)}` : '',
  ].filter(s => s !== '').join('\n');
}

// ── Egress disclosure (§43) ─────────────────────────────────────────────────

export interface EgressSummary {
  tickets: number; excerpts: number; diagnoses: number; destination: string; local: boolean; text: string;
  /** Attachments INCLUDED in the provider request (0 until a proven media path exists). */
  attachments: number;
  /** Attachments referenced by the tickets but kept on this machine. */
  attachmentsRetained: number;
}

export function egressSummary(args: { tickets: Ticket[]; dossier?: RepoDossier | null; includeDiagnoses?: boolean; includedAttachments?: number; destinationLabel: string; local?: boolean }): EgressSummary {
  const diagnoses = args.includeDiagnoses ? args.tickets.reduce((n, t) => n + t.diagnoses.length, 0) : 0;
  const referenced = args.tickets.reduce((n, t) => n + t.attachmentIds.length, 0);
  const retained = Math.max(0, referenced - (args.includedAttachments ?? 0));
  const parts = [
    `${args.tickets.length} ticket${args.tickets.length === 1 ? '' : 's'}`,
    args.dossier?.excerpts.length ? `${args.dossier.excerpts.length} repo excerpt${args.dossier.excerpts.length === 1 ? '' : 's'}` : '',
    args.includedAttachments ? `${args.includedAttachments} attachment${args.includedAttachments === 1 ? '' : 's'}` : '',
    diagnoses ? `${diagnoses} earlier diagnos${diagnoses === 1 ? 'is' : 'es'}` : '',
  ].filter(Boolean);
  const kept = retained ? ` ${retained} attachment${retained === 1 ? '' : 's'} kept locally — not included in the provider request.` : '';
  const text = args.local
    ? `${parts.join(' · ')} stay on this machine (${args.destinationLabel}).${kept}`
    : `${parts.join(' · ')} will be sent to ${args.destinationLabel} when you press Send.${kept}`;
  return { tickets: args.tickets.length, excerpts: args.dossier?.excerpts.length ?? 0, attachments: args.includedAttachments ?? 0, attachmentsRetained: retained, diagnoses, destination: args.destinationLabel, local: !!args.local, text };
}

/**
 * v6.6.3.1 Gate I / §14.2 — ONE provider/chat-neutral work context. Existing
 * Interact, future persistent Interact conversations, Projects, Roundtable and
 * Hub all consume this; canonical bytes stay in their stores (tickets,
 * attachments, repo index) and the packet carries references only.
 */
export interface WorkContextPacket {
  version: 1;
  ticketIds: string[];
  diagnosisIds: string[];
  repo: { rootId: string; label: string; builtAt: number; fileCount: number } | null;
  attachmentIds: string[];
  evidenceRefs: Array<{ path: string; from: number; to: number; fingerprint: string }>;
  intent: HandoffIntent;
  /** Distinguishes a bounded workflow from a generic route with the same destination/intent. */
  workflow?: HandoffWorkflow;
  destination: RouteDestination;
  destinationId?: string;
  /** Future persistent Interact conversation; undefined today (behaves exactly as before). */
  destinationConversationId?: string;
  egress: EgressSummary;
  createdAt: number;
  /** Owner-confirmed Self-Heal scope. The readable goal is derived from this. */
  repairBundle?: RepairBundleDecision;
  /** Timestamped, non-secret, local-only provider state. No network probe. */
  providerOpsSnapshots?: ProviderOpsSnapshot[];
  /** v6.6.6.9 WS-E2 — structured repair request for the Hub (the Lead still plans). */
  repairRequest?: RepairRequest;
}

export interface RepairBundleDecision {
  selectedTicketIds: string[];
  addedRelatedTicketIds: string[];
  removedTicketIds: string[];
  repoRootId: string;
  confirmedAt: number;
}

/** Local deterministic suggestions only; scope never grows until the owner adds one. */
export function relatedTicketSuggestions(selectedIds: string[], all: Ticket[]): Ticket[] {
  const selected = all.filter(t => selectedIds.includes(t.id));
  const explicit = new Set(selected.flatMap(t => t.relatedTicketIds));
  return all.filter(candidate => {
    if (selectedIds.includes(candidate.id) || ['resolved', 'closed', 'wont-fix'].includes(candidate.status)) return false;
    return explicit.has(candidate.id) || selected.some(ticket =>
      candidate.relatedTicketIds.includes(ticket.id)
      || (!!ticket.repoRootId && ticket.repoRootId === candidate.repoRootId && ticket.fingerprint === candidate.fingerprint)
      || (!!ticket.provider && ticket.provider === candidate.provider && !!ticket.integrationTarget && ticket.integrationTarget === candidate.integrationTarget));
  });
}

export function buildWorkContextPacket(args: { tickets: Ticket[]; input: WorkHandoffInput; dossier: RepoDossier | null; egress: EgressSummary }): WorkContextPacket {
  const withDiagnoses = args.input.includeDiagnoses === true;
  return {
    version: 1,
    ticketIds: args.tickets.map(t => t.id),
    diagnosisIds: withDiagnoses ? args.tickets.flatMap(t => t.diagnoses.map(d => d.id)) : [],
    repo: args.dossier ? { rootId: args.dossier.rootId, label: args.dossier.label, builtAt: args.dossier.builtAt, fileCount: args.dossier.fileCount } : null,
    attachmentIds: args.tickets.flatMap(t => t.attachmentIds),
    evidenceRefs: (args.dossier?.excerpts ?? []).map(e => ({ path: e.path, from: e.from, to: e.to, fingerprint: e.fingerprint })),
    intent: args.input.intent,
    workflow: args.input.workflow,
    destination: args.input.destination,
    destinationId: args.input.destinationId,
    destinationConversationId: args.input.destinationConversationId,
    egress: args.egress,
    createdAt: Date.now(),
    repairBundle: args.input.repairBundle,
    providerOpsSnapshots: args.input.providerOpsSnapshots,
    /* v6.6.6.9 WS-E2 — the Hub receives a STRUCTURED repair request (advisory direction; the Lead plans). */
    ...(args.input.destination === 'hub' ? { repairRequest: buildRepairRequest(args.tickets, { evidenceRefs: (args.dossier?.excerpts ?? []).map(e => ({ path: e.path, from: e.from, to: e.to, fingerprint: e.fingerprint })) }) } : {}),
  };
}

/* ── v6.6.6.9 WS-E1 — host-owned draft creation from a thinking surface ───── */
/** Create a LOCAL Work Queue draft (never routed, never a repository write). Only call on an explicit owner request. */
export async function createSurfaceDraftTicket(d: SurfaceTicketDraft): Promise<{ ticket: Ticket; persisted: boolean }> {
  const ticket = upsertTicket(newTicket(draftTicketFields(d)));
  try { await flushTickets(); return { ticket, persisted: true }; }
  catch { markTicketPersistPending(ticket.id); return { ticket, persisted: false }; }
}
/** The owner reviewed (and possibly edited) the draft: it may now be routed. */
export function confirmDraftTicket(id: string): void {
  const t = getTickets().find(x => x.id === id); if (!t) return;
  upsertTicket({ ...t, awaitingOwnerReview: false, status: t.status === 'draft' ? 'backlog' : t.status, updatedAt: Date.now() });
}
/** Surface hook: owner explicitly asked + the reply carries a well-formed block → draft. */
export async function maybeCreateDraftFromReply(ownerTurn: string, reply: string, ctx: Parameters<typeof parseTicketBlock>[1]): Promise<Ticket | null> {
  if (!isExplicitTicketRequest(ownerTurn)) return null;
  const d = parseTicketBlock(reply, ctx);
  return d ? (await createSurfaceDraftTicket(d)).ticket : null;
}

// ── The bus ─────────────────────────────────────────────────────────────────

export interface WorkHandoffInput {
  ticketIds: string[];
  destination: RouteDestination;
  /** Project id, Roundtable session id ('new' for a new sprint), provider space for Interact. */
  destinationId?: string;
  provider?: string;
  model?: string;
  intent: HandoffIntent;
  /** Explicit workflow identity; generic Hub build routes leave this absent. */
  workflow?: HandoffWorkflow;
  repoRootId?: string;
  /** Default false: second opinions are independent (§8.3). */
  includeDiagnoses?: boolean;
  destinationLabel?: string;
  localDestination?: boolean;
  releaseBucket?: string;
  /** §14.1 — optional neutral conversation target (future persistent Interact chats). */
  destinationConversationId?: string;
  diagnosisPolicy?: {
    maxToolRounds: number; spendCeilingUsd: number; memory: boolean;
    codeInterpreter: boolean; webSearch: boolean; stopWhenEvidenceMissing: boolean;
  };
  diagnosisModel?: string;
  includedAttachments?: number;
  attachmentEgress?: Array<{ id?: string; name?: string; include: boolean }>;
  repairBundle?: RepairBundleDecision;
  providerOpsSnapshots?: ProviderOpsSnapshot[];
  /** v6.8.7.5 Gate 7 — "Fix with the Hub": one GitHub ticket starts a Hub job whose brief is the issue. No preset and no
   *  composer; the Hub page starts it through hubCommands.start. */
  start?: 'fix-with-hub';
}

export interface WorkHandoffRequest extends WorkHandoffInput {
  id: string;
  routeEventId: string;
  tickets: Ticket[];
  seed: string;
  dossier: RepoDossier | null;
  dossierError?: string;
  egress: EgressSummary;
  /** The provider/chat-neutral context this handoff carries. */
  packet: WorkContextPacket;
  createdAt: number;
}

type Handler = (req: WorkHandoffRequest) => void | Promise<void>;
let handler: Handler | null = null;
const pending = new Map<RouteDestination, WorkHandoffRequest>();
const listeners = new Set<() => void>();
const emit = () => { for (const fn of [...listeners]) { try { fn(); } catch { /* keep going */ } } };

/** App registers the one transition owner. */
export function registerHandoffHandler(fn: Handler | null): () => void {
  handler = fn;
  return () => { if (handler === fn) handler = null; };
}
export function setPendingHandoff(dest: RouteDestination, req: WorkHandoffRequest | null): void {
  if (req) pending.set(dest, req); else pending.delete(dest);
  emit();
}
export function peekPendingHandoff(dest: RouteDestination): WorkHandoffRequest | null { return pending.get(dest) ?? null; }
export function takePendingHandoff(dest: RouteDestination): WorkHandoffRequest | null {
  const r = pending.get(dest) ?? null;
  if (r) { pending.delete(dest); emit(); }
  return r;
}
export function subscribeHandoffs(fn: () => void): () => void { listeners.add(fn); return () => { listeners.delete(fn); }; }

/**
 * Route existing tickets. Never sends a prompt. The ticket already exists; a
 * failure is recorded on it and it stays in Work Queue for a retry.
 */
export async function requestWorkHandoff(input: WorkHandoffInput): Promise<{ ok: boolean; error?: string; request?: WorkHandoffRequest }> {
  const tickets = getTickets().filter(t => input.ticketIds.includes(t.id));
  if (!tickets.length) return { ok: false, error: 'No such tickets.' };
  if(!isLegacyTicketFixture()&&tickets.some(t=>!t.github))return {ok:false,error:'UNSENT or legacy-only references cannot route. Publish an owner-reviewed GitHub issue first.'};
  /* Gate A — a ticket that is not durably stored can never be routed. */
  const unsaved = tickets.filter(t => isTicketPersistPending(t.id));
  if (unsaved.length) return { ok: false, error: `${unsaved.length} ticket(s) are not saved to disk yet. Retry saving before routing.` };
  /* v6.6.6.9 WS-E1 — a surface-created DRAFT routes only after the owner confirms it. */
  const unreviewed = tickets.filter(t => t.awaitingOwnerReview);
  if (unreviewed.length) return { ok: false, error: `${unreviewed.length} draft ticket(s) from a thinking surface need your review first. Open, edit if needed, and Confirm draft.` };
  const ids = tickets.map(t => t.id);
  const routeEventId = recordTicketRoute(ids, {
    destination: input.destination, destinationId: input.destinationId, provider: input.provider, model: input.model, intent: input.intent, workflow: input.workflow,
    note: input.repoRootId ? `repo ${input.repoRootId}` : undefined,
  });
  if (input.destination === 'queue') {
    updateTicketRoute(ids, routeEventId, { outcome: 'deferred' });
    await flushTickets().catch(() => undefined);
    return { ok: true };
  }
  let dossier: RepoDossier | null = null;
  let dossierError: string | undefined;
  /* Fix with the Hub stages the whole fixed copy as part of starting the job; no excerpt dossier is prepared for it. */
  if (input.repoRootId && input.start !== 'fix-with-hub') {
    const d = await prepareRepoDossier(ids, input.repoRootId);
    if ('error' in d) dossierError = d.error; else dossier = d;
  }
  const egress = egressSummary({ tickets, dossier, includeDiagnoses: input.includeDiagnoses === true, includedAttachments: input.includedAttachments, destinationLabel: input.destinationLabel ?? input.destination, local: input.localDestination });
  const request: WorkHandoffRequest = {
    ...input,
    ticketIds: ids,
    id: `wh_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
    routeEventId,
    tickets,
    dossier,
    dossierError,
    seed: buildSeed(input.intent, tickets, { dossier, includeDiagnoses: input.includeDiagnoses === true }),
    egress,
    packet: buildWorkContextPacket({ tickets, input, dossier, egress }),
    createdAt: Date.now(),
  };
  if (!handler) {
    const error = 'Mission destinations are not available right now.';
    updateTicketRoute(ids, routeEventId, { outcome: 'failed', error });
    await flushTickets().catch(() => undefined);
    return { ok: false, error, request };
  }
  try {
    await handler(request);
    updateTicketRoute(ids, routeEventId, { outcome: 'opened', note: dossierError ? `Opened without repository context: ${dossierError}` : undefined });
    await flushTickets().catch(() => undefined);
    return { ok: true, request };
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    updateTicketRoute(ids, routeEventId, { outcome: 'failed', error });
    await flushTickets().catch(() => undefined);
    return { ok: false, error, request };
  }
}

export interface TicketDraft {
  existingDraftId?:string;
  githubApproval?:{previewId:string};
  type: TicketType;
  title: string;
  description?: string;
  reproduction?: string;
  acceptance?: string[];
  tags?: string[];
  priority?: TicketPriority;
  attachmentIds?: string[];
  repoRootId?: string;
  integrationKind?: 'model' | 'provider' | 'service';
  integrationTarget?: string;
  releaseBucket?: string;
  context?: TicketContext;
  diagnosisPolicy?: WorkHandoffInput['diagnosisPolicy'];
  diagnosisModel?: string;
  attachmentEgress?: WorkHandoffInput['attachmentEgress'];
}

/**
 * §5 — the ticket is created and PERSISTED before any route is attempted.
 * Returns the ticket even when routing fails.
 */
export async function submitTicket(draft: TicketDraft, route?: Omit<WorkHandoffInput, 'ticketIds'>): Promise<{ ticket: Ticket | null; persisted: boolean; routed: boolean; error?: string }> {
  const title = draft.title.trim();
  if (!title) return { ticket: null, persisted: false, routed: false, error: 'A title is required.' };
  if (!draft.type) return { ticket: null, persisted: false, routed: false, error: 'A type is required.' };
  const ticket = upsertTicket(newTicket({
    id:draft.existingDraftId, title, type: draft.type, description: draft.description?.trim() ?? '', reproduction: draft.reproduction?.trim() || undefined,
    acceptance: draft.acceptance ?? [], tags: draft.tags ?? [], priority: draft.priority ?? 'p2',
    status: 'backlog', source: 'user', attachmentIds: draft.attachmentIds ?? [], repoRootId: draft.repoRootId,
    integrationKind: draft.type === 'integration' ? draft.integrationKind : undefined,
    integrationTarget: draft.type === 'integration' ? draft.integrationTarget?.trim() || undefined : undefined,
    releaseBucket: draft.releaseBucket?.trim() || undefined,
    context: draft.context,
    diagnosisPolicy: draft.diagnosisPolicy,
    diagnosisModel: draft.diagnosisModel,
    attachmentEgress: draft.attachmentEgress,
  }));
  if(!isLegacyTicketFixture()){
    try{await flushTickets();}catch{return {ticket,persisted:false,routed:false,error:'UNSENT local draft could not be saved; no GitHub write or route occurred.'};}
    if(!draft.githubApproval)return {ticket,persisted:false,routed:false,error:'UNSENT / NOT ON GITHUB. Review and approve remote publication first.'};
    try{
      const issue=await githubOwnerAction<GitHubIssue>({action:'approve',previewId:draft.githubApproval.previewId,ownerApproved:true});
      const remote=applyGitHubTicket(issue,ticket.id);
      try{await flushTickets();}catch{markTicketPersistPending(remote.id);return {ticket:remote,persisted:true,routed:false,error:'GitHub issue exists, but local attachment/job links are not saved yet. Routing paused until retry succeeds.'};}
      if(!route)return {ticket:remote,persisted:true,routed:false};
      const result=await requestWorkHandoff({...route,ticketIds:[remote.id]});return {ticket:remote,persisted:true,routed:result.ok,error:result.error};
    }catch(e){return {ticket,persisted:false,routed:false,error:(e instanceof Error?e.message:'GitHub write refused.')+' Local draft remains UNSENT / NOT ON GITHUB.'};}
  }
  try {
    await flushTickets();
  } catch (e) {
    /* Gate A — NOT durable: keep it visible (and recoverable), mark it
       pending, retry on a real schedule, and do not route. */
    markTicketPersistPending(ticket.id);
    return {
      ticket, persisted: false, routed: false,
      error: `Not saved to disk yet (${e instanceof Error ? e.message : String(e)}). The ticket is kept in Work Queue as “not saved”; LocAI retries automatically and routing stays off until it is stored.`,
    };
  }
  const persisted = true;
  if (!route) return { ticket, persisted, routed: false };
  const r = await requestWorkHandoff({ ...route, ticketIds: [ticket.id] });
  return { ticket: getTickets().find(t => t.id === ticket.id) ?? ticket, persisted, routed: r.ok, error: r.error };
}

// ── Diagnosis parsing (§17) ─────────────────────────────────────────────────

export function parseDiagnosisText(raw: string): { rootCause?: string; proposedFix?: string; confidence: 'low' | 'medium' | 'high' | 'unknown'; evidence: Array<{ path?: string; from?: number; to?: number; detail: string }> } {
  const section = (name: string) => {
    const re = new RegExp(`(?:^|\\n)\\s*(?:#+\\s*|\\*\\*)?${name}\\s*(?:\\*\\*)?\\s*:?\\s*(?:\\*\\*)?\\s*([\\s\\S]*?)(?=\\n\\s*(?:#+\\s*|\\*\\*)?(?:root cause|proposed fix|confidence|evidence)\\b|$)`, 'i');
    const m = re.exec(raw);
    const text = m?.[1]?.trim();
    return text ? text.slice(0, 4000) : undefined;
  };
  const conf = /confidence\W{0,6}(low|medium|high)\b/i.exec(raw)?.[1]?.toLowerCase() as 'low' | 'medium' | 'high' | undefined;
  const evidence: Array<{ path?: string; from?: number; to?: number; detail: string }> = [];
  const seen = new Set<string>();
  for (const m of raw.matchAll(/([A-Za-z0-9_.\-/]+\.[A-Za-z]{1,6}):(\d+)(?:\s*[-–]\s*(\d+))?/g)) {
    const k = m[0];
    if (seen.has(k) || evidence.length >= 30) continue;
    seen.add(k);
    evidence.push({ path: m[1], from: Number(m[2]), to: m[3] ? Number(m[3]) : undefined, detail: k });
  }
  return { rootCause: section('root cause'), proposedFix: section('proposed fix'), confidence: conf ?? 'unknown', evidence };
}

/** Record a reply as a diagnosis on each linked ticket (conversation untouched). */
export function attachReplyAsDiagnosis(args: {
  ticketIds: string[]; raw: string; surface: TicketDiagnosis['surface']; surfaceId?: string;
  provider?: string; model?: string; dossier?: RepoDossier | null; independent?: boolean;
}): number {
  const parsed = parseDiagnosisText(args.raw);
  const fp = new Map((args.dossier?.excerpts ?? []).map(e => [e.path, e.fingerprint]));
  let n = 0;
  for (const id of args.ticketIds) {
    const d = attachTicketDiagnosis(id, {
      provider: args.provider, model: args.model, surface: args.surface, surfaceId: args.surfaceId,
      rootCause: parsed.rootCause, proposedFix: parsed.proposedFix, confidence: parsed.confidence,
      evidence: parsed.evidence.map(e => ({ ...e, fingerprint: e.path ? fp.get(e.path) : undefined })),
      raw: args.raw, independent: args.independent,
    });
    if (d) n++;
  }
  return n;
}

export function githubIssueBody(draft:TicketDraft):string {return [draft.description?.trim()??'',draft.reproduction?.trim()?'## Reproduction\n'+draft.reproduction.trim():'',draft.acceptance?.length?'## Acceptance\n'+draft.acceptance.map(x=>'- '+x).join('\n'):''].filter(Boolean).join('\n\n');}
