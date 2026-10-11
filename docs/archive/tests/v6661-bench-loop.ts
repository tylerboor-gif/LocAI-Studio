// ── tests/v6661-bench-loop.ts (v6.6.6.1 §8/§9/§10) ─────────────────────────
//
// The Test Bench ↔ Hub loop. Drives the production handoff module and the real
// launcher/UI wiring, and proves the four things that make the loop closable:
//
//   · a candidate can be something other than the tree the bench runs in;
//   · a run has an id, a state and an end;
//   · a red run hands its EVIDENCE to Hub, not a description of it;
//   · a green run can be nominated, and nothing can auto-promote it.
//
// $0. No launcher is started, no provider is called, no network is touched.

import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { proves, finishEvidenceSuite } from './support/evidence';
import {
  hasFixableFailures, buildRepairPacket, repairGoalFor,
  canNominateBaseline, nominateBaselineCandidate, recordNomination, promoteBaselineCandidate,
  type BaselineState,
} from '../src/utils/benchHandoff';
import type { QualificationManifest, QualificationPlanClaim } from '../src/utils/bench/types';

// ── a red run and a green run, shaped exactly as the grader produces them ──

const planClaim = (over: Partial<QualificationPlanClaim>): QualificationPlanClaim => ({
  id: 'x', planLine: 1, required: true, verdict: 'PROVEN',
  requiredEvidence: [], emittedEvidence: [], assertions: [], caseIds: [], reasons: [],
  ...over,
});

const manifest = (over: Partial<QualificationManifest> = {}): QualificationManifest => ({
  runId: 'bench_red', runAddressed: true, version: '6.6.6.1',
  baseline: 'v6.6.6.zip', candidate: 'candidate.zip', buildPlan: 'plan.md',
  generatedAt: new Date(0).toISOString(), profile: 'full-release',
  qualificationLevel: 'checkpoint',
  inputs: [
    { role: 'baseline', label: 'v6.6.6.zip', bytes: 1, sha256: 'b'.repeat(64), source: 'baseline.zip', present: true },
    { role: 'candidate', label: 'candidate.zip', bytes: 2, sha256: 'c'.repeat(64), source: '.locai/bench-inputs/candidate.zip', present: true, identityBasis: 'archive-bytes' },
    { role: 'build-plan', label: 'plan.md', bytes: 3, sha256: 'p'.repeat(64), source: 'plan.md', present: true },
  ],
  planCoverage: {
    authority: { label: 'plan.md', sha256: 'p'.repeat(64), claimManifestSha256: 'm'.repeat(64), parserVersion: 'locai-plan-claim-parser-1', release: '6.6.6.1' },
    accounted: 1, deferred: 0, total: 2, unaccounted: [], claims: [], integrity: [],
  },
  claims: [], tests: { name: 'full-release', passed: 1, failed: 1 },
  typecheck: 'pass', productionBuild: 'pass',
  deferments: [], ownerSmoke: [], liveCanaries: [], blockers: [],
  ...over,
});

const red = manifest({
  planCoverage: {
    authority: { label: 'plan.md', sha256: 'p'.repeat(64), claimManifestSha256: 'm'.repeat(64), parserVersion: 'locai-plan-claim-parser-1', release: '6.6.6.1' },
    accounted: 1, deferred: 0, total: 3,
    unaccounted: ['audio.worker_preflight (plan line 42) — not accounted for.'],
    integrity: ['Required claim `telemetry.roundtable` is declared by no bench case at all.'],
    claims: [
      planClaim({ id: 'audio.source_ui', planLine: 40, verdict: 'PROVEN', requiredEvidence: ['production-mount'], emittedEvidence: ['production-mount'] }),
      planClaim({
        id: 'audio.worker_preflight', planLine: 42, verdict: 'CONTRADICTED',
        requiredEvidence: ['production-callsite', 'production-behavior'],
        emittedEvidence: ['production-callsite'],
        reasons: ['assertion `audio.preflight.blocks_before_fetch` failed: fetch was called once.'],
        caseIds: ['audio-preflight'],
        assertions: [
          { id: 'audio.preflight.mounted', passed: true, claimId: 'audio.worker_preflight', evidenceKind: 'production-callsite', sourceRef: 'src/utils/hub.ts:1525', caseId: 'audio-preflight' },
          { id: 'audio.preflight.blocks_before_fetch', passed: false, claimId: 'audio.worker_preflight', sourceRef: 'src/utils/audioWorker.ts:70', detail: 'fetch was called once', caseId: 'audio-preflight' },
        ],
      }),
      planClaim({
        id: 'telemetry.roundtable', planLine: 55, verdict: 'UNPROVEN',
        requiredEvidence: ['production-callsite', 'production-behavior'], emittedEvidence: [],
        reasons: ['No assertion anywhere in this run names this claim, so nothing attempted to prove it.'],
      }),
    ],
  },
  claims: [
    { id: 'audio-preflight', title: 'Audio worker preflight', verdict: 'CONTRADICTED', evidence: [{ kind: 'command', ref: 'npm run test:audio', detail: 'exit 1' }], stdoutTail: 'FAIL audio.preflight.blocks_before_fetch', stderrTail: 'AssertionError: fetch was called once' },
    { id: 'typecheck', title: 'TypeScript typecheck passes', verdict: 'PROVEN', evidence: [{ kind: 'command', ref: 'npm run typecheck', detail: 'exit 0' }] },
  ],
});

const previous = manifest({
  runId: 'bench_prev',
  planCoverage: {
    ...red.planCoverage,
    integrity: [], unaccounted: [],
    claims: [
      planClaim({ id: 'audio.worker_preflight', planLine: 42, verdict: 'PROVEN' }),
      planClaim({ id: 'telemetry.roundtable', planLine: 55, verdict: 'UNPROVEN' }),
    ],
  },
});

const green = manifest({ runId: 'bench_green', qualificationLevel: 'release' });

// ── §10.5 — arbitrary candidate intake ─────────────────────────────────────

proves({
  claim: 'bench.candidate_intake',
  id: 'bench.candidate.is_not_hard_coded_to_the_current_tree',
  evidence: 'production-mount',
  sourceRef: 'src/pages/TestBench.tsx [data-candidate-intake]',
}, () => {
  const ui = readFileSync('src/pages/TestBench.tsx', 'utf8');
  /* The defect, exactly: `const candidate = '.'`. */
  assert.doesNotMatch(ui, /const candidate = '\.';/, 'the candidate is hard-coded to the working tree again');
  assert.match(ui, /data-candidate-intake/, 'candidate intake must be a mounted input');
  assert.match(ui, /const \[candidateFile, setCandidateFile\]/);
  assert.match(ui, /const candidate = useCurrentTree \? '\.' : \(candidateFile\?\.path \?\? ''\);/,
    'the candidate must be the staged file unless the convenience is chosen');
  /* §10.5 — the convenience survives, as a convenience. */
  assert.match(ui, /Use current LocAI tree/);
  /* Running is blocked when a candidate was chosen but not staged. */
  assert.match(ui, /\(!useCurrentTree && !candidateFile\)/);
});

proves({
  claim: 'bench.candidate_intake',
  id: 'bench.candidate.launcher_stages_it_through_the_existing_bounded_intake',
  evidence: 'production-behavior',
  sourceRef: 'scripts/dev-local.mjs /bench/intake',
}, () => {
  const launcher = readFileSync('scripts/dev-local.mjs', 'utf8');
  assert.match(launcher, /\['baseline', 'build-plan', 'candidate'\]\.includes\(role\)/,
    'candidate must be an accepted staged role');
  /* §10.5 — "Use existing safe source/staging architecture." No second path:
     the same size cap, the same filename sanitiser, the same content hash, the
     same bounded directory. */
  const intake = launcher.slice(launcher.indexOf("'/bench/intake'"), launcher.indexOf("'/dependency/acquire'"));
  assert.match(intake, /replace\(\/\[\^A-Za-z0-9\._-\]\+\/g, '_'\)/, 'filenames must still be sanitised');
  assert.match(intake, /120 \* 1024 \* 1024/, 'the existing size ceiling must still apply');
  assert.match(intake, /createHash\('sha256'\)/, 'staged inputs must still be identified by content hash');
  assert.match(intake, /join\(SELF_ROOT, '\.locai', 'bench-inputs'\)/, 'staging must stay in the bounded directory');
  /* And the runner still refuses anything outside the tree. */
  assert.match(launcher, /Bench inputs must stay inside this LocAI tree/);
});

// ── §10.6 — run lifecycle ──────────────────────────────────────────────────

proves({
  claim: 'bench.candidate_intake',
  id: 'bench.run.has_an_id_a_state_and_an_end',
  evidence: 'production-behavior',
  sourceRef: 'scripts/dev-local.mjs /bench/run + /bench/status, src/App.tsx trackBenchRun',
}, () => {
  const launcher = readFileSync('scripts/dev-local.mjs', 'utf8');
  /* Starting a run returns immediately with a token rather than blocking. */
  assert.match(launcher, /return json\(202, \{ started: true, token, startedAt: record\.startedAt \}\);/);
  assert.match(launcher, /url\.pathname === '\/bench\/status'/);
  assert.match(launcher, /state: 'running'/);
  /* ⚠️ A REFUSED GATE IS NOT A FAILED RUN. The launcher decides `done` from
     whether an immutable manifest was written, never from the exit code — the
     bench exits non-zero whenever the gate refuses, which is the normal and
     expected outcome of qualifying a candidate that is not ready. */
  assert.match(launcher, /record\.state = record\.manifest \? 'done' : 'failed';/);
  assert.doesNotMatch(launcher, /record\.state = code === 0 \? 'done'/);

  const app = readFileSync('src/App.tsx', 'utf8');
  assert.match(app, /\/launcher\/bench\/status\?token=/, 'the browser must poll the run');
  assert.match(app, /if \(status\.state !== 'running'\)/, 'the browser must detect the end');
  assert.match(app, /prev\.some\(r => r\.runId === status\.manifest!\.runId\)/,
    'polling must not be able to duplicate a stored run');

  const ui = readFileSync('src/pages/TestBench.tsx', 'utf8');
  assert.match(ui, /data-live-run/, 'the tracked run must be visible');
  assert.match(ui, /live\.runId \?\? live\.token/, 'the run must show its id while it runs');
  assert.match(ui, /A refused gate is not a failed run/);
});

// ── §8 — Send to Hub for Fix ───────────────────────────────────────────────

proves({
  claim: 'bench.fix_pass',
  id: 'bench.fix.offered_only_when_something_is_fixable',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/benchHandoff.ts hasFixableFailures',
}, () => {
  assert.equal(hasFixableFailures(red), true);
  assert.equal(hasFixableFailures(green), false,
    'a clean run must not offer a repair job that could not succeed');
  /* A run whose only outstanding item is an owner smoke is not model-fixable. */
  const smokeOnly = manifest({
    ownerSmoke: ['Aesthetics of the report surface'],
    planCoverage: { ...green.planCoverage, claims: [planClaim({ id: 'bench.visual_contract', verdict: 'OWNER_SMOKE' })] },
  });
  assert.equal(hasFixableFailures(smokeOnly), false);
});

proves({
  claim: 'bench.fix_pass',
  id: 'bench.fix.packet_carries_the_evidence_not_a_description_of_it',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/benchHandoff.ts buildRepairPacket',
}, () => {
  const packet = buildRepairPacket(red, { previous });

  /* §8.2 — "The owner should not manually reconstruct the failure." */
  assert.equal(packet.failedRunId, 'bench_red');
  assert.equal(packet.candidate.sha256, 'c'.repeat(64));
  assert.equal(packet.candidate.identityBasis, 'archive-bytes');
  assert.equal(packet.buildPlan.sha256, 'p'.repeat(64));
  assert.equal(packet.buildPlan.claimManifestSha256, 'm'.repeat(64));
  assert.deepEqual(packet.claims.map(c => c.id), ['audio.worker_preflight', 'telemetry.roundtable']);

  /* The failing assertion travels with its SOURCE REFERENCE — that is what
     lets a repair job open the right file instead of rediscovering it. */
  assert.equal(packet.failingAssertions.length, 1);
  assert.deepEqual(packet.failingAssertions[0], {
    claimId: 'audio.worker_preflight',
    assertionId: 'audio.preflight.blocks_before_fetch',
    sourceRef: 'src/utils/audioWorker.ts:70',
    detail: 'fetch was called once',
    caseId: 'audio-preflight',
  });
  /* §6 (recovery) — the real output travels, not just the exit code. */
  assert.deepEqual(packet.failingCases, [{
    caseId: 'audio-preflight', verdict: 'CONTRADICTED',
    command: 'npm run test:audio', exitCode: 1,
    stdout: 'FAIL audio.preflight.blocks_before_fetch',
    stderr: 'AssertionError: fetch was called once',
  }]);
  assert.deepEqual(packet.integrity, red.planCoverage.integrity);

  /* §8.2 — regression classification against the previous run. */
  assert.equal(packet.claims.find(c => c.id === 'audio.worker_preflight')!.regression, 'new-regression');
  assert.equal(packet.claims.find(c => c.id === 'telemetry.roundtable')!.regression, 'inherited-defect');

  /* §8.2 — prior build lineage, so a repair of a repair is traceable. */
  const second = buildRepairPacket(red, { previous, lineage: packet.lineage });
  assert.deepEqual(second.lineage, ['bench_red', 'bench_red']);
});

proves({
  claim: 'bench.fix_pass',
  id: 'bench.fix.repair_plan_is_bounded_to_the_failed_claims',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/benchHandoff.ts repairGoalFor',
}, () => {
  const goal = repairGoalFor(buildRepairPacket(red, { previous }));
  /* §8.3 — "Do not regenerate the whole release unnecessarily." */
  assert.match(goal, /Fix ONLY the claims below/);
  assert.match(goal, /Do not rewrite parts of the release that already qualify/);
  assert.match(goal, /## audio\.worker_preflight — CONTRADICTED \(plan line 42, new regression\)/);
  assert.match(goal, /## telemetry\.roundtable — UNPROVEN/);
  assert.match(goal, /failing assertion `audio\.preflight\.blocks_before_fetch` at src\/utils\/audioWorker\.ts:70: fetch was called once/);
  assert.match(goal, /`npm run test:audio` → CONTRADICTED \(exit 1\)/);
  assert.match(goal, /AssertionError: fetch was called once/, 'the failing output must reach the repair planner');
  assert.match(goal, /## Grader integrity failures/);
  assert.match(goal, /defects in the MEASUREMENT/);
  /* A claim that already qualified is NOT in the repair scope. */
  assert.doesNotMatch(goal, /audio\.source_ui/);
});

proves({
  claim: 'bench.fix_pass',
  id: 'bench.fix.creates_an_owner_approved_job_never_an_autonomous_loop',
  evidence: 'production-mount',
  sourceRef: 'src/pages/TestBench.tsx [data-send-to-hub] + src/App.tsx sendBenchRunToHub',
}, () => {
  const ui = readFileSync('src/pages/TestBench.tsx', 'utf8');
  assert.match(ui, /data-send-to-hub/, 'the fix-pass action must be mounted');
  assert.match(ui, /⇢ Send to Hub for Fix/);
  assert.match(ui, /nothing repairs itself/);

  const app = readFileSync('src/App.tsx', 'utf8');
  const fn = app.slice(app.indexOf('const sendBenchRunToHub'), app.indexOf('const nominateBenchBaseline'));
  assert.match(fn, /buildRepairPacket\(m, \{ previous/);
  assert.match(fn, /goal: repairGoalFor\(packet\)/);
  /* ⚠️ §8.4 — NO UNBOUNDED AUTONOMOUS REPAIR LOOP. It seeds the composer; it
     does not plan, approve or run. Every one of those is a separate owner act. */
  assert.match(fn, /setHubSeed\(\{/);
  assert.doesNotMatch(fn, /planJob\(/);
  assert.doesNotMatch(fn, /runJob\(/);
  assert.doesNotMatch(fn, /approvePlanRevision\(/);

  const handoff = readFileSync('src/utils/benchHandoff.ts', 'utf8');
  assert.doesNotMatch(handoff, /setInterval|setTimeout/, 'the handoff module must not schedule anything');
});

// ── §9 — Baseline Candidate ────────────────────────────────────────────────

proves({
  claim: 'bench.baseline_candidate',
  id: 'bench.baseline.only_a_run_that_passed_may_be_nominated',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/benchHandoff.ts canNominateBaseline',
}, () => {
  assert.equal(canNominateBaseline(green, true).ok, true);
  assert.match(canNominateBaseline(green, false).reason!, /did not pass its release gate/);
  /* A checkpoint qualification is real evidence and still not a baseline. */
  assert.match(canNominateBaseline(red, true).reason!, /checkpoint qualification, not a release one/);
  const anonymous = manifest({
    qualificationLevel: 'release',
    inputs: green.inputs.map(i => (i.role === 'candidate' ? { ...i, sha256: '', present: false } : i)),
  });
  assert.match(canNominateBaseline(anonymous, true).reason!, /no candidate identity/);
});

proves({
  claim: 'bench.baseline_candidate',
  id: 'bench.baseline.nomination_does_not_replace_the_accepted_baseline',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/benchHandoff.ts nominateBaselineCandidate + promoteBaselineCandidate',
}, () => {
  const accepted = { ...nominateBaselineCandidate(green, 1), id: 'bc_incumbent', promotionState: 'accepted' as const };
  let state: BaselineState = { accepted, candidates: [accepted] };

  /* A NEW nomination arrives. The accepted baseline must not move. */
  const nominee = nominateBaselineCandidate(manifest({ runId: 'bench_new', qualificationLevel: 'release' }), 2);
  state = recordNomination(state, nominee);
  assert.equal(state.accepted!.id, 'bc_incumbent', 'nominating must never promote');
  assert.equal(state.candidates.length, 2);
  assert.equal(state.candidates[0].promotionState, 'nominated');

  /* Pressing the button twice is one opinion, not two rows. */
  assert.equal(recordNomination(state, nominateBaselineCandidate(manifest({ runId: 'bench_new', qualificationLevel: 'release' }), 3)).candidates.length, 2);

  /* §9.3 — promotion is explicit, and supersedes rather than deletes. */
  const promoted = promoteBaselineCandidate(state, nominee.id, 4);
  assert.equal(promoted.ok, true);
  assert.equal(promoted.state.accepted!.id, nominee.id);
  assert.equal(promoted.state.accepted!.promotionState, 'accepted');
  assert.equal(promoted.state.accepted!.promotedAt, 4);
  assert.equal(promoted.state.candidates.find(c => c.id === 'bc_incumbent')!.promotionState, 'superseded');

  /* Nothing reaches promotion except by candidate id. */
  assert.match(promoteBaselineCandidate(promoted.state, 'bc_nonexistent').reason!, /no longer exists/);
  assert.match(promoteBaselineCandidate(promoted.state, nominee.id).reason!, /already the accepted baseline/);
});

proves({
  claim: 'bench.baseline_candidate',
  id: 'bench.baseline.action_is_mounted_and_says_it_is_a_nomination',
  evidence: 'production-mount',
  sourceRef: 'src/pages/TestBench.tsx [data-mark-baseline]',
}, () => {
  const ui = readFileSync('src/pages/TestBench.tsx', 'utf8');
  assert.match(ui, /data-mark-baseline/);
  assert.match(ui, /◆ Mark as Baseline Candidate/);
  assert.match(ui, /It does not replace the accepted baseline/);
  assert.match(ui, /a later failed candidate can never overwrite it/);
  /* The control is unavailable unless the run may actually be nominated. */
  assert.match(ui, /disabled=\{!onNominateBaseline \|\| !nomination\.ok \|\| !!already\}/);

  /* And nothing in the app auto-promotes on run completion. */
  const app = readFileSync('src/App.tsx', 'utf8');
  assert.doesNotMatch(app, /promoteBaselineCandidate/,
    'promotion must be an explicit owner act, never wired to a run finishing');
});

finishEvidenceSuite('v6.6.6.1 Test Bench candidate intake, run lifecycle, fix pass and baseline candidate');
