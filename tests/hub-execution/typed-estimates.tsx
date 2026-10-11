// v6.6.6.8 EST-01/02 — the Hub's typed, evidence-backed estimate. A known rate
// with unresolved usage is never "rate unknown"; a job total is never faked.
import '../support/setup';
import { role } from '../support/fixtures';
import { strict as assert } from 'node:assert';
import { ensureJobsLoaded, setJobs, getJobs, newJob, refreshEstimate, observedTaskCostRange, type HubJob, type HubTask } from '../../src/utils/hub';
import { jobEstShort, taskEstShort } from '../../src/components/HubWorkspace';
import { recordExecution } from '../../src/utils/telemetry';
import { proves, finishEvidenceSuite } from '../support/evidence';

await ensureJobsLoaded(); setJobs([]);
const task = (id: string, roleId: string, over: Partial<HubTask> = {}): HubTask => ({ id, title: id, detail: 'Do the work carefully.', roleId, status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, ...over });
function job(roles: HubJob['roles'], tasks: HubTask[], audio = false): HubJob {
  const j = newJob('Est', '', 'Transcribe and write up.', { output: 'job', jobCeilingUsd: 3 } as never);
  j.roles = [role('lead', 'anthropic', 'claude-sonnet-5', { kind: 'lead', canWrite: false }), ...roles];
  j.tasks = tasks;
  if (audio) j.settings.audioSource = { startSeconds: 0, endSeconds: 40 } as never;
  setJobs(prev => [...prev, j]); refreshEstimate(j.id);
  return getJobs().find(x => x.id === j.id)!;
}

proves({ claim: 'estimate.typed', id: 'v6668.est.audio_partial_not_rate_unknown', evidence: 'production-behavior', sourceRef: 'hub.refreshEstimate → jobEstimateDetail → hubCost.estimateTaskTyped' }, () => {
  const j = job([role('ear', 'gemini', 'gemini-3.8-flash'), role('pen', 'kimi', 'kimi-k3')],
    [task('Listen', 'ear', { requiresAudio: true }), task('Write', 'pen')], true);
  const d = j.estimate.detail!;
  assert.equal(d.kind, 'partial');
  assert.ok(Number.isFinite(j.estimate.job) && j.estimate.job > 0, 'the stored figure is the finite KNOWN subtotal');
  assert.equal(d.incompleteTasks.length, 1); assert.deepEqual(d.incompleteTasks[0].components, ['audio usage']);
  assert.match(d.label, /^Known subtotal \$[\d.]+ · 1 task has unresolved audio usage · Job ceiling \$3\.00$/);
  const listen = j.tasks.find(t => t.id === 'Listen')!;
  assert.equal(listen.estimateKind, 'partial-estimate');
  assert.match(listen.estimateLabel!, /^Est\. known subtotal \$[\d.]+ \+ audio usage unavailable$/);
  assert.match(taskEstShort(listen), /^~≥\$/);
  assert.match(jobEstShort(j), /^est ≥ \$[\d.]+ \(incomplete\)$/);
  for (const text of [d.label, listen.estimateLabel!, jobEstShort(j), taskEstShort(listen)]) assert.doesNotMatch(text, /rate unknown/i, `"${text}" never says rate unknown for a known rate`);
});

proves({ claim: 'estimate.typed', id: 'v6668.est.exact_and_unknown_rate', evidence: 'production-behavior', sourceRef: 'hub.jobEstimateDetail / jobEstimateLabel' }, () => {
  const exact = job([role('pen', 'kimi', 'kimi-k3')], [task('Write', 'pen')]);
  assert.equal(exact.estimate.detail!.kind, 'exact'); assert.match(exact.estimate.detail!.label, /^Est\. \$[\d.]+$/);
  const mixed = job([role('pen', 'kimi', 'kimi-k3'), role('hs', 'kimi', 'kimi-k2.7-code-preview')], [task('Write', 'pen'), task('Fast', 'hs')]);
  const d = mixed.estimate.detail!;
  assert.equal(d.kind, 'partial'); assert.equal(d.unknownRateTasks[0].model, 'kimi-k2.7-code-preview');
  assert.match(d.label, /1 task has no published rate/);
  const fast = mixed.tasks.find(t => t.id === 'Fast')!;
  assert.equal(fast.estimateLabel, 'Published rate unknown', 'ONLY a genuinely missing published rate reads as unknown');
  assert.equal(taskEstShort(fast), 'published rate unknown');
});

proves({ claim: 'estimate.evidence_backed', id: 'v6668.est.empirical_range', evidence: 'production-behavior', sourceRef: 'hub.observedTaskCostRange (≥5 comparable local tasks) → estimateLabel' }, () => {
  for (let i = 0; i < 2; i++) recordExecution({ surface: 'hub', provider: 'kimi', model: 'kimi-k3', usd: 0.05, spendClassification: 'settled', jobId: `old-${i}`, taskClass:'worker',operation:'worker', taskId: `t${i}` } as never);
  assert.equal(observedTaskCostRange('kimi', 'kimi-k3'), null, 'two samples are not authoritative');
  const few = job([role('pen', 'kimi', 'kimi-k3')], [task('Write', 'pen')]);
  assert.doesNotMatch(few.tasks[0].estimateLabel!, /comparable/);
  for (let i = 2; i < 12; i++) recordExecution({ surface: 'hub', provider: 'kimi', model: 'kimi-k3', usd: 0.04 + i * 0.01, spendClassification: 'settled', jobId: `old-${i}`, taskClass:'worker',operation:'worker', taskId: `t${i}` } as never);
  const range = observedTaskCostRange('kimi', 'kimi-k3')!;
  assert.equal(range.samples, 12); assert.ok(range.lowUsd <= range.highUsd);
  const many = job([role('pen', 'kimi', 'kimi-k3')], [task('Write', 'pen')]);
  assert.match(many.tasks[0].estimateLabel!, /^Est\. \$[\d.]+–\$[\d.]+ · local observed history: 12 comparable LocAI tasks \(not a provider quote\) · published rate exact$/, 'the range is labelled as LOCAL observed history, never provider certainty');
  assert.equal(many.estimate.detail!.empiricalTasks, 1);
});

proves({claim:'estimate.evidence_backed',id:'v6823.est.independent_stage_matched_unrounded',evidence:'production-behavior',sourceRef:'observedTaskCostRange'},()=>{
 const stage={taskClass:'worker',operation:'worker'};
 for(let i=0;i<6;i++)recordExecution({surface:'hub',provider:'kimi',model:'fixture-independent-history',usd:0.000123456789,spendClassification:'settled',jobId:'single-job',taskId:`one-${i}`,...stage} as never);
 assert.equal(observedTaskCostRange('kimi','fixture-independent-history',stage),null,'one job cannot calibrate estimates');
 for(let i=0;i<5;i++)recordExecution({surface:'hub',provider:'kimi',model:'fixture-independent-history',usd:0.000123456789,spendClassification:'settled',jobId:`independent-${i}`,taskId:`more-${i}`,...stage} as never);
 const range=observedTaskCostRange('kimi','fixture-independent-history',stage)!;assert.equal(range.lowUsd,0.000123456789);assert.equal(range.highUsd,0.000123456789);
 assert.equal(observedTaskCostRange('kimi','fixture-independent-history',{taskClass:'worker',operation:'artifact-repair'}),null,'repair history is a distinct operation');
});

finishEvidenceSuite('v6.6.6.8 EST-01/02 — typed, evidence-backed Hub estimates');
