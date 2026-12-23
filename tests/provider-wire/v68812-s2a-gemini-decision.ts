// v6.8.8.12 session 2A (B1): Google's Gemini Decision 2 on the wire. Protects what leaves this Mac (the body, header and address of
// POST /v1beta/decisions, pinned to Google's own first-party samples), that a reply which is not exactly the questions asked is
// refused, both forms of a safety block, the price (input only) with its ledger row and ceiling, the refusals before any request
// (Zero-egress, local-only, blocked provider, no key), and that Luna's own request and row did not change with the shared send path.
// The network is a stub at the fetch seam. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
import { governorContext, decisionFixture } from '../support/governorFixtures';
import { materializeEvidence, seedCases } from '../../src/utils/governor/evidence';
import { projectEvidenceForCandidate } from '../../src/utils/governor/projection';
import { questionsFor, newId, LUNA, GEMINI_DECISION, type QuestionSet, type Question } from '../../src/utils/governor/protocol';
import { adapterFor } from '../../src/utils/governor/adapter';
import { geminiDecisionBody, geminiAnswerable, geminiDecisionFailure, geminiDecisionUsage, parseGeminiDecisions, sendGeminiDecision, GEMINI_DECISIONS } from '../../src/utils/governor/geminiDecision';
import { sendCloudDecision, ZERO_EGRESS_REFUSAL } from '../../src/utils/governor/cloudDecision';
import { sendLuna, decisionsBody } from '../../src/utils/governor/luna';
import { saveCloudPrefs } from '../../src/utils/tai/cloudPrefs';
import { getLedger } from '../../src/utils/ledger';
import { economicSnapshot } from '../../src/utils/durableBudget';

const snapshot = materializeEvidence(seedCases()[0], governorContext), set = questionsFor(snapshot);
const evidence = projectEvidenceForCandidate(snapshot, GEMINI_DECISION, { scope: 'standard', includeOutcomes: true, includeCostLatency: true });
const C = { claim: undefined as never, evidence: 'production-behavior' as const };

/* Google's own sample request and response (first-party guide), as questions LocAI's protocol holds. */
const SAMPLE: QuestionSet = { id: 'sample', version: 1, label: 'sample', questions: [
  { id: 'is_defect', kind: 'boolean', instructions: 'Is it a defect?' },
  { id: 'next_action', kind: 'categorical', instructions: 'What next?', choices: ['human_escalation', 'replacement_shipment', 'troubleshooting_flow', 'instant_refund'] },
  { id: 'churn_risk', kind: 'ordinal', instructions: 'How likely to leave?', levels: ['No churn signal', 'Mild frustration', 'Mentions alternatives', 'Threatens to cancel'] },
] };
const REPLY = () => ({
  answers: {
    is_defect: { type: 'noul', noul: 0.94, confidence: 0.94 },
    next_action: { type: 'choice', choice: 'human_escalation', probabilities: { human_escalation: 0.76, replacement_shipment: 0.18, troubleshooting_flow: 0.04, instant_refund: 0.02 }, confidence: 0.76 },
    churn_risk: { type: 'score', score: 2.99, legend: { 0: 'No churn signal', 1: 'Mild frustration', 2: 'Mentions alternatives', 3: 'Threatens to cancel' }, probabilities: { 0: 0.0, 1: 0.0, 2: 0.01, 3: 0.99 }, confidence: 0.99 },
  },
  usage: { total_input_tokens: 324, input_tokens_by_modality: [{ modality: 'text', tokens: 324 }], total_output_tokens: 0, total_tokens: 324 },
});

const sent: Array<{ url: string; method?: string; headers: Headers; body: any }> = [];
let reply: () => Response = () => new Response(JSON.stringify(REPLY()));
globalThis.fetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
  sent.push({ url: String(url), method: init?.method, headers: new Headers(init?.headers), body: JSON.parse(String(init?.body)) });
  return reply();
}) as typeof fetch;
const approved = () => ({ id: newId('approved'), ceilingUsd: 0.25, allowUnknownPricing: true });
const call = (over: Record<string, unknown> = {}) => sendGeminiDecision({ apiKey: 'gm-fixture', snapshot, evidence, questions: SAMPLE, runId: newId('run'), budget: approved(), ...over });

proves({ ...C, id: 'v68812.s2a.gemini.body_is_googles_shape', sourceRef: 'governor/geminiDecision geminiDecisionBody' }, () => {
  const body = geminiDecisionBody('the text', SAMPLE);
  assert.deepEqual(body, { model: 'gemini-decision-2', input: 'the text', questions: {
    is_defect: { type: 'noul', instructions: 'Is it a defect?' },
    next_action: { type: 'choice', instructions: 'What next?', criteria: { human_escalation: '', replacement_shipment: '', troubleshooting_flow: '', instant_refund: '' } },
    churn_risk: { type: 'score', instructions: 'How likely to leave?', criteria: ['No churn signal', 'Mild frustration', 'Mentions alternatives', 'Threatens to cancel'] },
  } });
  assert.doesNotMatch(JSON.stringify(body), /"name"|"choices"|"levels"|"predicate"|gpt-|safety_identifier/, 'nothing of Luna\'s wire');
});

await provesAsync({ ...C, id: 'v68812.s2a.gemini.request_on_the_wire', sourceRef: 'sendGeminiDecision → cloudDecision.sendCloudDecision → inferenceFetch' }, async () => {
  sent.length = 0; reply = () => new Response(JSON.stringify(REPLY()));
  const before = getLedger().length; let spent = 0; const budget = approved();
  const r = await call({ budget, onSpend: (n: number) => { spent += n; } });
  assert.equal(sent.length, 1);
  assert.equal(sent[0]!.url, '/gemini/v1beta/decisions'); assert.equal(sent[0]!.method, 'POST');
  assert.equal(sent[0]!.headers.get('x-goog-api-key'), 'gm-fixture');
  assert.equal(sent[0]!.headers.get('authorization'), null);
  assert.equal(sent[0]!.headers.get('content-type'), 'application/json');
  assert.deepEqual(sent[0]!.body, geminiDecisionBody(JSON.stringify(evidence.payload), SAMPLE), 'exactly the recorded projection');
  assert.ok(!JSON.stringify(sent[0]!.body).includes('gm-fixture'), 'the key is in the header only');
  assert.ok(!sent[0]!.body.input.includes(snapshot.id), 'the canonical snapshot is not sent');
  assert.equal(r.status, 'completed', r.error);
  /* 324 input tokens at $0.10 per million. */
  assert.ok(Math.abs(r.usage.usd! - 0.0000324) < 1e-12, String(r.usage.usd));
  assert.equal(r.usage.inputTokens, 324); assert.equal(r.usage.confidence, 'derived');
  assert.equal(getLedger().length, before + 1);
  const row = getLedger().at(-1)!;
  assert.deepEqual([row.provider, row.model, row.operation, row.space, row.inputTokens, row.outputTokens], ['gemini', 'gemini-decision-2', 'governor-audition', 'decision-lab', 324, 0]);
  assert.equal(row.usd, r.usage.usd); assert.equal(row.economicRequestId, r.usage.economicRequestId);
  assert.equal(spent, r.usage.usd); assert.equal(economicSnapshot(budget).settledKnownUsd, r.usage.usd);
});

proves({ ...C, id: 'v68812.s2a.gemini.sample_reply_reads', sourceRef: 'parseGeminiDecisions' }, () => {
  const [yes, choice, level] = parseGeminiDecisions(REPLY(), SAMPLE);
  assert.equal(yes!.value, true); assert.equal(yes!.confidence, 0.94);
  assert.deepEqual(yes!.distribution!.map(d => d.value), [true, false]);
  assert.equal(choice!.value, 'human_escalation'); assert.equal(choice!.confidence, 0.76); assert.equal(choice!.distribution!.length, 4);
  assert.equal(level!.value, 3, 'score 2.99: the most probable level, not the average'); assert.equal(level!.confidence, 0.99);
  assert.match(level!.basis!, /2\.99 of 0 to 3/);
  /* A score whose average sits between levels still names the most probable one. */
  const skew = REPLY(); skew.answers.churn_risk = { ...skew.answers.churn_risk, score: 1.4, probabilities: { 0: 0.45, 1: 0.05, 2: 0.15, 3: 0.35 } };
  assert.equal(parseGeminiDecisions(skew, SAMPLE)[2]!.value, 0);
});

proves({ ...C, id: 'v68812.s2a.gemini.malformed_refused', sourceRef: 'parseGeminiDecisions' }, () => {
  const bad = (why: string, change: (r: any) => void) => { const r: any = REPLY(); change(r); assert.throws(() => parseGeminiDecisions(r, SAMPLE), undefined, why); };
  bad('a missing question', r => { delete r.answers.is_defect; });
  bad('a question nobody asked', r => { r.answers.extra = { type: 'noul', noul: 0.5 }; });
  bad('an option that was not offered', r => { r.answers.next_action.choice = 'delete_account'; });
  bad('a probability for an option not offered', r => { r.answers.next_action.probabilities.other = 0; });
  bad('a missing option probability', r => { delete r.answers.next_action.probabilities.instant_refund; });
  bad('probabilities that do not sum to one', r => { r.answers.next_action.probabilities.human_escalation = 0.4; });
  bad('level probabilities that do not sum to one', r => { r.answers.churn_risk.probabilities['3'] = 0.2; });
  bad('a probability above one', r => { r.answers.is_defect.noul = 1.2; });
  bad('the wrong answer type', r => { r.answers.is_defect.type = 'choice'; });
  bad('a score outside the levels', r => { r.answers.churn_risk.score = 4; });
  bad('a confidence that is not a probability', r => { r.answers.next_action.confidence = 2; });
  bad('no answers and no reason', r => { r.answers = {}; });
  assert.throws(() => parseGeminiDecisions(null, SAMPLE));
});

await provesAsync({ ...C, id: 'v68812.s2a.gemini.safety_both_forms', sourceRef: 'parseGeminiDecisions / geminiDecisionFailure ← sendCloudDecision' }, async () => {
  sent.length = 0;
  reply = () => new Response(JSON.stringify({ error: { code: 'safety', message: 'blocked' } }), { status: 400 });
  const refused = await call();
  assert.equal(refused.status, 'failed'); assert.equal(refused.error, 'Google would not judge this (safety).'); assert.deepEqual(refused.answers, []);
  reply = () => new Response(JSON.stringify({ prompt_feedback: { block_reason: 'SAFETY' }, answers: {}, usage: { total_input_tokens: 10, total_output_tokens: 0 } }));
  const blocked = await call();
  assert.equal(blocked.status, 'completed', blocked.error);
  assert.equal(blocked.answers.length, 3); assert.ok(blocked.answers.every(a => a.refused && a.value === undefined), 'every question reads as refused');
  assert.match(blocked.answers[0]!.basis!, /SAFETY/);
  assert.equal(geminiDecisionFailure(429, { error: { code: 429, message: 'slow  down' } }), 'Gemini Decisions HTTP 429: slow down');
  assert.equal(geminiDecisionUsage({}).usd, undefined, 'no input tokens reported: unpriced, never zero');
});

await provesAsync({ ...C, id: 'v68812.s2a.gemini.option_limits_unsupported_and_unsent', sourceRef: 'geminiUnsupported / geminiAnswerable / geminiDecisionBody' }, async () => {
  const many = (n: number): Question => ({ id: `n${n}`, kind: 'categorical', instructions: 'Pick', choices: Array.from({ length: n }, (_, i) => `o${i}`) });
  const mixed: QuestionSet = { id: 'm', version: 1, label: 'm', questions: [{ id: 'ok', kind: 'boolean', instructions: 'Yes?' }, many(1), many(256), many(255)] };
  const can = geminiAnswerable(evidence, mixed);
  assert.deepEqual(can.answerable, ['ok', 'n255']);
  assert.match(can.unsupported.n1!, /at least two/); assert.match(can.unsupported.n256!, /up to 255/);
  assert.deepEqual(Object.keys(geminiDecisionBody('x', mixed).questions), ['ok', 'n255']);
  assert.deepEqual(adapterFor(GEMINI_DECISION).answerable(evidence, mixed), can, 'the adapter the lab asks says the same');
  sent.length = 0;
  reply = () => new Response(JSON.stringify({ answers: { ok: { type: 'noul', noul: 0.2 }, n255: { type: 'choice', choice: 'o0', probabilities: Object.fromEntries(Array.from({ length: 255 }, (_, i) => [`o${i}`, i ? 0 : 1])) } }, usage: { total_input_tokens: 5 } }));
  const r = await call({ questions: mixed });
  assert.equal(r.status, 'completed', r.error);
  assert.deepEqual(Object.keys(sent[0]!.body.questions), ['ok', 'n255']);
  assert.deepEqual(r.answers.map(a => !!a.unsupported), [false, true, true, false]);
  assert.equal(r.answers[0]!.value, false); assert.equal(r.answers[0]!.confidence, 0.8);
});

await provesAsync({ ...C, id: 'v68812.s2a.gemini.ceiling', sourceRef: 'sendCloudDecision budget admission' }, async () => {
  sent.length = 0; const before = getLedger().length;
  reply = () => new Response(JSON.stringify(REPLY()));
  await assert.rejects(call({ budget: { id: newId('z'), ceilingUsd: 0 } }), /finite positive admission ceiling/);
  await assert.rejects(call({ budget: { id: newId('tiny'), ceilingUsd: 1e-9 } }), /exceeds the audition admission ceiling/);
  const bound = await sendCloudDecision(GEMINI_DECISIONS, { apiKey: 'gm-fixture', input: 'x'.repeat(4000), questions: SAMPLE, runId: newId('run'),
    budget: { id: newId('low'), ceilingUsd: 0.0001, allowUnknownPricing: false }, forecastUsd: null, boundUsd: 0.0004,
    purpose: { surface: 'decision-lab', space: 'decision-lab', stage: 's', operation: 'o', reason: 'r', note: 'n' } });
  assert.equal(bound.status, 'blocked'); assert.equal(bound.usage.usd, 0);
  assert.equal(sent.length, 0); assert.equal(getLedger().length, before);
});

await provesAsync({ ...C, id: 'v68812.s2a.gemini.refusals_before_any_request', sourceRef: 'cloudDecision (Zero-egress) / cloudAudition (policy, key)' }, async () => {
  sent.length = 0; const before = getLedger().length;
  saveCloudPrefs({ zeroEgress: true });
  try {
    await assert.rejects(call(), new RegExp(ZERO_EGRESS_REFUSAL.slice(0, 30)));
    await assert.rejects(sendLuna({ apiKey: 'oa-fixture', snapshot, evidence, questions: set, runId: newId('run'), budget: approved() }), /Zero-egress is on/);
  } finally { saveCloudPrefs({ zeroEgress: false }); }
  const local = structuredClone(snapshot); local.policy.localOnly = true;
  await assert.rejects(call({ snapshot: local }), /Local-only evidence/);
  const blockedSnap = structuredClone(snapshot); blockedSnap.policy.blockedProviders = ['gemini'];
  await assert.rejects(call({ snapshot: blockedSnap }), /Gemini is blocked by owner policy/);
  await assert.rejects(call({ apiKey: '  ' }), /Connect Gemini before/);
  await assert.rejects(adapterFor(GEMINI_DECISION).decide({ snapshot, evidence, questions: SAMPLE, runId: newId('run'), budget: approved() }), /Connect Gemini before/);
  assert.equal(sent.length, 0, 'nothing left this Mac'); assert.equal(getLedger().length, before);
});

await provesAsync({ ...C, id: 'v68812.s2a.luna_unchanged_by_the_shared_send_path', sourceRef: 'governor/luna sendLuna → cloudDecision' }, async () => {
  sent.length = 0; reply = () => new Response(JSON.stringify(decisionFixture(set)));
  const lunaEvidence = projectEvidenceForCandidate(snapshot, LUNA, { scope: 'standard', includeOutcomes: true, includeCostLatency: true });
  const r = await sendLuna({ apiKey: 'oa-fixture', snapshot, evidence: lunaEvidence, questions: set, runId: newId('run'), budget: approved() });
  assert.equal(r.status, 'completed', r.error);
  assert.equal(sent[0]!.url, '/openai/v1/decisions');
  assert.equal(sent[0]!.headers.get('authorization'), 'Bearer oa-fixture'); assert.equal(sent[0]!.headers.get('x-goog-api-key'), null);
  assert.deepEqual(sent[0]!.body, decisionsBody(lunaEvidence, set));
  assert.equal(sent[0]!.body.model, 'gpt-6-luna'); assert.ok(Array.isArray(sent[0]!.body.questions));
  assert.ok(sent[0]!.body.questions.every((q: any) => q.name && ['predicate', 'choice', 'score'].includes(q.type)));
  const row = getLedger().at(-1)!;
  assert.deepEqual([row.provider, row.model, row.operation, row.space, row.runId !== undefined], ['openai', 'gpt-6-luna', 'governor-audition', 'decision-lab', true]);
  assert.equal(row.usd, (75 * 0.10) / 1e6, 'fresh input at its own endpoint price');
});

finishEvidenceSuite('v6.8.8.12 s2A B1 · Gemini Decision 2 on the wire');
