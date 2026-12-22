// v6.6.6.6 Gate L — creative closing-review policy, through the REAL runJob
// closing review (only the reviewer's reply is scripted).
//   · the reviewer receives artifact id + revision, file CONTENT, the verifier
//     contract with results, and the required behaviour;
//   · an additive enhancement on a creative artifact is not a defect;
//   · "the file is missing / I couldn't inspect it" about an EXISTING file
//     never triggers a repair;
//   · a real violation still repairs, and the prior revision stays accessible.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { startVirtualClock } from '../support/virtualClock';
import { ownerAcceptWithReview, ownerRevise, ensureJobsLoaded, setJobs, getJobs, newJob, runJob, approvePlanRevision, isJobBusy, jobArtifactRecords, closingReviewInputs, normalizeEntryPath, BUILT_IN_JOB_PRESETS, type HubJob, type HubTask } from '../../src/utils/hub';
import { putJobFile, listJobFiles } from '../../src/utils/jobFiles';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { loadArtifactSnapshot } from '../../src/utils/artifactSnapshots';
import { RUNTIME_FIXTURE_FILES } from '../../src/data/artifactRuntimeFixture';
import { applyClosingReviewPolicy } from '../../src/utils/closingReviewPolicy';
import { role, scriptedEngine, until } from '../support/fixtures';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
/* Each job waits out the runtime check's 8 s self-test (no page can load here) and the scheduler's 400 ms polls. On the virtual clock
   they keep their length and take no real time (support/virtualClock.ts). */
const realClock = startVirtualClock();
const preset = BUILT_IN_JOB_PRESETS.find(p => p.benchmark === 'tiny-stateful-website')!;
const J = (id: string): HubJob => getJobs().find(j => j.id === id)!;
const review = (outcome: string, defects: unknown[]) => JSON.stringify({ outcome, summary: 's', defects, checks: [] });
const writeSite = (extra = '') => async (tool: (n: string, a: Record<string, unknown>) => Promise<string>) => {
  for (const f of RUNTIME_FIXTURE_FILES) await tool('write_file', { name: f.name, content: f.name === 'app.js' ? f.text + extra : f.text, why: 'site' });
  return 'site written';
};
async function siteJob(reviews: string[], repairExtra = '\n// repaired', expectReviews = 1) {
  const j = newJob(preset.name, '', preset.goal, { ...preset.settings, jobCeilingUsd: 0, maxRepairs: 1, compactAtEnd: false } as never);
  j.presetName = preset.name; j.benchmarkId = preset.benchmark;
  j.roles = [role('lead', 'anthropic', 'claude-sonnet-5', { kind: 'lead', canWrite: false }), role('impl', 'kimi', 'kimi-k3')];
  j.tasks = [{ id: 'build', title: 'Build the site', detail: 'Write index.html, styles.css, app.js.', roleId: 'impl', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, checks: [{ kind: 'interactive-web', entry: 'index.html' }] } as HubTask];
  j.status = 'planned';
  setJobs(prev => [...prev, j]); approvePlanRevision(j.id);
  const eng = scriptedEngine({ reviews, tasks: { 'Build the site': writeSite(), 'Revise artifact': writeSite(repairExtra) } });
  await runJob(eng.deps, j.id);
  await until(() => !isJobBusy(j.id) && J(j.id).status !== 'running', 'settles', 10000);
  /* v6.6.6.9 final recovery A — the Lead review runs only after the OWNER accepts with a final review. */
  assert.equal(eng.calls.filter(c => c.kind === 'review').length, 0, 'no Lead review before the owner decides');
  if (expectReviews > 0) {
    await ownerAcceptWithReview(eng.deps, j.id);
    await until(() => eng.calls.filter(c => c.kind === 'review').length >= expectReviews && !isJobBusy(j.id) && J(j.id).status !== 'running', 'final review settles', 10000);
  }
  return { id: j.id, eng };
}
const reviewPrompt = (eng: ReturnType<typeof scriptedEngine>) => {
  const c = eng.calls.find(x => x.kind === 'review')!; const m = c.args.messages![0].content;
  return typeof m === 'string' ? m : (m as Array<{ text?: string }>).map(p => p.text ?? '').join('\n');
};

await provesAsync({ claim: 'review.receives_evidence', id: 'v6666.l.evidence_packet', evidence: 'production-behavior', sourceRef: 'hub.closingReviewInputs → closingReviewPolicy.closingReviewEvidence → runJob closing review prompt' }, async () => {
  const { id, eng } = await siteJob([review('achieved', [])]);
  const rec = jobArtifactRecords(J(id))[0];
  const p = reviewPrompt(eng);
  assert.match(p, new RegExp(`## ARTIFACT ${rec.id} · revision 1 · entry index\\.html`), 'artifact identity + revision');
  for (const f of RUNTIME_FIXTURE_FILES) {
    assert.ok(p.includes(`--- FILE ${f.name}`), `${f.name} is named`);
    assert.ok(p.includes(f.text.slice(0, 80)), `${f.name} CONTENT reaches the reviewer`);
  }
  assert.match(p, /VERIFIER CONTRACT[\s\S]*Build the site: [^\n]*index\.html ✓[^\n]*app\.js ✓/, 'the verifier contract with its deterministic results');
  const line = p.slice(p.indexOf('- Build the site:')).split('\n')[0];
  assert.equal(line.split('; ').length, new Set(line.split('; ')).size, 'contract results are de-duplicated');
  assert.match(p, /REQUIRED BEHAVIOR[\s\S]*revision pinned/, 'the benchmark\'s required behaviour');
  assert.match(p, /CREATIVE artifact: harmless additive functionality/);
  assert.deepEqual(J(id).closingReview!.reviewedArtifacts, [{ id: rec.id, revision: 1 }]);
});

await provesAsync({ claim: 'review.creative_policy', id: 'v6666.l.additive_not_defect', evidence: 'production-behavior', sourceRef: 'runJob closing review → applyClosingReviewPolicy' }, async () => {
  const { id, eng } = await siteJob([review('needs-repair', [{ text: 'Adds a confetti burst and a keyboard shortcut not in the brief.', class: 'additive-enhancement' }])]);
  const j = J(id);
  assert.equal(j.closingReview!.outcome, 'achieved', 'an additive enhancement does not block completion');
  assert.deepEqual(j.closingReview!.policyAdjusted, { from: 'needs-repair', to: 'achieved' });
  assert.equal(j.closingReview!.notes![0].class, 'additive-enhancement', 'kept as a note, not erased');
  assert.ok(!eng.calls.some(c => c.title?.startsWith('Repair')), 'no repair was run');
  assert.equal(jobArtifactRecords(j)[0].revision, 1, 'the more interesting revision 1 stands');
  assert.equal(j.status, 'done');
});

await provesAsync({ claim: 'review.creative_policy', id: 'v6666.l.uninspected_existing', evidence: 'production-behavior', sourceRef: 'applyClosingReviewPolicy uninspected-existing' }, async () => {
  const { id, eng } = await siteJob([review('needs-repair', ['index.html was not provided, so I could not verify the counter.'])]);
  const j = J(id);
  assert.equal(j.closingReview!.outcome, 'achieved', 'a claim that an EXISTING file is missing never triggers a repair');
  assert.equal(j.closingReview!.notes![0].class, 'uninspected-existing');
  assert.ok(!eng.calls.some(c => c.title?.startsWith('Repair')));
});

await provesAsync({ claim: 'review.creative_policy', id: 'v6666.l.r1_repair_same_artifact_r2', evidence: 'production-behavior', sourceRef: 'queueClosingReviewRepair repairsArtifactId → finalizeStandaloneInteractiveArtifact lineage → artifactSnapshots' }, async () => {
  /* v6.6.6.9 final recovery A — revisions come from the OWNER's Revise (neutral), not a pre-owner review. */
  const { id, eng } = await siteJob([review('achieved', [])], '\n// repaired', 0);
  assert.ok(ownerRevise(id, 'State is written to localStorage instead of the LocAI bridge.'), 'Revise queues a revision');
  assert.equal(J(id).objectiveDisposition, 'revision-requested');
  await runJob(eng.deps, id);
  await until(() => !isJobBusy(id) && J(id).status !== 'running' && !!J(id).finalReview, 'the revision settles back to owner review', 10000);
  const accepted = await ownerAcceptWithReview(eng.deps, id);
  assert.deepEqual(accepted, { ok: true, reasons: [] }, 'r2 was deterministically verified, so the owner can accept it');
  await until(() => eng.calls.filter(c => c.kind === 'review').length >= 1 && !isJobBusy(id) && J(id).status !== 'running', 'final review settles', 10000);
  const j = J(id);
  const repair = j.tasks.find(t => t.repairOrigin === 'owner-revision')!;
  assert.ok(repair, 'the owner revision is a real repair task');
  const recs = jobArtifactRecords(j);
  assert.equal(recs.length, 1, 'ONE artifact: the repair revised it rather than minting a second');
  const rec = recs[0];
  assert.equal(repair.repairsArtifactId, rec.id, 'EXPLICIT repair lineage names the reviewed artifact');
  assert.equal(rec.revision, 2, 'r1 → repair → r2 of the SAME artifact');
  const r1 = await loadArtifactSnapshot(rec.id, 1), r2 = await loadArtifactSnapshot(rec.id, 2);
  assert.ok(r1 && r2, 'both revisions are pinned');
  assert.ok(!r1!.some(f => f.text.includes('// repaired')), 'r1 bytes are untouched by the repair (independently accessible)');
  assert.ok(r2!.some(f => f.name === 'app.js' && f.text.includes('// repaired')), 'r2 holds the repaired bytes');
  const reviewPrompts = eng.calls.filter(c => c.kind === 'review').map(c => { const m = c.args.messages![0].content; return typeof m === 'string' ? m : (m as Array<{ text?: string }>).map(x => x.text ?? '').join('\n'); });
  assert.equal(reviewPrompts.length, 1, 'exactly ONE explicit Lead review, after acceptance');
  assert.match(reviewPrompts[0], new RegExp(`## ARTIFACT ${rec.id} · revision 2 `), 'the final review inspects the accepted r2');
  assert.ok(reviewPrompts[0].includes('// repaired'), 'the final review sees r2\'s bytes');
  assert.deepEqual(J(id).closingReview!.reviewedArtifacts, [{ id: rec.id, revision: 2 }]);
});

await provesAsync({ claim: 'review.receives_evidence', id: 'v6666.l.immutable_revision_bytes', evidence: 'production-behavior', sourceRef: 'hub.closingReviewInputs ← loadArtifactSnapshot (never the live workspace)' }, async () => {
  const { id } = await siteJob([review('achieved', [])]);
  const rec = jobArtifactRecords(J(id))[0];
  // The workspace DRIFTS after revision 1 was pinned (e.g. a later edit, a crash mid-write).
  await putJobFile(id, { name: 'app.js', text: '/* DRIFTED WORKSPACE BYTES */', role: 'output' } as never);
  assert.ok((await listJobFiles(id)).some(f => f.text.includes('DRIFTED')), 'the workspace really changed');
  const inputs = await closingReviewInputs(J(id));
  assert.ok(!inputs.packet.includes('DRIFTED'), 'the reviewer never sees drifted workspace bytes');
  const pinned = (await loadArtifactSnapshot(rec.id, 1))!.find(f => f.name === 'app.js')!.text;
  assert.ok(inputs.packet.includes(pinned.slice(0, 80)), 'it sees the immutable r1 bytes');
  assert.match(inputs.packet, /revision 1 · entry index\.html · immutable revision bytes/);
});

proves({ claim: 'review.creative_policy', id: 'v6666.l.entry_path_identity', evidence: 'production-behavior', sourceRef: 'hub.normalizeEntryPath (fallback identity is the normalized PATH, not the basename)' }, () => {
  for (const v of ['index.html', './index.html', '/index.html', './/index.html']) assert.equal(normalizeEntryPath(v), 'index.html', v);
  assert.equal(normalizeEntryPath('site\\index.html'), 'site/index.html');
  assert.equal(normalizeEntryPath('site//pages///index.html'), 'site/pages/index.html');
  assert.notEqual(normalizeEntryPath('a/index.html'), normalizeEntryPath('b/index.html'), 'same basename, different entry → different artifacts');
});

proves({ claim: 'review.creative_policy', id: 'v6666.l.policy_never_overrides_failed_checks', evidence: 'production-behavior', sourceRef: 'closingReviewPolicy.applyClosingReviewPolicy' }, () => {
  const add = [{ text: 'extra animation', class: 'additive-enhancement' as const }];
  assert.equal(applyClosingReviewPolicy({ outcome: 'needs-repair', defects: add }, { existingFiles: ['index.html'], deterministicPassed: false }).outcome, 'needs-repair', 'failed deterministic checks are never waved through');
  assert.equal(applyClosingReviewPolicy({ outcome: 'needs-repair', defects: [{ text: 'counter does not increment', class: 'broken-behavior' }] }, { existingFiles: ['index.html'], deterministicPassed: true }).outcome, 'needs-repair');
  assert.equal(applyClosingReviewPolicy({ outcome: 'needs-repair', defects: [{ text: 'the html file is missing', class: 'unclassified' }] }, { existingFiles: [], deterministicPassed: true }).outcome, 'needs-repair', 'a genuinely missing file is still a defect');
  assert.equal(applyClosingReviewPolicy({ outcome: 'blocked', defects: add }, { existingFiles: ['a'], deterministicPassed: true }).outcome, 'blocked', 'blocked is never rewritten');
});

realClock();
finishEvidenceSuite('v6.6.6.6 Gate L — creative closing-review policy');
