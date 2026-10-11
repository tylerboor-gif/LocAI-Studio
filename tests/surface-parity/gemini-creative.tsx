import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { runGeminiInteraction, creativeTransport } from '../../src/utils/geminiInteractions';
import {
  buildOmniRequest, omniTokenCost, omniPreflightUsd, OMNI_DEFAULT_MODEL, geminiImageEstimate, geminiCreativeReceipt, isOmniModel,
} from '../../src/utils/generativeCapabilities';
import { GEMINI_OMNI_PRICING } from '../../src/data/geminiPricing';
import { exactPriceRecord } from '../../src/utils/pricingRegistry';
import { effortFor, resolveGeminiGeneration } from '../../src/utils/modelCapabilities';
import { getRequestTrace } from '../../src/utils/requestTrace';
import { isPreDispatchDenial } from '../../src/utils/costEstimate';
import { GeminiOmniPage } from '../../src/pages/GeminiOmni';
import { proves, provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';

type Sent = { url: string; method: string; body?: any };
function script(replies: Array<Record<string, unknown>>) {
  const sent: Sent[] = []; const old = globalThis.fetch; let i = 0;
  globalThis.fetch = (async (url: string, init: RequestInit = {}) => {
    sent.push({ url: String(url), method: init.method ?? 'GET', ...(init.body ? { body: JSON.parse(String(init.body)) } : {}) });
    return new Response(JSON.stringify(replies[Math.min(i++, replies.length - 1)]), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  return { sent, restore: () => { globalThis.fetch = old; } };
}
const IMG = 'gemini-3.1-flash-image';
const imageReply = { id: 'v1b_i', status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'image', mime_type: 'image/png', data: 'AAAA' }] }],
  usage: { total_input_tokens: 100, output_tokens_by_modality: [{ modality: 'image', tokens: 1120 }, { modality: 'text', tokens: 20 }] } };

await provesAsync({ claim: ['gemini.image.interactions_route', 'gemini.image.local_state_default'], id: 'v67.creative.image_is_one_shot_v1beta_with_reason', evidence: ['wire-request', 'production-callsite', 'production-behavior'], sourceRef: 'geminiInteractions.runGeminiInteraction → resolveGeminiTransport' }, async () => {
  const s = script([imageReply]);
  try {
    const out = await runGeminiInteraction('k', { model: IMG, input: [{ type: 'text', text: 'a red barn' }], response_format: { type: 'image', aspect_ratio: '1:1', image_size: '1K' } }, { surface: 'Gemini Image' });
    assert.equal(s.sent[0].url, '/gemini/v1beta/interactions', 'image generation has no affirmative stable-v1 proof ⇒ v1beta');
    assert.equal(s.sent[0].body.store, false, 'a one-shot creative request is NOT retained by Google (the store=true default is not adopted)');
    assert.equal(out.media.length, 1);
    const row = getRequestTrace().filter(r => r.model === IMG).at(-1)!;
    assert.equal(row.transport?.apiVersion, 'v1beta');
    assert.equal(row.transport?.store, false);
    assert.match(creativeTransport({ model: IMG, response_format: { type: 'image' } }).versionReason, /no affirmative stable-v1 schema proof/);
    // image search is named in the reason too
    const withSearch = creativeTransport({ model: IMG, response_format: { type: 'image' }, tools: [{ type: 'google_search', search_types: ['web_search', 'image_search'] }] });
    assert.ok(withSearch.needs.includes('image-search'));
  } finally { s.restore(); }
});

await provesAsync({ claim: ['gemini.omni.state_policy', 'gemini.omni.ga_default'], id: 'v67.creative.omni_keep_is_explicit_and_edit_chains', evidence: ['wire-request', 'production-callsite', 'production-behavior'], sourceRef: 'geminiInteractions.runGeminiInteraction + buildOmniRequest' }, async () => {
  const done = (id: string) => ({ id, status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'video', mime_type: 'video/mp4', data: 'VVVV' }] }],
    usage: { total_input_tokens: 1000, output_tokens_by_modality: [{ modality: 'text', tokens: 100 }, { modality: 'video', tokens: 5792 * 4 }] } });
  const running = { id: 'v1b_o1', status: 'in_progress' };
  const s = script([running, done('v1b_o1'), done('v1b_o2')]);
  try {
    // 1) first generation: the workflow explicitly keeps it (the page offers "Edit this result")
    const first = await runGeminiInteraction('k', buildOmniRequest('a slow pan over a harbour'), { surface: 'Gemini Omni', keepOnGoogle: true });
    assert.equal(s.sent[0].body.model, 'gemini-omni-1.1-flash', 'GA is the default');
    assert.equal(s.sent[0].body.store, true, 'explicit provider-state opt-in — recorded, not accidental');
    assert.equal(s.sent[0].url, '/gemini/v1beta/interactions');
    assert.equal(s.sent[1].method, 'GET');
    assert.equal(s.sent[1].url, '/gemini/v1beta/interactions/v1b_o1', 'polling uses the SAME version the resolver chose');
    assert.equal(getRequestTrace().filter(r => r.model === 'gemini-omni-1.1-flash').at(-1)?.transport?.store, true);
    // settles from RETURNED usage tokens at the published rates (video output is billed as tokens)
    assert.ok(Math.abs(first.receipt.usd! - (1000 * 1.5 + 100 * 9 + 23168 * 17.5) / 1e6) < 1e-12);
    assert.equal(first.receipt.confidence, 'derived');
    // 2) the edit chains from the first interaction
    await runGeminiInteraction('k', buildOmniRequest('make it dusk', 'v1b_o1'), { surface: 'Gemini Omni' });
    const edit = s.sent.find(x => x.method === 'POST' && x.body?.previous_interaction_id === 'v1b_o1')!;
    assert.equal(edit.body.store, true, 'a previous_interaction_id is provider-state by definition');
  } finally { s.restore(); }
});

await provesAsync({ claim: 'gemini.omni.ga_default', id: 'v67.creative.omni_page_offers_ga_only', evidence: 'production-mount', sourceRef: 'pages/GeminiOmni' }, async () => {
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<GeminiOmniPage apiKey="k" onGenerated={() => {}} onSpend={() => {}} onSavePrompt={() => {}} />); });
  const sel = r.root.findAll(n => n.type === 'select').find(x => x.findAll(o => o.type === 'option').some(o => String(o.props.value).startsWith('gemini-omni')))!;
  assert.equal(sel.props.value, 'gemini-omni-1.1-flash', 'defaults to the GA model');
  const values = sel.findAll(n => n.type === 'option').map(o => o.props.value);
  assert.deepEqual(values, ['gemini-omni-1.1-flash'], 'the shut-down Preview is no longer a generation option');
  assert.equal(OMNI_DEFAULT_MODEL, 'gemini-omni-1.1-flash');
  await act(async () => r.unmount());
});

await provesAsync({ claim: 'gemini.creative.omni_unknown_preflight_blocks_under_ceiling', id: 'v67.creative.hard_ceiling_blocks_unpriceable_omni', evidence: 'production-behavior', sourceRef: 'geminiInteractions.runGeminiInteraction → inferenceFetch budget gate' }, async () => {
  const s = script([{ id: 'v1b_c', status: 'completed', steps: [], usage: {} }]);
  try {
    // 1080p (or any resolution / unknown length) has no official preflight conversion ⇒ UNKNOWN
    assert.equal(omniPreflightUsd({ seconds: 5, resolution: '1080p' }), null);
    assert.equal(omniPreflightUsd({ resolution: '720p' }), null, 'unknown clip length is unknown too');
    await assert.rejects(
      runGeminiInteraction('k', buildOmniRequest('x'), { surface: 'Gemini Omni', keepOnGoogle: true, estimate: omniPreflightUsd({ seconds: 5, resolution: '1080p' }), budget: { id: 'omni-ceiling', ceilingUsd: 0.05 } }),
      (e: unknown) => isPreDispatchDenial(e) && /unknown|pric/i.test(String((e as Error).message)),
      'a hard ceiling + an unpriceable request is blocked, not guessed');
    assert.equal(s.sent.length, 0, 'blocked BEFORE any request left the machine');
    // no ceiling ⇒ it proceeds (unknown / low-confidence), and settles from returned usage
    await runGeminiInteraction('k', buildOmniRequest('x'), { surface: 'Gemini Omni', keepOnGoogle: true, estimate: null });
    assert.equal(s.sent.length, 1);
  } finally { s.restore(); }
});

proves({ claim: ['gemini.pricing.omni_ga', 'gemini.pricing.current_authority', 'pricing.every_consumer_shared_authority'], id: 'v67.creative.prices_come_from_the_canonical_table', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'generativeCapabilities ← data/geminiPricing' }, () => {
  assert.equal(geminiImageEstimate('gemini-3.1-flash-image', '4K'), 0.151);
  assert.equal(geminiImageEstimate('gemini-3-pro-image', '2K'), 0.134);
  assert.equal(geminiImageEstimate('gemini-3-pro-image', '4K'), 0.24);
  assert.equal(geminiImageEstimate('gemini-3-pro-image-preview', '1K'), 0.134, 'Google’s -preview suffix names the same model');
  assert.equal(geminiImageEstimate('nano-banana-pro-preview', '1K'), null, 'an id Google does not document as priced identically is UNKNOWN, not a neighbour’s rate');
  assert.equal(geminiImageEstimate('gemini-2.5-flash-image', '1K'), 0.039);
  // Nano Banana Pro now settles from usage tokens like the Flash models do (the table publishes its token rates)
  const rc = geminiCreativeReceipt('gemini-3-pro-image', { total_input_tokens: 1000, output_tokens_by_modality: [{ modality: 'image', tokens: 1120 }, { modality: 'text', tokens: 10 }] }, 1, '1K');
  assert.equal(rc.confidence, 'derived');
  assert.ok(Math.abs(rc.usd! - (1000 * 2 + 10 * 12 + 1120 * 120) / 1e6) < 1e-12);
  assert.equal(omniTokenCost(1_000_000, 0, 0), 1.5);
  assert.equal(omniTokenCost(0, 1_000_000, 0), 9);
  assert.equal(omniTokenCost(0, 0, 1_000_000), 17.5);
  assert.ok(Math.abs(omniPreflightUsd({ seconds: 4, resolution: '720p' })! - (4 * 5792 * 17.5) / 1e6) < 1e-12, 'the ONE official conversion');
  assert.equal(GEMINI_OMNI_PRICING.length, 2);
  assert.ok(exactPriceRecord('gemini', 'gemini-omni-1.1-flash'), 'Omni GA now has an exact price record (it was "pricing Unknown")');
  assert.match(exactPriceRecord('gemini', 'gemini-omni-flash-preview')?.note ?? '', /Shut down 2026-09-30/, 'legacy metadata explains historical records');
  assert.equal(isOmniModel('gemini-omni-flash-preview'), true, 'history rows for the Preview still settle');
});

proves({ claim: 'gemini.creative.thinking_per_model', id: 'v67.creative.thinking_exists_only_where_verified', evidence: 'production-behavior', sourceRef: 'modelCapabilities.effortFor / resolveGeminiGeneration' }, () => {
  assert.deepEqual(effortFor('gemini', 'gemini-3.1-flash-lite-image').levels, ['minimal', 'high']);
  for (const id of ['gemini-3.1-flash-image', 'gemini-3-pro-image', 'gemini-3-pro-image-preview', 'nano-banana-pro-preview', 'gemini-2.5-flash-image']) {
    assert.deepEqual(effortFor('gemini', id).levels, [], `${id}: no verified ladder ⇒ no control`);
    assert.equal(resolveGeminiGeneration(id, { effort: 'high' }).thinkingLevel, undefined, `${id}: and nothing is ever sent`);
  }
  assert.equal(resolveGeminiGeneration('gemini-3.1-flash-lite-image', { effort: 'high' }).thinkingLevel, 'high');
  assert.equal(resolveGeminiGeneration('gemini-3.1-flash-lite-image', { effort: 'medium' }).thinkingLevel, undefined, 'medium is not one of this model’s two levels');
});

provesStatic({ claim: 'pricing.every_consumer_shared_authority', id: 'v67.creative.no_price_literals_in_creative_helpers', sourceRef: 'utils/generativeCapabilities.ts' }, () => {
  const src = readFileSync('src/utils/generativeCapabilities.ts', 'utf8').split('\n').filter(l => !/^\s*(\*|\/\/|\/\*)/.test(l)).join('\n');
  for (const literal of [/\b0\.134\b/, /\b0\.151\b/, /\b0\.0336\b/, /\b17\.5\b/, /\[0\.5, ?3, ?60\]/, /\[0\.25, ?1\.5, ?30\]/]) assert.doesNotMatch(src, literal, String(literal));
});

finishEvidenceSuite('v6.7 Phase F — creative surfaces on the transport + pricing authorities');
