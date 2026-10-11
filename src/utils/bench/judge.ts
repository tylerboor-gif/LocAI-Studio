/** Semantic judge seam. No model runs in v6.6.5.3. */
import type { BenchEvidence } from './types';
import type { BenchVerdict } from './verdicts';

export interface JudgeFinding { verdict: Exclude<BenchVerdict, 'PROVEN'>; detail: string; }
export interface BenchJudge {
  judge(evidence: BenchEvidence[], rubric: string): JudgeFinding[];
}

export const noSemanticJudge: BenchJudge = {
  judge() { return []; },
};

/** Deterministic FAIL/CONTRADICTED cannot be promoted to PROVEN by a judge. */
export function mergeJudgeVerdict(machine: BenchVerdict, findings: JudgeFinding[]): BenchVerdict {
  if (machine === 'CONTRADICTED' || machine === 'BLOCKED') return machine;
  const extra = findings.find(f => f.verdict === 'CONTRADICTED');
  return extra ? 'CONTRADICTED' : machine;
}
