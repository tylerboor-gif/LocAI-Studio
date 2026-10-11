// v6.6.5.2 — production-path contracts. Helper existence does not count.
import 'fake-indexeddb/auto';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import {
  ensureConversationsLoaded, createConversation, conversationById, flushConversations,
  __resetConversationsForTests, setActiveConversation, conversationsFor,
  renameConversation, activeConversationId, deliverHandoff,
} from '../src/utils/conversationStore';
import { resolveResponsesImageTool, appendImageReferences } from '../src/utils/api';
import { buildImageTool } from '../src/utils/interactImaging';
import { luminanceToAlpha, editablePixelCount } from '../src/utils/imageMask';
import { DEFAULT_DIAGNOSIS_POLICY, estimateTicket, diagnosisModelsFor } from '../src/utils/ticketEstimate';
import { peekDiagnosisTurn, attachDiagnosisTurn, clearDiagnosisTurn } from '../src/utils/diagnosisTurn';
import { applyCompatHostedSearch, qwenEnableSearchBody, zaiWebSearchTool } from '../src/utils/compatHostedSearch';
import { buildDeepSeekTools } from '../src/utils/deepseek';
import { resolveInteractCapabilities } from '../src/utils/interactCapabilities';
import { toolsFor } from '../src/utils/toolCapabilities';
import { ensureTicketDraftLoaded, patchTicketDraft, getTicketDraft, __resetTicketDraftForTests } from '../src/utils/ticketDraft';

(globalThis as { window?: unknown }).window = { setTimeout, clearTimeout, addEventListener() {}, removeEventListener() {} };
globalThis.fetch = async () => { throw new Error('Network forbidden in v6.6.5.2 contracts'); };

let passed = 0, failed = 0;
const test = async (name: string, run: () => unknown | Promise<unknown>) => {
  try { await run(); passed++; console.log(`PASS ${name}`); }
  catch (e) { failed++; console.error(`FAIL ${name}: ${e instanceof Error ? (e.stack ?? e.message).slice(0, 1800) : e}`); }
};
const src = (p: string) => readFileSync(p, 'utf8');

await test('nav: only current-row model is implemented', () => {
  const nav = src('src/components/ConversationNavSiblings.tsx');
  assert.match(nav, /data-nav-model="current-only"/);
  assert.match(nav, /nav-conv-picker/);
  assert.match(nav, /Archived/);
  assert.match(nav, /mode: 'chat'/);
  assert.doesNotMatch(nav, /createConversation\([^)]*mode: 'coding'/);
  assert.doesNotMatch(nav, /c\.mode === 'coding' \? '⌗'/);
});

await test('nav: create Chat conversation and rename persists in the store', async () => {
  __resetConversationsForTests();
  await ensureConversationsLoaded();
  const a = createConversation('gpt-chat', 'openai', { title: 'Test', mode: 'chat' });
  const b = createConversation('gpt-chat', 'openai', { title: 'Button transparency', mode: 'chat' });
  setActiveConversation('gpt-chat', a.id);
  assert.equal(conversationsFor('gpt-chat').length, 2);
  renameConversation(a.id, 'Renamed');
  assert.equal(conversationById(a.id)?.title, 'Renamed');
  assert.equal(activeConversationId('gpt-chat'), a.id);
  void b;
});

await test('hub chips: unselected has no checkmark markup', () => {
  const hub = src('src/components/HubWorkspace.tsx');
  const rt = src('src/components/HubCodeJobUI.tsx');
  assert.match(hub, /on && <span className="src-chip-mark"/);
  assert.match(rt, /on && <span className="src-chip-mark"/);
  assert.doesNotMatch(hub, /on \? '✓' : '＋'/);
});

await test('§12 GPT image: production resolver consumes imageTool', () => {
  const tool = buildImageTool({ action: 'edit', partialImages: 3, maskUrl: 'data:image/png;base64,AAA' });
  const resolved = resolveResponsesImageTool({ imageTool: tool, imageGeneration: true }, true);
  assert.ok(resolved);
  assert.equal(resolved!.type, 'image_generation');
  assert.equal(resolved!.action, 'edit');
  assert.equal(resolved!.partial_images, 3);
  assert.ok((resolved as { input_image_mask?: { image_url?: string } }).input_image_mask?.image_url);
  const input = appendImageReferences(
    [{ role: 'system', content: 's' }, { role: 'user', content: 'edit the sky' }],
    ['data:image/png;base64,one', 'data:image/png;base64,two'],
  );
  const user = input.find(m => m.role === 'user');
  assert.ok(Array.isArray(user?.content));
  const imgs = (user!.content as Array<{ type: string }>).filter(p => p.type === 'input_image');
  assert.equal(imgs.length, 2);
  const api = src('src/utils/api.ts');
  assert.match(api, /resolveResponsesImageTool\(opts, isOpenAi\)/);
  assert.match(api, /appendImageReferences\(/);
  assert.doesNotMatch(api, /if \(opts\.imageGeneration\) tools\.push\(\{ type: 'image_generation' \}\)/);
});

await test('§16 lineage records submitted contract, not leftover UI intent', () => {
  const chat = src('src/pages/Chat.tsx');
  assert.match(chat, /submittedImageRef/);
  assert.match(chat, /submitted\.tool\?\.input_image_mask/);
  assert.doesNotMatch(chat, /masked: !!imageTool\?\.input_image_mask/);
});

await test('§15 alpha mask conversion still inspects pixels', () => {
  const lum = new Uint8ClampedArray(16);
  for (let i = 0; i < 16; i += 4) { lum[i] = 255; lum[i+1] = 255; lum[i+2] = 255; lum[i+3] = 255; }
  lum[0] = 0; lum[1] = 0; lum[2] = 0;
  const alpha = luminanceToAlpha(lum);
  assert.ok(editablePixelCount(alpha) > 0);
});

await test('ticket preview resolves a model for a route space', () => {
  const models = diagnosisModelsFor('gpt');
  assert.ok(models.length > 0);
  const estimate = estimateTicket({
    provider: 'openai', model: models[0].id, title: 't', description: 'body',
    evidence: { projectFiles: ['a.ts'], roundtableFiles: [], attachmentsSent: [], attachmentsLocalOnly: [] },
    policy: DEFAULT_DIAGNOSIS_POLICY, rate: [0.2, 1.2],
  });
  assert.ok(estimate.line.includes(models[0].id));
  assert.ok(estimate.inputTokens > 0);
});

await test('diagnosis policy attaches to a conversation and does not rewrite config', async () => {
  __resetConversationsForTests();
  await ensureConversationsLoaded();
  const c = createConversation('chat', 'xai', { title: 'You are diagnosing', mode: 'chat', config: { codeInterpreter: true } });
  attachDiagnosisTurn(c.id, { policy: DEFAULT_DIAGNOSIS_POLICY, model: 'grok-4.3' });
  const turn = peekDiagnosisTurn(c.id);
  assert.equal(turn?.model, 'grok-4.3');
  assert.equal(turn?.policy.codeInterpreter, false);
  assert.equal((conversationById(c.id)?.config as { codeInterpreter?: boolean }).codeInterpreter, true);
  clearDiagnosisTurn(c.id);
  assert.equal(peekDiagnosisTurn(c.id), null);
  assert.equal((conversationById(c.id)?.config as { codeInterpreter?: boolean }).codeInterpreter, true);
});

await test('handoff carries diagnosis policy onto the exact conversation', async () => {
  __resetConversationsForTests();
  await ensureConversationsLoaded();
  const c = createConversation('gpt-chat', 'openai', { title: 'Dest', mode: 'chat' });
  await deliverHandoff({
    surfaceKey: 'gpt-chat', provider: 'openai', destinationConversationId: c.id,
    ticketIds: ['tkt_1'], packet: '{}', title: 'Ticket',
    diagnosisPolicy: DEFAULT_DIAGNOSIS_POLICY, diagnosisModel: 'gpt-5.6-luna',
  });
  const turn = peekDiagnosisTurn(c.id);
  assert.equal(turn?.model, 'gpt-5.6-luna');
  assert.equal(turn?.policy.memory, false);
});

await test('ticket origin is stored on the draft once', async () => {
  __resetTicketDraftForTests();
  await ensureTicketDraftLoaded();
  patchTicketDraft({ origin: { page: 'gpt-chat', provider: 'openai' } });
  patchTicketDraft({ title: 'later' });
  assert.equal(getTicketDraft().origin?.page, 'gpt-chat');
  const intake = src('src/components/TicketIntake.tsx');
  assert.match(intake, /if \(!existing\) patchTicketDraft\(\{ origin: captureTicketContext\(\) \}\)/);
});

await test('DeepSeek hosted web_search is not serialized or offered', () => {
  const tools = buildDeepSeekTools([{ type: 'function', name: 'foo', parameters: { type: 'object' } }], { webSearch: true });
  assert.ok(!tools.some(t => t.type === 'web_search'));
  assert.ok(!toolsFor('deepseek', 'deepseek-chat').some(t => t.id === 'webSearch'));
  const caps = resolveInteractCapabilities('deepseek', 'deepseek-chat');
  assert.equal(caps.providerWebSearch.uiExposes, false);
});

await test('Qwen enable_search and Z.ai web_search adapters exist and are applied', () => {
  assert.deepEqual(qwenEnableSearchBody(true), { enable_search: true });
  assert.equal(zaiWebSearchTool().type, 'web_search');
  const q = applyCompatHostedSearch('alibaba', { model: 'qwen3.8-flash' }, true);
  assert.equal(q.enable_search, true);
  const z = applyCompatHostedSearch('zai', { model: 'glm-5.3-flash' }, true);
  assert.ok(Array.isArray(z.tools));
  const api = src('src/utils/api.ts');
  assert.match(api, /applyCompatHostedSearch\(compatProvider\(opts\.apiBase\), body, !!opts\.webSearch\)/);
  const capsQ = resolveInteractCapabilities('alibaba', 'qwen3.8-flash');
  assert.equal(capsQ.providerWebSearch.transportImplements, true);
});

await test('Kimi streaming claim still matches the completions sender', () => {
  const api = src('src/utils/api.ts');
  assert.match(api, /stream: true/);
  const caps = resolveInteractCapabilities('kimi', 'kimi-k3');
  assert.equal(caps.streamingText.transportImplements, true);
});

await test('image panel compact summary exists', () => {
  const panel = src('src/components/ConversationImagePanel.tsx');
  assert.match(panel, /data-image-summary/);
  assert.match(panel, /Image: /);
  assert.match(panel, /MAX_IMAGE_REFERENCES/);
});

console.log(`\nv6652 ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
