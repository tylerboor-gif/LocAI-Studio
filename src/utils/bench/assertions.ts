// ── bench/assertions.ts (v6.6.6.1 §4.2) — EVIDENCE COMES FROM ASSERTIONS ────
//
// ⚠️ THE MISTAKE THIS FILE EXISTS TO PREVENT.
// Until v6.6.6.1 a bench case could DECLARE that it produced `production-mount`
// evidence, and the runner attached that label to the result because the
// command exited 0:
//
//     productionRefs: ['production-mount']        // in the case definition
//     ...(c.productionRefs ?? []).map(ref => ({ kind: 'assertion', ref }))
//
// Nothing checked that anything was mounted. "production-mount" meant "somebody
// typed production-mount next to a command that exited 0". A zero exit code is
// not proof of a production path; it is proof that a process ended.
//
// So evidence is now EMITTED BY THE ASSERTION THAT ESTABLISHED IT. A test that
// actually mounts a component and finds the element emits `production-mount`
// with the source reference it checked. A case may still declare what it
// INTENDS to prove, but the manifest records what was actually satisfied, and
// only assertions with `passed: true` count.
//
// THE CHANNEL. Test processes are spawned by `runner.ts` and write assertion
// packets as JSON Lines to the file named by `LOCAI_EVIDENCE_FILE`. JSONL,
// because a test that crashes halfway still leaves every packet it already
// wrote — which is precisely the run where knowing what passed matters most.
// Human-readable stdout is untouched, so no existing suite's output changes.

import type { PlanEvidenceKind } from './planClaims';
import { BEHAVIORAL_EVIDENCE_KINDS } from './planClaims';

/** v6.6.6.4 §15.1 — HOW an assertion established its evidence. */
export type EvidenceMechanism = 'static' | 'helper' | 'component' | 'scheduler' | 'wire' | 'artifact' | 'owner';

/** The environment variable a spawned suite writes its packets to. */
export const EVIDENCE_FILE_ENV = 'LOCAI_EVIDENCE_FILE';

export interface AssertionPacket {
  /** The §30 plan claim this assertion speaks to. Unmapped assertions are legal
   *  and simply prove nothing about the release contract. */
  claimId?: string;
  /** Stable identifier for the assertion itself, e.g. `audio.production.mount`. */
  id: string;
  passed: boolean;
  /** What this assertion ESTABLISHED, when it passed. Absent = proves nothing. */
  evidenceKind?: PlanEvidenceKind;
  /** The production file/symbol the assertion actually exercised. */
  sourceRef?: string;
  detail?: string;
  /** v6.6.6.4 §15.1 — how the check ran. `static` can never carry a behavioural kind. */
  mechanism?: EvidenceMechanism;
  /** v6.6.6.4 §15.1 — the kind the test ASKED for, when the harness downgraded it. */
  requestedKind?: PlanEvidenceKind;
}

/** Fields a runner adds; tests never write these. */
export interface RecordedAssertion extends AssertionPacket {
  /** The bench case whose command emitted the packet. */
  caseId?: string;
}

const KINDS = new Set<string>(['production-mount', 'production-callsite', 'production-behavior', 'wire-request', 'artifact', 'source-static', 'helper-unit']);
const MECHANISMS = new Set<string>(['static', 'helper', 'component', 'scheduler', 'wire', 'artifact', 'owner']);

/**
 * v6.6.6.4 §15.1 — THE KIND IS EARNED BY THE MECHANISM.
 * Defence in depth for any emitter that is not `tests/support/evidence.ts`: a
 * packet that says it was produced by static inspection (or by a bare helper
 * call) cannot carry a behavioural kind, whatever label it typed. It is kept —
 * the static fact is still true — but re-labelled to what it actually proves.
 */
export function earnedKind(kind: PlanEvidenceKind | undefined, mechanism: EvidenceMechanism | undefined): PlanEvidenceKind | undefined {
  if (!kind) return kind;
  if (mechanism === 'static' && BEHAVIORAL_EVIDENCE_KINDS.has(kind)) return 'source-static';
  if (mechanism === 'helper' && BEHAVIORAL_EVIDENCE_KINDS.has(kind)) return 'helper-unit';
  return kind;
}

export function encodeAssertion(packet: AssertionPacket): string {
  return JSON.stringify(packet);
}

/**
 * Parse one JSONL evidence file. Malformed lines are REPORTED, not skipped: a
 * silently dropped packet is a silently lost claim, and this file exists to end
 * exactly that class of bug.
 */
export function decodeAssertions(text: string): { assertions: AssertionPacket[]; problems: string[] } {
  const assertions: AssertionPacket[] = [];
  const problems: string[] = [];
  text.split(/\r?\n/).forEach((line, i) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let raw: unknown;
    try { raw = JSON.parse(trimmed); } catch {
      problems.push(`evidence line ${i + 1} is not valid JSON and was not counted.`);
      return;
    }
    const p = raw as Partial<AssertionPacket>;
    if (typeof p?.id !== 'string' || !p.id) {
      problems.push(`evidence line ${i + 1} has no assertion id.`);
      return;
    }
    if (typeof p.passed !== 'boolean') {
      problems.push(`assertion \`${p.id}\` did not record whether it passed.`);
      return;
    }
    if (p.evidenceKind !== undefined && !KINDS.has(p.evidenceKind)) {
      problems.push(`assertion \`${p.id}\` claims unknown evidence kind \`${p.evidenceKind}\`.`);
      return;
    }
    const mechanism = typeof p.mechanism === 'string' && MECHANISMS.has(p.mechanism) ? p.mechanism as EvidenceMechanism : undefined;
    const earned = earnedKind(p.evidenceKind, mechanism);
    if (earned !== p.evidenceKind) {
      problems.push(`assertion \`${p.id}\` claimed \`${p.evidenceKind}\` through a ${mechanism} check; recorded as \`${earned}\`.`);
    }
    assertions.push({
      id: p.id,
      passed: p.passed,
      claimId: typeof p.claimId === 'string' ? p.claimId : undefined,
      evidenceKind: earned,
      mechanism,
      requestedKind: earned !== p.evidenceKind ? p.evidenceKind : (typeof p.requestedKind === 'string' && KINDS.has(p.requestedKind) ? p.requestedKind as PlanEvidenceKind : undefined),
      sourceRef: typeof p.sourceRef === 'string' ? p.sourceRef : undefined,
      detail: typeof p.detail === 'string' ? p.detail : undefined,
    });
  });
  return { assertions, problems };
}

/**
 * §4.2 — the evidence kinds a set of assertions ACTUALLY established for one
 * claim. Only passed assertions count, and an assertion that named no evidence
 * kind establishes nothing no matter how loudly it passed.
 */
export function evidenceKindsFor(assertions: RecordedAssertion[], claimId: string): PlanEvidenceKind[] {
  const kinds = new Set<PlanEvidenceKind>();
  for (const a of assertions) {
    if (a.claimId !== claimId) continue;
    if (!a.passed) continue;
    if (a.evidenceKind) kinds.add(a.evidenceKind);
  }
  return [...kinds];
}

export function assertionsFor(assertions: RecordedAssertion[], claimId: string): RecordedAssertion[] {
  return assertions.filter(a => a.claimId === claimId);
}
