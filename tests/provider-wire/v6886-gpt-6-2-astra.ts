// GPT-6.2 Astra (OpenAI, gpt-6.2-astra): request shape on the real sender, its record's facts on every chat surface, its price and
// price-log rows, and zero integration gaps. Scripted wire, fixed dates, $0 (no provider, no network).
// Facts: wire-in-2-models.md, Astra section only (model page read 2026-11-24 and 2026-12-04; function-calling guide read
// 2026-11-24). Never a neighbour's.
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

const ASTRA = 'gpt-6.2-astra';
const FILE = 'tests/provider-wire/v6886-gpt-6-2-astra.ts';
const NOW = Date.parse('2026-12-05T12:00:00Z');
const original = globalThis.fetch;
const enc = new TextEncoder();
seedIncumbentProfiles(hubIncumbentCatalogs({ gpt: OPENAI_CHAT_FALLBACK, kimi: FALLBACK_KIMI_CHAT, gemini: FALLBACK_CHAT, anthropic: FALLBACK_CLAUDE_CHAT }));

const sse = (events: unknown[]) => { let i = 0; return new ReadableStream<Uint8Array>({ pull(c) { if (i < events.length) c.enqueue(enc.encode(`data: ${JSON.stringify(events[i++])}\n\n`)); else c.close(); } }); };
const sent: Array<{ url: string; body: any }> = [];
async function astra(effort: string | undefined) {
  globalThis.fetch = (async (u: string, init: RequestInit) => {
    sent.push({ url: String(u), body: JSON.parse(String(init.body)) });
    return new Response(sse([{ type: 'response.output_text.delta', delta: 'ok' }, { type: 'response.completed', response: { usage: { input_tokens: 1000, output_tokens: 1000 } } }]), { status: 200, headers: { 'content-type': 'text/event-stream' } });
  }) as typeof fetch;
  try { await sendChatMessage('k', [{ role: 'user', content: 'hi' }], { model: ASTRA, apiBase: '/openai', maxTokens: 4000, temperature: 0.7, reasoningEffort: effort, appTools: [{ type: 'function', name: 'read_fixture', parameters: { type: 'object', properties: {} } }] } as never, () => {}, () => {}, () => {}); }
  finally { globalThis.fetch = original; }
  return sent.at(-1)!;
}

await provesAsync({ claim: 'v6886.gpt62astra.wire', id: 'v6886.gpt62astra.request_shape', evidence: ['wire-request', 'production-behavior'], sourceRef: 'api.sendChatMessage (OpenAI Responses) for gpt-6.2-astra' }, async () => {
  // LocAI spells the xhigh rung 'extra' (effortFor maps the record's xhigh to it); OpenAI's wire says "xhigh".
  for (const effort of ['low', 'medium', 'high', 'extra', 'max']) {
    const wire = effort === 'extra' ? 'xhigh' : effort;
    const { url, body } = await astra(effort);
    assert.match(url, /responses/, `Responses API: ${url}`);
    assert.equal(body.model, ASTRA);
    assert.equal(body.reasoning?.effort, wire, `reasoning.effort ${wire} is sent`);
    assert.equal('temperature' in body, false, 'temperature is not supported: left out');
    assert.equal('top_p' in body, false);
    assert.equal(body.max_output_tokens, 4000, 'max_output_tokens is sent');
    assert.ok(Array.isArray(body.tools) && body.tools.some((t: any) => t.type === 'function' && t.name === 'read_fixture'), 'function tools are sent');
  }
  const none = await astra(undefined);
  assert.ok(none.body.reasoning?.effort === undefined || none.body.reasoning.effort === 'medium', `no effort chosen: none or the documented default (medium); got ${none.body.reasoning?.effort}`);
  assert.equal('temperature' in none.body, false, 'no effort chosen: temperature is still left out');
});

proves({ claim: 'v6886.gpt62astra.contract', id: 'v6886.gpt62astra.record_and_controls', evidence: 'production-behavior', sourceRef: 'exactModelContracts gpt-6.2-astra → modelCapabilities' }, () => {
  const c = exactContractFor('openai', ASTRA)!;
  assert.ok(c, 'the record exists');
  assert.equal(c.label, 'GPT-6.2 Astra');
  assert.equal(c.contextWindow, 1_050_000); assert.equal(c.maxOutput, 128_000);
  assert.deepEqual(c.efforts, ['low', 'medium', 'high', 'xhigh', 'max']); assert.equal(c.defaultEffort, 'medium');
  assert.deepEqual(c.reasoningModes, ['standard', 'pro']);
  assert.equal(c.params.temperature, 'unsupported'); assert.equal(c.functionCalling, 'supported'); assert.equal(c.structuredOutput, 'supported');
  assert.deepEqual(c.hostedTools, ['webSearch', 'fileSearch', 'imageGeneration', 'codeInterpreter', 'hostedShell', 'applyPatch', 'skills', 'computerUse', 'mcp', 'toolSearch']);
  assert.deepEqual(c.input, ['text', 'image']); assert.deepEqual(c.output, ['text']);
  assert.equal(c.verifiedOn, '2026-12-04');
  assert.ok(c.sources.some(s => s.startsWith('https://developers.openai.com/api/docs/models/gpt-6.2-astra (read 2026-12-04')), 'the model page, dated, for the price and limits');
  assert.ok(c.sources.some(s => s.startsWith('https://developers.openai.com/api/docs/guides/function-calling') && s.includes('2026-11-24')), 'the function-calling guide, dated');
  /* v6.8.8.12 s2B: Ty confirmed the Fast tier for both models on 2026-12-23; that is the one owner statement Astra's record may carry. */
  assert.ok(!c.sources.some(s => /gpt-6\.2-sol/.test(s)), 'no source borrowed from GPT-6.2 Sol');
  assert.deepEqual(c.sources.filter(s => /Ty \(owner\)/.test(s)), ['Ty (owner), 2026-12-23: Fast tier (service_tier "fast") at 2x'], 'no owner price of Sol’s borrowed');
  for (const b of [effortFor('openai', ASTRA).basis, temperatureFor('openai', ASTRA).basis]) assert.ok(b !== 'family-rule' && b !== 'fallthrough', `control basis ${b}`);
});

proves({ claim: 'v6886.gpt62astra.price', id: 'v6886.gpt62astra.price_and_log', evidence: 'production-behavior', sourceRef: 'exactPricing.exactTextPrice and priceChangeLog.PRICE_CHANGES for gpt-6.2-astra' }, () => {
  const p = exactTextPrice('openai', ASTRA, { inputTokens: 1000 })!;
  assert.ok(p); assert.deepEqual([p.input, p.output], [8, 40]);
  for (const [field, to] of [['input', 8], ['output', 40], ['cached-input', 0.4]] as const) {
    const row = PRICE_CHANGES.find(x => x.provider === 'gpt' && x.model === ASTRA && x.field === field);
    assert.ok(row, `${field} has a price-log row`);
    assert.equal(row!.to, to); assert.equal(row!.from, null); assert.equal(row!.changedOn, '2026-12-04');
    assert.ok(row!.source.includes('gpt-6.2-astra'), `with its own source: ${row!.source}`);
  }
});

proves({ claim: 'v6886.gpt62astra.surfaces', id: 'v6886.gpt62astra.selectable_supported_defaults_unchanged', evidence: 'production-behavior', sourceRef: 'hubRoster.modelSelectable, modelDiscovery, modelDefaults' }, () => {
  for (const s of CHAT_SURFACES) assert.equal(modelSelectable('openai', ASTRA, s), true, s);
  assert.ok(OPENAI_CHAT_FALLBACK.some(x => x.id === ASTRA && x.label === 'GPT-6.2 Astra'), 'src/utils/openai.ts lists it');
  assert.ok(staticHubRoster().some(r => r.provider === 'openai' && r.model === ASTRA), 'on the Hub roster');
  recordRawCatalog('openai', [ASTRA]); assert.equal(reconcileRawId('openai', ASTRA).lifecycle, 'supported', 'supported because the record and price exist');
  assert.equal(defaultTextModel('gpt', [{ id: ASTRA }, { id: 'gpt-6.1-sol' }]), 'gpt-6.1-sol', 'defaults do not change');
});

proves({ claim: 'v6886.gpt62astra.complete', id: 'v6886.gpt62astra.zero_integration_gaps', evidence: 'production-behavior', sourceRef: 'modelIntegration.integrationGaps for gpt-6.2-astra' }, () => {
  assert.deepEqual(integrationGaps('openai', ASTRA, NOW), [], 'GPT-6.2 Astra: zero integration gaps');
  assert.equal(INTEGRATION_GRANDFATHER[`openai:${ASTRA}`], undefined, 'not grandfathered');
  assert.equal(requestShapeTestFor('openai', ASTRA)?.file, FILE);
});

finishEvidenceSuite('v6.8.8.6 — GPT-6.2 Astra wire');
