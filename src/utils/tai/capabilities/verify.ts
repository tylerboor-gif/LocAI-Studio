// ── capabilities/verify.ts (v6.8.6.2 Gate E) — verification decides outcomes, not models ──────────────────────────────
//
// After an action ran (phase 2, after TIA's reply), its VerificationSpec's postcheck reads the world back through an
// INDEPENDENT channel (a read capability, through the dispatcher) and a deterministic predicate (code, never a model)
// decides the outcome:
//   verified          the evidence was found exactly as expected
//   unverified        the act reported success but the evidence was not found (never shown as success) — or no verifier
//   failed            the act failed (or its evidence shows it failed)
//   needs-owner-look  the evidence conflicts (a near match), or only model-judged evidence exists
// `unverified` with a `retry` keeps re-checking in the background. TIA's spoken reply described the ACT; this module
// never says "verified" before the check, and it raises at most one follow-up line, only when the outcome is not
// Verified. Verified outcomes are silent.
import { setActionState } from './actionState';
import type { EvidenceExpectation, TaiCapability, VerificationSpec } from '../contracts';
import { dispatchCapability, type Phase2Record } from './dispatch';

export type VerificationOutcome = 'verified' | 'unverified' | 'failed' | 'needs-owner-look';
export interface VerificationResult { outcome: VerificationOutcome; reason: string; attempts: number; evidenceRefs: string[]; basis: 'deterministic' | 'none' }

/* ── deterministic predicates ── */
export const normalizeText = (s: unknown) => String(s ?? '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').normalize('NFKC').toLowerCase().replace(/[#*_`>\-–—•]+/g, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/\s+/g, ' ').trim();

/** Values at a path: `text`, `evidence.fileId`, `events[].title` (one per element). */
export function valuesAt(obj: unknown, path: string): unknown[] {
  const parts = path.split('.');
  let cur: unknown[] = [obj];
  for (const part of parts) {
    const arr = part.endsWith('[]'), key = arr ? part.slice(0, -2) : part;
    const next: unknown[] = [];
    for (const c of cur) {
      const v = c && typeof c === 'object' ? (c as Record<string, unknown>)[key] : undefined;
      if (arr) { if (Array.isArray(v)) next.push(...v); } else if (v !== undefined) next.push(v);
    }
    cur = next;
  }
  return cur;
}
const arrayRoot = (path: string) => path.includes('[]') ? path.slice(0, path.indexOf('[]') + 2) : null;

function matchOne(e: EvidenceExpectation, evidence: unknown, args: Record<string, unknown>): boolean {
  switch (e.kind) {
    case 'field-present': return valuesAt(evidence, e.field).some(v => v !== null && v !== '');
    case 'non-empty': return valuesAt(evidence, e.field).some(v => String(v ?? '').trim().length > 0);
    case 'identifier': { const re = new RegExp(e.pattern); return valuesAt(evidence, e.field).some(v => re.test(String(v))); }
    case 'text-match': {
      const want = args[e.expectedArg];
      if (want == null || String(want).trim() === '') return false;
      return valuesAt(evidence, e.field).some(v => e.mode === 'exact' ? String(v) === String(want)
        : e.mode === 'normalized' ? normalizeText(v) === normalizeText(want)
        : normalizeText(v).includes(normalizeText(want)));
    }
    case 'time-window': {
      const want = Date.parse(String(args[e.startArg] ?? ''));
      return Number.isFinite(want) && valuesAt(evidence, e.field).some(v => Math.abs(Date.parse(String(v)) - want) <= e.toleranceMs);
    }
    case 'all': return e.of.every(x => matchOne(x, evidence, args));
  }
}

/** Evaluate an expectation. For `all` over one array (events[].title + events[].start) ONE element must satisfy every part;
 *  parts matching on different elements are a conflict (a near match), never a pass. */
export function evaluateExpectation(e: EvidenceExpectation, evidence: unknown, args: Record<string, unknown>): 'match' | 'no-match' | 'conflict' {
  if (e.kind === 'all') {
    const roots = new Set(e.of.map(x => 'field' in x ? arrayRoot(x.field) : null));
    const root = roots.size === 1 ? [...roots][0] : null;
    if (root) {
      const items = valuesAt(evidence, root);
      const rel = (x: EvidenceExpectation): EvidenceExpectation => 'field' in x ? { ...x, field: x.field.slice(root.length + 1) } as EvidenceExpectation : x;
      if (items.some(it => e.of.every(x => matchOne(rel(x), it, args)))) return 'match';
      const partial = items.some(it => e.of.some(x => matchOne(rel(x), it, args)));
      return partial ? 'conflict' : 'no-match';
    }
  }
  return matchOne(e, evidence, args) ? 'match' : 'no-match';
}

/* ── postcheck arguments: how each verifier reads the world back (independent channel) ── */
const firstLine = (s: unknown) => String(s ?? '').split('\n').map(l => l.replace(/^#+\s*/, '').trim()).find(Boolean)?.slice(0, 120) ?? '';
const dayRange = (iso: unknown) => { const d = new Date(String(iso)); if (!Number.isFinite(d.getTime())) return {}; const s = new Date(d.getFullYear(), d.getMonth(), d.getDate()); return { start: s.toISOString(), end: new Date(s.getFullYear(), s.getMonth(), s.getDate() + 1).toISOString() }; };
export function postcheckArgs(c: TaiCapability, actArgs: Record<string, unknown>, evidence: Record<string, unknown> | undefined): Record<string, unknown> {
  const id = c.verification!.postcheck.capabilityId;
  if (id === 'sense.calendar.read') return dayRange(actArgs.start);
  if (id === 'notes.read') return { title: firstLine(actArgs.body ?? actArgs.input) };
  if (id === 'projects.file.read') return { fileId: String(evidence?.fileId ?? '') };
  if (id === 'sense.reminders.created-status') return { reminderIds: [String(evidence?.reminderId ?? '')] };
  if (id.startsWith('shortcut:')) return { input: String(actArgs.input ?? '') };
  return {};
}

/** v6.8.6.2 Gate S R3 (CORR-01): Apple Notes keeps a note's title (the payload's first line) apart from its body.
 *  "TAI Read Note" finds the note by that title and returns its body, which may or may not repeat the title line. So the
 *  body must contain everything after the first line (normalized); a one-line note must contain that line. The title
 *  match is the note's identity, the rest is its content: a wrong or partial body never verifies. */
export function notesExpectedBody(payload: unknown): string {
  const lines = String(payload ?? '').replace(/\r\n?/g, '\n').split('\n');
  const rest = lines.slice(1).join('\n').trim();
  return rest || lines[0].trim();
}
function expectationArgs(c: TaiCapability, actArgs: Record<string, unknown>): Record<string, unknown> {
  return c.verification?.postcheck.capabilityId === 'notes.read' ? { body: notesExpectedBody(actArgs.body ?? actArgs.input) } : {};
}

/** Gate S R2: why a read-back did not match, by kind (never the text itself). */
function notFoundReason(id: string, seen: unknown): string {
  const rb = (seen as { readBack?: { kind?: string; outputBytes?: number } } | undefined)?.readBack, text = String((seen as { text?: unknown } | undefined)?.text ?? '');
  if (id === 'notes.read' && rb?.kind === 'empty') return 'Not found: “TAI Read Note” returned nothing for that title';
  if (id === 'notes.read' && text.trim()) return `Not found: “TAI Read Note” returned a note (${text.length} characters) without the saved text`;
  return `Not found through ${id}`;
}

/** Run one verification after the act. Never throws. `sleep` is injectable for tests. */
export async function verifyAfterAct(record: Phase2Record, opts: { sleep?: (ms: number) => Promise<void>; onAttempt?: (r: VerificationResult) => void } = {}): Promise<VerificationResult> {
  const c = record.capability, spec: VerificationSpec | null = c.verification;
  if (record.status === 'failed') return { outcome: 'failed', reason: record.error ?? record.reason, attempts: 0, evidenceRefs: [], basis: 'none' };
  if (!spec) return { outcome: 'unverified', reason: 'No verifier for this capability.', attempts: 0, evidenceRefs: [], basis: 'none' };
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>(r => setTimeout(r, ms)));
  const actArgs = record.request.args ?? {}, evidence = record.result?.evidence;
  const args = postcheckArgs(c, actArgs, evidence);
  // The predicate compares against the act's own arguments (what was asked for), plus the act's result for ids.
  const expectArgs = { ...actArgs, ...(evidence ?? {}), ...expectationArgs(c, actArgs) };
  const times = 1 + (spec.postcheck.retry?.times ?? 0);
  let last: VerificationResult = { outcome: 'unverified', reason: 'Not checked yet.', attempts: 0, evidenceRefs: [], basis: 'deterministic' };
  for (let attempt = 1; attempt <= times; attempt++) {
    if (attempt > 1) await sleep(spec.postcheck.retry!.afterMs);
    const run = await dispatchCapability({ id: spec.postcheck.capabilityId, args, requestedBy: 'system', why: `Check that ${c.title} worked`, readinessCheckedByBinding: true });
    if (run.status !== 'ran') { last = { outcome: 'unverified', reason: `The check could not run: ${String((run.error as Error)?.message ?? run.reason).slice(0, 200)}${attempt < times ? '; checking again' : ''}`, attempts: attempt, evidenceRefs: [], basis: 'deterministic' }; opts.onAttempt?.(last); continue; }
    const seen = run.result?.evidence ?? (typeof run.result?.value === 'string' ? { text: run.result.value } : run.result?.value);
    const verdict = evaluateExpectation(spec.postcheck.expect, seen, expectArgs);
    const refs = [`check:${spec.postcheck.capabilityId}`, `run:${run.activityId}`];
    if (verdict === 'match') return { outcome: 'verified', reason: `Found through ${spec.postcheck.capabilityId}.`, attempts: attempt, evidenceRefs: refs, basis: 'deterministic' };
    last = verdict === 'conflict'
      ? { outcome: 'needs-owner-look', reason: 'Something close was found, but not exactly what was asked for.', attempts: attempt, evidenceRefs: refs, basis: 'deterministic' }
      : { outcome: 'unverified', reason: `${notFoundReason(spec.postcheck.capabilityId, seen)}${attempt < times ? '; checking again' : ''}.`, attempts: attempt, evidenceRefs: refs, basis: 'deterministic' };
    opts.onAttempt?.(last);
    if (verdict === 'conflict') return last;
  }
  return last;
}

/* ── the turn's verification chip and the one follow-up line ── */
export type ChipState = 'checking' | VerificationOutcome;
export interface VerificationChip { turnId: string; activityId: string; capabilityId: string; title: string; state: ChipState; reason: string; retrying: boolean; followUp: string | null }
const chips = new Map<string, VerificationChip>();
const chipListeners = new Set<() => void>();
let chipRevision = 0;
const changed = () => { chipRevision++; for (const f of [...chipListeners]) { try { f(); } catch { /* keep going */ } } };
export const subscribeVerificationChips = (f: () => void) => { chipListeners.add(f); return () => { chipListeners.delete(f); }; };
export const verificationChipsRevision = () => chipRevision;
export const verificationChipFor = (turnId: string | undefined | null) => turnId ? chips.get(turnId) ?? null : null;
export const verificationChipByActivity = (activityId: string) => [...chips.values()].find(c => c.activityId === activityId) ?? null;
export function setVerificationChip(chip: VerificationChip): void {
  chips.set(chip.turnId, chip); if (chips.size > 300) chips.delete(chips.keys().next().value!); changed();
  // v6.8.6.3 Stage 3 F0.3: the verification outcome is the action's final truth.
  const state = chip.state === 'verified' ? 'verified' : chip.state === 'failed' ? 'failed' : chip.state === 'checking' ? null : 'unknown';
  if (state) setActionState({ turnId: chip.turnId, capabilityId: chip.capabilityId, title: chip.title, state, activityId: chip.activityId, ...(state !== 'verified' ? { detail: chip.reason } : {}) });
}
export function resetVerificationForTests(): void { chips.clear(); recordingIssues.clear(); followUpListeners.clear(); changed(); }

/* v6.8.6.3 Gate A (A03): an action that ran but is not yet in TAI Activity shows a second chip on its turn until recovery
   records it. Never silent. */
export interface RecordingIssue { turnId: string; activityId: string; title: string; reason: string }
const recordingIssues = new Map<string, RecordingIssue>();
export const recordingIssueFor = (turnId: string | undefined | null) => turnId ? recordingIssues.get(turnId) ?? null : null;
export function setRecordingIssue(i: RecordingIssue): void { recordingIssues.set(i.turnId, i); if (recordingIssues.size > 300) recordingIssues.delete(recordingIssues.keys().next().value!); changed(); }
export function clearRecordingIssue(activityId: string): void { for (const [k, v] of recordingIssues) if (v.activityId === activityId) { recordingIssues.delete(k); changed(); } }

/** The one line TIA says when an outcome is not Verified (never for Verified). Plain, about the act. */
export function followUpLine(c: Pick<TaiCapability, 'id' | 'title'>, outcome: VerificationOutcome): string | null {
  if (outcome === 'verified') return null;
  const what = c.id === 'minutes.notes-send' ? 'that note landed in Notes' : c.id === 'sense.calendar.create' ? 'that event is on your calendar' : c.id === 'sense.reminders.create' ? 'that reminder is in Reminders' : c.id === 'minutes.project-save' ? 'the minutes are in the project' : `${c.title} worked`;
  if (outcome === 'failed') return `${c.title} didn’t work. It’s in your Activity list.`;
  if (outcome === 'needs-owner-look') return `Something about ${c.title} needs your look: what I found isn’t exactly what you asked for. It’s in your Activity list.`;
  return `I couldn’t confirm ${what}. It’s in your Activity list.`;
}
type FollowUp = (f: { turnId: string | null; sessionId: string | null; activityId: string; text: string; outcome: VerificationOutcome }) => void;
const followUpListeners = new Set<FollowUp>();
/** The TAI host speaks (voice) or shows (text) the follow-up line once, inside the turn's row. */
export function onVerificationFollowUp(f: FollowUp): () => void { followUpListeners.add(f); return () => { followUpListeners.delete(f); }; }
export function emitFollowUp(f: Parameters<FollowUp>[0]): void { for (const l of [...followUpListeners]) { try { l(f); } catch { /* a listener never breaks verification */ } } }
