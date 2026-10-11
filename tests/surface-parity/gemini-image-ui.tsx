import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { GeminiImagePage } from '../../src/pages/GeminiImage';
import { CloudStudio } from '../../src/components/CloudStudio';
import { FALLBACK_IMAGE, FALLBACK_CHAT, geminiImage } from '../../src/utils/gemini';
import { quickAskModels } from '../../src/components/QuickAsk';
import { QUICK_ASK_DEFAULTS, TEXT_MODEL_DEFAULTS, defaultTextModel } from '../../src/utils/modelDefaults';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

const textOf = (n: TestRenderer.ReactTestInstance | string): string => typeof n === 'string' ? n : n.children.map(textOf).join('');
const REPLY = { id: 'v1b_img', status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'image', mime_type: 'image/png', data: 'iVBORw0KGgo=' }] }],
  usage: { total_input_tokens: 50, output_tokens_by_modality: [{ modality: 'image', tokens: 1120 }] } };
function script() {
  const sent: Array<{ url: string; body: any }> = []; const old = globalThis.fetch;
  globalThis.fetch = (async (url: string, init: RequestInit) => { sent.push({ url: String(url), body: JSON.parse(String(init.body)) }); return new Response(JSON.stringify(REPLY), { status: 200, headers: { 'content-type': 'application/json' } }); }) as typeof fetch;
  return { sent, restore: () => { globalThis.fetch = old; } };
}
const ALIAS_MODEL = { id: 'nano-banana-pro-preview', label: 'Nano Banana Pro', kind: 'image', maxRefs: 14 } as never;
const INELIGIBLE_IMAGE_IDS = ['gemini-2.5-flash-image', 'gemini-3.1-flash-image-preview', 'gemini-3-pro-image-preview', 'gemini-omni-flash-preview', 'nano-banana-pro-preview'];
const MODELS = [...FALLBACK_IMAGE, ALIAS_MODEL, ...INELIGIBLE_IMAGE_IDS.slice(0, -1).map(id => ({ id, label: id, kind: 'image', maxRefs: 1 } as never))];
const tick = () => new Promise(r => setTimeout(r, 40));

await provesAsync({ claim: ['gemini.model.thinking_level', 'model.selectability.surface_lifecycle'], id: 'v67.imageui.thinking_control_only_where_profile_allows', evidence: ['production-mount', 'production-behavior', 'wire-request'], sourceRef: 'pages/GeminiImage ← modelCapabilities.effortFor / hubRoster.modelSelectable' }, async () => {
  const s = script();
  try {
    let r!: TestRenderer.ReactTestRenderer;
    await act(async () => { r = TestRenderer.create(<GeminiImagePage variant="generate" apiKey="k" models={MODELS} onGenerated={() => {}} onSpend={() => {}} onSavePrompt={() => {}} />); });
    const modelSelect = () => r.root.findAll(n => n.type === 'select').find(x => x.findAll(o => o.type === 'option').some(o => String(o.props.value).startsWith('gemini-3.1-flash-image')))!;
    const thinking = () => r.root.findAll(n => n.type === 'select' && n.props['aria-label'] === 'Thinking level');
    const pick = async (id: string) => { await act(async () => { modelSelect().props.onChange({ target: { value: id } }); }); };

    assert.equal(modelSelect().props.value, 'gemini-3.1-flash-image');
    assert.equal(thinking().length, 0, 'Nano Banana 2: Google publishes no thinking ladder ⇒ no control');
    assert.ok(!modelSelect().findAllByType('option').some(o => INELIGIBLE_IMAGE_IDS.includes(o.props.value)), 'stale raw IDs cannot leak through the mounted Generate picker');
    for (const id of ['gemini-3-pro-image']) {
      await pick(id);
      assert.equal(thinking().length, 0, `${id}: no verified ladder ⇒ no control`);
    }
    await pick('gemini-3.1-flash-lite-image');
    assert.equal(thinking().length, 1, 'Nano Banana 2 Lite has a published minimal/high ladder ⇒ the control appears');
    assert.deepEqual(thinking()[0].findAll(o => o.type === 'option').map(o => o.props.value), ['', 'minimal', 'high'], 'exactly the levels Google lists for THIS model — not a 3.8-style low/medium/high');

    // choose a level and generate: a PLAIN image (no Search, no video) must still carry it, over the resolver-chosen wire
    await act(async () => { thinking()[0].props.onChange({ target: { value: 'high' } }); });
    await act(async () => { r.root.findByType(CloudStudio).props.onPromptChange('a red barn'); });
    await act(async () => { r.root.findByType(CloudStudio).props.onGenerate(); await tick(); });
    assert.equal(s.sent.length, 1);
    assert.equal(s.sent[0].url, '/gemini/v1beta/interactions', 'plain image generation is a resolver-routed Interactions call');
    assert.equal(s.sent[0].body.store, false);
    assert.deepEqual(s.sent[0].body.generation_config, { thinking_level: 'high' }, 'the control is TRUE: what the owner chose is what is sent');
    assert.equal(s.sent[0].body.input.at(-1).text, 'a red barn');

    // a model without a ladder never sends one, even if a stale level is still in state
    await pick('gemini-3.1-flash-image');
    await act(async () => { r.root.findByType(CloudStudio).props.onGenerate(); await tick(); });
    assert.equal(s.sent[1].body.generation_config, undefined, 'the shared gate drops a level the selected model does not list');
    await act(async () => r.unmount());
  } finally { s.restore(); }
});

await provesAsync({ claim: 'gemini.pricing.current_authority', id: 'v67.imageui.unknown_price_is_explained', evidence: 'production-behavior', sourceRef: 'pages/GeminiImage caption' }, async () => {
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<GeminiImagePage variant="generate" apiKey="k" models={MODELS} onGenerated={() => {}} onSpend={() => {}} onSavePrompt={() => {}} />); });
  const modelSelect = r.root.findAll(n => n.type === 'select').find(x => x.findAll(o => o.type === 'option').some(o => String(o.props.value).startsWith('gemini-3.1-flash-image')))!;
  assert.ok(!modelSelect.findAllByType('option').some(o => o.props.value === 'nano-banana-pro-preview'), 'an unqualified nickname is absent from the normal picker');
  await act(async () => { modelSelect.props.onChange({ target: { value: 'gemini-3-pro-image' } }); });
  assert.match(textOf(r.root), /Estimated 0\.1340 output/, 'the documented id still prices from the canonical table');
  await act(async () => r.unmount());
});

await provesAsync({ claim: ['gemini.image.interactions_route', 'gemini.image.local_state_default'], id: 'v67.imageui.geminiImage_helper_is_resolver_routed', evidence: ['wire-request', 'production-callsite', 'production-behavior'], sourceRef: 'utils/gemini.geminiImage (shared by Image page and Compare)' }, async () => {
  const s = script();
  try {
    const out = await geminiImage({ key: 'k', model: 'gemini-3.1-flash-image', prompt: 'two refs', sources: [new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' }), new Blob([new Uint8Array([4])], { type: 'image/jpeg' })], aspectRatio: '16:9', imageSize: '2K' });
    assert.equal(s.sent[0].url, '/gemini/v1beta/interactions');
    assert.equal(s.sent[0].body.store, false);
    assert.deepEqual(s.sent[0].body.response_format, { type: 'image', aspect_ratio: '16:9', image_size: '2K' });
    assert.deepEqual(s.sent[0].body.input.map((x: any) => x.type), ['image', 'image', 'text']);
    assert.equal(s.sent[0].body.input[1].mime_type, 'image/jpeg');
    assert.equal(out.length, 1);
    assert.equal(out[0].mimeType, 'image/png');
    assert.equal(out[0].blob.size > 0, true);
    await assert.rejects(geminiImage({ key: 'k', model: 'gemini-3.1-flash-image', prompt: 'x', imageSize: '8K' }), /Unsupported output resolution/, 'client-side capability checks are preserved');
  } finally { s.restore(); }
});

proves({ claim: 'gemini.defaults.pinned_stable', id: 'v67.imageui.quickask_lane_is_an_explicit_decision', evidence: 'production-behavior', sourceRef: 'utils/modelDefaults.QUICK_ASK_DEFAULTS + components/QuickAsk.quickAskModels' }, () => {
  const q = quickAskModels(FALLBACK_CHAT);
  assert.equal(q.lite, 'gemini-3.5-flash-lite');
  assert.equal(q.flash, 'gemini-3.8-flash');
  assert.deepEqual([...QUICK_ASK_DEFAULTS.lite], ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'], 'a recorded product decision, in the defaults authority');
  // decided separately from the normal Gemini default — the two are not tied together
  assert.notEqual(q.lite, defaultTextModel('gemini', FALLBACK_CHAT), 'Quick Ask’s cheap lane ≠ the normal default');
  assert.equal(TEXT_MODEL_DEFAULTS.gemini[0], 'gemini-3.8-flash');
  // catalogue lacking the first preference falls to the next EXPLICIT entry, never an alias
  const only31 = quickAskModels([{ id: 'gemini-3.1-flash-lite' }, { id: 'gemini-flash-lite-latest' }, { id: 'gemini-3.8-flash' }] as never);
  assert.equal(only31.lite, 'gemini-3.1-flash-lite');
});

finishEvidenceSuite('v6.7 Phase F — Image UI truth, resolver-routed geminiImage, Quick Ask lane');
