// v6.8.7.2 D11 — Gemini 4 Carbon and Hydrogen: Interactions request shape, tools, dated pricing, tier notice, envelopes, selection, discovery. Scripted wire, $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { GEMINI_CARBON, GEMINI_HYDROGEN, geminiExact } from '../../src/data/geminiArgonContract';
import { exactTextPrice, exactGeminiTextRates } from '../../src/utils/exactPricing';
import { rateAsOf } from '../../src/data/priceChangeLog';
import { runInteractions, buildInteractionsBody, assertGeminiExactRequest, type ProviderContinuationEnvelope } from '../../src/utils/geminiInteractionsEngine';
import { geminiTurn } from '../../src/utils/geminiTurn';
import { ensureTierNotice, registerTierConfirmer, tierNoticeSeen } from '../../src/utils/geminiTierNotice';
import { planReplay, rememberTurn, clearEnvelopeMemory } from '../../src/utils/geminiEnvelopeStore';
import { modelSelectable } from '../../src/utils/hubRoster';
import { reconcileRawId } from '../../src/utils/modelDiscovery';
import { effortFor } from '../../src/utils/modelCapabilities';
import { toolAllowedOnModel } from '../../src/utils/toolCapabilities';
import { getRequestTrace } from '../../src/utils/requestTrace';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const CARBON = 'gemini-4-carbon';
const HYDROGEN = 'gemini-4-hydrogen';
const original = globalThis.fetch;
type Sent = { url: string; body: any };
function capture() {
  const sent: Sent[] = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    sent.push({ url: String(url), body: JSON.parse(String(init.body)) });
    return new Response(JSON.stringify({ id: 'v1_fixture', status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'text', text: 'ok' }] }], usage: {} }), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  return { sent, restore: () => { globalThis.fetch = original; } };
}
const hist = [{ role: 'user' as const, content: 'hello' }];
const turn = (model: string, extra: Record<string, unknown> = {}) =>
  geminiTurn({ key: 'paid-key', model, credentialTier: 'paid', contents: [{ role: 'user', parts: [{ text: 'hi' }] }], ...extra } as never);

try {
  /* 1 ── request shape */
  await provesAsync({ claim: 'v6872.gemini.carbon_hydrogen', id: 'v6872.request_shape', evidence: ['wire-request', 'production-callsite'], sourceRef: 'geminiInteractionsEngine.runInteractions → buildInteractionsBody' }, async () => {
    const c = capture();
    try {
      await runInteractions({ key: 'paid-key', model: CARBON, credentialTier: 'paid', history: hist });
      await runInteractions({ key: 'paid-key', model: HYDROGEN, credentialTier: 'paid', history: hist });
      const [car, hyd] = c.sent.map(s => s.body);
      assert.equal(car.model, CARBON); assert.equal(hyd.model, HYDROGEN);
      assert.deepEqual(car.generation_config, { thinking_level: 'medium', max_output_tokens: 65_536 });
      assert.deepEqual(hyd.generation_config, { thinking_level: 'high', max_output_tokens: 64_000 });
      assert.equal(GEMINI_CARBON.synchronousOutput, 65_536); assert.equal(GEMINI_HYDROGEN.synchronousOutput, 64_000);
      for (const b of [car, hyd]) {
        const s = JSON.stringify(b);
        for (const f of ['thinking_budget', 'thinkingBudget', 'minimal', 'MINIMAL', 'xhigh', 'XHIGH', 'temperature', 'top_p', 'top_k']) assert.ok(!s.includes(f), `${f} must not be sent`);
        assert.equal('tools' in b, false);
      }
      // explicit levels, in range
      // Hydrogen's fourth level (Ty, 2026-11-13) is sent as thinking_level "xhigh"; Carbon has no xhigh.
      for (const [m, lv] of [[CARBON, 'low'], [CARBON, 'high'], [HYDROGEN, 'low'], [HYDROGEN, 'medium'], [HYDROGEN, 'xhigh']] as const) {
        await runInteractions({ key: 'paid-key', model: m, credentialTier: 'paid', history: hist, generation: { thinkingLevel: lv, maxOutputTokens: 1000 } });
        assert.deepEqual(c.sent.at(-1)!.body.generation_config, { thinking_level: lv, max_output_tokens: 1000 });
      }
      // out-of-contract requests are refused before the wire
      const n = c.sent.length;
      for (const m of [CARBON, HYDROGEN]) {
        const lim = geminiExact(m)!.synchronousOutput;
        await assert.rejects(runInteractions({ key: 'paid-key', model: m, credentialTier: 'paid', history: hist, generation: { thinkingLevel: 'minimal' as never } }), /thinking_level must be low, medium, high/);
        if (m === CARBON) await assert.rejects(runInteractions({ key: 'paid-key', model: m, credentialTier: 'paid', history: hist, generation: { thinkingLevel: 'xhigh' as never } }), /thinking_level must be low, medium, high\./);
        await assert.rejects(runInteractions({ key: 'paid-key', model: m, credentialTier: 'paid', history: hist, generation: { temperature: 0.5 } }), /sampling/);
        await assert.rejects(runInteractions({ key: 'paid-key', model: m, credentialTier: 'paid', history: hist, generation: { topP: 0.5 } }), /sampling/);
        await assert.rejects(runInteractions({ key: 'paid-key', model: m, credentialTier: 'paid', history: hist, generation: { topK: 5 } }), /sampling/);
        await assert.rejects(runInteractions({ key: 'paid-key', model: m, credentialTier: 'paid', history: hist, generation: { maxOutputTokens: lim + 1 } }), /not qualified/);
      }
      assert.equal(c.sent.length, n, 'nothing reached the wire');
    } finally { c.restore(); }
  });

  await provesAsync({ claim: 'v6872.gemini.carbon_hydrogen', id: 'v6872.thinking_levels_and_turn_shape', evidence: ['wire-request', 'production-behavior'], sourceRef: 'modelCapabilities.effortFor + geminiTurn' }, async () => {
    assert.deepEqual(effortFor('gemini', CARBON).levels, ['low', 'medium', 'high']);
    assert.deepEqual(effortFor('gemini', HYDROGEN).levels, ['low', 'medium', 'high', 'extra'], "Hydrogen offers its four levels; the fourth is 'extra' in LocAI and \"xhigh\" on the wire (v6.8.7.5)");
    assert.equal(effortFor('gemini', CARBON).providerDefault, 'medium');
    assert.equal(effortFor('gemini', HYDROGEN).providerDefault, 'high');
    assert.ok(!effortFor('gemini', CARBON).levels.includes('extra'), 'Carbon has no xhigh');
    // The full turn path: a stale shared temperature never reaches the wire.
    const c = capture();
    try {
      const unregister = registerTierConfirmer(async () => true);
      try {
        await turn(CARBON, { temperature: 0.9, maxOutputTokens: 2000 });
        await turn(HYDROGEN, { temperature: 0.9, thinkingLevel: 'low' });
      } finally { unregister(); }
      const [car, hyd] = c.sent.map(s => s.body);
      assert.deepEqual(car.generation_config, { thinking_level: 'medium', max_output_tokens: 2000 });
      assert.deepEqual(hyd.generation_config, { thinking_level: 'low', max_output_tokens: 64_000 });
    } finally { c.restore(); }
  });

  /* 2 ── tools (Ty, 2026-11-13: every model gets its tools; Carbon and Hydrogen take the Gemini 4 set without computer use) */
  await provesAsync({ claim: 'v6872.gemini.carbon_hydrogen', id: 'v6872.tools_offered_sent_and_computer_use_dropped', evidence: ['wire-request', 'production-callsite'], sourceRef: 'geminiInteractionsEngine.assertGeminiExactRequest + geminiTurn + toolCapabilities.toolAllowedOnModel' }, async () => {
    for (const m of [CARBON, HYDROGEN]) {
      for (const t of ['webSearch', 'codeInterpreter', 'urlContext', 'mapsGrounding', 'fileSearch'] as const) assert.equal(toolAllowedOnModel('gemini', m, t), true, `${m} offers ${t} on the rail`);
      assert.equal(toolAllowedOnModel('gemini', m, 'computerUse'), false, `${m}: computer use is offered only on Google's named models`);
      assert.doesNotThrow(() => assertGeminiExactRequest({ key: 'k', model: m, credentialTier: 'paid', tools: { googleSearch: true, codeExecution: true, urlContext: true, mapsGrounding: true } }));
      assert.doesNotThrow(() => assertGeminiExactRequest({ key: 'k', model: m, credentialTier: 'paid', tools: { functions: [{ name: 'f', description: 'd', parameters: {} }] }, onFunctionCall: async () => 'x' }));
      assert.throws(() => assertGeminiExactRequest({ key: 'k', model: m, credentialTier: 'paid', tools: { computerUse: true } }), /not qualified: computerUse/);
      assert.throws(() => assertGeminiExactRequest({ key: 'k', model: m, credentialTier: 'paid', tools: { imageSearch: true } }), /Image Search is not qualified/);
    }
    const c = capture();
    const unregister = registerTierConfirmer(async () => true);
    try {
      for (const m of [CARBON, HYDROGEN]) {
        const before = c.sent.length;
        await turn(m, { googleSearch: true, codeExecution: true, urlContext: true, computerUse: true });
        assert.equal(c.sent.length, before + 1, 'the turn is sent');
        const sent = JSON.stringify(c.sent.at(-1)!.body.tools ?? []);
        for (const w of ['google_search', 'code_execution', 'url_context']) assert.ok(sent.includes(w), `${m} sends ${w}`);
        assert.ok(!sent.includes('computer_use'), 'a stale computer-use toggle is not sent');
        const row = getRequestTrace().filter(r => r.model === m).at(-1);
        assert.match(String(row?.note), /tools not offered \(computerUse\)/);
      }
    } finally { unregister(); c.restore(); }
  });

  /* 3 ── pricing */
  proves({ claim: 'v6872.gemini.carbon_hydrogen', id: 'v6872.dated_pricing', evidence: 'production-behavior', sourceRef: 'exactPricing.exactTextPrice + priceChangeLog.rateAsOf' }, () => {
    const pick = (p: ReturnType<typeof exactTextPrice>) => p && [p.input, p.output, p.cachedInput];
    assert.deepEqual(pick(exactTextPrice('gemini', CARBON, { date: '2026-11-30' })), [2, 10, 0.10]);
    assert.deepEqual(pick(exactTextPrice('gemini', CARBON, { date: '2026-12-01' })), [4, 20, 0.20]);
    assert.deepEqual(pick(exactTextPrice('gemini', CARBON, { date: '2026-11-12' })), [2, 10, 0.10]);
    assert.equal(exactTextPrice('gemini', CARBON, { date: '2026-11-11' }), null, 'before the reviewed date: Unknown');
    assert.equal(exactGeminiTextRates(CARBON, '2026-11-11'), null);
    assert.deepEqual(pick(exactTextPrice('gemini', HYDROGEN, { date: '2026-11-20' })), [1.5, 7.5, 0.075]);
    assert.deepEqual(pick(exactTextPrice('gemini', HYDROGEN, { date: '2027-03-01' })), [1.5, 7.5, 0.075], 'Hydrogen has one standing rate');
    assert.equal(exactTextPrice('gemini', HYDROGEN, { date: '2026-11-11' }), null);
    // An older receipt is not repriced when a later rate lands.
    assert.equal(rateAsOf('gemini', CARBON, 'input', 4, '2026-11-20'), 2);
    assert.equal(rateAsOf('gemini', CARBON, 'output', 20, '2026-11-20'), 10);
    assert.equal(rateAsOf('gemini', CARBON, 'cached-input', 0.2, '2026-11-20'), 0.10);
    assert.equal(rateAsOf('gemini', CARBON, 'input', 4, '2026-12-01'), 4);
    assert.equal(rateAsOf('gemini', CARBON, 'input', 4, '2026-11-11'), null);
  });

  /* 4 ── tier notice */
  await provesAsync({ claim: 'v6872.gemini.carbon_hydrogen', id: 'v6872.hydrogen_tier_notice', evidence: ['production-behavior', 'wire-request'], sourceRef: 'geminiTierNotice.ensureTierNotice + geminiTurn' }, async () => {
    localStorage.clear();
    // No confirmer: refused, nothing stored.
    await assert.rejects(ensureTierNotice(HYDROGEN, 'key-A', 'unknown'), /nothing was sent/);
    assert.equal(await tierNoticeSeen('key-A'), false);
    let asked = 0; let answer = true; let shown = '';
    const unregister = registerTierConfirmer(async t => { asked++; shown = t; return answer; });
    try {
      await ensureTierNotice(HYDROGEN, 'key-A', 'unknown');
      assert.equal(asked, 1);
      assert.match(shown, /free API tier/);
      assert.match(shown, /uses your Gemini API key ending \(short key\), the one saved under Accounts › Gemini\. Gemini chats never use your Gemini Live Free key/, 'it says which key this send uses (Ty, 2026-11-13)');
      assert.equal(await tierNoticeSeen('key-A'), true);
      await ensureTierNotice(HYDROGEN, 'key-A', undefined);
      await ensureTierNotice(HYDROGEN, 'key-A', 'free');
      assert.equal(asked, 1, 'same key is not asked again');
      assert.ok(!(localStorage.getItem('locai:gemini:tier-notice:v1') ?? '').includes('key-A'), 'the key itself is never stored');
      await ensureTierNotice(HYDROGEN, 'key-B', 'unknown');
      assert.equal(asked, 2, 'a different key is asked again');
      // Declined: throws, stores nothing.
      answer = false;
      await assert.rejects(ensureTierNotice(HYDROGEN, 'key-C', 'unknown'), /Not sent/);
      assert.equal(asked, 3);
      assert.equal(await tierNoticeSeen('key-C'), false);
      await assert.rejects(ensureTierNotice(HYDROGEN, 'key-C', 'unknown'), /Not sent/);
      assert.equal(asked, 4, 'a refusal is asked again next time');
      // Paid tier and Carbon never ask.
      await ensureTierNotice(HYDROGEN, 'key-D', 'paid');
      await ensureTierNotice(CARBON, 'key-D', 'unknown');
      await ensureTierNotice(CARBON, 'key-E', undefined);
      assert.equal(asked, 4);
      assert.equal(await tierNoticeSeen('key-D'), false);
    } finally { unregister(); }
    // geminiTurn level: a refused notice means fetch is never called.
    const c = capture();
    try {
      localStorage.clear();
      const off = registerTierConfirmer(async () => false);
      try { await assert.rejects(geminiTurn({ key: 'fresh-key', model: HYDROGEN, credentialTier: 'unknown', contents: [{ role: 'user', parts: [{ text: 'hi' }] }] } as never), /Not sent/); } finally { off(); }
      await assert.rejects(geminiTurn({ key: 'fresh-key', model: HYDROGEN, credentialTier: 'unknown', contents: [{ role: 'user', parts: [{ text: 'hi' }] }] } as never), /nothing was sent/);
      assert.equal(c.sent.length, 0, 'no request reached the wire');
      const on = registerTierConfirmer(async () => true);
      try { await geminiTurn({ key: 'fresh-key', model: HYDROGEN, credentialTier: 'unknown', contents: [{ role: 'user', parts: [{ text: 'hi' }] }] } as never); } finally { on(); }
      assert.equal(c.sent.length, 1);
      // Carbon with an unknown tier needs no notice and no confirmer.
      await geminiTurn({ key: 'fresh-key', model: CARBON, credentialTier: 'unknown', contents: [{ role: 'user', parts: [{ text: 'hi' }] }] } as never);
      assert.equal(c.sent.length, 2);
    } finally { c.restore(); }
  });

  /* 5 ── envelopes */
  await provesAsync({ claim: 'v6872.gemini.carbon_hydrogen', id: 'v6872.envelopes_follow_the_model', evidence: 'production-behavior', sourceRef: 'geminiEnvelopeStore.planReplay' }, async () => {
    clearEnvelopeMemory();
    const env = (model: string): ProviderContinuationEnvelope => ({ v: 1, model, apiVersion: 'v1beta', steps: [{ type: 'model_output', signature: 'sig' }] });
    const turns = [{ id: 'm1', user: 'q', assistant: 'a' }];
    await rememberTurn('conv-1', 'm1', 'q', 'a', 'root', env(CARBON));
    const same = await planReplay('conv-1', turns, CARBON);
    assert.equal(same.envelopes[0]?.model, CARBON); assert.deepEqual(same.notes, []);
    const other = await planReplay('conv-1', turns, HYDROGEN);
    assert.equal(other.envelopes[0], undefined, 'Carbon envelope is withheld from Hydrogen');
    assert.match(other.notes.join(' '), new RegExp(`answered by ${CARBON}, not ${HYDROGEN}`));
    // A served snapshot id is the same model.
    clearEnvelopeMemory();
    await rememberTurn('conv-2', 'm1', 'q', 'a', 'root', env('gemini-4-carbon-001'));
    const snap = await planReplay('conv-2', turns, CARBON);
    assert.equal(snap.envelopes[0]?.model, 'gemini-4-carbon-001');
    assert.deepEqual(snap.notes, []);
    assert.equal((await planReplay('conv-2', turns, HYDROGEN)).envelopes[0], undefined);
    // Prefix match is on "<model>-", so a different model that merely starts with the id text does not match.
    assert.equal((await planReplay('conv-2', turns, 'gemini-4-car')).envelopes[0], undefined);
    clearEnvelopeMemory();
  });

  /* 6 ── selectable */
  proves({ claim: 'v6872.gemini.carbon_hydrogen', id: 'v6872.selectable_on_every_surface', evidence: 'production-behavior', sourceRef: 'hubRoster.modelSelectable' }, () => {
    for (const id of [CARBON, HYDROGEN]) for (const s of ['hub', 'squad', 'interact', 'projects', 'roundtable'] as const) assert.equal(modelSelectable('gemini', id, s), true, `${id} on ${s}`);
    assert.equal(modelSelectable('gemini', 'gemini-9.9-imaginary', 'interact'), false);
  });

  /* 7 ── discovery */
  proves({ claim: 'v6872.gemini.carbon_hydrogen', id: 'v6872.discovery_supported_by_contract_and_price', evidence: 'production-behavior', sourceRef: 'modelDiscovery.reconcileRawId' }, () => {
    for (const id of [CARBON, HYDROGEN]) {
      assert.ok(geminiExact(id), 'contract exists');
      assert.ok(exactTextPrice('gemini', id, { date: '2026-11-20' }), 'price exists');
      assert.equal(reconcileRawId('gemini', id).lifecycle, 'supported', id);
    }
    assert.notEqual(reconcileRawId('gemini', 'gemini-9.9-imaginary').lifecycle, 'supported');
    assert.equal(reconcileRawId('gemini', 'gemini-9.9-imaginary').lifecycle, 'new');
    assert.equal(reconcileRawId('gemini', `${CARBON}-20261112`).lifecycle, 'alias', 'a dated snapshot is an alias of the supported id');
  });
} finally { globalThis.fetch = original; }

finishEvidenceSuite('v6.8.7.2 — Gemini 4 Carbon and Hydrogen');
