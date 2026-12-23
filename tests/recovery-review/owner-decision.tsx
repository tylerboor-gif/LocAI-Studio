// v6.6.6.9 final recovery A — owner decision lifecycle (H1).
//   verified artifact → owner review (NO Lead review) → Accept | Accept + Final Review | Reject | Revise
//   disposition ≠ attribution · platform rejections never touch model competence · Revise is neutral
//   Standalone artifact state projects to the Standalone store · "Needs review" is actionable
import '../support/setup';
import { strict as assert } from 'node:assert';
import { startVirtualClock } from '../support/virtualClock';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import {createRoot} from 'react-dom/client';
import { ensureJobsLoaded, setJobs, getJobs, newJob, runJob, approvePlanRevision, isJobBusy, jobArtifactRecords, deriveJobPhase,
  ownerAccept, ownerAcceptWithReview, ownerReject, ownerRevise, BUILT_IN_JOB_PRESETS, type HubJob, type HubTask } from '../../src/utils/hub';
import { OwnerDecisionPanel } from '../../src/components/HubWorkspace';
import { Select } from '../../src/components/ui';
import { getOutcomes } from '../../src/utils/telemetry';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { setRuntimeSandboxRunner } from '../../src/utils/runtimeContract';
import { RUNTIME_FIXTURE_FILES } from '../../src/data/artifactRuntimeFixture';
import { role, scriptedEngine, until } from '../support/fixtures';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
/* Speed (v6.8.8.5 session 3): this file proves the owner's decision lifecycle, not the artifact's runtime check. The real iframe runner has no
   browser to load in this DOM, so each job waited out its 8 s self-test timeout (11 jobs = 92 s of the 102 s) and then took the verdict below.
   The runner answers with that same verdict at once. (The Node vm sandbox answers differently and fails the check, so it is not used.) */
setRuntimeSandboxRunner(async a => ({ error: `self-test did not finish within ${a.timeoutMs} ms` }));
/* Every job also waits out the scheduler's 400 ms polls. On the virtual clock
   they keep their length and take no real time (support/virtualClock.ts). */
const realClock = startVirtualClock();
const J = (id: string): HubJob => getJobs().find(j => j.id === id)!;
const preset = BUILT_IN_JOB_PRESETS.find(p => p.benchmark === 'tiny-stateful-website')!;
const ACHIEVED = JSON.stringify({ outcome: 'achieved', summary: 'Works.', defects: [], checks: [] });
async function verifiedStandaloneJob(reviews: string[] = [ACHIEVED]) {
  const j = newJob('Site', '', preset.goal, { ...preset.settings, jobCeilingUsd: 0, compactAtEnd: false } as never);
  j.roles = [role('lead', 'anthropic', 'claude-sonnet-5', { kind: 'lead', canWrite: false }), role('impl', 'kimi', 'kimi-k3')];
  j.tasks = [{ id: 'build', title: 'Build the site', detail: 'files', roleId: 'impl', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, checks: [{ kind: 'interactive-web', entry: 'index.html' }] } as HubTask];
  j.status = 'planned'; setJobs(prev => [...prev, j]); approvePlanRevision(j.id);
  const write = (extra = '') => async (tool: (n: string, a: Record<string, unknown>) => Promise<string>) => { for (const f of RUNTIME_FIXTURE_FILES) await tool('write_file', { name: f.name, content: f.name === 'app.js' ? f.text + extra : f.text, why: 'x' }); return 'ok'; };
  const eng = scriptedEngine({ reviews, tasks: { 'Build the site': write(), 'Revise artifact': write('\n// revised') } });
  await runJob(eng.deps, j.id);
  await until(() => !isJobBusy(j.id) && J(j.id).status !== 'running', 'settles', 10000);
  return { id: j.id, eng, reviews: () => eng.calls.filter(c => c.kind === 'review').length };
}

await provesAsync({ claim: 'hub.owner_decision', id: 'recovery.a.waits_for_owner_standalone_state', evidence: 'production-behavior', sourceRef: 'runJob awaitsOwnerDecision + setArtifactState (Standalone store)' }, async () => {
  const { id, reviews } = await verifiedStandaloneJob();
  assert.equal(reviews(), 0, 'NO Lead closing review before the owner decides');
  assert.equal(deriveJobPhase(J(id)), 'needs-review');
  const rec = jobArtifactRecords(J(id))[0];
  assert.equal(rec.verification, 'pass', 'the STANDALONE artifact record reflects the passed verification (A4 — it used to stay pending)');
});

await provesAsync({ claim: ['hub.owner_decision'], id: 'recovery.a.accept_zero_review', evidence: 'production-behavior', sourceRef: 'hub.ownerAccept' }, async () => {
  const { id, reviews } = await verifiedStandaloneJob();
  assert.deepEqual(ownerAccept(id), { ok: true, reasons: [] });
  assert.equal(reviews(), 0, 'Accept closes with ZERO closing-review calls');
  assert.deepEqual([J(id).status, J(id).objectiveDisposition, J(id).closingReviewState, J(id).closingReview], ['done', 'accepted', 'not-run-owner-accepted', undefined], 'truthful not-run state — no fake review');
  assert.equal(deriveJobPhase(J(id)), 'complete');
});

await provesAsync({ claim: ['hub.owner_decision'], id: 'recovery.a.accept_with_one_review', evidence: 'production-behavior', sourceRef: 'hub.ownerAcceptWithReview' }, async () => {
  const { id, eng, reviews } = await verifiedStandaloneJob();
  await ownerAcceptWithReview(eng.deps, id);
  await until(() => !isJobBusy(id) && J(id).status !== 'running', 'review settles', 10000);
  assert.equal(reviews(), 1, 'exactly ONE explicit Lead review, after acceptance');
  assert.deepEqual([J(id).status, J(id).objectiveDisposition, J(id).closingReviewState, J(id).closingReview?.outcome], ['done', 'accepted-with-review', 'settled', 'achieved']);
});

await provesAsync({ claim: ['hub.owner_decision'], id: 'recovery.a.reject_attribution', evidence: 'production-behavior', sourceRef: 'hub.ownerReject (disposition ≠ attribution; only model attribution is a competence signal)' }, async () => {
  const before = getOutcomes().filter(o => o.failureClass === 'owner-rejected').length;
  const a = await verifiedStandaloneJob();
  assert.ok(ownerReject(a.id, 'locai-platform', 'The sandbox blocked the Move button.'));
  assert.deepEqual([J(a.id).status, J(a.id).objectiveDisposition, J(a.id).failureAttribution], ['done', 'rejected', 'locai-platform']);
  assert.equal(getOutcomes().filter(o => o.failureClass === 'owner-rejected').length, before, 'a PLATFORM failure does not lower model rankings');
  assert.equal(a.reviews(), 0);
  const b = await verifiedStandaloneJob();
  assert.ok(ownerReject(b.id, 'model', 'The engine plays illegal moves.'));
  assert.equal(getOutcomes().filter(o => o.failureClass === 'owner-rejected').length, before + 1, 'a MODEL-attributed rejection is a competence signal');
  assert.equal(jobArtifactRecords(J(b.id))[0].acceptance, 'rejected');
});

await provesAsync({ claim: ['hub.owner_decision'], id: 'recovery.a.revise_neutral', evidence: 'production-behavior', sourceRef: 'hub.ownerRevise → queueClosingReviewRepair(owner) → runJob → owner review again' }, async () => {
  const outcomesBefore = getOutcomes().length;
  const { id, eng, reviews } = await verifiedStandaloneJob();
  const spend = J(id).totalUsd; const rec1 = jobArtifactRecords(J(id))[0];
  const outcomesAfterBuild = getOutcomes().length;
  const repair = ownerRevise(id, 'Make the counter persist across reloads.');
  assert.ok(repair && repair.repairsArtifactId === rec1.id, 'Revise reopens a revision of the SAME artifact');
  assert.equal(J(id).objectiveDisposition, 'revision-requested');
  assert.equal(repair.repairOrigin, 'owner-revision'); assert.equal(repair.createdBy, 'you');
  assert.match(repair.detail, /Owner revision request/); assert.doesNotMatch(repair.detail, /The Lead's closing review/);
  assert.equal(J(id).closingReviewRepairs ?? 0, 0);
  assert.equal(J(id).ownerFeedback?.at(-1)?.provenance, 'owner');
  assert.equal(getOutcomes().length, outcomesAfterBuild, 'Revise records no pass/fail outcome (neutral)');
  assert.equal(J(id).totalUsd, spend, 'spend is preserved');
  await runJob(eng.deps, id);
  await until(() => !isJobBusy(id) && J(id).status !== 'running' && !!J(id).finalReview, 'back to owner review', 10000);
  const rec2 = jobArtifactRecords(J(id))[0];
  assert.deepEqual([rec2.id, rec2.revision, rec2.verification], [rec1.id, 2, 'pass'], 'r2 of the same artifact, deterministically verified');
  assert.equal(reviews(), 0, 'still no automatic Lead review after the revision');
  void outcomesBefore;
});

await provesAsync({ claim: ['hub.owner_decision', 'hub.action_reachability.critical'], id: 'recovery.a.needs_review_actionable', evidence: 'production-mount', sourceRef: 'HubWorkspace OwnerDecisionPanel' }, async () => {
  const { id, eng } = await verifiedStandaloneJob();
  let opened = '';
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<OwnerDecisionPanel job={J(id)} engine={eng.deps} onOpenArtifact={x => { opened = x; }} />); });
  const btn = (k: string) => r.root.findAll(n => n.type === 'button' && n.props['data-owner-action'] === k)[0];
  assert.deepEqual(r.root.findAll(n => n.type === 'button' && n.props['data-owner-action']).map(n => n.props['data-owner-action']), ['open', 'accept-menu', 'reject', 'revise'], 'Open artifact · Accept · Accept + Final Review · Reject · Revise');
  await act(async () => { btn('open').props.onClick(); });
  assert.equal(opened, J(id).finalReview!.artifactIds[0], 'routes straight to the artifact');
  await act(async () => btn('accept-menu').props.onClick());
  assert.match(String(btn('accept-review').children.join('')), /~\$/, 'the review cost is shown before dispatch');
  await act(async () => { btn('reject').props.onClick(); });
  assert.equal(r.root.findAll(n => n.type === Select && n.props['data-owner-attribution'] !== undefined).length, 1, 'Reject asks WHAT failed (attribution)');
  r.unmount();
});

await provesAsync({claim:'hub.action_reachability.semantic',id:'hub679.native_owner_decisions',evidence:['production-mount','production-behavior'],sourceRef:'Actual OwnerDecisionPanel native Preview / Accept / Accept+Review / Reject / Revise → canonical lifecycle'},async()=>{
 for(const mode of ['accept','accept-review','reject','revise'] as const){
  const {id,eng}=await verifiedStandaloneJob();let opened='';const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
  await act(async()=>root.render(<OwnerDecisionPanel job={J(id)} engine={eng.deps} onOpenArtifact={artifact=>opened=artifact}/>));
  const click=async(selector:string)=>{const b=host.querySelector(selector) as HTMLButtonElement;assert.ok(b,selector);assert.equal(b.tagName,'BUTTON');assert.equal(b.disabled,false);await act(async()=>b.click());};
  await click('[data-owner-action="open"]');assert.equal(opened,J(id).finalReview!.artifactIds[0]);
  if(mode==='accept'||mode==='accept-review'){await click('[data-owner-action="accept-menu"]');await click('[data-owner-action="'+mode+'"]');await until(()=>!isJobBusy(id)&&J(id).status==='done','actual owner acceptance',10000);assert.equal(J(id).objectiveDisposition,mode==='accept'?'accepted':'accepted-with-review');}
  else{await click('[data-owner-action="'+mode+'"]');const note=host.querySelector('[data-owner-note]')!;const k=Object.keys(note).find(k=>k.startsWith('__reactProps'))!;await act(async()=>(note as any)[k].onChange({target:{value:'Owner requested revision'}}));await click('[data-owner-confirm="'+mode+'"]');assert.equal(J(id).objectiveDisposition,mode==='reject'?'rejected':'revision-requested');if(mode==='revise')assert.ok(J(id).tasks.some(t=>t.repairOrigin==='owner-revision'));}
  await act(async()=>root.unmount());host.remove();
 }
});

setRuntimeSandboxRunner(null);
realClock();
finishEvidenceSuite('v6.6.6.9 final recovery — owner decision lifecycle');
