// v6.8.5.2 Gate C2 — the TAI model configuration contract (`locai.tai.modelConfig/1`). Production modelConfig.ts against a
// real localStorage shim. Proves: defaults equal the qualified baseline (the default profile's sampling and 512 tokens; Apple and Gemini provider
// defaults), every write is validated (out of range, off-step, unknown keys and wrong types are REFUSED, never clamped),
// a damaged section falls back to its defaults and says so, Restore Defaults, a stable settings identity that changes with
// the values, and Gemini activity detection maps only to the Live API's own fields. No network, provider or Mac claim.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { proves, finishEvidenceSuite } from '../support/evidence';
import {
  DEFAULT_VALUES, MODEL_CARDS, controlsFor, loadModelConfig, modelConfigValues, saveModelSection, restoreSectionDefaults, configReceipt, configId,
  geminiActivityDetection, resetModelConfigForTests, sectionProblems, cardForMode, MODEL_CONFIG_SCHEMA,
} from '../../src/utils/tai/modelConfig';
import { DEFAULT_LOCAL_MODEL } from '../../src/utils/tai/localModels';
import { geminiLiveSetup, geminiActivityProblem } from '../../scripts/gemini-live-wire.mjs';

proves({ claim: ['v6852.model_config_contract'], id: 'v6852.c2.defaults_are_the_qualified_baseline_and_writes_are_validated', evidence: 'production-behavior', sourceRef: 'modelConfig.ts DEFAULT_VALUES / sectionProblems / saveModelSection / loadModelConfig' }, () => {
  resetModelConfigForTests();
  assert.deepEqual(modelConfigValues().qwen, { temperature: DEFAULT_LOCAL_MODEL.sampling.temperature, topP: DEFAULT_LOCAL_MODEL.sampling.topP, topK: DEFAULT_LOCAL_MODEL.sampling.topK ?? null, maxTokens: 512 }, 'the default profile\'s sampling (and 512 tokens) are the defaults');
  assert.deepEqual(modelConfigValues().apple, { temperature: null, maxTokens: null, guardrails: 'default' }, 'Apple\'s own defaults (nothing sent)');
  assert.deepEqual(modelConfigValues().geminiFree, { model: 'gemini-3.8-live', thinkingLevel: 'minimal', startSensitivity: 'default', endSensitivity: 'default', silenceMs: null, prefixPaddingMs: null });
  // Bounds come from the Gate A matrix; none exceeds a runtime ceiling.
  const q = Object.fromEntries(controlsFor('qwen').map(c => [c.key, c]));
  assert.equal((q.maxTokens as { max: number }).max, 768, 'Qwen output ceiling unchanged');
  for (const [section, bad, why] of [
    // v6.8.8.9 s6 (0b.2), rule 19: a local section has a Top-K (a whole number 1 to 200, or null for none), so top-k 40 is now adjustable and the section is whole only with it
    ['qwen', { temperature: 1.3, topP: 0.95, topK: null, maxTokens: 512 }, /between 0 and 1.2/], ['qwen', { temperature: 0.6, topP: 0.95, topK: null, maxTokens: 800 }, /between 64 and 768/],
    ['qwen', { temperature: 0.61, topP: 0.95, topK: null, maxTokens: 512 }, /steps of 0.05/], ['qwen', { temperature: '0.6', topP: 0.95, topK: null, maxTokens: 512 }, /must be a number/],
    ['qwen', { temperature: 0.6, topP: 0.95, topK: null, maxTokens: 512, topN: 40 }, /not an adjustable setting/], ['qwen', { temperature: 0.6, topP: 0.95, topK: 0, maxTokens: 512 }, /topK: must be between 1 and 200/],
    ['qwen', { temperature: 0.6, topP: 0.95, topK: 201, maxTokens: 512 }, /between 1 and 200/], ['qwen', { temperature: 0.6, topP: 0.95, topK: 1.5, maxTokens: 512 }, /steps of 1/], ['qwen', { temperature: 0.6, topP: 0.95, maxTokens: 512 }, /topK: must be a number/], ['apple', { temperature: 1.5, maxTokens: null, guardrails: 'default' }, /between 0 and 1/],
    ['apple', { temperature: null, maxTokens: null, guardrails: 'unrestricted' }, /must be one of/], ['geminiPaid', { model: 'gemini-3.8-live', thinkingLevel: 'minimal', startSensitivity: 'default', endSensitivity: 'default', silenceMs: 50, prefixPaddingMs: null }, /between 100 and 2000/],
    // v6.8.8.10 s3 (A3), rule 19: thinkingLevel is now an adjustable Live control (with the model), so the stray key here is temperature, which Live never takes
    ['geminiFree', { model: 'gemini-3.8-live', thinkingLevel: 'minimal', startSensitivity: 'default', endSensitivity: 'default', silenceMs: null, prefixPaddingMs: null, temperature: 0.5 }, /not an adjustable setting/],
    ['geminiFree', { model: 'gemini-9-live', thinkingLevel: 'minimal', startSensitivity: 'default', endSensitivity: 'default', silenceMs: null, prefixPaddingMs: null }, /must be one of/], ['geminiFree', { model: 'gemini-live-1', thinkingLevel: 'xhigh', startSensitivity: 'default', endSensitivity: 'default', silenceMs: null, prefixPaddingMs: null }, /thinkingLevel: must be one of/],
  ] as const) {
    assert.match(sectionProblems(section, bad as never).join(' '), why, JSON.stringify(bad));
    assert.throws(() => saveModelSection(section, bad as never), /Not saved/, 'refused, not clamped');
  }
  assert.deepEqual(modelConfigValues(), DEFAULT_VALUES, 'refused writes changed nothing');
  saveModelSection('apple', { temperature: 0.4, maxTokens: 320, guardrails: 'permissive-content-transformations' }, 1001);
  assert.deepEqual(modelConfigValues().apple, { temperature: 0.4, maxTokens: 320, guardrails: 'permissive-content-transformations' }, 'a valid write is used as written');
  resetModelConfigForTests();
});

proves({ claim: ['v6852.model_config_contract'], id: 'v6852.c2.persisted_versioned_restorable_and_honest_about_damage', evidence: 'production-behavior', sourceRef: 'modelConfig.ts localStorage record locai.tai.modelConfig.v1; restoreSectionDefaults; configReceipt/configId' }, () => {
  resetModelConfigForTests();
  saveModelSection('qwen', { temperature: 0.3, topP: 0.9, topK: null, maxTokens: 256 }, 1000);
  saveModelSection('geminiPaid', { model: 'gemini-live-1', thinkingLevel: 'low', startSensitivity: 'low', endSensitivity: 'high', silenceMs: 700, prefixPaddingMs: 100 }, 1001);
  const raw = JSON.parse(localStorage.getItem('locai.tai.modelConfig.v1')!);
  assert.equal(raw.schema, MODEL_CONFIG_SCHEMA); assert.equal(raw.savedAt, 1001);
  const before = configReceipt('qwen');
  assert.match(before.configId, /^tcfg-[0-9a-f]{16}$/); assert.equal(before.defaults, false);
  // v6.8.8.9 s6 (0b.1): the fingerprint names the seated profile
  assert.equal(configId(`qwen:${DEFAULT_LOCAL_MODEL.key}`, { temperature: 0.3, topP: 0.9, topK: null, maxTokens: 256 }), before.configId, 'stable for the same values');
  assert.notEqual(configId(`qwen:${DEFAULT_LOCAL_MODEL.key}`, DEFAULT_VALUES.qwen), before.configId, 'changes with the values');
  assert.equal(configReceipt('qwen', DEFAULT_VALUES.qwen).defaults, true);
  // A damaged section (edited by hand) falls back to defaults and is reported; the others are kept.
  raw.values.local[DEFAULT_LOCAL_MODEL.key].temperature = 9; localStorage.setItem('locai.tai.modelConfig.v1', JSON.stringify(raw));   // v6.8.8.9 s6 (0b.1): the section is the profile's own
  resetCacheOnly();
  const { config, restored } = loadModelConfig();
  assert.deepEqual(restored, ['qwen']); assert.deepEqual(config.values.qwen, DEFAULT_VALUES.qwen);
  assert.equal(config.values.geminiPaid.silenceMs, 700, 'valid sections survive'); assert.equal(config.values.geminiPaid.model, 'gemini-live-1'); assert.equal(config.values.geminiPaid.thinkingLevel, 'low');
  restoreSectionDefaults('geminiPaid', 1003);
  assert.deepEqual(modelConfigValues().geminiPaid, DEFAULT_VALUES.geminiPaid);
  localStorage.setItem('locai.tai.modelConfig.v1', JSON.stringify({ schema: 'locai.tai.modelConfig/9', values: {} })); resetCacheOnly();
  assert.deepEqual(loadModelConfig().restored, ['all: unsupported record']); assert.deepEqual(modelConfigValues(), DEFAULT_VALUES);
  resetModelConfigForTests();
});

proves({ claim: ['v6852.model_config_contract', 'v6852.live_settings'], id: 'v6852.c2.cards_and_gemini_activity_fields_are_exact', evidence: 'production-behavior', sourceRef: 'modelConfig MODEL_CARDS / cardForMode / geminiActivityDetection; gemini-live-wire geminiLiveSetup/geminiActivityProblem' }, () => {
  /* v6.8.6 F2 — the seventh card, `macgpt`, is intentional: it sits after the Apple-side cards, before the cloud voices. */
  assert.deepEqual(MODEL_CARDS.map(c => c.id), ['apple-intelligence', 'qwen-apple', 'paid-apple', 'macgpt', 'xai-realtime', 'gemini-live-free', 'gemini-live-paid', 'openai-live']);   // v6.8.8.13 s5 (B2, rule 19): GPT Live last; v6.8.8.7 s4 P1: Apple + Paid Cloud directly after Qwen + Apple; v6.8.8.9 s2 (rule 19, E2): the Qwen card is retired
  assert.equal(cardForMode('qwen-text'), 'qwen-apple'); assert.equal(cardForMode('qwen-local'), 'qwen-apple');   // v6.8.8.9 s2 (rule 19, E2): the retired card's modes read as the hybrid's
   assert.equal(cardForMode('fixture'), null); assert.equal(cardForMode('text'), null);
  /* v6.8.6 F2 — MacGPT: maps from its own session mode, is explicit-only, invents no controls, keeps its egress disclosure. */
  const macgpt = MODEL_CARDS.find(c => c.id === 'macgpt')!;
  assert.equal(cardForMode('macgpt'), 'macgpt', 'the macgpt session mode maps to its card');
  assert.equal(macgpt.family, 'cloud', 'a cloud card: it sends turns off this Mac');
  assert.deepEqual(macgpt.sections, [], 'no generation controls are invented for MacGPT');
  assert.match(macgpt.note, /Never chosen automatically/, 'explicitly selected, never automatically chosen');
  assert.match(macgpt.egress, /OpenAI/, 'the cloud destination is disclosed');
  assert.match(macgpt.egress, /text/, 'only text leaves the Mac, disclosed as such');
  assert.equal(macgpt.facts.find(f => f.label === 'Images')?.state, 'unsupported', 'pixels never go to MacGPT');
  assert.deepEqual(Object.keys(DEFAULT_VALUES).sort(), ['apple', 'geminiFree', 'geminiPaid', 'openaiLive', 'qwen'], 'MacGPT adds no default value');
  assert.deepEqual(DEFAULT_VALUES.openaiLive, { speechEagerness: 'medium' });   // v6.8.8.13 s5 (B2, rule 19)
  assert.equal(cardForMode('qwen-apple'), 'qwen-apple'); assert.equal(cardForMode('apple-intelligence'), 'apple-intelligence'); assert.equal(cardForMode('xai-realtime'), 'xai-realtime'); assert.equal(cardForMode('gemini-live-free'), 'gemini-live-free'); assert.equal(cardForMode('gemini-live-paid'), 'gemini-live-paid'); assert.equal(cardForMode('openai-live'), 'openai-live');
  const grok = MODEL_CARDS.find(c => c.id === 'xai-realtime')!;
  assert.deepEqual(grok.sections, [], 'no adjustable Grok generation control is invented');
  assert.equal(grok.facts.find(f => /Reasoning/.test(f.label))?.state, 'unwired', 'reasoning high/none is stated, not offered');
  for (const g of MODEL_CARDS.filter(c => c.id.startsWith('gemini'))) assert.equal(g.facts.find(f => /Thinking/.test(f.label))?.state, 'unsupported', 'no thinking slider on standard Live');
  assert.equal(MODEL_CARDS.find(c => c.id === 'qwen-apple')!.family, 'hybrid');
  assert.deepEqual(geminiActivityDetection(DEFAULT_VALUES.geminiFree), {}, 'defaults send nothing new');
  const a = geminiActivityDetection({ model: 'gemini-live-1', thinkingLevel: 'high', startSensitivity: 'low', endSensitivity: 'high', silenceMs: 700, prefixPaddingMs: 100 });
  assert.deepEqual(a, { startOfSpeechSensitivity: 'START_SENSITIVITY_LOW', endOfSpeechSensitivity: 'END_SENSITIVITY_HIGH', prefixPaddingMs: 100, silenceDurationMs: 700 });
  assert.deepEqual((geminiLiveSetup({ persona: 'x', activity: a }) as { realtimeInputConfig: unknown }).realtimeInputConfig, { automaticActivityDetection: a });
  assert.deepEqual((geminiLiveSetup({ persona: 'x' }) as { realtimeInputConfig: unknown }).realtimeInputConfig, { automaticActivityDetection: {} }, 'unchanged when nothing was chosen');
  assert.match(String(geminiActivityProblem({ silenceDurationMs: 99 })), /out of range/); assert.match(String(geminiActivityProblem({ thinkingLevel: 'high' })), /not a supported/);
  assert.throws(() => geminiLiveSetup({ persona: 'x', activity: { disabled: true } as never }), /Unsupported Gemini Live activity detection/);
});

/** Drop the module cache without clearing storage (the next read parses the stored record). */
function resetCacheOnly() { const v = localStorage.getItem('locai.tai.modelConfig.v1'); resetModelConfigForTests(); if (v !== null) localStorage.setItem('locai.tai.modelConfig.v1', v); }

finishEvidenceSuite('v6.8.5.2 Gate C2 — TAI model configuration contract (production module; no network, provider or Mac claim)');
