import {listGitHubIssues, type GitHubIssue} from './githubClient';
import { useSyncExternalStore } from 'react';
import { idbGet, idbPut } from './idb';

/* v6.6.3 — 'task' and 'integration' join the vocabulary. Legacy values
   (improvement, ux, provider-model) stay readable and are never rewritten. */
export type TicketType = 'bug' | 'feature' | 'task' | 'maintenance' | 'integration' | 'improvement' | 'ux' | 'provider-model';
/** Types offered by quick intake (legacy types remain filterable). */
export const INTAKE_TYPES: TicketType[] = ['bug', 'feature', 'task', 'maintenance', 'integration'];
export const TICKET_TYPE_LABEL: Record<TicketType, string> = {
  bug: 'Bug', feature: 'Feature', task: 'Task', maintenance: 'Maintenance', integration: 'New integration',
  improvement: 'Improvement', ux: 'UX', 'provider-model': 'Provider / model',
};
export const TICKET_TYPE_ICON: Record<TicketType, string> = {
  bug: '🐞', feature: '✨', task: '☑', maintenance: '🔧', integration: '🔌',
  improvement: '↗', ux: '◐', 'provider-model': '🔌',
};
export const PRIORITY_LABEL: Record<'p0' | 'p1' | 'p2' | 'p3', string> = { p0: 'Urgent', p1: 'High', p2: 'Normal', p3: 'Low' };
export type TicketStatus = 'draft' | 'backlog' | 'planned' | 'in-progress' | 'review' | 'resolved' | 'closed' | 'wont-fix' | 'deferred' | 'reopened' | 'partial';
export type TicketSource = 'user' | 'health' | 'imported' | 'benchmark' | 'github';
export type TicketPriority = 'p0' | 'p1' | 'p2' | 'p3';

export type RouteDestination = 'queue' | 'interact' | 'project' | 'roundtable' | 'hub';
export type HandoffIntent = 'diagnose' | 'discuss' | 'design-sprint' | 'build' | 'verify';
export type HandoffWorkflow = 'self-heal';

export interface TicketRouteEvent {
  id: string;
  at: number;
  destination: RouteDestination;
  destinationId?: string;
  provider?: string;
  model?: string;
  intent?: HandoffIntent;
  workflow?: HandoffWorkflow;
  /** v6.6.3 — what happened: the destination opened, or the route failed (the ticket stays). */
  outcome?: 'opened' | 'failed' | 'deferred';
  error?: string;
  note?: string;
}

export interface TicketDiagnosis {
  id: string;
  at: number;
  provider?: string;
  model?: string;
  surface: 'interact' | 'project' | 'roundtable' | 'hub';
  surfaceId?: string;
  rootCause?: string;
  proposedFix?: string;
  confidence?: 'low' | 'medium' | 'high' | 'unknown';
  evidence: Array<{ path?: string; from?: number; to?: number; fingerprint?: string; detail: string }>;
  raw: string;
  /** Whether other models' conclusions were in this model's context. */
  independent?: boolean;
}

/** Non-secret local context captured at intake (§3.4). */
export interface TicketContext {
  appVersion?: string;
  space?: string;
  page?: string;
  provider?: string;
  model?: string;
  projectId?: string;
  roundtableId?: string;
  hubJobId?: string;
  hubTaskId?: string;
  artifactId?: string;
  repoRootId?: string;
  at: number;
}

export interface TicketEvidence {
  kind: string;
  detail: string;
  at: number;
}

export interface Ticket {
  github?: GitHubIssue;
  /** v6.8.7.5 Gate 7 — the draft pull request a Hub job opened for this issue. A local fact: LocAI writes no label and
   *  never closes the issue. While it exists and the issue is open, the ticket reads Review. */
  reviewPr?: { number: number; url: string; at: number };
  localKind?: 'unsent' | 'orphan';
  id: string;
  title: string;
  description: string;
  type: TicketType;
  priority: TicketPriority;
  status: TicketStatus;
  surfaces: string[];
  provider?: string;
  model?: string;
  projectId?: string;
  evidence: TicketEvidence[];
  reproduction?: string;
  acceptance: string[];
  tags?: string[];
  unresolvedAcceptance?: string[];
  source: TicketSource;
  relatedTicketIds: string[];
  workplanId?: string;
  jobId?: string;
  taskIds: string[];
  artifactIds: string[];
  fingerprint: string;
  createdAt: number;
  updatedAt: number;
  resolution?: string;
  /* ── v6.6.3 schema v2 (additive; historical tickets load with defaults) ── */
  routes: TicketRouteEvent[];
  diagnoses: TicketDiagnosis[];
  attachmentIds: string[];
  repoRootId?: string;
  repoSnapshotId?: string;
  releaseBucket?: string;
  integrationKind?: 'model' | 'provider' | 'service';
  integrationTarget?: string;
  context?: TicketContext;
  /* ── v6.6.6.9 WS-E (additive) ── */
  /** A surface-created draft: it cannot be routed until the owner confirms it. */
  awaitingOwnerReview?: boolean;
  sourceRefs?: import('./memorySourceRefs').MemorySourceRef[];
  origin?: import('./handoffEnvelope').SurfaceOrigin;
  expected?: string;
  proposedDirection?: string;
  unresolvedQuestions?: string[];
  diagnosisPolicy?: {
    maxToolRounds: number; spendCeilingUsd: number; memory: boolean;
    codeInterpreter: boolean; webSearch: boolean; stopWhenEvidenceMissing: boolean;
  };
  diagnosisModel?: string;
  attachmentEgress?: Array<{ id?: string; name?: string; include: boolean }>;
  /** Owner decision notes (reject reasons, close notes). */
  history?: Array<{ at: number; status: TicketStatus; note?: string }>;
  /**
   * v6.6.6.6 Gate K3 — structured RESOLUTION EVIDENCE for an owner Resolve.
   * `regressionId` names the Bench regression/test that proves the fix, so a
   * later Bench qualification can reconcile linked tickets automatically.
   */
  resolutionEvidence?: TicketResolutionEvidence;
  /** Prior resolutions that a later FAILED regression reopened. Never erased. */
  resolutionHistory?: TicketResolutionEvidence[];
}

export interface TicketResolutionEvidence {
  at: number;
  by: 'owner';
  note: string;
  fixedInVersion?: string;
  /** Bench regression / test id (e.g. `v6666.a.fresh_attempt_no_reconciliation`). */
  regressionId?: string;
  /** Build fingerprint or receipt reference. */
  receipt?: string;
  /** Set by Bench reconciliation: the last Bench outcome for the linked regression. */
  benchVerdict?: { at: number; outcome: BenchClaimOutcome; passed: boolean; stale: boolean; release?: string };
}

/** v6.6.3 — load-time normalization. Adds defaults, never drops or rewrites fields. */
export function normalizeTicket(raw: Partial<Ticket> & { id: string; title: string }): Ticket {
  return {
    ...(raw as Ticket),
    description: raw.description ?? '',
    type: (raw.type ?? 'improvement') as TicketType,
    priority: raw.priority ?? 'p2',
    status: raw.status ?? 'backlog',
    surfaces: raw.surfaces ?? [],
    evidence: raw.evidence ?? [],
    acceptance: raw.acceptance ?? [],
    tags: raw.tags ?? [],
    relatedTicketIds: raw.relatedTicketIds ?? [],
    taskIds: raw.taskIds ?? [],
    artifactIds: raw.artifactIds ?? [],
    routes: raw.routes ?? [],
    diagnoses: raw.diagnoses ?? [],
    attachmentIds: raw.attachmentIds ?? [],
    source: raw.source ?? 'user',
    fingerprint: raw.fingerprint ?? ticketFingerprint({ title: raw.title, type: (raw.type ?? 'improvement') as TicketType }),
    /* v6.6.6.9 WS-E — surface-draft review gate + provenance (additive; old tickets load without them). */
    ...(raw.awaitingOwnerReview ? { awaitingOwnerReview: true } : {}),
    ...(raw.sourceRefs?.length ? { sourceRefs: raw.sourceRefs } : {}),
    ...(raw.origin ? { origin: raw.origin } : {}),
    ...(raw.expected ? { expected: raw.expected } : {}),
    ...(raw.proposedDirection ? { proposedDirection: raw.proposedDirection } : {}),
    ...(raw.unresolvedQuestions?.length ? { unresolvedQuestions: raw.unresolvedQuestions } : {}),
    createdAt: raw.createdAt ?? Date.now(),
    updatedAt: raw.updatedAt ?? raw.createdAt ?? Date.now(),
  };
}

const KEY = 'hub:tickets:v66'; // historical read-only outside explicit legacy fixture
const DRAFT_KEY='hub:github-unsent-drafts:v6843', LINKS_KEY='hub:github-job-links:v6843';
let legacyFixture=false,syncError='',refreshSequence=0;
let supplemental:Record<string,Partial<Ticket>>={};
/** Existing legacy lifecycle tests inject their original backend; production always uses GitHub. */
export function __useLegacyTicketFixture():void {legacyFixture=true;}
export const isLegacyTicketFixture=()=>legacyFixture;
export function useTicketSyncError():string {return useSyncExternalStore(subscribeTickets,()=>syncError,()=>syncError);}
const LINK_FIELDS=['reviewPr','routes','diagnoses','evidence','attachmentIds','repoRootId','repoSnapshotId','jobId','workplanId','taskIds','artifactIds','context','diagnosisPolicy','diagnosisModel','attachmentEgress','sourceRefs','origin','expected','proposedDirection','unresolvedQuestions','resolution','resolutionEvidence','resolutionHistory'] as const;
const reviewWhileDraftPr=(t:Ticket):Ticket=>t.reviewPr&&['backlog','planned','partial','in-progress','reopened'].includes(t.status)?{...t,status:'review'}:t;
function localLinks(t:Ticket):Partial<Ticket>{const out:Partial<Ticket>={};for(const k of LINK_FIELDS)Object.assign(out,{[k]:t[k]});return out;}

let tickets: Ticket[] = [];
let loaded = false;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();
function emit() { for (const fn of [...listeners]) { try { fn(); } catch { /* keep going */ } } }
let saveTimer: number | null = null;
/* v6.6.3.1 Gate A — one writer (test seam) and an honest pending state. */
let writer: (key: string, text: string) => Promise<void> = (key, text) => idbPut(key, text);
export function __setTicketWriterForTests(fn: ((key: string, text: string) => Promise<void>) | null): void {
  writer = fn ?? ((key, text) => idbPut(key, text));
}
const persistPending = new Set<string>();
let storeDirty = false;
let retryTimer: number | null = null;
let retryAttempt = 0;
const RETRY_MS = [2000, 5000, 15000, 30000];
/** Tickets that exist in memory but are NOT yet durably stored. They cannot be routed. */
export function isTicketPersistPending(id: string): boolean { return persistPending.has(id); }
export function pendingPersistCount(): number { return persistPending.size; }
export function markTicketPersistPending(id: string): void { persistPending.add(id); storeDirty = true; emit(); scheduleTicketPersistRetry(); }
function scheduleTicketPersistRetry(): void {
  if (typeof window === 'undefined' || retryTimer !== null || !storeDirty) return;
  const delay = RETRY_MS[Math.min(retryAttempt, RETRY_MS.length - 1)];
  retryTimer = window.setTimeout(() => {
    retryTimer = null;
    retryAttempt++;
    void retryTicketPersistence();
  }, delay);
}
/** Retry durable storage now. True when every pending ticket is on disk. */
export async function retryTicketPersistence(): Promise<boolean> {
  try { await flushTickets(); return true; } catch { scheduleTicketPersistRetry(); return false; }
}
function persist() {
  if (typeof window === 'undefined') return;
  if (saveTimer !== null) window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    saveTimer = null;
    void flushTickets().catch(e => { console.warn('[tickets] save failed; retrying', e); storeDirty = true; scheduleTicketPersistRetry(); });
  }, 250);
}

export function ticketFingerprint(input: { title: string; type: TicketType; surfaces?: string[]; provider?: string; model?: string }): string {
  return [input.type, input.title.trim().toLowerCase(), ...(input.surfaces ?? []).map(s => s.toLowerCase()).sort(), input.provider ?? '', input.model ?? ''].join('|');
}

export function newTicket(partial: Partial<Ticket> & { title: string }): Ticket {
  const now = Date.now();
  const type = partial.type ?? 'improvement';
  const title = partial.title.trim() || 'Untitled ticket';
  return {
    ...(partial.github?{github:partial.github}:{}),
    ...(partial.localKind?{localKind:partial.localKind}:{}),
    id: partial.id ?? `tkt_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    title,
    description: partial.description ?? '',
    type,
    priority: partial.priority ?? 'p2',
    status: partial.status ?? 'draft',
    surfaces: partial.surfaces ?? [],
    provider: partial.provider,
    model: partial.model,
    projectId: partial.projectId,
    evidence: partial.evidence ?? [],
    reproduction: partial.reproduction,
    acceptance: partial.acceptance ?? [],
    tags: partial.tags ?? [],
    unresolvedAcceptance: partial.unresolvedAcceptance,
    source: partial.source ?? 'user',
    relatedTicketIds: partial.relatedTicketIds ?? [],
    workplanId: partial.workplanId,
    jobId: partial.jobId,
    taskIds: partial.taskIds ?? [],
    artifactIds: partial.artifactIds ?? [],
    fingerprint: partial.fingerprint ?? ticketFingerprint({ title, type, surfaces: partial.surfaces, provider: partial.provider, model: partial.model }),
    createdAt: partial.createdAt ?? now,
    updatedAt: now,
    resolution: partial.resolution,
    routes: partial.routes ?? [],
    diagnoses: partial.diagnoses ?? [],
    attachmentIds: partial.attachmentIds ?? [],
    repoRootId: partial.repoRootId,
    repoSnapshotId: partial.repoSnapshotId,
    releaseBucket: partial.releaseBucket,
    integrationKind: partial.integrationKind,
    integrationTarget: partial.integrationTarget,
    diagnosisPolicy: partial.diagnosisPolicy,
    diagnosisModel: partial.diagnosisModel,
    attachmentEgress: partial.attachmentEgress,
    context: partial.context,
    /* v6.6.6.9 WS-E — surface-draft review gate + provenance. */
    ...(partial.awaitingOwnerReview ? { awaitingOwnerReview: true } : {}),
    ...(partial.sourceRefs?.length ? { sourceRefs: partial.sourceRefs } : {}),
    ...(partial.origin ? { origin: partial.origin } : {}),
    ...(partial.expected ? { expected: partial.expected } : {}),
    ...(partial.proposedDirection ? { proposedDirection: partial.proposedDirection } : {}),
    ...(partial.unresolvedQuestions?.length ? { unresolvedQuestions: partial.unresolvedQuestions } : {}),
  };
}

export function ensureTicketsLoaded(): Promise<void> {
  if (loaded) return Promise.resolve();
  if (loading) return loading;
  loading = (async () => {
    try {
      const raw = await idbGet(KEY);
      const historical=typeof raw==='string'&&raw?(JSON.parse(raw) as Ticket[]).filter(t=>t&&t.id).map(normalizeTicket):[];
      if(legacyFixture)tickets=historical;
      else {
        const drafts=await idbGet(DRAFT_KEY),links=await idbGet(LINKS_KEY);
        supplemental=typeof links==='string'&&links?JSON.parse(links):{};
        tickets=[...historical.map(t=>({...t,localKind:'orphan' as const})),...(typeof drafts==='string'&&drafts?JSON.parse(drafts):[])];
        await refreshGitHubTickets();
      }
    } catch {syncError='GitHub unavailable. Local drafts remain UNSENT; legacy references are read-only.';}

    loaded = true; emit();
  })();
  return loading;
}

/**
 * v6.6.3 §5 — write NOW and wait. Routing must never be the only copy of a
 * ticket, so submission awaits this before any navigation.
 */
export async function flushTickets(): Promise<void> {
  if (typeof window !== 'undefined' && saveTimer !== null) { window.clearTimeout(saveTimer); saveTimer = null; }
  if(legacyFixture)await writer(KEY,JSON.stringify(tickets));
  else {await writer(DRAFT_KEY,JSON.stringify(tickets.filter(t=>t.localKind==='unsent')));supplemental={...supplemental,...Object.fromEntries(tickets.filter(t=>t.github||t.localKind==='orphan').map(t=>[t.id,localLinks(t)]))};await writer(LINKS_KEY,JSON.stringify(supplemental));}
  // Durable: every ticket in this write is now on disk.
  storeDirty = false;
  retryAttempt = 0;
  if (typeof window !== 'undefined' && retryTimer !== null) { window.clearTimeout(retryTimer); retryTimer = null; }
  if (persistPending.size) { persistPending.clear(); emit(); }
}

export function getTickets(): Ticket[] { return tickets; }
export function subscribeTickets(fn: () => void): () => void { listeners.add(fn); return () => { listeners.delete(fn); }; }
export function setTickets(next: Ticket[] | ((prev: Ticket[]) => Ticket[])): void {
  const proposed=typeof next==='function'?next(tickets):next;
  if(legacyFixture)tickets=proposed;
  else {
    const protectedRows=tickets.filter(t=>t.github||t.localKind==='orphan');
    const protectedMap=new Map(protectedRows.map(t=>[t.id,t]));
    /* v6.8.7.5 Gate 7 — GitHub owns a GitHub ticket's state, so a local change cannot set its status. One local fact does move it: a draft pull request a Hub job opened (reviewPr) reads Review while the issue is open. */
    tickets=[...protectedRows.map(previous=>reviewWhileDraftPr({...previous,...localLinks(proposed.find(t=>t.id===previous.id)??previous)})),...proposed.filter(t=>!protectedMap.has(t.id)).map(t=>({...t,github:undefined,localKind:'unsent' as const,status:'draft' as const,awaitingOwnerReview:true}))];
  }
  emit(); persist();
}
export function upsertTicket(ticket: Ticket): Ticket {
  const existing = tickets.find(t => t.id === ticket.id);
  const next = { ...ticket, updatedAt: Date.now() };
  setTickets(prev => existing ? prev.map(t => t.id === ticket.id ? next : t) : [...prev, next]);
  return tickets.find(t=>t.id===ticket.id)??next;
}
/** Owner edits canonical content; lifecycle, evidence and routing remain intact. */
export function editTicket(id: string, patch: Partial<Pick<Ticket, 'title' | 'description' | 'reproduction' | 'acceptance' | 'type' | 'priority' | 'tags' | 'attachmentIds' | 'releaseBucket'>>): Ticket | null {
  const previous = tickets.find(t => t.id === id);
  if (!previous||(!legacyFixture&&(previous.github||previous.localKind==='orphan'))) return null;
  const title = patch.title?.trim() ?? previous.title;
  if (!title) return null;
  const at = Date.now();
  const next: Ticket = { ...previous, ...patch, title, updatedAt: at,
    fingerprint: ticketFingerprint({ title, type: patch.type ?? previous.type, surfaces: previous.surfaces, provider: previous.provider, model: previous.model }),
    history: [...(previous.history ?? []), { at, status: previous.status, note: 'Owner edited ticket content.' }].slice(-50) };
  setTickets(list => list.map(t => t.id === id ? next : t));
  return next;
}
export function findOpenByFingerprint(fingerprint: string): Ticket | undefined {
  return tickets.find(t => t.fingerprint === fingerprint && !['closed', 'wont-fix', 'resolved'].includes(t.status));
}
export function useTickets(): [Ticket[], boolean] {
  const list = useSyncExternalStore(subscribeTickets, getTickets, getTickets);
  const ready = useSyncExternalStore(subscribeTickets, () => loaded, () => loaded);
  return [list, ready];
}

const OPEN_BEFORE_PLAN: TicketStatus[] = ['draft', 'backlog', 'reopened', 'deferred'];
function withStatus(t: Ticket, status: TicketStatus, note?: string): Ticket {
  if (t.status === status) return t;
  return { ...t, status, updatedAt: Date.now(), history: [...(t.history ?? []), { at: Date.now(), status, note }].slice(-50) };
}
const mapTickets = (ids: string[], fn: (t: Ticket) => Ticket) => {
  const set = new Set(ids);
  setTickets(prev => prev.map(t => set.has(t.id) ? fn(t) : t));
};

/** Append a route event. Routing for diagnosis never changes status (§12.5). */
export function recordTicketRoute(ids: string[], event: Omit<TicketRouteEvent, 'id' | 'at'>): string {
  const id = `rt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
  mapTickets(ids, t => ({ ...t, routes: [...t.routes, { ...event, id, at: Date.now() }].slice(-100), updatedAt: Date.now() }));
  return id;
}
export function updateTicketRoute(ids: string[], routeId: string, patch: Partial<TicketRouteEvent>): void {
  mapTickets(ids, t => ({ ...t, routes: t.routes.map(r => r.id === routeId ? { ...r, ...patch } : r), updatedAt: Date.now() }));
}

/** Diagnoses accumulate side-by-side; nothing is overwritten. */
export function attachTicketDiagnosis(ticketId: string, d: Omit<TicketDiagnosis, 'id' | 'at'>): TicketDiagnosis | null {
  if (!tickets.some(t => t.id === ticketId)) return null;
  const diag: TicketDiagnosis = { ...d, id: `dx_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`, at: Date.now() };
  mapTickets([ticketId], t => ({ ...t, diagnoses: [...t.diagnoses, diag], updatedAt: Date.now() }));
  return diag;
}

export function setTicketsReleaseBucket(ids: string[], bucket: string | undefined): void {
  const clean = bucket?.trim() || undefined;
  mapTickets(ids, t => ({ ...t, releaseBucket: clean, updatedAt: Date.now() }));
}

/** Execution began on a linked job. */
export function markTicketsInProgress(ids: string[]): void {
  mapTickets(ids, t => ['planned', ...OPEN_BEFORE_PLAN].includes(t.status) ? withStatus(t, 'in-progress') : t);
}
/** Owner accepted the final code-change artifact → resolved (never closed). */
export function ownerAcceptTickets(ids: string[], artifactId?: string): void {
  mapTickets(ids, t => t.status === 'closed' ? t : {
    ...withStatus(t, 'resolved', 'Owner accepted the candidate.'),
    resolution: 'Owner accepted the verified candidate.',
    artifactIds: artifactId && !t.artifactIds.includes(artifactId) ? [...t.artifactIds, artifactId] : t.artifactIds,
  });
}
/** Owner asked for a revision → reopened (work continues). */
export function ownerRequestRevisionTickets(ids: string[], note: string): void {
  mapTickets(ids, t => t.status === 'closed' ? t : withStatus(t, 'reopened', note));
}
/** Owner rejected the candidate → back to backlog with the reason. */
export function ownerRejectTickets(ids: string[], reason: string): void {
  mapTickets(ids, t => t.status === 'closed' ? t : withStatus(t, 'backlog', `Candidate rejected: ${reason}`));
}
/** Explicit, owner-only administrative close. */
export function ownerCloseTickets(ids: string[], note: string): void {
  mapTickets(ids, t => ({ ...withStatus(t, 'closed', note), resolution: t.resolution ?? note }));
}
/**
 * v6.6.6.6 Gate K3 — the owner RESOLVES tickets, with evidence. Distinct from
 * Close (an administrative decision) and from machine checks passing (which is
 * only Review). Evidence fields are optional but recorded verbatim.
 */
export function ownerResolveTickets(ids: string[], evidence: { note?: string; fixedInVersion?: string; regressionId?: string; receipt?: string }): void {
  const clean = (v?: string) => (v?.trim() ? v.trim() : undefined);
  const at = Date.now();
  const ev: TicketResolutionEvidence = {
    at, by: 'owner', note: clean(evidence.note) ?? 'Resolved by the owner.',
    fixedInVersion: clean(evidence.fixedInVersion), regressionId: clean(evidence.regressionId), receipt: clean(evidence.receipt),
  };
  const summary = [ev.note, ev.fixedInVersion && `fixed in ${ev.fixedInVersion}`, ev.regressionId && `regression ${ev.regressionId}`, ev.receipt && `receipt ${ev.receipt}`].filter(Boolean).join(' · ');
  mapTickets(ids, t => ['closed', 'resolved'].includes(t.status) ? t : { ...withStatus(t, 'resolved', summary), resolution: summary, resolutionEvidence: ev });
}

/**
 * v6.6.6.6 Gate K3 — what the Bench knows about ONE linked regression id.
 * Only `failed` is a fix that did not hold. Everything else is NOT evidence
 * against the owner's resolution:
 *   · `unqualified`   — the suite is empty / cannot qualify
 *   · `not-run`       — skipped or not selected this run
 *   · `missing`       — the id no longer exists (renamed / removed suite)
 *   · `harness-error` — the harness failed; the claim was never judged
 */
export type BenchClaimOutcome = 'passed' | 'failed' | 'unqualified' | 'not-run' | 'missing' | 'harness-error';
export interface BenchClaimResult { outcome: BenchClaimOutcome; /** when the evidence was produced */ at: number; release?: string }

/**
 * v6.6.6.6 Gate K3 (owner rule) — Bench reconciliation hook.
 *
 * A resolved ticket is REOPENED only on an actual `failed` of the EXACT
 * linked regression id, produced AFTER the owner's resolution (fresh
 * evidence). Every other outcome — and any stale evidence — is recorded as a
 * verdict on the ticket and changes nothing else. Reopening PRESERVES the
 * prior resolution: the evidence stays on the ticket, is appended to
 * `resolutionHistory`, and the history log gains the reopen entry.
 * Returns the ids of tickets it recorded a verdict on.
 */
export function reconcileTicketsWithBench(results: Record<string, BenchClaimResult>): string[] {
  const touched: string[] = [];
  setTickets(prev => prev.map(t => {
    const ev = t.resolutionEvidence;
    const id = ev?.regressionId;
    if (!ev || !id || !Object.prototype.hasOwnProperty.call(results, id)) return t;   // exact id only
    const r = results[id];
    touched.push(t.id);
    const stale = r.at < ev.at;
    const verdict = { at: r.at, outcome: r.outcome, passed: r.outcome === 'passed', stale, release: r.release };
    const next = { ...t, resolutionEvidence: { ...ev, benchVerdict: verdict }, updatedAt: Date.now() };
    if (r.outcome !== 'failed' || stale || t.status !== 'resolved') return next;
    return {
      ...withStatus(next, 'reopened', `Bench regression ${id} FAILED${r.release ? ` in ${r.release}` : ''}; prior resolution kept: ${t.resolution ?? ev.note}`),
      resolution: t.resolution,
      resolutionHistory: [...(t.resolutionHistory ?? []), { ...ev, benchVerdict: verdict }],
    };
  }));
  return touched;
}

export function deferTickets(ids: string[]): void {
  mapTickets(ids, t => ['resolved', 'closed'].includes(t.status) ? t : withStatus(t, 'deferred'));
}
export function reopenTickets(ids: string[]): void {
  mapTickets(ids, t => withStatus(t, t.status === 'deferred' ? 'backlog' : 'reopened'));
}

export function linkTicketToJob(ticketId: string, jobId: string, workplanId?: string): void {
  setTickets(prev => prev.map(t => t.id !== ticketId ? t : {
    ...(OPEN_BEFORE_PLAN.includes(t.status) ? withStatus(t, 'planned', `Linked to Hub job ${jobId}`) : t), jobId, workplanId: workplanId ?? t.workplanId, updatedAt: Date.now(),
  }));
}

/** Persist task evidence lineage after the owner-visible plan lands. */
export function linkTicketTasks(jobId: string, mappings: Array<{ taskId: string; ticketIds: string[] }>): void {
  const byTicket = new Map<string, string[]>();
  for (const mapping of mappings) for (const ticketId of mapping.ticketIds) {
    byTicket.set(ticketId, [...new Set([...(byTicket.get(ticketId) ?? []), mapping.taskId])]);
  }
  setTickets(prev => prev.map(ticket => {
    const taskIds = byTicket.get(ticket.id);
    if (!taskIds) return ticket;
    return { ...ticket, jobId, taskIds: [...new Set([...ticket.taskIds, ...taskIds])], updatedAt: Date.now() };
  }));
}

export function markTicketsReview(ticketIds: string[], artifactId?: string): void {
  setTickets(prev => prev.map(t => !ticketIds.includes(t.id) ? t : {
    ...t,
    status: t.status === 'closed' || t.status === 'resolved' ? t.status : 'review',
    artifactIds: artifactId && !t.artifactIds.includes(artifactId) ? [...t.artifactIds, artifactId] : t.artifactIds,
    updatedAt: Date.now(),
  }));
}

/** v6.8.7.5 Gate 7 — the draft PR exists: the ticket moves to Review and remembers the PR. Never closes or resolves it. */
export function markTicketReviewPr(ticketId: string, pr: { number: number; url: string; at: number }): void {
  setTickets(prev => prev.map(t => t.id !== ticketId ? t : { ...t, reviewPr: pr, status: ['closed', 'resolved', 'wont-fix'].includes(t.status) ? t.status : 'review', updatedAt: Date.now() }));
}

/** Ticket-by-ticket deterministic handback; evidence remains pending owner acceptance. */
export function recordTicketVerification(jobId: string, artifactId: string | undefined, tasks: Array<{ id: string; title: string; ticketIds?: string[]; verification?: string; checkResults?: Array<{ target?: string; kind?: string; passed: boolean; detail: string }> }>): void {
  setTickets(prev => prev.map(ticket => {
    const linked = tasks.filter(task => task.verification === 'passed' && task.ticketIds?.includes(ticket.id));
    if (!linked.length) return ticket;
    const evidence = linked.map(task => ({
      kind: 'hub-verification',
      detail: `${jobId} · ${task.id} · ${task.title} · ${task.verification ?? 'not verified'}${task.checkResults?.length ? ` · ${task.checkResults.map(check => `${check.target ?? check.kind ?? 'check'}:${check.passed ? 'pass' : 'fail'}`).join(', ')}` : ''}`,
      at: Date.now(),
    }));
    return {
      ...ticket,
      evidence: [...ticket.evidence, ...evidence].slice(-100),
      artifactIds: artifactId && !ticket.artifactIds.includes(artifactId) ? [...ticket.artifactIds, artifactId] : ticket.artifactIds,
      updatedAt: Date.now(),
    };
  }));
}

export function resolveTicket(ticketId: string, resolution: string, mode: 'resolved' | 'closed' | 'reopened' | 'partial', unresolved?: string[]): Ticket | undefined {
  const ticket = tickets.find(t => t.id === ticketId);
  if (!ticket) return undefined;
  const next: Ticket = {
    ...ticket,
    status: mode,
    resolution,
    unresolvedAcceptance: unresolved,
    updatedAt: Date.now(),
  };
  upsertTicket(next);
  return next;
}

// ── v6.6.3 §12.2 — Work Queue filters (pure). Legacy types stay visible:
//    improvement/ux under Features, provider-model under Integrations. ───────
export type TicketFilter = 'open' | 'bug' | 'feature' | 'task' | 'maintenance' | 'integration' | 'planned' | 'review' | 'resolved' | 'closed' | 'deferred' | 'unsent' | 'all';
export const TICKET_FILTERS: Array<[TicketFilter, string]> = [
  ['open', 'Open'], ['bug', 'Bugs'], ['feature', 'Features'], ['task', 'Tasks'], ['maintenance', 'Maintenance'],
  ['integration', 'Integrations'], ['planned', 'Planned'], ['review', 'Review'], ['resolved', 'Resolved'], ['closed','Closed'], ['deferred','Deferred'], ['unsent','Unsent drafts'], ['all', 'All'],
];
const OPEN_STATUSES: TicketStatus[] = ['draft', 'backlog', 'planned', 'in-progress', 'review', 'reopened', 'partial'];
export function ticketMatchesFilter(t: Ticket, f: TicketFilter): boolean {
  switch (f) {
    case 'all': return true;
    case 'open': return t.github?t.github.state==='open':OPEN_STATUSES.includes(t.status);
    case 'closed':return t.github?.state==='closed'||['closed','wont-fix','resolved'].includes(t.status);
    case 'deferred':return t.status==='deferred';
    case 'unsent':return t.localKind==='unsent';
    case 'bug': return OPEN_STATUSES.includes(t.status) && t.type === 'bug';
    case 'feature': return OPEN_STATUSES.includes(t.status) && (t.type === 'feature' || t.type === 'improvement' || t.type === 'ux');
    case 'task': return OPEN_STATUSES.includes(t.status) && t.type === 'task';
    case 'maintenance': return OPEN_STATUSES.includes(t.status) && t.type === 'maintenance';
    case 'integration': return OPEN_STATUSES.includes(t.status) && (t.type === 'integration' || t.type === 'provider-model');
    case 'planned': return t.status === 'planned' || t.status === 'in-progress';
    case 'review': return t.status === 'review';
    case 'resolved': return t.status === 'resolved' || t.status === 'closed';
  }
}

/** GitHub owns content/state; this local projection holds only routes, attachments and job receipts. */
function projectGitHubTicket(issue:GitHubIssue,association?:Ticket):Ticket {
 const tags=issue.labels.map(l=>l.name);const type=INTAKE_TYPES.find(t=>tags.includes(t))??'task';
 const status:TicketStatus=issue.state==='closed'?(issue.stateReason==='not_planned'?'wont-fix':'closed'):tags.includes('owner-deferred')?'deferred':(tags.includes('review')||!!(association?.reviewPr??supplemental[issue.id]?.reviewPr))?'review':tags.includes('planned')?'planned':tags.includes('partial')?'partial':'backlog';
 const body=issue.body.replace(/<!-- locai:issue-action:[A-Za-z0-9_-]+ -->/g,'').trim();
 const section=(name:string)=>body.match(new RegExp('(?:^|\\n)## '+name+'\\n([\\s\\S]*?)(?=\\n## |$)'))?.[1]?.trim();
 return normalizeTicket({...supplemental[issue.id],...(association?localLinks(association):{}),id:issue.id,github:issue,localKind:undefined,title:issue.title,description:body,type,priority:(['p0','p1','p2','p3'] as const).find(p=>tags.includes(p))??'p2',status,source:'github',tags,releaseBucket:issue.milestone?.title,createdAt:Date.parse(issue.createdAt),updatedAt:Date.parse(issue.updatedAt),reproduction:section('Reproduction'),acceptance:(section('Acceptance')??'').split('\n').filter(Boolean).map(x=>x.replace(/^[-*] /,'')),awaitingOwnerReview:false});
}
export function applyGitHubTicket(issue:GitHubIssue,draftId?:string):Ticket {
 const association=tickets.find(t=>t.id===(draftId??issue.id));const next=projectGitHubTicket(issue,association);tickets=[...tickets.filter(t=>t.id!==issue.id&&t.id!==draftId),next];emit();persist();return next;
}
export async function refreshGitHubTickets():Promise<void>{
 if(legacyFixture)return;const sequence=++refreshSequence;
 try {const remote=await listGitHubIssues('all');if(sequence!==refreshSequence)return;const previous=new Map(tickets.map(t=>[t.id,t]));tickets=[...tickets.filter(t=>!t.github),...remote.map(i=>projectGitHubTicket(i,previous.get(i.id)))];syncError='';}
 catch(e){if(sequence!==refreshSequence)return;syncError=e instanceof Error?e.message:'GitHub unavailable. Drafts remain unsent.';}
 loaded=true;emit();
}

/* ── v6.8.8 Gate A (TIA's proposals on Today) — "Open in Work Queue" with one GitHub issue focused ──────────────────────
   Today asks; Work Queue takes the request when it shows (or at once when it is showing) and selects that issue, where
   Ty resolves or closes it with the owner actions that already exist. Holds an issue number only. */
let wqFocus: { issueNumber: number; at: number } | null = null;
const wqFocusListeners = new Set<() => void>();
export function requestWorkQueueFocus(issueNumber: number): void {
  if (!Number.isSafeInteger(issueNumber) || issueNumber < 1) return;
  wqFocus = { issueNumber, at: Date.now() };
  for (const fn of [...wqFocusListeners]) { try { fn(); } catch { /* keep going */ } }
}
export function peekWorkQueueFocus(): number | null { return wqFocus?.issueNumber ?? null; }
export function takeWorkQueueFocus(): number | null { const n = wqFocus?.issueNumber ?? null; wqFocus = null; return n; }
export function subscribeWorkQueueFocus(fn: () => void): () => void { wqFocusListeners.add(fn); return () => { wqFocusListeners.delete(fn); }; }
