// ── bench/planGrading.ts (v6.6.6.1 §4.3/§4.4/§6) — GRADE THE PLAN ──────────
//
// Replaces the hand-maintained `REQUIRED_PLAN_CLAIMS` array as the ACTIVE claim
// authority. Claims come from the frozen build plan; evidence comes from
// assertions that actually executed. Nothing in between is typed by hand, so
// nothing in between can be forgotten.
//
//   frozen plan  ──parse──▶  claims
//   bench run    ──emit───▶  assertions (claimId, evidenceKind, passed)
//                            └──▶ per-claim verdict ──▶ release gate
//
// §4.4 — VERDICT RULES. A required production claim is NOT satisfied by a
// generic SUPPORTED / OWNER_SMOKE / LIVE_CANARY. Those statuses settle only the
// claims whose plan row explicitly permits them (`resolution:`). A claim that
// demands `production-behavior` needs a passed assertion that emitted
// `production-behavior`, and no amount of human sign-off substitutes for it.
//
// `planCoverage.ts` is retained unchanged for HISTORICAL v6.6.6 runs (§A7). It
// is no longer consulted by the v6.6.6.1 qualification path.

import type { BenchVerdict } from './verdicts';
import type { PlanClaim, PlanClaimManifest, PlanEvidenceKind } from './planClaims';
import { verifyParserCompleteness } from './planClaims';
import type { RecordedAssertion } from './assertions';
import { assertionsFor, evidenceKindsFor } from './assertions';
import type { BenchAssertion, QualificationPlanClaim, QualificationPlanCoverage, QualificationInputIdentity } from './types';
import type { FrozenPlanReceipt } from './receipts';

/** Verdicts that ACCOUNT FOR a claim. UNPROVEN and CONTRADICTED deliberately do not. */
const ACCOUNTED: ReadonlyArray<BenchVerdict | 'DEFERRED'> = ['PROVEN', 'OWNER_SMOKE', 'LIVE_CANARY', 'DEFERRED'];

export interface GradeInputs {
  planReceipt: FrozenPlanReceipt;
  manifest: PlanClaimManifest;
  /** The plan Markdown as frozen, for the independent completeness recount. */
  planMarkdown?: string;
  /** v6.6.6.8 TB-04 — a composed build contract: each document's OWN text + manifest, recounted independently. */
  planDocuments?: Array<{ name: string; markdown: string; manifest: PlanClaimManifest }>;
  assertions: RecordedAssertion[];
  /** Cases that actually ran, so a claim can name a nonexistent one and fail. */
  ranCaseIds: string[];
  /** Case declarations, for the §4.3 "claim references nonexistent case" gate. */
  declaredCases?: Array<{ id: string; intendsClaims?: string[] }>;
  /** Cases retained from an older frozen plan. Their process result remains a
   * regression gate, while evidence named for that older plan is not mistaken
   * for a typo in the current plan. */
  retainedCaseIds?: string[];
  inputs: QualificationInputIdentity[];
}

/**
 * Grade one claim. Everything this function can conclude comes from the plan
 * row and the assertions; it has no other inputs and therefore no other way to
 * be talked into a verdict.
 */
function gradeClaim(claim: PlanClaim, assertions: RecordedAssertion[]): QualificationPlanClaim {
  const mine = assertionsFor(assertions, claim.id);
  const emitted = evidenceKindsFor(assertions, claim.id);
  const caseIds = [...new Set(mine.map(a => a.caseId).filter((x): x is string => !!x))];
  const reasons: string[] = [];

  const base = {
    id: claim.id,
    planLine: claim.line,
    required: claim.required,
    resolution: claim.resolution,
    requiredEvidence: claim.evidence,
    emittedEvidence: emitted,
    assertions: mine as BenchAssertion[],
    caseIds,
  };

  if (claim.deferredBy) {
    return { ...base, verdict: 'DEFERRED', defermentAuthority: claim.deferredBy, reasons: [] };
  }

  const failed = mine.filter(a => !a.passed);
  if (failed.length) {
    reasons.push(...failed.map(a => `assertion \`${a.id}\` failed${a.detail ? `: ${a.detail}` : '.'}`));
    return { ...base, verdict: 'CONTRADICTED', reasons };
  }

  const missing = claim.evidence.filter(kind => !emitted.includes(kind));

  /* §4.4 — a plan row may nominate a resolution only a person or a live call can
     settle. That resolution covers the JUDGEMENT; it does not excuse whatever
     deterministic evidence the same row still demands. A claim that says
     `resolution: OWNER_SMOKE` AND `evidence: [production-mount]` must still have
     the mount proven — the owner is judging how it looks, not whether it exists. */
  if (missing.length) {
    reasons.push(
      `the plan requires ${missing.join(', ')} for this claim and no passed assertion emitted ${missing.length === 1 ? 'it' : 'them'}.`,
    );
    if (!mine.length) {
      reasons.push('No assertion anywhere in this run names this claim, so nothing attempted to prove it.');
    }
    /* v6.6.6.4 §15.1/§15.3 — say it plainly when the only thing offered was a
       weak kind. Source text or a helper call is not production behaviour, and
       the release gate refuses promotion on it. */
    const weak = emitted.filter(k => k === 'source-static' || k === 'helper-unit');
    const behaviouralMissing = missing.filter(k => k !== 'source-static' && k !== 'helper-unit');
    if (weak.length && behaviouralMissing.length) {
      reasons.push(`Only ${weak.join(' and ')} evidence was emitted. Static inspection and helper calls cannot satisfy ${behaviouralMissing.join(', ')}.`);
    }
    return { ...base, verdict: claim.resolution && !claim.evidence.length ? (claim.resolution as BenchVerdict) : 'UNPROVEN', reasons };
  }

  if (claim.resolution) {
    /* Deterministic evidence is in. What remains is the part only a person or a
       live provider can settle, so the claim is accounted for and QUEUED. */
    return { ...base, verdict: claim.resolution as BenchVerdict, reasons: [] };
  }

  if (!claim.evidence.length && !mine.length) {
    reasons.push('This claim demands no evidence and no assertion named it, so nothing about it is known.');
    return { ...base, verdict: 'UNPROVEN', reasons };
  }

  return { ...base, verdict: 'PROVEN', reasons: [] };
}

// ── §4.3 — integrity gates ─────────────────────────────────────────────────

/**
 * ⚠️ THESE GATES EXIST BECAUSE A GRADER CAN BE WRONG IN WAYS A LANE CANNOT SEE.
 *
 * A lane proves what it covers. None of these failures is something a lane
 * could notice, because each one is a defect in the measurement apparatus
 * itself: a claim pointing at a case nobody wrote, a parser that read less than
 * the plan contains, a run with no identifiable candidate. Every one of them
 * would otherwise present as a clean green run.
 */
export function integrityProblems(args: GradeInputs, graded: QualificationPlanClaim[]): string[] {
  const problems: string[] = [];

  // ── the plan must exist and be hashed ────────────────────────────────────
  const planInput = args.inputs.find(i => i.role === 'build-plan');
  if (!args.planReceipt?.sha256) {
    problems.push('No frozen build plan receipt: the release claims cannot be traced to a plan file.');
  }
  if (!planInput?.present || !planInput.sha256) {
    problems.push('The build plan input is missing or unhashed. A release cannot be graded against a plan nobody can identify.');
  } else if (args.planReceipt?.sha256 && planInput.sha256 !== args.planReceipt.sha256) {
    problems.push(
      `Plan stale — replan required: the build plan supplied to this run (${planInput.sha256.slice(0, 12)}) `
      + `is not the plan the claims were frozen from (${args.planReceipt.sha256.slice(0, 12)}).`,
    );
  }

  // ── the parser must have read the whole plan ─────────────────────────────
  if (args.planDocuments?.length) {
    for (const d of args.planDocuments) problems.push(...verifyParserCompleteness(d.markdown, d.manifest).map(p => `${d.name}: ${p}`));
  } else if (args.planMarkdown) {
    problems.push(...verifyParserCompleteness(args.planMarkdown, args.manifest));
  } else {
    problems.push('The frozen plan text was not available for the independent claim recount, so parser completeness is unverified.');
  }

  // ── candidate identity ───────────────────────────────────────────────────
  const candidate = args.inputs.find(i => i.role === 'candidate');
  if (!candidate?.present || !candidate.sha256) {
    problems.push('Candidate identity is absent. A qualification run that cannot identify what it qualified has qualified nothing.');
  }

  // ── declared intent must point at claims and cases that exist ────────────
  const planIds = new Set(args.manifest.claims.map(c => c.id));
  const ranCases = new Set(args.ranCaseIds);
  const retainedCases = new Set(args.retainedCaseIds ?? []);
  for (const c of args.declaredCases ?? []) {
    for (const claimId of c.intendsClaims ?? []) {
      if (!planIds.has(claimId) && !retainedCases.has(c.id)) {
        problems.push(`Bench case \`${c.id}\` declares intent for \`${claimId}\`, which is not a claim in the frozen plan.`);
      }
    }
  }
  /* ── THE FULL RELEASE INVARIANT ──────────────────────────────────────────
     A narrower profile is a legitimate and useful thing to run — targeted
     qualification of one lane is how you iterate. It is not a release.
     RELEASE requires that EVERY case capable of proving a required claim
     actually executed. Anything less is a partial run, and a partial run that
     happens to be all-green is still a partial run: "everything I chose to run
     passed" and "the release is done" are different sentences, and only one of
     them may be promoted. This is the same lesson as §21, one level up — there
     it was lanes vs scope, here it is profile vs claim owners. */
  for (const claim of args.manifest.claims) {
    if (claim.deferredBy || !claim.required) continue;
    const owners = (args.declaredCases ?? []).filter(c => c.intendsClaims?.includes(claim.id));
    if (!owners.length) {
      /* Nothing in the bench even claims to address it. The claim will also be
         UNPROVEN below, but this says WHY: it is not that a case failed, it is
         that no case was written. */
      problems.push(
        `Required claim \`${claim.id}\` (plan line ${claim.line}) is declared by no bench case at all. `
        + 'Nothing in this run was capable of proving it.',
      );
      continue;
    }
    const missing = owners.filter(o => !ranCases.has(o.id));
    if (missing.length === owners.length) {
      problems.push(
        `Required claim \`${claim.id}\` is only addressed by case${owners.length === 1 ? '' : 's'} `
        + `${owners.map(o => `\`${o.id}\``).join(', ')}, which did not run in this profile.`,
      );
    } else if (missing.length) {
      problems.push(
        `Partial profile: required claim \`${claim.id}\` is addressed by ${owners.length} cases, but `
        + `${missing.map(o => `\`${o.id}\``).join(', ')} did not run. A run that skipped a claim owner is a `
        + 'checkpoint, not a release.',
      );
    }
  }

  // ── assertions must reference claims that exist ──────────────────────────
  for (const a of args.assertions) {
    if (a.claimId && !planIds.has(a.claimId) && !retainedCases.has(a.caseId ?? '')) {
      problems.push(`Assertion \`${a.id}\` reports evidence for \`${a.claimId}\`, which is not a claim in the frozen plan.`);
    }
  }

  // ── a required claim must have a legitimate resolution path ──────────────
  for (const g of graded) {
    if (!g.required || g.verdict === 'DEFERRED') continue;
    if (!g.requiredEvidence.length && !g.resolution) {
      problems.push(`Required claim \`${g.id}\` (plan line ${g.planLine}) names no evidence kind and no resolution, so it has no legitimate way to be settled.`);
    }
  }

  return [...new Set(problems)];
}

// ── the public grading entry point ─────────────────────────────────────────

export interface PlanGrade {
  coverage: QualificationPlanCoverage;
  /** Claims needing a person, in plan order. */
  ownerSmoke: string[];
  /** Claims needing a live provider call, in plan order. */
  liveCanaries: string[];
  deferments: string[];
  level: 'checkpoint' | 'release';
  reasons: string[];
}

export function gradePlan(args: GradeInputs): PlanGrade {
  const graded = args.manifest.claims.map(claim => gradeClaim(claim, args.assertions));
  const integrity = integrityProblems(args, graded);

  const required = graded.filter(g => g.required);
  const unaccounted = required
    .filter(g => !ACCOUNTED.includes(g.verdict))
    .map(g => `${g.id} (plan line ${g.planLine}) — ${g.reasons[0] ?? 'not accounted for.'}`);

  const coverage: QualificationPlanCoverage = {
    authority: {
      label: args.planReceipt.label,
      sha256: args.planReceipt.sha256,
      claimManifestSha256: args.planReceipt.claimManifestSha256,
      parserVersion: args.planReceipt.parserVersion,
      release: args.planReceipt.release,
    },
    accounted: graded.filter(g => ACCOUNTED.includes(g.verdict) && g.verdict !== 'DEFERRED').length,
    deferred: graded.filter(g => g.verdict === 'DEFERRED').length,
    total: graded.length,
    unaccounted,
    claims: graded,
    integrity,
  };

  const reasons = [
    ...integrity.map(p => `Integrity: ${p}`),
    ...unaccounted.map(u => `Unaccounted required claim: ${u}`),
  ];

  return {
    coverage,
    ownerSmoke: graded.filter(g => g.verdict === 'OWNER_SMOKE').map(g => g.id),
    liveCanaries: graded.filter(g => g.verdict === 'LIVE_CANARY').map(g => g.id),
    deferments: graded.filter(g => g.verdict === 'DEFERRED').map(g => `${g.id} — ${g.defermentAuthority ?? 'plan-authorized deferment'}`),
    level: reasons.length ? 'checkpoint' : 'release',
    reasons,
  };
}

/** Evidence kinds a run emitted at all, for the report's integrity panel. */
export function emittedKinds(assertions: RecordedAssertion[]): PlanEvidenceKind[] {
  return [...new Set(assertions.filter(a => a.passed && a.evidenceKind).map(a => a.evidenceKind!))];
}
