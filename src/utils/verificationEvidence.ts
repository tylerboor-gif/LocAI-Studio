/**
 * v6.8.3.1 C-02 — verification EVIDENCE categories, derived without rewriting history.
 *
 *   PASS        the check ran and passed
 *   FAIL        the check ran and the output failed it
 *   UNVERIFIED  the check could not reach a verdict (unsupported runtime/browser behavior, timeout, unavailable)
 *   INVALID     the check itself is invalid (only when a producer records it explicitly)
 *   NOT RUN     no check executed (none recorded, skipped, or cancelled before running)
 *
 * Stored check records are never mutated. Legacy records are categorized only from facts they contain; a task's
 * completion is NEVER evidence of a passing verification.
 */
export type VerificationEvidence = 'PASS' | 'FAIL' | 'UNVERIFIED' | 'INVALID' | 'NOT RUN';
export interface EvidenceVerdict { category: VerificationEvidence; reason: string; legacy: boolean }

interface CheckLike { passed: boolean; detail?: string; inconclusive?: 'cancelled' | 'timeout' | 'unavailable'; evidence?: VerificationEvidence; evidenceReason?: string }
interface TaskLike { status?: string; verification?: 'passed' | 'failed' | 'skipped'; checkResults?: CheckLike[] }

const UNSUPPORTED = /\b(unsupported|not supported|cannot be verified|unverifiable|UNVERIFIED)\b/i;

export function checkEvidence(c: CheckLike): EvidenceVerdict {
  if (c.evidence) return { category: c.evidence, reason: c.evidenceReason ?? c.detail ?? c.evidence, legacy: false };
  if (c.inconclusive === 'cancelled') return { category: 'NOT RUN', reason: 'Cancelled before the check produced a verdict', legacy: true };
  if (c.inconclusive) return { category: 'UNVERIFIED', reason: `No verdict: ${c.inconclusive}`, legacy: true };
  if (c.passed) return { category: 'PASS', reason: c.detail ?? 'Passed', legacy: true };
  if (UNSUPPORTED.test(c.detail ?? '')) return { category: 'UNVERIFIED', reason: `Legacy record classified from its own detail (an unsupported check is not a failure): ${c.detail}`, legacy: true };
  return { category: 'FAIL', reason: c.detail ?? 'Failed', legacy: true };
}

const RANK: VerificationEvidence[] = ['FAIL', 'INVALID', 'UNVERIFIED', 'NOT RUN', 'PASS'];
export function taskEvidence(t: TaskLike): EvidenceVerdict {
  const checks = t.checkResults ?? [];
  if (!checks.length) {
    if (t.verification === 'passed') return { category: 'PASS', reason: 'Recorded verification verdict (no per-check detail retained)', legacy: true };
    if (t.verification === 'failed') return { category: 'FAIL', reason: 'Recorded verification verdict (no per-check detail retained)', legacy: true };
    return { category: 'NOT RUN', reason: t.verification === 'skipped' ? 'Verification was skipped' : 'No verification ran — task completion is not evidence', legacy: true };
  }
  const verdicts = checks.map(checkEvidence);
  const worst = RANK.find((r) => verdicts.some((v) => v.category === r))!;
  const n = (k: VerificationEvidence) => verdicts.filter((v) => v.category === k).length;
  return { category: worst === 'NOT RUN' && n('PASS') ? 'UNVERIFIED' : worst,
    reason: `${n('PASS')} pass · ${n('FAIL')} fail · ${n('UNVERIFIED')} unverified · ${n('INVALID')} invalid · ${n('NOT RUN')} not run`, legacy: verdicts.every((v) => v.legacy) };
}
