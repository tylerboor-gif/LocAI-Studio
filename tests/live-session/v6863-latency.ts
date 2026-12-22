// v6.8.6.3 Gate A §3.5 — everyday latency, measured where it can be on Linux: the deterministic fast path skips the
// router model (owner pins still win), the hybrid's Apple summary is never awaited on a turn and is reused, Qwen's history
// is capped by size, and every Qwen receipt says what its prompt was made of and how much came from the prefix cache.
// The first-audio targets themselves (≤ 2.5 s Apple / host-rule turns, ≤ 4.5 s typical Qwen turns) are measured on the
// owner's Mac in smoke section A3. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createTypedRouter, deterministicIntent } from '../../src/utils/tai/router/router';
import { createHybridBrain, ASSIST_COMPACTION } from '../../src/utils/tai/brains/hybridBrain';
import { createQwenResponder, QWEN_HISTORY_BUDGET_CHARS } from '../../src/utils/tai/qwenResponder';
import type { TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'v6863.latency' };

proves({ ...C, id: 'v6863.latency.deterministic_intents', evidence: 'production-behavior', sourceRef: 'router.ts deterministicIntent' }, () => {
  for (const [t, want] of [['hi', 'small-talk'], ['Hey TAI, good morning!', 'small-talk'], ['thank you so much', 'small-talk'], ['what is 12 times 7?', 'math'], ['convert 5 miles to km', 'unit-conversion'],
    ['how many cups in a liter?', 'unit-conversion'], ['define serendipity', 'definition'], ['what does ephemeral mean?', 'definition']] as const) assert.equal(deterministicIntent(t), want, t);
  for (const t of ['what is the weather today', "what's on my calendar tomorrow", 'hello, save this to notes', 'tell me a story about dragons', 'what time is it now', 'open projects', 'remind me to call Sam', 'x'.repeat(130)])
    assert.equal(deterministicIntent(t), null, `not recognized: ${t.slice(0, 40)}`);
});

await provesAsync({ ...C, id: 'v6863.latency.fast_path_skips_router_model_pins_win', evidence: 'production-behavior', sourceRef: 'router.ts createTypedRouter (1b) fast path with cached rules' }, async () => {
  let decides = 0; let pins: Array<{ intent: string; pin?: 'apple' | 'qwen'; demoted?: boolean }> = [];
  const router = createTypedRouter({ decide: async () => { decides++; await new Promise(r => setTimeout(r, 1500)); return { values: { intent: 'small-talk', fast_lane_ok: true, needs_fresh_information: false, reasoning_depth: 'light', needs_frontier: false }, ms: 1500 }; },
    rules: async () => ({ rules: pins } as never), record: () => {} });
  const t0 = Date.now();
  const d = await router('thanks!', { turnIndex: 1 } as never, { appleReady: true });
  assert.equal(d.answer, 'apple'); assert.equal(d.tier, 'rules'); assert.equal(d.intent, 'small-talk'); assert.equal(decides, 0, 'the router model did not run');
  assert.ok(Date.now() - t0 < 400, `decided in ${Date.now() - t0} ms (the router model takes ~1.5 s)`);
  pins = [{ intent: 'small-talk', pin: 'qwen' }];
  await router('ok', { turnIndex: 2 } as never, { appleReady: true });   // refreshes the cached rules in the background
  await new Promise(r => setTimeout(r, 20));
  const pinned = await router('cool', { turnIndex: 3 } as never, { appleReady: true });
  assert.equal(pinned.answer, 'qwen', 'the owner’s pin still decides'); assert.match(pinned.reason, /pinned/);
  const typed = await router('tell me a story about the sea', { turnIndex: 4 } as never, { appleReady: true });
  assert.equal(typed.tier, 'apple-model'); assert.equal(decides, 1, 'an unrecognized turn still gets the typed decision');
});

const turns = (n: number, chars = 900): TaiTurnV1[] => Array.from({ length: n }, (_, i) => (i % 2 === 0
  ? { id: `u${i}`, role: 'user', source: 'typed', recognizedOn: 'none', text: `Question ${i} ${'q'.repeat(chars)}`, status: 'final', startedAt: i, updatedAt: i, revisions: 0 }
  : { id: `a${i}`, role: 'assistant', responseId: `a${i}`, source: 'qwen-local', generatedText: `Answer ${i} ${'a'.repeat(chars)}`, delivery: 'heard' }) as unknown as TaiTurnV1);

await provesAsync({ ...C, id: 'v6863.latency.hybrid_summary_never_awaited_and_reused', evidence: 'production-behavior', sourceRef: 'hybridBrain.ts assisted() + summarizeInBackground' }, async () => {
  let summaries = 0, release: () => void = () => {};
  const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], respond: async () => 'apple',
    summarize: async () => { summaries++; await new Promise<void>(r => { release = r; }); return { summary: 'Earlier: the owner and TAI talked about mixing.', ms: 900 }; } };
  const seen: Array<TaiTurnV1[]> = [];
  const qwen = { source: 'qwen-local', label: 'q', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, respond: async (_t: string, c: { history?: TaiTurnV1[] }) => { seen.push(c.history ?? []); return 'qwen'; } };
  // v6.8.8.11 s3 (Gate B, rule 19): the summary stands for older turns at 6,000 characters for the model on this Mac; a cloud's window holds more.
  const brain = createHybridBrain({ qwen: qwen as never, apple: apple as never, historyRoute: () => 'qwen', route: async () => ({ decisionId: 'd', answer: 'qwen', tier: 'rules', reason: 'test' }) });
  await brain.prepare(new AbortController().signal);
  const routes: Array<Record<string, unknown>> = [];
  const h1 = turns(ASSIST_COMPACTION.minTurns + 4);
  const t0 = Date.now();
  await brain.respond('next question', { history: h1, onRoute: (r: Record<string, unknown>) => routes.push(r) } as never);
  assert.ok(Date.now() - t0 < 300, 'the turn did not wait for Apple’s summary');
  assert.equal(seen[0].length, h1.length, 'first long turn: the full history (the summary is being made)');
  assert.equal(summaries, 1);
  release(); await new Promise(r => setTimeout(r, 10));
  const h2 = [...h1, ...turns(2).map((t, i) => ({ ...t, id: `${t.id}-x${i}` }))] as TaiTurnV1[];
  await brain.respond('another', { history: h2, onRoute: (r: Record<string, unknown>) => routes.push(r) } as never);
  const used = seen[1];
  assert.equal(used[0].id, 'assist-summary', 'the cached summary replaced the turns it covers');
  assert.ok(used.length < h2.length);
  const assist = routes.flatMap(r => (r.assists as Array<Record<string, unknown>> | undefined) ?? []);
  assert.ok(assist.some(a => a.reused === true && a.awaited === false && typeof a.uncoveredTurns === 'number'), 'recorded as reused, never awaited');
});

await provesAsync({ ...C, id: 'v6863.latency.history_capped_by_size_and_prompt_receipt', evidence: 'production-behavior', sourceRef: 'qwenResponder.ts QWEN_HISTORY_BUDGET_CHARS + promptSections/cachedPromptTokens receipt' }, async () => {
  const identity = { id: 'mlx-community/Qwen3.5-4B-MLX-4bit', runtime: 'mlx-vlm', runtimeVersion: '0.7.8', configSha256: 'b'.repeat(64), fixture: false, contextTokens: 16384 };
  let sent: { messages: Array<{ role: string; content: string }> } | null = null;
  const fetchImpl = (async (url: string, init?: RequestInit) => {
    const path = String(url).replace('/launcher/tai/local/', '');
    if (path === 'status') return Response.json({ state: 'ready', health: { identity }, configured: { pythonExists: true, modelExists: true } });
    if (path === 'generate') {
      sent = JSON.parse(String(init!.body)); const id = (sent as unknown as { requestId: string }).requestId;
      return new Response([{ type: 'started', requestId: id, identity }, { type: 'context', requestId: id, promptTokens: 2100 }, { type: 'text', requestId: id, text: 'Done.' },
        { type: 'completed', requestId: id, metrics: { promptTokens: 2100, cachedPromptTokens: 1536, promptProcessingMs: 1400 } }].map(l => JSON.stringify(l)).join('\n') + '\n');
    }
    return Response.json({ ok: true }, { status: 202 });
  }) as typeof fetch;
  const q = createQwenResponder({ fetchImpl, systemPrompt: 'You are TAI.' });
  await q.prepare!(new AbortController().signal);
  const receipts: Array<Record<string, unknown>> = [];
  await q.respond('latest question', { history: turns(30, 1500), onReceipt: (r: Record<string, unknown>) => receipts.push(r) } as never);
  const hist = sent!.messages.slice(1, -1).reduce((n, m) => n + m.content.length, 0);
  assert.ok(hist <= QWEN_HISTORY_BUDGET_CHARS, `history ${hist} characters ≤ ${QWEN_HISTORY_BUDGET_CHARS}`);
  assert.equal(sent!.messages.at(-1)!.content, 'latest question', 'the current turn is never dropped');
  assert.notEqual(sent!.messages[1].role, 'assistant', 'whole turns are dropped (history starts with the owner)');
  const last = receipts.at(-1)!;
  assert.ok((last.historyBudgetDropped as number) > 0);
  assert.deepEqual(Object.keys(last.promptSections as object).sort(), ['contextChars', 'historyChars', 'memoryChars', 'personaChars', 'turnChars']);
  assert.equal(last.cachedPromptTokens, 1536, 'prompt tokens served by the prefix cache are on the receipt');
  assert.equal(last.promptTokens, 2100);
});

finishEvidenceSuite('v6.8.6.3 Gate A §3.5 — everyday latency');
