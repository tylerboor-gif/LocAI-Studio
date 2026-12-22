// v6.8.8.10 session 3, Gate A1: gemini-live-1 request shape. A realtime model has no chat record: its price is its record (geminiPricing.ts
// GEMINI_LIVE_1_PRICING) and its request is the Live setup the launcher broker locks into a single-use token. Real scripts/gemini-live-wire.mjs
// (geminiLiveSetup), real scripts/locai-gemini-live-broker.mjs (createGeminiLiveBroker, stand-in fetchImpl) and real
// geminiLiveBroker.ts (mintGeminiLiveToken, injected fetchImpl), the price registry and the integration report. No network, no model, $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { EventEmitter } from 'node:events';
import { geminiLiveSetup, GEMINI_LIVE_MODEL } from '../../src/utils/tai/geminiLiveProtocol';
import { GEMINI_LIVE_MODELS, GEMINI_LIVE_THINKING } from '../../scripts/gemini-live-wire.mjs';
import { createGeminiLiveBroker } from '../../scripts/locai-gemini-live-broker.mjs';
import { mintGeminiLiveToken } from '../../src/utils/tai/geminiLiveBroker';
import { readGeminiLiveProfiles, saveGeminiLiveFreeCredential } from '../../src/utils/tai/geminiLiveProfiles';
import { GEMINI_KEY_STORAGE } from '../../src/utils/gemini';
import { exactPriceRecords } from '../../src/utils/pricingRegistry';
import { integrationReport, REQUEST_SHAPE_TESTS, registeredTest } from '../../src/utils/modelIntegration';
import { INTEGRATION_GRANDFATHER } from '../../src/data/integrationGrandfather';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const M = 'gemini-live-1';
const C = { claim: undefined as never, evidence: 'production-behavior' as const };

proves({ ...C, id: 'v68810.s3.a1.live1_setup_model_and_thinking_levels', sourceRef: 'gemini-live-wire.mjs geminiLiveSetup' }, () => {
  assert.equal(geminiLiveSetup({ persona: 'Be brief.', model: M }).model, 'models/gemini-live-1');
  assert.equal(geminiLiveSetup({ persona: 'Be brief.' }).model, 'models/gemini-3.8-live', 'the default is still 3.8 Live');
  assert.equal(GEMINI_LIVE_MODEL, 'gemini-3.8-live');
  assert.deepEqual([...GEMINI_LIVE_MODELS], ['gemini-3.8-live', 'gemini-live-1']);
  for (const level of [undefined, '', 'minimal']) {
    const s = geminiLiveSetup({ persona: 'x', model: M, ...(level === undefined ? {} : { thinkingLevel: level }) });
    assert.ok(!JSON.stringify(s).includes('thinkingConfig'), `level ${String(level)} sends no thinkingConfig`);
  }
  for (const [level, wire] of [['low', 'LOW'], ['medium', 'MEDIUM'], ['high', 'HIGH']] as const) {
    const s = geminiLiveSetup({ persona: 'x', model: M, thinkingLevel: level }) as any;
    assert.deepEqual(s.generationConfig.thinkingConfig, { thinkingLevel: wire });
    assert.deepEqual(s.generationConfig.responseModalities, ['AUDIO']);
  }
  assert.deepEqual([...GEMINI_LIVE_THINKING[M]], ['minimal', 'low', 'medium', 'high']);
  assert.throws(() => geminiLiveSetup({ persona: 'x', model: M, thinkingLevel: 'xhigh' }), /thinking level/);
  assert.throws(() => geminiLiveSetup({ persona: 'x', model: 'gemini-3.8-live', thinkingLevel: 'low' }), /thinking level/);
  assert.throws(() => geminiLiveSetup({ persona: 'x', model: 'gemini-3.8-live', thinkingLevel: 'high' }), /thinking level/);
  assert.throws(() => geminiLiveSetup({ persona: 'x', model: 'gemini-9-live' }), /Unsupported Gemini Live model/);
  assert.ok(!('tools' in geminiLiveSetup({ persona: 'x', model: M })), 'no tools unless declared');
});

/** A stand-in request to the launcher: headers and a JSON body, the way Node's http hands one to a handler. */
function fakeRequest(body: unknown) {
  const req = new EventEmitter() as any;
  req.method = 'POST'; req.headers = { host: '127.0.0.1:4173', 'x-locai-client': 'locai-app' };
  queueMicrotask(() => { req.emit('data', Buffer.from(JSON.stringify(body))); req.emit('end'); });
  return req;
}
const goodBody = (extra: Record<string, unknown> = {}) => ({ purpose: 'tai-gemini-live', profileId: 'gemini-live-free', tier: 'free', apiKey: 'fixture-key', audioEgressConsent: true, persona: 'Be brief.', resumeHandle: '', capMs: 120000, voiceName: '', ...extra });

await provesAsync({ ...C, id: 'v68810.s3.a1.broker_forwards_the_chosen_model_and_refuses_an_unknown_one', sourceRef: 'locai-gemini-live-broker.mjs createGeminiLiveBroker' }, async () => {
  const upstream: any[] = [];
  const mk = () => createGeminiLiveBroker({ fetchImpl: (async (url: string, init: any) => { upstream.push({ url, body: JSON.parse(init.body) }); return Response.json({ name: 'auth-tokens/fixture' }); }) as unknown as typeof fetch, now: () => 1_000_000 });
  const call = async (body: unknown, broker = mk()) => { let out: { code: number; body: any } | null = null; await broker.handle(new URL('http://127.0.0.1/tai/gemini/auth-token'), fakeRequest(body), (code: number, b: unknown) => { out = { code, body: b }; }); return out!; };
  const live1 = await call(goodBody({ model: M, thinkingLevel: 'medium' }));
  assert.equal(live1.code, 200); assert.equal(live1.body.kind, 'ok');
  assert.equal(upstream.at(-1).body.bidiGenerateContentSetup.model, 'models/gemini-live-1', 'the setup locked into the token names Live 1');
  assert.deepEqual(upstream.at(-1).body.bidiGenerateContentSetup.generationConfig.thinkingConfig, { thinkingLevel: 'MEDIUM' });
  assert.equal(live1.body.setup.model, 'models/gemini-live-1');
  const plain = await call(goodBody());
  assert.equal(plain.code, 200);
  assert.equal(upstream.at(-1).body.bidiGenerateContentSetup.model, 'models/gemini-3.8-live', 'no model: 3.8 Live');
  const before = upstream.length;
  for (const bad of [{ model: 'gemini-9-live' }, { model: M, thinkingLevel: 'xhigh' }, { model: 'gemini-3.8-live', thinkingLevel: 'low' }, { model: 'models/gemini-live-1' }]) {
    const r = await call(goodBody(bad));
    assert.equal(r.code, 422, JSON.stringify(bad));
  }
  assert.equal(upstream.length, before, 'a refused setup reached Google never');
});

await provesAsync({ ...C, id: 'v68810.s3.a1.minter_sends_model_and_thinking_level', sourceRef: 'geminiLiveBroker.ts mintGeminiLiveToken' }, async () => {
  localStorage.setItem(GEMINI_KEY_STORAGE, 'existing-paid-fixture-key'); saveGeminiLiveFreeCredential('dedicated-free-fixture-key', 'Dedicated Free');
  const paid = readGeminiLiveProfiles().find(p => p.tier === 'paid')!;
  const sent: any[] = [];
  const fetchImpl = (async (url: string, init: any) => { const b = JSON.parse(init.body); sent.push({ url, b }); return Response.json({ kind: 'ok', profileId: paid.id, tier: 'paid', value: 'short-ephemeral', expiresAt: 9e12, newSessionExpiresAt: 9e12, setup: geminiLiveSetup({ persona: b.persona, model: b.model, thinkingLevel: b.thinkingLevel ?? '' }) }); }) as unknown as typeof fetch;
  const ctx = () => ({ sessionId: 's3-a1-' + sent.length, signal: new AbortController().signal, voiceId: null, sink: { emit() {} }, consent: { profileId: paid.id, tier: 'paid', audioEgressConsent: true, allowUnknownExposure: true, budgetMode: 'advisory', budgetUsd: .25, capMs: 120000, tools: [] } }) as any;
  const token = await mintGeminiLiveToken(paid, 'existing-paid-fixture-key', ctx(), '', fetchImpl, {}, { model: M, thinkingLevel: 'high' });
  assert.equal(sent[0].url, '/launcher/tai/gemini/auth-token');
  assert.equal(sent[0].b.model, M); assert.equal(sent[0].b.thinkingLevel, 'high');
  assert.equal((token.setup as any).model, 'models/gemini-live-1');
  await mintGeminiLiveToken(paid, 'existing-paid-fixture-key', ctx(), '', fetchImpl, {}, { model: M });
  assert.equal(sent[1].b.model, M); assert.ok(!('thinkingLevel' in sent[1].b), 'no level, none sent');
  await mintGeminiLiveToken(paid, 'existing-paid-fixture-key', ctx(), '', fetchImpl);
  assert.equal(sent[2].b.model, 'gemini-3.8-live', 'no session setup: 3.8 Live'); assert.ok(!('thinkingLevel' in sent[2].b));
  assert.ok(!JSON.stringify(sent.map(s => s.b.tools)).includes('functionDeclarations'), 'no tools declared');
});

proves({ ...C, id: 'v68810.s3.a1.live1_price_records_and_zero_gaps', sourceRef: 'pricingRegistry.exactPriceRecords, modelIntegration.integrationReport, integrationGrandfather' }, () => {
  const recs = exactPriceRecords().filter(p => p.provider === 'gemini' && p.model === M);
  const by = (m: string) => recs.find(p => p.modality === m)!;
  for (const r of recs) assert.equal(r.accountScope, 'Paid Live endpoint only', r.modality);
  assert.equal(by('text').input, 0.75); assert.equal(by('text').output, 4.5); assert.equal(by('text').cachedInput, 0.0375);
  assert.equal(by('audio').input, 3); assert.equal(by('audio').output, 12); assert.equal(by('audio').cachedInput, 0.15);
  for (const m of ['image', 'video']) { assert.equal(by(m).input, 1, m); assert.equal(by(m).cachedInput, 0.05, m); assert.equal(by(m).output, undefined, `${m} is input only`); }
  assert.deepEqual(recs.map(r => r.modality).sort(), ['audio', 'image', 'text', 'video']);
  // 3.8 Live keeps its own records, no cached rate borrowed
  const old = exactPriceRecords().filter(p => p.provider === 'gemini' && p.model === 'gemini-3.8-live');
  assert.ok(old.length >= 2 && old.every(r => r.cachedInput === undefined));
  const report = integrationReport('gemini', M);
  assert.deepEqual(report.gaps, [], report.gaps.join(', '));
  assert.ok(!Object.keys(INTEGRATION_GRANDFATHER).some(k => k.includes(M)), 'not grandfathered');
  const entry = REQUEST_SHAPE_TESTS.find(t => t.models.includes(M))!;
  assert.equal(entry.provider, 'gemini'); assert.equal(entry.file, 'tests/provider-wire/v68810-gemini-live-1.ts');
  assert.equal(registeredTest(entry.file), true, 'registered');
});

finishEvidenceSuite('v68810 gemini-live-1');
