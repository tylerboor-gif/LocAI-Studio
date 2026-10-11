// ── handoffEnvelope.ts (v6.6.6.9 WS-E) — thinking surfaces → Work Queue → Hub ──
//
// E1  An owner may ask any thinking surface to "make a ticket for that". ONLY
//     then may the surface create a LOCAL Work Queue DRAFT through this
//     host-owned action (no repository authority). The draft carries its
//     provenance + source refs and is flagged for owner review: it cannot be
//     routed until the owner confirms it. No invisible autonomous ticket spam.
// E2  "Repair with Hub" sends a STRUCTURED RepairRequest (objective, tickets,
//     diagnosis, reproduction, acceptance, source refs, snapshot, evidence,
//     ADVISORY direction, unresolved questions, attachments, provenance) — not
//     transcript text and not a pre-baked plan. The Hub Lead still plans.
// E3  Roundtable's existing Send to Hub carries the same envelope with the
//     owner-selected outcome / evidence / dissent — never the whole transcript.
import type { MemorySourceRef } from './memorySourceRefs';
import type { Ticket } from './tickets';

export interface SurfaceOrigin { surface: 'interact' | 'project' | 'roundtable'; conversationId?: string; turnId?: string; provider?: string; model?: string; seat?: string }

export interface SurfaceTicketDraft {
  title: string;
  problem: string;
  reproduction?: string;
  expected?: string;
  acceptance: string[];
  diagnosis?: string;
  proposedDirection?: string;
  sourceRefs: MemorySourceRef[];
  repositorySnapshot?: string;
  attachmentIds?: string[];
  unresolvedQuestions: string[];
  relatedTicketIds: string[];
  origin: SurfaceOrigin;
}

const EXPLICIT = /\b(?:make|create|file|open|write|log|draft|raise|add)\s+(?:a\s+|an\s+|the\s+)?(?:(?:work\s*queue|bug|repair|new)\s+)?ticket\b|\bticket\s+(?:for|about)\s+(?:that|this|it)\b/i;
/** The OWNER'S current turn must explicitly ask. Model text never counts. */
export function isExplicitTicketRequest(ownerTurn: string): boolean { return EXPLICIT.test(String(ownerTurn ?? '')); }

/** Instruction a surface adds ONLY on an explicit ticket request. */
export const LOCAI_TICKET_INSTRUCTION = 'The owner asked for a Work Queue ticket. After your answer, add ONE fenced block ```locai-ticket with JSON: {"title","problem","reproduction","expected","acceptance":[…],"diagnosis","proposedDirection","unresolvedQuestions":[…],"relatedTicketIds":[…]}. It becomes an owner-reviewed DRAFT; you cannot route or repair it, and you cannot edit the repository.';

const str = (v: unknown, n = 4000) => (typeof v === 'string' ? v.trim().slice(0, n) : undefined);
const strs = (v: unknown) => (Array.isArray(v) ? v.map(x => str(x, 400)).filter((x): x is string => !!x).slice(0, 20) : []);

/** Parse the model's ```locai-ticket block (untrusted). Null unless well-formed with a title + problem. */
export function parseTicketBlock(reply: string, ctx: { origin: SurfaceOrigin; sourceRefs?: MemorySourceRef[]; attachmentIds?: string[] }): SurfaceTicketDraft | null {
  const m = /```locai-ticket\s*([\s\S]*?)```/i.exec(String(reply ?? ''));
  if (!m) return null;
  let o: Record<string, unknown>;
  try { o = JSON.parse(m[1]) as Record<string, unknown>; } catch { return null; }
  const title = str(o.title, 160), problem = str(o.problem ?? o.description);
  if (!title || !problem) return null;
  const refs = ctx.sourceRefs ?? [];
  return {
    title, problem, reproduction: str(o.reproduction), expected: str(o.expected), acceptance: strs(o.acceptance),
    diagnosis: str(o.diagnosis), proposedDirection: str(o.proposedDirection), sourceRefs: refs,
    repositorySnapshot: refs.find(r => r.repositorySnapshot)?.repositorySnapshot, attachmentIds: ctx.attachmentIds ?? [],
    unresolvedQuestions: strs(o.unresolvedQuestions), relatedTicketIds: strs(o.relatedTicketIds).filter(x => /^[A-Za-z0-9_-]{2,60}$/.test(x)), origin: ctx.origin,
  };
}

/** Ticket fields for the draft (host builds the Ticket; status 'draft', owner review required). */
export function draftTicketFields(d: SurfaceTicketDraft): Partial<Ticket> & { title: string } {
  const description = [d.problem, d.expected ? `\nExpected: ${d.expected}` : '', d.diagnosis ? `\nDiagnosis (model, advisory): ${d.diagnosis}` : '', d.proposedDirection ? `\nProposed direction (advisory): ${d.proposedDirection}` : '', d.unresolvedQuestions.length ? `\nUnresolved: ${d.unresolvedQuestions.join(' · ')}` : ''].join('');
  return {
    title: d.title, description, reproduction: d.reproduction, acceptance: d.acceptance, type: 'bug', priority: 'p2', status: 'draft', source: 'user',
    attachmentIds: d.attachmentIds ?? [], relatedTicketIds: d.relatedTicketIds, repoSnapshotId: d.repositorySnapshot,
    surfaces: [d.origin.surface], provider: d.origin.provider, model: d.origin.model,
    awaitingOwnerReview: true, sourceRefs: d.sourceRefs, origin: d.origin, expected: d.expected, proposedDirection: d.proposedDirection, unresolvedQuestions: d.unresolvedQuestions,
  } as Partial<Ticket> & { title: string };
}

// ── E2 — the structured repair request ──────────────────────────────────────
export interface RepairRequest {
  version: 1;
  objective: string;
  ticketIds: string[];
  diagnosis: Array<{ ticketId: string; text: string; by?: string }>;
  reproduction: string[];
  acceptanceCriteria: string[];
  sourceRefs: MemorySourceRef[];
  repositorySnapshot?: string;
  evidenceRefs: Array<{ path: string; from: number; to: number; fingerprint: string }>;
  /** ADVISORY — the Hub Lead owns the executable plan. */
  proposedDirection: string[];
  unresolvedQuestions: string[];
  attachmentIds: string[];
  provenance: { createdAt: number; origins: SurfaceOrigin[]; relatedTicketIds: string[] };
}

export function buildRepairRequest(tickets: Ticket[], extra: { evidenceRefs?: RepairRequest['evidenceRefs']; objective?: string; now?: number } = {}): RepairRequest {
  const t = tickets as Array<Ticket & { sourceRefs?: MemorySourceRef[]; origin?: SurfaceOrigin; proposedDirection?: string; unresolvedQuestions?: string[] }>;
  const refs = t.flatMap(x => x.sourceRefs ?? []);
  return {
    version: 1,
    objective: extra.objective ?? (t.length === 1 ? t[0].title : `Repair ${t.length} tickets: ${t.map(x => x.title).join(' · ')}`).slice(0, 400),
    ticketIds: t.map(x => x.id),
    diagnosis: t.flatMap(x => (x.diagnoses ?? []).map(d => ({ ticketId: x.id, text: String((d as { summary?: string; rootCause?: string; raw?: string }).rootCause ?? (d as { summary?: string }).summary ?? (d as { raw?: string }).raw ?? '').slice(0, 1200), by: (d as { model?: string }).model }))).filter(d => d.text),
    reproduction: t.map(x => x.reproduction).filter((x): x is string => !!x),
    acceptanceCriteria: [...new Set(t.flatMap(x => x.acceptance ?? []))],
    sourceRefs: refs,
    repositorySnapshot: refs.find(r => r.repositorySnapshot)?.repositorySnapshot ?? t.find(x => x.repoSnapshotId)?.repoSnapshotId,
    evidenceRefs: extra.evidenceRefs ?? [],
    proposedDirection: t.map(x => x.proposedDirection).filter((x): x is string => !!x),
    unresolvedQuestions: [...new Set(t.flatMap(x => x.unresolvedQuestions ?? []))],
    attachmentIds: [...new Set(t.flatMap(x => x.attachmentIds ?? []))],
    provenance: { createdAt: extra.now ?? Date.now(), origins: t.map(x => x.origin).filter((x): x is SurfaceOrigin => !!x), relatedTicketIds: [...new Set(t.flatMap(x => x.relatedTicketIds ?? []))] },
  };
}

/** How the Hub Lead sees it: structured, explicitly ADVISORY where it is advice. */
export function renderRepairRequest(r: RepairRequest): string {
  const list = (h: string, xs: string[]) => (xs.length ? `${h}:\n${xs.map(x => `- ${x}`).join('\n')}` : '');
  return [
    'STRUCTURED REPAIR REQUEST (version 1). You own the executable plan: the direction below is ADVICE, not an approved plan.',
    `Objective: ${r.objective}`,
    `Tickets: ${r.ticketIds.join(', ')}`,
    list('Diagnosis', r.diagnosis.map(d => `${d.ticketId}${d.by ? ` (${d.by})` : ''}: ${d.text}`)),
    list('Reproduction', r.reproduction),
    list('Acceptance criteria', r.acceptanceCriteria),
    r.sourceRefs.length ? list(`Affected source (LocAI snapshot ${r.repositorySnapshot ?? '?'})`, r.sourceRefs.map(s => `${s.path}${s.lineStart ? `:${s.lineStart}-${s.lineEnd}` : ''}${s.symbol ? ` (${s.symbol})` : ''}`)) : '',
    list('Proposed direction (advisory)', r.proposedDirection),
    list('Unresolved questions', r.unresolvedQuestions),
  ].filter(Boolean).join('\n\n');
}

// ── E3 — Roundtable → Hub: owner-selected outcome / evidence / dissent ───────
export interface RoundtableHandoff { version: 1; outcome: string; evidence: MemorySourceRef[]; dissent: string[]; files: Array<{ name: string; sha256?: string }>; origin: SurfaceOrigin }
export function renderRoundtableHandoff(h: RoundtableHandoff): string {
  return [`ROUNDTABLE HANDOFF (selected context, not the transcript). Agreed outcome: ${h.outcome || '(see the attached files)'}`,
    h.dissent.length ? `Dissent / unresolved:\n${h.dissent.map(d => `- ${d}`).join('\n')}` : '',
    h.evidence.length ? `LocAI source evidence (snapshot ${h.evidence.find(e => e.repositorySnapshot)?.repositorySnapshot ?? '?'}): ${h.evidence.map(e => `${e.path}:${e.lineStart}-${e.lineEnd}${e.symbol ? ` (${e.symbol})` : ''}${e.seat ? ` · ${e.seat}` : ''}`).join(', ')}` : '',
  ].filter(Boolean).join('\n\n');
}
