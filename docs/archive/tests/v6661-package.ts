// ── tests/v6661-package.ts (v6.6.6.1 §11/§12) — THE PACKAGE IS THE PRODUCT ──
//
// Drives the production Hub transitions — `settleJobCompletion`,
// `recordBuildFromPlanQualification`, `completeBuildFromPlan` — on a real job
// in the real store, and proves a Build From Plan job cannot become `done`
// because its tasks settled, only because a passed RELEASE run was packaged.
//
// $0. No launcher, no provider, no network.

import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import 'fake-indexeddb/auto';
import { proves, provesAsync, finishEvidenceSuite } from './support/evidence';
import {
  ensureJobsLoaded, setJobs, getJobs, newJobForProject, patchJob, settleJobCompletion,
  recordBuildFromPlanQualification, completeBuildFromPlan, markBuildFromPlanQualifying,
  type HubJob,
} from '../src/utils/hub';
import { candidatePackageGaps, isCandidatePackageComplete, buildFromPlanComplete, CANDIDATE_PACKAGE_CONTENTS, type CandidatePackageRecord } from '../src/utils/candidatePackage';
import { parseBuildPlanClaims } from '../src/utils/bench/planClaims';
import { freezePlanReceipt, sha256Hex, createBuildInputReceipt } from '../src/utils/bench/receipts';

(globalThis as { window?: unknown }).window ??= globalThis;
await ensureJobsLoaded();

const planMarkdown = readFileSync('docs/LocAI_v6_6_6_1_BOOTSTRAP_CLOSURE_BUILD_PLAN.md', 'utf8');
const frozen = await freezePlanReceipt({ path: 'plan.md', markdownBytes: planMarkdown.length, markdownSha256: await sha256Hex(planMarkdown), manifest: parseBuildPlanClaims(planMarkdown) });
const bir = createBuildInputReceipt({ sourceFingerprint: 'a'.repeat(16), sourceLabel: 'v6.6.6', startingVersion: '6.6.6', planReceipt: frozen, now: 1 });

function seed(): HubJob {
  const job = newJobForProject('BFP', null, 'build it', { buildPlan: frozen, output: 'job' });
  job.buildInputReceipt = bir;
  job.status = 'running';
  job.tasks = [{ id: 't1', title: 'Implement', detail: '', roleId: 'r', status: 'done', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0 }];
  setJobs(() => [job]);
  return job;
}
const current = (id: string) => getJobs().find(j => j.id === id)!;

const fullPackage = (over: Partial<CandidatePackageRecord> = {}): CandidatePackageRecord => ({
  id: 'pkg_1', createdAt: 2,
  zip: { name: 'LocAI-studio_v6_6_6_1_candidate.zip', path: '.locai/x.zip', sha256: 'z'.repeat(64), bytes: 10, entries: 800, includesDist: true },
  version: '6.6.6.1',
  docs: { changelog: 'docs/V6_6_6_1_CHANGELOG.md', releaseNotes: 'docs/V6_6_6_1_CHANGELOG.md', buildState: 'BUILD_STATE.md' },
  buildInputReceipt: bir,
  claimManifest: { sha256: frozen.claimManifestSha256, release: frozen.release, parserVersion: frozen.parserVersion, claims: frozen.claims.length },
  qualification: { runId: 'bench_green', level: 'release', gate: 'PASS', accounted: 33, total: 33, unaccounted: 0 },
  diff: { files: 3, added: 1, deleted: 0, edited: 2 },
  manifestPath: '.locai/x.package.json', manifestSha256: 'm'.repeat(64),
  ...over,
});

// ── §12.1 — tasks settling is IMPLEMENTED, not Complete ────────────────────

await provesAsync({
  claim: 'selfbuild.candidate_package',
  id: 'package.tasks_settling_does_not_complete_a_build_from_plan_job',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/hub.ts settleJobCompletion',
}, async () => {
  const job = seed();
  settleJobCompletion(job.id);
  const j = current(job.id);
  assert.notEqual(j.status, 'done', 'a Build From Plan job must not be done because its tasks settled');
  assert.equal(j.buildFromPlanStage, 'implemented');
  assert.equal(buildFromPlanComplete(j), false);
  assert.match(j.log.at(-1)!.text, /NOT complete/);

  /* An ORDINARY job still completes exactly as before — the boundary is only
     for jobs that carry a frozen plan. */
  const plain = newJobForProject('plain', null, 'g', { output: 'job' });
  plain.status = 'running'; plain.tasks = job.tasks;
  setJobs(prev => [...prev, plain]);
  settleJobCompletion(plain.id);
  assert.equal(current(plain.id).status, 'done');
});

// ── §12 — a red qualification keeps the job incomplete; green permits packaging ──

await provesAsync({
  claim: 'selfbuild.candidate_package',
  id: 'package.red_qualification_routes_to_fix_pass_and_stays_incomplete',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/hub.ts recordBuildFromPlanQualification',
}, async () => {
  const job = seed();
  settleJobCompletion(job.id);
  markBuildFromPlanQualifying(job.id, 'tok');
  assert.equal(current(job.id).buildFromPlanStage, 'qualifying');
  recordBuildFromPlanQualification(job.id, { runId: 'bench_red', level: 'checkpoint', gate: 'FAIL', accounted: 20, total: 33, unaccounted: 13, at: 3 });
  const red = current(job.id);
  assert.equal(red.buildFromPlanStage, 'qualified-red');
  assert.notEqual(red.status, 'done');
  assert.match(red.log.at(-1)!.text, /Send to Hub for Fix/);
  /* A packaged red run is still not a product. */
  const attempt = completeBuildFromPlan(job.id, fullPackage({ qualification: { runId: 'bench_red', level: 'checkpoint', gate: 'FAIL', accounted: 20, total: 33, unaccounted: 13 } }));
  assert.equal(attempt.ok, false);
  assert.match(attempt.reason!, /Only a passed RELEASE run completes/);
  assert.notEqual(current(job.id).status, 'done');

  /* Green: the stage moves, but the job is STILL not done until packaged. */
  recordBuildFromPlanQualification(job.id, { runId: 'bench_green', level: 'release', gate: 'PASS', accounted: 33, total: 33, unaccounted: 0, at: 4 });
  assert.equal(current(job.id).buildFromPlanStage, 'qualified-green');
  assert.notEqual(current(job.id).status, 'done', 'green qualification alone is not the product');
});

// ── §11 — the package is the boundary, and a partial bundle is not a package ──

proves({
  claim: 'selfbuild.candidate_package',
  id: 'package.partial_bundle_is_not_a_package',
  evidence: 'artifact',
  sourceRef: 'src/utils/candidatePackage.ts candidatePackageGaps',
}, () => {
  assert.deepEqual(candidatePackageGaps(fullPackage()), []);
  assert.equal(isCandidatePackageComplete(fullPackage()), true);
  /* Every §11 bundle item, removed one at a time, is named as missing. */
  const drops: Array<[Partial<CandidatePackageRecord>, string]> = [
    [{ zip: { ...fullPackage().zip, sha256: '' } }, 'candidate ZIP'],
    [{ docs: { releaseNotes: 'x' } }, 'current docs'],
    [{ docs: { changelog: 'x' } }, 'release notes'],
    [{ version: '' }, 'package/version truth'],
    [{ buildInputReceipt: { ...bir, id: '' } }, 'Build Input Receipt'],
    [{ claimManifest: { ...fullPackage().claimManifest, sha256: '' } }, 'parsed claim manifest'],
    [{ qualification: { ...fullPackage().qualification, runId: '' } }, 'final Test Bench run ID'],
    [{ diff: undefined }, 'diff/code-change artifact'],
  ];
  for (const [over, expected] of drops) {
    const gaps = candidatePackageGaps({ ...fullPackage(), ...over });
    assert.ok(gaps.includes(expected), `dropping ${expected} must be reported; got ${gaps.join(', ')}`);
  }
  assert.deepEqual(candidatePackageGaps(undefined), [...CANDIDATE_PACKAGE_CONTENTS]);
});

await provesAsync({
  claim: 'selfbuild.candidate_package',
  id: 'package.only_a_complete_green_package_completes_the_job',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/hub.ts completeBuildFromPlan',
}, async () => {
  const job = seed();
  settleJobCompletion(job.id);
  recordBuildFromPlanQualification(job.id, { runId: 'bench_green', level: 'release', gate: 'PASS', accounted: 33, total: 33, unaccounted: 0, at: 4 });

  const partial = completeBuildFromPlan(job.id, fullPackage({ docs: { changelog: 'x' } }));
  assert.equal(partial.ok, false);
  assert.match(partial.reason!, /incomplete: release notes/);

  const wrongRun = completeBuildFromPlan(job.id, fullPackage({ qualification: { ...fullPackage().qualification, runId: 'bench_other' } }));
  assert.equal(wrongRun.ok, false);
  assert.match(wrongRun.reason!, /different qualification run/);

  const done = completeBuildFromPlan(job.id, fullPackage());
  assert.equal(done.ok, true);
  const j = current(job.id);
  assert.equal(j.status, 'done');
  assert.equal(j.buildFromPlanStage, 'packaged');
  assert.equal(j.candidatePackage?.zip.name, 'LocAI-studio_v6_6_6_1_candidate.zip');
  assert.equal(buildFromPlanComplete(j), true);
  assert.match(j.log.at(-1)!.text, /may now be nominated as a Baseline Candidate/);
});

// ── §11/§12 — the production wiring, not a parallel packager ───────────────

proves({
  claim: 'selfbuild.candidate_package',
  id: 'package.launcher_writes_it_over_existing_export_and_diff',
  evidence: 'production-callsite',
  sourceRef: 'scripts/dev-local.mjs /heal/package + src/components/HubWorkspace.tsx [data-bfp-boundary]',
}, () => {
  /* §5 (recovery) — ONE packager. The launcher delegates to it and the golden
     fixture calls the same function; the route itself is now three lines. */
  const launcher = readFileSync('scripts/dev-local.mjs', 'utf8');
  const routeStart = launcher.indexOf("if (sub === 'package')");
  const route = launcher.slice(routeStart, launcher.indexOf('}', launcher.indexOf('return json(', routeStart)));
  assert.match(route, /packageCandidate\(heal, ws, body, \{ root: SELF_ROOT \}\)/, 'the launcher must delegate to the shared packager');
  const shared = readFileSync('scripts/heal/packageCandidate.mjs', 'utf8');
  assert.match(shared, /heal\.exportZip\(ws/, 'the ZIP must come from the existing export');
  assert.match(shared, /heal\.diff\(ws\)/, 'the diff must come from the existing diff');
  assert.match(shared, /createHash\('sha256'\)\.update\(zipBytes\)/, 'the ZIP must be hashed');
  assert.match(shared, /\.package\.json/, 'a sidecar manifest must be written beside the ZIP');
  assert.match(shared, /needs the Build Input Receipt, the claim manifest identity and the final Test Bench run id/, 'a package without its bindings must be refused');
  assert.doesNotMatch(shared, /new AdmZip/, 'no second packager');
  /* And the golden fixture keeps no copy of it. */
  assert.match(readFileSync('tests/v6661-selfbuild.ts', 'utf8'), /packageCandidate\(S, ws!, body, \{\}\)/);

  const ui = readFileSync('src/components/HubWorkspace.tsx', 'utf8');
  assert.match(ui, /data-bfp-boundary/);
  assert.match(ui, /data-bfp-qualify/);
  assert.match(ui, /data-bfp-package/);
  /* §12 — qualification goes through the SAME bench controller and grader. */
  assert.match(ui, /\/launcher\/bench\/run/);
  assert.match(ui, /profile: 'full-release'/);
  assert.match(ui, /candidate: `\$\{ws\}\/artifacts\/\$\{exported\.name\}`/, 'the candidate is the job\'s exported workspace');
  assert.match(ui, /plan: frozen\.stagedPath/, 'the plan is the staged frozen file');
  /* §12 — "No automatic paid canaries." */
  const boundaryCode = ui.slice(ui.indexOf('function BuildFromPlanBoundary')).replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(boundaryCode, /liveCanary|canary:\s*true|armed:\s*true/, 'the boundary must not arm a paid canary');
  /* The only route to `done` for such a job is completeBuildFromPlan. */
  const hub = readFileSync('src/utils/hub.ts', 'utf8');
  const settle = hub.slice(hub.indexOf('export function settleJobCompletion'), hub.indexOf('export function recordBuildFromPlanQualification'));
  assert.match(settle, /if \(job\.settings\.buildPlan && !buildFromPlanComplete\(job\)\) \{/);
  assert.match(settle, /buildFromPlanStage: 'implemented'/);
});

finishEvidenceSuite('v6.6.6.1 candidate package boundary');
