// ── selfHealLoop.ts — DEMO / TEST FIXTURE ONLY (v6.6.3). The production loop is
// the contained Hub code job (scripts/heal/*, hubCodeJob.ts). This canned patch
// never powers a real ticket batch.
import { newCodeChange, type CodeChangeArtifact } from './codeChange';
import { runContainedChecks, workspaceDiff } from './containedWorkspace';
import { SAMPLE_CHECKS, SAMPLE_FIX, SAMPLE_REPO_BASE, SAMPLE_REPO_ID } from './sampleRepo';
import { markTicketsReview, type Ticket } from './tickets';

export interface SelfHealResult {
  firstPass: { passed: boolean; failed: number };
  repaired: boolean;
  secondPass: { passed: boolean; failed: number };
  artifact: CodeChangeArtifact;
}

export function runSampleSelfHeal(jobId: string, tickets: Ticket[]): SelfHealResult {
  const first = runContainedChecks(SAMPLE_REPO_BASE, SAMPLE_CHECKS);
  const firstFailed = first.filter(c => !c.passed).length;
  const after = { ...SAMPLE_FIX };
  const second = runContainedChecks(after, SAMPLE_CHECKS);
  const secondFailed = second.filter(c => !c.passed).length;
  const diff = workspaceDiff(SAMPLE_REPO_BASE, after);
  const artifact = newCodeChange({
    title: 'sample-todo candidate',
    jobId,
    workspaceId: SAMPLE_REPO_ID,
    ticketIds: tickets.map(t => t.id),
    taskIds: [],
    sourceIdentity: SAMPLE_REPO_ID,
    baseRevision: 'broken-fixture',
    files: Object.keys(after),
    diff,
    checks: second,
    verifier: secondFailed ? 'failed' : 'passed',
    spendUsd: 0,
    spendQuality: 'Unknown',
    // v6.6.3 — a fixture never accepts itself; the owner decides.
    state: secondFailed ? 'failed' : 'passed',
    revision: firstFailed ? 2 : 1,
  });
  if (!secondFailed) {
    // Machine checks passing → review, never resolved/closed (§33).
    markTicketsReview(tickets.map(t => t.id), artifact.id);
  }
  return {
    firstPass: { passed: firstFailed === 0, failed: firstFailed },
    repaired: firstFailed > 0,
    secondPass: { passed: secondFailed === 0, failed: secondFailed },
    artifact,
  };
}
