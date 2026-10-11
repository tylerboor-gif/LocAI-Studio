// ── tests/v6661-selfbuild.ts (v6.6.6.1 §19, §A3) — THE SELF-BUILD GOLDEN FIXTURE ─
//
//   source intake → Build Input Receipt → Build From Plan → production Planner
//   parser/schema → claim→task coverage → approval gate → real contained
//   worker/tool path → failing deterministic check → repair → passing check →
//   Test Bench grader → candidate package → original source hash unchanged
//
// ⚠️ NOTHING IS CONSTRUCTED DIRECTLY. `runTurn` is mocked — that is the only
// mock — and what it returns still goes through `planJob`'s real recovery,
// schema validation, coverage computation and `approvePlanRevision`'s gate.
// The edit goes through the real `workspace_edit` tool on the real staged
// copy. Verification is the real `npm test` in the contained workspace. The
// grader is the real `gradePlan` over packets the fixture's own test emitted.
// The package is the real `exportZip`. There is no `a - b → a + b` helper.
//
// $0: no provider, no network.

import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, existsSync, writeFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import 'fake-indexeddb/auto';
import { proves, provesAsync, finishEvidenceSuite } from './support/evidence';
import * as S from '../scripts/heal/session.mjs';
import { packageCandidate } from '../scripts/heal/packageCandidate.mjs';
import { FIXTURE_BUG } from '../scripts/make-selfheal-fixture.mjs';
import { setHealTransport, healStageZip, healStageRoot, healApproveProfile, healVerify, healExport, healPackage } from '../src/utils/healClient';
import { intakePrepared } from '../src/utils/sourceIntake';
import {
  ensureJobsLoaded, setJobs, getJobs, newJobForProject, patchJob, planJob, approvePlanRevision, runJob,
  claimCoverageFor, planApprovalBlockers, settleJobCompletion, recordBuildFromPlanQualification, completeBuildFromPlan,
  resumeTaskWith, type HubEngineDeps, type HubJob,
} from '../src/utils/hub';
import { parseBuildPlanClaims } from '../src/utils/bench/planClaims';
import { freezePlanReceipt, sha256Hex } from '../src/utils/bench/receipts';
import { gradePlan } from '../src/utils/bench/planGrading';
import { runBenchCommand } from '../src/utils/bench/runner';
import { __resetLedgersForTests, loadLedger, peekLedger, latestAttempt } from '../src/utils/buildLedger';
import { candidatePackageGaps } from '../src/utils/candidatePackage';
import type { SpeakerRunArgs } from '../src/components/RoundtableWorkspace';

(globalThis as { window?: unknown }).window ??= globalThis;
await ensureJobsLoaded();

const FIXTURE = 'tests/fixtures/LocAI-SelfHeal-Smoke.zip';
const originalZip = readFileSync(FIXTURE);
const originalSha = createHash('sha256').update(originalZip).digest('hex');
const tmp = mkdtempSync(join(tmpdir(), 'locai-selfbuild-'));
const WS = join(tmp, 'ws');
/* A deterministic repository ROOT standing in for `self`: the same content the
   fixture ZIP carries, on disk, registered as a repo root. */
const FIXTURE_ROOT = join(tmp, 'registered-root');
(() => {
  const AdmZipSync = requireZip();
  new AdmZipSync(originalZip).extractAllTo(FIXTURE_ROOT, true);
})();
function requireZip() { return require('adm-zip'); }

/* In-process heal transport: the REAL session module, no HTTP. */
setHealTransport(async (path, init) => {
  const [name, query] = path.split('?');
  const qs = new URLSearchParams(query ?? '');
  const body = init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : {};
  const ws = S.codeWorkspace(WS, String(body.jobId ?? qs.get('jobId')))!;
  const out = async (): Promise<unknown> => {
    switch (name) {
      case 'status': return S.status(ws);
      case 'diff': return S.diff(ws);
      case 'stage': {
        const src = body.source as { kind: string; base64?: string; rootId?: string };
        /* §A13 — the CANONICAL self-build entrance: a REGISTERED REPOSITORY
           ROOT staged into a contained workspace by the existing authority.
           `FIXTURE_ROOT` stands in for `self` so the fixture never edits or
           tests against the live LocAI tree. ZIP intake stays supported and is
           exercised below; both converge on the same contained path. */
        if (src.kind === 'root') {
          return S.stage(ws, { kind: 'root', path: FIXTURE_ROOT, rootId: String(src.rootId), label: 'LocAI (This Repo) [fixture]' }, { replace: !!body.replace });
        }
        return S.stage(ws, { kind: 'zip', buffer: Buffer.from(String(src.base64), 'base64'), name: 'LocAI-SelfHeal-Smoke.zip' }, { replace: !!body.replace });
      }
      case 'profile': return S.approveProfile(ws, body as never);
      case 'tool': return S.tool(ws, String(body.name), (body.args ?? {}) as never, { canWrite: body.canWrite === true, taskId: body.taskId as string });
      case 'verify': return S.verify(ws, { first: (body.first ?? []) as string[] });
      case 'export': return S.exportZip(ws, { version: body.version as string });
      /* §5 (recovery) — the PRODUCTION package route, exercised by the golden
         fixture exactly as Hub calls it. The fixture no longer assembles the
         sidecar itself; production owns export, diff, version truth and the
         sidecar, and the fixture asserts what production produced. */
      case 'package': return packageCandidate(S, ws!, body, {});
      default: return { ok: false, error: `unknown ${name}` };
    }
  };
  return { ok: true, body: await out() as Record<string, unknown> };
});

/* §5 (recovery) — the fixture no longer keeps a copy of the package route. It
   calls the SAME production function the launcher calls, through the same heal
   transport, so a divergence between fixture and product is impossible. */
const connections = ['anthropic', 'kimi'].map(id => ({ id, credentialPresent: true, configComplete: true, configValues: {} })) as never;
const roles = [
  { id: 'lead', name: 'Lead', icon: 'L', kind: 'lead', provider: 'anthropic', model: 'claude-sonnet-5', canWrite: false, tools: {}, ceilingUsd: 0, brief: 'Plan.' },
  { id: 'impl', name: 'Implementer', icon: 'I', kind: 'worker', provider: 'kimi', model: 'kimi-k3', canWrite: true, tools: {}, ceilingUsd: 0, brief: 'Build.' },
];
const J = (id: string) => getJobs().find(j => j.id === id)!;

/* The Lead's reply is a fixed string — deterministic — but it is a REPLY: prose
   around a fenced plan whose tasks declare the plan's claim ids. It enters the
   production recovery parser like any paid response would. */
const LEAD_REPLY = 'Here is the plan.\n\n```json\n' + JSON.stringify({ tasks: [
  { title: 'Fix add', detail: 'Make add return a + b so npm test passes.', role: 'impl', dependsOn: [], claims: ['math.add_correct'] },
  { title: 'Note the fix', detail: 'Append a 1.0.1 entry to CHANGELOG.md.', role: 'impl', dependsOn: ['Fix add'], claims: ['docs.changelog'] },
  /* Version truth is part of the package boundary (§11): the candidate must
     DECLARE the release it is. A task with no claim is legitimate — not every
     task is a promise. */
  { title: 'Bump version', detail: 'Set package.json version to 1.0.1.', role: 'impl', dependsOn: ['Note the fix'] },
] }) + '\n```\nDone.';

function makeDeps(onWorker: (a: SpeakerRunArgs, n: { calls: number }) => Promise<void>) {
  const state = { calls: 0 };
  const deps = {
    onSpend: () => {}, getConnections: () => connections,
    runTurn: async (a: SpeakerRunArgs) => {
      const user = String(a.messages?.[0]?.content ?? '');
      if (/Produce a plan as JSON ONLY/.test(user)) { a.onCost?.(0.01); a.onChunk?.(LEAD_REPLY); a.onFinishReason?.('stop'); return; }
      if (/The crew finished/.test(user)) { a.onChunk?.('closing review'); a.onFinishReason?.('stop'); return; }
      state.calls++;
      await onWorker(a, state);
    },
  } as unknown as HubEngineDeps;
  return { deps, state };
}

// ── §19.2 — the chain, step by step, through production ────────────────────

let job!: HubJob;
let planReceiptSha = '';

await provesAsync({
  claim: 'selfbuild.product_path',
  id: 'selfbuild.chain.intake_plan_receipt_planner_coverage_approval_and_bir',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/hub.ts planJob + approvePlanRevision, real heal session stage',
}, async () => {
  __resetLedgersForTests();
  // 1 — source intake: the supplied fixture ZIP, staged by the real session.
  const draft = newJobForProject('Self-build smoke', null, 'Build release 1.0.1 of the smoke repository against BUILD_PLAN.md.', { output: 'job', maxRepairs: 2, jobCeilingUsd: 5, compactAtEnd: false, reviewPolicy: 'off' });
  draft.roles = roles as never;
  draft.codeJob = { mode: 'fix', source: { kind: 'zip', name: 'LocAI-SelfHeal-Smoke.zip' } as never };
  setJobs(prev => [...prev, draft]);
  job = draft;
  /* §A13 — canonical entrance: the registered repository root, through the
     production `intakePrepared` → `healStageRoot` path. */
  const intake = await intakePrepared(job.id, { id: 'self', label: 'LocAI (This Repo)' });
  assert.equal(intake.ok, true, intake.error);
  const staged = { ok: true, baseFingerprint: intake.snapshot!.fingerprint, files: intake.snapshot!.fileCount };
  assert.equal(intake.snapshot!.kind, 'prepared', 'the snapshot must record a prepared repository root');
  const prof = await healApproveProfile(job.id, ['test'], []);
  assert.equal(prof.ok, true);
  patchJob(job.id, j => ({ codeJob: { ...j.codeJob!, staged: { at: Date.now(), baseFingerprint: String(staged.baseFingerprint), files: Number(staged.files) }, profile: prof.profile, dependencies: { status: 'ready', detail: '' } } }));

  // 2 — the frozen plan is THE plan file inside the staged copy, parsed by the production parser.
  const ws = S.codeWorkspace(WS, job.id)!;
  const planMd = readFileSync(join(ws.repo, 'BUILD_PLAN.md'), 'utf8');
  const manifest = parseBuildPlanClaims(planMd);
  assert.equal(manifest.claims.length, 2);
  const receipt = await freezePlanReceipt({ path: 'BUILD_PLAN.md', markdownBytes: planMd.length, markdownSha256: await sha256Hex(planMd), manifest });
  planReceiptSha = receipt.sha256;
  patchJob(job.id, j => ({ settings: { ...j.settings, buildPlan: receipt } }));

  // 3 — production planner: the mocked reply goes through recovery, schema, coverage.
  const { deps } = makeDeps(async () => {});
  await planJob(deps, job.id);
  const planned = J(job.id);
  assert.equal(planned.status, 'planned', planned.log.at(-1)?.text);
  assert.equal(planned.tasks.length, 3, 'fix, changelog, version bump');
  assert.deepEqual(planned.tasks[0].claimIds, ['math.add_correct']);
  assert.equal(planned.claimCoverage?.mapped, 2); assert.equal(planned.claimCoverage?.requiredTotal, 2);
  const cov = claimCoverageFor(planned)!;
  assert.deepEqual(cov.unmapped, []);
  assert.deepEqual(planApprovalBlockers(planned), []);

  // 4 — approval mints the Build Input Receipt bound to the staged fingerprint.
  approvePlanRevision(job.id);
  const approved = J(job.id);
  assert.ok(approved.consentAt);
  assert.equal(approved.buildInputReceipt?.sourceFingerprint, String(staged.baseFingerprint));
  assert.equal(approved.buildInputReceipt?.buildPlanSha256, receipt.sha256);
  assert.equal(approved.buildInputReceipt?.claimManifestSha256, receipt.claimManifestSha256);
});

await provesAsync({
  claim: 'selfbuild.product_path',
  id: 'selfbuild.chain.contained_edit_failing_check_repair_passing_check',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/hub.ts runJob → workspace tools → heal verify (real npm test)',
}, async () => {
  const ws = S.codeWorkspace(WS, job.id)!;
  // 5 — failing deterministic check BEFORE any edit: the real npm test on the staged copy.
  const before = await healVerify(job.id, ['test']);
  assert.equal(before.passed, false, 'the fixture must fail before repair');

  // 6/7 — the real worker path: the worker edits through workspace_edit, LocAI
  //       runs the approved profile (code-profile check) after the task settles.
  const { deps, state } = makeDeps(async (a, n) => {
    await a.onFileTool!('workspace_read', { path: 'math.js' });
    if (n.calls === 1) {
      await a.onFileTool!('workspace_edit', { path: 'math.js', old_text: FIXTURE_BUG.broken, new_text: FIXTURE_BUG.fixed });
      a.onChunk?.('add fixed');
    } else if (n.calls === 2) {
      await a.onFileTool!('workspace_read', { path: 'CHANGELOG.md' });
      await a.onFileTool!('workspace_edit', { path: 'CHANGELOG.md', old_text: '## 1.0.0', new_text: '## 1.0.1\n\n- add returns a + b\n\n## 1.0.0' });
      a.onChunk?.('changelog noted');
    } else {
      await a.onFileTool!('workspace_read', { path: 'package.json' });
      await a.onFileTool!('workspace_edit', { path: 'package.json', old_text: '"version": "1.0.0"', new_text: '"version": "1.0.1"' });
      a.onChunk?.('version bumped');
    }
    a.onCost?.(0.02); a.onFinishReason?.('stop');
  });
  await runJob(deps, job.id);
  assert.equal(state.calls, 3, 'all three tasks ran through the real worker path');
  assert.equal(readFileSync(join(ws.repo, 'math.js'), 'utf8').includes(FIXTURE_BUG.fixed), true, 'the contained copy was edited by the tool');
  const after = await healVerify(job.id, ['test']);
  assert.equal(after.passed, true, 'the real npm test passes after repair');
  // The Build Ledger recorded the edit with a workspace fingerprint (existing machinery).
  await loadLedger(job.id);
  const t1 = J(job.id).tasks[0].id;
  assert.ok(peekLedger(job.id)!.tasks[t1].filesChanged.includes('math.js'));
});

let runId = '';
await provesAsync({
  claim: 'selfbuild.product_path',
  id: 'selfbuild.chain.grader_reaches_release_from_the_fixtures_own_evidence',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/bench/runner.ts + planGrading.ts over the contained npm test',
}, async () => {
  // 8 — Test Bench: the bench runner executes the fixture's test inside the
  //     contained copy; the fixture's test emits its packets; the production
  //     grader scores the fixture's frozen plan.
  const ws = S.codeWorkspace(WS, job.id)!;
  /* The fixture's `npm test` script is `node test.js`; the bench runner executes
     exactly that deterministic check inside the contained copy. */
  const result = runBenchCommand('fixture-test', [process.execPath, 'test.js'], ws.repo);
  assert.equal(result.verdict, 'PROVEN', result.stderr);
  assert.equal(result.assertions.filter(a => a.passed).length, 2);
  const planMd = readFileSync(join(ws.repo, 'BUILD_PLAN.md'), 'utf8');
  const manifest = parseBuildPlanClaims(planMd);
  const receipt = J(job.id).settings.buildPlan!;
  const grade = gradePlan({
    planReceipt: receipt, manifest, planMarkdown: planMd,
    assertions: result.assertions, ranCaseIds: ['fixture-test'],
    declaredCases: [{ id: 'fixture-test', intendsClaims: ['math.add_correct', 'docs.changelog'] }],
    inputs: [
      { role: 'baseline', label: 'LocAI-SelfHeal-Smoke.zip', bytes: originalZip.length, sha256: originalSha, source: FIXTURE, present: true },
      { role: 'candidate', label: 'staged copy', bytes: 0, sha256: J(job.id).codeJob!.staged!.baseFingerprint, source: ws.repo, present: true, identityBasis: 'tree-fingerprint' },
      { role: 'build-plan', label: 'BUILD_PLAN.md', bytes: planMd.length, sha256: receipt.sha256, source: 'BUILD_PLAN.md', present: true },
    ],
  });
  assert.deepEqual(grade.coverage.integrity, []);
  assert.deepEqual(grade.coverage.unaccounted, []);
  assert.equal(grade.level, 'release', grade.reasons.join(' '));
  runId = `bench_selfbuild_${Date.now().toString(36)}`;
  // 9 — the job records the run and moves to qualified-green through production.
  settleJobCompletion(job.id);
  assert.equal(J(job.id).buildFromPlanStage, 'implemented', 'tasks settling is not Complete');
  assert.notEqual(J(job.id).status, 'done');
  recordBuildFromPlanQualification(job.id, { runId, level: 'release', gate: 'PASS', accounted: grade.coverage.accounted, total: grade.coverage.total, unaccounted: 0, at: Date.now() });
  assert.equal(J(job.id).buildFromPlanStage, 'qualified-green');
});

await provesAsync({
  claim: 'selfbuild.candidate_package',
  id: 'selfbuild.chain.exportzip_sidecar_and_original_hash_unchanged',
  evidence: 'artifact',
  sourceRef: 'scripts/heal/session.mjs exportZip + hub.ts completeBuildFromPlan',
}, async () => {
  // 10 — the candidate package, through the PRODUCTION route.
  const ws = S.codeWorkspace(WS, job.id)!;
  const j = J(job.id);
  const packaged = await healPackage(job.id, {
    version: '1.0.1',
    buildInputReceipt: j.buildInputReceipt!,
    claimManifest: { sha256: j.settings.buildPlan!.claimManifestSha256, release: '1.0.1', parserVersion: j.settings.buildPlan!.parserVersion, claims: 2 },
    qualification: { runId, level: 'release', gate: 'PASS', accounted: 2, total: 2, unaccounted: 0 },
  });
  assert.equal(packaged.ok, true, packaged.error);
  const record = packaged.record!;
  /* Production produced the ZIP, hashed it, read the version from the
     candidate's own package.json, counted the diff and wrote the sidecar. */
  assert.ok(record.zip.sha256.length === 64);
  assert.equal(record.version, '1.0.1');
  assert.ok(record.docs.changelog === 'CHANGELOG.md');
  assert.ok(record.manifestPath.endsWith('.package.json'));
  assert.ok(record.diff.files >= 2, 'the diff artifact must reflect the two edited files');
  const zipPath = record.zip.path;
  const zipBytes = readFileSync(zipPath);
  assert.equal(createHash('sha256').update(zipBytes).digest('hex'), record.zip.sha256);
  assert.deepEqual(candidatePackageGaps(record), []);
  const done = completeBuildFromPlan(job.id, record);
  assert.equal(done.ok, true, done.reason);
  assert.equal(J(job.id).status, 'done');
  assert.equal(J(job.id).buildFromPlanStage, 'packaged');
  assert.ok(existsSync(record.manifestPath), 'the sidecar qualification receipt exists beside the ZIP');
  assert.ok(readdirSync(ws.artifacts).some(n => n.endsWith('.package.json')));
  /* The candidate ZIP contains the FIXED source and the changelog entry. */
  const AdmZip = (await import('adm-zip')).default;
  const entries = new AdmZip(zipBytes).getEntries().map(e => e.entryName);
  const mathEntry = new AdmZip(zipBytes).getEntries().find(e => e.entryName.endsWith('math.js'))!;
  assert.ok(mathEntry.getData().toString('utf8').includes(FIXTURE_BUG.fixed));
  assert.ok(entries.some(e => e.endsWith('CHANGELOG.md')));
  // 11 — the original source is UNCHANGED.
  assert.equal(createHash('sha256').update(readFileSync(FIXTURE)).digest('hex'), originalSha, 'the supplied fixture ZIP must be byte-identical');
  assert.ok(readFileSync(join(ws.base, 'math.js'), 'utf8').includes(FIXTURE_BUG.broken), 'the staged base snapshot is untouched');
});

// ── §19.4 — resume the SAME durable lineage ───────────────────────────────

await provesAsync({
  claim: 'selfbuild.resume',
  id: 'selfbuild.resume.same_job_same_workspace_same_ledger_after_interruption',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/hub.ts runJob/resumeTaskWith + buildLedger (existing machinery)',
}, async () => {
  __resetLedgersForTests();
  const draft = newJobForProject('Self-build resume', null, 'Build release 1.0.1 of the smoke repository against BUILD_PLAN.md.', { output: 'job', maxRepairs: 2, jobCeilingUsd: 5, compactAtEnd: false, reviewPolicy: 'off' });
  draft.roles = roles as never;
  draft.codeJob = { mode: 'fix', source: { kind: 'zip', name: 'LocAI-SelfHeal-Smoke.zip' } as never };
  setJobs(prev => [...prev, draft]);
  const staged = await healStageZip(draft.id, { name: 'LocAI-SelfHeal-Smoke.zip', base64: originalZip.toString('base64') });
  const prof = await healApproveProfile(draft.id, ['test'], []);
  patchJob(draft.id, j => ({ codeJob: { ...j.codeJob!, staged: { at: Date.now(), baseFingerprint: String(staged.baseFingerprint), files: Number(staged.files) }, profile: prof.profile, dependencies: { status: 'ready', detail: '' } } }));
  const ws = S.codeWorkspace(WS, draft.id)!;
  const planMd = readFileSync(join(ws.repo, 'BUILD_PLAN.md'), 'utf8');
  const receipt = await freezePlanReceipt({ path: 'BUILD_PLAN.md', markdownBytes: planMd.length, markdownSha256: await sha256Hex(planMd), manifest: parseBuildPlanClaims(planMd) });
  patchJob(draft.id, j => ({ settings: { ...j.settings, buildPlan: receipt } }));

  let resumePacket = '';
  const { deps, state } = makeDeps(async (a, n) => {
    await a.onFileTool!('workspace_read', { path: 'math.js' });
    if (n.calls === 1) {
      /* Edit lands, then the worker is interrupted at a durable checkpoint. */
      await a.onFileTool!('workspace_edit', { path: 'math.js', old_text: FIXTURE_BUG.broken, new_text: FIXTURE_BUG.fixed });
      a.onCost?.(0.02);
      throw new Error('429 usage limit exceeded for this model');
    }
    if (n.calls === 2) resumePacket = String(a.messages?.[0]?.content ?? '');
    a.onChunk?.('resumed and finished'); a.onFinishReason?.('stop');
  });
  await planJob(deps, draft.id);
  approvePlanRevision(draft.id);
  const bir = J(draft.id).buildInputReceipt!;
  await runJob(deps, draft.id);

  const t1 = J(draft.id).tasks[0].id;
  const ledger = peekLedger(draft.id)!.tasks[t1];
  assert.equal(ledger.lease.state, 'paused');
  assert.equal(latestAttempt(ledger)!.interruption, 'usage-limit');
  assert.ok(ledger.workspaceFingerprint, 'the durable checkpoint carries the workspace fingerprint');
  assert.ok(ledger.filesChanged.includes('math.js'));
  assert.equal(state.calls, 1);

  /* Resume the SAME job, SAME workspace, SAME ledger — with the live fingerprint
     that the checkpoint recorded. A different fingerprint is refused (drift). */
  const drifted = resumeTaskWith(draft.id, t1, { provider: 'kimi', model: 'kimi-k3', liveFingerprint: 'not-the-checkpoint' });
  assert.equal(drifted.ok, false);
  const resumed = resumeTaskWith(draft.id, t1, { provider: 'kimi', model: 'kimi-k3', liveFingerprint: ledger.workspaceFingerprint });
  assert.equal(resumed.ok, true, resumed.error);
  await runJob(deps, draft.id);
  /* Diagnose rather than guess: what did the scheduler decide? */
  const tail = J(draft.id).log.slice(-4).map(l => l.text).join(' | ');
  /* The replacement worker resumed task 1 (call 2), and the scheduler then ran
     task 2 in the same job (call 3). Both are the SAME job's tasks. */
  assert.equal(state.calls, 4, `resumed task 1 and then the remaining tasks in the same job: ${tail}`);
  assert.ok(J(draft.id).tasks.every(t => t.status === 'done'));
  assert.equal(peekLedger(draft.id)!.tasks[t1].lease.state, 'completed');
  assert.match(resumePacket, /RESUMING AN INTERRUPTED TASK/);
  assert.match(resumePacket, /FILES CHANGED: math\.js/, 'the packet carries the earlier durable work');

  /* Lineage proof: same job id, same Build Input Receipt, same workspace dir,
     the edit made BEFORE the interruption is still in the contained copy, and
     the source/plan identities did not move. */
  const after = J(draft.id);
  assert.equal(after.id, draft.id);
  assert.deepEqual(after.buildInputReceipt, bir, 'the receipt must be the one minted at approval, not a new one');
  assert.ok(readFileSync(join(ws.repo, 'math.js'), 'utf8').includes(FIXTURE_BUG.fixed));
  assert.equal(getJobs().filter(j => j.name === 'Self-build resume').length, 1, 'no second job was created');
  assert.equal(peekLedger(draft.id)!.tasks[t1].attempts.length, 2, 'two attempts on ONE task ledger');
  assert.equal((await healVerify(draft.id, ['test'])).passed, true);
  assert.equal(createHash('sha256').update(readFileSync(FIXTURE)).digest('hex'), originalSha);
});

proves({
  claim: 'selfbuild.production_package_route',
  id: 'selfbuild.package.production_route_produced_the_sidecar_artifact',
  evidence: 'artifact',
  sourceRef: 'contained workspace artifacts/*.package.json',
}, () => {
  /* §5 (recovery) — the sidecar on disk was written by the PRODUCTION package
     route, not by this fixture. Its contents are asserted here; its authorship
     is asserted by the absence of any sidecar write in this file. */
  const ws = S.codeWorkspace(WS, job.id)!;
  const name = readdirSync(ws.artifacts).find(f => f.endsWith('.package.json'))!;
  assert.ok(name, 'the production route must have written a sidecar');
  const sidecar = JSON.parse(readFileSync(join(ws.artifacts, name), 'utf8'));
  assert.equal(sidecar.version, '1.0.1', 'version truth read from the candidate itself');
  assert.equal(sidecar.qualification.gate, 'PASS');
  assert.equal(sidecar.claimManifest.sha256, J(job.id).settings.buildPlan!.claimManifestSha256);
  assert.equal(sidecar.buildInputReceipt.buildPlanSha256, planReceiptSha);
  assert.ok(sidecar.zip.sha256.length === 64 && sidecar.zip.entries > 0);
  assert.ok(sidecar.docs.changelog === 'CHANGELOG.md');
  assert.ok(sidecar.diff.files >= 2);
});

proves({
  claim: 'selfbuild.product_path',
  id: 'selfbuild.artifacts.receipt_plan_and_package_exist_on_disk',
  evidence: 'artifact',
  sourceRef: 'contained workspace artifacts/',
}, () => {
  const ws = S.codeWorkspace(WS, job.id)!;
  const files = readdirSync(ws.artifacts);
  assert.ok(files.some(f => f.endsWith('.zip')), 'candidate ZIP');
  assert.ok(files.some(f => f.endsWith('.package.json')), 'sidecar qualification receipt');
  const sidecar = JSON.parse(readFileSync(join(ws.artifacts, files.find(f => f.endsWith('.package.json'))!), 'utf8'));
  assert.equal(sidecar.buildInputReceipt.buildPlanSha256, planReceiptSha);
  assert.equal(sidecar.qualification.gate, 'PASS');
});

await provesAsync({
  claim: 'selfbuild.registered_repo_source',
  id: 'selfbuild.registered_root_is_staged_and_the_original_is_untouched',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/sourceIntake.ts intakePrepared → healStageRoot → heal/session stage',
}, async () => {
  /* ⚠️ §A13 — ZIP INTAKE IS NOT THE ENTRANCE FOR LocAI BUILDING LocAI.
     The registered repository root is. Staging must COPY it into a contained
     workspace, and the live root must come out byte-identical: it is read-only
     source authority for this workflow and workers only ever touch the copy. */
  const before = readdirSync(FIXTURE_ROOT).sort();
  const beforeMath = readFileSync(join(FIXTURE_ROOT, 'math.js'), 'utf8');
  assert.ok(beforeMath.includes(FIXTURE_BUG.broken), 'the registered root still carries the defect');

  const ws = S.codeWorkspace(WS, job.id)!;
  /* The job above was staged from this root and then REPAIRED in its contained
     copy. The copy changed; the root did not. */
  assert.ok(readFileSync(join(ws.repo, 'math.js'), 'utf8').includes(FIXTURE_BUG.fixed), 'the contained copy was fixed');
  assert.equal(readFileSync(join(FIXTURE_ROOT, 'math.js'), 'utf8'), beforeMath, 'the live registered root was modified');
  assert.deepEqual(readdirSync(FIXTURE_ROOT).sort(), before, 'the live registered root gained or lost files');
  assert.ok(!existsSync(join(FIXTURE_ROOT, 'inputs')), 'nothing was written into the live root');

  /* A fresh job staged from the same root gets its own contained copy that
     still carries the original defect — proof the root is the source of truth
     and the workspace is where execution happens. */
  const second = newJobForProject('Second from root', null, 'g', { output: 'job' });
  setJobs(prev => [...prev, second]);
  const again = await intakePrepared(second.id, { id: 'self', label: 'LocAI (This Repo)' });
  assert.equal(again.ok, true, again.error);
  const ws2 = S.codeWorkspace(WS, second.id)!;
  assert.ok(readFileSync(join(ws2.repo, 'math.js'), 'utf8').includes(FIXTURE_BUG.broken), 'a new contained copy must come from the untouched root');
  assert.notEqual(ws2.repo, ws.repo, 'each job gets its own contained workspace');

  /* No parallel plumbing: the production path is intakePrepared → healStageRoot. */
  const intakeSrc = readFileSync('src/utils/sourceIntake.ts', 'utf8');
  assert.match(intakeSrc, /const staged = await healStageRoot\(workspaceId, root\.id, opts\.replace \?\? true\);/);
  const client = readFileSync('src/utils/healClient.ts', 'utf8');
  assert.match(client, /export async function healStageRoot/);
  /* ZIP intake is NOT removed or special-cased away. */
  assert.match(intakeSrc, /export async function intakeZip/);
  assert.match(client, /export async function healStageZip/);
});

proves({
  claim: 'selfbuild.registered_repo_source',
  id: 'selfbuild.registered_root_is_offered_and_repair_does_not_restage_it',
  evidence: 'production-callsite',
  sourceRef: 'scripts/dev-local.mjs roots[self] + SourceIntakeCard + HubWorkspace repair lineage',
}, () => {
  const launcher = readFileSync('scripts/dev-local.mjs', 'utf8');
  assert.match(launcher, /id: 'self', label: 'LocAI \(This Repo\)'/, 'the running source must be a named registered root');
  assert.match(launcher, /read-only source authority|READ-ONLY SOURCE AUTHORITY/i);

  /* The Build From Plan source picker offers registered roots alongside ZIP. */
  const card = readFileSync('src/components/SourceIntakeCard.tsx', 'utf8');
  assert.match(card, /listPreparedRepositories\(\)/, 'registered roots must be listed');
  assert.match(card, /intakePrepared\(workspaceId, root\)/, 'selecting one must stage the contained copy');
  assert.match(card, /intakeZip/, 'ZIP intake must remain available');

  /* §A13 — repair is not a new build: it restages the failed contained
     workspace, never `LocAI (This Repo)`, and never asks for another ZIP. */
  const ws = readFileSync('src/components/HubWorkspace.tsx', 'utf8');
  const block = ws.slice(ws.indexOf('if (seed?.repairPacket)'), ws.indexOf('if (seed?.repoRootId'));
  assert.match(block, /\.locai\/code-workspaces\/\$\{seed\.candidateWorkspaceId\}\/repo/);
  assert.doesNotMatch(block, /rootId: 'self'/, 'a repair must not restage the live LocAI repo');
});

proves({
  claim: 'selfbuild.product_path',
  id: 'selfbuild.no_hard_coded_repair_engine',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/*.ts',
}, () => {
  /* §19.3 — nothing in production knows about `a - b`. The fix travelled as a
     tool call through the real edit path, like any other. */
  for (const f of readdirSync('src/utils').filter(n => n.endsWith('.ts'))) {
    const src = readFileSync(join('src/utils', f), 'utf8');
    assert.doesNotMatch(src, /a - b.*a \+ b|SelfHeal-Smoke|math\.js/, `${f} contains fixture-specific repair logic`);
  }
  assert.ok(planReceiptSha.length === 64);
});

finishEvidenceSuite('v6.6.6.1 self-build golden fixture');
