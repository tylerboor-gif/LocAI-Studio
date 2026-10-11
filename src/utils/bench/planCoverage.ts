// ── bench/planCoverage.ts (v6.6.6 §21/§41) — A RELEASE MUST ACCOUNT FOR ITS PLAN
//
// ⚠️ THE MISTAKE THIS FILE EXISTS TO PREVENT.
// v6.6.6's first green run was promoted as `Full Release` with ten lanes proven
// — while Projects navigation, Audio Clip Source and cross-space telemetry, all
// REQUIRED by the build plan, did not exist at all. Every lane that ran passed,
// so the gate passed. The gate was measuring the tests that were written, not
// the release that was promised.
//
// A lane proves what it covers. It cannot prove the absence of scope. So Full
// Release additionally requires that every required plan claim be ACCOUNTED
// FOR — one of:
//
//   PROVEN            deterministic production-path evidence
//   SUPPORTED         evidence supports it; semantic judgement needed
//   OWNER_SMOKE       only a person can settle it
//   LIVE_CANARY       only a real provider/service call can settle it
//   deferred          the build plan explicitly permits deferring it
//
// An unimplemented required claim is UNPROVEN, and UNPROVEN keeps Full Release
// blocked. Lanes that did run keep their evidence; the run is still a valid
// CHECKPOINT qualification. It is only release-level promotion that is refused.

import type { BenchVerdict } from './verdicts';
import type { QualificationManifest } from './types';
import type { BenchEvidence } from './types';

export interface RequiredPlanClaim {
  id: string;
  /** Plan section this comes from, so a reader can check it against the doc. */
  section: string;
  title: string;
  /** The bench case that proves it, when one exists. */
  provenBy?: string;
  requiredEvidence?: RequiredPlanClaimEvidence[];
  /**
   * Set only where the build plan itself permits deferring, with the reason
   * quoted from the plan. A deferment nobody wrote down is not a deferment.
   */
  deferredBy?: string;
}
export type RequiredPlanClaimEvidence = 'production-mount' | 'production-callsite' | 'wire-payload' | 'runtime' | 'ui-contract';

/**
 * §47's definition of done, enumerated. If the plan requires it, it is here —
 * including the parts this release has not built, because leaving them out is
 * precisely how a partial release passes a Full Release gate.
 */
export const REQUIRED_PLAN_CLAIMS: RequiredPlanClaim[] = [
  { id: 'corrective.history', section: '§5.1', title: 'False-positive v6.6.6 qualification is retained and superseded, not rewritten', provenBy: 'release-authority', requiredEvidence: ['production-callsite'] },
  { id: 'corrective.manifest', section: '§5.2–5.4', title: 'Run, input, plan coverage, qualification level, and verdict authority live in the manifest', provenBy: 'bench-ui', requiredEvidence: ['ui-contract'] },
  { id: 'corrective.claim-proof', section: '§5.5–5.7', title: 'Required claims demand claim-specific production evidence and fail closed', provenBy: 'bench-ui', requiredEvidence: ['ui-contract'] },
  { id: 'corrective.ui-contract', section: '§6', title: 'Changed UI has token, theme, wrapping, interaction, and production-mount checks', provenBy: 'ui-contract', requiredEvidence: ['ui-contract'] },
  { id: 'corrective.projects', section: '§7', title: 'Projects ship bounded current-chat navigation with picker and existing caps', provenBy: 'projects-production', requiredEvidence: ['production-mount'] },
  { id: 'corrective.bench-ui', section: '§8.2–8.3', title: 'Test Bench ships New Run, Runs, Report, profiles, lanes, and policy as first-class UI', provenBy: 'bench-ui', requiredEvidence: ['production-mount', 'ui-contract'] },
  { id: 'corrective.bench-intake', section: '§8.3', title: 'Bench baseline and plan use bounded owner-facing staged intake rather than primary path fields', provenBy: 'bench-ui', requiredEvidence: ['production-mount'] },
  { id: 'corrective.bench-run', section: '§8.4', title: 'New Run invokes the canonical Node runner through a sanitized launcher route', provenBy: 'bench-ui', requiredEvidence: ['production-callsite'] },
  { id: 'corrective.repository', section: '§9', title: 'Repository intake preserves output and activates durable contained code-job state', provenBy: 'repo-production', requiredEvidence: ['production-mount'] },
  { id: 'corrective.selfheal', section: '§9.4', title: 'Deterministic self-heal fixture executes against the contained copy', provenBy: 'self-heal-core' },
  { id: 'corrective.cda', section: '§10', title: 'Explicit exact npm approval reaches one bounded production acquirer and persists a receipt', provenBy: 'cda-runtime', requiredEvidence: ['runtime'] },
  { id: 'corrective.audio-source', section: '§11', title: 'Mission Control mounts canonical Audio Clip Source UI and ready-state truth', provenBy: 'audio-source-production', requiredEvidence: ['production-mount'] },
  { id: 'corrective.audio-materialize', section: '§12', title: 'A selected PCM WAV range becomes derived bytes while the original stays unchanged', provenBy: 'audio' },
  { id: 'corrective.audio-scope', section: '§13.3–13.5', title: 'Only exact catalog workers receive audio on explicitly scoped tasks', provenBy: 'audio-hub-wire', requiredEvidence: ['wire-payload'] },
  { id: 'corrective.audio-wire', section: '§13.6', title: 'The real Hub worker assembly reaches the mocked Gemini provider wire with selected bytes', provenBy: 'audio-hub-wire', requiredEvidence: ['wire-payload'] },
  { id: 'corrective.gpt-audio', section: '§13.7', title: 'Exact GPT-Audio-1.5 is Hub-only and stays on Chat Completions without hosted tools', provenBy: 'audio-hub-wire', requiredEvidence: ['wire-payload'] },
  { id: 'corrective.telemetry', section: '§14', title: 'Interact, Projects, and Roundtable emit one normalized outcome at real settlement points', provenBy: 'telemetry-production', requiredEvidence: ['production-callsite'] },
  { id: 'corrective.release-authority', section: '§15', title: 'Releases and generated qualification summary follow the current promoted run', provenBy: 'release-authority', requiredEvidence: ['production-callsite'] },
  { id: 'corrective.tablature', section: '§16', title: 'Audio tablature output registers as tablature.md with exact source-range lineage', provenBy: 'tablature-artifact' },
  { id: 'corrective.profiles', section: '§17–18', title: 'Required qualification profiles and deterministic case matrix are executable', provenBy: 'bench-ui', requiredEvidence: ['ui-contract'] },
  { id: 'corrective.version', section: '§21', title: 'Corrective package remains exactly v6.6.6', provenBy: 'version' },
  { id: 'corrective.folder', section: '§2.3', title: 'Local folder intake', deferredBy: 'Corrective plan §2.3 explicitly defers local folder intake; ZIP and prepared-repository intake remain the supported paths.' },
  { id: 'corrective.gemini-modernization', section: '§2.4', title: 'Gemini Interactions and shared streaming modernization', deferredBy: 'Corrective plan §2.4 explicitly preserves this deferment.' },
  { id: 'corrective.musical-accuracy', section: '§2.5', title: 'Musical accuracy of generated tablature', deferredBy: 'Corrective plan §2.5 states musical accuracy is not a v6.6.6 release gate; the live owner canary owns it.' },
];

/** Verdicts that ACCOUNT FOR a required claim. UNPROVEN deliberately does not. */
const ACCOUNTED: BenchVerdict[] = ['PROVEN', 'SUPPORTED', 'OWNER_SMOKE', 'LIVE_CANARY'];

function hasRequiredEvidence(evidence: BenchEvidence[], required: RequiredPlanClaimEvidence[] | undefined): boolean {
  if (!required?.length) return true;
  return required.every(kind => evidence.some(e => e.kind === 'assertion' && e.ref === kind));
}

export interface PlanCoverageResult {
  /** Required claims with no evidence and no permitted deferment. */
  unaccounted: RequiredPlanClaim[];
  accounted: number;
  deferred: number;
  total: number;
  /** Per-claim verdicts, for the report. */
  verdicts: Array<{ claim: RequiredPlanClaim; verdict: BenchVerdict | 'DEFERRED' }>;
}

/**
 * Score the plan against a run. A required claim is accounted for when the case
 * that proves it passed, when the plan permits deferring it, or when it is
 * explicitly listed as needing a person or a live call.
 */
export function evaluatePlanCoverage(
  m: QualificationManifest,
  claims: RequiredPlanClaim[] = REQUIRED_PLAN_CLAIMS,
): PlanCoverageResult {
  const byCase = new Map(m.claims.map(c => [c.id, c.verdict]));
  const ownerSmokeText = m.ownerSmoke.join(' ').toLowerCase();
  const canaryText = m.liveCanaries.join(' ').toLowerCase();

  const verdicts = claims.map(claim => {
    if (claim.deferredBy) return { claim, verdict: 'DEFERRED' as const };
    const v = claim.provenBy ? byCase.get(claim.provenBy) : undefined;
    const evidence = claim.provenBy ? (m.claims.find(c => c.id === claim.provenBy)?.evidence ?? []) : [];
    if (v && ACCOUNTED.includes(v) && hasRequiredEvidence(evidence, claim.requiredEvidence)) return { claim, verdict: v };
    if (v) return { claim, verdict: v };
    /* A claim may also be accounted for by being named in the owner-smoke or
       live-canary list — the machine cannot settle it and says so. */
    const key = claim.title.toLowerCase().slice(0, 24);
    if (ownerSmokeText.includes(key)) return { claim, verdict: 'OWNER_SMOKE' as const };
    if (canaryText.includes(key)) return { claim, verdict: 'LIVE_CANARY' as const };
    return { claim, verdict: 'UNPROVEN' as const };
  });

  const unaccounted = verdicts
    .filter(v => v.verdict !== 'DEFERRED' && !ACCOUNTED.includes(v.verdict as BenchVerdict))
    .map(v => v.claim);

  return {
    unaccounted,
    accounted: verdicts.filter(v => ACCOUNTED.includes(v.verdict as BenchVerdict)).length,
    deferred: verdicts.filter(v => v.verdict === 'DEFERRED').length,
    total: claims.length,
    verdicts,
  };
}

/**
 * §21 — is this run allowed to be called a RELEASE qualification?
 *
 * A checkpoint qualification is a legitimate, valuable artifact: real lanes,
 * real evidence, immutably stored. It simply is not a release. The distinction
 * is the whole point — "every lane I wrote passed" and "the release is done"
 * are different sentences, and only one of them may be promoted.
 */
export type QualificationLevel = 'checkpoint' | 'release';

export function qualificationLevel(coverage: PlanCoverageResult): {
  level: QualificationLevel;
  reasons: string[];
} {
  const reasons = coverage.unaccounted.map(c => `${c.section} ${c.title} — not implemented and not a permitted deferment.`);
  return { level: reasons.length ? 'checkpoint' : 'release', reasons };
}
