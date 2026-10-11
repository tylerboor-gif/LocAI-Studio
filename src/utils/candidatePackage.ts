// ── candidatePackage.ts (v6.6.6.1 §11/§12) — THE PRODUCT IS THE PACKAGE ─────
//
// "Intermediate files are ingredients; candidate package is the product."
//
// A Build From Plan job used to reach `done` the moment its coding tasks
// settled. That is the Behold lesson applied to LocAI itself: the tasks are
// finished and the release does not exist. Nothing had been qualified, nothing
// had been versioned, nothing could be handed to the next Test Bench run.
//
// So a Build From Plan job has a boundary the ordinary job does not:
//
//   tasks settle  →  IMPLEMENTED   (not Complete)
//   deterministic checks + required Bench lanes  →  QUALIFIED red | green
//   red   →  Send to Hub for Fix (exists; carries the evidence)   →  still incomplete
//   green →  candidate package written  →  COMPLETE, and nominable as Baseline Candidate
//
// Every state transition is explicit, every one is an owner action or a
// deterministic check, and no paid canary runs on its own (§12).
//
// Browser-safe: types and pure predicates only. The bytes are written by the
// launcher through the EXISTING heal workspace export (`exportZip`), never a
// second packager.

import type { BuildInputReceipt, FrozenPlanReceipt } from './bench/receipts';

export type BuildFromPlanStage =
  | 'implementing'     // tasks still running
  | 'implemented'      // §12.1 — required implementation tasks settled
  | 'qualifying'       // §12.2–12.3 — deterministic checks + Bench lanes running
  | 'qualified-red'    // §12 — deterministic qualification failed; Send to Hub for Fix
  | 'qualified-green'  // §12 — gate passed; may be packaged
  | 'packaged';        // §11 — candidate package exists; the job is Complete

export interface CandidatePackageRecord {
  id: string;
  createdAt: number;
  /** §11 — candidate ZIP, produced by the existing heal export. */
  zip: { name: string; path: string; sha256: string; bytes: number; entries: number; includesDist: boolean };
  /** §11 — package/version truth as read from the candidate's own package.json. */
  version: string;
  /** §11 — docs / release notes present in the candidate, by path. */
  docs: { changelog?: string; releaseNotes?: string; buildState?: string };
  /** §11 — the Build Input Receipt this candidate was built against. */
  buildInputReceipt: BuildInputReceipt;
  /** §11 — the parsed claim manifest (id + SHA), from the frozen plan. */
  claimManifest: { sha256: string; release: string; parserVersion: string; claims: number };
  /** §11 — the final Test Bench run and its summary. Same run, same counts (§22). */
  qualification: { runId: string; level: 'checkpoint' | 'release'; gate: 'PASS' | 'FAIL'; accounted: number; total: number; unaccounted: number };
  /** §11 — diff / code-change artifact: what changed against the base snapshot. */
  diff: { files: number; added: number; deleted: number; edited: number; changeArtifactId?: string };
  /** The sidecar manifest written beside the ZIP, and its hash. */
  manifestPath: string;
  manifestSha256: string;
}

/** §11 — the bundle contents, exhaustively, so a partial package cannot pass as one. */
export const CANDIDATE_PACKAGE_CONTENTS = [
  'corrected source',
  'current docs',
  'release notes',
  'package/version truth',
  'Build Input Receipt',
  'parsed claim manifest',
  'final Test Bench run ID',
  'qualification summary',
  'diff/code-change artifact',
  'candidate ZIP',
] as const;

/**
 * §11 — is this record a complete candidate package?
 *
 * Returns the missing items, by name. A package is the product boundary only
 * when nothing is missing; a ZIP alone is an ingredient.
 */
export function candidatePackageGaps(p: Partial<CandidatePackageRecord> | undefined): string[] {
  if (!p) return [...CANDIDATE_PACKAGE_CONTENTS];
  const gaps: string[] = [];
  if (!p.zip?.sha256 || !p.zip.entries) gaps.push('candidate ZIP', 'corrected source');
  if (!p.docs?.changelog && !p.docs?.buildState) gaps.push('current docs');
  if (!p.docs?.releaseNotes) gaps.push('release notes');
  if (!p.version) gaps.push('package/version truth');
  if (!p.buildInputReceipt?.id) gaps.push('Build Input Receipt');
  if (!p.claimManifest?.sha256) gaps.push('parsed claim manifest');
  if (!p.qualification?.runId) gaps.push('final Test Bench run ID');
  if (!p.qualification || typeof p.qualification.accounted !== 'number') gaps.push('qualification summary');
  if (!p.diff) gaps.push('diff/code-change artifact');
  return [...new Set(gaps)];
}

export function isCandidatePackageComplete(p: Partial<CandidatePackageRecord> | undefined): boolean {
  return candidatePackageGaps(p).length === 0;
}

/**
 * §12 — may this Build From Plan job be called Complete?
 *
 * Only when the package exists AND the qualification it records passed. A
 * packaged red run is a candidate for `Send to Hub for Fix`, not a product.
 */
export function buildFromPlanComplete(job: { settings: { buildPlan?: FrozenPlanReceipt }; candidatePackage?: CandidatePackageRecord }): boolean {
  if (!job.settings.buildPlan) return true; // an ordinary job has no package boundary
  const p = job.candidatePackage;
  return !!p && isCandidatePackageComplete(p) && p.qualification.gate === 'PASS' && p.qualification.level === 'release';
}

/** §12 — the reason a Build From Plan job is not Complete, for the board. */
export function buildFromPlanIncompleteReason(stage: BuildFromPlanStage | undefined, pkg: CandidatePackageRecord | undefined): string {
  switch (stage) {
    case 'implemented': return 'Coding tasks settled. The job is not Complete until it is qualified and packaged — run qualification.';
    case 'qualifying': return 'Deterministic checks and the required Test Bench lanes are running.';
    case 'qualified-red': return 'Deterministic qualification failed. Send the evidence to Hub for a fix pass; the job stays incomplete.';
    case 'qualified-green': return 'Qualification passed. Write the candidate package to complete the job.';
    case 'packaged': return pkg ? `Candidate package ${pkg.zip.name} written.` : 'Packaged.';
    default: return 'Implementation is in progress.';
  }
}
