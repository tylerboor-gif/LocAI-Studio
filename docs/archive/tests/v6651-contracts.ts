// v6.6.5.1 — production-path contracts.
//
// "No feature is complete merely because its helper, registry entry, or test
// fixture exists: the real production route must expose it, serialize it,
// receive it, persist it and present it consistently." (§33)
//
// So the assertions here read the production source and drive the production
// modules. $0: no provider, no network.
import 'fake-indexeddb/auto';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import {
  ensureConversationsLoaded, createConversation, conversationById, flushConversations,
  __clearConversationsForTests, __resetConversationsForTests, setConversationMode,
} from '../src/utils/conversationStore';
import {
  recordImage, imageLineage, conversationImages, reduceImageEvent,
} from '../src/utils/interactImaging';
import { luminanceToAlpha, editablePixelCount } from '../src/utils/imageMask';
import {
  ensureTicketDraftLoaded, getTicketDraft, patchTicketDraft, getTicketAttachments,
  setTicketAttachments, clearTicketDraft, ticketDraftIsDirty, attachmentWarning,
  flushTicketDraft, __resetTicketDraftForTests,
} from '../src/utils/ticketDraft';
import { presetsForConversation, modeChangesPresets } from '../src/utils/interactPresets';
import { OPENAI_SYSTEM_PRESETS, OPENAI_CODE_PRESETS } from '../src/utils/openai';
import { resolveInteractCapabilities } from '../src/utils/interactCapabilities';
import {
  estimateTicket, estimateTokens, DEFAULT_DIAGNOSIS_POLICY, cheaperDiagnosisSuggestion,
  type DiagnosisEvidence,
} from '../src/utils/ticketEstimate';
import { providerForSurface, isConversationSurface } from '../src/components/ConversationNavSiblings';
import { conversationsFor, activeConversationId, setActiveConversation } from '../src/utils/conversationStore';

(globalThis as { window?: unknown }).window = { setTimeout, clearTimeout, addEventListener() {}, removeEventListener() {} };
globalThis.fetch = async () => { throw new Error('Network forbidden in v6.6.5.1 contracts'); };

let passed = 0, failed = 0;
const test = async (name: string, run: () => unknown | Promise<unknown>) => {
  try { await run(); passed++; console.log(`PASS ${name}`); }
  catch (e) { failed++; console.error(`FAIL ${name}: ${e instanceof Error ? (e.stack ?? e.message).slice(0, 1600) : e}`); }
};
const src = (p: string) => readFileSync(p, 'utf8');
const reload = async () => { __resetConversationsForTests(); await ensureConversationsLoaded(); };

const PRESET_SETS = {
  generic: [{ label: 'g', prompt: 'g' }],
  openaiChat: OPENAI_SYSTEM_PRESETS as never,
  openaiCode: OPENAI_CODE_PRESETS as never,
  claude: [{ label: 'c', prompt: 'c' }],
};

// ── §17 — partial-image events, on the production lifecycle ────────────────
await test('§17: the REAL partial event is handled in the shared send path', () => {
  const api = src('src/utils/api.ts');
  assert.match(api, /case 'response\.image_generation_call\.partial_image':/,
    'the documented event name must be handled, not invented');
  assert.match(api, /partial_image_b64/);
  assert.match(api, /onImagePartial\(/);
  /* A partial must not travel the same route as a finished image. */
  const partialCase = api.slice(
    api.indexOf("case 'response.image_generation_call.partial_image':"),
    api.indexOf("case 'response.image_generation_call.completed':"),
  );
  assert.doesNotMatch(partialCase, /emitImage/,
    'a partial must never be filed as the generated image');
  assert.match(api, /onImagePartial\?: \(dataUri: string, index: number\) => void/,
    'sendChatMessage must accept it so the production caller can pass one');
});

await test('§17: ChatPage renders partials as provisional and never files them', () => {
  const chat = src('src/pages/Chat.tsx');
  assert.match(chat, /\(partialUri, index\) => setImagePartial\(\{ url: partialUri, index \}\)/,
    'the production onImagePartial handler must be wired');
  assert.match(chat, /Still rendering/, 'and labelled as unfinished');
  /* The final-image handler clears the preview and the one-shot settings. */
  assert.match(chat, /setImageTool\(null\); setImageRefs\(\[\]\); setImagePartial\(null\);/);
  /* Gallery filing appears once, in the FINAL handler only. */
  assert.equal((chat.match(/buildChatImageEntry\(/g) ?? []).length, 1,
    'a partial must not reach buildChatImageEntry');
});

await test('§17: the reducer keeps partials out of the conversation record', async () => {
  await __clearConversationsForTests();
  const c = createConversation('gpt-chat', 'openai', { title: 'render' });
  let state = reduceImageEvent({ status: 'idle' }, {
    type: 'response.image_generation_call.partial_image', partial_image_b64: 'AAA', partial_image_index: 0,
  });
  state = reduceImageEvent(state, {
    type: 'response.image_generation_call.partial_image', partial_image_b64: 'BBB', partial_image_index: 1,
  });
  assert.equal(state.status, 'generating');
  assert.equal(state.partialIndex, 1);
  assert.equal(conversationImages(c.id).length, 0, 'no partial became an image');
  state = reduceImageEvent(state, { type: 'response.image_generation_call.completed' });
  assert.equal(state.status, 'done');
});

// ── §19 — lineage written on the production path, local and canonical ──────
await test('§19: lineage is recorded in the production onImage handler', () => {
  const chat = src('src/pages/Chat.tsx');
  const handler = chat.slice(chat.indexOf('(dataUri) => {'), chat.indexOf('buildChatImageEntry('));
  assert.match(handler, /recordImage\(conversationId, \{/,
    'the real handler must record lineage, not a helper somewhere else');
  assert.match(handler, /masked: !!submitted\.tool\?\.input_image_mask/);
  // v6.6.5.2: lineage follows the submitted request, not UI intent.
  assert.match(handler, /prompt: text/);
  /* Gallery and lineage are both written, and they are different things. */
  assert.match(chat, /buildChatImageEntry\(dataUri/);
});

await test('§19: a generate → edit → masked-edit chain reconstructs after reload', async () => {
  await __clearConversationsForTests();
  const c = createConversation('gpt-chat', 'openai', { title: 'lighthouse' });
  const one = recordImage(c.id, { url: 'ONE', prompt: 'a lighthouse', action: 'generate', model: 'gpt-image-2', responseId: 'resp_a' });
  const two = recordImage(c.id, { url: 'TWO', prompt: 'make it night', action: 'edit', responseId: 'resp_b' });
  const three = recordImage(c.id, { url: 'THREE', prompt: 'just the sky', action: 'edit', masked: true });
  assert.equal(two.parentId, one.id);
  assert.equal(three.parentId, two.id);

  await flushConversations();
  await reload();
  const chain = imageLineage(c.id, three.id);
  assert.deepEqual(chain.map(i => i.prompt), ['a lighthouse', 'make it night', 'just the sky']);
  assert.equal(chain[2].masked, true);
  assert.equal(chain[0].model, 'gpt-image-2');
  /* §19 — provider ids are receipts. The chain must not depend on them. */
  assert.equal(imageLineage(c.id, three.id).length, 3);
  assert.ok(chain.every(i => i.id && typeof i.at === 'number'), 'every link is locally identified');
});

// ── §18 — the mask is an ALPHA mask, checked on actual pixels ──────────────
await test('§18: painted area becomes TRANSPARENT, unpainted stays opaque', () => {
  /* Four pixels: white (painted), black (unpainted), mid-grey (feathered edge),
     and white again. The Forge canvas exports luminance; OpenAI reads alpha. */
  const lum = new Uint8ClampedArray([
    255, 255, 255, 255,
    0, 0, 0, 255,
    128, 128, 128, 255,
    255, 255, 255, 255,
  ]);
  const alpha = luminanceToAlpha(lum);
  assert.equal(alpha[3], 0, 'painted ⇒ editable ⇒ fully transparent');
  assert.equal(alpha[7], 255, 'unpainted ⇒ keep ⇒ fully opaque');
  assert.equal(alpha[11], 127, 'a feathered edge survives as partial alpha');
  assert.equal(alpha[15], 0);
  assert.equal(editablePixelCount(alpha), 3, 'three pixels are at least partly editable');

  /* The inverse would be the dangerous bug: an all-opaque mask has nothing to
     edit, so the API returns an unchanged image and the request LOOKS ignored. */
  const allBlack = new Uint8ClampedArray([0, 0, 0, 255, 0, 0, 0, 255]);
  assert.equal(editablePixelCount(luminanceToAlpha(allBlack)), 0, 'an unpainted mask edits nothing');
});

await test('§18: an empty mask is refused rather than sent', () => {
  const mask = src('src/utils/imageMask.ts');
  assert.match(mask, /if \(!editablePixels\) return null;/,
    'a mask with no transparent pixel must not be sent');
  assert.match(mask, /width, height\);/, 'and it must be sized to the target image');
  const panel = src('src/components/ConversationImagePanel.tsx');
  assert.match(panel, /toAlphaMask\(maskUrl, latest\.url\)/, 'the panel must convert before sending');
  assert.match(panel, /the mask is empty/, 'and say so when there is nothing to edit');
});

// ── §11 — ticket draft, including attachment BYTES ─────────────────────────
await test('§11: every serialisable field survives a reload', async () => {
  __resetTicketDraftForTests();
  await ensureTicketDraftLoaded();
  patchTicketDraft({
    type: 'feature', priority: 'p1', title: 'Sibling nav', description: 'Put siblings in the rail',
    repoRootId: 'self', route: { destination: 'interact', space: 'gpt' },
    origin: { space: 'gpt', conversationId: 'conv_1' },
    estimate: { provider: 'xai', model: 'grok-4.6', inputTokens: 2400, baseUsd: 0.01, ceilingUsd: 0.03 },
  });
  assert.equal(ticketDraftIsDirty(), true);
  await flushTicketDraft();

  __resetTicketDraftForTests();
  await ensureTicketDraftLoaded();
  const d = getTicketDraft();
  assert.equal(d.title, 'Sibling nav');
  assert.equal(d.description, 'Put siblings in the rail');
  assert.equal(d.type, 'feature');
  assert.equal(d.priority, 'p1');
  assert.equal(d.repoRootId, 'self');
  assert.deepEqual(d.route, { destination: 'interact', space: 'gpt' });
  assert.equal(d.origin?.conversationId, 'conv_1');
  assert.equal(d.estimate?.inputTokens, 2400);
});

await test('§11: attachment BYTES survive a reload, as real File objects', async () => {
  __resetTicketDraftForTests();
  await ensureTicketDraftLoaded();
  patchTicketDraft({ title: 'with a screenshot' });
  const file = new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], 'shot.png', { type: 'image/png' });
  setTicketAttachments([file]);
  await flushTicketDraft();

  __resetTicketDraftForTests();
  await ensureTicketDraftLoaded();
  const back = getTicketAttachments();
  assert.equal(back.length, 1, 'the attachment came back');
  assert.equal(back[0].name, 'shot.png');
  assert.equal(back[0].type, 'image/png');
  const bytes = new Uint8Array(await back[0].arrayBuffer());
  assert.deepEqual([...bytes], [137, 80, 78, 71, 13, 10, 26, 10], 'byte-for-byte, not a placeholder');
  assert.equal(attachmentWarning(), '', 'nothing was dropped, so nothing is warned about');
});

await test('§11: the draft clears on create and on discard, and on nothing else', async () => {
  __resetTicketDraftForTests();
  await ensureTicketDraftLoaded();
  patchTicketDraft({ title: 'temporary' });
  setTicketAttachments([new File(['x'], 'a.txt', { type: 'text/plain' })]);
  await flushTicketDraft();

  await clearTicketDraft('created');
  assert.equal(getTicketDraft().title, '');
  assert.equal(getTicketAttachments().length, 0);
  __resetTicketDraftForTests();
  await ensureTicketDraftLoaded();
  assert.equal(getTicketDraft().title, '', 'and the clear was durable');
  assert.equal(getTicketAttachments().length, 0, 'including the attachments');
});

await test('§11: the sheet reads the store, and Close is not Discard', () => {
  const sheet = src('src/components/TicketIntake.tsx');
  assert.match(sheet, /useSyncExternalStore\(subscribeTicketDraft/);
  assert.doesNotMatch(sheet, /const \[title, setTitle\] = useState/,
    'draft fields must not be component state again');
  assert.match(sheet, /clearTicketDraft\('created'\)/);
  assert.match(sheet, /clearTicketDraft\('discarded'\)/);
  assert.match(sheet, /Discard draft/);
  assert.match(sheet, /Your draft is kept until you create or discard it/,
    'Close must say it keeps the draft');
});

// ── §7 — Coding presets, migrated not reinvented ───────────────────────────
await test('§7: Coding mode offers the original Code presets', () => {
  const chat = presetsForConversation('gpt', 'chat', PRESET_SETS);
  const coding = presetsForConversation('gpt', 'coding', PRESET_SETS);
  assert.notDeepEqual(chat, coding, 'the two groups must differ for GPT');
  const labels = coding.map(p => p.label).join(' ');
  for (const needed of ['Engineer', 'Reviewer', 'Debugger', 'Architect', 'Refactor']) {
    assert.ok(labels.includes(needed), `the ${needed} preset must survive the folded Code page`);
  }
  /* The prompts are the ORIGINAL constants, not retyped from memory. */
  assert.equal(coding, OPENAI_CODE_PRESETS as never);
  assert.equal(modeChangesPresets('gpt', PRESET_SETS), true);
  /* A provider that never had a separate coding voice does not borrow one. */
  assert.equal(modeChangesPresets('kimi', PRESET_SETS), false);
});

await test('§7: App resolves presets from the conversation mode, not a page id', () => {
  const app = src('src/App.tsx');
  assert.match(app, /presetsForConversation\('gpt', gptChatSession\.mode, PRESET_SETS\)/);
  assert.doesNotMatch(app, /presets=\{OPENAI_SYSTEM_PRESETS as never\}/,
    'the static chat-only preset binding must be gone');
});

await test('§7: switching mode changes presets without touching the transcript', async () => {
  await __clearConversationsForTests();
  const c = createConversation('gpt-chat', 'openai', {
    title: 'code talk',
    messages: [{ role: 'user', content: 'refactor this', ts: 1 } as never],
  });
  setConversationMode(c.id, 'coding');
  assert.equal(conversationById(c.id)!.messages.length, 1, 'the transcript is untouched');
  assert.equal(conversationById(c.id)!.mode, 'coding');
  await flushConversations();
  await reload();
  assert.equal(conversationById(c.id)!.mode, 'coding', 'and durable');
});

// ── §21 — DeepSeek streaming claim matches the sender ──────────────────────
await test('§21: DeepSeek streaming is false because the sender asks for a settled body', () => {
  const senders = src('src/utils/senders.ts');
  const deepseek = senders.slice(senders.indexOf('makeDeepSeekSender'));
  assert.match(deepseek, /stream: false/, 'precondition: the production sender does not stream');
  const caps = resolveInteractCapabilities('deepseek', 'deepseek-flash');
  assert.equal(caps.streamingText.transportImplements, false);
  assert.equal(caps.streamingText.uiExposes, false);
  assert.equal(caps.streamingText.providerOffers, true, 'the provider does offer SSE');
});


// ── §3/§4/§5 — siblings live in navigation; creation is Chat-only ──────────
await test('§3: every conversation surface maps to its real provider', () => {
  assert.equal(providerForSurface('gpt-chat'), 'openai');
  assert.equal(providerForSurface('chat'), 'xai');
  assert.equal(providerForSurface('claude-chat'), 'anthropic');
  assert.equal(providerForSurface('alibaba-chat'), 'alibaba');
  assert.equal(providerForSurface('gpt-image'), null, 'a non-conversation page has no siblings');
  assert.equal(isConversationSurface('zai-chat'), true);
  assert.equal(isConversationSurface('gallery'), false);
});

await test('§3: the sidebar renders siblings, and the page body no longer does', () => {
  const sidebar = src('src/components/StudioSidebar.tsx');
  assert.match(sidebar, /<ConversationNavSiblings/, 'siblings belong in the navigation hierarchy');
  const rail = src('src/components/ConversationRail.tsx');
  assert.doesNotMatch(rail, /conv-rail-list/, 'the page-body pill row must be gone');
  assert.doesNotMatch(rail, /New chat</, 'and its duplicate creation button with it');
  assert.match(rail, /CodingContextPanel/, 'what belongs to the current conversation stays');
});

await test('§4/§5: a new conversation is always Chat, never inherited Coding', async () => {
  await __clearConversationsForTests();
  const coding = createConversation('gpt-chat', 'openai', { title: 'refactor', mode: 'coding' });
  assert.equal(conversationById(coding.id)!.mode, 'coding');
  /* The sibling beside it is Coding; the new one must still be Chat. */
  const fresh = createConversation('gpt-chat', 'openai', { title: 'New chat', mode: 'chat' });
  assert.equal(fresh.mode, 'chat');

  const nav = src('src/components/ConversationNavSiblings.tsx');
  assert.match(nav, /title: 'New chat', mode: 'chat'/, 'the nav affordance must pin Chat mode');
  assert.doesNotMatch(nav, /New code/, 'there is no second creation concept');
  /* §5 — the prospective sibling is always in the DOM so keyboard users reach it. */
  assert.match(nav, /nav-sibling-new/);
  assert.doesNotMatch(nav, /display: ?'none'/);
  const css = src('src/styles/32-v6651.css');
  assert.match(css, /\.nav-siblings:focus-within \.nav-sibling-new/, 'focus must reveal it, not only hover');
  assert.match(css, /@media \(hover: none\), \(pointer: coarse\)/, 'touch has no hover to reveal it');
  assert.match(css, /prefers-reduced-motion/, 'reduced motion gets it without animation');
});

await test('§6: selection is carried by more than opacity', () => {
  const css = src('src/styles/32-v6651.css');
  const noComments = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const active = noComments.slice(noComments.indexOf('.nav-sibling.active {'), noComments.indexOf('.nav-sibling.active .nav-sibling-title'));
  assert.match(active, /background:/);
  assert.match(active, /border-color:/);
  assert.match(active, /box-shadow:/);
  /* §2 — an interactive label must not sit at the dim token and read disabled.
     Checked against DECLARATIONS: the first version of this failed on the
     rule's own comment explaining why --text-dimmer was removed. */
  const decls = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const modeBtn = decls.slice(decls.indexOf('.conv-mode-btn {'), decls.indexOf('.conv-mode-btn:hover'));
  assert.match(modeBtn, /color: var\(--text\)/, 'inactive mode stays readable');
  assert.doesNotMatch(modeBtn, /--text-dimmer/);
  const on = decls.slice(decls.indexOf('.conv-mode-btn.on {'), decls.indexOf('.conv-mode-btn:focus-visible'));
  assert.match(on, /box-shadow:/);
  assert.match(on, /font-weight:/);
});

await test('§3: selecting a sibling switches the exact conversation', async () => {
  await __clearConversationsForTests();
  const a = createConversation('gpt-chat', 'openai', { title: 'A' });
  const b = createConversation('gpt-chat', 'openai', { title: 'B' });
  setActiveConversation('gpt-chat', a.id);
  assert.equal(activeConversationId('gpt-chat'), a.id);
  setActiveConversation('gpt-chat', b.id);
  assert.equal(activeConversationId('gpt-chat'), b.id);
  assert.equal(conversationsFor('gpt-chat').length, 2);
  await flushConversations();
  await reload();
  assert.equal(activeConversationId('gpt-chat'), b.id, 'the selection survives a reload');
});

// ── §8/§9 — source chips are the record, not a label ──────────────────────
await test('§8/§9: Project and Roundtable files share one chip language, keyed by id', () => {
  const hub = src('src/components/HubWorkspace.tsx');
  assert.match(hub, /className="src-chips" data-inventory="project-files"/);
  assert.match(hub, /data-file-id=\{f\.id\}/, 'the chip must carry the canonical file id');
  assert.match(hub, /aria-pressed=\{on\}/, 'and announce its selected state');
  const rt = src('src/components/HubCodeJobUI.tsx');
  assert.match(rt, /className="src-chips" data-inventory="roundtable-files"/);
  assert.match(rt, /data-roundtable-id=\{session\.id\}/, 'provenance stays Roundtable');
  assert.match(rt, /data-file-id=\{f\.id\}/);
  /* One chip language, defined once. */
  const css = src('src/styles/32-v6651.css');
  assert.match(css, /\.src-chip\.on \{/);
});

// ── §12/§13/§14 — cost, evidence and budget before a paid call ────────────
await test('§12: the estimate counts the body and evidence, not just the title', () => {
  const evidence: DiagnosisEvidence = {
    projectFiles: [], roundtableFiles: [], attachmentsSent: [], attachmentsLocalOnly: [],
    repoRootId: 'self',
  };
  const short = estimateTicket({
    provider: 'xai', model: 'grok-4.6', title: 'Bug', description: '',
    evidence, policy: DEFAULT_DIAGNOSIS_POLICY, rate: [3, 15],
  });
  const long = estimateTicket({
    provider: 'xai', model: 'grok-4.6', title: 'Bug', description: 'x'.repeat(4000),
    evidence, policy: DEFAULT_DIAGNOSIS_POLICY, rate: [3, 15],
  });
  assert.ok(long.inputTokens > short.inputTokens, 'the body must move the estimate');
  const withRepo = estimateTicket({
    provider: 'xai', model: 'grok-4.6', title: 'Bug', description: '',
    evidence, policy: DEFAULT_DIAGNOSIS_POLICY, rate: [3, 15], evidenceChars: 20000,
  });
  assert.ok(withRepo.inputTokens > short.inputTokens, 'selected evidence must move it too');
  assert.equal(short.basis, 'heuristic', 'and the basis is labelled, never implied');
  assert.match(short.line, /estimated/, 'the line says it is an estimate');
});

await test('§12: the estimate follows the model, attachments and repo selection', () => {
  const base = {
    title: 'T', description: 'D', policy: DEFAULT_DIAGNOSIS_POLICY,
    evidence: { projectFiles: ['a.md'], roundtableFiles: [], attachmentsSent: [], attachmentsLocalOnly: [] } as DiagnosisEvidence,
  };
  const cheap = estimateTicket({ ...base, provider: 'x', model: 'cheap', rate: [1, 2] });
  const dear = estimateTicket({ ...base, provider: 'x', model: 'dear', rate: [30, 60] });
  assert.ok((dear.baseUsd ?? 0) > (cheap.baseUsd ?? 0), 'price follows the model');

  const unknown = estimateTicket({ ...base, provider: 'x', model: 'mystery', rate: null });
  assert.equal(unknown.baseUsd, null);
  assert.match(unknown.line, /cost unknown/, 'an unpriced model says so rather than showing $0.00');

  const withImage = estimateTicket({
    ...base, provider: 'x', model: 'v', rate: [1, 2],
    evidence: { ...base.evidence, attachmentsSent: [{ name: 'shot.png', bytes: 900, isImage: true }] },
  });
  assert.equal(withImage.imagesIncluded, 1);
  assert.ok(withImage.inputTokens > cheap.inputTokens, 'an image is not free');
  assert.match(withImage.line, /1 image included/);

  const localOnly = estimateTicket({
    ...base, provider: 'x', model: 'v', rate: [1, 2],
    evidence: { ...base.evidence, attachmentsLocalOnly: [{ name: 'private.txt', bytes: 12 }] },
  });
  assert.equal(localOnly.localOnlyAttachments, 1);
  assert.match(localOnly.line, /1 kept local/, 'what stays local must be visible too');
  assert.match(cheap.line, /repo evidence off/);
  assert.match(estimateTicket({ ...base, provider: 'x', model: 'v', rate: [1, 2],
    evidence: { ...base.evidence, repoRootId: 'self' } }).line, /repo evidence on/);
});

await test('§13: the diagnosis policy is its own budget, not inherited chat tool state', () => {
  assert.equal(DEFAULT_DIAGNOSIS_POLICY.memory, false, 'memory off by default');
  assert.equal(DEFAULT_DIAGNOSIS_POLICY.codeInterpreter, false, 'code interpreter off by default');
  assert.equal(DEFAULT_DIAGNOSIS_POLICY.webSearch, false);
  assert.ok(DEFAULT_DIAGNOSIS_POLICY.maxToolRounds <= 3, 'a low round ceiling stops wandering');
  assert.ok(DEFAULT_DIAGNOSIS_POLICY.spendCeilingUsd > 0 && DEFAULT_DIAGNOSIS_POLICY.spendCeilingUsd <= 0.25);
  /* The ceiling is configurable, not a constant baked into a call site. */
  const raised = estimateTicket({
    provider: 'x', model: 'm', title: 'T', description: 'D', rate: [1, 2],
    evidence: { projectFiles: ['a'], roundtableFiles: [], attachmentsSent: [], attachmentsLocalOnly: [] },
    policy: { ...DEFAULT_DIAGNOSIS_POLICY, spendCeilingUsd: 0.5 },
  });
  assert.equal(raised.ceilingUsd, 0.5);
  assert.match(raised.line, /max \$0\.50/);
});

await test('§14: with no evidence selected, it refuses to spend and says what is missing', () => {
  const nothing = estimateTicket({
    provider: 'x', model: 'm', title: 'Something broke', description: 'it just does', rate: [1, 2],
    evidence: { projectFiles: [], roundtableFiles: [], attachmentsSent: [], attachmentsLocalOnly: [] },
    policy: DEFAULT_DIAGNOSIS_POLICY,
  });
  assert.ok(nothing.blocked, 'a diagnosis with nothing to read must stop before spending');
  assert.match(nothing.blocked!, /nothing for the diagnosis to read/);
  assert.match(nothing.blocked!, /spend money on a guess/);

  const withEvidence = estimateTicket({
    provider: 'x', model: 'm', title: 'Something broke', description: 'it just does', rate: [1, 2],
    evidence: { projectFiles: [], roundtableFiles: [], attachmentsSent: [], attachmentsLocalOnly: [], repoRootId: 'self' },
    policy: DEFAULT_DIAGNOSIS_POLICY,
  });
  assert.equal(withEvidence.blocked, undefined);
});

await test('§13: a cheaper model is RECOMMENDED, never silently substituted', () => {
  const suggestion = cheaperDiagnosisSuggestion(
    { provider: 'openai', model: 'expensive', inputPerM: 30 },
    [{ provider: 'openai', model: 'mini', inputPerM: 3 }, { provider: 'x', model: 'other', inputPerM: 40 }],
  );
  assert.equal(suggestion?.model, 'mini');
  assert.match(suggestion!.saving, /cheaper/);
  assert.equal(cheaperDiagnosisSuggestion({ provider: 'x', model: 'm', inputPerM: 1 }, [{ provider: 'x', model: 'n', inputPerM: 9 }]), null,
    'nothing cheaper means no suggestion, not a worse one');
  /* The sheet renders the estimate; it never rewrites the chosen model. */
  const sheet = src('src/components/TicketIntake.tsx');
  assert.match(sheet, /data-estimate/);
  assert.doesNotMatch(sheet, /setRoute\(\{[^}]*model: *['"]/, 'the preview must not reassign the model');
});

await test('§12: opening the preview calls no provider', () => {
  const estimator = src('src/utils/ticketEstimate.ts');
  assert.doesNotMatch(estimator, /fetch\(|XMLHttpRequest|axios/, 'an estimate that costs money is not an estimate');
  assert.match(estimateTokens('abcd').basis, /heuristic/);
  assert.equal(estimateTokens('').tokens >= 1, true);
});

console.log(`v6.6.5.1 contracts: ${passed} passed, ${failed} failed. $0 — no provider or network call.`);
process.exit(failed ? 1 : 0);
