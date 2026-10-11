import type { BenchVerdict } from './verdicts';
import type { PlanEvidenceKind, PlanResolution } from './planClaims';
export interface BenchInput {
  baselineVersion: string;
  candidateVersion: string;
  baselineHash?: string;
  candidateHash?: string;
  buildPlan?: string;
  buildPlanHash?: string;
  profile: string;
  workspace?: string;
  startedAt?: number;
}
export interface BenchLane { id: string; label: string; description?: string; }
export interface BenchProfile { id: string; label: string; lanes: string[]; cases: string[]; }
/**
 * v6.6.6.1 §4.2 — `intendsClaims` is a DECLARATION OF INTENT used to tell the
 * owner which release claims a lane is meant to touch. It grants nothing. What
 * a case proved comes from the assertions it emitted, never from this list.
 */
export interface BenchCase { id: string; profile: string; title: string; command?: string[]; intendsClaims?: string[]; /** v6.6.6.6 — the permanent suite this case runs. */ suiteId?: string; suiteDir?: string; }
/**
 * v6.6.6.1 §4.2 — an assertion that RAN. `evidenceKind` is what passing
 * established; it is absent when the assertion failed or established nothing.
 */
export interface BenchAssertion {
  id: string;
  passed: boolean;
  claimId?: string;
  evidenceKind?: PlanEvidenceKind;
  sourceRef?: string;
  detail?: string;
  caseId?: string;
}
export interface BenchEvidence {
  kind: 'command' | 'source' | 'request' | 'response' | 'hash' | 'diff' | 'assertion' | 'artifact' | 'owner-smoke';
  ref: string;
  detail?: string;
}
export interface BenchResult {
  caseId: string;
  verdict: BenchVerdict;
  assertions: BenchAssertion[];
  evidence: BenchEvidence[];
  exitCode?: number;
  durationMs?: number;
  stdout?: string;
  stderr?: string;
  blocker?: string;
  /** Malformed evidence packets. Reported, never silently dropped. */
  evidenceProblems?: string[];
}
export interface BenchRun {
  id: string;
  input: BenchInput;
  results: BenchResult[];
  finishedAt?: number;
}
export interface QualificationClaim {
  id: string;
  title: string;
  verdict: BenchVerdict;
  evidence: BenchEvidence[];
  /**
   * v6.6.6.1 — the tail of what a FAILING case actually printed. A repair job
   * that receives "exit 1" and no output makes the model rediscover, at cost,
   * what the runner already captured. Recorded only for cases that did not
   * pass, and bounded so an immutable run record stays readable.
   */
  stdoutTail?: string;
  stderrTail?: string;
}
export interface QualificationInputIdentity {
  role: 'baseline' | 'candidate' | 'build-plan' | 'build-plan-addendum';
  /** v6.6.6.8 TB-04 — addendum order (1..). */
  order?: number;
  label: string; bytes: number; sha256: string; source: string; present: boolean;
  isDirectory?: boolean; declaredVersion?: string;
  identityBasis?: 'archive-bytes' | 'tree-fingerprint' | 'absent'; fileCount?: number;
}
export interface QualificationPlanClaim {
  id: string;
  /** v6.6.6.1: the claim's own line in the frozen plan, not a hand-typed section. */
  planLine: number;
  required: boolean;
  verdict: BenchVerdict | 'DEFERRED';
  resolution?: PlanResolution;
  /** Evidence kinds the PLAN demands. */
  requiredEvidence: PlanEvidenceKind[];
  /** Evidence kinds passed assertions actually EMITTED. */
  emittedEvidence: PlanEvidenceKind[];
  /** Assertions that spoke to this claim, passed or not. */
  assertions: BenchAssertion[];
  /** Cases whose commands emitted those assertions. */
  caseIds: string[];
  defermentAuthority?: string;
  /** Why this claim is not settled, when it is not. */
  reasons: string[];
}
export interface QualificationPlanCoverage {
  /** The frozen plan this coverage was graded against. */
  authority: { label: string; sha256: string; claimManifestSha256: string; parserVersion: string; release: string };
  accounted: number; deferred: number; total: number;
  unaccounted: string[]; claims: QualificationPlanClaim[];
  /** §4.3 — integrity failures. Any entry blocks RELEASE. */
  integrity: string[];
}
export interface QualificationManifest {
  runId: string;
  runAddressed: true;
  version: string;
  baseline: string;
  candidate: string;
  buildPlan: string;
  generatedAt: string;
  profile: string;
  qualificationLevel: 'checkpoint' | 'release';
  inputs: QualificationInputIdentity[];
  planCoverage: QualificationPlanCoverage;
  claims: QualificationClaim[];
  tests: { name: string; passed: number; failed: number; blocked?: string };
  typecheck?: 'pass' | 'fail' | 'blocked';
  productionBuild?: 'pass' | 'fail' | 'blocked';
  package?: 'source-candidate' | 'current' | 'blocked';
  deferments: string[];
  ownerSmoke: string[];
  liveCanaries: string[];
  blockers: string[];
}
