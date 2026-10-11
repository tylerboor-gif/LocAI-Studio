import '../support/setup';
import { strict as assert } from 'node:assert';
import { ensureJobsLoaded, setJobs, getJobs, newJob, returnJobToPlan, deriveJobPhase, closingReviewBlocksCompletion } from '../../src/utils/hub';
import { proves, finishEvidenceSuite } from '../support/evidence';

await ensureJobsLoaded();
proves({ claim: 'review.owner_rejects', id: 'v6667.rv.return_preserves_history', evidence: 'production-behavior', sourceRef: 'hub.returnJobToPlan → patchJob → deriveJobPhase and durable events' }, () => {
  const job = newJob('Review return', '', 'Fix the bug', { output: 'job' } as never);
  job.status = 'stopped';
  job.consentAt = Date.now();
  job.planRevision = 2;
  job.approvedRevision = 2;
  job.approvedPlanFingerprint = 'approved-plan-2';
  job.totalUsd = 0.31;
  job.tasks = [{ id: 'a', title: 'Fix', detail: 'A', status: 'blocked', roleId: 'x', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0.31, note: 'Verifier failed' }] as never;
  job.closingReview = { outcome: 'needs-repair', summary: 'A failed', defects: ['A failed'], checks: ['A'], at: Date.now() };
  job.events = [{ type: 'review.settled', at: Date.now(), reason: 'needs-repair' }];
  setJobs([job]);
  assert.equal(returnJobToPlan(job.id).ok, true);
  const saved = getJobs().find(j => j.id === job.id)!;
  assert.equal(saved.totalUsd, 0.31);
  assert.equal(saved.tasks[0].spendUsd, 0.31);
  assert.equal(saved.tasks[0].note, 'Verifier failed');
  assert.equal(saved.tasks[0].status, 'todo');
  assert.equal(saved.closingReview?.summary, 'A failed');
  assert.ok(saved.closingReviewRejectedAt);
  assert.equal(closingReviewBlocksCompletion(saved), false);
  assert.equal(deriveJobPhase(saved), 'awaiting-approval');
  assert.equal(saved.consentAt, undefined);
  assert.equal(saved.planRevision, 3);
  assert.equal(saved.approvedRevision, undefined);
  assert.equal(saved.approvedPlanFingerprint, undefined);
  assert.ok(saved.events?.some(e => e.type === 'review.rejected-by-owner'));
  assert.ok(saved.events?.some(e => e.type === 'plan.revision-opened'));
  assert.equal(saved.events?.filter(e => e.type === 'plan.saved').length, 0, 'opening an editable revision does not claim it has been saved');
});

finishEvidenceSuite('v6.6.6.7 owner review rejection');
