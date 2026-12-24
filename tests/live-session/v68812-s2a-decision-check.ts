// v6.8.8.12 session 2A (B2): "Decision check", the shared paid call and the new-model card's use of it. Protects who judges (Gemini,
// else OpenAI, else a reason; nothing under Zero-egress), how an answer reads as a row (sure, not sure, the opposite), that a check
// never throws, is bounded before it is sent and refused above its ceiling, that a model card is checked only against the passages
// TIA read (a fact entered by hand is listed and never sent), that a stored answer stops applying when a fact changes, and that
// TIA's packet keeps the passage for a found fact and for a price still to confirm. Stubbed network and web. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
import { decisionCheckReady, runDecisionCheck, checkBoundUsd, yesNo, checkCost, checkSummary, storedCheckKeys, CHECK_CEILING_USD, SURE } from '../../src/utils/decisionCheck';
import { modelCheckPlan, modelCheckOf, modelCheckRunning, checkModel, resetModelChecksForTests } from '../../src/utils/modelDecisionCheck';
import { GEMINI_DECISIONS } from '../../src/utils/governor/geminiDecision';
import { LUNA_DECISIONS } from '../../src/utils/governor/luna';
import { CLOUD_PREF_DEFAULTS, cloudBlockedReason, saveCloudPrefs } from '../../src/utils/tai/cloudPrefs';
import { setGeminiKey, clearGeminiKey } from '../../src/utils/gemini';
import { getLedger } from '../../src/utils/ledger';
import { recordRawCatalog, pendingDiscoveries, packetFor, learnAndIntegrate, updatePacketFact, __resetDiscoveriesForTests, type PacketField } from '../../src/utils/modelDiscovery';
import { preparePacketFor } from '../../src/utils/tai/analyst/live';
import { setAnalystBackingForTests, loadAnalyst } from '../../src/utils/tai/analyst/store';
import { setActivityTransportForTests } from '../../src/utils/tai/activity/client';
import { PACKET_FIELD_QUESTION } from '../../src/utils/researchFindings';
import type { PacketWeb, WebPage, RankedPassage } from '../../src/utils/tai/analyst/packet';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const sent: Array<{ url: string; body: any }> = [];
/** What the judge says to each question, by id; 0.9 for a yes/no it is not told about. */
let noul: (id: string) => number = () => 0.9;
let reply: ((body: any) => Response) | null = null;
globalThis.fetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
  const body = JSON.parse(String(init!.body));
  sent.push({ url: String(url), body });
  if (reply) return reply(body);
  const answers = Object.fromEntries(Object.entries(body.questions as Record<string, any>).map(([id, q]) => {
    if (q.type === 'noul') return [id, { type: 'noul', noul: noul(id), confidence: Math.max(noul(id), 1 - noul(id)) }];
    const keys = Object.keys(q.criteria);
    return [id, { type: 'choice', choice: keys[0], probabilities: Object.fromEntries(keys.map((k, i) => [k, i ? 0 : 1])), confidence: 1 }];
  }));
  return new Response(JSON.stringify({ answers, usage: { total_input_tokens: 1000, total_output_tokens: 0 } }));
}) as typeof fetch;
setActivityTransportForTests((async () => ({ ok: true, status: 200, json: async () => ({ entry: { id: 'a' } }) } as Response)) as typeof fetch);
let mem: string | null = null;
setAnalystBackingForTests({ load: async () => mem, save: async t => { mem = t; } }); await loadAnalyst();

const items = [yesNo('a', 'Fact A', 'Is A so?', true, { good: 'A is so.', bad: 'A is not so.' }), yesNo('b', 'Fact B', 'Is B so?', false, { good: 'No B.', bad: 'There is B.' })];
const PURPOSE = { space: 'hub', operation: 'test-check', reason: 'test' };
const keys = { gemini: 'gm-fixture', openai: 'oa-fixture' };

proves({ ...C, id: 'v68812.s2a.check.who_judges', sourceRef: 'decisionCheck.decisionCheckReady / storedCheckKeys' }, () => {
  const both = decisionCheckReady(keys, null); assert.ok(both.ready); assert.equal(both.judge, GEMINI_DECISIONS); assert.equal(both.key, 'gm-fixture'); assert.equal(both.label, 'Gemini Decision 2');
  const oa = decisionCheckReady({ gemini: '', openai: 'oa-fixture' }, null); assert.ok(oa.ready); assert.equal(oa.judge, LUNA_DECISIONS); assert.equal(oa.key, 'oa-fixture'); assert.equal(oa.label, 'GPT-6 Luna');
  const none = decisionCheckReady({ gemini: '', openai: '' }, null); assert.ok(!none.ready); assert.match(none.reason, /Connect a Gemini key \(or an OpenAI key\)/);
  const off = decisionCheckReady(keys, cloudBlockedReason({ ...CLOUD_PREF_DEFAULTS, zeroEgress: true })); assert.ok(!off.ready); assert.match(off.reason, /Zero-egress is on/);
  const damaged = decisionCheckReady(keys, cloudBlockedReason({ ...CLOUD_PREF_DEFAULTS, unreadable: 'TIA’s saved cloud settings are damaged.' })); assert.ok(!damaged.ready); assert.match(damaged.reason, /damaged.*Nothing leaves this Mac/, 'settings that cannot be read count as on');
  /* The stored keys and switch are what it reads when nothing is passed. */
  localStorage.setItem('grok-studio-openai-key', ' oa-stored ');
  assert.deepEqual(storedCheckKeys(), { gemini: '', openai: 'oa-stored' });
  setGeminiKey('gm-stored');
  const stored = decisionCheckReady(); assert.ok(stored.ready && stored.key === 'gm-stored');
  saveCloudPrefs({ zeroEgress: true });
  assert.equal(decisionCheckReady().ready, false);
  saveCloudPrefs({ zeroEgress: false }); clearGeminiKey(); localStorage.removeItem('grok-studio-openai-key');
});

proves({ ...C, id: 'v68812.s2a.check.row_states', sourceRef: 'decisionCheck.yesNo.read' }, () => {
  const answer = (p: number) => ({ questionId: 'a', kind: 'boolean' as const, value: p >= 0.5, confidence: Math.max(p, 1 - p), distribution: [{ value: true, probability: p }, { value: false, probability: 1 - p }] });
  const want = yesNo('w', 'W', 'q', true, { good: 'Yes it does.', bad: 'It does not.' });
  assert.deepEqual(want.read(answer(0.9)), { state: 'pass', words: 'Yes it does.', probability: 0.9 });
  assert.equal(want.read(answer(SURE)).state, 'pass');
  const unsure = want.read(answer(0.5)); assert.equal(unsure.state, 'unsure'); assert.equal(unsure.words, 'Not sure: it does not.');
  const bad = want.read(answer(0.1)); assert.equal(bad.state, 'warn'); assert.equal(bad.words, 'It does not.'); assert.ok(Math.abs(bad.probability! - 0.9) < 1e-9, 'how sure it is of what the row says');
  const dont = yesNo('n', 'N', 'q', false, { good: 'No.', bad: 'Yes, there is.' });
  assert.equal(dont.read(answer(0.05)).state, 'pass'); assert.equal(dont.read(answer(0.95)).state, 'warn'); assert.equal(dont.read(answer(0.45)).state, 'unsure');
  assert.equal(checkCost(null), 'cost not reported'); assert.equal(checkCost(0), '$0'); assert.equal(checkCost(0.00002), 'under $0.0001'); assert.equal(checkCost(0.0004), '$0.0004');
});

await provesAsync({ ...C, id: 'v68812.s2a.check.runs_bounded_and_metered', sourceRef: 'runDecisionCheck → sendCloudDecision' }, async () => {
  sent.length = 0; reply = null; noul = id => (id === 'a' ? 0.9 : 0.8);
  const before = getLedger().length; const spent: Array<[number, string]> = [];
  const r = await runDecisionCheck({ items, input: 'evidence', purpose: PURPOSE, ready: decisionCheckReady(keys, null), onSpend: (u, p) => spent.push([u, p]) });
  assert.equal(r.error, undefined);
  assert.deepEqual(r.rows.map(x => [x.id, x.state]), [['a', 'pass'], ['b', 'warn']]);
  assert.equal(checkSummary(r), '1 of 2 to look at');
  assert.ok(Math.abs(r.usd! - 0.0001) < 1e-12); assert.equal(r.inputTokens, 1000);
  assert.equal(sent.length, 1); assert.equal(sent[0]!.url, '/gemini/v1beta/decisions'); assert.equal(sent[0]!.body.input, 'evidence');
  const row = getLedger().at(-1)!; assert.equal(getLedger().length, before + 1);
  assert.deepEqual([row.provider, row.operation, row.space, row.usd], ['gemini', 'test-check', 'hub', r.usd]);
  assert.deepEqual(spent, [[r.usd!, 'gemini']]);
  const bytes = new TextEncoder().encode(JSON.stringify(sent[0]!.body)).length;
  assert.ok(Math.abs(checkBoundUsd(GEMINI_DECISIONS, 'evidence', items)! - bytes * 0.1 / 1e6) < 1e-12, 'a token per byte sent');
});

await provesAsync({ ...C, id: 'v68812.s2a.check.never_throws_and_refuses_above_the_ceiling', sourceRef: 'runDecisionCheck' }, async () => {
  sent.length = 0; reply = null; const before = getLedger().length, ready = decisionCheckReady(keys, null);
  const big = 'x'.repeat(300_000);
  assert.ok(checkBoundUsd(GEMINI_DECISIONS, big, items)! > CHECK_CEILING_USD, 'the fixture is above the ceiling');
  const above = await runDecisionCheck({ items, input: big, purpose: PURPOSE, ready });
  assert.ok(above.error, 'refused'); assert.deepEqual(above.rows, []);
  assert.equal(sent.length, 0, 'refused before any request'); assert.equal(getLedger().length, before);
  saveCloudPrefs({ zeroEgress: true });
  const off = await runDecisionCheck({ items, input: 'e', purpose: PURPOSE });
  const stale = await runDecisionCheck({ items, input: 'e', purpose: PURPOSE, ready });
  saveCloudPrefs({ zeroEgress: false });
  assert.match(off.error!, /Zero-egress is on/); assert.match(stale.error!, /Zero-egress is on/, 'switched on after it was ready: still nothing');
  assert.equal(sent.length, 0);
  assert.equal((await runDecisionCheck({ items: [], input: 'e', purpose: PURPOSE, ready })).error, 'There is nothing to check yet.');
  for (const broken of [() => new Response('not json'), () => new Response(JSON.stringify({ error: { message: 'down' } }), { status: 500 }), () => { throw new Error('offline'); },
    () => new Response(JSON.stringify({ answers: {}, prompt_feedback: { block_reason: 'SAFETY' } }))]) {
    reply = broken as never;
    const r = await runDecisionCheck({ items, input: 'e', purpose: PURPOSE, ready });
    assert.ok(r.error, 'says so'); assert.deepEqual(r.rows, []); assert.equal(checkSummary(r), r.error);
  }
  reply = null;
});

/* ── the new-model card ── */
const NOW = Date.parse('2026-11-22T12:00:00Z');
const page = (url: string, title: string, textOf: string): WebPage => ({ url, title, text: textOf, fetchedAt: NOW });
const PRICES = page('https://developers.openai.com/api/docs/pricing', 'API pricing', 'Pricing per 1M tokens.\nModel gpt-9.9-astra-fixture: input $2.50; cached input $0.25; output $10.00.');
const LIMITS = page('https://example.test/astra', 'GPT-9.9 Astra Fixture', 'GPT-9.9 Astra Fixture accepts text and image input and writes text. Context window: 400,000 tokens. Max output: 128,000 tokens.');
const MODEL = { provider: 'openai' as const, model: 'gpt-9.9-astra-fixture' };
const found: Partial<Record<PacketField, Record<string, string>>> = { 'limits.context': { value: '400,000 tokens', source: 'W1' }, 'modalities.input': { value: 'text and image', source: 'W1' }, 'pricing.output': { value: '$10.00', source: 'W1' } };

await provesAsync({ ...C, id: 'v68812.s2a.check.packet_keeps_the_passage', sourceRef: 'analyst/packet.preparePacket → modelDiscovery PacketFact.passage / candidate.passage' }, async () => {
  __resetDiscoveriesForTests();
  recordRawCatalog('openai', [{ id: MODEL.model, displayName: 'GPT-9.9 Astra Fixture' }]);
  const d = pendingDiscoveries().find(x => x.model === MODEL.model)!;
  const web: PacketWeb = { pagesOn: async () => true,
    read: async q => (/pricing/.test(q) ? [PRICES] : /context window/.test(q) ? [LIMITS] : [page('https://example.test/o', 'Other', 'Nothing about gpt-9.9-astra-fixture here.')]),
    rank: async (_q, pages): Promise<RankedPassage[]> => pages.map((p, i) => ({ label: `W${i + 1}`, text: p.text, page: p })) };
  const run = await preparePacketFor(d, { web, ask: async q => { const f = (Object.keys(found) as PacketField[]).find(k => q.prompt.includes(`The fact: ${PACKET_FIELD_QUESTION[k]}.`)); return f ? found[f]! : { value: '', source: 'not_found' }; } });
  assert.equal(run.state, 'done');
  const facts = packetFor('openai', MODEL.model)!.facts;
  assert.equal(facts['limits.context'].status, 'known'); assert.equal(facts['limits.context'].passage, LIMITS.text);
  assert.equal(facts['modalities.input'].passage, LIMITS.text);
  assert.equal(facts['pricing.output'].candidate?.passage, PRICES.text);
});

await provesAsync({ ...C, id: 'v68812.s2a.check.model_card_asks_only_about_passages', sourceRef: 'modelDecisionCheck.modelCheckPlan / checkModel / modelCheckOf' }, async () => {
  resetModelChecksForTests();
  const id = packetFor('openai', MODEL.model)!.id;
  updatePacketFact(id, 'tools.hosted', { value: 'HANDWRITTEN-TOOLS', status: 'known', by: 'ty', source: 'Ty' });
  const plan = modelCheckPlan(MODEL);
  assert.deepEqual(plan.byHand.includes('Built-in tools') || plan.byHand.some(l => /tools/i.test(l)), true, `listed as not checked: ${plan.byHand}`);
  const sentText = JSON.stringify([plan.input, plan.items.map(i => i.question)]);
  assert.ok(!sentText.includes('HANDWRITTEN-TOOLS'), 'a by-hand fact is never sent');
  const passages = JSON.parse(plan.input).passages as Array<{ read_for: string; page: string; text: string }>;
  assert.deepEqual([...new Set(passages.map(p => p.text))].sort(), [LIMITS.text, PRICES.text].sort(), 'the passages, never the card’s words');
  const ids = plan.items.map(i => i.question.id);
  for (const want of ['limits_context', 'modalities_input', 'pricing_output', 'contradiction', 'fast', 'audio', 'how_it_thinks']) assert.ok(ids.includes(want), `${want} in ${ids}`);
  const q = (qid: string) => plan.items.find(i => i.question.id === qid)!;
  assert.match((q('limits_context').question as { instructions: string }).instructions, /context window.*gpt-9\.9-astra-fixture \(OpenAI\) is "400,000 tokens"|is "400,000/i);
  /* No fast mode and no audio on the card: "no" is the green answer, "yes" is flagged. */
  const answer = (p: number) => ({ questionId: 'x', kind: 'boolean' as const, value: p >= 0.5, confidence: Math.max(p, 1 - p), distribution: [{ value: true, probability: p }, { value: false, probability: 1 - p }] });
  for (const qid of ['contradiction', 'fast', 'audio']) { assert.equal(q(qid).read(answer(0.05)).state, 'pass', qid); assert.equal(q(qid).read(answer(0.95)).state, 'warn', qid); }
  const think = q('how_it_thinks'); assert.equal(think.question.kind, 'categorical');
  assert.equal(think.read({ questionId: 'how_it_thinks', kind: 'categorical', value: 'adaptive', confidence: 0.9 }).state, 'pass');
  assert.equal(think.read({ questionId: 'how_it_thinks', kind: 'categorical', value: 'not_stated', confidence: 0.9 }).state, 'warn');

  /* A card that also has a "thinking" fact keeps both questions: every answer is read by its own id. */
  updatePacketFact(id, 'thinking', { value: 'adaptive', status: 'known', by: 'tia', passage: 'It thinks adaptively.', sourceUrl: LIMITS.url });
  const both = modelCheckPlan(MODEL), asked = both.items.map(i => i.question.id);
  assert.equal(new Set(asked).size, asked.length, `no id twice: ${asked}`);
  assert.ok(asked.includes('thinking') && asked.includes('how_it_thinks'));
  updatePacketFact(id, 'thinking', { value: null, status: 'unknown', by: 'tia' });

  assert.equal(modelCheckOf(MODEL), null, 'nothing asked yet');
  sent.length = 0; reply = null; noul = id => (['contradiction', 'fast', 'audio'].includes(id) ? 0.05 : 0.95);
  const going = checkModel(MODEL, { ready: decisionCheckReady(keys, null) });
  assert.equal(modelCheckRunning(MODEL), true);
  await checkModel(MODEL, { ready: decisionCheckReady(keys, null) });
  await going;
  assert.equal(modelCheckRunning(MODEL), false); assert.equal(sent.length, 1, 'a second press while it runs asks nothing');
  assert.equal(sent[0]!.body.input, plan.input);
  assert.ok(!JSON.stringify(sent[0]!.body).includes('HANDWRITTEN-TOOLS'));
  const kept = modelCheckOf(MODEL)!;
  assert.equal(kept.rows.length, plan.items.length); assert.equal(kept.error, undefined);
  assert.equal(getLedger().at(-1)!.operation, 'model-decision-check'); assert.equal(getLedger().at(-1)!.space, 'new-models');
  /* A by-hand change the check never saw leaves it standing; a checked fact that changes does not. */
  updatePacketFact(id, 'tools.hosted', { value: 'OTHER', status: 'known', by: 'ty', source: 'Ty' });
  assert.ok(modelCheckOf(MODEL), 'evidence unchanged');
  updatePacketFact(id, 'limits.context', { ...packetFor('openai', MODEL.model)!.facts['limits.context'], value: 500000, stated: '500,000 tokens' });
  assert.equal(modelCheckOf(MODEL), null, 'the older answer does not vouch for the new fact');
});

await provesAsync({ ...C, id: 'v68812.s2a.check.all_by_hand_sends_nothing', sourceRef: 'modelDecisionCheck' }, async () => {
  __resetDiscoveriesForTests(); resetModelChecksForTests(); sent.length = 0;
  recordRawCatalog('openai', ['gpt-9-listed-only']);
  const m = { provider: 'openai' as const, model: 'gpt-9-listed-only' };
  const p = learnAndIntegrate({ ...m, firstSeenAt: 1 });
  updatePacketFact(p.id, 'pricing.input', { value: 1, status: 'known', source: 'Ty' });
  const plan = modelCheckPlan(m);
  assert.deepEqual([plan.items.length, plan.input], [0, '']); assert.ok(plan.byHand.length >= 1);
  await checkModel(m, { ready: decisionCheckReady(keys, null) });
  assert.equal(sent.length, 0);
});

finishEvidenceSuite('v6.8.8.12 s2A B2 · Decision check and the new-model card · $0');
