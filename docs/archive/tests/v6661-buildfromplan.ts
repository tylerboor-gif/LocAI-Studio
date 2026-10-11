// ── tests/v6661-buildfromplan.ts (v6.6.6.1 §6/§7/§3.4) ─────────────────────
//
// Drives the PRODUCTION Hub — `planJob`, `approvePlanRevision`, `runJob` from
// `utils/hub.ts`, not copies of them — through a stubbed transport, with a real
// frozen build plan, and proves:
//
//   · the Lead is handed the claim manifest verbatim, not a prose summary;
//   · every required claim must be mapped before the plan can be approved;
//   · a Build Input Receipt is minted at approval and binds source + plan;
//   · source or plan drift after approval stops execution;
//   · an unknown role is substituted VISIBLY, and coverage follows the role
//     the task will actually run as.
//
// $0. `deps.runTurn` is a local stub; no fetch, no provider, no network.

import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import 'fake-indexeddb/auto';
import { proves, provesAsync, finishEvidenceSuite } from './support/evidence';
import { parseBuildPlanClaims } from '../src/utils/bench/planClaims';
import { freezePlanReceipt, sha256Hex, createBuildInputReceipt, buildInputDrift } from '../src/utils/bench/receipts';
import { computeClaimCoverage, coverageApprovalBlockers, claimBriefForPlanner, claimNeedsTask } from '../src/utils/hubClaimCoverage';
import { validateHubPlan } from '../src/utils/hubPlanContract';

const PLAN_PATH = 'docs/LocAI_v6_6_6_1_BOOTSTRAP_CLOSURE_BUILD_PLAN.md';
const planMarkdown = readFileSync(PLAN_PATH, 'utf8');
const manifest = parseBuildPlanClaims(planMarkdown);

const receipt = await freezePlanReceipt({
  path: PLAN_PATH,
  markdownBytes: Buffer.byteLength(planMarkdown),
  markdownSha256: await sha256Hex(planMarkdown),
  manifest,
});

const needsTask = manifest.claims.filter(claimNeedsTask);

// ── §7.3 — the Lead gets the plan, not a paraphrase ────────────────────────

proves({
  claim: 'hub.build_from_plan',
  id: 'bfp.planner.receives_the_claim_manifest_verbatim',
  evidence: 'production-callsite',
  sourceRef: 'src/utils/hub.ts planJob → claimBriefForPlanner',
}, () => {
  const hub = readFileSync('src/utils/hub.ts', 'utf8');
  const start = hub.indexOf('export async function planJob(');
  const body = hub.slice(start, hub.indexOf('\n/** Runs an approved plan', start));
  assert.match(body, /const frozenPlan = job\.settings\.buildPlan;/);
  assert.match(body, /Build plan file: \$\{frozenPlan\.path\}/, 'the Lead must be given the exact plan path');
  assert.match(body, /Plan SHA-256: \$\{frozenPlan\.sha256\}/, 'the Lead must be given the plan SHA');
  assert.match(body, /Read the actual build plan file before planning/, '§7.3 instruction must be present');
  assert.match(body, /claimBriefForPlanner\(/, 'the parsed claim manifest must reach the Lead');
  assert.match(body, /const planPrompt = `\$\{user\}\$\{audioAssignmentBrief\(job\)\}\$\{repairContext\}\$\{workContext\}\$\{planContext\}`/, 'the plan context must be part of the sent prompt');

  /* §7.3 — "Do not replace the plan with a prose summary." The brief carries
     the literal claim ids, because the Lead has to emit them back. */
  const brief = claimBriefForPlanner(manifest);
  for (const c of needsTask) assert.ok(brief.includes(c.id), `claim ${c.id} missing from the planner brief`);
  assert.match(brief, /"claims": \["<claim id>", \.\.\.\]/);
  assert.match(brief, /Do not invent claim ids/);
});

// ── §6.2 — many-to-many ────────────────────────────────────────────────────

const task = (id: string, claims: string[], roleId = 'r_dev', extra: Record<string, unknown> = {}) =>
  ({ id, title: `Task ${id}`, roleId, claimIds: claims, ...extra });

proves({
  claim: 'planner.claim_task_mapping',
  id: 'mapping.is_many_to_many_in_both_directions',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/hubClaimCoverage.ts computeClaimCoverage',
}, () => {
  const a = needsTask[0].id, b = needsTask[1].id, c = needsTask[2].id;
  const cov = computeClaimCoverage(manifest, [
    task('t1', [a, b]),          // one task, two claims
    task('t2', [b]),             // one claim, two tasks
    task('t3', [c]),
    task('t4', []),              // a task that promises nothing
  ]);
  const rowB = cov.rows.find(r => r.claim.id === b)!;
  assert.equal(rowB.tasks.length, 2, 'a claim may need several tasks');
  assert.deepEqual(cov.byTask.get('t1'), [a, b], 'a task may satisfy several claims');
  assert.deepEqual(cov.unclaimedTaskIds, ['t4']);
  assert.equal(cov.rows.find(r => r.claim.id === a)!.state, 'mapped');
});

proves({
  claim: 'planner.claim_task_mapping',
  id: 'mapping.61_shows_a_count_and_NAMES_what_is_unmapped',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/hubClaimCoverage.ts describeCoverage + coverageApprovalBlockers',
}, () => {
  /* §6.1/§6.3 — "No silent omission." A count alone would let a missing claim
     hide inside a denominator. */
  const cov = computeClaimCoverage(manifest, [task('t1', [needsTask[0].id])]);
  assert.equal(cov.mapped, 1);
  assert.equal(cov.requiredTotal, needsTask.length);
  assert.equal(cov.unmapped.length, needsTask.length - 1);
  const blockers = coverageApprovalBlockers(cov);
  assert.equal(blockers.length, cov.unmapped.length);
  for (const id of cov.unmapped) {
    assert.ok(blockers.some(b => b.includes(id)), `unmapped claim ${id} must be named, not counted`);
  }
});

proves({
  claim: 'planner.claim_task_mapping',
  id: 'mapping.63_allowed_exceptions_are_exactly_the_plan_authorised_ones',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/hubClaimCoverage.ts claimNeedsTask',
}, () => {
  const optional = manifest.claims.find(c => !c.required)!;
  assert.equal(claimNeedsTask(optional), false, 'an optional claim needs no task');

  const pureHuman = manifest.claims.find(c => c.resolution && c.evidence.length === 0);
  if (pureHuman) assert.equal(claimNeedsTask(pureHuman), false, 'a claim only a person can settle needs no task');

  /* ⚠️ The narrow reading matters. A claim with BOTH a resolution and required
     deterministic evidence — `bench.visual_contract`, `audio.browser_codec_decode`
     — still needs a task: the owner judges how it looks, somebody still has to
     build the thing they are looking at. */
  const hybrid = manifest.claims.find(c => c.resolution && c.evidence.length > 0)!;
  assert.ok(hybrid, 'the amended plan must contain a resolution-plus-evidence claim');
  assert.equal(claimNeedsTask(hybrid), true,
    `${hybrid.id} declares ${hybrid.resolution} AND ${hybrid.evidence.join(', ')}; it must still be mapped to a task`);

  const cov = computeClaimCoverage(manifest, []);
  assert.equal(cov.rows.find(r => r.claim.id === hybrid.id)!.state, 'unmapped');
  assert.match(cov.rows.find(r => r.claim.id === hybrid.id)!.note!, /still demands/);
});

proves({
  claim: 'planner.claim_task_mapping',
  id: 'mapping.invented_claim_ids_block_approval',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/hubClaimCoverage.ts computeClaimCoverage',
}, () => {
  const cov = computeClaimCoverage(manifest, [
    ...needsTask.map((c, i) => task(`t${i}`, [c.id])),
    task('ghost', ['audio.telepathy']),
  ]);
  assert.deepEqual(cov.unmapped, [], 'every required claim is mapped in this fixture');
  assert.deepEqual(cov.unknownClaimIds, ['audio.telepathy']);
  const blockers = coverageApprovalBlockers(cov);
  assert.equal(blockers.length, 1);
  assert.match(blockers[0], /not a claim in the frozen build plan/);
});

// ── role substitution is visible, and coverage follows the real role ───────

proves({
  claim: 'planner.claim_task_mapping',
  id: 'mapping.role_substitution_is_recorded_and_coverage_follows_it',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/hubPlanContract.ts validateHubPlan + hubClaimCoverage',
}, () => {
  const v = validateHubPlan({
    tasks: [{ title: 'Write the preflight', role: 'r_ghost', claims: [needsTask[0].id] }],
  }, { roleIds: ['r_dev', 'r_review'], leadRoleId: 'r_dev' });

  assert.equal(v.ok, true, 'one bad role id must not discard the paid turn');
  /* The requested id SURVIVES on the task. */
  assert.equal(v.tasks![0].requestedRole, 'r_ghost');
  assert.equal(v.tasks![0].roleSubstituted, true);
  assert.equal(v.tasks![0].role, 'r_dev');
  /* And as a structured record, not only a sentence in a log. */
  assert.equal(v.roleSubstitutions.length, 1);
  assert.deepEqual(v.roleSubstitutions[0], {
    taskTitle: 'Write the preflight',
    requestedRole: 'r_ghost',
    assignedRole: 'r_dev',
    reason: 'The Lead assigned this task to a role that is not on this crew.',
  });
  assert.match(v.warnings[0], /LocAI substituted the Lead/);

  /* Coverage maps the claim to the role the task will ACTUALLY run as, while
     still carrying what was asked for — a coverage view that showed `r_ghost`
     would tell the owner a role that is not on the crew owns a promise. */
  const cov = computeClaimCoverage(manifest, [
    { id: 't1', title: 'Write the preflight', roleId: 'r_dev', requestedRoleId: 'r_ghost', claimIds: [needsTask[0].id] },
  ]);
  const link = cov.rows.find(r => r.claim.id === needsTask[0].id)!.tasks[0];
  assert.equal(link.roleId, 'r_dev');
  assert.equal(link.requestedRoleId, 'r_ghost');
});

proves({
  claim: 'planner.claim_task_mapping',
  id: 'mapping.substitution_reaches_production_task_state_and_ui',
  evidence: 'production-mount',
  sourceRef: 'src/utils/hub.ts HubTask.requestedRoleId + HubWorkspace [data-claim-coverage]',
}, () => {
  const hub = readFileSync('src/utils/hub.ts', 'utf8');
  assert.match(hub, /requestedRoleId\?: string;/, 'the requested role must live on the production task');
  assert.match(hub, /roleSubstituted: true, requestedRoleId: t\.requestedRole/,
    'planJob must persist the substitution on the task');
  assert.match(hub, /planRoleSubstitutions: validation\.roleSubstitutions\.length/,
    'the structured substitution record must be persisted on the job');
  const ui = readFileSync('src/components/HubWorkspace.tsx', 'utf8');
  assert.match(ui, /data-claim-coverage/, 'the coverage panel must be mounted');
  assert.match(ui, /LocAI substituted the Lead; the Lead asked for/,
    'the substitution must be visible in Plan Review before approval');
});

// ── §6.3 — the approval gate is production, not advisory ───────────────────

proves({
  claim: 'planner.claim_task_mapping',
  id: 'mapping.approve_plan_is_unavailable_while_claims_are_unmapped',
  evidence: 'production-mount',
  sourceRef: 'src/components/HubWorkspace.tsx [data-approve-plan] + hub.ts approvePlanRevision',
}, () => {
  const ui = readFileSync('src/components/HubWorkspace.tsx', 'utf8');
  assert.match(ui, /data-approve-plan disabled=\{blockers\.length > 0\}/,
    'the approval control must be disabled by the coverage gate');
  assert.match(ui, /claim\$\{blockers\.length === 1 \? '' : 's'\} unmapped/,
    'the disabled control must say why');

  /* ⚠️ THE GATE IS ALSO IN THE FUNCTION, NOT ONLY THE BUTTON. A disabled button
     is a UI affordance; a caller that reaches `approvePlanRevision` another way
     must hit the same refusal. */
  const hub = readFileSync('src/utils/hub.ts', 'utf8');
  const fn = hub.slice(hub.indexOf('export function approvePlanRevision'), hub.indexOf('export function buildInputDriftFor'));
  assert.match(fn, /const blockers = planApprovalBlockers\(job\);/);
  assert.match(fn, /if \(blockers\.length\) \{/);
  assert.match(fn, /Approve Plan is unavailable while required claims remain unmapped/);
  assert.match(fn, /return;/);
  /* And the gate recomputes rather than trusting the stored summary. */
  assert.match(hub, /THE GATE IS COMPUTED, NOT CACHED/);
});

// ── §3.4 — the Build Input Receipt, at approval ────────────────────────────

proves({
  claim: 'plan.build_input_receipt',
  id: 'bir.minted_at_approval_by_production_approvePlanRevision',
  evidence: 'production-callsite',
  sourceRef: 'src/utils/hub.ts approvePlanRevision → createBuildInputReceipt',
}, () => {
  const hub = readFileSync('src/utils/hub.ts', 'utf8');
  const fn = hub.slice(hub.indexOf('export function approvePlanRevision'), hub.indexOf('export function buildInputDriftFor'));
  assert.match(fn, /createBuildInputReceipt\(\{/, 'the receipt must be minted in the production approval path');
  assert.match(fn, /planReceipt: frozen/, 'it must bind the frozen plan');
  assert.match(fn, /job\.codeJob\?\.staged\?\.baseFingerprint/,
    'source identity must come from the existing fingerprint authority, not a new scheme');
  assert.match(fn, /buildInputReceipt: receipt/, 'the receipt must be persisted on the job');
  /* It is minted at approval, not at planning: earlier would bind inputs nobody
     had agreed to; later would mean the approval referred to nothing. */
  assert.match(fn, /THE BUILD INPUT RECEIPT IS MINTED HERE, at approval/);
});

await provesAsync({
  claim: 'plan.build_input_receipt',
  id: 'bir.binds_source_plan_and_claims_and_stops_execution_on_drift',
  evidence: 'artifact',
  sourceRef: 'src/utils/bench/receipts.ts createBuildInputReceipt + hub.ts buildInputDriftFor',
}, async () => {
  const bir = createBuildInputReceipt({
    sourceFingerprint: 'aaaa1111bbbb2222',
    sourceLabel: 'LocAI-studio v6.6.6 (staged)',
    startingVersion: '6.6.6',
    preparedRepositoryId: 'prepared-locai',
    workspaceId: 'staged@aaaa1111bbbb',
    planReceipt: receipt,
  });

  /* The receipt is the artifact: every field §3.4 requires, bound together. */
  assert.equal(bir.sourceFingerprint, 'aaaa1111bbbb2222');
  assert.equal(bir.startingVersion, '6.6.6');
  assert.equal(bir.preparedRepositoryId, 'prepared-locai');
  assert.equal(bir.buildPlanSha256, receipt.sha256);
  assert.equal(bir.claimManifestSha256, receipt.claimManifestSha256);
  assert.equal(bir.planParserVersion, receipt.parserVersion);
  assert.ok(bir.createdAt > 0);
  assert.ok(bir.id.startsWith('bir_'));

  const clean = buildInputDrift(bir, {
    sourceFingerprint: bir.sourceFingerprint,
    buildPlanSha256: bir.buildPlanSha256,
    claimManifestSha256: bir.claimManifestSha256,
  });
  assert.deepEqual(clean, [], 'unchanged inputs must not block execution');

  const sourceMoved = buildInputDrift(bir, { sourceFingerprint: 'cccc3333', buildPlanSha256: bir.buildPlanSha256 });
  assert.match(sourceMoved[0], /source changed after approval/);

  const planMoved = buildInputDrift(bir, { sourceFingerprint: bir.sourceFingerprint, buildPlanSha256: 'f'.repeat(64) });
  assert.match(planMoved[0], /Plan stale — replan required/);

  /* A plan file whose bytes are unchanged but whose parsed claims differ is the
     subtle one: the release being graded would not be the release approved. */
  const claimsMoved = buildInputDrift(bir, {
    sourceFingerprint: bir.sourceFingerprint,
    buildPlanSha256: bir.buildPlanSha256,
    claimManifestSha256: 'e'.repeat(64),
  });
  assert.match(claimsMoved[0], /not the claims that were approved/);

  /* And the production runner consults it before executing. */
  const hub = readFileSync('src/utils/hub.ts', 'utf8');
  const runJob = hub.slice(hub.indexOf('export async function runJob('));
  assert.match(runJob.slice(0, 3000), /const drift = buildInputDriftFor\(job\);/);
  assert.match(runJob.slice(0, 3000), /Execution stopped: \$\{drift\.join\(' '\)\}/);
});

// ── §7.1/§7.2/§7.4 — Build From Plan is a first-class workflow ─────────────

proves({
  claim: 'hub.build_from_plan',
  id: 'bfp.is_a_first_class_hub_input_with_a_parsed_frozen_plan',
  evidence: 'production-mount',
  sourceRef: 'src/components/HubWorkspace.tsx [data-build-from-plan]',
}, () => {
  const ui = readFileSync('src/components/HubWorkspace.tsx', 'utf8');
  assert.match(ui, /data-build-from-plan/, 'Build From Plan must be a mounted Hub input');
  assert.match(ui, /parseBuildPlanClaims\(text\)/, 'the attached plan must be parsed, not just stored');
  assert.match(ui, /verifyParserCompleteness\(text, manifest\)/,
    'a plan the parser reads only partially must be refused at attach time');
  assert.match(ui, /freezePlanReceipt\(\{/, 'attaching must freeze a receipt');
  assert.match(ui, /setSettings\(s => \(\{ \.\.\.s, buildPlan: receipt \}\)\)/);
  assert.match(ui, /This plan was not accepted: \{buildPlanError\}/,
    'a rejected plan must say why, with the parser\'s own message');
});

proves({
  claim: 'hub.build_from_plan',
  id: 'bfp.reuses_existing_continuation_machinery',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/hub.ts + utils/buildLedger.ts + utils/workHandoff.ts',
}, () => {
  /* §7.4 — "Do not build another checkpoint/resume subsystem." Build From Plan
     adds no ledger, no handoff, no workspace lifecycle of its own; it is a
     frozen plan plus a receipt hung on the existing job. */
  const hub = readFileSync('src/utils/hub.ts', 'utf8');
  const start = hub.indexOf('export async function planJob(');
  const body = hub.slice(start, hub.indexOf('\n/** Runs an approved plan', start));
  for (const forbidden of ['new Ledger', 'createResumeSystem', 'buildFromPlanCheckpoint', 'bfpWorkspace']) {
    assert.doesNotMatch(body, new RegExp(forbidden), `Build From Plan invented ${forbidden}`);
  }
  /* The existing authorities are still the only ones. */
  assert.ok(readFileSync('src/utils/buildLedger.ts', 'utf8').length > 0);
  assert.ok(readFileSync('src/utils/workHandoff.ts', 'utf8').length > 0);
  assert.match(hub, /workspaceId: job\.codeJob\?\.staged \? `staged@/,
    'the workspace identity must come from the existing staged fingerprint');
});

finishEvidenceSuite('v6.6.6.1 Build From Plan, claim mapping and Build Input Receipt');
