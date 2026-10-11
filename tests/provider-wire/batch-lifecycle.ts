// v6.8.3.2 Gate C2 — provider Batch lifecycle (OpenAI Batch API, Anthropic Message Batches), offline and
// production-shaped: submit through the broker on STANDARD bounds → poll → collect out-of-order results by custom_id →
// settle ONCE per child. Ack-unknown is reconciled by ids, never resubmitted; cancellation keeps processed children
// billable; children without usage stay unknown. Documented eligibility ≠ offline dispatch ≠ provider-live.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createBatch, refreshBatch, cancelBatch, reconcileAckUnknown, recoverBatchesAfterReload, settleBatch, loadBatch, batchEligibility, childBatchCostUsd, type BatchAuthorization } from '../../src/utils/batchLifecycle';
import { textAdmissionEnvelope } from '../../src/utils/billingEnvelope';
import { budgetSnapshot } from '../../src/utils/inferenceBroker';
import { hydrateBudgets, forgetBudgetProjection } from '../../src/utils/durableBudget';
import { getRequestTrace } from '../../src/utils/requestTrace';
import { getLedger, ensureLedgerLoaded } from '../../src/utils/ledger';
import { idbPut } from '../../src/utils/idb';
import { EXACT_MODEL_CONTRACTS } from '../../src/data/exactModelContracts';
import { laneFor, strategyFor } from '../../src/utils/executionEconomics';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

await ensureLedgerLoaded();
const auth: BatchAuthorization = { ownerAuthorizedAt: 1, deliveryWindow: '24h', egress: 'fixture prompts to the provider account on file', fallback: 'none-after-submission' };
const wires: Array<{ url: string; method: string; body: unknown }> = [];
let routes: Array<[RegExp, (url: string, init?: RequestInit) => Response | Promise<Response>]> = [];
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input), method = init?.method ?? 'GET';
  let body: unknown = init?.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { /* raw */ } }
  else if (body instanceof FormData) { const f = body.get('file') as File; body = { purpose: body.get('purpose'), file: f ? await f.text() : null }; }
  wires.push({ url, method, body });
  for (const [re, h] of routes) if (re.test(`${method} ${url}`)) return h(url, init);
  throw new Error(`unexpected ${method} ${url}`);
}) as typeof fetch;
const json = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'content-type': 'application/json' } });
const resp = (q: string) => ({ model: 'gpt-6-sol', input: [{ role: 'user', content: `Classify: ${q}` }], max_output_tokens: 200 });
const kids = (n: number, job = 'job-batch') => Array.from({ length: n }, (_, i) => ({ lineage: { actionId: `audition-${i}`, jobId: job, taskId: `case-${i}`, attemptId: `a-${i}` }, body: resp(`case ${i}`) }));
const sol = EXACT_MODEL_CONTRACTS.find(c => c.model === 'gpt-6-sol')!.pricing;

proves({ claim: ['BATCH-LIFECYCLE', 'eco.eligibility_truth'], id: 'v6832.c2.eligibility_three_states', evidence: 'production-behavior', sourceRef: 'batchLifecycle.batchEligibility ← lane row + exact Batch rate' }, () => {
  assert.equal(batchEligibility({ provider: 'openai', model: 'gpt-6-sol', endpoint: '/v1/responses', children: kids(2), interactive: true }).eligible, false, 'interactive never queued');
  assert.equal(batchEligibility({provider:'anthropic',model:'claude-sonnet-5-5',endpoint:'/v1/messages',children:[{body:{stream:true}}],interactive:false}).eligible,false,'streaming input is refused rather than silently changed');
  assert.equal(batchEligibility({ provider: 'openai', model: 'gpt-6-sol', endpoint: '/v1/responses', children: kids(2), interactive: false, toolDependent: true }).eligible, false);
  const noRate = batchEligibility({ provider: 'openai', model: 'gpt-5.4-mini', endpoint: '/v1/responses', children: [{ body: { ...resp('x'), model: 'gpt-5.4-mini' } }], interactive: false });
  assert.equal(noRate.eligible, false, 'documented endpoint but no exact Batch rate for this model → not offered'); assert.match(noRate.reason, /No exact Batch rate|not/);
  const tools = batchEligibility({ provider: 'openai', model: 'gpt-6-sol', endpoint: '/v1/responses', children: [{ body: { ...resp('x'), tools: [{ type: 'web_search' }] } }], interactive: false });
  assert.equal(tools.eligible, false, 'tool requests are not batched');
  const ok = batchEligibility({ provider: 'openai', model: 'gpt-6-sol', endpoint: '/v1/responses', children: kids(2), interactive: false });
  assert.equal(ok.eligible, true); assert.equal(ok.laneStatus, 'IMPLEMENTED_DETERMINISTIC', 'offline-tested, not provider-live');
  assert.notEqual(strategyFor(laneFor('openai', '/openai/v1/responses'), 'batch').status, 'OBSERVED_PROVIDER_LIVE');
  assert.equal(strategyFor(laneFor('xai', '/xai/v1/responses'), 'batch', 'grok-4.7').status, 'UNSUPPORTED');
});

const budget = { id: 'hub:batch-job:job', ceilingUsd: 1, mode: 'hard' as const };
routes = [
  [/^POST \/openai\/v1\/files$/, () => json({ id: 'file-in-1', purpose: 'batch' })],
  [/^POST \/openai\/v1\/batches$/, () => json({ id: 'batch_A', status: 'validating', input_file_id: 'file-in-1' })],
];
const children = kids(3);
const A = await createBatch({ provider: 'openai', model: 'gpt-6-sol', endpoint: '/v1/responses', surface: 'decision-lab', authorization: auth, children }, { apiKey: 'fixture', budget });
await provesAsync({ claim: ['BATCH-LIFECYCLE', 'eco.hub_operates_regardless'], id: 'v6832.c2.openai_submit_wire_and_standard_reservation', evidence: ['wire-request', 'production-behavior'], sourceRef: 'createBatch → inferenceFetch(/v1/files, /v1/batches) batchSubmission admission' }, async () => {
  assert.equal(A.state, 'accepted'); assert.equal(A.providerBatchId, 'batch_A');
  const upload = wires.find(w => w.url === '/openai/v1/files')!.body as { purpose: string; file: string };
  assert.equal(upload.purpose, 'batch');
  const lines = upload.file.trim().split('\n').map(l => JSON.parse(l));
  assert.equal(lines.length, 3); assert.ok(lines.every(l => l.method === 'POST' && l.url === '/v1/responses' && /^lc_/.test(l.custom_id) && l.body.model === 'gpt-6-sol'));
  assert.equal(new Set(lines.map(l => l.custom_id)).size, 3, 'stable unique custom_ids');
  const create = wires.find(w => w.url === '/openai/v1/batches')!.body as Record<string, any>;
  assert.deepEqual(create, { input_file_id: 'file-in-1', endpoint: '/v1/responses', completion_window: '24h', metadata: { locai_batch_id: A.id } });
  const standard = children.reduce((n, c) => n + (textAdmissionEnvelope('openai', 'gpt-6-sol', { ...c.body }) as { baseUsd: number }).baseUsd, 0);
  const trace = getRequestTrace().find(t => t.actionId === `batch:${A.id}` && t.endpoint === '/openai/v1/batches')!;
  assert.ok(Math.abs(trace.reservedUsd! - standard) < 1e-9, `reserved ${trace.reservedUsd} = sum of STANDARD child bounds ${standard} (no Batch discount)`);
  assert.equal(A.submitAttempts.length, 1); assert.equal(A.submitAttempts[0].outcome, 'accepted');
  assert.ok(A.handle?.economicRequestId, 'detached economic identity persisted');
});

/* Provider finishes; results arrive OUT OF ORDER, one child errored without usage, one duplicate line, one unknown id. */
const [c0, c1, c2] = A.children.map(c => c.customId);
routes = [
  [/^GET \/openai\/v1\/batches\/batch_A$/, (() => { let n = 0; return () => json(n++ === 0 ? { id: 'batch_A', status: 'in_progress', request_counts: { total: 3, completed: 1, failed: 0 } } : { id: 'batch_A', status: 'completed', output_file_id: 'file-out', error_file_id: 'file-err', request_counts: { total: 3, completed: 2, failed: 1 } }); })()],
  [/^GET \/openai\/v1\/files\/file-out\/content$/, () => new Response([
    { custom_id: c2, response: { status_code: 200, body: { usage: { input_tokens: 400, output_tokens: 50, input_tokens_details: { cached_tokens: 0 } }, service_tier: 'batch' } } },
    { custom_id: 'lc_not_ours', response: { status_code: 200, body: { usage: { input_tokens: 9, output_tokens: 9 } } } },
    { custom_id: c0, response: { status_code: 200, body: { usage: { input_tokens: 300, output_tokens: 40, input_tokens_details: { cached_tokens: 100 } } } } },
    { custom_id: c0, response: { status_code: 200, body: { usage: { input_tokens: 999, output_tokens: 999 } } } },
  ].map(x => JSON.stringify(x)).join('\n'))],
  [/^GET \/openai\/v1\/files\/file-err\/content$/, () => new Response(JSON.stringify({ custom_id: c1, response: { status_code: 500, body: {} }, error: { message: 'server error', code: 'server_error' } }) + '\n')],
];
const running = await refreshBatch(A.id, { apiKey: 'fixture' });
const settled = await refreshBatch(A.id, { apiKey: 'fixture' });
await provesAsync({ claim: ['BATCH-LIFECYCLE', 'LEDGER-PARITY', 'PRICE-TRUTH'], id: 'v6832.c2.openai_partial_settles_once_unknown_not_zero', evidence: ['production-behavior', 'wire-request'], sourceRef: 'refreshBatch → ingest JSONL by custom_id → settleBatch → settleDetachedRequest → durable budget + ledger' }, async () => {
  assert.equal(running!.state, 'running');
  assert.equal(settled!.state, 'settled');
  const by = (id: string) => settled!.children.find(c => c.customId === id)!;
  assert.equal(by(c0).state, 'succeeded'); assert.equal(by(c2).state, 'succeeded'); assert.equal(by(c1).state, 'errored');
  assert.equal(by(c0).usage!.inputTokens, 300, 'first line wins; duplicate ignored');
  const exp0 = (200 * sol.input * 0.5 + 100 * sol.cachedInput! * 0.5 + 40 * sol.output * 0.5) / 1e6, exp2 = (400 * sol.input * 0.5 + 50 * sol.output * 0.5) / 1e6;
  assert.ok(Math.abs(by(c0).usage!.usd! - exp0) < 1e-12 && Math.abs(by(c2).usage!.usd! - exp2) < 1e-12, 'children priced at the exact Batch rates (incl. batch cached input)');
  assert.equal(childBatchCostUsd('openai', 'gpt-6-sol', { confidence: 'derived' }), null);
  assert.equal(settled!.settlement!.confidence, 'unknown', 'one child without usage → aggregate unknown, known subtotal kept');
  assert.ok(Math.abs(settled!.settlement!.knownUsd - (exp0 + exp2)) < 1e-12);
  assert.match(settled!.settlement!.unknownChildren[0], /errored: no usage reported/);
  await hydrateBudgets([budget]); forgetBudgetProjection(budget.id); await hydrateBudgets([budget]);
  const snap = budgetSnapshot(budget);
  const req = snap.requests.find(r => r.id === A.handle!.economicRequestId)!;
  assert.equal(snap.activeReservationUsd, 0, 'reservation released at settlement');
  assert.ok(Math.abs(req.knownUsd - (exp0 + exp2)) < 1e-12, 'known subtotal is durable');
  assert.equal(req.exposure?.classification, 'bounded', 'the unknown child stays as BOUNDED exposure (standard bound − known), not $0');
  const rows = getLedger().filter(r => r.economicRequestId?.startsWith(`${A.handle!.economicRequestId}#`));
  assert.equal(rows.length, 3, 'one ledger row per child; no wrapper row');
  assert.equal(rows.filter(r => r.spendClassification === 'unknown').length, 1);
  assert.ok(rows.every(r => r.jobId === 'job-batch' && r.taskId && r.attemptId), 'lineage carried per child');
  assert.ok(rows.filter(r => r.economics).every(r => r.economics!.processingModeRequested === 'batch' && r.economics!.modePriceDeltaUsd! < 0), 'mode delta derived per child');
  /* Once only: further refresh/settle do not duplicate anything. */
  const before = getLedger().length;
  await refreshBatch(A.id, { apiKey: 'fixture' }); await settleBatch(A.id);
  assert.equal(getLedger().length, before, 'no duplicate rows on repeat');
  assert.equal(wires.filter(w => w.url === '/openai/v1/batches' && w.method === 'POST').length, 1, 'submitted exactly once');
});

/* Anthropic: submit, cancel mid-flight, ended with one succeeded and one canceled child. */
routes = [
  [/^POST \/anthropic\/v1\/messages\/batches$/, () => json({ id: 'msgbatch_B', type: 'message_batch', processing_status: 'in_progress', request_counts: { processing: 2 } })],
  [/^POST \/anthropic\/v1\/messages\/batches\/msgbatch_B\/cancel$/, () => json({ id: 'msgbatch_B', processing_status: 'canceling' })],
];
const cl = (q: string) => ({ model: 'claude-sonnet-5-5', max_tokens: 300, messages: [{ role: 'user', content: q }] });
const B = await createBatch({ provider: 'anthropic', model: 'claude-sonnet-5-5', endpoint: '/v1/messages', surface: 'hub', authorization: auth, children: [{ lineage: { actionId: 'r1', jobId: 'jb' }, body: cl('one') }, { lineage: { actionId: 'r2', jobId: 'jb' }, body: cl('two') }] }, { apiKey: 'fixture', budget: { id: 'hub:anth-batch:job', ceilingUsd: 1 } });
const cancelling = await cancelBatch(B.id, { apiKey: 'fixture' });
const [b0, b1] = B.children.map(c => c.customId);
routes = [
  [/^GET \/anthropic\/v1\/messages\/batches\/msgbatch_B$/, () => json({ id: 'msgbatch_B', processing_status: 'ended', results_url: 'https://api.anthropic.com/v1/messages/batches/msgbatch_B/results', request_counts: { succeeded: 1, canceled: 1 } })],
  [/^GET \/anthropic\/v1\/messages\/batches\/msgbatch_B\/results$/, () => new Response([
    { custom_id: b1, result: { type: 'canceled' } },
    { custom_id: b0, result: { type: 'succeeded', message: { usage: { input_tokens: 50, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, output_tokens: 20 } } } },
  ].map(x => JSON.stringify(x)).join('\n'))],
];
const Bend = await refreshBatch(B.id, { apiKey: 'fixture' });
await provesAsync({ claim: ['BATCH-LIFECYCLE'], id: 'v6832.c2.anthropic_submit_cancel_partial', evidence: ['wire-request', 'production-behavior'], sourceRef: 'createBatch/cancelBatch/refreshBatch Anthropic adapter' }, async () => {
  const create = wires.find(w => w.url === '/anthropic/v1/messages/batches' && w.method === 'POST')!.body as { requests: Array<{ custom_id: string; params: Record<string, unknown> }> };
  assert.equal(create.requests.length, 2);
  assert.ok(create.requests.every(r => r.params.model === 'claude-sonnet-5-5' && r.params.max_tokens === 300 && !('stream' in r.params)), 'Batch params never stream');
  assert.equal(cancelling!.state, 'cancelling');
  assert.equal(Bend!.state, 'settled');
  assert.equal(Bend!.children.find(c => c.customId === b0)!.state, 'succeeded');
  assert.equal(Bend!.children.find(c => c.customId === b1)!.state, 'cancelled');
  assert.equal(Bend!.settlement!.confidence, 'unknown', 'a canceled child without usage is not assumed free');
  const s = EXACT_MODEL_CONTRACTS.find(c => c.model === 'claude-sonnet-5-5')!.pricing;
  assert.ok(Math.abs(Bend!.settlement!.knownUsd - (50 * s.input * 0.5 + 20 * s.output * 0.5) / 1e6) < 1e-12, 'processed child stays billable after cancel');
});

/* Ack-unknown, rejection, reload and Hard Stop. */
let createCalls = 0;
routes = [
  [/^POST \/openai\/v1\/files$/, () => json({ id: 'file-in-2' })],
  [/^POST \/openai\/v1\/batches$/, () => { createCalls++; throw new TypeError('socket hang up'); }],
];
const C = await createBatch({ provider: 'openai', model: 'gpt-6-sol', endpoint: '/v1/responses', surface: 'decision-lab', authorization: auth, children: kids(2, 'job-c') }, { apiKey: 'fixture', budget: { id: 'hub:c:job', ceilingUsd: 1 } });
routes = [[/^GET \/openai\/v1\/batches\?limit=100$/, () => json({ data: [{ id: 'batch_other', metadata: { locai_batch_id: 'b_someone_else' } }, { id: 'batch_C', status: 'in_progress', metadata: { locai_batch_id: C.id } }] })]];
const Crec = await reconcileAckUnknown(C.id, { apiKey: 'fixture' });
routes = [[/^POST \/openai\/v1\/files$/, () => json({ id: 'file-in-3' })], [/^POST \/openai\/v1\/batches$/, () => json({ error: { message: 'invalid endpoint' } }, 400)]];
const D = await createBatch({ provider: 'openai', model: 'gpt-6-sol', endpoint: '/v1/responses', surface: 'decision-lab', authorization: auth, children: kids(1, 'job-d') }, { apiKey: 'fixture', budget: { id: 'hub:d:job', ceilingUsd: 1 } });
routes = [[/^POST \/openai\/v1\/batches$/, () => json({}, 502)], [/^POST \/openai\/v1\/files$/, () => json({ id: 'file-in-4' })]];
const E = await createBatch({ provider: 'openai', model: 'gpt-6-sol', endpoint: '/v1/responses', surface: 'decision-lab', authorization: auth, children: kids(1, 'job-e') }, { apiKey: 'fixture' });
await provesAsync({ claim: ['BATCH-LIFECYCLE', 'eco.hub_operates_regardless'], id: 'v6832.c2.ack_unknown_never_resubmits', evidence: ['production-behavior', 'wire-request'], sourceRef: 'batchLifecycle submit/reconcileAckUnknown/recoverBatchesAfterReload' }, async () => {
  assert.equal(C.state, 'ack-unknown'); assert.equal(createCalls, 1);
  assert.equal(Crec!.state, 'accepted', 'reconciled by LocAI id in provider metadata'); assert.equal(Crec!.providerBatchId, 'batch_C');
  assert.equal(createCalls, 1, 'never resubmitted');
  assert.ok(C.handle?.economicRequestId, 'the broker economic identity survives the lost acknowledgement');
  routes = [[/^GET \/openai\/v1\/batches\/batch_C$/, () => json({ id: 'batch_C', status: 'completed', output_file_id: 'file-out-C' })],
    [/^GET \/openai\/v1\/files\/file-out-C\/content$/, () => new Response(Crec!.children.map(c => JSON.stringify({ custom_id: c.customId, response: { status_code: 200, body: { usage: { input_tokens: 100, output_tokens: 10 } } } })).join('\n'))]];
  const Cset = await refreshBatch(C.id, { apiKey: 'fixture' });
  assert.equal(Cset!.state, 'settled'); assert.equal(Cset!.settlement!.confidence, 'derived');
  const cb = { id: 'hub:c:job', ceilingUsd: 1 }; await hydrateBudgets([cb]); forgetBudgetProjection(cb.id); await hydrateBudgets([cb]);
  const creq = budgetSnapshot(cb).requests.find(r => r.id === C.handle!.economicRequestId)!;
  assert.equal(creq.state, 'settled', 'the once-ambiguous durable request is settled by reconciliation, not left unresolved');
  assert.ok(Math.abs(creq.knownUsd - Cset!.settlement!.knownUsd) < 1e-12);
  assert.equal(D.state, 'failed-before-submit', 'a definite 4xx validation rejection created nothing'); assert.equal(D.submitAttempts[0].outcome, 'rejected');
  assert.equal(E.state, 'ack-unknown', 'a 502 after submission may have created a batch — not a failure, not a resubmit');
  await idbPut('batch:b_crashed', JSON.stringify({ ...C, id: 'b_crashed', state: 'submitting', providerBatchId: undefined, submitAttempts: [{ at: 1, outcome: 'pending' }], events: [] }));
  const n = wires.length;
  const rec = await recoverBatchesAfterReload();
  assert.ok(rec.some(r => r.id === 'b_crashed' && r.state === 'ack-unknown'), 'reload mid-submission → ack-unknown');
  assert.equal(wires.length, n, 'recovery sends nothing');
  const tight = await createBatch({ provider: 'openai', model: 'gpt-6-sol', endpoint: '/v1/responses', surface: 'hub', authorization: auth, children: kids(3, 'job-t') }, { apiKey: 'fixture', budget: { id: 'hub:tight:job', ceilingUsd: 0.00001, mode: 'hard' } });
  assert.equal(tight.state, 'failed-before-submit'); assert.match(tight.events.at(-1)!.note, /Hard Stop.*Nothing was uploaded/);
  assert.equal(wires.length, n, 'Hard Stop refusal uploads nothing and submits nothing');
  const interactive = await createBatch({ provider: 'openai', model: 'gpt-6-sol', endpoint: '/v1/responses', surface: 'interact', authorization: auth, children: kids(1, 'job-i'), interactive: true }, { apiKey: 'fixture' });
  assert.equal(interactive.state, 'failed-before-submit'); assert.equal(wires.length, n);
  await assert.rejects(() => createBatch({ provider: 'openai', model: 'gpt-6-sol', endpoint: '/v1/responses', surface: 'hub', authorization: undefined as never, children: kids(1) }, { apiKey: 'fixture' }), /explicit owner authorization/);
  assert.equal((await loadBatch(A.id))!.state, 'settled', 'durable across loads');
});

finishEvidenceSuite('v6.8.3.2 Gate C2 — provider Batch lifecycle (OpenAI + Anthropic), offline · $0');
