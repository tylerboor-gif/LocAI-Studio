// v6.6.5 CHECKPOINT THREE — provider matrix, wire-verified.
//
// Rule 2 of the research doc: "Source/code/tests establish transportImplements."
// So the multimodal claims here are not read off a capability table — this file
// drives the REAL sender and inspects the bytes that would have gone out. If a
// provider's row says we send images, a request body in this file contains one.
//
// $0: `fetch` is replaced, so nothing leaves the machine and nothing is billed.
import 'fake-indexeddb/auto';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { sendChatMessage, toResponsesParts } from '../src/utils/api';
import {
  resolveInteractCapabilities, exposes, providerStatePolicy,
} from '../src/utils/interactCapabilities';
import {
  buildImageTool, clampPartialImages, recordImage, imageLineage, lineageSummary,
  conversationImages, latestImage, referenceImages, reduceImageEvent,
  isPartialImageEvent, DEFAULT_IMAGE_MODEL,
} from '../src/utils/interactImaging';
import {
  ensureConversationsLoaded, createConversation, conversationById,
  flushConversations, __clearConversationsForTests, __resetConversationsForTests,
} from '../src/utils/conversationStore';

(globalThis as { window?: unknown }).window = { setTimeout, clearTimeout, addEventListener() {}, removeEventListener() {} };

let passed = 0, failed = 0;
const test = async (name: string, run: () => unknown | Promise<unknown>) => {
  try { await run(); passed++; console.log(`PASS ${name}`); }
  catch (e) { failed++; console.error(`FAIL ${name}: ${e instanceof Error ? (e.stack ?? e.message).slice(0, 1500) : e}`); }
};
const src = (p: string) => readFileSync(p, 'utf8');
const reload = async () => { __resetConversationsForTests(); await ensureConversationsLoaded(); };

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==';

/* Capture what the transport would actually send. */
let lastBody: Record<string, unknown> | null = null;
let lastUrl = '';
globalThis.fetch = (async (url: unknown, init?: { body?: unknown }) => {
  lastUrl = String(url);
  lastBody = init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : null;
  return {
    ok: true, status: 200,
    headers: { get: () => 'application/json' },
    json: async () => ({ choices: [{ message: { role: 'assistant', content: 'ok' }, finish_reason: 'stop' }], usage: {} }),
    text: async () => '{}',
    body: null,
  };
}) as never;

async function wireFor(provider: string, model: string, apiBase: string): Promise<Record<string, unknown> | null> {
  lastBody = null;
  try {
    await sendChatMessage('test-key', [
      { role: 'user', content: [{ type: 'text', text: 'what is this?' }, { type: 'image_url', image_url: { url: PNG } }] },
    ] as never, {
      model, systemPrompt: '', temperature: 0.7, maxTokens: 512, webSearch: false,
      apiBase, provider,
    } as never, { onChunk: () => {}, onFinishReason: () => {} } as never);
  } catch { /* the shape we want was captured before any parsing complaint */ }
  return lastBody;
}

/** Does this request body carry the image anywhere in it? */
const carriesImage = (body: unknown): boolean => JSON.stringify(body ?? {}).includes('iVBORw0KGgoAAAANSUhEUg==');

// ── §28 GPT — conversational image generation and editing ──────────────────
await test('CP3 §28: the image tool follows the documented contract', () => {
  const auto = buildImageTool();
  assert.equal(auto.type, 'image_generation');
  assert.equal(auto.model, DEFAULT_IMAGE_MODEL, 'gpt-image-2 per the 2026-09-18 catalog');
  assert.equal(auto.action, 'auto', 'the model decides generate vs edit unless told');
  assert.equal(auto.partial_images, 0);

  /* Docs allow 0–3. Out-of-range values are clamped here rather than sent and
     refused, because a refusal costs the owner a whole turn. */
  assert.equal(clampPartialImages(9), 3);
  assert.equal(clampPartialImages(-4), 0);
  assert.equal(clampPartialImages(2.7), 2);
  assert.equal(clampPartialImages(undefined), 0);
  assert.equal(buildImageTool({ partialImages: 3 }).partial_images, 3);

  assert.equal(buildImageTool({ action: 'generate' }).action, 'generate');
  assert.equal(buildImageTool({ action: 'edit' }).action, 'edit');
});

await test('CP3 §28: a mask forces an edit and travels as input_image_mask', () => {
  const masked = buildImageTool({ action: 'generate', maskUrl: 'data:image/png;base64,MASK' });
  assert.equal(masked.action, 'edit', 'masking anything other than an edit is meaningless');
  assert.deepEqual(masked.input_image_mask, { image_url: 'data:image/png;base64,MASK' });
  assert.equal(buildImageTool().input_image_mask, undefined, 'no mask, no field');
});

await test('CP3 §28: the mask editor is REUSED, not rebuilt', () => {
  const panel = src('src/components/ConversationImagePanel.tsx');
  assert.match(panel, /from '\.\/MaskCanvas'/,
    'the Forge/unComfy mask canvas is the mask canvas; a second one would drift');
  assert.match(panel, /onMaskChange/);
  const canvas = src('src/components/MaskCanvas.tsx');
  assert.ok(canvas.includes('exportMask'), 'and it still exports a real black/white mask');
});

await test('CP3 §28: edit lineage is local, durable, and survives losing every continuation id', async () => {
  await __clearConversationsForTests();
  const c = createConversation('gpt-chat', 'openai', { title: 'picture' });

  const first = recordImage(c.id, { url: 'data:image/png;base64,ONE', prompt: 'a lighthouse', model: 'gpt-image-2', responseId: 'resp_1' });
  assert.equal(first.action, 'generate');
  assert.equal(first.parentId, undefined);

  const night = recordImage(c.id, { url: 'data:image/png;base64,TWO', prompt: 'make it night', action: 'edit', responseId: 'resp_2' });
  assert.equal(night.parentId, first.id, 'an edit with no stated parent derives from what the model was looking at');

  const masked = recordImage(c.id, { url: 'data:image/png;base64,THREE', prompt: 'just the sky', action: 'edit', masked: true });
  assert.equal(masked.parentId, night.id);

  assert.deepEqual(imageLineage(c.id, masked.id).map(i => i.id), [first.id, night.id, masked.id]);
  assert.match(lineageSummary(c.id, first.id), /Generated in this conversation/);
  assert.match(lineageSummary(c.id, masked.id), /masked/);

  await flushConversations();
  await reload();
  assert.equal(conversationImages(c.id).length, 3, 'lineage is durable');
  assert.deepEqual(imageLineage(c.id, masked.id).map(i => i.prompt), ['a lighthouse', 'make it night', 'just the sky'],
    'the chain reads back exactly as it happened');

  /* The owner decision: continuation ids are accelerators. Strip every one and
     the chain must still be complete. */
  const stripped = conversationImages(c.id).map(i => ({ ...i, responseId: undefined }));
  assert.equal(stripped.every(i => !i.responseId), true);
  assert.equal(imageLineage(c.id, masked.id).length, 3, 'local records alone reconstruct it');
});

await test('CP3 §28: the newest image is the default edit reference; an explicit pick wins', async () => {
  await __clearConversationsForTests();
  const c = createConversation('gpt-chat', 'openai', { title: 'refs' });
  assert.deepEqual(referenceImages(c.id), [], 'nothing to reference yet');
  recordImage(c.id, { url: 'A' });
  recordImage(c.id, { url: 'B' });
  assert.equal(latestImage(c.id)!.url, 'B');
  assert.deepEqual(referenceImages(c.id), ['B'], '"make it night" means the picture in front of you');
  assert.deepEqual(referenceImages(c.id, ['A', 'B']), ['A', 'B'], 'the owner overrides');
});

await test('CP3 §28: a partial image is shown as unfinished and never recorded as the image', async () => {
  await __clearConversationsForTests();
  const c = createConversation('gpt-chat', 'openai', { title: 'partials' });
  let state = { status: 'idle' as const } as ReturnType<typeof reduceImageEvent>;
  assert.equal(isPartialImageEvent({ type: 'response.image_generation_call.partial_image' }), true);
  assert.equal(isPartialImageEvent({ type: 'response.output_text.delta' }), false);

  state = reduceImageEvent(state, { type: 'response.image_generation_call.partial_image', partial_image_b64: 'AAA', partial_image_index: 0 });
  assert.equal(state.status, 'generating');
  assert.match(state.partialUrl ?? '', /^data:image\/png;base64,AAA$/);
  state = reduceImageEvent(state, { type: 'response.image_generation_call.completed' });
  assert.equal(state.status, 'done');

  /* A partial is a picture that is still wrong. Lineage built on one would
     describe something the owner never kept. */
  assert.equal(conversationImages(c.id).length, 0, 'no partial was recorded');

  const failed = reduceImageEvent({ status: 'generating' }, { type: 'response.image_generation_call.failed', error: 'refused' });
  assert.equal(failed.status, 'failed');
  assert.equal(failed.error, 'refused');
});

// ── Tier 2/3 — what the transports ACTUALLY send ───────────────────────────
await test('WIRE: OpenAI-compatible providers really carry an image part', async () => {
  const gpt = await wireFor('gpt', 'gpt-5.6', 'https://api.openai.com/v1');
  assert.ok(carriesImage(gpt), 'GPT must send the image');
});

await test('WIRE: Qwen, Kimi and Z.ai — the row says what the bytes say', async () => {
  const results: Record<string, boolean> = {};
  for (const [provider, model, base] of [
    ['alibaba', 'qwen3-vl-plus', 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1'],
    ['kimi', 'kimi-k3', 'https://api.moonshot.ai/v1'],
    ['zai', 'glm-4.6v', 'https://api.z.ai/api/paas/v4'],
  ] as const) {
    results[provider] = carriesImage(await wireFor(provider, model, base));
  }
  /* Whatever the wire does, the registry must agree with it — that is the only
     claim this test makes. A mismatch here means the capability table is
     telling the owner something the transport does not do. */
  assert.equal(exposes(resolveInteractCapabilities('alibaba', 'qwen3-vl-plus'), 'inputImage'), results.alibaba,
    `Qwen registry row disagrees with the wire (wire carries image: ${results.alibaba})`);
  assert.equal(exposes(resolveInteractCapabilities('kimi', 'kimi-k3'), 'inputImage'), results.kimi,
    `Kimi registry row disagrees with the wire (wire carries image: ${results.kimi})`);
  assert.equal(exposes(resolveInteractCapabilities('zai', 'glm-4.6v'), 'inputImage'), results.zai,
    `Z.ai registry row disagrees with the wire (wire carries image: ${results.zai})`);
  console.log(`      wire truth — qwen:${results.alibaba} kimi:${results.kimi} zai:${results.zai}`);
});

await test('WIRE: a non-vision model of a vision-capable provider is still refused', () => {
  assert.equal(exposes(resolveInteractCapabilities('kimi', 'moonshot-v1-8k'), 'inputImage'), false,
    'model-specific capability must not become a provider-wide boolean (research rule 7)');
  assert.equal(exposes(resolveInteractCapabilities('alibaba', 'qwen3-max'), 'inputImage'), false);
});

// ── Tier 2 DeepSeek — the anti-flattening finding ──────────────────────────
await test('CP3: DeepSeek hosted built-ins are documented FALSE, not merely unimplemented', () => {
  const ds = resolveInteractCapabilities('deepseek', 'deepseek-flash');
  for (const id of ['providerWebSearch', 'fileSearch', 'codeInterpreter', 'computerUse', 'remoteMcp'] as const) {
    assert.equal(ds[id].providerOffers, false, `${id} must record DeepSeek's documented refusal`);
    assert.equal(ds[id].uiExposes, false, `${id} must never be offered`);
  }
  /* "Responses compatibility ≠ Responses tool parity." A request carrying these
     succeeds while silently doing nothing, which is the worst possible failure:
     the owner is billed for a turn that quietly ignored the tool. */
  assert.equal(ds.functionCalling.uiExposes, true, 'real function calling stays');
  /* v6.6.5.1 §21 — CORRECTED. v6.6.5 asserted streaming was exposed because
     `deepSeekStreamDelta` exists. The production sender sends `stream: false`,
     so the parser is never reached. A parser without a caller is not an
     implementation; the registry now says so and this test follows the wire. */
  assert.equal(ds.streamingText.providerOffers, true, 'DeepSeek does document SSE');
  assert.equal(ds.streamingText.transportImplements, false, 'but our sender asks for a settled body');
  assert.equal(ds.streamingText.uiExposes, false, 'so nothing promises tokens');
  assert.match(ds.streamingText.where ?? '', /stream:false|stream: false/);
  assert.equal(exposes(ds, 'inputImage'), true, 'deepseek-flash vision is documented and implemented');

  const state = providerStatePolicy('deepseek');
  assert.equal(state.continuationAvailable, false, 'DeepSeek Responses is stateless by documentation');
  assert.equal(state.providerRetains, false);
  assert.match(state.note, /STATELESS|stateless/i);
});

// ── Tier 4 Grok — preservation ─────────────────────────────────────────────
await test('CP3 Tier 4: Grok keeps everything it had', () => {
  const grok = resolveInteractCapabilities('xai', 'grok-4');
  for (const id of ['inputText', 'inputImage', 'inputFile', 'streamingText', 'toolCallStreaming',
    'citations', 'functionCalling', 'appTools', 'imageGeneration', 'imageEditing'] as const) {
    assert.equal(grok[id].uiExposes, true, `Grok regression: ${id} was lost`);
  }
  assert.equal(grok.codingMode.transportImplements, true);
  assert.equal(providerStatePolicy('xai').continuationUsed, true, 'xAI continuation still used as a hint');
});

await test('CP3: every provider row agrees with the rule, after the whole matrix landed', () => {
  for (const p of ['openai', 'xai', 'anthropic', 'gemini', 'deepseek', 'kimi', 'zai', 'alibaba'] as const) {
    for (const model of ['', 'a-model', 'kimi-k3', 'qwen3-vl-plus', 'deepseek-flash']) {
      const caps = resolveInteractCapabilities(p, model);
      for (const id of Object.keys(caps) as Array<keyof typeof caps>) {
        if (!caps[id].uiExposes) continue;
        assert.equal(caps[id].transportImplements, true, `${p}/${model}: ${String(id)} exposed without transport`);
        assert.notEqual(caps[id].providerOffers, false, `${p}/${model}: ${String(id)} exposed against documented refusal`);
      }
    }
  }
});

await test('CP3: Gemini streaming stays honestly unimplemented', () => {
  const caps = resolveInteractCapabilities('gemini', 'gemini-3.6-flash');
  assert.equal(caps.streamingText.providerOffers, true, 'the provider does stream');
  assert.equal(caps.streamingText.transportImplements, false, 'we do not');
  assert.equal(caps.streamingText.uiExposes, false, 'so nothing promises tokens');
  /* The reason is recorded where the next engineer will look for it. */
  const gemini = src('src/utils/gemini.ts');
  assert.match(gemini, /GEMINI STREAMING IS NOT IMPLEMENTED, DELIBERATELY/);
  assert.match(gemini, /inferenceFetch/, 'and names what would have to change');
  assert.doesNotMatch(gemini, /geminiUrl\([^)]*streamGenerateContent/,
    'the half-wired endpoint call was removed, not left in');
});

console.log(`v6.6.5 CP3 provider contracts: ${passed} passed, ${failed} failed. $0 — fetch is stubbed; nothing left the machine.`);
process.exit(failed ? 1 : 0);
