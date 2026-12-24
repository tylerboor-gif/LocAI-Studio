// v6.8.8.12 Gate Z.0.2 (4) — a Grok 4.7 seat under Hard Stop is sent. xAI's reference says its output cap "only applies to
// visible output tokens (i.e. does not apply to tokens used for reasoning or function calls)", so cap × rate is not a maximum;
// the model's record states a 500,000-token window, and that is one. Cause (job_my0piuiv_dl2p): the seat was refused with
// "Pricing is unknown" with price and cap both known and $4.84 left.
// The real Hub engine (runJob → the shared speaker → the real broker and budget store); fetch is a fake. $0: no provider.
// The seat goes over xAI's Responses wire, so the cap is max_output_tokens; the plan's declared need of 32,768 sets it.
// Grok 4.7: input $2, output $6 per 1M; above 200,000 input tokens $4 and $12; priority doubles.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { role, connections } from '../support/fixtures';
import { newJob, ensureJobsLoaded, setJobs, getJobs, runJob, approvePlanRevision, patchJob, type HubTask } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { selectedPosture } from '../../src/utils/spendPosture';
import { makeRunRoundtableSpeaker } from '../../src/utils/senders';
import { budgetSnapshot, BudgetExceededError, UnknownPricingBudgetError, inferenceFetch } from '../../src/utils/inferenceBroker';
import { windowBoundUsd } from '../../src/utils/billingEnvelope';
import { getRequestTrace } from '../../src/utils/requestTrace';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const claim = 'v68812.z0.grok_hard_stop' as never;
const ID = (s: string) => `v68812.z0.grok_hub_seat.${s}`;
console.warn = () => {};
await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);

const sent: any[] = [];
const COST = (1000 * 2 + 500 * 6) / 1e6;   // $0.005
globalThis.fetch = (async (url: unknown, init?: RequestInit) => {
  sent.push({ url: String(url), body: JSON.parse(String(init?.body ?? '{}')) });
  /* The speaker without the Hub's tools uses Chat Completions. */
  if (String(url).includes('/chat/completions')) return new Response('data: ' + JSON.stringify({ choices: [{ delta: { content: 'The answer.' }, finish_reason: 'stop' }], usage: { prompt_tokens: 1000, completion_tokens: 500 } }) + '\n\ndata: [DONE]\n\n', { headers: { 'content-type': 'text/event-stream' } });
  const events = [{ type: 'response.output_text.delta', delta: 'The answer.' }, { type: 'response.completed', response: { id: `r${sent.length}`, usage: { input_tokens: 1000, output_tokens: 500 } } }];
  return new Response(events.map(e => `data: ${JSON.stringify(e)}`).join('\n\n') + '\n\n', { headers: { 'content-type': 'text/event-stream' } });
}) as typeof fetch;

const speak = makeRunRoundtableSpeaker({ apiKey: 'fixture', openaiKey: 'fixture', geminiKey: 'fixture', kimiKey: 'fixture', claudeKey: 'fixture', deepseekKey: 'fixture', zaiKey: 'fixture', alibabaKey: 'fixture', alibabaApiBase: '/alibaba', mcpServers: [], xaiPriceFor: () => null });
const engine = { runTurn: speak, getConnections: () => connections, onSpend: () => {} } as never;

/* A job as the Hub runs it: its own wallet refs, job ref hard at $5 with $0.1601 already spent, a role wallet without a mode. */
function job(o: { spent?: number; roleCeiling?: number; mode?: 'hard' | 'advisory'; noNeed?: true } = {}) {
  const j = newJob('Grok seat', '', 'Write a short answer.', { output: 'job', jobCeilingUsd: 5, maxParallel: 1, reviewPolicy: 'off', reviewGate: false, compactAtEnd: false, maxRepairs: 0, readAll: false, spendPosture: selectedPosture(o.mode ?? 'hard', 5) } as never);
  j.roles = [role('writer', 'xai', 'grok-4.7', { canWrite: false, ceilingUsd: o.roleCeiling ?? 0 })];
  j.tasks = [{ id: 'write', title: 'Write', detail: 'Write the answer.', roleId: 'writer', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, ...(o.noNeed ? {} : { outputRequirement: { minimumTokens: 32768, basis: 'The plan: a whole file in one reply', channel: 'response' } }) } as HubTask];
  setJobs([j]);
  patchJob(j.id, () => ({ totalUsd: o.spent ?? 0.1601 }));
  approvePlanRevision(j.id);
  return j.id;
}
const task = () => getJobs()[0].tasks[0];
const jobRef = (id: string) => ({ id: `hub:${id}:job`, ceilingUsd: 5 });
const held = (id: string) => getRequestTrace().filter(t => t.budgetId === `hub:${id}:job`).map(t => t.reservedUsd!);

await provesAsync({ claim, id: ID('g1.one_request_reserved_at_the_whole_window_then_settled_at_its_cost'), evidence: ['production-callsite', 'production-behavior', 'wire-request'], sourceRef: 'runJob → makeRunRoundtableSpeaker → inferenceFetch → billingEnvelope.windowBoundUsd' }, async () => {
  const id = job(), before = sent.length;
  await runJob(engine, id);
  assert.equal(sent.length, before + 1, JSON.stringify({ tasks: getJobs()[0].tasks, log: getJobs()[0].log.slice(-4).map(l => l.text) }));
  assert.equal(sent.at(-1)!.body.model, 'grok-4.7');
  assert.equal(sent.at(-1)!.body.max_output_tokens, 32768);
  assert.equal(task().status, 'done', task().blockedReason);
  assert.equal(held(id).length, 1);
  assert.ok(Math.abs(held(id)[0] - 3) < 1e-9, `500,000 x $6/M = $3.00, got $${held(id)[0]}`);
  const snap = budgetSnapshot(jobRef(id));
  assert.ok(Math.abs(snap.settledKnownUsd - (0.1601 + COST)) < 1e-9, `$${snap.settledKnownUsd}`);
  assert.equal(snap.activeReservationUsd, 0);
  assert.ok(Math.abs(snap.remainingUsd - (5 - 0.1601 - COST)) < 1e-9, 'the unused part is released');
});

await provesAsync({ claim, id: ID('g2.with_two_dollars_left_it_is_refused_for_the_ceiling_before_anything_is_sent'), evidence: ['production-behavior', 'wire-request'], sourceRef: 'runJob → inferenceBroker.reserve' }, async () => {
  const id = job({ spent: 3 }), before = sent.length;
  await runJob(engine, id);
  assert.equal(sent.length, before);
  assert.equal(task().status, 'blocked');
  assert.equal(task().spendPolicy?.kind, 'ceiling-exceeded', task().blockedReason);
  assert.ok(Math.abs(task().spendPolicy!.estimatedUsd! - 3) < 1e-9);
});

await provesAsync({ claim, id: ID('g3.a_one_dollar_role_wallet_without_a_mode_does_not_refuse_it'), evidence: ['production-behavior', 'wire-request'], sourceRef: 'inferenceBroker.reserve capBoundUsd' }, async () => {
  const id = job({ roleCeiling: 1 }), before = sent.length;
  await runJob(engine, id);
  assert.equal(sent.length, before + 1, task().blockedReason);
  assert.equal(task().status, 'done', task().blockedReason);
  assert.ok(Math.abs(budgetSnapshot({ id: `hub:${id}:role:writer`, ceilingUsd: 1 }).settledKnownUsd - COST) < 1e-9);
});

await provesAsync({ claim, id: ID('g4.advisory_is_sent_and_reserves_the_caps_cost_as_before'), evidence: ['production-behavior', 'wire-request'], sourceRef: 'inferenceFetch advisory posture' }, async () => {
  const id = job({ mode: 'advisory' }), before = sent.length;
  await runJob(engine, id);
  assert.equal(sent.length, before + 1, task().blockedReason);
  const [reserved] = held(id);
  assert.ok(reserved > 32768 * 6 / 1e6 && reserved < 0.3, `the cap's cost, not the window: $${reserved}`);
});

/* xAI's reference: a request without a cap "Defaults to 128,000 when unset". Its record says no limit is documented, so a job that
   declares no need sent no cap, had no bound, and was refused as unknown pricing in every posture. The Hub sends the default. */
await provesAsync({ claim, id: ID('g4b.a_task_that_declares_no_need_is_sent_xais_own_default_as_its_cap'), evidence: ['production-behavior', 'wire-request'], sourceRef: 'hubModelContract.resolveHubRequest' }, async () => {
  const id = job({ mode: 'advisory', noNeed: true }), before = sent.length;
  await runJob(engine, id);
  assert.equal(sent.length, before + 1, task().blockedReason);
  assert.equal(sent.at(-1)!.body.max_output_tokens, 128_000);
  assert.equal(task().status, 'done', task().blockedReason);
  const [reserved] = held(id);
  assert.ok(reserved >= 0.768 && reserved < 0.9, `128,000 x $6/M = $0.768 and the prompt, got $${reserved}`);
});

await provesAsync({ claim, id: ID('g5.a_prompt_above_200000_bytes_reserves_the_long_context_window'), evidence: ['production-behavior', 'wire-request'], sourceRef: 'speaker with a hub trace → windowBoundUsd long context' }, async () => {
  const ref = { id: 'hub:z0-long:job', mode: 'hard' as const, ceilingUsd: 5, committedUsd: 0.1601 }, before = sent.length;
  await speak({ speaker: 'xai', model: 'grok-4.7', system: 's', messages: [{ role: 'user', content: 'x'.repeat(210_000) }], maxTokens: 32768, signal: new AbortController().signal, onChunk: () => {}, onCost: () => {}, onUsage: () => {}, trace: { surface: 'hub', budget: [ref], actionId: 'z0-long' } } as never);
  assert.equal(sent.length, before + 1);
  assert.match(sent.at(-1)!.url, /chat\/completions/);
  assert.equal(sent.at(-1)!.body.max_tokens, 32768);
  const reserved = getRequestTrace().find(t => t.budgetId === ref.id)!.reservedUsd!;
  assert.ok(Math.abs(reserved - 4.4) < 1e-9, `(200,000 x $4 + 300,000 x $12)/M = $4.40, got $${reserved}`);
});

await provesAsync({ claim, id: ID('g6.a_provider_with_an_unproven_cap_and_no_window_record_is_still_refused'), evidence: ['production-behavior', 'wire-request'], sourceRef: 'inferenceFetch strictBoundUnproven' }, async () => {
  const before = sent.length;
  await assert.rejects(() => inferenceFetch({ actionId: 'z0-zai', surface: 'hub', provider: 'zai', model: 'glm-5.3-flash', endpoint: '/chat/completions', budget: { id: 'z0-zai', mode: 'hard', ceilingUsd: 50 } }, '/chat/completions', { body: JSON.stringify({ model: 'glm-5.3-flash', messages: [{ role: 'user', content: 'hi' }], max_tokens: 1000 }) }),
    (e: unknown) => e instanceof UnknownPricingBudgetError && /does not document a finite maximum/.test((e as UnknownPricingBudgetError).unresolvedDimensions.join(' ')));
  assert.equal(sent.length, before);
});

await provesAsync({ claim, id: ID('g7.outside_the_hub_hard_stop_still_refuses_grok_by_name'), evidence: ['production-behavior', 'wire-request'], sourceRef: 'inferenceFetch strictBoundUnproven' }, async () => {
  const before = sent.length;
  await assert.rejects(() => inferenceFetch({ actionId: 'z0-table', surface: 'roundtable', provider: 'xai', model: 'grok-4.7', endpoint: '/chat/completions', budget: { id: 'z0-table', mode: 'hard', ceilingUsd: 50 } }, '/chat/completions', { body: JSON.stringify({ model: 'grok-4.7', messages: [{ role: 'user', content: 'hi' }], max_tokens: 1000 }) }),
    (e: unknown) => e instanceof UnknownPricingBudgetError && /does not document a finite maximum/.test((e as UnknownPricingBudgetError).unresolvedDimensions.join(' ')));
  assert.equal(sent.length, before);
});

proves({ claim, id: ID('b1.window_bound_is_null_for_an_unknown_model_and_priority_doubles_it'), evidence: 'production-behavior', sourceRef: 'billingEnvelope.windowBoundUsd' }, () => {
  const body = { model: 'grok-4.7', messages: [{ role: 'user', content: 'hi' }], max_tokens: 32768 };
  assert.equal(windowBoundUsd('xai', 'grok-unheard-of', body, 0.2), null);
  assert.equal(windowBoundUsd('xai', 'grok-4.7', body, 0.2), 3);
  assert.equal(windowBoundUsd('xai', 'grok-4.7', { ...body, service_tier: 'priority' }, 0.2), 6);
  assert.equal(windowBoundUsd('xai', 'grok-4.7', body, 7), 7, 'never below the ordinary bound');
});

finishEvidenceSuite('v6.8.8.12 Z.0 — a Grok seat under Hard Stop');
