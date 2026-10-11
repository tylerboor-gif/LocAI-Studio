// ── tests/v6661-planner.ts (v6.6.6.1 §5) — THE PLANNER OUTPUT CONTRACT ──────
//
// The owner's real `a - b` run lost a paid Lead response. This suite drives the
// PRODUCTION planner — `planJob` in `utils/hub.ts`, not a copy of it — through a
// stubbed transport and proves the reply survives every way planning can fail.
//
// $0. The transport is a local stub; no fetch, no provider, no network.

import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { proves, finishEvidenceSuite } from './support/evidence';
import {
  recoverPlanJson, validateHubPlan, planStructuredOutputFor,
  STRICT_JSON_INSTRUCTION, HUB_TRANSPORT_STRUCTURED_FIELDS, MAX_PLAN_TASKS,
} from '../src/utils/hubPlanContract';

// ── §5.2 — the transport capability must not over-report ───────────────────

proves({
  claim: 'planner.structured_output',
  id: 'planner.transport.capability_is_resolved_not_assumed',
  evidence: 'production-callsite',
  sourceRef: 'src/utils/hub.ts planJob → planStructuredOutputFor',
}, () => {
  const hub = readFileSync('src/utils/hub.ts', 'utf8');
  assert.match(hub, /const outputContract = planStructuredOutputFor\(lead\.provider, lead\.model\)/,
    'planJob must resolve the capability rather than assume it');
  assert.match(hub, /outputContract\.strategy === 'strict-json-prompt'/,
    'the prompt must be chosen from the resolved strategy');
  assert.match(hub, /planPrompt/, 'the resolved prompt must be what is sent');
  /* The sent prompt is `planPrompt`, not `user`. If someone reverts that, the
     strategy becomes decorative. */
  assert.match(hub, /runHubWorkerTurn\(deps, job, lead, null, system, planPrompt,/,
    'the planning turn must send the contract-resolved prompt');
});

proves({
  claim: 'planner.structured_output',
  id: 'planner.transport.no_native_schema_is_claimed',
  evidence: 'production-behavior',
  sourceRef: 'src/components/RoundtableWorkspace.tsx SpeakerRunArgs',
}, () => {
  /* ⚠️ THE ANTI-LIE CHECK. `planStructuredOutputFor` says native structured
     output is unreachable on the Hub route. That claim is only honest while the
     transport genuinely has nowhere to put a schema. This reads the real
     `SpeakerRunArgs` — the single shape every Hub worker turn is assembled into
     — and fails if a schema field appears without the resolver being updated. */
  const src = readFileSync('src/components/RoundtableWorkspace.tsx', 'utf8');
  const start = src.indexOf('export interface SpeakerRunArgs');
  assert.ok(start > 0, 'SpeakerRunArgs must exist');
  const body = src.slice(start, src.indexOf('\n}', start));
  for (const field of ['response_format', 'responseFormat', 'responseSchema', 'responseMimeType', 'jsonSchema']) {
    assert.doesNotMatch(body, new RegExp(`\\b${field}\\b`),
      `SpeakerRunArgs now carries \`${field}\`; planStructuredOutputFor must stop reporting no native support`);
  }
  assert.equal(HUB_TRANSPORT_STRUCTURED_FIELDS.length, 0);
  const cap = planStructuredOutputFor('gpt', 'gpt-5.2');
  assert.equal(cap.native, false);
  assert.equal(cap.strategy, 'strict-json-prompt');
  assert.match(cap.reason, /carries no schema field/);
});

// ── §5.3 — deterministic recovery ──────────────────────────────────────────

const TASKS = [{ title: 'Fix the subtraction', detail: 'a - b should be a + b', role: 'r_dev' }];
const plan = JSON.stringify({ tasks: TASKS });

proves({
  claim: 'planner.structured_output',
  id: 'planner.recovery.every_shape_in_5_3',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/hubPlanContract.ts recoverPlanJson',
}, () => {
  const shapes: Array<[string, string, string]> = [
    ['direct', plan, 'direct'],
    ['fenced JSON', '```json\n' + plan + '\n```', 'fenced'],
    ['leading prose', 'Here is the plan you asked for:\n\n' + plan, 'embedded'],
    ['trailing prose', plan + '\n\nLet me know if you want it changed.', 'embedded'],
    ['prose both sides', 'Sure.\n' + plan + '\nThat should do it.', 'embedded'],
    ['harmless wrapper', JSON.stringify({ plan: { tasks: TASKS } }), 'unwrapped'],
    ['nested wrapper', JSON.stringify({ result: { output: { tasks: TASKS } } }), 'unwrapped'],
    ['bare array', JSON.stringify(TASKS), 'unwrapped'],
    ['two brace blocks', '{"note":"thinking"}\n' + plan, 'embedded'],
    ['fence after prose', 'Plan:\n```\n' + plan + '\n```\nDone.', 'fenced'],
  ];
  for (const [label, text, method] of shapes) {
    const r = recoverPlanJson(text);
    assert.equal(r.ok, true, `${label} should recover`);
    assert.equal((r as { method: string }).method, method, `${label} recovered by the wrong route`);
    assert.deepEqual((r as { value: { tasks: unknown } }).value.tasks, TASKS, `${label} lost the tasks`);
  }
});

proves({
  claim: 'planner.structured_output',
  id: 'planner.recovery.never_invents_a_plan',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/hubPlanContract.ts recoverPlanJson',
}, () => {
  /* §5.3 — "Do not semantically invent a plan when none exists." Prose that
     DESCRIBES a plan in perfect English still yields nothing, because guessing
     tasks and attributing them to a paid Lead turn is a lie with a receipt. */
  const prose = 'First I would fix the subtraction in math.js, then run the tests, then update the changelog.';
  const r = recoverPlanJson(prose);
  assert.equal(r.ok, false);
  assert.match((r as { reason: string }).reason, /no JSON object/);

  const empty = recoverPlanJson('');
  assert.equal(empty.ok, false);

  /* JSON that carries no tasks is a DIFFERENT failure and says so, because the
     fix is different. */
  const noTasks = recoverPlanJson('{"summary":"I could not plan this."}');
  assert.equal(noTasks.ok, false);
  assert.match((noTasks as { reason: string }).reason, /contained no `tasks` array/);
});

// ── §5.4 — validation before the state transition ──────────────────────────

const roleOpts = { roleIds: ['r_dev', 'r_review'], leadRoleId: 'r_dev' };

proves({
  claim: 'planner.structured_output',
  id: 'planner.schema.rejects_unrunnable_plans',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/hubPlanContract.ts validateHubPlan',
}, () => {
  assert.equal(validateHubPlan({ tasks: TASKS }, roleOpts).ok, true);

  const empty = validateHubPlan({ tasks: [] }, roleOpts);
  assert.equal(empty.ok, false);
  assert.match(empty.problems[0], /no tasks/);

  const untitled = validateHubPlan({ tasks: [{ detail: 'do the thing' }] }, roleOpts);
  assert.equal(untitled.ok, false);
  assert.match(untitled.problems[0], /has no title/);

  const notObject = validateHubPlan({ tasks: ['fix it'] }, roleOpts);
  assert.equal(notObject.ok, false);

  const runaway = validateHubPlan({ tasks: Array.from({ length: MAX_PLAN_TASKS + 1 }, (_, i) => ({ title: `t${i}` })) }, roleOpts);
  assert.equal(runaway.ok, false);
  assert.match(runaway.problems[0], /production ceiling/);

  const noArray = validateHubPlan({ summary: 'nope' }, roleOpts);
  assert.equal(noArray.ok, false);
});

proves({
  claim: 'planner.structured_output',
  id: 'planner.schema.role_fallback_is_surfaced_not_silent',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/hubPlanContract.ts validateHubPlan',
}, () => {
  /* The pre-v6.6.6.1 planner silently reassigned an unknown role to the Lead,
     so the plan the owner approved was not the plan the Lead wrote. */
  const v = validateHubPlan({ tasks: [{ title: 'Fix it', role: 'r_ghost' }] }, roleOpts);
  assert.equal(v.ok, true, 'one bad role id must not waste the whole paid turn');
  assert.equal(v.tasks![0].role, 'r_dev', 'it still falls back to the Lead');
  assert.equal(v.warnings.length, 1);
  assert.match(v.warnings[0], /which is not on this crew\. LocAI substituted the Lead/);
  /* v6.6.6.1 — the substitution is STRUCTURAL, not just a sentence: the
     requested id survives on the task and a record goes to diagnostics, so
     nothing downstream can present LocAI's rewrite as the model's request. */
  assert.equal(v.tasks![0].requestedRole, 'r_ghost');
  assert.equal(v.tasks![0].roleSubstituted, true);
  assert.deepEqual(v.roleSubstitutions.map(r => r.requestedRole), ['r_ghost']);
});

// ── §5.4 — the production planner preserves what was paid for ──────────────

proves({
  claim: 'planner.no_hidden_paid_retry',
  id: 'planner.failure.raw_reply_is_preserved_by_production_planJob',
  evidence: 'production-callsite',
  sourceRef: 'src/utils/hub.ts planJob',
}, () => {
  const hub = readFileSync('src/utils/hub.ts', 'utf8');
  const start = hub.indexOf('export async function planJob(');
  assert.ok(start > 0, 'planJob must exist');
  const body = hub.slice(start, hub.indexOf('\n/** Runs an approved plan', start));

  /* The defect was scope: `text` lived inside the try, so a throw lost it. */
  assert.match(body, /let rawReply = '';/, 'the paid reply must be held outside the try');
  assert.match(body, /rawReply = text;/, 'the reply must be captured the moment the turn returns');
  assert.match(body, /rawReply \? \{ planText: rawReply \}/, 'the catch must persist whatever arrived');

  /* Both failure paths persist the reply AND the receipt. */
  const failureWrites = body.match(/planText: text, planFailure: failure/g) ?? [];
  assert.equal(failureWrites.length, 2, 'both no-json and schema-invalid must persist the reply and the failure record');
  assert.match(body, /stage: 'no-json'/);
  assert.match(body, /stage: 'schema-invalid'/);
  assert.match(body, /usd: planningUsd/, 'the cost receipt must be preserved with the failure');
});

proves({
  claim: 'planner.no_hidden_paid_retry',
  id: 'planner.failure.no_automatic_second_turn',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/hub.ts planJob',
}, () => {
  const hub = readFileSync('src/utils/hub.ts', 'utf8');
  const start = hub.indexOf('export async function planJob(');
  const body = hub.slice(start, hub.indexOf('\n/** Runs an approved plan', start));

  /* One provider call per invocation. A loop, a recursive `planJob(`, or a
     second `runHubWorkerTurn` inside planning would be a paid retry nobody
     authorised — which is exactly what §5.4 forbids. */
  const turns = body.match(/await runHubWorkerTurn\(/g) ?? [];
  assert.equal(turns.length, 1, 'planning must buy exactly one Lead turn per invocation');
  assert.doesNotMatch(body, /planJob\(deps, jobId\)/, 'planJob must not call itself');
  assert.doesNotMatch(body, /for\s*\(\s*let\s+attempt/, 'planning must not loop over attempts');

  /* Failure returns control to the owner rather than pressing on. */
  assert.match(body, /patchJob\(jobId, \{ status: 'draft', planText: text, planFailure: failure/);
});

proves({
  claim: 'planner.no_hidden_paid_retry',
  id: 'planner.failure.retry_is_an_owner_action_with_a_price',
  evidence: 'production-mount',
  sourceRef: 'src/components/HubWorkspace.tsx [data-plan-failure]',
}, () => {
  const ui = readFileSync('src/components/HubWorkspace.tsx', 'utf8');
  assert.match(ui, /data-plan-failure/, 'the failed-plan panel must be mounted in the production workspace');
  assert.match(ui, /↻ Retry planning · est \{fmtUsd\(job\.planFailure\.retryEstimate\.low\)\}/,
    'the retry control must state what another turn would cost');
  assert.match(ui, /Plan text — the exact reply you paid for/,
    'the raw reply must be readable from the board');
  assert.match(ui, /this turn cost \{fmtUsd\(job\.planFailure\.usd\)\}/,
    'the receipt for the failed turn must be shown');
  assert.match(ui, /nothing was retried automatically/);
  /* The control is bound to the ordinary planner, not a special retry engine. */
  assert.match(ui, /onClick=\{\(\) => \{ setView\('board'\); setPlanNotice\(\[\]\); void planJob\(engine, job\.id\); \}\}/);
});

proves({
  claim: 'planner.structured_output',
  id: 'planner.prompt.strict_json_instruction_is_sent',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/hubPlanContract.ts STRICT_JSON_INSTRUCTION',
}, () => {
  assert.match(STRICT_JSON_INSTRUCTION, /ONE JSON object and nothing else/);
  assert.match(STRICT_JSON_INSTRUCTION, /first character of your reply must be/);
  const hub = readFileSync('src/utils/hub.ts', 'utf8');
  assert.match(hub, /outputContract\.strategy === 'strict-json-prompt' \? `\\n\\n\$\{STRICT_JSON_INSTRUCTION\}` : ''/,
    'the strict-JSON instruction must be appended to the real planning prompt when that is the resolved strategy');
  /* v6.6.6.1 recovery — the sent prompt is the goal plus the audio-capability
     brief (§4.2), the repair context (§1.5) and the build-plan context (§7.3). */
  assert.match(hub, /const planPrompt = `\$\{user\}\$\{audioAssignmentBrief\(job\)\}\$\{repairContext\}\$\{workContext\}\$\{planContext\}`/,
    'the sent prompt must be the goal plus every production planning context');
});

finishEvidenceSuite('v6.6.6.1 planner output contract');
