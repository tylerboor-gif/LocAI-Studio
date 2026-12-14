// ── analyst/finding.ts (v6.8.8 Gate A, item 2) — what TIA found when she looked into something, and the pure rules ─────
//
// One ability, "look into it" (lookInto.ts): gather read-only sources, ask a local model small typed questions over
// labelled passages, check every claim against those passages in code, and write a Finding with its sources. Two
// subjects use it today: clean-up proposals (cleanup.ts) and model packets (packet.ts).
//
// A Finding always carries evidence (an issue, a commit, a job, a web page). One without evidence is never written.
// Nothing here starts anything: a Finding only says what fits (its actions), and Ty presses the button.
import type { PacketField } from '../../modelDiscovery';
import { sayDate } from '../dateWords';

export type FindingSubject = 'cleanup' | 'model-packet';
export type FindingKind = 'issue-addressed' | 'housekeeping' | 'job-follow-up' | 'packet';
/** v6.8.8.2 Gate E2: `snoozed` ("Later" in the Mini TIA drawer) comes back open at the next conversation. */
export type FindingState = 'open' | 'dismissed' | 'acted' | 'snoozed';
/** What Ty can do with a finding. Each is a plain button on Today; none starts a job or writes to GitHub. */
export type FindingAction = 'dismiss' | 'open-in-work-queue' | 'file-as-ticket' | 'make-draft-job';
export type EvidenceKind = 'issue' | 'commit' | 'job' | 'web';

export interface Evidence {
  kind: EvidenceKind;
  /** issue number ("12"), commit sha (full), job id, or a web passage label ("W1") */
  ref: string;
  url?: string;
  title?: string;
  /** ISO date or epoch ms as text */
  date?: string;
}

/** One packet field after looking: a value with its source page, or unknown after looking with the pages read. Prices
 *  are found-but-unresolved until Ty confirms (`price-unresolved`). */
export type PacketFieldState = 'found' | 'unknown-after-looking' | 'price-unresolved' | 'already-known';
export interface PacketFieldResult {
  field: PacketField;
  state: PacketFieldState;
  value?: string;
  sourceUrl?: string;
  sourceTitle?: string;
  /** when LocAI read the page (epoch ms) */
  fetchedAt?: number;
  /** every page read for this field's lookup (urls) */
  pagesRead: string[];
  /** why a value the model gave was not kept (a code), when one was dropped */
  dropped?: string;
}

export interface Finding {
  id: string;
  subject: FindingSubject;
  kind: FindingKind;
  /** a short code naming what was found (e.g. 'addressed', 'duplicate-title', 'unlabelled', 'stale', 'stopped-job') */
  code: string;
  /** v6.8.8.6 session 2 (Gate A7): what the proposal is about (one issue, one duplicate title, one job, one kind of
   *  housekeeping). At most one open or snoozed proposal per subject; ids may still carry commits or issue lists. */
  about?: string;
  /** v6.8.8.6 session 4 (S4): when newer evidence was last added to this proposal. */
  updatedAt?: number;
  title: string;
  /** one or two plain sentences, written by LocAI's template, never by the model */
  summary: string;
  evidence: Evidence[];
  createdAt: number;
  state: FindingState;
  stateAt?: number;
  actions: FindingAction[];
  /** when it would become a code job: the pack's touches (hubPacks) */
  pack?: { touches: string[] };
  /** when it should become a GitHub issue: what the New ticket sheet is prefilled with */
  ticket?: { title: string; type: 'bug' | 'feature' | 'task' | 'maintenance' | 'integration'; description: string };
  /** when it would become a Hub draft job: the request text */
  job?: { name: string; goal: string };
  /** for a Work Queue focus: the issue to select */
  focusIssue?: number;
  packet?: { modelKey: string; fields: PacketFieldResult[]; webOff?: boolean };
}

/** A labelled passage a model reads: I1 (an issue), C1 (a commit), W1… (web pages). Its `evidence` is where it came from. */
export interface Passage { label: string; text: string; evidence: Evidence }

/* v6.8.8.8 s8 (I1, Ty 12-12): ten ideas at most (was five), and an idea he has neither acted on nor dismissed in
   IDEA_RETIRE_DAYS retires: kept in the record, not shown, and no longer holding a place, so new ones arrive. Newer evidence
   about its subject brings it back (store.ts writeFinding adds the evidence; `updatedAt` moves). */
export const MAX_OPEN_PROPOSALS = 10;
export const IDEA_RETIRE_DAYS = 14;
export const MAX_ASKS_PER_RUN = 3;
export const CLEANUP_EVERY_MS = 6 * 3_600_000;
export const STALE_DAYS = 90;

export const shortSha = (sha: string) => sha.slice(0, 7);
/** A title compared for duplicates: lower case, words only. */
export const normaliseTitle = (t: string) => String(t ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** A model name compared across page text and ids: letters and digits only ("GPT-6.2 Astra" = "gpt-6.2-astra"). */
export const squash = (t: string) => String(t ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '');

/** A finding may be written only with at least one piece of evidence, each with a ref. Pure. */
export function hasEvidence(f: Pick<Finding, 'evidence'>): boolean {
  return Array.isArray(f.evidence) && f.evidence.length > 0 && f.evidence.every(e => !!e && typeof e.ref === 'string' && e.ref.length > 0);
}

/** Evidence refs exist in what was gathered (an issue number among the issues read, a sha among the commits read…). */
export function evidenceExists(evidence: readonly Evidence[], known: { issues?: ReadonlySet<string>; commits?: ReadonlySet<string>; jobs?: ReadonlySet<string>; web?: ReadonlySet<string> }): boolean {
  return evidence.every(e => {
    const set = e.kind === 'issue' ? known.issues : e.kind === 'commit' ? known.commits : e.kind === 'job' ? known.jobs : known.web;
    return !set || set.has(e.ref);
  });
}

/* v6.8.8.6 session 2 (Gate A7). Causes (read at 0f9c92b5): a proposal's id carried a commit ("addressed:#12@abc1234") or
   an issue list ("duplicate:#3, #5"), so the same issue at a newer commit, or one more duplicate, was a new id and the same
   subject was proposed twice; and the cap of five counted open proposals only, so snoozing one ("Later") made room for a
   sixth. Now a proposal names its subject (`about`); a second one about the same subject is not written while the first
   is open or snoozed, and the cap counts snoozed ones too. A finding written before this gate is its own subject. */
/* v6.8.8.6 session 4 (S4; Today showed "Issue #102 may already be done" twice, for b34c2d7 and 31d8c06). Cause: a
   proposal written before Gate A7 has no `about`, so its subject was its id, which carries the commit; the same issue at a
   newer commit (written with `about: issue:#102`) was a second subject. Now an "addressed" id names its issue's subject
   whether or not `about` was written, and newer evidence is added to the open proposal (mergeEvidence) instead of a second
   one being shown. */
const legacyAbout = (id: string): string => { const m = /^addressed:#(\d+)@/.exec(id); return m ? `issue:#${m[1]}` : id; };
export const aboutOf = (f: Pick<Finding, 'id' | 'about'>): string => f.about ?? legacyAbout(f.id);
const evKey = (e: Evidence) => `${e.kind}:${e.ref}`;
/** S4: the open proposal `into` with `newer`'s evidence added (newer first, each piece once) and its summary, which names
 *  the newer evidence. Its id, state and first-seen time stay. Null when `newer` adds nothing. Pure. */
export function mergeEvidence(into: Finding, newer: Finding): Finding | null {
  const have = new Set(into.evidence.map(evKey));
  const added = newer.evidence.filter(e => !have.has(evKey(e)));
  if (!added.length) return null;
  const evidence = [...newer.evidence, ...into.evidence.filter(e => !newer.evidence.some(n => evKey(n) === evKey(e)))];
  return { ...into, evidence, summary: newer.summary, about: aboutOf(into), updatedAt: Math.max(newer.createdAt, into.updatedAt ?? 0) };
}
/** I1: an idea untouched for IDEA_RETIRE_DAYS since it was written or last given evidence (or last snoozed). Pure. */
export const retiredIdea = (f: Pick<Finding, 'state' | 'createdAt' | 'updatedAt' | 'stateAt'>, now: number) =>
  now - Math.max(f.createdAt ?? 0, f.updatedAt ?? 0, f.state === 'snoozed' ? f.stateAt ?? 0 : 0) > IDEA_RETIRE_DAYS * 86_400_000;
/** Does it take one of the places? Open, or snoozed until the next conversation, and not retired (I1). */
export const holdsPlace = (f: Pick<Finding, 'state' | 'createdAt' | 'updatedAt' | 'stateAt'>, now = Date.now()) => (f.state === 'open' || f.state === 'snoozed') && !retiredIdea(f, now);
/** Which proposals Today shows: open ones of a subject that have not retired, newest first, one per subject, at most
 *  MAX_OPEN_PROPOSALS. Pure. */
export function openProposals(all: readonly Finding[], subject: FindingSubject = 'cleanup', now = Date.now()): Finding[] {
  const seen = new Set<string>();
  return all.filter(f => f.subject === subject && f.state === 'open' && !retiredIdea(f, now)).sort((a, b) => b.createdAt - a.createdAt)
    .filter(f => { const k = aboutOf(f); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, MAX_OPEN_PROPOSALS);
}
/** Gate A8: why a proposal is on Today, shown on demand. From what LocAI checked, never the model's words. */
export function proposalWhy(f: Pick<Finding, 'code' | 'evidence' | 'createdAt'>): string {
  const when = sayDate(f.createdAt);   // v6.8.8.8 s7 Gate S: dateWords.ts
  const what: Record<string, string> = {
    addressed: 'TIA read the issue and a later commit, and her check (citing both) said the commit already does what the issue asks.',
    'duplicate-title': 'These open issues have the same title once case and punctuation are ignored.',
    unlabelled: 'Most open issues in this repository have a label or milestone, and these have neither.',
    stale: `These open issues have not changed in over ${STALE_DAYS} days.`,
    'stopped-job': 'This Hub job stopped before it finished, and no later job did the same work.',
  };
  return `${what[f.code] ?? 'TIA found this while the Mac was idle.'} Found ${when}, from ${f.evidence.length} piece${f.evidence.length === 1 ? '' : 's'} of evidence.`;
}

/** How a GitHub-linked evidence item reads as a link label: "#12", "abc1234", "job 3f2a…", "W1". */
export function evidenceLabel(e: Evidence): string {
  if (e.kind === 'issue') return `#${e.ref}`;
  if (e.kind === 'commit') return shortSha(e.ref);
  if (e.kind === 'job') return `job ${e.ref.slice(0, 8)}`;
  return e.title ? e.title.slice(0, 60) : e.ref;
}

/** The evidence as plain lines with links, for a ticket description or a draft job. */
export function evidenceLines(evidence: readonly Evidence[]): string[] {
  return evidence.map(e => `- ${e.kind === 'issue' ? 'Issue' : e.kind === 'commit' ? 'Commit' : e.kind === 'job' ? 'Hub job' : 'Page'} ${evidenceLabel(e)}${e.title && e.kind !== 'web' ? `: ${e.title.slice(0, 120)}` : ''}${e.url ? ` (${e.url})` : ''}`);
}
