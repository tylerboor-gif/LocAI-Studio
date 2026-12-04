// v6.8.8.6 — Gemini 4 Neon (gemini-4-neon): exact contract, real Interactions request shape, temperature/effort policy, tools, dated price
// and price log, six-surface selection. Facts only from the owner's brief wire-in-gemini-4-neon.md (Google 2026-12-03, apidog 2026-12-02/03,
// Vercel AI Gateway 2026-12-02); nothing from Argon, Carbon or Hydrogen. Scripted wire (stubbed fetch), $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { GEMINI_NEON, GEMINI_NEON_SOURCE_DATES, geminiExact } from '../../src/data/geminiArgonContract';
import { resolveGeminiTransport } from '../../src/utils/geminiTransport';
import { runInteractions, buildInteractionsBody, assertGeminiExactRequest, type InteractionsRequest } from '../../src/utils/geminiInteractionsEngine';
import { geminiTurn } from '../../src/utils/geminiTurn';
import { registerTierConfirmer } from '../../src/utils/geminiTierNotice';
import { effortFor, temperatureFor } from '../../src/utils/modelCapabilities';
import { FALLBACK_CHAT } from '../../src/utils/gemini';
import { modelSelectable } from '../../src/utils/hubRoster';
import { exactTextPrice } from '../../src/utils/exactPricing';
import { rateAsOf } from '../../src/data/priceChangeLog';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const M = 'gemini-4-neon';
const original = globalThis.fetch;
type Sent = { url: string; body: any };
function capture() {
  const sent: Sent[] = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    sent.push({ url: String(url), body: JSON.parse(String(init.body)) });
    return new Response(JSON.stringify({ id: 'neon_fixture', status: 'completed', model: M, steps: [{ type: 'model_output', content: [{ type: 'text', text: 'ok' }] }], usage: {} }), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  return { sent, restore: () => { globalThis.fetch = original; } };
}
const req: InteractionsRequest = { key: 'paid-key', model: M, credentialTier: 'paid', history: [{ role: 'user', content: 'hello' }] } as InteractionsRequest;

try {
  /* 1 ── exact contract: id, limits, settings, tools, dated sources */
  proves({ claim: ['gemini.transport.interactions_default', 'gemini.transport.api_version'], id: 'v6886.neon_exact_contract', evidence: 'production-behavior', sourceRef: 'geminiArgonContract.geminiExact + geminiTransport.resolveGeminiTransport' }, () => {
    const c = geminiExact(M)!;
    assert.ok(c, 'Neon has an exact contract');
    assert.equal(c, GEMINI_NEON);
    assert.equal(c.id, M);
    assert.equal(c.contextWindow, 1_048_576, 'exact context, not rounded');
    assert.equal(c.synchronousOutput, 65_536);
    assert.deepEqual([...c.thinkingLevels], ['low', 'medium', 'high', 'xhigh']);
    assert.equal(c.defaultThinking, 'high');
    assert.equal(c.verifiedOn, '2026-12-03');
    assert.deepEqual([...c.tools].sort(), ['codeExecution', 'computerUse', 'fileSearchStore', 'functions', 'googleSearch', 'mapsGrounding', 'urlContext']);
    for (const need of ['function-calling', 'structured-output', 'google-search', 'google-maps', 'code-execution', 'url-context', 'file-search', 'computer-use']) assert.ok(c.supportedNeeds.includes(need), need);
    for (const need of ['image-input', 'audio-input', 'video-input', 'document-input']) assert.ok(!c.supportedNeeds.includes(need), `${need} is not in the facts`);
    assert.deepEqual(GEMINI_NEON_SOURCE_DATES, {
      'https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/guides/gemini-4-neon': '2026-12-03',
      'https://apidog.com/blog/gemini-4-neon-thinking-levels/': '2026-12-03',
      'https://vercel.com/ai-gateway/models/google/gemini-4-neon': '2026-12-02',
    });
    assert.deepEqual([...c.sources], Object.keys(GEMINI_NEON_SOURCE_DATES));
    const d = resolveGeminiTransport({ model: M, needs: ['text', 'thinking'] });
    assert.equal(d.apiVersion, 'v1beta'); assert.equal(d.family, 'interactions'); assert.equal(d.model, M);
    assert.equal(FALLBACK_CHAT[0].id, 'gemini-3.8-flash', 'Neon never replaces the default model');
  });

  /* 2 ── temperature and effort, stated for Neon */
  proves({ claim: 'gemini.transport.interactions_default', id: 'v6886.neon_temperature_and_effort_policy', evidence: 'production-behavior', sourceRef: 'modelCapabilities.temperatureFor + effortFor' }, () => {
    const t = temperatureFor('gemini', M);
    assert.equal(t.supported, false, 'temperature is never sent to Neon');
    assert.equal(t.basis, 'documented', 'a Neon rule, not a pass-through default');
    const e = effortFor('gemini', M);
    assert.equal(e.basis, 'documented');
    assert.deepEqual(e.levels.map(l => (l === 'extra' ? 'xhigh' : l)), ['low', 'medium', 'high', 'xhigh'], 'four levels, no off');
    assert.equal(e.providerDefault, 'high');
  });

  /* 3 ── the real request builder: default body, chosen levels, refusals before the wire */
  await provesAsync({ claim: 'gemini.transport.interactions_default', id: 'v6886.neon_request_shape', evidence: ['wire-request', 'production-callsite'], sourceRef: 'geminiInteractionsEngine.runInteractions → buildInteractionsBody' }, async () => {
    const c = capture();
    try {
      await runInteractions(req);
      const b = c.sent[0].body;
      assert.equal(c.sent[0].url, '/gemini/v1beta/interactions');
      assert.equal(b.model, M);
      assert.deepEqual(b.generation_config, { thinking_level: 'high', max_output_tokens: 65_536 });
      const s = JSON.stringify(b);
      for (const f of ['thinking_budget', 'thinkingBudget', 'minimal', 'MINIMAL', 'temperature', 'top_p', 'top_k']) assert.ok(!s.includes(f), `${f} must not be sent`);
      assert.equal('tools' in b, false, 'no tool is sent unless chosen');
      for (const lv of ['low', 'medium', 'high', 'xhigh'] as const) {
        await runInteractions({ ...req, generation: { thinkingLevel: lv, maxOutputTokens: 1000 } });
        assert.deepEqual(c.sent.at(-1)!.body.generation_config, { thinking_level: lv, max_output_tokens: 1000 });
      }
      const n = c.sent.length;
      const bad: Partial<InteractionsRequest>[] = [
        { generation: { temperature: 0.5 } }, { generation: { topP: 0.5 } }, { generation: { topK: 5 } },
        { generation: { thinkingLevel: 'minimal' as never } }, { generation: { maxOutputTokens: 65_537 } }, { generation: { maxOutputTokens: 0 } },
        { credentialTier: 'free' } as never, { tools: { imageSearch: true } },
      ];
      for (const config of bad) await assert.rejects(runInteractions({ ...req, ...config } as InteractionsRequest), JSON.stringify(config));
      assert.equal(c.sent.length, n, 'nothing out of contract reached the wire');
    } finally { c.restore(); }
  });

  await provesAsync({ claim: 'gemini.transport.interactions_default', id: 'v6886.neon_turn_drops_temperature', evidence: ['wire-request', 'production-behavior'], sourceRef: 'geminiTurn → runInteractions' }, async () => {
    const c = capture();
    const unregister = registerTierConfirmer(async () => true);
    try {
      await geminiTurn({ key: 'paid-key', model: M, credentialTier: 'paid', temperature: 0.7, thinkingLevel: 'xhigh', maxOutputTokens: 512, contents: [{ role: 'user', parts: [{ text: 'hi' }] }] } as never);
      assert.equal(c.sent.length, 1);
      assert.equal(c.sent[0].body.model, M);
      assert.deepEqual(c.sent[0].body.generation_config, { thinking_level: 'xhigh', max_output_tokens: 512 });
      assert.ok(!JSON.stringify(c.sent[0].body).includes('temperature'), 'a stale shared temperature never reaches Neon');
    } finally { unregister(); c.restore(); }
  });

  /* 4 ── tools: each built-in tool in its wire name; functions accepted */
  proves({ claim: 'gemini.interactions.builtin_tools', id: 'v6886.neon_tools_wire_names', evidence: ['wire-request', 'production-behavior'], sourceRef: 'geminiInteractionsEngine.buildInteractionsBody + assertGeminiExactRequest' }, () => {
    for (const [name, tools, type] of [['search', { googleSearch: true }, 'google_search'], ['code', { codeExecution: true }, 'code_execution'], ['url', { urlContext: true }, 'url_context'], ['file', { fileSearchStore: 'fileSearchStores/fixture' }, 'file_search'], ['maps', { mapsGrounding: true }, 'google_maps'], ['computer', { computerUse: true }, 'computer_use']] as const) {
      const d = resolveGeminiTransport({ model: M, needs: ['text'] });
      const b = buildInteractionsBody({ ...req, tools } as InteractionsRequest, { ...d }, [], 4);
      assert.equal(b.tools[0].type, type, name);
      assert.equal(b.model, M);
    }
    assert.doesNotThrow(() => assertGeminiExactRequest({ key: 'k', model: M, credentialTier: 'paid', tools: { functions: [{ name: 'f', description: 'd', parameters: {} }] }, onFunctionCall: async () => 'x' } as never));
    assert.throws(() => assertGeminiExactRequest({ key: 'k', model: M, credentialTier: 'paid', tools: { imageSearch: true } } as never));
  });

  /* 5 ── price and price log (Vercel AI Gateway, 2026-12-02); cached input unknown, not invented */
  proves({ claim: 'gemini.pricing.current_authority', id: 'v6886.neon_dated_price_and_log', evidence: 'production-behavior', sourceRef: 'exactPricing.exactTextPrice + priceChangeLog.rateAsOf' }, () => {
    const p = exactTextPrice('gemini', M, { date: '2026-12-02' });
    assert.ok(p, 'Neon has a price from its reviewed date');
    assert.equal(p!.input, 3); assert.equal(p!.output, 15);
    assert.equal(p!.cachedInput ?? null, null, 'cached-input price was not found; it is not filled in');
    assert.equal(exactTextPrice('gemini', M, { date: '2026-12-01' }), null, 'before the reviewed date: Unknown');
    assert.equal(rateAsOf('gemini', M, 'input', 3, '2026-12-02'), 3);
    assert.equal(rateAsOf('gemini', M, 'output', 15, '2026-12-02'), 15);
    assert.equal(rateAsOf('gemini', M, 'input', 3, '2026-12-01'), null);
  });

  /* 6 ── selectable on all six surfaces through the roster authority */
  proves({ claim: 'gemini.transport.interactions_default', id: 'v6886.neon_selectable_six_surfaces', evidence: 'production-behavior', sourceRef: 'hubRoster.modelSelectable' }, () => {
    for (const s of ['interact', 'projects', 'roundtable', 'hub', 'squad', 'compare'] as const) assert.equal(modelSelectable('gemini', M, s as never), true, `${M} on ${s}`);
  });
} finally { globalThis.fetch = original; }

finishEvidenceSuite('v6.8.8.6 — Gemini 4 Neon deterministic exact-wire integration; no provider-live or account entitlement claim');
