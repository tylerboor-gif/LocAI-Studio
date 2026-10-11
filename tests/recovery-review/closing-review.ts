// v6.6.6.4 Gate G — closing review is its own authority, never owner Stop.
// Through the REAL scheduler: runJob → closing review → bounded repair → rerun.
import { scriptedEngine, role, until } from '../support/fixtures';
import { strict as assert } from 'node:assert';
import {
  ensureJobsLoaded, setJobs, getJobs, newJob, runJob, approvePlanRevision, deriveJobPhase, planFingerprint,
  overrideClosingReview, stopJobByOwner, isJobBusy, type HubJob, type HubTask,
} from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { requestScopedRepair } from '../../src/utils/hubRepair';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
const NEEDS = JSON.stringify({ outcome: 'needs-repair', summary: 'Tuning line missing.', defects: ['No tuning line in notes.md'], checks: ['notes.md states the tuning'] });
const BLOCKED = JSON.stringify({ outcome: 'blocked', summary: 'Cannot judge.', defects: ['Source clip unreadable'], checks: [] });
const ACHIEVED = JSON.stringify({ outcome: 'achieved', summary: 'Done.', defects: [], checks: ['notes.md states the tuning'] });
const J = (id: string) => getJobs().find(j => j.id === id)!;
const task = (id: string): HubTask => ({ id, title: id, detail: 'Write notes.md', roleId: 'writer', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0 });
function reviewedJob(name: string, maxRepairs: number): HubJob {
  const j = newJob(name, '', 'Write notes.md with the tuning.', { output: 'job', maxParallel: 1, jobCeilingUsd: 0, reviewPolicy: 'off', reviewGate: false, compactAtEnd: false, maxRepairs } as never);
  j.roles = [role('lead', 'anthropic', 'claude-sonnet-5', { kind: 'lead', canWrite: false }), role('writer', 'kimi', 'kimi-k3')];
  j.tasks = [task('Write notes')];
  setJobs(prev => [...prev, j]);
  approvePlanRevision(j.id);
  return J(j.id);
}
const writeNotes = async (tool: (n: string, a: Record<string, unknown>) => Promise<string>) => { await tool('write_file', { name: 'notes.md', content: 'Tuning: standard\nPhrase one.', why: 't' }); return 'wrote notes.md'; };

await provesAsync({ claim: 'hub.closing_review_lifecycle', id: 'v6664.g.repair_loop', evidence: 'production-behavior', sourceRef: 'src/utils/hub.ts runJob → queueClosingReviewRepair → rerun' }, async () => {
  const job = reviewedJob('Repair loop', 1);
  const eng = scriptedEngine({ reviews: [NEEDS, ACHIEVED], tasks: { 'Write notes': writeNotes, 'Repair: closing review': writeNotes } });
  await runJob(eng.deps, job.id);
  const mid = J(job.id);
  const repair = mid.tasks.find(t => t.repairOfClosingReview);
  assert.ok(repair, 'a bounded repair was queued from the review');
  assert.match(repair!.detail, /No tuning line in notes\.md/, 'the repair carries the defects');
  assert.equal(repair!.roleId, 'writer');
  assert.equal(mid.ownerStoppedAt, undefined, 'a review is never owner Stop');
  assert.notEqual(deriveJobPhase(mid), 'stopped');
  assert.equal(planFingerprint(mid), mid.approvedPlanFingerprint, 'repair under consent keeps the approval');
  assert.ok(!mid.planStale);
  // The rerun is scheduled after the controller is released; wait for it to finish.
  await until(() => !isJobBusy(job.id) && eng.calls.filter(c => c.kind === 'review').length === 2 && J(job.id).status !== 'running', 'second review');
  const end = J(job.id);
  assert.equal(end.closingReview?.outcome, 'achieved', 'the Lead reviewed again after the repair');
  assert.equal(deriveJobPhase(end), 'complete');
  assert.equal(end.status, 'done');
});

await provesAsync({ claim: 'hub.closing_review_lifecycle', id: 'v6664.g.review_required_not_stopped', evidence: 'production-behavior', sourceRef: 'src/utils/hub.ts runJob closing review + deriveJobPhase' }, async () => {
  const job = reviewedJob('Out of repairs', 0);
  await runJob(scriptedEngine({ reviews: [NEEDS], tasks: { 'Write notes': writeNotes } }).deps, job.id);
  const j = J(job.id);
  assert.equal(deriveJobPhase(j), 'review-required');
  assert.equal(j.ownerStoppedAt, undefined);
  assert.equal(j.finishedAt, undefined, 'not complete');
  assert.ok(!j.tasks.some(t => t.repairOfClosingReview), 'no repair beyond the allowance');
  assert.ok(j.events?.some(e => e.type === 'job.review-required'));
});

await provesAsync({ claim: 'hub.closing_review_lifecycle', id: 'v6664.g.blocked_review', evidence: 'production-behavior', sourceRef: 'src/utils/hub.ts runJob closing review blocked' }, async () => {
  const job = reviewedJob('Blocked review', 2);
  await runJob(scriptedEngine({ reviews: [BLOCKED], tasks: { 'Write notes': writeNotes } }).deps, job.id);
  const j = J(job.id);
  assert.equal(deriveJobPhase(j), 'review-required');
  assert.ok(!j.tasks.some(t => t.repairOfClosingReview), 'blocked is a decision for the owner, not an auto-repair');
});

await provesAsync({ claim: 'hub.closing_review_lifecycle', id: 'v6664.g.owner_override', evidence: 'production-behavior', sourceRef: 'src/utils/hub.ts overrideClosingReview → settleJobCompletion' }, async () => {
  const job = reviewedJob('Override', 0);
  await runJob(scriptedEngine({ reviews: [NEEDS], tasks: { 'Write notes': writeNotes } }).deps, job.id);
  assert.equal(overrideClosingReview(job.id, '').ok, false, 'an override needs a recorded reason');
  const r = overrideClosingReview(job.id, 'Tuning is obvious from the clip; accepted.');
  assert.equal(r.ok, true, r.reason);
  const j = J(job.id);
  assert.equal(j.closingReview?.outcome, 'needs-repair', 'the review itself is never rewritten');
  assert.match(j.closingReviewOverride!.reason, /accepted/);
  assert.deepEqual(j.closingReviewOverride!.defects, ['No tuning line in notes.md']);
  assert.equal(deriveJobPhase(j), 'complete');
});

await provesAsync({ claim: 'hub.closing_review_lifecycle', id: 'v6664.g.owner_stop_distinct', evidence: 'production-behavior', sourceRef: 'src/utils/hub.ts stopJobByOwner vs closing review' }, async () => {
  const job = reviewedJob('Stop after review', 0);
  await runJob(scriptedEngine({ reviews: [NEEDS], tasks: { 'Write notes': writeNotes } }).deps, job.id);
  assert.equal(deriveJobPhase(J(job.id)), 'review-required');
  assert.equal(stopJobByOwner(job.id).ok, true);
  assert.equal(deriveJobPhase(J(job.id)), 'stopped', 'only an owner action yields Stopped');
});

proves({ claim: 'hub.closing_review_lifecycle', id: 'v6664.g.scoped_repair_keeps_approval', evidence: 'production-behavior', sourceRef: 'src/utils/hubRepair.ts requestScopedRepair → admitRepairUnderConsent' }, () => {
  const j = newJob('Scoped', '', 'x', { output: 'job', maxRepairs: 2 } as never);
  const t = task('Failing'); t.status = 'review'; t.verification = 'failed'; t.producedFiles = ['a.md'];
  j.roles = [role('writer', 'kimi', 'kimi-k3')]; j.tasks = [t];
  setJobs(prev => [...prev, j]); approvePlanRevision(j.id);
  assert.ok(requestScopedRepair(j.id, t.id));
  const after = J(j.id);
  assert.equal(after.tasks.length, 2);
  assert.equal(planFingerprint(after), after.approvedPlanFingerprint, 'the next Run will not call this plan stale');
});

finishEvidenceSuite('v6.6.6.4 Gate G — closing review lifecycle');
