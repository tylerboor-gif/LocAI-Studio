import '../support/setup';
import { strict as assert } from 'node:assert';
import {
  resolveGeminiTransport, transportLabel, transportReceipt, isGeminiDynamicAlias, interactionsPath,
  GEMINI_V1_CORE, FILE_SEARCH_STORE_ADMIN_VERSION, type GeminiNeed,
} from '../../src/utils/geminiTransport';
import { proves, finishEvidenceSuite } from '../support/evidence';

const SRC = 'utils/geminiTransport.resolveGeminiTransport';
const M = 'gemini-3.8-flash';
const r = (model: string, needs: GeminiNeed[], providerState?: { previousInteractionId?: string }) =>
  resolveGeminiTransport({ model, needs, providerState });

/* ── §17.1 router matrix — every row asserts the PRODUCTION resolver's answer ── */
const MATRIX: Array<{ name: string; model: string; needs: GeminiNeed[]; family: string; version?: string; store: boolean }> = [
  { name: 'standard 3.8 text', model: M, needs: ['text', 'system-instruction', 'thinking', 'streaming'], family: 'interactions', version: 'v1', store: false },
  { name: 'multimodal image+audio', model: M, needs: ['text', 'image-input', 'audio-input'], family: 'interactions', version: 'v1', store: false },
  { name: 'custom function calling', model: M, needs: ['text', 'function-calling', 'streaming'], family: 'interactions', version: 'v1', store: false },
  { name: 'structured output', model: M, needs: ['text', 'structured-output'], family: 'interactions', version: 'v1', store: false },
  { name: 'Google Search + code execution', model: M, needs: ['text', 'google-search', 'code-execution'], family: 'interactions', version: 'v1', store: false },
  { name: 'URL context (v1 core, owner-verified)', model: M, needs: ['text', 'url-context'], family: 'interactions', version: 'v1', store: false },
  { name: 'File Search tool (v1 core, owner-verified)', model: M, needs: ['text', 'file-search'], family: 'interactions', version: 'v1', store: false },
  { name: 'all four server tools together', model: M, needs: ['text', 'google-search', 'code-execution', 'url-context', 'file-search'], family: 'interactions', version: 'v1', store: false },
  { name: 'video understanding (v1 has no video block)', model: M, needs: ['text', 'video-input'], family: 'interactions', version: 'v1beta', store: false },
  { name: 'Gemini image generation', model: 'gemini-3.1-flash-image', needs: ['image-generation'], family: 'interactions', version: 'v1beta', store: false },
  { name: 'image generation + Image Search', model: 'gemini-3.1-flash-image', needs: ['image-generation', 'google-search', 'image-search'], family: 'interactions', version: 'v1beta', store: false },
  { name: 'Omni one-shot', model: 'gemini-omni-1.1-flash', needs: ['omni-video'], family: 'interactions', version: 'v1beta', store: false },
  { name: 'explicit context cache', model: M, needs: ['text', 'explicit-cache'], family: 'generate-content', version: 'v1beta', store: false },
  { name: 'custom safety settings', model: M, needs: ['text', 'custom-safety'], family: 'generate-content', version: 'v1beta', store: false },
  { name: 'video_metadata clip / FPS', model: M, needs: ['video-input', 'video-metadata'], family: 'generate-content', version: 'v1beta', store: false },
  { name: 'Batch API', model: M, needs: ['text', 'batch'], family: 'generate-content', version: 'v1beta', store: false },
  { name: 'Veo by model id', model: 'veo-3.1-fast-generate-preview', needs: ['text'], family: 'veo-long-running', store: false },
  { name: 'Veo by need', model: 'veo-3.1-generate-preview', needs: ['veo-video'], family: 'veo-long-running', store: false },
];
for (const row of MATRIX) {
  proves({ claim: 'gemini.transport.resolver', id: `v67.resolver.${row.name.replace(/\W+/g, '_')}`, evidence: 'production-behavior', sourceRef: SRC }, () => {
    const d = r(row.model, row.needs);
    assert.equal(d.supported, true);
    assert.equal(d.family, row.family);
    if (row.version) assert.equal(d.apiVersion, row.version);
    assert.equal(d.state.store, row.store);
  });
}

proves({ claim: 'gemini.transport.resolver', id: 'v67.resolver.live_refused_not_rerouted', evidence: 'production-behavior', sourceRef: SRC }, () => {
  const d = r(M, ['text', 'live']);
  assert.equal(d.supported, false);
  assert.equal(d.family, 'live');
  assert.equal(d.path, '', 'a refused request has no endpoint to be mis-sent to');
  assert.match(d.refusal ?? '', /deferred/i);
});

/* ── §4.3 / §6 interactions-first + store:false default ─────────────────────── */
proves({ claim: 'gemini.transport.interactions_default', id: 'v67.resolver.interactions_default_path', evidence: 'production-behavior', sourceRef: SRC }, () => {
  const d = r(M, ['text', 'streaming']);
  assert.equal(d.path, '/gemini/v1/interactions?alt=sse');
  assert.equal(interactionsPath('v1'), '/gemini/v1/interactions');
  assert.equal(interactionsPath('v1', { id: 'v1_abc', cancel: true }), '/gemini/v1/interactions/v1_abc/cancel');
});

proves({ claim: 'gemini.interactions.store_false_default', id: 'v67.resolver.store_false_by_default', evidence: 'production-behavior', sourceRef: SRC }, () => {
  for (const row of MATRIX.filter(x => x.family === 'interactions')) {
    const d = r(row.model, row.needs);
    assert.equal(d.state.store, false, row.name);
    assert.equal(d.state.mode, 'local-stateless', row.name);
    assert.equal(d.providerStored, false, row.name);
    assert.equal(d.state.previousInteractionId, undefined, row.name);
  }
});

proves({ claim: ['gemini.interactions.stateful_optin', 'gemini.omni.state_policy'], id: 'v67.resolver.stateful_is_explicit', evidence: 'production-behavior', sourceRef: SRC }, () => {
  const d = r('gemini-omni-1.1-flash', ['omni-video', 'provider-state'], { previousInteractionId: 'v1_prev' });
  assert.equal(d.family, 'interactions');
  assert.equal(d.state.store, true);
  assert.equal(d.state.mode, 'provider-stateful');
  assert.equal(d.state.previousInteractionId, 'v1_prev');
  assert.equal(d.providerStored, true);
  assert.match(d.label, /provider state/);
  // asking for provider state on a wire that has none is a contradiction, not a silent downgrade
  const bad = r(M, ['text', 'explicit-cache', 'provider-state']);
  assert.equal(bad.supported, false);
  const veo = r('veo-3.1-generate-preview', ['veo-video', 'provider-state']);
  assert.equal(veo.supported, false);
});

/* ── §4.4 the compatibility lane always explains itself ─────────────────────── */
proves({ claim: 'gemini.transport.generatecontent_fallback', id: 'v67.resolver.compat_reason_present', evidence: 'production-behavior', sourceRef: SRC }, () => {
  for (const need of ['video-metadata', 'batch', 'explicit-cache', 'custom-safety'] as const) {
    const d = r(M, ['text', need]);
    assert.equal(d.family, 'generate-content');
    assert.ok(d.compatReasons.length >= 1 && d.compatReasons[0].length > 20, need);
    assert.match(d.label, /^generateContent · v1beta · /);
  }
});

proves({ claim: 'gemini.alias.dynamic_never_inherits', id: 'v67.resolver.dynamic_alias_lane', evidence: 'production-behavior', sourceRef: SRC }, () => {
  assert.equal(isGeminiDynamicAlias('gemini-flash-latest'), true);
  assert.equal(isGeminiDynamicAlias('gemini-flash-lite-latest'), true);
  assert.equal(isGeminiDynamicAlias('gemini-3.8-flash'), false);
  assert.equal(isGeminiDynamicAlias('gemini-3.1-flash-lite'), false, 'a real id that merely contains "lite" is not an alias');
  const d = r('gemini-flash-latest', ['text']);
  assert.equal(d.dynamicAlias, true);
  assert.equal(d.family, 'generate-content');
  assert.match(d.compatReasons.join(' '), /dynamic alias/);
});

/* ── §5.9 version lives in the decision and on the receipt ─────────────────── */
proves({ claim: 'gemini.transport.api_version', id: 'v67.resolver.version_policy_is_data', evidence: 'production-behavior', sourceRef: SRC }, () => {
  assert.equal(r(M, ['text']).apiVersion, 'v1');
  assert.match(r(M, ['text']).versionReason, /^v1:/);
  const b = r(M, ['text', 'video-input']);
  assert.equal(b.apiVersion, 'v1beta');
  assert.match(b.versionReason, /video input/);
  // one non-core need drags the whole request to v1beta — and names it
  const mixed = r(M, ['text', 'google-search', 'url-context', 'video-input']);
  assert.equal(mixed.apiVersion, 'v1beta');
  assert.match(mixed.versionReason, /video input/);
  assert.doesNotMatch(mixed.versionReason, /URL context|Google Search/, 'v1-core tools are not blamed for the downgrade');
  // every need the policy calls core really does resolve to v1 (no drift between the set and the resolver)
  for (const n of GEMINI_V1_CORE) assert.equal(r(M, [n]).apiVersion, 'v1', n);
});

proves({ claim: 'gemini.transport.api_version', id: 'v67.resolver.file_search_invocation_vs_store_admin', evidence: 'production-behavior', sourceRef: SRC }, () => {
  // tool INVOCATION is v1 core; store MANAGEMENT is a different family of routes that stays v1beta
  assert.equal(r(M, ['text', 'file-search']).apiVersion, 'v1');
  assert.equal(GEMINI_V1_CORE.has('file-search'), true);
  assert.equal(FILE_SEARCH_STORE_ADMIN_VERSION, 'v1beta');
  assert.notEqual(r(M, ['file-search']).apiVersion, FILE_SEARCH_STORE_ADMIN_VERSION, 'the two are never conflated');
  for (const n of ['google-search', 'code-execution', 'url-context', 'file-search'] as const) assert.equal(GEMINI_V1_CORE.has(n), true, n);
  assert.equal(GEMINI_V1_CORE.has('video-input'), false);
});

proves({ claim: 'gemini.receipt.transport_truth', id: 'v67.resolver.receipt_label', evidence: 'production-behavior', sourceRef: 'utils/geminiTransport.transportReceipt / transportLabel' }, () => {
  const d = r(M, ['text', 'streaming']);
  assert.equal(d.label, 'Interactions · v1 · local state');
  const rec = transportReceipt(d, { interactionId: 'v1_x' });
  assert.equal(rec.apiVersion, 'v1');
  assert.equal(rec.stateMode, 'local-stateless');
  assert.equal(rec.store, false);
  assert.equal(rec.interactionId, 'v1_x');
  assert.equal(transportLabel(r(M, ['text', 'explicit-cache'])), 'generateContent · v1beta · explicit context caching is documented as unavailable in Interactions');
  assert.equal(r('veo-3.1-lite-generate-preview', []).label, 'Veo long-running');
  assert.doesNotMatch(JSON.stringify(rec), /key|secret|token/i, 'a receipt is non-secret by construction');
});

finishEvidenceSuite('v6.7 Phase B — Gemini transport resolver');
