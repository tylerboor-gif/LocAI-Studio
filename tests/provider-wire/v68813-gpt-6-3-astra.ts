// v6.8.8.13 session 5 (B1): GPT-6.3 Astra (OpenAI, gpt-6.3-astra). Request shape on the real sender, its prices and price-log
// rows, its record's facts on every surface, zero integration gaps, and what the Hub says about its audio input. Unlike
// gpt-6.2-astra it has no Pro reasoning mode and no Ultrafast tier. Scripted wire, fixed dates, made-up key, $0.
// Facts: docs/build-contract/v6.8.8.13/SESSION_5.md section B1.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { sendChatMessage } from '../../src/utils/api';
import { exactContractFor } from '../../src/data/exactModelContracts';
import { PRICE_CHANGES } from '../../src/data/priceChangeLog';
import { canonicalTextRates, exactCostUsd, exactRates, exactTextPrice } from '../../src/utils/exactPricing';
import { frontierUsageCost } from '../../src/utils/frontierBilling';
import { fastModeOf } from '../../src/utils/fastMode';
import { modelSelectable, staticHubRoster } from '../../src/utils/hubRoster';
import { effortFor, temperatureFor } from '../../src/utils/modelCapabilities';
import { defaultTextModel } from '../../src/utils/modelDefaults';
import { seedIncumbentProfiles, hubIncumbentCatalogs } from '../../src/utils/incumbentProfiles';
import { OPENAI_CHAT_FALLBACK } from '../../src/utils/openai';
import { FALLBACK_CHAT } from '../../src/utils/gemini';
import { FALLBACK_CLAUDE_CHAT } from '../../src/utils/anthropic';
import { FALLBACK_KIMI_CHAT } from '../../src/utils/kimi';
import { integrationGaps, requestShapeTestFor, CHAT_SURFACES } from '../../src/utils/modelIntegration';
import { INTEGRATION_GRANDFATHER } from '../../src/data/integrationGrandfather';
import { composerPayload } from '../../src/utils/tai/link/composerContract';
import { hubModelContract } from '../../src/utils/hubModelContract';
import { HUB_AUDIO_WORKERS } from '../../src/utils/audioWorker';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
console.warn = () => {};

const ASTRA = 'gpt-6.3-astra';
const FILE = 'tests/provider-wire/v68813-gpt-6-3-astra.ts';
const NOW = Date.parse('2026-12-25T12:00:00Z');
const DATE = '2026-12-25';
const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const original = globalThis.fetch;
const enc = new TextEncoder();
seedIncumbentProfiles(hubIncumbentCatalogs({ gpt: OPENAI_CHAT_FALLBACK, kimi: FALLBACK_KIMI_CHAT, gemini: FALLBACK_CHAT, anthropic: FALLBACK_CLAUDE_CHAT }));

const sse = (events: unknown[]) => { let i = 0; return new ReadableStream<Uint8Array>({ pull(c) { if (i < events.length) c.enqueue(enc.encode(`data: ${JSON.stringify(events[i++])}\n\n`)); else c.close(); } }); };
async function astra(o: { effort?: string; speed?: 'fast'; inputTokens?: number } = {}) {
  const sent: Array<{ url: string; body: any }> = [];
  const done: any[] = [];
  globalThis.fetch = (async (u: string, init: RequestInit) => {
    sent.push({ url: String(u), body: JSON.parse(String(init.body)) });
    return new Response(sse([{ type: 'response.output_text.delta', delta: 'ok' }, { type: 'response.completed', response: { usage: { input_tokens: o.inputTokens ?? 1000, output_tokens: 1000 } } }]), { status: 200, headers: { 'content-type': 'text/event-stream' } });
  }) as typeof fetch;
  try {
    // reasoningMode 'pro' is asked for on purpose: this model has no such mode and it must never reach the wire.
    await sendChatMessage('made-up-key', [{ role: 'user', content: 'hi' }], { model: ASTRA, apiBase: '/openai', maxTokens: 4000, temperature: 0.7, reasoningEffort: o.effort, reasoningMode: 'pro', ...(o.speed ? { speed: o.speed } : {}), appTools: [{ type: 'function', name: 'read_fixture', parameters: { type: 'object', properties: {} } }] } as never, () => {}, () => {}, (u: unknown) => done.push(u));
  } finally { globalThis.fetch = original; }
  assert.equal(sent.length, 1, 'exactly one request');
  return { url: sent[0]!.url, body: sent[0]!.body, done: done[0] };
}
const near = (got: number, want: number, what: string) => assert.ok(Math.abs(got - want) < 1e-9, `${what}: got ${got}, want ${want}`);
const neverSent = (body: unknown) => { const text = JSON.stringify(body); for (const word of ['"pro"', 'ultrafast', 'persistent']) assert.ok(!text.includes(word), `${word} is never sent: ${text}`); };

await provesAsync({ ...C, id: 'v68813.s5.astra63.request_shape', evidence: ['wire-request', 'production-behavior'], sourceRef: 'api.sendChatMessage (OpenAI Responses) for gpt-6.3-astra' }, async () => {
  for (const effort of ['low', 'medium', 'high', 'extra', 'max']) {
    const wire = effort === 'extra' ? 'xhigh' : effort;
    const { url, body } = await astra({ effort });
    assert.match(url, /\/openai\/.*responses/, `Responses API: ${url}`);
    assert.equal(body.model, ASTRA);
    assert.deepEqual(body.reasoning, { effort: wire }, `reasoning carries effort ${wire} and no mode`);
    assert.equal('temperature' in body, false, 'temperature is not supported: left out');
    assert.equal('top_p' in body, false);
    assert.equal(body.max_output_tokens, 4000);
    assert.ok(Array.isArray(body.tools) && body.tools.some((t: any) => t.type === 'function' && t.name === 'read_fixture'), 'function tools are sent');
    assert.equal('service_tier' in body, false, 'no speed asked: no tier');
    neverSent(body);
  }
  const none = await astra();
  assert.equal(none.body.reasoning?.mode, undefined);
  assert.ok(none.body.reasoning?.effort === undefined || none.body.reasoning.effort === 'medium', `no effort chosen: ${none.body.reasoning?.effort}`);
  assert.equal('temperature' in none.body, false);
  assert.equal('top_p' in none.body, false);
  neverSent(none.body);
});

await provesAsync({ ...C, id: 'v68813.s5.astra63.fast_tier', evidence: ['wire-request', 'production-behavior'], sourceRef: 'api.sendChatMessage service_tier and fastMode.fastModeOf for gpt-6.3-astra' }, async () => {
  const fast = await astra({ effort: 'high', speed: 'fast' });
  assert.equal(fast.body.service_tier, 'fast');
  neverSent(fast.body);
  const plain = await astra({ effort: 'high' });
  assert.equal('service_tier' in plain.body, false);
  const offer = fastModeOf('openai', ASTRA);
  assert.ok(offer.offered);
  if (offer.offered) {
    assert.equal(offer.offer.multiplier, 2);
    assert.equal(offer.offer.name, 'Fast mode');
    const other = fastModeOf('openai', 'gpt-6.2-astra');
    assert.ok(other.offered && other.offer.name === offer.offer.name, 'named as the others are');
    assert.deepEqual([offer.offer.input, offer.offer.output], [16, 80]);
    assert.deepEqual(offer.offer.request, { body: { service_tier: 'fast' } });
  }
});

await provesAsync({ ...C, id: 'v68813.s5.astra63.prices', sourceRef: 'exactPricing.exactRates/canonicalTextRates/exactCostUsd, frontierBilling.frontierUsageCost, priceChangeLog for gpt-6.3-astra' }, async () => {
  const table: Array<[number, boolean, [number, number, number, number]]> = [
    [1_000, false, [8, 40, 0.40, 10]], [272_000, false, [8, 40, 0.40, 10]], [272_001, false, [16, 60, 0.80, 20]],
    [1_000, true, [16, 80, 0.80, 20]], [272_000, true, [16, 80, 0.80, 20]], [272_001, true, [32, 120, 1.60, 40]]];
  for (const [tokens, isFast, want] of table) {
    const mode = isFast ? { fast: true } : {};
    const exact = exactRates('openai', ASTRA, tokens, mode, DATE);
    assert.ok(exact?.ok, `${tokens} fast=${isFast}`);
    const canonical = canonicalTextRates('openai', ASTRA, tokens, mode);
    assert.ok(canonical, `${tokens} fast=${isFast} canonical`);
    for (const r of [exact!.ok ? exact!.rates : null, canonical!.rates] as any[]) {
      assert.deepEqual([r.input, r.output, r.cachedInput, r.cacheWrite], want, `${tokens} input tokens, fast=${isFast}`);
    }
  }
  const shown = exactTextPrice('openai', ASTRA, { date: DATE, inputTokens: 1000 })!;
  assert.deepEqual([shown.input, shown.output, shown.cachedInput], [8, 40, 0.40]);
  // A long request: 300,000 input (100,000 cached, 50,000 written to cache, 150,000 fresh) and 1,000 output.
  // Standard: 150000*16 + 100000*0.80 + 50000*20 + 1000*60 = 3,540,000 per million = $3.54. Fast is twice that.
  const usage = { inputTokens: 300_000, outputTokens: 1000, cachedInputTokens: 100_000, cacheWriteTokens: 50_000 };
  const std = exactRates('openai', ASTRA, 300_000, {}, DATE);
  assert.ok(std?.ok);
  if (std?.ok) near(exactCostUsd(std.rates, usage), 3.54, 'exactCostUsd long standard');
  near(frontierUsageCost('openai', ASTRA, usage)!, 3.54, 'frontierUsageCost long standard');
  near(frontierUsageCost('openai', ASTRA, { ...usage, serviceTier: 'fast' })!, 7.08, 'frontierUsageCost long fast');
  // Through the sender: 300,000 fresh input and 1,000 output is $4.86 standard, $9.72 fast.
  for (const [speed, usd] of [[undefined, 4.86], ['fast', 9.72]] as const) {
    const r = await astra({ effort: 'low', speed, inputTokens: 300_000 });
    near(r.done.receipt?.usd ?? r.done.cost, usd, `sender bill, speed ${speed ?? 'standard'}`);
  }
  for (const [field, to] of [['input', 8], ['output', 40], ['cached-input', 0.4]] as const) {
    const row = PRICE_CHANGES.find(x => x.provider === 'gpt' && x.model === ASTRA && x.field === field);
    assert.ok(row, `${field} has a price-log row`);
    assert.equal(row!.to, to); assert.equal(row!.from, null); assert.equal(row!.changedOn, '2026-12-24');
    assert.ok(row!.source.includes(ASTRA), `with its own source: ${row!.source}`);
  }
});

proves({ ...C, id: 'v68813.s5.astra63.record_facts', sourceRef: 'data/exactModelContracts gpt-6.3-astra, modelCapabilities' }, () => {
  const c = exactContractFor('openai', ASTRA)!;
  assert.ok(c, 'the record exists');
  assert.equal(c.label, 'GPT-6.3 Astra');
  assert.equal(c.released, '2026-12-11'); assert.equal(c.knowledgeCutoff, '2026-05-18'); assert.equal(c.lifecycle, 'active');
  assert.equal(c.contextWindow, 1_050_000); assert.equal(c.maxOutput, 128_000);
  assert.deepEqual(c.outputLimit, { kind: 'tokens', value: 128_000 });
  assert.deepEqual(c.efforts, ['low', 'medium', 'high', 'xhigh', 'max']); assert.equal(c.defaultEffort, 'medium');
  assert.deepEqual(c.reasoningModes, ['standard']);
  assert.equal(c.params.temperature, 'unsupported'); assert.equal(c.functionCalling, 'supported'); assert.equal(c.structuredOutput, 'supported');
  assert.deepEqual(c.input, ['text', 'image', 'audio']); assert.deepEqual(c.output, ['text']);
  assert.deepEqual(c.hostedTools, ['webSearch', 'fileSearch', 'imageGeneration', 'codeInterpreter', 'hostedShell', 'applyPatch', 'skills', 'computerUse', 'mcp', 'toolSearch']);
  assert.deepEqual(c.sources, ['https://developers.openai.com/api/docs/models/gpt-6.3-astra', 'https://developers.openai.com/api/docs/guides/latest-model',
    'https://developers.openai.com/api/docs/models', 'https://openai.com/index/introducing-gpt-6-3-astra/']);
  for (const b of [effortFor('openai', ASTRA).basis, temperatureFor('openai', ASTRA).basis]) assert.ok(b !== 'family-rule' && b !== 'fallthrough', `control basis ${b}`);
});

proves({ ...C, id: 'v68813.s5.astra63.surfaces_and_gaps', sourceRef: 'hubRoster, modelDefaults, modelIntegration.integrationGaps, link/composerContract.composerPayload' }, () => {
  for (const s of CHAT_SURFACES) assert.equal(modelSelectable('openai', ASTRA, s), true, s);
  assert.ok(OPENAI_CHAT_FALLBACK.some(x => x.id === ASTRA && x.label === 'GPT-6.3 Astra'), 'src/utils/openai.ts lists it');
  assert.ok(staticHubRoster().some(r => r.provider === 'openai' && r.model === ASTRA), 'on the Hub roster');
  assert.equal(defaultTextModel('gpt', [{ id: ASTRA }, { id: 'gpt-6.1-sol' }]), 'gpt-6.1-sol', 'defaults do not change');
  assert.equal(defaultTextModel('gpt', OPENAI_CHAT_FALLBACK), 'gpt-6.1-sol', 'defaults do not change on the built-in list');
  assert.deepEqual(integrationGaps('openai', ASTRA, NOW), [], 'GPT-6.3 Astra: zero integration gaps');
  assert.equal(INTEGRATION_GRANDFATHER[`openai:${ASTRA}`], undefined, 'not grandfathered');
  assert.equal(requestShapeTestFor('openai', ASTRA)?.file, FILE);
  const payload = composerPayload({ date: DATE });
  const chat = payload.interact.models.find(m => m.provider === 'openai' && m.model === ASTRA);
  assert.ok(chat, 'the composer contract lists it for Interact');
  assert.equal(chat!.label, 'GPT-6.3 Astra');
  assert.ok(payload.roundtable.seats.some(s => s.models.some(m => m.provider === 'openai' && m.model === ASTRA)), 'and for a Roundtable seat');
});

proves({ ...C, id: 'v68813.s5.astra63.hub_audio_unknown', sourceRef: 'hubModelContract input.audio for gpt-6.3-astra and the proven audioWorker entries' }, () => {
  const h = hubModelContract('openai', ASTRA);
  assert.equal(h.input.audio.value, 'unknown', 'the Hub has no proven audio route to it');
  assert.deepEqual(h.contradictions, []);
  assert.equal(h.input.text.value, 'supported'); assert.equal(h.input.image.value, 'supported');
  const workers = [...HUB_AUDIO_WORKERS].map(k => k.split(':') as [string, string]);
  const gemini = workers.filter(([p]) => p === 'gemini'), gpt = workers.filter(([p]) => p === 'gpt');
  assert.ok(gemini.length > 0 && gpt.length > 0, 'there are proven Gemini and GPT-Audio workers to compare with');
  for (const [p, id] of [...gemini, ...gpt]) assert.equal(hubModelContract((p === 'gpt' ? 'openai' : p) as 'openai' | 'gemini', id).input.audio.value, 'supported', `${p}:${id}`);
});

finishEvidenceSuite('v6.8.8.13 s5 — GPT-6.3 Astra wire');
