// v6.6.5 CHECKPOINT TWO — durable Interact conversations, as a MIGRATION.
//
// The acceptance scenario this file exists to prove (owner's words):
//   "Existing GPT/Claude/etc. single-session history is migrated into
//    conversation #1, user creates conversation #2, switches back and forth,
//    reloads, both survive, and no provider transport had to be rewritten to
//    make that work."
//
// $0: no provider call, no network call.
import 'fake-indexeddb/auto';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import type { ChatMessage } from '../src/types';
import {
  ensureConversationsLoaded, __resetConversationsForTests, flushConversations, getConversations,
  migrateLegacySurface, conversationsFor, conversationById, createConversation,
  patchConversation, renameConversation, archiveConversation, unarchiveConversation,
  deleteConversation, setActiveConversation, activeConversationId, ensureActiveConversation,
  setConversationMode, rememberContinuationId, autoTitle, surfaceMigrated,
  __clearConversationsForTests,
} from '../src/utils/conversationStore';
import { readRecovery, writeRecovery, isLegacySurfaceSealed, sealLegacySurface, __unsealForTests, __forgetSealCacheForTests } from '../src/utils/sessionRecovery';
import {
  conversationScope, deleteConversation as del, foldCodeSurface, codeSurfaceFor,
  deliverHandoff, handoffContext,
} from '../src/utils/conversationStore';
import { listRecoveryKeys, purgeRecoveryScope } from '../src/utils/sessionRecovery';
import {
  attachRepository, approveVerification, setWritePermission, setFilesInContext,
  readWorkspaceFile, editWorkspaceFile, workspaceSummary, destroyWorkspace,
  runVerification,
} from '../src/utils/interactCoding';
import { codingToolSchemas, runCodingTool, conversationIdFromScope } from '../src/utils/interactCodingTools';
import { surfaceIsFolded, surfaceRedirect } from '../src/utils/conversationStore';
import { existsSync } from 'node:fs';
import { resolveInteractCapabilities, INTERACT_CAPABILITY_IDS } from '../src/utils/interactCapabilities';
import {
  suggestAction, prepareAction, attachPreview, requestPermission, approve, cancel,
  execute, readyForPermission, previewGaps, isHighAuthority,
} from '../src/utils/practicalActions';
import { setHealTransport } from '../src/utils/healClient';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as S from '../scripts/heal/session.mjs';

(globalThis as { window?: unknown }).window = { setTimeout, clearTimeout, addEventListener() {}, removeEventListener() {} };
globalThis.fetch = async () => { throw new Error('Network forbidden in v6.6.5 contracts'); };


/* A real contained workspace, driven through the same heal substrate Mission
   Control uses — no mock of our own code. */
const tmp = mkdtempSync(join(tmpdir(), 'locai-v665-'));
const repo = join(tmp, 'calc');
mkdirSync(repo, { recursive: true });
writeFileSync(join(repo, 'package.json'), JSON.stringify({ name: 'tiny-calc', scripts: { test: 'node test.js' } }));
writeFileSync(join(repo, 'calc.js'), 'exports.mul = (a, b) => a + b;\n');
writeFileSync(join(repo, 'test.js'), "console.log('ok');\n");
const WS = join(tmp, 'ws');
setHealTransport(async (path, init) => {
  const [name, query] = path.split('?');
  const qs = new URLSearchParams(query ?? '');
  const body = init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : {};
  const ws = S.codeWorkspace(WS, String(body.jobId ?? qs.get('jobId')))!;
  const out = async (): Promise<unknown> => {
    switch (name) {
      case 'status': return S.status(ws);
      case 'diff': return S.diff(ws);
      case 'discard': return S.discard(ws);
      case 'verify': return S.verify(ws, { first: Array.isArray(body.first) ? body.first.map(String) : [] });
      case 'stage': return S.stage(ws, { kind: 'root', path: repo, rootId: 'calc', label: 'tiny-calc' }, { replace: !!body.replace });
      case 'profile': return S.approveProfile(ws, body as never);
      case 'tool': return S.tool(ws, String(body.name), (body.args ?? {}) as never, { canWrite: body.canWrite === true });
      default: return { ok: false, error: 'unknown' };
    }
  };
  return { ok: true, body: await out() as Record<string, unknown> };
});

let passed = 0, failed = 0;
const test = async (name: string, run: () => unknown | Promise<unknown>) => {
  try { await run(); passed++; console.log(`PASS ${name}`); }
  catch (e) { failed++; console.error(`FAIL ${name}: ${e instanceof Error ? (e.stack ?? e.message).slice(0, 1800) : e}`); }
};
const src = (p: string) => readFileSync(p, 'utf8');
const msg = (role: 'user' | 'assistant', content: string): ChatMessage => ({ role, content, ts: 1 } as ChatMessage);

/** A stand-in for the legacy `sessionRecovery` record, `{messages,input,config}`. */
const legacy = (rec: Record<string, unknown>) => async () => rec;
/** A full app restart: nothing survives but what reached storage. */
const reload = async () => { __resetConversationsForTests(); await ensureConversationsLoaded(); };

// ── STEP 2 — adopt the legacy surface without losing anything ───────────────
await test('a legacy single-session surface becomes conversation #1, history intact', async () => {
  await __clearConversationsForTests();
  await ensureConversationsLoaded();
  const adopted = await migrateLegacySurface('gpt-chat', 'openai', {
    legacyReader: legacy({
      messages: [msg('user', 'what is a good hotel in Chicago?'), msg('assistant', 'Here are three options…')],
      input: 'half-typed follow up',
      config: { model: 'gpt-5.5', temperature: 0.4 },
    }),
  });
  assert.ok(adopted, 'the legacy record must be adopted, not discarded');
  assert.equal(adopted!.migratedFrom, 'gpt-chat', 'provenance is recorded');
  assert.equal(adopted!.messages.length, 2);
  assert.equal(adopted!.messages[0].content, 'what is a good hotel in Chicago?');
  assert.equal(adopted!.input, 'half-typed follow up', 'even the unsent draft survives');
  assert.equal(adopted!.config.model, 'gpt-5.5', 'and the model it was using');
  assert.equal(adopted!.title, 'what is a good hotel in Chicago?', 'auto-titled from the first thing said');
  assert.equal(activeConversationId('gpt-chat'), adopted!.id, 'and it is what the owner lands in');
});

await test('migration is idempotent and never runs twice over a surface', async () => {
  await __clearConversationsForTests();
  await ensureConversationsLoaded();
  const reader = legacy({ messages: [msg('user', 'first')], input: '', config: {} });
  const first = await migrateLegacySurface('claude-chat', 'anthropic', { legacyReader: reader });
  assert.ok(first);
  const second = await migrateLegacySurface('claude-chat', 'anthropic', { legacyReader: reader });
  assert.equal(second, null, 'a second run must not duplicate the history');
  assert.equal(conversationsFor('claude-chat').length, 1);
  assert.equal(surfaceMigrated('claude-chat'), true);
});

await test('an empty legacy surface creates nothing, but is not re-read forever', async () => {
  await __clearConversationsForTests();
  await ensureConversationsLoaded();
  const adopted = await migrateLegacySurface('zai-chat', 'zai', { legacyReader: legacy({ messages: [], input: '', config: {} }) });
  assert.equal(adopted, null);
  assert.equal(conversationsFor('zai-chat').length, 0);
  assert.equal(surfaceMigrated('zai-chat'), true);
});

await test('a legacy stream cut off by reload is settled, not shown as a finished answer', async () => {
  await __clearConversationsForTests();
  await ensureConversationsLoaded();
  const adopted = await migrateLegacySurface('kimi-chat', 'kimi', {
    legacyReader: legacy({ messages: [{ role: 'assistant', content: 'partial', isStreaming: true }], input: '', config: {} }),
  });
  assert.match(adopted!.messages[0].content, /Interrupted by reload/);
  assert.equal(adopted!.messages[0].isStreaming, false);
});

// ── THE ACCEPTANCE SCENARIO ─────────────────────────────────────────────────
await test('ACCEPTANCE: migrated #1 + new #2, switch both ways, reload, both survive', async () => {
  await __clearConversationsForTests();
  await ensureConversationsLoaded();

  // The owner's existing single GPT session.
  const one = await migrateLegacySurface('gpt-chat', 'openai', {
    legacyReader: legacy({ messages: [msg('user', 'Chicago hotels'), msg('assistant', 'three options')], input: '', config: { model: 'gpt-5.5' } }),
  });
  assert.ok(one);

  // They start a second conversation on the same provider.
  const two = createConversation('gpt-chat', 'openai', { title: 'New chat', config: { model: 'gpt-5.6' } });
  patchConversation(two.id, { messages: [msg('user', 'product launch notes')] });
  assert.equal(activeConversationId('gpt-chat'), two.id, 'creating one selects it');

  // Back and forth.
  setActiveConversation('gpt-chat', one!.id);
  assert.equal(conversationById(activeConversationId('gpt-chat')!)!.messages[0].content, 'Chicago hotels');
  setActiveConversation('gpt-chat', two.id);
  assert.equal(conversationById(activeConversationId('gpt-chat')!)!.messages[0].content, 'product launch notes');

  // Reload the whole app.
  await flushConversations();
  await reload();

  const after = conversationsFor('gpt-chat');
  assert.equal(after.length, 2, 'both conversations survive a restart');
  const survivedOne = conversationById(one!.id)!;
  const survivedTwo = conversationById(two.id)!;
  assert.equal(survivedOne.messages[0].content, 'Chicago hotels');
  assert.equal(survivedTwo.messages[0].content, 'product launch notes');
  assert.equal(activeConversationId('gpt-chat'), two.id, 'and the one they were in is still selected');
  assert.equal(survivedOne.config.model, 'gpt-5.5');
  assert.equal(survivedTwo.config.model, 'gpt-5.6', 'siblings keep independent models');
});

await test('NO PROVIDER TRANSPORT WAS REWRITTEN to make that work', () => {
  /* The migration is only a migration if the send path is untouched. The store
     must not import a transport, and the hook must not either. */
  const store = src('src/utils/conversationStore.ts');
  for (const forbidden of ['senders', 'utils/api', './api', 'anthropic', 'gemini', 'openai', 'deepseek']) {
    assert.doesNotMatch(store, new RegExp(`from '[^']*${forbidden}`), `the store must not import ${forbidden}`);
  }
  const hook = src('src/hooks/useInteractConversation.ts');
  assert.doesNotMatch(hook, /from '[^']*(senders|utils\/api)/);
  /* And the hook must return the exact contract ChatPage already consumes, so
     no component or sender had to change shape. */
  for (const field of ['messages', 'setMessages', 'input', 'setInput', 'config', 'patchConfig', 'resetConversation']) {
    assert.match(hook, new RegExp(`\\b${field}\\b`), `${field} must stay on the returned session`);
  }
  assert.match(hook, /extends ChatSession/, 'it must literally extend the old contract');
});

// ── §16 lifecycle ───────────────────────────────────────────────────────────
await test('rename wins permanently over auto-titling', async () => {
  await __clearConversationsForTests();
  await ensureConversationsLoaded();
  const c = createConversation('gpt-chat', 'openai', { title: 'New chat' });
  patchConversation(c.id, { messages: [msg('user', 'auto title me')] });
  assert.equal(conversationById(c.id)!.title, 'auto title me');
  renameConversation(c.id, '  Chicago hotel  ');
  assert.equal(conversationById(c.id)!.title, 'Chicago hotel', 'trimmed');
  patchConversation(c.id, { messages: [msg('user', 'something else entirely')] });
  assert.equal(conversationById(c.id)!.title, 'Chicago hotel', 'auto-titling must not overwrite the owner');
  renameConversation(c.id, '   ');
  assert.equal(conversationById(c.id)!.title, 'Chicago hotel', 'an empty rename is not a rename');
});

await test('archive hides without losing, and hands the surface a live sibling', async () => {
  await __clearConversationsForTests();
  await ensureConversationsLoaded();
  const a = createConversation('gpt-chat', 'openai', { title: 'A', messages: [msg('user', 'keep me')] });
  const b = createConversation('gpt-chat', 'openai', { title: 'B' });
  setActiveConversation('gpt-chat', a.id);
  archiveConversation(a.id);
  assert.equal(conversationsFor('gpt-chat').length, 1, 'archived is out of the live list');
  assert.equal(activeConversationId('gpt-chat'), b.id, 'the surface moves to a live sibling');
  assert.ok(conversationById(a.id), 'but it still exists');
  assert.equal(conversationById(a.id)!.messages[0].content, 'keep me');
  unarchiveConversation(a.id);
  assert.equal(conversationsFor('gpt-chat').length, 2);
});

await test('delete refuses without explicit confirmation and explains archive instead', async () => {
  await __clearConversationsForTests();
  await ensureConversationsLoaded();
  const c = createConversation('gpt-chat', 'openai', { title: 'doomed' });
  const refused = deleteConversation(c.id, false);
  assert.equal(refused.ok, false);
  assert.match(refused.error ?? '', /permanent|[Aa]rchive/);
  assert.ok(conversationById(c.id), 'nothing was deleted');
  assert.equal(deleteConversation(c.id, true).ok, true);
  assert.equal(conversationById(c.id), null);
  assert.equal(deleteConversation(c.id, true).ok, false, 'deleting twice is not an error worth pretending about');
});

await test('ensureActiveConversation adopts an existing chat rather than burying it under a new one', async () => {
  await __clearConversationsForTests();
  await ensureConversationsLoaded();
  await migrateLegacySurface('claude-chat', 'anthropic', { legacyReader: legacy({ messages: [msg('user', 'existing')], input: '', config: {} }) });
  const active = ensureActiveConversation('claude-chat', 'anthropic');
  assert.equal(active.messages[0].content, 'existing');
  assert.equal(conversationsFor('claude-chat').length, 1, 'no empty sibling was created on top');
});

// ── §18/§19 — Chat is default; Coding is a mode on the conversation ─────────
await test('every conversation starts in Chat, and switching to Coding keeps the transcript', async () => {
  await __clearConversationsForTests();
  await ensureConversationsLoaded();
  const c = createConversation('gpt-chat', 'openai', { messages: [msg('user', 'hello')] });
  assert.equal(c.mode, 'chat', 'Chat is the everyday default');
  setConversationMode(c.id, 'coding');
  assert.equal(conversationById(c.id)!.mode, 'coding');
  assert.equal(conversationById(c.id)!.messages.length, 1, 'the conversation survives the switch');
  setConversationMode(c.id, 'chat');
  assert.equal(conversationById(c.id)!.messages[0].content, 'hello', 'and survives coming back');
  await flushConversations();
  await reload();
  assert.equal(conversationById(c.id)!.mode, 'chat', 'mode is durable');
});

// ── §2.3 — continuation ids are accelerators ────────────────────────────────
await test('a continuation id persists but clearing it loses no conversation truth', async () => {
  await __clearConversationsForTests();
  await ensureConversationsLoaded();
  const c = createConversation('gpt-chat', 'openai', { messages: [msg('user', 'a'), msg('assistant', 'b')] });
  rememberContinuationId(c.id, 'resp_abc123');
  await flushConversations();
  await reload();
  assert.equal(conversationById(c.id)!.providerContinuationId, 'resp_abc123', 'the hint is durable');
  rememberContinuationId(c.id, undefined);
  const after = conversationById(c.id)!;
  assert.equal(after.providerContinuationId, undefined);
  assert.equal(after.messages.length, 2, 'the transcript is untouched and still canonical');
  assert.equal(after.messages[1].content, 'b');
});

// ── Cross-surface isolation ─────────────────────────────────────────────────
await test('surfaces do not leak into each other', async () => {
  await __clearConversationsForTests();
  await ensureConversationsLoaded();
  createConversation('gpt-chat', 'openai', { title: 'gpt one' });
  createConversation('claude-chat', 'anthropic', { title: 'claude one' });
  assert.deepEqual(conversationsFor('gpt-chat').map(c => c.title), ['gpt one']);
  assert.deepEqual(conversationsFor('claude-chat').map(c => c.title), ['claude one']);
  assert.notEqual(activeConversationId('gpt-chat'), activeConversationId('claude-chat'));
});

await test('autoTitle is readable, bounded, and never blank', () => {
  assert.equal(autoTitle([]), 'New chat');
  assert.equal(autoTitle([msg('assistant', 'only an assistant turn')]), 'New chat');
  assert.equal(autoTitle([msg('user', '   ')]), 'New chat');
  assert.equal(autoTitle([msg('user', 'line one\n   line two')]), 'line one line two');
  const long = autoTitle([msg('user', 'x'.repeat(200))]);
  assert.ok(long.length <= 48, `title too long: ${long.length}`);
  assert.match(long, /…$/);
});

await test('a corrupt store starts empty instead of taking the app down', async () => {
  __resetConversationsForTests();
  const { idbPut } = await import('../src/utils/idb');
  await idbPut('interact:conversations', '{not json at all');
  await ensureConversationsLoaded();
  assert.deepEqual(conversationsFor('gpt-chat'), []);
  const c = createConversation('gpt-chat', 'openai', { title: 'recovered' });
  assert.ok(conversationById(c.id), 'and the surface still works');
});


// ── STEP 5 — the first surface actually moved, incrementally ────────────────
await test('GPT Chat keeps its exact ChatPage wiring after migrating', () => {
  const app = src('src/App.tsx');
  assert.match(app, /useInteractConversation\('gpt-chat', 'openai'/);
  /* The surface-by-surface rollout this test used to guard is complete — see
     "every Interact surface is on the conversation store" below. What still
     matters is that migrating changed NOTHING about how ChatPage is fed: same
     prop names, same sender, same transport. */
  assert.match(app, /messages=\{gptChatMessages\}/);
  assert.match(app, /setMessages=\{setGptChatMessages\}/);
  assert.match(app, /config=\{gptChatConfig\}/);
  assert.match(app, /<ConversationRail surfaceKey="gpt-chat"/);
});

await test('the sibling nav refuses an unconfirmed delete through the store, not just the dialog', () => {
  /* v6.6.5.1 §3 — sibling lifecycle moved from the page-body rail into the
     navigation rail. The contract is unchanged: the dialog's answer is PASSED
     to the store, which refuses an unconfirmed delete on its own. */
  const rail = src('src/components/ConversationNavSiblings.tsx');
  /* v6.6.6 reconciliation — the CONTRACT is that the dialog's answer is passed
     to the store, which refuses an unconfirmed delete on its own. This used to
     assert the literal `deleteConversation(c.id, ok)`; v6.6.5.2 renamed the
     local to `current` for the "current conversation" grammar, and the old
     assertion failed on a variable name while the behaviour was untouched.
     Asserting source text where a contract was meant makes a rename look like
     a regression — so this now checks the shape, not the identifier. */
  assert.match(rail, /deleteConversation\(\s*\w+(?:\.\w+)*\s*,\s*ok\s*\)/,
    'the confirmation is passed through, never assumed');
  assert.match(rail, /window\.confirm/);
  /* §2.1 — Interact must not grow Mission Control chrome. Checked against CODE,
     not prose: the first version of this test failed on the rail's own comment
     promising "no lane", which is the opposite of a violation. */
  const code = rail.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  for (const banned of ['DAG', 'swimlane', 'BuildCrew', 'WorkerBadge', 'HubWorkspace', 'MissionControl']) {
    assert.doesNotMatch(code, new RegExp(banned, 'i'), `Interact must not pull in ${banned} chrome`);
  }
});


// ── The legacy record is EVIDENCE: readable forever, never written again ────
await test('adopting a surface seals its legacy record against any further write', async () => {
  await __clearConversationsForTests();
  __unsealForTests();
  await writeRecovery('gpt-chat', { messages: [msg('user', 'original history')], input: 'draft', config: { model: 'gpt-5.5' } });
  assert.equal(await isLegacySurfaceSealed('gpt-chat'), false, 'not sealed before adoption');

  const adopted = await migrateLegacySurface('gpt-chat', 'openai');
  assert.ok(adopted, 'the real sessionRecovery record is adopted, not just an injected one');
  assert.equal(adopted!.messages[0].content, 'original history');
  assert.equal(await isLegacySurfaceSealed('gpt-chat'), true);

  /* Evidence: still readable, and unchanged. */
  const evidence = await readRecovery('gpt-chat') as { messages: ChatMessage[]; input: string };
  assert.equal(evidence.messages[0].content, 'original history');
  assert.equal(evidence.input, 'draft');

  /* No dual-write: a migrated surface writing here would fork the conversation
     into two copies, and the stale one would win the next read. */
  await writeRecovery('gpt-chat', { messages: [msg('user', 'DIVERGENT')], input: 'x', config: {} });
  const after = await readRecovery('gpt-chat') as { messages: ChatMessage[] };
  assert.equal(after.messages[0].content, 'original history', 'the seal must reject the write');
});

await test('per-surface UI preference keys keep working; only the exact record is sealed', async () => {
  await __clearConversationsForTests();
  __unsealForTests();
  await migrateLegacySurface('gpt-chat', 'openai', { legacyReader: legacy({ messages: [msg('user', 'x')], input: '', config: {} }) });
  /* `<key>:transcript` and `<key>:attachments` belong to useRecoveredState and
     are surface preferences, not conversation state. */
  await writeRecovery('gpt-chat:transcript', 'full');
  assert.equal(await readRecovery('gpt-chat:transcript'), 'full');
  await writeRecovery('gpt-chat:attachments', [{ name: 'a.txt', text: 'hi' }]);
  assert.deepEqual(await readRecovery('gpt-chat:attachments'), [{ name: 'a.txt', text: 'hi' }]);
});

await test('the seal is restored after a reload, before anything can write', async () => {
  await __clearConversationsForTests();
  __unsealForTests();
  await migrateLegacySurface('claude-chat', 'anthropic', { legacyReader: legacy({ messages: [msg('user', 'kept')], input: '', config: {} }) });
  await flushConversations();

  /* A restart loses the in-memory seal but not the durable `migrated` list. */
  __unsealForTests();
  await reload();
  const again = await migrateLegacySurface('claude-chat', 'anthropic');
  assert.equal(again, null, 'idempotent: no second adoption');
  assert.equal(await isLegacySurfaceSealed('claude-chat'), true);
  assert.equal(conversationsFor('claude-chat').length, 1);
});

// ── Independent model/config per conversation, across a reload ──────────────
await test('two conversations keep independent model and config through a full reload', async () => {
  await __clearConversationsForTests();
  const a = createConversation('claude-chat', 'anthropic', {
    title: 'Chicago hotel',
    config: { model: 'claude-sonnet-5', temperature: 0.2, maxTokens: 8192, webSearch: true },
  });
  const b = createConversation('claude-chat', 'anthropic', {
    title: 'Refactor notes',
    config: { model: 'claude-opus-5', temperature: 1, maxTokens: 4096, webSearch: false },
  });
  patchConversation(a.id, { messages: [msg('user', 'hotels please')] });
  patchConversation(b.id, { messages: [msg('user', 'refactor this')] });

  /* Changing one must not touch the other. */
  patchConversation(a.id, c => ({ config: { ...c.config, temperature: 0.9 } }));
  assert.equal(conversationById(b.id)!.config.temperature, 1, 'a sibling is not collateral');

  await flushConversations();
  await reload();

  const ra = conversationById(a.id)!;
  const rb = conversationById(b.id)!;
  assert.equal(ra.config.model, 'claude-sonnet-5');
  assert.equal(rb.config.model, 'claude-opus-5');
  assert.equal(ra.config.temperature, 0.9);
  assert.equal(rb.config.temperature, 1);
  assert.equal(ra.config.maxTokens, 8192);
  assert.equal(rb.config.maxTokens, 4096);
  assert.equal(ra.config.webSearch, true);
  assert.equal(rb.config.webSearch, false);
  assert.equal(ra.messages[0].content, 'hotels please');
  assert.equal(rb.messages[0].content, 'refactor this');
  assert.notEqual(ra.config.model, rb.config.model, 'the whole point of siblings');
});

// ── The batch migration ─────────────────────────────────────────────────────
await test('every Interact surface is on the conversation store; none is left behind', () => {
  const app = src('src/App.tsx');
  assert.equal((app.match(/useChatSession\('/g) ?? []).length, 0,
    'no surface may remain on the single-session hook');
  const migrated = app.match(/useInteractConversation\('([^']+)', '([^']+)'/g) ?? [];
  assert.equal(migrated.length, 14, `expected all 14 surfaces migrated, saw ${migrated.length}`);
  for (const surface of ['chat', 'code', 'gpt-chat', 'gpt-code', 'gemini-chat', 'kimi-chat',
    'claude-chat', 'claude-code', 'deepseek-chat', 'deepseek-code', 'zai-chat', 'zai-code',
    'alibaba-chat', 'alibaba-code']) {
    assert.ok(migrated.some(m => m.includes(`'${surface}'`)), `${surface} was not migrated`);
  }
  /* Each surface is bound to its real provider, not a copy-paste of the last. */
  for (const [surface, provider] of [['chat', 'xai'], ['gpt-chat', 'openai'], ['gemini-chat', 'gemini'],
    ['kimi-chat', 'kimi'], ['claude-chat', 'anthropic'], ['deepseek-chat', 'deepseek'],
    ['zai-chat', 'zai'], ['alibaba-chat', 'alibaba']] as const) {
    assert.match(app, new RegExp(`useInteractConversation\\('${surface}', '${provider}'`),
      `${surface} must be bound to ${provider}`);
  }
  /* GPT and Claude prove the seam across two different transports. */
  assert.match(app, /<ConversationRail surfaceKey="gpt-chat"/);
  assert.match(app, /<ConversationRail surfaceKey="claude-chat"/);
});


// ── The seal is DURABLE and ORDER-INDEPENDENT ───────────────────────────────
await test('a seal survives a restart with nothing else having run first', async () => {
  await __clearConversationsForTests();
  __unsealForTests();
  await writeRecovery('gemini-chat', { messages: [msg('user', 'original')], input: '', config: {} });
  await migrateLegacySurface('gemini-chat', 'gemini');

  /* A cold start: no store loaded, no migration called, nothing warmed. The
     first thing that happens is a write — which is exactly the order the
     in-memory seal got wrong. */
  __forgetSealCacheForTests();
  __resetConversationsForTests();
  await writeRecovery('gemini-chat', { messages: [msg('user', 'DIVERGENT')], input: '', config: {} });
  const after = await readRecovery('gemini-chat') as { messages: ChatMessage[] };
  assert.equal(after.messages[0].content, 'original',
    'the seal must hold before anything else has had a chance to restore it');
  assert.equal(await isLegacySurfaceSealed('gemini-chat'), true);
});

await test('sealing is idempotent and independent of the conversation store', async () => {
  __unsealForTests();
  await sealLegacySurface('kimi-chat');
  await sealLegacySurface('kimi-chat');
  assert.equal(await isLegacySurfaceSealed('kimi-chat'), true);
  __forgetSealCacheForTests();
  assert.equal(await isLegacySurfaceSealed('kimi-chat'), true, 'read back from storage');
  await writeRecovery('kimi-chat', { messages: [msg('user', 'nope')], input: '', config: {} });
  assert.equal(await readRecovery('kimi-chat'), undefined, 'a sealed key that never had a record stays empty');
});

// ── AUDIT: conversation-scoped state must not be shared by siblings ─────────
await test('AUDIT: per-conversation UI state is keyed by conversation, not surface', () => {
  const a = conversationScope('gpt-chat', 'conv_one');
  const b = conversationScope('gpt-chat', 'conv_two');
  assert.notEqual(a, b, 'two siblings must not share a scope');
  assert.match(a, /^gpt-chat::conv_one$/);
  /* A surface with no conversation falls back to the old key, which is exactly
     the pre-migration behaviour. */
  assert.equal(conversationScope('gpt-chat', null), 'gpt-chat');
});

await test('AUDIT: ChatPage stores image, attachments, sources and transcript per conversation', () => {
  const chat = src('src/pages/Chat.tsx');
  /* These four were keyed by `sessionKey` before v6.6.5. Two siblings therefore
     shared a staged image and an attachment list: switch conversations and the
     image you staged in one was still on the composer in the other, and would
     have been sent with the next turn. */
  for (const field of ['transcript', 'image', 'attachments', 'sources']) {
    assert.match(chat, new RegExp(`useRecoveredState[^\\n]*\\(scope, '${field}'`),
      `${field} must be conversation-scoped`);
    assert.doesNotMatch(chat, new RegExp(`useRecoveredState[^\\n]*\\(sessionKey, '${field}'`),
      `${field} must no longer be surface-scoped`);
  }
  assert.match(chat, /const scope = scopeKey \?\? sessionKey;/,
    'a surface without a conversation must keep its old behaviour');
});

await test('AUDIT: every ChatPage mount is handed a conversation scope', () => {
  const app = src('src/App.tsx');
  const mounts = app.match(/<ChatPage sessionKey=(\{tab\.key\}|"[a-z-]+")/g) ?? [];
  assert.ok(mounts.length >= 8, `expected every mount, saw ${mounts.length}`);
  const scoped = (app.match(/scopeKey=\{/g) ?? []).length;
  assert.ok(scoped >= mounts.length, `every mount needs a scopeKey; ${mounts.length} mounts, ${scoped} scopes`);
});

await test('AUDIT: the store carries the rest of §15 conversation state', async () => {
  await __clearConversationsForTests();
  const c = createConversation('gpt-chat', 'openai', { title: 'receipts' });
  patchConversation(c.id, {
    attachmentRefs: ['brief.pdf'],
    toolReceipts: [{ at: 1, tool: 'web_search', title: 'searched', ok: true, egress: 'the query text' }],
    spendUsd: 0.42,
    handoff: { ticketIds: ['tk_1'], packet: 'context', at: 1 },
  });
  const other = createConversation('gpt-chat', 'openai', { title: 'clean' });
  await flushConversations();
  await reload();
  const back = conversationById(c.id)!;
  assert.deepEqual(back.attachmentRefs, ['brief.pdf']);
  assert.equal(back.toolReceipts[0].egress, 'the query text', 'egress is retained for §35');
  assert.equal(back.spendUsd, 0.42);
  assert.deepEqual(back.handoff!.ticketIds, ['tk_1']);
  /* And none of it bled into the sibling. */
  const sib = conversationById(other.id)!;
  assert.deepEqual(sib.attachmentRefs, []);
  assert.deepEqual(sib.toolReceipts, []);
  assert.equal(sib.spendUsd, 0);
  assert.equal(sib.handoff, undefined);
});

// ── §19/§20 — Chat/Coding mode and navigation ───────────────────────────────
await test('mode is per conversation: one may be Coding while its sibling stays Chat', async () => {
  await __clearConversationsForTests();
  const a = createConversation('gpt-chat', 'openai', { title: 'A', messages: [msg('user', 'a')] });
  const b = createConversation('gpt-chat', 'openai', { title: 'B', messages: [msg('user', 'b')] });
  setConversationMode(a.id, 'coding');
  assert.equal(conversationById(a.id)!.mode, 'coding');
  assert.equal(conversationById(b.id)!.mode, 'chat', 'the sibling is untouched');
  await flushConversations();
  await reload();
  assert.equal(conversationById(a.id)!.mode, 'coding');
  assert.equal(conversationById(b.id)!.mode, 'chat');
  assert.equal(conversationById(a.id)!.messages[0].content, 'a', 'the transcript survived the switch');
});

await test('every surface has a switcher; Code surfaces do not offer a Chat/Coding toggle', () => {
  const app = src('src/App.tsx');
  const rails = (app.match(/<ConversationRail /g) ?? []).length;
  assert.ok(rails >= 9, `expected a rail on every surface group, saw ${rails}`);
  for (const surface of ['gpt-chat', 'claude-chat', 'gemini-chat', 'kimi-chat', 'chat']) {
    assert.match(app, new RegExp(`<ConversationRail surfaceKey="${surface}"`), `${surface} needs a rail`);
  }
  /* A Code surface is already Code; offering it a Chat/Coding toggle would be
     two contradictory ways to say the same thing. */
  for (const codeSurface of ['gpt-code', 'claude-code', 'code']) {
    assert.match(app, new RegExp(`surfaceKey="${codeSurface}"[^/]*showMode=\\{false\\}`), `${codeSurface} must not offer the toggle`);
  }
});

await test('Coding mode brings context, not Mission Control', () => {
  const rail = src('src/components/ConversationRail.tsx');
  assert.match(rail, /function CodingContextPanel/);
  assert.match(rail, /data-panel="coding-context"/);
  const code = rail.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  for (const banned of ['HubWorkspace', 'BuildCrew', 'WorkerBadge', 'swimlane', 'DAG', 'planJob', 'runJob']) {
    assert.doesNotMatch(code, new RegExp(banned, 'i'), `Interact Coding must not pull in ${banned}`);
  }
  /* §20 — it must not imply a workspace is attached when none is. */
  assert.match(rail, /No repository or contained workspace is attached yet/);
});

await test('global navigation was not disturbed', () => {
  const nav = src('src/nav.ts');
  /* §17 — Interact's own navigation changed; the app's did not. Checked against
     CODE: nav.ts now explains in a comment WHY the Code pages went away, and a
     comment naming the module is documentation, not a dependency. */
  assert.match(nav, /label: 'Interact'/);
  const navCode = nav.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  assert.doesNotMatch(navCode, /ConversationRail|conversationStore|import .*conversation/i,
    'navigation must not depend on the conversation store');
  const global = src('src/globalNavigation.ts');
  /* Checked against what would actually be a violation — Interact conversations
     appearing as global destinations — not against the word "conversations",
     which has described the Projects space since long before v6.6.5. */
  assert.doesNotMatch(global, /conversationStore|ConversationRail|InteractConversation/,
    'individual conversations must not become global destinations');
  assert.doesNotMatch(global, /GlobalDestinationId = [^;]*conv/, 'no conversation destination id');
});


// ── §19/§20 — Coding mode bound to the REAL substrate ───────────────────────
await test('COEXISTENCE: Chat A and Coding B under one provider, across a reload', async () => {
  await __clearConversationsForTests();
  const a = createConversation('gpt-chat', 'openai', { title: 'Chicago hotel', messages: [msg('user', 'hotels please')] });
  const b = createConversation('gpt-chat', 'openai', { title: 'Fix calc', messages: [msg('user', 'mul is wrong')] });

  /* B attaches a real Prepared Repository root and stages a contained copy. */
  const bound = await attachRepository(b.id, { rootId: 'calc', label: 'tiny-calc' });
  assert.equal(bound.ok, true, bound.error);
  assert.ok((bound.files ?? 0) > 0, 'a real workspace was staged');
  assert.equal(conversationById(b.id)!.mode, 'coding', 'attaching a repo puts it in Coding mode');

  const profile = await approveVerification(b.id, ['test'], []);
  assert.equal(profile.ok, true, profile.error);
  setFilesInContext(b.id, ['calc.js']);

  /* A is untouched by every one of those. */
  const liveA = conversationById(a.id)!;
  assert.equal(liveA.mode, 'chat', 'A stays in Chat');
  assert.equal(liveA.coding, undefined, 'A has no workspace binding');
  assert.equal(liveA.messages[0].content, 'hotels please');
  assert.notEqual(conversationScope('gpt-chat', a.id), conversationScope('gpt-chat', b.id));

  /* Read-only by default: the owner has granted nothing. */
  const readB = await readWorkspaceFile(b.id, 'calc.js');
  assert.equal(readB.ok, true);
  assert.match(readB.text ?? '', /exports\.mul/);
  const refused = await editWorkspaceFile(b.id, { path: 'calc.js', old_text: 'a + b', new_text: 'a * b' });
  assert.equal(refused.ok, false, 'write authority is not defaulted on');
  assert.match(refused.error ?? '', /read-only/i);

  /* A cannot reach B's workspace: a sibling's binding is not its own. */
  const readA = await readWorkspaceFile(a.id, 'calc.js');
  assert.equal(readA.ok, false);
  assert.match(readA.error ?? '', /No workspace is attached/);

  /* Granted explicitly, on THIS conversation only. */
  setWritePermission(b.id, true);
  const wrote = await editWorkspaceFile(b.id, { path: 'calc.js', old_text: 'exports.mul = (a, b) => a + b;', new_text: 'exports.mul = (a, b) => a * b;' });
  assert.equal(wrote.ok, true, wrote.error);
  const stillRefusedA = await editWorkspaceFile(a.id, { path: 'calc.js', old_text: 'x', new_text: 'y' });
  assert.equal(stillRefusedA.ok, false, "B's permission is not A's permission");

  await flushConversations();
  await reload();

  const backA = conversationById(a.id)!;
  const backB = conversationById(b.id)!;
  assert.equal(backA.mode, 'chat');
  assert.equal(backA.coding, undefined);
  assert.equal(backA.messages[0].content, 'hotels please', 'A survived intact');
  assert.equal(backB.mode, 'coding');
  assert.equal(backB.coding!.rootId, 'calc');
  assert.deepEqual(backB.coding!.profile!.required, ['test']);
  assert.deepEqual(backB.coding!.filesInContext, ['calc.js']);
  assert.equal(backB.coding!.canWrite, true);
  assert.ok(backB.coding!.staged?.files, 'the staging record is durable');

  /* And B's workspace still holds its edit after the reload. */
  const summary = await workspaceSummary(b.id);
  assert.equal(summary.attached, true);
  assert.ok(summary.changed > 0, "B's contained workspace kept its change");
  assert.equal((await workspaceSummary(a.id)).attached, false, 'A never had one');
});

await test('Coding mode reuses the substrate rather than adding a second engine', () => {
  const coding = src('src/utils/interactCoding.ts');
  assert.match(coding, /from '\.\/healClient'/, 'it must use the existing workspace substrate');
  const code = coding.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  for (const banned of ['planJob', 'runJob', 'HubWorkspace', 'BuildCrew', 'acquireLease']) {
    assert.doesNotMatch(code, new RegExp(banned), `Interact Coding must not import ${banned}`);
  }
  /* The store stays transport-free even now that Coding is real. */
  const store = src('src/utils/conversationStore.ts');
  assert.doesNotMatch(store, /from '\.\/healClient'/);
});

// ── §19 — ONE user-facing model for Coding ──────────────────────────────────
await test('the standalone Code page folds into Coding conversations, losing nothing', async () => {
  await __clearConversationsForTests();
  __unsealForTests();
  assert.equal(codeSurfaceFor('gpt-chat'), 'gpt-code');
  assert.equal(codeSurfaceFor('chat'), 'code');

  await writeRecovery('gpt-code', { messages: [msg('user', 'refactor this module')], input: 'wip', config: { model: 'gpt-5.3-codex' } });
  const folded = await foldCodeSurface('gpt-chat', 'openai');
  assert.equal(folded.length, 1, 'the Code history came across');
  assert.equal(folded[0].surfaceKey, 'gpt-chat', 'it now lives on the conversation surface');
  assert.equal(folded[0].mode, 'coding', 'as a Coding conversation');
  assert.equal(folded[0].messages[0].content, 'refactor this module');
  assert.equal(folded[0].input, 'wip', 'including the unsent draft');
  assert.equal(folded[0].config.model, 'gpt-5.3-codex');
  assert.equal(folded[0].foldedFrom, 'gpt-code', 'origin stays legible');
  assert.equal(conversationsFor('gpt-code').length, 0, 'nothing is left on the old surface');

  const again = await foldCodeSurface('gpt-chat', 'openai');
  assert.equal(again.length, 0, 'folding is idempotent');
  assert.equal(conversationsFor('gpt-chat', { includeArchived: true }).length, 1, 'and does not duplicate');
});

await test('no Interact sidebar offers a standalone Code page any more', () => {
  const nav = src('src/nav.ts');
  const interactGroups = nav.match(/label: 'Interact', items: \[[\s\S]*?\]/g) ?? [];
  assert.ok(interactGroups.length >= 8, `expected every space's Interact group, saw ${interactGroups.length}`);
  for (const group of interactGroups) {
    assert.doesNotMatch(group, /label: 'Code'/, 'Coding is a mode, not a page');
  }
  /* And the Code intent lands on a conversation surface. */
  assert.match(nav, /code: \{\s*xai: \{ page: 'chat' \}/);
});

// ── §16 — HARD DELETE REALLY DELETES ────────────────────────────────────────
await test('DELETE: a deleted conversation cannot be reconstructed from its recovery keys', async () => {
  await __clearConversationsForTests();
  const doomed = createConversation('gpt-chat', 'openai', { title: 'secret', messages: [msg('user', 'sensitive thing')] });
  const keeper = createConversation('gpt-chat', 'openai', { title: 'keeper', messages: [msg('user', 'keep me')] });
  rememberContinuationId(doomed.id, 'resp_doomed');
  patchConversation(doomed.id, {
    toolReceipts: [{ at: 1, tool: 'web_search', title: 'searched', ok: true, egress: 'the query' }],
    handoff: { ticketIds: ['tk_9'], packet: 'context', at: 1 },
    coding: { rootId: 'calc', canWrite: true, filesInContext: ['calc.js'] },
  });

  /* Its scoped recovery keys, exactly as ChatPage would write them. */
  const scope = conversationScope('gpt-chat', doomed.id);
  const keeperScope = conversationScope('gpt-chat', keeper.id);
  await writeRecovery(`${scope}:image`, 'data:image/png;base64,SECRET');
  await writeRecovery(`${scope}:attachments`, [{ name: 'private.txt', text: 'sensitive' }]);
  await writeRecovery(`${scope}:sources`, [{ name: 'src.txt', text: 'more' }]);
  await writeRecovery(`${scope}:transcript`, 'full');
  await writeRecovery(`${keeperScope}:image`, 'data:image/png;base64,KEEP');

  const r = del(doomed.id, true);
  assert.equal(r.ok, true);
  const purged = await r.purged!;
  assert.ok(purged.length >= 4, `expected the scoped keys purged, saw ${purged.length}`);

  await flushConversations();
  await reload();

  /* Nothing left to reconstruct it from. */
  assert.equal(conversationById(doomed.id), null);
  for (const field of ['image', 'attachments', 'sources', 'transcript']) {
    assert.equal(await readRecovery(`${scope}:${field}`), undefined, `${field} survived the delete`);
  }
  const keys = await listRecoveryKeys();
  assert.ok(!keys.some(k => k.startsWith(scope)), 'no key under the deleted scope may remain');
  /* Conversation-owned state went with it. */
  assert.ok(!JSON.stringify(getConversations()).includes('resp_doomed'), 'continuation id is gone');
  assert.ok(!JSON.stringify(getConversations()).includes('tk_9'), 'handoff reference is gone');

  /* The sibling is untouched — purge is scoped, not a sweep. */
  assert.equal(conversationById(keeper.id)!.messages[0].content, 'keep me');
  assert.equal(await readRecovery(`${keeperScope}:image`), 'data:image/png;base64,KEEP');
});

await test('delete removes references, never shared bytes', async () => {
  await __clearConversationsForTests();
  const c = createConversation('gpt-chat', 'openai', { title: 'has an attachment' });
  patchConversation(c.id, { attachmentRefs: ['gallery-image-1'] });
  /* A shared asset lives outside the conversation's scope and is referenced by
     name. Deleting the conversation must not reach it: other conversations,
     notes and artifacts may point at the same bytes. */
  await writeRecovery('gallery:gallery-image-1', 'shared bytes');
  const r = del(c.id, true);
  await r.purged!;
  assert.equal(await readRecovery('gallery:gallery-image-1'), 'shared bytes',
    'a shared asset must survive the deletion of one reference to it');
});

await test('purging a scope touches only that scope', async () => {
  await writeRecovery('gpt-chat::conv_x:image', 'x');
  await writeRecovery('gpt-chat::conv_xy:image', 'xy');
  const purged = await purgeRecoveryScope('gpt-chat::conv_x');
  assert.deepEqual(purged, ['gpt-chat::conv_x:image'], 'a prefix that is not a scope boundary must not match');
  assert.equal(await readRecovery('gpt-chat::conv_xy:image'), 'xy');
});

// ── §21 — ticket → a specific conversation ──────────────────────────────────
await test('a ticket routes to a specific conversation, or a new one, and never auto-sends', async () => {
  await __clearConversationsForTests();
  const target = createConversation('gpt-chat', 'openai', { title: 'existing work', messages: [msg('user', 'earlier')] });

  const toExisting = await deliverHandoff({
    surfaceKey: 'gpt-chat', provider: 'openai', destinationConversationId: target.id,
    ticketIds: ['tk_1'], packet: 'WorkContextPacket body',
  });
  assert.equal(toExisting.created, false);
  assert.equal(toExisting.conversationId, target.id);
  assert.equal(activeConversationId('gpt-chat'), target.id, 'the owner is taken to it');
  const ctx = handoffContext(target.id)!;
  assert.deepEqual(ctx.ticketIds, ['tk_1']);
  assert.equal(ctx.packet, 'WorkContextPacket body');
  /* NOTHING was sent: the packet is context, not a turn. */
  assert.equal(conversationById(target.id)!.messages.length, 1, 'no message was injected');
  assert.equal(conversationById(target.id)!.messages[0].content, 'earlier');

  const toNew = await deliverHandoff({
    surfaceKey: 'gpt-chat', provider: 'openai', ticketIds: ['tk_2'], packet: 'second packet', title: 'Ticket tk_2',
  });
  assert.equal(toNew.created, true);
  assert.notEqual(toNew.conversationId, target.id);
  assert.equal(conversationById(toNew.conversationId)!.messages.length, 0, 'a fresh conversation, not a sent turn');
  assert.deepEqual(handoffContext(toNew.conversationId)!.ticketIds, ['tk_2']);

  await flushConversations();
  await reload();
  assert.deepEqual(handoffContext(target.id)!.ticketIds, ['tk_1'], 'the banner survives a reload');
  /* No second ticket database: the conversation holds ids, not tickets. */
  const store = src('src/utils/conversationStore.ts');
  assert.doesNotMatch(store, /from '\.\/tickets'/);
});

// ── §25 — the trust ladder ──────────────────────────────────────────────────
await test('an action cannot be put to the owner until its preview answers everything', () => {
  let a = suggestAction('conv_1', 'booking', 'Found three hotels');
  assert.equal(a.state, 'suggested');
  a = prepareAction(a);
  assert.equal(a.state, 'prepared');

  /* An incomplete preview must not reach permission. */
  a = attachPreview(a, { summary: 'Book a room', destination: '', parameters: [], egress: [] });
  assert.equal(a.state, 'prepared', 'an incomplete preview does not become preview-ready');
  assert.ok(previewGaps(a.preview).length >= 3);
  const blocked = requestPermission(a);
  assert.notEqual(blocked.state, 'permission-required');
  assert.match(blocked.note ?? '', /cannot be approved yet/);
  assert.equal(approve(blocked).ok, false);

  a = attachPreview(a, {
    summary: 'Book one night at the Talbott, 14 June',
    destination: 'talbotthotel.com',
    parameters: [{ label: 'Dates', value: '14–15 June' }, { label: 'Guests', value: '2' }],
    expectedCharge: { amount: 249, currency: 'USD' },
    egress: ['your name', 'your card details', 'the dates above'],
  });
  assert.equal(a.state, 'preview-ready');
  assert.deepEqual(previewGaps(a.preview), []);
  assert.equal(readyForPermission(a).ok, true);

  a = requestPermission(a);
  assert.equal(a.state, 'permission-required');
  const approved = approve(a);
  assert.equal(approved.ok, true);
  assert.equal(approved.action.state, 'approved');
  assert.equal(approved.action.approvedBy, 'owner');
});

await test('v6.6.5 executes nothing, even once approved', () => {
  let a = suggestAction('conv_1', 'purchase');
  a = attachPreview(prepareAction(a), {
    summary: 'Buy one item', destination: 'shop.example', parameters: [{ label: 'Item', value: 'x' }],
    expectedCharge: { amount: 10, currency: 'USD' }, egress: ['your card details'],
  });
  const approved = approve(requestPermission(a));
  assert.equal(approved.ok, true);
  const run = execute(approved.action);
  assert.equal(run.ok, false, 'no external action may be performed in this release');
  assert.match(run.error, /does not perform external actions/);
  assert.equal(run.action.state, 'approved', 'and the state does not advance to executed');

  /* The categories that must never be automated are named, not implied. */
  for (const kind of ['booking', 'purchase', 'send-email', 'delete', 'calendar-write']) {
    assert.equal(isHighAuthority(kind), true, `${kind} must be high-authority`);
  }
  assert.equal(isHighAuthority('research'), false);
  const actions = src('src/utils/practicalActions.ts');
  assert.doesNotMatch(actions, /fetch\(|axios|XMLHttpRequest/, 'this module must not be able to call anything');
});

await test('an approval belongs to the preview it was given', () => {
  let a = suggestAction('conv_1', 'booking');
  a = attachPreview(prepareAction(a), {
    summary: 'Book the Talbott', destination: 'talbotthotel.com',
    parameters: [{ label: 'Total', value: '$249' }], egress: ['your name'],
  });
  a = requestPermission(a);
  const cancelled = cancel(a);
  assert.equal(cancelled.state, 'cancelled');
  assert.equal(approve(cancelled).ok, false, 'a cancelled action cannot be approved');
  assert.equal(readyForPermission(cancelled).ok, false);
});


// ══ THE FOUR PRODUCTION SEAMS ═══════════════════════════════════════════════
// Each of these was code that existed and was not reachable from production.
// A capability nothing can call is not a capability.

// ── SEAM 1 — the MODEL can actually use Coding tools ────────────────────────
await test('SEAM 1: coding tools are offered to the model only in Coding mode with a workspace', async () => {
  await __clearConversationsForTests();
  const chat = createConversation('gpt-chat', 'openai', { title: 'just chatting' });
  assert.deepEqual(codingToolSchemas(chat.id), [], 'a Chat conversation carries no workspace tools');

  const coding = createConversation('gpt-chat', 'openai', { title: 'fix calc' });
  setConversationMode(coding.id, 'coding');
  assert.deepEqual(codingToolSchemas(coding.id), [],
    'Coding mode with nothing staged still has nothing to offer');

  const bound = await attachRepository(coding.id, { rootId: 'calc', label: 'tiny-calc' });
  assert.equal(bound.ok, true, bound.error);
  const readOnly = codingToolSchemas(coding.id).map(t => t.name);
  assert.deepEqual(readOnly, ['workspace_list', 'workspace_read', 'workspace_search'],
    'read tools only: write authority has not been granted');
  assert.ok(!readOnly.includes('workspace_edit'), 'the edit tool is ABSENT, not merely disabled');

  setWritePermission(coding.id, true);
  assert.ok(codingToolSchemas(coding.id).map(t => t.name).includes('workspace_edit'),
    'granting write authority adds the tool');
});

await test('SEAM 1: a model-issued workspace_edit is refused read-only and honoured once granted', async () => {
  await __clearConversationsForTests();
  const c = createConversation('gpt-chat', 'openai', { title: 'fix calc' });
  await attachRepository(c.id, { rootId: 'calc', label: 'tiny-calc' });

  /* The model reads first — the substrate's read-before-write rule is its own,
     and we do not re-implement it here. */
  const read = await runCodingTool(c.id, 'workspace_read', { path: 'calc.js' })!;
  assert.match(read, /exports\.mul/);

  const refused = await runCodingTool(c.id, 'workspace_edit', {
    path: 'calc.js', old_text: 'exports.mul = (a, b) => a + b;', new_text: 'exports.mul = (a, b) => a * b;',
  })!;
  assert.match(refused, /^Refused:/, 'a read-only conversation must refuse');
  assert.match(refused, /read-only/i);
  assert.match(refused, /Describe the change instead/, 'the model is told what it CAN do');
  assert.match(await runCodingTool(c.id, 'workspace_read', { path: 'calc.js' })!, /a \+ b/,
    'and nothing was written');

  setWritePermission(c.id, true);
  const done = await runCodingTool(c.id, 'workspace_edit', {
    path: 'calc.js', old_text: 'exports.mul = (a, b) => a + b;', new_text: 'exports.mul = (a, b) => a * b;',
  })!;
  assert.match(done, /Edited calc\.js/);
  assert.match(await runCodingTool(c.id, 'workspace_read', { path: 'calc.js' })!, /a \* b/);

  /* A sibling has no workspace, so the same call is refused with a reason. */
  const sibling = createConversation('gpt-chat', 'openai', { title: 'other' });
  const nope = await runCodingTool(sibling.id, 'workspace_read', { path: 'calc.js' })!;
  assert.match(nope, /Refused: this conversation has no contained workspace/);

  /* A non-coding tool name is not ours and falls through untouched. */
  assert.equal(runCodingTool(c.id, 'read_file', { name: 'x' }), null);
});

await test('SEAM 1: ChatPage hands those tools to the model and dispatches them', () => {
  const chat = src('src/pages/Chat.tsx');
  assert.match(chat, /appTools: \[\.\.\.chatFileTools, \.\.\.codingTools,/,
    'the schemas must reach the request the model sees');
  const dispatches = (chat.match(/const coding = runCodingTool\(conversationId, name, args\);/g) ?? []).length;
  assert.equal(dispatches, 2, 'BOTH tool dispatch paths must answer coding calls');
  assert.match(chat, /conversationIdFromScope\(scope\)/, 'one source for which conversation this is');
  assert.equal(conversationIdFromScope('gpt-chat::conv_7'), 'conv_7');
  assert.equal(conversationIdFromScope('gpt-chat'), null);
});

// ── SEAM 2 — the legacy Code route cannot recreate *-code state ─────────────
await test('SEAM 2: a folded Code surface can never hold state again', async () => {
  await __clearConversationsForTests();
  __unsealForTests();
  await writeRecovery('gpt-code', { messages: [msg('user', 'old code chat')], input: '', config: {} });
  await foldCodeSurface('gpt-chat', 'openai');
  assert.equal(surfaceIsFolded('gpt-code'), true);
  assert.equal(surfaceRedirect('gpt-code'), 'gpt-chat');
  assert.equal(surfaceRedirect('gpt-chat'), null, 'a live surface does not redirect');
  assert.equal(surfaceRedirect('code'), null, 'an unfolded surface does not redirect either');
  await foldCodeSurface('chat', 'xai');
  assert.equal(surfaceRedirect('code'), 'chat', 'xai follows the same rule with different names');

  /* Navigating the old route must not mint a conversation there. Enforced in
     createConversation itself, because every path that could resurrect the
     parallel surface runs through it. */
  const made = createConversation('gpt-code', 'openai', { title: 'should not land here' });
  assert.equal(made.surfaceKey, 'gpt-chat', 'it is redirected to where Coding actually lives');
  assert.equal(made.mode, 'coding', 'and arrives as a Coding conversation');
  assert.equal(conversationsFor('gpt-code', { includeArchived: true }).length, 0,
    'nothing may exist on the folded surface');

  /* Even ensureActiveConversation, the one that creates on demand. */
  const ensured = ensureActiveConversation('gpt-code', 'openai');
  assert.equal(ensured.surfaceKey, 'gpt-chat');
  assert.equal(conversationsFor('gpt-code', { includeArchived: true }).length, 0);

  await flushConversations();
  await reload();
  assert.equal(surfaceIsFolded('gpt-code'), true, 'the fold is durable');
  assert.equal(conversationsFor('gpt-code', { includeArchived: true }).length, 0);
});

await test('SEAM 2: the hook reads a folded route through to the real surface', () => {
  const hook = src('src/hooks/useInteractConversation.ts');
  assert.match(hook, /const effectiveSurface = surfaceRedirect\(surfaceKey\) \?\? surfaceKey;/);
  assert.match(hook, /if \(!surfaceIsFolded\(surfaceKey\)\) \{/,
    'a folded surface must not get an active conversation of its own');
  /* Every read and write in the hook must use the effective surface, or an old
     route would edit one surface while displaying another. */
  assert.doesNotMatch(hook, /activeConversationId\(surfaceKey\)/, 'no raw surface reads may remain');
  assert.doesNotMatch(hook, /conversationsFor\(surfaceKey/);
});

// ── SEAM 3 — hard delete destroys the contained workspace ──────────────────
await test('SEAM 3: deleting a conversation removes its staged workspace from disk', async () => {
  await __clearConversationsForTests();
  const c = createConversation('gpt-chat', 'openai', { title: 'has a workspace' });
  await attachRepository(c.id, { rootId: 'calc', label: 'tiny-calc' });
  setWritePermission(c.id, true);
  await editWorkspaceFile(c.id, { path: 'calc.js', old_text: 'exports.mul = (a, b) => a + b;', new_text: 'exports.mul = (a, b) => a * b;' });

  const dir = join(WS, c.id);
  assert.equal(existsSync(dir), true, 'precondition: a real staged tree exists on disk');

  const keeper = createConversation('gpt-chat', 'openai', { title: 'keeps its workspace' });
  await attachRepository(keeper.id, { rootId: 'calc', label: 'tiny-calc' });
  const keeperDir = join(WS, keeper.id);
  assert.equal(existsSync(keeperDir), true);

  const r = del(c.id, true);
  assert.equal(r.ok, true);
  const ws = await r.workspace!;
  assert.equal(ws.ok, true, ws.error);
  assert.equal(ws.removed, true);
  assert.equal(existsSync(dir), false,
    'a "deleted" conversation that left its staged tree, edits and all, has not been deleted');
  assert.equal(existsSync(keeperDir), true, "and the sibling's workspace is untouched");

  await flushConversations();
  await reload();
  assert.equal(conversationById(c.id), null);
  assert.equal(existsSync(dir), false, 'still gone after a reload');
});

await test('SEAM 3: a conversation with no workspace deletes cleanly, and discard is idempotent', async () => {
  await __clearConversationsForTests();
  const plain = createConversation('gpt-chat', 'openai', { title: 'no workspace' });
  const r = del(plain.id, true);
  const ws = await r.workspace!;
  assert.equal(ws.ok, true);
  assert.equal(ws.removed, false, 'nothing to remove is not a failure');
  /* Discarding twice must not throw: delete is a thing owners retry. */
  const twice = await destroyWorkspace('conv_never_existed');
  assert.equal(twice.ok, true);
});

// ── SEAM 4 — Work Queue handoff targets the exact conversation ─────────────
await test('SEAM 4: the production handoff handler routes to the named conversation', () => {
  const app = src('src/App.tsx');
  assert.match(app, /await deliverHandoff\(\{/, 'the production path must call the store, not only the tests');
  /* v6.6.6 reconciliation — `'new'` must still resolve to "start a fresh
     conversation" rather than a conversation literally named new. v6.6.5.3
     additionally falls back to the active conversation when no target is
     named, which is a genuine improvement over passing `undefined`; the old
     literal assertion could not survive it. Checked as behaviour. */
  assert.match(app, /destinationConversationId: target === 'new'\s*\?\s*undefined/,
    "'new' must mean a fresh conversation, not a conversation literally named new");
  assert.match(app, /activeConversationId\(entry\.page\)/,
    'and an unnamed target falls back to the conversation in view');
  /* The draft must be read from the conversation we switched TO. */
  assert.match(app, /const landed = conversationById\(delivered\.conversationId\);/);
  assert.match(app, /if \(!landed\?\.input\?\.trim\(\)\) patchConversation\(delivered\.conversationId, \{ input: req\.seed \}\)/,
    'an unsent draft already in the target must never be overwritten');
  /* v6.6.6 reconciliation — v6.6.5.1 kept a separate SPACE-level handoff branch
     for requests that named no conversation, guarded by `const busy =
     !!entry.input.trim()`. v6.6.5.3 removed that branch: every Interact surface
     now has conversations, so an unnamed target resolves to the active one and
     there is a single path. Fewer branches, same guarantee. What must still
     hold is the guarantee itself — an unsent draft is never clobbered — and
     that is asserted above against `landed`. */
  assert.doesNotMatch(app, /const busy = !!entry\.input\.trim\(\);/,
    'the removed space-level branch must not come back');
});

await test('SEAM 4: delivery selects the target, preserves its draft, and sends nothing', async () => {
  await __clearConversationsForTests();
  const busy = createConversation('gpt-chat', 'openai', { title: 'mid-thought', messages: [msg('user', 'earlier')] });
  patchConversation(busy.id, { input: 'half-written thought' });
  const other = createConversation('gpt-chat', 'openai', { title: 'elsewhere' });
  setActiveConversation('gpt-chat', other.id);

  const delivered = await deliverHandoff({
    surfaceKey: 'gpt-chat', provider: 'openai', destinationConversationId: busy.id,
    ticketIds: ['tk_7'], packet: 'packet body',
  });
  assert.equal(delivered.conversationId, busy.id);
  assert.equal(activeConversationId('gpt-chat'), busy.id,
    'the owner is taken to the conversation they chose, not left where they were');
  const landed = conversationById(busy.id)!;
  assert.equal(landed.input, 'half-written thought', 'the unsent draft is not clobbered by the handler');
  assert.equal(landed.messages.length, 1, 'nothing was sent');
  assert.deepEqual(handoffContext(busy.id)!.ticketIds, ['tk_7']);
});

// ══ §26 — THE HOTEL FIXTURE ════════════════════════════════════════════════
// The everyday scenario the whole release is measured against, end to end and
// deterministic: a durable conversation, capability-gated tools, a sibling that
// stays separate, evidence the owner can check, and a practical action that
// stops at permission. $0 — nothing is called, nothing is booked.
await test('HOTEL FIXTURE: research → siblings → evidence → permission, and it stops there', async () => {
  await __clearConversationsForTests();

  // 1. The owner asks about hotels. A durable conversation, auto-titled.
  const trip = createConversation('gpt-chat', 'openai', {
    config: { model: 'gpt-5.6' },
    messages: [msg('user', 'find me a hotel in Chicago for 14 June')],
  });
  assert.equal(conversationById(trip.id)!.title, 'find me a hotel in Chicago for 14 June');
  assert.equal(conversationById(trip.id)!.mode, 'chat', 'everyday work starts in Chat');

  // 2. Capability truth decides what the surface may offer — not a catalog flag.
  const caps = resolveInteractCapabilities('openai', 'gpt-5.6');
  assert.equal(caps.inputText.uiExposes, true);
  assert.equal(caps.localContinuity.uiExposes, true);
  for (const id of INTERACT_CAPABILITY_IDS) {
    if (caps[id].uiExposes) assert.equal(caps[id].transportImplements, true, `${id} exposed without support`);
  }

  // 3. Evidence the owner can check, kept with the conversation.
  patchConversation(trip.id, {
    messages: [
      ...conversationById(trip.id)!.messages,
      msg('assistant', 'Three options near the Loop. The Talbott is $249 on your dates.'),
    ],
    toolReceipts: [{ at: 1, tool: 'web_search', title: 'Chicago hotels 14 June', ok: true, egress: 'your search terms and your dates' }],
    spendUsd: 0.02,
  });
  const receipts = conversationById(trip.id)!.toolReceipts;
  assert.equal(receipts.length, 1);
  assert.ok(receipts[0].egress, '§35 — the owner can see what left LocAI');

  // 4. A sibling on the same provider stays completely separate.
  const work = createConversation('gpt-chat', 'openai', { title: 'launch notes', config: { model: 'gpt-5.5' } });
  assert.notEqual(conversationScope('gpt-chat', trip.id), conversationScope('gpt-chat', work.id));
  assert.deepEqual(conversationById(work.id)!.toolReceipts, [], 'evidence does not bleed across siblings');
  assert.equal(conversationById(work.id)!.spendUsd, 0, 'nor does spend');

  // 5. The practical action. It is prepared and previewed — and then it STOPS.
  let action = suggestAction(trip.id, 'booking', 'The Talbott looks like the best fit.');
  action = prepareAction(action);
  assert.equal(requestPermission(action).state !== 'permission-required', true,
    'no preview, no permission request');

  action = attachPreview(action, {
    summary: 'Book one night at the Talbott Hotel, 14–15 June',
    destination: 'talbotthotel.com',
    parameters: [{ label: 'Dates', value: '14–15 June' }, { label: 'Guests', value: '2' }, { label: 'Room', value: 'King' }],
    expectedCharge: { amount: 249, currency: 'USD', note: 'plus tax' },
    egress: ['your name', 'your card details', 'the dates above'],
  });
  assert.equal(action.state, 'preview-ready');
  assert.deepEqual(previewGaps(action.preview), [], 'the owner can check every question before saying yes');
  assert.equal(isHighAuthority(action.kind), true, 'booking is never automated on the owner\'s behalf');

  action = requestPermission(action);
  assert.equal(action.state, 'permission-required');
  const approved = approve(action);
  assert.equal(approved.ok, true);

  // 6. THE POINT OF THE FIXTURE: approval is consent, not a booking.
  const attempt = execute(approved.action);
  assert.equal(attempt.ok, false);
  assert.match(attempt.error, /does not perform external actions/);
  assert.equal(attempt.action.state, 'approved', 'it never reaches executed in v6.6.5');

  // 7. All of it survives a reload, and the sibling is still its own thing.
  await flushConversations();
  await reload();
  const back = conversationById(trip.id)!;
  assert.equal(back.messages.length, 2);
  assert.equal(back.toolReceipts[0].egress, 'your search terms and your dates');
  assert.equal(back.spendUsd, 0.02);
  assert.equal(back.config.model, 'gpt-5.6');
  assert.equal(conversationById(work.id)!.config.model, 'gpt-5.5');
  assert.equal(conversationById(work.id)!.spendUsd, 0);
});


// ══ CHECKPOINT THREE ═══════════════════════════════════════════════════════

// ── §20 — approved is not passed ───────────────────────────────────────────
await test('CP3: approving a verification profile is not a passing run', async () => {
  await __clearConversationsForTests();
  const c = createConversation('gpt-chat', 'openai', { title: 'verify me' });
  await attachRepository(c.id, { rootId: 'calc', label: 'tiny-calc' });

  const early = await runVerification(c.id);
  assert.equal(early.ok, false, 'nothing may run before a profile is approved');
  assert.match(early.error ?? '', /Approve a verification profile/);

  const approved = await approveVerification(c.id, ['test'], []);
  assert.equal(approved.ok, true, approved.error);
  const afterApproval = conversationById(c.id)!.coding!;
  assert.deepEqual(afterApproval.profile!.required, ['test']);
  assert.equal(afterApproval.verification, undefined,
    'approving records NO result — the panel has nothing it could render as passed');

  const run = await runVerification(c.id);
  assert.equal(run.ok, true, run.error);
  const result = conversationById(c.id)!.coding!.verification!;
  assert.ok(['passed', 'failed', 'blocked'].includes(result.state), `unexpected state ${result.state}`);
  assert.deepEqual(result.profile, ['test'], 'the result names the profile it ran under');
  assert.ok(result.at > 0);
});

await test('CP3: a workspace edit makes a past verification result stale, not green', async () => {
  await __clearConversationsForTests();
  const c = createConversation('gpt-chat', 'openai', { title: 'stale check' });
  await attachRepository(c.id, { rootId: 'calc', label: 'tiny-calc' });
  await approveVerification(c.id, ['test'], []);
  await runVerification(c.id);
  assert.notEqual(conversationById(c.id)!.coding!.verification!.state, 'stale');

  setWritePermission(c.id, true);
  /* Read before write: the substrate's own rule, and we do not bypass it. */
  await readWorkspaceFile(c.id, 'calc.js');
  const edited = await editWorkspaceFile(c.id, {
    path: 'calc.js', old_text: 'exports.mul = (a, b) => a + b;', new_text: 'exports.mul = (a, b) => a * b;',
  });
  assert.equal(edited.ok, true, edited.error);
  assert.equal(conversationById(c.id)!.coding!.verification!.state, 'stale',
    'a result that outlived the tree it described must not stay on screen as a pass');

  /* Re-approving a profile clears the old result rather than carrying it over. */
  await runVerification(c.id);
  await approveVerification(c.id, ['test'], []);
  assert.equal(conversationById(c.id)!.coding!.verification, undefined);
});

await test('CP3: the panel never renders a pass from a profile alone', () => {
  const rail = src('src/components/ConversationRail.tsx');
  assert.match(rail, /approved, not yet run/, 'the profile line must say it has not run');
  assert.match(rail, /coding\.verification\.state === 'passed'/, 'only a real result may read passed');
  assert.match(rail, /never run/);
  assert.match(rail, /the workspace changed since the last run/);
  assert.match(rail, /data-verification=/);
  /* §20 — the single real root, labelled honestly. */
  assert.match(rail, /Attach this LocAI repository/);
  assert.match(rail, /Choosing among several repositories is not built yet/);
  assert.doesNotMatch(rail, />Attach repository</, 'the old label implied arbitrary repository selection');
});

// ── §31 — Claude capability correction, verified against first-party docs ───
await test('CP3: the Claude transport no longer drops a hosted image URL', () => {
  const anthropic = src('src/utils/anthropic.ts');
  assert.match(anthropic, /source: \{ type: 'url', url \}/,
    'Anthropic documents base64, url and file_id sources; we send the first two');
  assert.match(anthropic, /\^https\?:/, 'hosted URLs must be recognised');
  /* Before v6.6.5 only a data: URI matched, so an http(s) image vanished while
     the turn was still sent and billed — the Gemini defect, in another file. */
  const caps = resolveInteractCapabilities('anthropic', 'claude-sonnet-5');
  assert.equal(caps.inputImage.providerOffers, true, 'now verified, not assumed');
  assert.equal(caps.inputImage.uiExposes, true);
  assert.match(caps.inputImage.where ?? '', /url image sources|hosted-url/i);
});

await test('CP3: verified provider-offers rows came from first-party docs only', () => {
  const ledger = src('docs/INTERACT_CAPABILITY_RESEARCH.md');
  for (const url of ['platform.claude.com', 'ai.google.dev', 'developers.openai.com', 'api-docs.deepseek.com']) {
    assert.ok(ledger.includes(url), `${url} must be cited`);
  }
  assert.ok(ledger.includes('18 September 2026') || ledger.includes('18 Sep 2026'), 'retrieval dates required');
  /* Unfinished rows must read as unfinished, not as absent capability. */
  assert.match(ledger, /UNVERIFIED/);
  const caps = resolveInteractCapabilities('kimi', 'kimi-k3');
  assert.equal(caps.providerWebSearch.providerOffers, 'unknown',
    'a path the provider itself calls transitional is unknown, never false');
});

console.log(`v6.6.5 conversation contracts: ${passed} passed, ${failed} failed. $0 — no provider or network call.`);
process.exit(failed ? 1 : 0);
