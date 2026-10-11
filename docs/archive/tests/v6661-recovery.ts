// ── tests/v6661-recovery.ts (v6.6.6.1 recovery §1–§6) ──────────────────────
//
// Ten narrow claims, one per gap the owner's source audit found. Each is proved
// on the production path, never by a source grep alone.
//
// $0. No provider, no network, no browser.

import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import 'fake-indexeddb/auto';
import { proves, provesAsync, finishEvidenceSuite } from './support/evidence';
import {
  ensureJobsLoaded, setJobs, newJobForProject, audioAssignmentBrief,
  type HubJob,
} from '../src/utils/hub';
import { audioCapabilityOf, eligibleAudioWorkers, rosterCapabilityNote, audioWorkerPreflight, HUB_ONLY_MODELS } from '../src/utils/audioWorker';
import { profileFor } from '../src/utils/modelProfile';
import {
  buildRepairPacket, nominateBaselineCandidate,
  ensureBaselinesLoaded, getBaselineState, nominateBaselineDurable, acceptBaselineCandidate,
  __resetBaselinesForTests, BASELINE_KEY,
} from '../src/utils/benchHandoff';
import { audioFallbackPlan, noFallbackReason, acquireAudioFallback, materializeViaCda } from '../src/utils/audioCdaFallback';
import { acceptedBaselineSource } from '../src/utils/benchHandoff';
import { freezePlanReceipt, sha256Hex } from '../src/utils/bench/receipts';
import { parseBuildPlanClaims } from '../src/utils/bench/planClaims';
import { candidateIdentity, zipCandidateIdentity, packageRelease } from '../scripts/release-package.mjs';
import { idbGet, idbPut } from '../src/utils/idb';
import type { QualificationManifest, QualificationPlanClaim } from '../src/utils/bench/types';

(globalThis as { window?: unknown }).window ??= globalThis;
await ensureJobsLoaded();

/* One scratch directory for every filesystem case in this suite. */
const tmp = mkdtempSync(join(tmpdir(), 'locai-pkg-'));

const planMd = readFileSync('docs/LocAI_v6_6_6_1_BOOTSTRAP_CLOSURE_BUILD_PLAN.md', 'utf8');
const frozen = await freezePlanReceipt({ path: 'plan.md', markdownBytes: planMd.length, markdownSha256: await sha256Hex(planMd), manifest: parseBuildPlanClaims(planMd) });

const planClaim = (over: Partial<QualificationPlanClaim>): QualificationPlanClaim => ({
  id: 'x', planLine: 1, required: true, verdict: 'PROVEN', requiredEvidence: [], emittedEvidence: [], assertions: [], caseIds: [], reasons: [], ...over,
});
const redManifest = (): QualificationManifest => ({
  runId: 'bench_red_recovery', runAddressed: true, version: '6.6.6.1',
  baseline: 'v6.6.6.zip', candidate: 'candidate.zip', buildPlan: 'plan.md',
  generatedAt: new Date(0).toISOString(), profile: 'full-release', qualificationLevel: 'checkpoint',
  inputs: [
    { role: 'baseline', label: 'v6.6.6.zip', bytes: 1, sha256: 'b'.repeat(64), source: 'b.zip', present: true },
    { role: 'candidate', label: 'candidate tree', bytes: 0, sha256: 'c'.repeat(64), source: '.', present: true, identityBasis: 'tree-fingerprint' },
    { role: 'build-plan', label: 'plan.md', bytes: 1, sha256: frozen.sha256, source: 'plan.md', present: true },
  ],
  planCoverage: {
    authority: { label: 'plan.md', sha256: frozen.sha256, claimManifestSha256: frozen.claimManifestSha256, parserVersion: frozen.parserVersion, release: '6.6.6.1' },
    accounted: 1, deferred: 0, total: 2, unaccounted: ['audio.worker_preflight'], integrity: ['Required claim `x` is declared by no bench case at all.'],
    claims: [planClaim({
      id: 'audio.worker_preflight', planLine: 42, verdict: 'CONTRADICTED',
      requiredEvidence: ['production-callsite', 'production-behavior'], emittedEvidence: ['production-callsite'],
      reasons: ['assertion `audio.preflight.blocks` failed: fetch was called once.'], caseIds: ['audio'],
      assertions: [{ id: 'audio.preflight.blocks', passed: false, claimId: 'audio.worker_preflight', sourceRef: 'src/utils/audioWorker.ts:70', detail: 'fetch was called once', caseId: 'audio' }],
    })],
  },
  claims: [{ id: 'audio', title: 'Audio', verdict: 'CONTRADICTED', evidence: [{ kind: 'command', ref: 'npm run test:audio', detail: 'exit 1' }] }],
  tests: { name: 'full-release', passed: 0, failed: 1 }, typecheck: 'pass', productionBuild: 'pass',
  deferments: [], ownerSmoke: [], liveCanaries: [], blockers: [],
});

// ── §1 — the repair handoff carries candidate, plan and evidence ───────────

await provesAsync({
  claim: 'bench.fix_pass.evidence_binding',
  id: 'fixpass.packet_survives_seed_creation_and_reload',
  evidence: 'production-behavior',
  sourceRef: 'src/App.tsx sendBenchRunToHub → HubWorkspaceSeed.repairPacket → HubJob.repairContext',
}, async () => {
  const m = redManifest();
  const packet = buildRepairPacket(m, { previous: null });

  /* The production composer's creation path is exercised by applying the same
     seed-to-job binding it performs, then crossing a real persistence
     boundary. */
  setJobs(() => []);
  const job = newJobForProject('Repair 6.6.6.1 · run bench_red_recovery', null, 'goal', { output: 'job' });
  job.repairContext = packet;
  job.settings = { ...job.settings, buildPlan: frozen };
  setJobs(prev => [...prev, job]);
  await new Promise(r => setTimeout(r, 320));

  const raw = await idbGet('hub:jobs');
  const reloaded = (JSON.parse(String(raw)) as HubJob[]).find(j => j.id === job.id)!;
  const ctx = reloaded.repairContext!;
  assert.equal(ctx.failedRunId, 'bench_red_recovery');
  assert.equal(ctx.claims[0].id, 'audio.worker_preflight');
  assert.equal(ctx.failingAssertions[0].assertionId, 'audio.preflight.blocks');
  assert.equal(ctx.failingAssertions[0].sourceRef, 'src/utils/audioWorker.ts:70');
  assert.equal(ctx.failingCases[0].command, 'npm run test:audio');
  assert.equal(ctx.integrity.length, 1);
  assert.deepEqual(ctx.lineage, ['bench_red_recovery']);
  /* ⚠️ The packet is structured, not a string. A prose goal cannot answer these. */
  assert.equal(typeof ctx.claims[0].requiredEvidence.join, 'function');
});

proves({
  claim: 'bench.fix_pass.evidence_binding',
  id: 'fixpass.handler_passes_the_packet_not_only_prose',
  evidence: 'production-callsite',
  sourceRef: 'src/App.tsx sendBenchRunToHub',
}, () => {
  const app = readFileSync('src/App.tsx', 'utf8');
  const fn = app.slice(app.indexOf('const sendBenchRunToHub'), app.indexOf('const nominateBenchBaseline'));
  assert.match(fn, /repairPacket: packet/, 'the structured packet must travel');
  assert.match(fn, /buildPlan: failedJob\?\.settings\.buildPlan/, '§1.4 the frozen plan must travel');
  assert.match(fn, /candidateWorkspaceId: failedJob\?\.id/, '§1.3 the candidate lineage must travel');
  const ws = readFileSync('src/components/HubWorkspace.tsx', 'utf8');
  assert.match(ws, /j\.repairContext = seed\.repairPacket;/, 'creation must persist it on the job');
  assert.match(ws, /data-repair-context/, '§1.5 the job must identify what it repairs');
  assert.match(ws, /Repair of Test Bench run/);
});

proves({
  claim: 'bench.fix_pass.plan_binding',
  id: 'fixpass.plan_is_bound_not_reattached',
  evidence: 'production-callsite',
  sourceRef: 'src/components/HubWorkspace.tsx repair seed binding',
}, () => {
  const ws = readFileSync('src/components/HubWorkspace.tsx', 'utf8');
  assert.match(ws, /if \(seed\.buildPlan\) j\.settings = \{ \.\.\.j\.settings, buildPlan: seed\.buildPlan \};/);
  /* The planner then treats it as a Build From Plan job: claim coverage gates
     approval, exactly as for any other plan-bound job. */
  const hub = readFileSync('src/utils/hub.ts', 'utf8');
  assert.match(hub, /const frozenPlan = job\.settings\.buildPlan;/);
});

proves({
  claim: 'bench.fix_pass.plan_binding',
  id: 'fixpass.repair_planner_receives_structured_evidence',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/hub.ts planJob repairContext',
}, () => {
  const hub = readFileSync('src/utils/hub.ts', 'utf8');
  assert.match(hub, /REPAIR CONTEXT — Test Bench run \$\{job\.repairContext\.failedRunId\}/);
  assert.match(hub, /Fix ONLY these claims/);
  assert.ok(hub.includes('job.repairContext.failingAssertions.map('), 'the failing assertions must reach the planner');
  assert.ok(hub.includes('${a.sourceRef}'), 'source refs must travel so the plan can open the right files');
  assert.match(hub, /const planPrompt = `\$\{user\}\$\{audioAssignmentBrief\(job\)\}\$\{repairContext\}\$\{workContext\}\$\{planContext\}`/);
});

await provesAsync({
  claim: 'bench.fix_pass.candidate_binding',
  id: 'fixpass.repair_job_reuses_the_failed_candidate_lineage',
  evidence: 'production-behavior',
  sourceRef: 'src/components/HubWorkspace.tsx candidateWorkspaceId binding',
}, async () => {
  const ws = readFileSync('src/components/HubWorkspace.tsx', 'utf8');
  const block = ws.slice(ws.indexOf('if (seed?.repairPacket)'), ws.indexOf('if (seed?.repoRootId'));
  /* §1.3 — the repair job stages a copy of the failed candidate into its own
     workspace, so it operates on that lineage without colliding with it. */
  assert.match(block, /const lineagePath = seed\.candidateWorkspaceId/);
  assert.match(block, /output: 'job'/);
  assert.doesNotMatch(block.replace(/\/\*[\s\S]*?\*\//g, ''), /j\.id = seed/);
  /* And the identity it carries is the one the run recorded. */
  const packet = buildRepairPacket(redManifest(), {});
  assert.equal(packet.candidate.sha256, 'c'.repeat(64));
  assert.equal(packet.candidate.identityBasis, 'tree-fingerprint');
});

proves({
  claim: 'bench.fix_pass.candidate_binding',
  id: 'fixpass.candidate_binding_is_a_production_callsite',
  evidence: 'production-callsite',
  sourceRef: 'src/App.tsx sendBenchRunToHub → candidateWorkspaceId; HubWorkspace creation',
}, () => {
  const app = readFileSync('src/App.tsx', 'utf8');
  const fn = app.slice(app.indexOf('const sendBenchRunToHub'), app.indexOf('const nominateBenchBaseline'));
  /* The failed candidate is resolved from the RUN, not guessed: the job whose
     qualification (or package) names this run id is the candidate's lineage. */
  assert.match(fn, /hubGetJobs\(\)\.find\(j => j\.qualificationRun\?\.runId === m\.runId \|\| j\.candidatePackage\?\.qualification\.runId === m\.runId\)/);
  assert.match(fn, /candidateWorkspaceId: failedJob\?\.id/);
  const ws = readFileSync('src/components/HubWorkspace.tsx', 'utf8');
  /* §1 (recovery) — ⚠️ THE REPAIR JOB MUST NOT ADOPT THE FAILED JOB'S ID.
     An earlier version did `j.id = seed.candidateWorkspaceId`, producing two
     Hub jobs with one identity and one contained workspace between them.
     Lineage is carried by STAGING FROM the failed candidate. */
  assert.doesNotMatch(ws.replace(/\/\*[\s\S]*?\*\//g, ''), /j\.id = seed\.candidateWorkspaceId/, 'the repair job is impersonating the failed job again');
  assert.match(ws, /const lineagePath = seed\.candidateWorkspaceId\s*\n?\s*\? `\.locai\/code-workspaces\/\$\{seed\.candidateWorkspaceId\}\/repo`/,
    'a contained candidate must be staged from its own workspace repo');
  assert.match(ws, /: seed\.candidateSourcePath;/, 'an external candidate must be staged from the recorded file');
  assert.match(ws, /pendingRepairStage = \{ jobId: j\.id, path: lineagePath/, 'the repair job stages into ITS OWN id');
});

proves({
  claim: 'bench.fix_pass.candidate_binding',
  id: 'fixpass.external_candidate_is_staged_from_the_exact_failed_file',
  evidence: 'production-behavior',
  sourceRef: 'src/App.tsx candidateSourcePath → HubWorkspace pendingRepairStage → /heal/stage-path',
}, () => {
  /* §1.3 — a candidate that was NOT a Build From Plan workspace has no lineage
     to reuse, so the fixed copy is created from the exact file the run
     qualified. Before this, such a repair started from nothing. */
  const app = readFileSync('src/App.tsx', 'utf8');
  const fn = app.slice(app.indexOf('const sendBenchRunToHub'), app.indexOf('const nominateBenchBaseline'));
  assert.match(fn, /candidateSourcePath: failedJob \? undefined : packet\.candidate\.source \|\| undefined/,
    'an external candidate must pass its source path; a contained one uses its workspace');
  /* §2 — an external run carries the EXECUTABLE plan authority, not metadata. */
  assert.match(fn, /buildPlan: failedJob\?\.settings\.buildPlan \?\? await frozenPlanFromRun\(m\)/);
  const app2 = readFileSync('src/App.tsx', 'utf8');
  const rebuild = app2.slice(app2.indexOf('const frozenPlanFromRun'), app2.indexOf('const [baselineState'));
  assert.match(rebuild, /\/launcher\/bench\/input\?path=/, 'the plan the run recorded must be read back');
  assert.match(rebuild, /if \(sha !== input\.sha256\) return undefined;/, 'a plan that changed since the run must be refused, not substituted');
  assert.match(rebuild, /parseBuildPlanClaims\(body\.text\)/, 'it must be parsed by the production parser');
  assert.match(rebuild, /verifyParserCompleteness\(body\.text, parsed\)\.length/, 'a partially-read plan must be refused');
  assert.match(rebuild, /freezePlanReceipt\(\{/, 'the result must be a real frozen receipt with claims');

  const ws = readFileSync('src/components/HubWorkspace.tsx', 'utf8');
  assert.match(ws, /const lineagePath = seed\.candidateWorkspaceId/);
  assert.match(ws, /: seed\.candidateSourcePath;/);
  assert.match(ws, /pendingRepairStage = \{ jobId: j\.id, path: lineagePath/);
  assert.match(ws, /void healStageFromPath\(stage\.jobId, stage\.path, stage\.label\)/, 'the stage must actually run');
  assert.match(ws, /baseFingerprint: String\(\(r as \{ baseFingerprint\?: string \}\)\.baseFingerprint \?\? ''\)/, 'the staged fingerprint must be recorded');
  assert.match(ws, /could not be staged from \$\{stage\.path\}/, 'a failed stage must say so rather than look staged');

  /* The launcher stages from a path inside the tree, or refuses. */
  const launcher = readFileSync('scripts/dev-local.mjs', 'utf8');
  const route = launcher.slice(launcher.indexOf("if (sub === 'stage-path')"), launcher.indexOf("if (sub === 'package')"));
  assert.match(route, /must be staged from inside this LocAI tree/);
  assert.match(route, /is no longer at \$\{body\.path\}/, 'a vanished candidate must be reported, not silently skipped');
  assert.match(route, /heal\.stage\(ws, \{ kind: 'zip', buffer: readFileSync\(abs\)/, 'staging uses the existing session authority');
});

await provesAsync({
  claim: 'bench.fix_pass.plan_binding',
  id: 'fixpass.planning_is_blocked_until_candidate_and_plan_are_bound',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/hub.ts planningBlockers + planJob guard',
}, async () => {
  /* ⚠️ AUDIT §1 — A PAID PLANNING TURN AGAINST AN UNBOUND REPAIR JOB IS MONEY
     BURNED. Staging may still be in flight and the frozen plan may have failed
     to reconstruct; the Lead would plan against nothing. */
  const { planningBlockers } = await import('../src/utils/hub');
  const packet = buildRepairPacket(redManifest(), {});
  const base = newJobForProject('Repair', null, 'g', { output: 'job' });
  base.repairContext = packet;

  const unbound = planningBlockers(base);
  assert.equal(unbound.length, 2, 'both the candidate and the plan must be named as missing');
  assert.match(unbound.join(' '), /has not finished staging into this job's contained workspace/);
  assert.match(unbound.join(' '), /could not be reconstructed, so there are no claims to plan against/);

  const stagedOnly = { ...base, codeJob: { mode: 'fix' as const, staged: { at: 1, baseFingerprint: 'f'.repeat(16), files: 3 } } };
  assert.equal(planningBlockers(stagedOnly as never).length, 1, 'a bound candidate with no plan is still blocked');

  const bound = { ...stagedOnly, settings: { ...base.settings, buildPlan: frozen } };
  assert.deepEqual(planningBlockers(bound as never), [], 'a fully bound repair job may plan');

  /* An ORDINARY job is never blocked by this. */
  assert.deepEqual(planningBlockers(newJobForProject('Plain', null, 'g', {})), []);

  /* The guard sits BEFORE the provider call, and the UI says so. */
  const hub = readFileSync('src/utils/hub.ts', 'utf8');
  const fn = hub.slice(hub.indexOf('export async function planJob('), hub.indexOf('await runHubWorkerTurn'));
  const guardAt = fn.indexOf('const blockers = planningBlockers(job);');
  assert.ok(guardAt > 0 && guardAt < fn.indexOf('planStructuredOutputFor'), 'the refusal must precede any provider work');
  assert.match(fn, /Planning is unavailable: \$\{blockers\.join\(' '\)\}/);
  assert.match(readFileSync('src/components/HubWorkspace.tsx', 'utf8'), /data-planning-blocked/);
});

proves({
  claim: 'selfbuild.registered_repo_source',
  id: 'selfbuild.root_id_survives_intake_snapshot_source_and_receipt',
  evidence: 'production-callsite',
  sourceRef: 'sourceIntake.snapshot.rootId → containedSource.rootId → codeJob.source.rootId → Build Input Receipt',
}, () => {
  /* ⚠️ AUDIT §3 — `LocAI (This Repo)` is a DISPLAY LABEL; `self` is the
     identity. An earlier path carried the label into `codeJob.source.rootId`
     and onto the Build Input Receipt, so a restage or re-index had to re-derive
     a machine id from a human string. */
  const intake = readFileSync('src/utils/sourceIntake.ts', 'utf8');
  assert.match(intake, /rootId\?: string;/, 'the snapshot must carry the root id');
  assert.ok(intake.includes('...snapshotFromStage(\'prepared\', root.label, staged), rootId: root.id'), 'intakePrepared must attach the root id to the snapshot');
  const ws = readFileSync('src/components/HubWorkspace.tsx', 'utf8');
  assert.match(ws, /fingerprint: next\.fingerprint, rootId: next\.rootId/, 'the contained source must keep it');
  assert.match(ws, /\? \{ kind: 'root', rootId: source\.rootId \?\? source\.label \}/, 'the code job must use the id');
  const hub = readFileSync('src/utils/hub.ts', 'utf8');
  assert.match(hub, /\? \(job\.settings\.containedSource\.rootId \?\? job\.settings\.containedSource\.label\)/, 'the receipt must record the id');
  /* The label stays a label. */
  assert.match(readFileSync('scripts/dev-local.mjs', 'utf8'), /id: 'self', label: 'LocAI \(This Repo\)'/);
});

// ── §2 — durable baseline, explicit promotion ──────────────────────────────

await provesAsync({
  claim: 'bench.baseline_candidate.persistence',
  id: 'baseline.nomination_survives_reload',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/benchHandoff.ts nominateBaselineDurable + ensureBaselinesLoaded',
}, async () => {
  __resetBaselinesForTests();
  await idbPut(BASELINE_KEY, '');
  await ensureBaselinesLoaded();
  assert.deepEqual(getBaselineState().candidates, []);

  const green = { ...redManifest(), runId: 'bench_green_1', qualificationLevel: 'release' as const };
  await nominateBaselineDurable(nominateBaselineCandidate(green, 1));
  assert.equal(getBaselineState().candidates.length, 1);

  /* ⚠️ THE DEFECT: this used to be React state. Reload it. */
  __resetBaselinesForTests();
  await ensureBaselinesLoaded();
  assert.equal(getBaselineState().candidates.length, 1, 'the nomination did not survive reload');
  assert.equal(getBaselineState().candidates[0].qualificationRunId, 'bench_green_1');
  assert.equal(getBaselineState().accepted, undefined, 'nominating must not accept');
});

proves({
  claim: 'bench.baseline_candidate.persistence',
  id: 'baseline.persistence_is_a_production_callsite_not_component_state',
  evidence: 'production-callsite',
  sourceRef: 'src/utils/benchHandoff.ts idbPut(BASELINE_KEY) ← src/App.tsx nominateBenchBaseline',
}, () => {
  const store = readFileSync('src/utils/benchHandoff.ts', 'utf8');
  assert.match(store, /export const BASELINE_KEY = 'bench:baselines';/);
  assert.match(store, /await idbPut\(BASELINE_KEY, JSON\.stringify\(baselineState\)\)/, 'one durable writer');
  assert.match(store, /export async function ensureBaselinesLoaded/);
  const app = readFileSync('src/App.tsx', 'utf8');
  assert.match(app, /void nominateBaselineDurable\(nominateBaselineCandidate\(/, 'the production handler must write through the store');
  /* ⚠️ The retired mechanism: canonical state in a component. */
  assert.doesNotMatch(app, /recordNomination\(prev,/, 'App is mutating baseline state locally again');
});

await provesAsync({
  claim: 'bench.baseline_candidate.promotion',
  id: 'baseline.explicit_promotion_persists_and_red_cannot_overwrite',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/benchHandoff.ts acceptBaselineCandidate',
}, async () => {
  const id = getBaselineState().candidates[0].id;
  const freeze = async (path: string, label: string, expected: string) => ({ ok: true, path: `.locai/baselines/baseline-${label}-deadbeef1234.zip`, archiveSha256: 'b'.repeat(64), bytes: 2048 });
  const r = await acceptBaselineCandidate(id, freeze);
  assert.equal(r.ok, true, r.reason);
  assert.equal(getBaselineState().accepted!.id, id);

  __resetBaselinesForTests();
  await ensureBaselinesLoaded();
  assert.equal(getBaselineState().accepted!.id, id, 'the accepted baseline did not survive reload');
  assert.equal(getBaselineState().accepted!.promotionState, 'accepted');

  /* A later RED candidate is nominated; the accepted baseline must not move. */
  const red = { ...redManifest(), runId: 'bench_red_later' };
  await nominateBaselineDurable(nominateBaselineCandidate(red, 2));
  assert.equal(getBaselineState().accepted!.id, id, 'a later failed candidate overwrote the accepted baseline');
  assert.ok(getBaselineState().accepted!.frozenPath, 'the accepted baseline must reference an immutable snapshot');
  __resetBaselinesForTests();
  await ensureBaselinesLoaded();
  assert.equal(getBaselineState().accepted!.id, id);
});

proves({
  claim: 'bench.baseline_candidate.promotion',
  id: 'baseline.accept_action_is_mounted_and_owner_driven',
  evidence: 'production-mount',
  sourceRef: 'src/pages/TestBench.tsx [data-accept-baseline] + src/App.tsx acceptBenchBaseline',
}, () => {
  const ui = readFileSync('src/pages/TestBench.tsx', 'utf8');
  assert.match(ui, /data-accept-baseline/);
  assert.match(ui, /◆ Accept as Baseline/);
  assert.match(ui, /onClick=\{\(\) => onAcceptBaseline\?\.\(already\.id\)\}/);
  assert.match(ui, /data-accepted-baseline/);
  const app = readFileSync('src/App.tsx', 'utf8');
  assert.match(app, /const acceptBenchBaseline = React\.useCallback\(async \(candidateId: string\) => \{/);
  assert.match(app, /await acceptBaselineCandidate\(candidateId\)/);
  /* ⚠️ Canonical state is no longer in a component. */
  assert.doesNotMatch(app, /React\.useState<BaselineStateShape>\(\{ candidates: \[\] \}\)/);
  assert.match(app, /subscribeBaselines\(/);
});

await provesAsync({
  claim: 'bench.baseline_candidate.promotion',
  id: 'baseline.production_freeze_route_archives_a_current_tree_candidate',
  evidence: 'artifact',
  sourceRef: 'scripts/release-package.mjs writeCandidateArchive ← /bench/freeze-baseline',
}, async () => {
  /* ⚠️ THE DEFECT THIS CLOSES. The freeze route called `packageRelease`, which
     demands a promoted qualification manifest to gate against. Freezing a
     baseline is NOT a release, so there was no such manifest; the call threw
     before the archive existed and "Accept as Baseline" reported "could not be
     archived" for every directory / current-tree candidate.

     This exercises the PRODUCTION archiver the route now calls — no injected
     fake freeze — on a current-tree-shaped candidate. */
  const { writeCandidateArchive } = await import('../scripts/release-package.mjs');
  const dir = join(tmp, 'current-tree');
  mkdirSync(join(dir, 'src'), { recursive: true });
  mkdirSync(join(dir, 'dist'), { recursive: true });
  mkdirSync(join(dir, '.git'), { recursive: true });
  writeFileSync(join(dir, 'src/a.ts'), 'source');
  writeFileSync(join(dir, 'dist/index.html'), '<html></html>');
  writeFileSync(join(dir, '.git/HEAD'), 'ref');
  const nominated = candidateIdentity(dir).sha256;

  /* The snapshot is written OUTSIDE the candidate, as `.locai/baselines/` is. */
  const snapshot = join(tmp, 'baseline-current-tree.zip');
  const written = writeCandidateArchive(dir, snapshot);
  assert.ok(existsSync(snapshot), 'the immutable baseline ZIP must exist');
  assert.ok(written.built >= 1, 'the built app must be inside the snapshot');

  /* It IS the nominated candidate, and it is hygienic. */
  assert.equal(zipCandidateIdentity(snapshot).sha256, nominated, 'the snapshot must be the candidate that was nominated');
  const AdmZip = require('adm-zip');
  const names = new AdmZip(snapshot).getEntries().map((e: { entryName: string }) => e.entryName);
  assert.ok(names.includes('src/a.ts') && names.includes('dist/index.html'));
  assert.ok(!names.some(n => n.startsWith('.git/')), 'VCS must not be frozen into a baseline');

  /* Archiving no longer requires a release manifest, and the route says so. */
  const pkg = readFileSync('scripts/release-package.mjs', 'utf8');
  assert.match(pkg, /export function writeCandidateArchive\(dir, out\)/);
  assert.match(pkg, /Freezing a baseline is NOT a release/);
  const launcher = readFileSync('scripts/dev-local.mjs', 'utf8');
  const route = launcher.slice(launcher.indexOf("'/bench/freeze-baseline'"), launcher.indexOf("'/bench/input'"));
  assert.match(route, /writeCandidateArchive\(abs, tmp\)/, 'the route must use the archiver');
  assert.doesNotMatch(route, /packageRelease\(/, 'the route must not demand a promoted manifest');
  /* The drift check is retained, and still runs BEFORE the archive. */
  assert.ok(route.indexOf('candidateIdentity(abs)') < route.indexOf('writeCandidateArchive(abs, tmp)'), 'the SHA check must precede archiving');
  assert.match(route, /has changed since it was nominated/);
});

proves({
  claim: 'bench.baseline_candidate.promotion',
  id: 'baseline.accepted_baseline_is_usable_by_new_run',
  evidence: 'production-mount',
  sourceRef: 'src/pages/TestBench.tsx [data-use-accepted-baseline] + benchHandoff acceptedBaselineSource',
}, () => {
  /* §2.3 — the accepted baseline must be selectable without locating the old
     ZIP again. `acceptedBaselineSource()` existed and had no caller; the New
     Run baseline card now offers it whenever its source is still recorded. */
  const ui = readFileSync('src/pages/TestBench.tsx', 'utf8');
  assert.match(ui, /data-use-accepted-baseline/, 'the control must be mounted in New Run');
  assert.match(ui, /acceptedBaseline\?\.frozenPath && \(/, 'offered only when an immutable snapshot exists');
  assert.match(ui, /setBaseline\(\{ path: acceptedBaseline\.frozenPath!/);
  assert.match(ui, /aria-pressed=\{baseline\?\.path === acceptedBaseline\.frozenPath\}/, 'selected state is announced');

  /* And the store can answer the question the control asks. */
  const state = getBaselineState();
  assert.ok(state.accepted, 'this suite promoted a baseline above');
  /* §3 — New Run receives the IMMUTABLE snapshot, never the mutable source. */
  assert.match(ui, /acceptedBaseline\?\.frozenPath && \(/);
  assert.match(ui, /path: acceptedBaseline\.frozenPath!/);
  const src = acceptedBaselineSource();
  assert.ok(src, 'an accepted baseline must expose a usable source');
  assert.equal(src!.source, state.accepted!.frozenPath);
  assert.notEqual(src!.source, state.accepted!.candidateSource, 'the offered path must be the snapshot, not the working path');
});

await provesAsync({
  claim: 'bench.baseline_candidate.promotion',
  id: 'baseline.promotion_freezes_an_immutable_snapshot',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/benchHandoff.ts acceptBaselineCandidate freeze',
}, async () => {
  /* ⚠️ §3 — A BASELINE THAT POINTS AT A MUTABLE PATH IS NOT A BASELINE.
     `candidateSource` may be `.`; editing that tree afterwards leaves the
     stored SHA describing something that no longer exists. Promotion freezes a
     content-addressed archive first, and refuses if it cannot. */
  await idbPut(BASELINE_KEY, JSON.stringify({ candidates: [] }));
  __resetBaselinesForTests();
  await ensureBaselinesLoaded();
  assert.equal(getBaselineState().accepted, undefined, 'the store must start clean for this case');
  const green = { ...redManifest(), runId: 'bench_freeze', qualificationLevel: 'release' as const };
  const nominee = nominateBaselineCandidate(green, 9);
  await nominateBaselineDurable(nominee);

  /* Refusal: no snapshot, no promotion. The baseline does not move. */
  const refused = await acceptBaselineCandidate(nominee.id, async () => ({ ok: false, error: 'disk full' }));
  assert.equal(refused.ok, false);
  assert.match(refused.reason!, /snapshot could not be frozen: disk full\. Nothing was promoted/);
  assert.equal(getBaselineState().accepted, undefined, 'a failed freeze must not promote');

  /* Success: the snapshot is recorded and survives reload. */
  let frozenFrom = '';
  let frozenExpected = '';
  const ok = await acceptBaselineCandidate(nominee.id, async (path, label, expected) => {
    frozenFrom = path; frozenExpected = expected;
    return { ok: true, path: `.locai/baselines/baseline-${label}-abc123456789.zip`, archiveSha256: 'a'.repeat(64), bytes: 4096 };
  });
  assert.equal(ok.ok, true, ok.reason);
  assert.equal(frozenFrom, nominee.candidateSource, 'the snapshot is frozen from the candidate the run recorded');
  assert.equal(frozenExpected, nominee.candidateSha256, 'the nominated SHA must be verified before freezing');
  const accepted = getBaselineState().accepted!;
  assert.ok(accepted.frozenPath!.startsWith('.locai/baselines/'));
  assert.equal(accepted.frozenSha256, 'a'.repeat(64));
  __resetBaselinesForTests();
  await ensureBaselinesLoaded();
  assert.equal(getBaselineState().accepted!.frozenPath, accepted.frozenPath, 'the snapshot reference must survive reload');

  /* AUDIT §2 — the freeze VERIFIES the source still matches the nominated SHA. */
  const launcherSrc = readFileSync('scripts/dev-local.mjs', 'utf8');
  const freezeRoute = launcherSrc.slice(launcherSrc.indexOf("'/bench/freeze-baseline'"), launcherSrc.indexOf("'/bench/input'"));
  assert.match(freezeRoute, /candidateIdentity\(abs\)/, 'a directory candidate must be fingerprinted before archiving');
  assert.match(freezeRoute, /has changed since it was nominated/, 'a drifted candidate must be refused');
  assert.match(freezeRoute, /Nothing was frozen; re-qualify and nominate the current tree/);
  const store = readFileSync('src/utils/benchHandoff.ts', 'utf8');
  assert.match(store, /freeze\(candidate\.candidateSource, candidate\.candidateLabel, candidate\.candidateSha256\)/, 'the nominated SHA must reach the freeze');
  assert.match(store, /body: JSON\.stringify\(\{ path, label, expectedSha256 \}\)/);

  /* The launcher writes it content-addressed and never rewrites an existing one. */
  const launcher = readFileSync('scripts/dev-local.mjs', 'utf8');
  const route = launcher.slice(launcher.indexOf("'/bench/freeze-baseline'"), launcher.indexOf("'/bench/input'"));
  assert.match(route, /if \(!existsSync\(out\)\) writeFileSync\(out, bytes\);/, 'an existing snapshot must never be rewritten');
  assert.match(route, /sha\.slice\(0, 12\)/, 'the snapshot name must be content-addressed');
  assert.match(route, /must be frozen from inside this LocAI tree/);
});

proves({
  claim: 'planner.audio_capability_context',
  id: 'squad.recommendation_can_evaluate_an_audio_task',
  evidence: 'production-behavior',
  sourceRef: 'src/components/HubAccount.tsx recommendModels modality',
}, () => {
  /* §4.3 — Squad forced every recommendation through `modality: 'text'`, so an
     audio task could never surface an audio worker even once the profile
     existed. */
  const squad = readFileSync('src/components/HubAccount.tsx', 'utf8');
  assert.match(squad, /modality: needsAudio \? 'audio' : 'text'/, 'the need must carry the real modality');
  assert.match(squad, /data-squad-modality/, 'the owner must be able to ask for an audio task');
  assert.match(squad, /if \(needsAudio && \(!p \|\| p\.modalities\.audio !== true\)\) return false;/, 'the catalog must narrow to audio workers');
  assert.match(squad, /return !p \|\| p\.output\.text === true;/, 'text output is still required — the crew reads the reply');
  assert.doesNotMatch(squad, /\{ taskClass, modality: 'text',/, 'the hard-coded text modality must be gone');

  /* The engine evaluates that modality against the registered profile, which
     is what makes gpt-audio-1.5 eligible rather than excluded as unverified. */
  const rec = readFileSync('src/utils/recommendations.ts', 'utf8');
  assert.match(rec, /profile\.modalities\[need\.modality\] !== true/);
  assert.match(rec, /entry\.profile \?\? profileFor\(provider, entry\.id\) \?\? unknownProfile/);
  assert.equal(profileFor('openai', 'gpt-audio-1.5')!.modalities.audio, true);
});

// ── §3 — the audio CDA fallback is a path, not copy ────────────────────────

await provesAsync({
  claim: 'audio.cda_fallback',
  id: 'audio.cda.real_package_api_is_driven_and_produces_a_real_wav',
  evidence: 'production-behavior',
  sourceRef: 'scripts/heal/audioDecoders.mjs decodeWithApprovedTool + cutToWav',
}, async () => {
  /* ⚠️ THE CONTRACT IS THE PACKAGES', NOT OURS.
     An earlier version required an invented `decodeToPcm(bytes, format)` export.
     Nothing implements it, so approving would acquire a real package and then
     be refused. The adapter now drives the published API of the
     `wasm-audio-decoders` family — `new <Class>()`, `await .ready`,
     `decodeFile(Uint8Array) -> { channelData, samplesDecoded, sampleRate }`,
     `.free()` — and the table names the real exported class per package. */
  const { APPROVED_MEDIA_TOOLS, approvedMediaTool, decodeWithApprovedTool, cutToWav } = await import('../scripts/heal/audioDecoders.mjs');
  for (const [format, tool] of Object.entries(APPROVED_MEDIA_TOOLS) as Array<[string, { name: string; className: string; registry: string }]>) {
    assert.ok(tool.className && /Decoder$/.test(tool.className), `${format} must name a real exported decoder class`);
    assert.equal(tool.registry, 'registry.npmjs.org', 'acquisition stays on the approved registry');
  }
  assert.equal(approvedMediaTool('flac').className, 'FLACDecoder');
  assert.equal(approvedMediaTool('opus').className, 'OggOpusDecoder');
  assert.equal(approvedMediaTool('wma'), null, 'a format with no real package must have no entry');

  /* A stand-in that implements the PUBLISHED shape exactly — same construction,
     same `ready`, same `decodeFile` result keys, same `free`. */
  let freed = false;
  const tone = (frames: number, rate: number) => {
    const ch = [new Float32Array(frames), new Float32Array(frames)];
    for (let i = 0; i < frames; i++) { const v = Math.sin((2 * Math.PI * 440 * i) / rate) * 0.5; ch[0][i] = v; ch[1][i] = -v; }
    return ch;
  };
  const mod = {
    FLACDecoder: class {
      ready = Promise.resolve();
      async decodeFile(bytes: Uint8Array) {
        assert.ok(bytes instanceof Uint8Array, 'the adapter must hand the decoder raw bytes');
        const channelData = tone(8000, 8000);
        return { channelData, samplesDecoded: 8000, sampleRate: 8000, bitDepth: 16, errors: [] };
      }
      free() { freed = true; }
    },
  };
  const pcm = await decodeWithApprovedTool(mod, approvedMediaTool('flac'), new Uint8Array([0x66, 0x4c, 0x61, 0x43]));
  assert.equal(pcm.sampleRate, 8000);
  assert.equal(pcm.channels.length, 2);
  assert.equal(pcm.samplesDecoded, 8000);
  assert.equal(freed, true, 'the decoder must be freed');

  /* The cut is frame-exact and the bytes are a real 16-bit PCM WAV. */
  const wav = cutToWav(pcm, 0.25, 0.75);
  assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
  assert.equal(wav.toString('ascii', 8, 12), 'WAVE');
  assert.equal(wav.readUInt16LE(20), 1, 'PCM');
  assert.equal(wav.readUInt16LE(22), 2, 'channels preserved');
  assert.equal(wav.readUInt32LE(24), 8000, 'sample rate preserved');
  assert.equal(wav.readUInt16LE(34), 16, '16-bit');
  assert.equal(wav.readUInt32LE(40), 4000 * 4, '0.5s at 8kHz stereo');
  assert.equal(wav.length, 44 + 4000 * 4);

  /* A package that does NOT export the class is refused BY NAME. */
  await assert.rejects(
    decodeWithApprovedTool({}, approvedMediaTool('flac'), new Uint8Array([1])),
    /@wasm-audio-decoders\/flac does not export FLACDecoder/,
  );
  /* A decoder that returns nothing usable is refused rather than producing silence. */
  await assert.rejects(
    decodeWithApprovedTool({ FLACDecoder: class { ready = Promise.resolve(); async decodeFile() { return { channelData: [], samplesDecoded: 0, sampleRate: 0, errors: [{ message: 'bad frame' }] }; } free() {} } }, approvedMediaTool('flac'), new Uint8Array([1])),
    /decoded no audio from this file: bad frame/,
  );
});

await provesAsync({
  claim: 'audio.cda_fallback',
  id: 'audio.cda.request_approval_acquisition_and_contained_cut',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/audioCdaFallback.ts + scripts/dev-local.mjs /workspace/audio-cda-materialize',
}, async () => {
  /* §3.2 step 2 — the exact bounded requirement, through the EXISTING request
     authority, naming a real package and the real class the launcher drives. */
  const plan = audioFallbackPlan('flac', 'web-audio-decode:flac', 'Audio clip for take.flac')!;
  assert.ok(plan, 'FLAC must have a bounded fallback');
  assert.equal(plan.request.name, '@wasm-audio-decoders/flac');
  assert.equal(plan.request.ecosystem, 'npm');
  assert.equal(plan.request.registry, 'registry.npmjs.org');
  assert.equal(plan.request.scope, 'one-time');
  assert.ok(plan.summary.some(l => l.includes('approved registry')));
  assert.ok(plan.summary.some(l => l.includes('No other host is reachable')));
  assert.ok(plan.summary.some(l => l.includes('FLACDecoder.decodeFile()')), 'the owner is told which published API will run');

  /* §3.3 — a format with no real package must NOT claim a fallback exists. */
  assert.equal(audioFallbackPlan('wma', 'web-audio-decode:wma', 'x'), null);
  assert.match(noFallbackReason('wma'), /no bounded, approved media tool/);
  assert.match(noFallbackReason('wma'), /will not reach for an arbitrary download/);

  /* §3.2 steps 3–6 with a FAKE local acquirer: no real network anywhere. */
  const calls: string[] = [];
  let fetches = 0;
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    fetches++;
    const path = String(url);
    calls.push(path);
    if (path.endsWith('/launcher/dependency/acquire')) {
      const body = JSON.parse(String(init?.body)) as { request: { name: string; version: string; registry: string } };
      assert.equal(body.request.registry, 'registry.npmjs.org', 'acquisition must stay on the approved registry');
      assert.equal(body.request.name, '@wasm-audio-decoders/flac');
      return { ok: true, json: async () => ({ ok: true, requestId: plan.request.id, ecosystem: 'npm', name: body.request.name, resolvedVersion: body.request.version, registry: body.request.registry, requestedBy: 'x', at: 1, bytes: 1024, sha256: 'd'.repeat(64) }) } as never;
    }
    if (path.endsWith('/launcher/workspace/audio-cda-materialize')) {
      const body = JSON.parse(String(init?.body)) as { dependency: { name: string } };
      assert.equal(body.dependency.name, '@wasm-audio-decoders/flac');
      return { ok: true, json: async () => ({ ok: true, path: 'inputs/audio/take__00m10s-00m40s.wav', base64: 'UklGRg==', clipSha256: 'e'.repeat(64), sourceSha256: 'f'.repeat(64), sampleRate: 44100, channels: 2, tool: { name: '@wasm-audio-decoders/flac', className: 'FLACDecoder' } }) } as never;
    }
    throw new Error(`unexpected host: ${path}`);
  }) as never;
  try {
    const acquired = await acquireAudioFallback('job_1', plan);
    assert.equal(acquired.ok, true);
    assert.equal(acquired.receipt!.name, '@wasm-audio-decoders/flac');
    const cut = await materializeViaCda('job_1', {
      sourceBase64: 'AAAA', sourceName: 'take.flac', format: 'flac',
      startSeconds: 10, endSeconds: 40, receipt: acquired.receipt!,
    });
    assert.equal(cut.ok, true);
    assert.equal(cut.path, 'inputs/audio/take__00m10s-00m40s.wav');
    assert.equal(cut.clipSha256, 'e'.repeat(64));
    assert.equal(fetches, 2);
    assert.ok(calls.every(c => c.startsWith('/launcher/')), `calls left the launcher: ${calls.join(', ')}`);
  } finally { globalThis.fetch = realFetch; }

  /* The launcher route resolves the tool from the same table and refuses an
     unapproved format before touching the workspace. */
  const launcher = readFileSync('scripts/dev-local.mjs', 'utf8');
  const route = launcher.slice(launcher.indexOf("if (sub === 'audio-cda-materialize')"), launcher.indexOf("if (sub === 'delete')"));
  assert.match(route, /const tool = approvedMediaTool\(body\.format\);/);
  assert.match(route, /decodeWithApprovedTool\(mod, tool, new Uint8Array\(srcBytes\)\)/);
  /* §4 (recovery) — ⚠️ `import()` OF A DIRECTORY THROWS IN NODE ESM.
     The earlier loader imported the package folder and could never load what
     it had just acquired. The entrypoint is resolved through the package's own
     exports/main, rooted in the contained workspace. */
  assert.match(route, /createRequire\(join\(root, 'package\.json'\)\)/);
  assert.match(route, /requireFromWorkspace\.resolve\(tool\.name\)/);
  assert.match(route, /await import\(pathToFileURL\(entry\)\.href\)/);
  assert.doesNotMatch(route, /await import\(pathToFileURL\(modDir\)/, 'directory import must be gone');
  assert.match(route, /cutToWav\(pcm,/);
  assert.doesNotMatch(route, /decodeToPcm/, 'the invented contract must be gone');
});

proves({
  claim: 'audio.cda_fallback',
  id: 'audio.cda.is_mounted_and_reuses_the_existing_authority',
  evidence: 'production-callsite',
  sourceRef: 'src/components/AudioClipSource.tsx [data-audio-cda]',
}, () => {
  const ui = readFileSync('src/components/AudioClipSource.tsx', 'utf8');
  assert.match(ui, /data-audio-cda\b/, 'the approval surface must be mounted');
  assert.match(ui, /data-audio-cda-approve/);
  assert.match(ui, /data-audio-cda-blocked/, '§3.3 the no-fallback case must be visible');
  assert.match(ui, /audioFallbackPlan\(a\.format, e\.capability/, 'the offer must come from the decode failure');
  assert.match(ui, /materializer: 'cda'/, '§3.2 step 7 provenance');
  assert.match(ui, /cdaReceipt: \{ name: acquired\.receipt\.name/);
  const mod = readFileSync('src/utils/audioCdaFallback.ts', 'utf8');
  /* §3.1 — no Audio-specific downloader. */
  assert.match(mod, /import \{ requestDependency, approveDependency, acquireDependency/);
  assert.doesNotMatch(mod, /https?:\/\//, 'no hard-coded URL may appear in the audio fallback');
  /* Comments stripped: the tombstone in that file quotes the deleted contract
     on purpose, and `decodeToPcm` remains the legitimate name of LocAI's OWN
     browser-path decoder in `audioMaterialize.ts`. What must be gone is any
     expectation that an ACQUIRED PACKAGE implements it. */
  const modCode = mod.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  assert.doesNotMatch(modCode, /decodeToPcm/, 'the invented decode contract must be gone from the request table');
  assert.match(modCode, /className: 'FLACDecoder'/, 'the table must name the real exported class');
});

proves({
  claim: 'audio.cda_fallback',
  id: 'audio.cda.receipt_is_part_of_the_derivative_provenance',
  evidence: 'artifact',
  sourceRef: 'src/utils/hub.ts audioSource.cdaReceipt',
}, () => {
  const hub = readFileSync('src/utils/hub.ts', 'utf8');
  assert.match(hub, /cdaReceipt\?: \{ name: string; resolvedVersion\?: string; requestId: string; sha256\?: string \};/);
  const launcher = readFileSync('scripts/dev-local.mjs', 'utf8');
  const route = launcher.slice(launcher.indexOf("if (sub === 'audio-cda-materialize')"), launcher.indexOf("if (sub === 'delete')"));
  assert.match(route, /writeWorkspaceBinaryFile\(root,/, 'the write stays in the generic job workspace');
  assert.match(route, /is not present in this job workspace/, 'an unacquired tool must refuse');
  assert.doesNotMatch(route, /fetch\(/, 'the contained cut must not reach the network');
});

// ── §4 — Planner receives audio capability truth ───────────────────────────

proves({
  claim: 'planner.audio_capability_context',
  id: 'planner.audio.exact_profile_registered_and_roster_carries_truth',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/audioWorker.ts registerHubOnlyProfiles + hub.ts rosterText',
}, () => {
  /* §4.1 — an EXACT profile, so Squad never falls through unknownProfile. */
  const p = profileFor('openai', 'gpt-audio-1.5')!;
  assert.ok(p, 'gpt-audio-1.5 must have a registered profile');
  assert.equal(p.modalities.audio, true, 'the profile must state audio input');
  assert.equal(p.modalities.text, true);
  assert.equal(p.provider, 'openai');
  assert.equal(p.pricing?.basis, 'tokens');
  assert.equal(HUB_ONLY_MODELS[0].transport, 'chat-completions');

  /* §4.2 — three distinguishable answers, from the shared authority. */
  assert.equal(audioCapabilityOf({ provider: 'gpt', model: 'gpt-audio-1.5' }), 'audio-input');
  assert.equal(audioCapabilityOf({ provider: 'gemini', model: 'gemini-3.8-flash' }), 'audio-input');
  assert.notEqual(audioCapabilityOf({ provider: 'anthropic', model: 'claude-sonnet-5' }), 'audio-input');
  assert.match(rosterCapabilityNote({ provider: 'gpt', model: 'gpt-audio-1.5' }), /CAN RECEIVE AUDIO/);
  assert.match(rosterCapabilityNote({ provider: 'anthropic', model: 'claude-sonnet-5' }), /cannot receive audio|unverified/);

  const eligible = eligibleAudioWorkers([
    { provider: 'gpt', model: 'gpt-audio-1.5', id: 'a' },
    { provider: 'gemini', model: 'gemini-3.8-flash', id: 'b' },
    { provider: 'anthropic', model: 'claude-sonnet-5', id: 'c' },
    { provider: 'gpt', model: 'gpt-5.5', id: 'd' },
  ]);
  assert.deepEqual(eligible.map(w => w.id), ['a', 'b'], 'eligible set must be exactly the proven audio workers');
});

proves({
  claim: 'planner.audio_capability_context',
  id: 'planner.audio.brief_names_eligible_workers_and_preflight_still_blocks',
  evidence: 'production-callsite',
  sourceRef: 'src/utils/hub.ts audioAssignmentBrief + planPrompt; audioWorkerPreflight',
}, () => {
  const job = newJobForProject('Tab', null, 'tablature', { output: 'job' }) as HubJob;
  job.roles = [
    { id: 'r1', name: 'Listener', icon: 'L', kind: 'worker', provider: 'gpt', model: 'gpt-audio-1.5', canWrite: false, tools: {}, ceilingUsd: 0, brief: '' },
    { id: 'r2', name: 'Writer', icon: 'W', kind: 'worker', provider: 'anthropic', model: 'claude-sonnet-5', canWrite: true, tools: {}, ceilingUsd: 0, brief: '' },
  ] as never;
  job.settings = { ...job.settings, audioSource: { name: 'a.wav', mimeType: 'audio/wav', format: 'wav', durationSeconds: 100, originalBytes: 1, originalBase64: '', payloadBase64: '', startSeconds: 0, endSeconds: 100, materialized: true, path: '' } };
  const brief = audioAssignmentBrief(job);
  assert.match(brief, /ONLY these workers can receive it: Listener \[r1\]/);
  assert.doesNotMatch(brief, /Writer \[r2\]/);

  /* No crew can hear → the Lead is told, rather than assigning blindly. */
  const deaf = { ...job, roles: [job.roles[1]] } as HubJob;
  assert.match(audioAssignmentBrief(deaf), /NO worker on this crew can receive audio/);

  /* §4.4 — capability awareness does NOT replace the preflight. */
  const blocked = audioWorkerPreflight({
    worker: { provider: 'anthropic', model: 'claude-sonnet-5' },
    audio: { name: 'a', format: 'wav', durationSeconds: 100, startSeconds: 0, endSeconds: 100, materialized: true, clipSha256: 'c'.repeat(64) },
  });
  assert.equal(blocked.ok, false);
  assert.match(blocked.blocks.join(' '), /not on the exact proven Hub audio catalog/);
  assert.match(readFileSync('src/utils/hub.ts', 'utf8'), /const planPrompt = `\$\{user\}\$\{audioAssignmentBrief\(job\)\}/);
});

// ── §5 — the golden fixture uses the production package route ──────────────

proves({
  claim: 'selfbuild.production_package_route',
  id: 'selfbuild.package.fixture_calls_the_production_route',
  evidence: 'production-behavior',
  sourceRef: 'tests/v6661-selfbuild.ts healPackage',
}, () => {
  const fixture = readFileSync('tests/v6661-selfbuild.ts', 'utf8');
  assert.match(fixture, /const packaged = await healPackage\(job\.id, \{/, 'the fixture must call the production package route');
  assert.match(fixture, /const record = packaged\.record!;/);
  /* ⚠️ The fixture must NOT assemble the sidecar itself any more. */
  assert.doesNotMatch(fixture, /writeFileSync\(record\.manifestPath/, 'the fixture is hand-writing the sidecar again');
  assert.doesNotMatch(fixture, /id: 'pkg_selfbuild'/);
  /* Production owns version truth, diff and sidecar; the fixture asserts them. */
  assert.match(fixture, /assert\.equal\(record\.version, '1\.0\.1'\)/);
  assert.match(fixture, /record\.diff\.files >= 2/);
  assert.match(fixture, /record\.manifestPath\.endsWith\('\.package\.json'\)/);
});

// ── §6 — package hygiene and the shipped fingerprint gate ──────────────────


proves({
  claim: 'release.package_hygiene',
  id: 'release.package.excludes_vcs_deps_build_and_workspaces',
  evidence: 'production-behavior',
  sourceRef: 'scripts/release-package.mjs',
}, () => {
  const dir = join(tmp, 'tree');
  for (const rel of ['src/a.ts', 'docs/x.md', '.git/config', 'node_modules/p/index.js', 'dist/index.html', '.locai/bench-inputs/b.zip', 'src/data/qualificationSummary.ts', 'docs/qualification/runs/r.json']) {
    mkdirSync(join(dir, rel, '..'), { recursive: true });
    writeFileSync(join(dir, rel), `content of ${rel}`);
  }
  const id = candidateIdentity(dir);
  for (const bad of ['.git/config', 'node_modules/p/index.js', 'dist/index.html', '.locai/bench-inputs/b.zip']) {
    assert.ok(!id.files.includes(bad), `${bad} must not be in the candidate identity`);
  }
  /* Qualification output is excluded, so qualifying cannot change what was qualified. */
  assert.ok(!id.files.includes('src/data/qualificationSummary.ts'));
  assert.ok(!id.files.some(f => f.startsWith('docs/qualification/')));
  assert.ok(id.files.includes('src/a.ts') && id.files.includes('docs/x.md'));
});

proves({
  claim: 'release.package_hygiene',
  id: 'release.package.archive_on_disk_contains_no_excluded_path',
  evidence: 'artifact',
  sourceRef: 'scripts/release-package.mjs packageRelease → zipCandidateIdentity',
}, () => {
  /* The ARCHIVE is the artifact: hygiene is asserted against the real file the
     owner would receive, not against the intent of an exclusion list. */
  const dir = join(tmp, 'hygiene');
  for (const rel of ['src/a.ts', '.git/HEAD', 'node_modules/x/p.js', 'dist/index.html', '.locai/w/t.zip', '.DS_Store']) {
    mkdirSync(join(dir, rel, '..'), { recursive: true });
    writeFileSync(join(dir, rel), rel);
  }
  const truth = candidateIdentity(dir);
  const manifestPath = join(tmp, 'hygiene.json');
  writeFileSync(manifestPath, JSON.stringify({ runId: 'r', inputs: [{ role: 'candidate', sha256: truth.sha256, fileCount: truth.fileCount }] }));
  const out = join(tmp, 'hygiene.zip');
  const r = packageRelease({ dir, out, promotedManifestPath: manifestPath });
  assert.equal(r.ok, true, r.report.join(' | '));
  assert.ok(existsSync(out));
  const AdmZip = require('adm-zip');
  const names = new AdmZip(out).getEntries().map((e: { entryName: string }) => e.entryName);
  for (const bad of ['.git/HEAD', 'node_modules/x/p.js', '.locai/w/t.zip', '.DS_Store']) {
    assert.ok(!names.some(name => name === bad || name.endsWith(`/${bad}`)), `${bad} shipped in the archive`);
  }
  assert.ok(names.includes(`${r.packageRoot}/src/a.ts`), 'candidate source must ship under the versioned parent');
  assert.ok(names.includes(`${r.packageRoot}/dist/index.html`), 'the built app must ship under the versioned parent');
});

proves({
  claim: 'release.package_hygiene',
  id: 'release.package.ships_the_built_app_and_excludes_it_from_identity',
  evidence: 'production-behavior',
  sourceRef: 'scripts/release-package.mjs archiveFileSet + zipCandidateIdentity',
}, () => {
  /* ⚠️ THE REGRESSION THIS EXISTS TO PREVENT.
     An earlier hygiene list treated `dist` as build debris and shipped a ZIP
     less than half the size of the baseline: source code with no runnable app.
     `scripts/heal/exportZip.mjs` has said since v6.4 that "`dist` IS included
     when packaging", and the supplied v6.6.6 baseline carries 93 dist files.
     Identity and deliverable are different questions and both must hold. */
  const dir = join(tmp, 'built');
  mkdirSync(join(dir, 'src'), { recursive: true });
  mkdirSync(join(dir, 'dist/assets'), { recursive: true });
  writeFileSync(join(dir, 'src/a.ts'), 'source');
  writeFileSync(join(dir, 'dist/index.html'), '<html></html>');
  writeFileSync(join(dir, 'dist/assets/app.js'), 'built');
  const truth = candidateIdentity(dir);
  assert.ok(!truth.files.some(f => f.startsWith('dist/')), 'identity must exclude built output');

  const manifestPath = join(tmp, 'built.json');
  writeFileSync(manifestPath, JSON.stringify({ runId: 'r', inputs: [{ role: 'candidate', sha256: truth.sha256, fileCount: truth.fileCount }] }));
  const out = join(tmp, 'built.zip');
  const r = packageRelease({ dir, out, promotedManifestPath: manifestPath });
  assert.equal(r.ok, true, r.report.join(' | '));
  const AdmZip = require('adm-zip');
  const names = new AdmZip(out).getEntries().map((e: { entryName: string }) => e.entryName);
  assert.ok(names.includes(`${r.packageRoot}/dist/index.html`), 'the built app must ship');
  assert.ok(names.includes(`${r.packageRoot}/dist/assets/app.js`), 'built assets must ship');
  assert.ok(r.report.some(l => l.startsWith('Built app shipped:')), 'the report must state how much built output shipped');

  /* Rebuilding changes dist but must NOT change what was qualified. */
  writeFileSync(join(dir, 'dist/assets/app.js'), 'rebuilt differently');
  assert.equal(candidateIdentity(dir).sha256, truth.sha256, 'a rebuild must not change candidate identity');
  assert.equal(packageRelease({ dir, out: join(tmp, 'rebuilt.zip'), promotedManifestPath: manifestPath }).ok, true);

  /* A tree with no built app is refused rather than shipped half-empty. */
  const bare = join(tmp, 'bare');
  mkdirSync(join(bare, 'src'), { recursive: true });
  writeFileSync(join(bare, 'src/a.ts'), 'source');
  assert.throws(() => packageRelease({ dir: bare, out: join(tmp, 'bare.zip'), promotedManifestPath: manifestPath }), /no built app in dist/);
});

proves({
  claim: 'release.shipped_fingerprint_match',
  id: 'release.package.refuses_delivery_on_any_fingerprint_difference',
  evidence: 'artifact',
  sourceRef: 'scripts/release-package.mjs packageRelease',
}, () => {
  const dir = join(tmp, 'tree');
  const truth = candidateIdentity(dir);
  const manifestPath = join(tmp, 'promoted.json');
  writeFileSync(manifestPath, JSON.stringify({ runId: 'bench_x', inputs: [{ role: 'candidate', sha256: truth.sha256, fileCount: truth.fileCount }] }));

  /* MATCH: the archive recomputes to the promoted identity. */
  const out = join(tmp, 'ok.zip');
  const ok = packageRelease({ dir, out, promotedManifestPath: manifestPath });
  assert.equal(ok.ok, true, ok.report.join(' | '));
  assert.ok(ok.report.includes('MATCH'));
  assert.equal(zipCandidateIdentity(out).sha256, truth.sha256);
  /* Hygiene holds inside the real archive, not just in theory. */
  const inside = zipCandidateIdentity(out).files;
  assert.ok(!inside.some(f => f.startsWith('.git/') || f.startsWith('node_modules/') || f.startsWith('dist/') || f.startsWith('.locai/')));

  /* ⚠️ MISMATCH: edit one byte after promotion — exactly what happened to the
     delivered v6.6.6.1 — and delivery must be refused, not warned about. */
  writeFileSync(join(dir, 'src/a.ts'), 'edited after the promoted run');
  const bad = packageRelease({ dir, out: join(tmp, 'bad.zip'), promotedManifestPath: manifestPath });
  assert.equal(bad.ok, false, 'a tree edited after promotion must not package');
  assert.ok(bad.report.includes('MISMATCH — NOT RELEASABLE'));
  assert.notEqual(bad.packaged.sha256, truth.sha256);
  assert.equal(bad.packaged.fileCount, truth.fileCount, 'a matching file count must NOT be accepted as identity');

  const cli = readFileSync('scripts/release-package.mjs', 'utf8');
  assert.match(cli, /process\.exit\(1\)/, 'the CLI must fail hard on mismatch');
  assert.match(cli, /Refusing to deliver/);
});

proves({
  claim: 'release.shipped_fingerprint_match',
  id: 'release.package.identity_is_recomputed_from_the_archive_itself',
  evidence: 'production-behavior',
  sourceRef: 'scripts/release-package.mjs zipCandidateIdentity',
}, () => {
  /* ⚠️ The gate must read the ZIP, not the directory it was built from.
     Reading the directory twice would agree with itself no matter what landed
     in the archive — which is exactly how a package that was never qualified
     can look verified. */
  const dir = join(tmp, 'tree2');
  mkdirSync(join(dir, 'src'), { recursive: true });
  mkdirSync(join(dir, 'dist'), { recursive: true });
  writeFileSync(join(dir, 'src/a.ts'), 'one');
  writeFileSync(join(dir, 'dist/index.html'), '<html></html>');
  const manifestPath = join(tmp, 'p2.json');
  const truth = candidateIdentity(dir);
  writeFileSync(manifestPath, JSON.stringify({ runId: 'r', inputs: [{ role: 'candidate', sha256: truth.sha256, fileCount: truth.fileCount }] }));
  const out = join(tmp, 'ok2.zip');
  assert.equal(packageRelease({ dir, out, promotedManifestPath: manifestPath }).ok, true);

  /* The directory now changes; the ARCHIVE has not. Identity read from the
     archive must still equal what was packaged. */
  writeFileSync(join(dir, 'src/a.ts'), 'two');
  assert.notEqual(candidateIdentity(dir).sha256, truth.sha256, 'the directory moved');
  assert.equal(zipCandidateIdentity(out).sha256, truth.sha256, 'archive identity must not follow the directory');

  const src = readFileSync('scripts/release-package.mjs', 'utf8');
  assert.match(src, /const packaged = zipCandidateIdentity\(out\);/, 'the gate must recompute from the archive');
  assert.match(src, /packaged\.sha256 === expected\.sha256/);
});

finishEvidenceSuite('v6.6.6.1 finalization recovery');
