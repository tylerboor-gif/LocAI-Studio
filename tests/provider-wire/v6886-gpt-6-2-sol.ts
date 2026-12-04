// GPT-6.2 Sol (OpenAI, gpt-6.2-sol): request shape on the real sender, its record's facts on every chat surface, its price and
// price-log rows, and zero integration gaps. Scripted wire, fixed dates, $0 (no provider, no network).
// Facts: wire-in-2-models.md, Sol section only (model page read 2026-12-04; price Ty 2026-12-04). Never a neighbour's.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { sendChatMessage } from '../../src/utils/api';
import { exactContractFor } from '../../src/data/exactModelContracts';
import { PRICE_CHANGES } from '../../src/data/priceChangeLog';
import { exactTextPrice } from '../../src/utils/exactPricing';
import { modelSelectable, staticHubRoster } from '../../src/utils/hubRoster';
import { effortFor, temperatureFor } from '../../src/utils/modelCapabilities';
import { recordRawCatalog, reconcileRawId } from '../../src/utils/modelDiscovery';
import { defaultTextModel } from '../../src/utils/modelDefaults';
import { seedIncumbentProfiles, hubIncumbentCatalogs } from '../../src/utils/incumbentProfiles';
import { OPENAI_CHAT_FALLBACK } from '../../src/utils/openai';
import { FALLBACK_CHAT } from '../../src/utils/gemini';
import { FALLBACK_CLAUDE_CHAT } from '../../src/utils/anthropic';
import { FALLBACK_KIMI_CHAT } from '../../src/utils/kimi';
import { integrationGaps, requestShapeTestFor, CHAT_SURFACES } from '../../src/utils/modelIntegration';
import { INTEGRATION_GRANDFATHER } from '../../src/data/integrationGrandfather';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const SOL = 'gpt-6.2-sol';
const FILE = 'tests/provider-wire/v6886-gpt-6-2-sol.ts';
const NOW = Date.parse('2026-12-05T12:00:00Z');
const original = globalThis.fetch;
const enc = new TextEncoder();
seedIncumbentProfiles(hubIncumbentCatalogs({ gpt: OPENAI_CHAT_FALLBACK, kimi: FALLBACK_KIMI_CHAT, gemini: FALLBACK_CHAT, anthropic: FALLBACK_CLAUDE_CHAT }));

const sse = (events: unknown[]) => { let i = 0; return new ReadableStream<Uint8Array>({ pull(c) { if (i < events.length) c.enqueue(enc.encode(`data: ${JSON.stringify(events[i++])}\n\n`)); else c.close(); } }); };
const sent: Array<{ url: string; body: any }> = [];
async function sol(effort: string | undefined) {
  globalThis.fetch = (async (u: string, init: RequestInit) => {
    sent.push({ url: String(u), body: JSON.parse(String(init.body)) });
    return new Response(sse([{ type: 'response.output_text.delta', delta: 'ok' }, { type: 'response.completed', response: { usage: { input_tokens: 1000, output_tokens: 1000 } } }]), { status: 200, headers: { 'content-type': 'text/event-stream' } });
  }) as typeof fetch;
  try { await sendChatMessage('k', [{ role: 'user', content: 'hi' }], { model: SOL, apiBase: '/openai', maxTokens: 4000, temperature: 0.7, reasoningEffort: effort, appTools: [{ type: 'function', name: 'read_fixture', parameters: { type: 'object', properties: {} } }] } as never, () => {}, () => {}, () => {}); }
  finally { globalThis.fetch = original; }
  return sent.at(-1)!;
}

await provesAsync({ claim: 'v6886.gpt62sol.wire', id: 'v6886.gpt62sol.request_shape', evidence: ['wire-request', 'production-behavior'], sourceRef: 'api.sendChatMessage (OpenAI Responses) for gpt-6.2-sol' }, async () => {
  // LocAI spells the xhigh rung 'extra' (effortFor maps the record's xhigh to it); OpenAI's wire says "xhigh".
  for (const effort of ['low', 'medium', 'high', 'extra', 'max']) {
    const wire = effort === 'extra' ? 'xhigh' : effort;
    const { url, body } = await sol(effort);
    assert.match(url, /responses/, `Responses API: ${url}`);
    assert.equal(body.model, SOL);
    assert.equal(body.reasoning?.effort, wire, `reasoning.effort ${wire} is sent`);
    assert.equal('temperature' in body, false, 'temperature is not supported: left out');
    assert.equal('top_p' in body, false);
    assert.equal(body.max_output_tokens, 4000, 'max_output_tokens is sent');
    assert.ok(Array.isArray(body.tools) && body.tools.some((t: any) => t.type === 'function' && t.name === 'read_fixture'), 'function tools are sent');
  }
  const none = await sol(undefined);
  assert.ok(none.body.reasoning?.effort === undefined || none.body.reasoning.effort === 'medium', `no effort chosen: none or the documented default (medium); got ${none.body.reasoning?.effort}`);
  assert.equal('temperature' in none.body, false, 'no effort chosen: temperature is still left out');
});

proves({ claim: 'v6886.gpt62sol.contract', id: 'v6886.gpt62sol.record_and_controls', evidence: 'production-behavior', sourceRef: 'exactModelContracts gpt-6.2-sol → modelCapabilities' }, () => {
  const c = exactContractFor('openai', SOL)!;
  assert.ok(c, 'the record exists');
  assert.equal(c.contextWindow, 1_050_000); assert.equal(c.maxOutput, 128_000);
  assert.deepEqual(c.efforts, ['low', 'medium', 'high', 'xhigh', 'max']); assert.equal(c.defaultEffort, 'medium');
  assert.deepEqual(c.reasoningModes, ['standard', 'pro']);
  assert.equal(c.params.temperature, 'unsupported'); assert.equal(c.functionCalling, 'supported'); assert.equal(c.structuredOutput, 'supported');
  assert.deepEqual(c.input, ['text', 'image']); assert.deepEqual(c.output, ['text']);
  assert.equal(c.verifiedOn, '2026-12-04');
  assert.ok(c.sources.some(s => s.startsWith('https://developers.openai.com/api/docs/models/gpt-6.2-sol')));
  assert.ok(c.sources.some(s => /^Ty \(owner\), 2026-12-04/.test(s)), 'the $2 / $10 price names Ty, 2026-12-04');
  for (const b of [effortFor('openai', SOL).basis, temperatureFor('openai', SOL).basis]) assert.ok(b !== 'family-rule' && b !== 'fallthrough', `control basis ${b}`);
});

proves({ claim: 'v6886.gpt62sol.price', id: 'v6886.gpt62sol.price_and_log', evidence: 'production-behavior', sourceRef: 'exactPricing.exactTextPrice and priceChangeLog.PRICE_CHANGES for gpt-6.2-sol' }, () => {
  const p = exactTextPrice('openai', SOL, { inputTokens: 1000 })!;
  assert.ok(p); assert.deepEqual([p.input, p.output], [2, 10]);
  for (const [field, to] of [['input', 2], ['output', 10], ['cached-input', 0.1]] as const) {
    const row = PRICE_CHANGES.find(x => x.provider === 'gpt' && x.model === SOL && x.field === field);
    assert.ok(row, `${field} has a price-log row`);
    assert.equal(row!.to, to); assert.equal(row!.from, null); assert.equal(row!.changedOn, '2026-12-04'); assert.ok(row!.source.length > 0, 'with its source');
  }
});

proves({ claim: 'v6886.gpt62sol.surfaces', id: 'v6886.gpt62sol.selectable_supported_defaults_unchanged', evidence: 'production-behavior', sourceRef: 'hubRoster.modelSelectable, modelDiscovery, modelDefaults' }, () => {
  for (const s of CHAT_SURFACES) assert.equal(modelSelectable('openai', SOL, s), true, s);
  assert.ok(OPENAI_CHAT_FALLBACK.some(x => x.id === SOL), 'src/utils/openai.ts lists it');
  assert.ok(staticHubRoster().some(r => r.provider === 'openai' && r.model === SOL), 'on the Hub roster');
  recordRawCatalog('openai', [SOL]); assert.equal(reconcileRawId('openai', SOL).lifecycle, 'supported', 'supported because the record and price exist');
  assert.equal(defaultTextModel('gpt', [{ id: SOL }, { id: 'gpt-6.1-sol' }]), 'gpt-6.1-sol', 'defaults do not change');
});

proves({ claim: 'v6886.gpt62sol.complete', id: 'v6886.gpt62sol.zero_integration_gaps', evidence: 'production-behavior', sourceRef: 'modelIntegration.integrationGaps for gpt-6.2-sol' }, () => {
  assert.deepEqual(integrationGaps('openai', SOL, NOW), [], 'GPT-6.2 Sol: zero integration gaps');
  assert.equal(INTEGRATION_GRANDFATHER[`openai:${SOL}`], undefined, 'not grandfathered');
  assert.equal(requestShapeTestFor('openai', SOL)?.file, FILE);
});

finishEvidenceSuite('v6.8.8.6 — GPT-6.2 Sol wire');
