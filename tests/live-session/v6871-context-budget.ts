// v6.8.7.1 Gate 4 (D5) — small context windows: the host does the remembering. The one packer (context/budget.ts), its
// shares and overflow order, exact-or-estimate counting, the derived budgets (memory, Apple catch-up, Qwen history), the
// hybrid brain's rolling summary (last 2 turns verbatim, refreshed every 4 turns, restrictions inherited), and the web
// reader's follow-ups and long-page summaries against the LocAI Browser twin. No real model; $0; nothing leaves.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { packContext, contextWindow, countTokens, setTokenCounter, sliceChars, sliceTokens, manifestLine, MIN_OUTPUT_TOKENS, QWEN_CONTEXT_TOKENS, type PackItem } from '../../src/utils/tai/context/budget';
import { noteAppleContextTokens } from '../../src/utils/tai/appleContext';
import { MEMORY_BUDGETS } from '../../src/utils/tai/memory/packer';
import { APPLE_CATCH_UP } from '../../src/utils/tai/brains/appleBrain';
import { QWEN_HISTORY_BUDGET_CHARS } from '../../src/utils/tai/qwenResponder';
import { createHybridBrain, ASSIST_COMPACTION } from '../../src/utils/tai/brains/hybridBrain';
import { withWebLookup, summaryRequest, summaryChunks, setWebEmbedderForTests, forgetWebDocsForTests, MAX_SUMMARY_CHUNKS, NOTES_INSTRUCTION, COMBINE_INSTRUCTION, WEB_INSTRUCTION } from '../../src/utils/tai/browser/webLookup';
import { setNativeTransportForTests, nativeConsentArm } from '../../src/utils/tai/nativeClient';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import type { TaiTurnRoute, TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { ttsLauncher } from '../support/v6861-tts-launcher';
import { startFixtureServer } from '../../scripts/tai-native/browser-fixtures.mjs';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never };
const chars = (n: number, c = 'x') => c.repeat(n);
setWebEmbedderForTests(null);

proves({ ...C, id: 'v6871.g4.windows_and_shares', evidence: 'production-behavior', sourceRef: 'budget.contextWindow / sliceTokens / sliceChars; appleContext.noteAppleContextTokens' }, () => {
  noteAppleContextTokens(null);
  assert.deepEqual(contextWindow('apple'), { route: 'apple', tokens: 4096, basis: 'fallback' }, 'nothing reported: the 4K fallback, said so');
  noteAppleContextTokens(8192);
  assert.deepEqual(contextWindow('apple'), { route: 'apple', tokens: 8192, basis: 'runtime-reported' });
  assert.deepEqual(contextWindow('qwen'), { route: 'qwen', tokens: QWEN_CONTEXT_TOKENS, basis: 'configured' });
  const w = contextWindow('apple');
  assert.equal(sliceTokens(w, 'task'), 655); assert.equal(sliceTokens(w, 'passages'), 3686); assert.equal(sliceTokens(w, 'memory'), 655); assert.equal(sliceTokens(w, 'history'), 1228); assert.equal(sliceTokens(w, 'output'), 1229);
  assert.equal(sliceTokens({ route: 'apple', tokens: 2048, basis: 'fallback' }, 'output'), MIN_OUTPUT_TOKENS, 'the output reserve is never under 512 tokens');
  // Derived budgets: memory (8%), Apple's catch-up (15%), Qwen's history (15%) all come from the one packer.
  assert.equal(MEMORY_BUDGETS.compact.chars, sliceChars('apple', 'memory')); assert.equal(MEMORY_BUDGETS.full.chars, sliceChars('qwen', 'memory'));
  assert.equal(APPLE_CATCH_UP.maxChars, sliceChars('apple', 'history'));
  assert.equal(QWEN_HISTORY_BUDGET_CHARS, sliceChars('qwen', 'history'));
  noteAppleContextTokens(null);
  assert.equal(MEMORY_BUDGETS.compact.chars, sliceChars('apple', 'memory'), 'read each time: Apple\'s window can be reported after start');
});

proves({ ...C, id: 'v6871.g4.counts_exact_or_estimate', evidence: 'production-behavior', sourceRef: 'budget.countTokens / setTokenCounter / manifest.counting' }, () => {
  assert.deepEqual(countTokens(chars(300), 'apple'), { tokens: 100, exact: false });
  setTokenCounter('apple', t => t.length / 4);
  assert.deepEqual(countTokens(chars(300), 'apple'), { tokens: 75, exact: true });
  assert.equal(packContext({ route: 'apple', instructions: 'i', message: 'm' }).manifest.counting, 'exact');
  setTokenCounter('apple', () => null);
  const m = packContext({ route: 'apple', instructions: 'i', message: 'm' }).manifest;
  assert.equal(m.counting, 'estimate', 'a counter that cannot count makes the whole manifest an estimate'); assert.match(manifestLine(m), /\(estimated: characters ÷ 3\)/);
  setTokenCounter('apple', null);
});

proves({ ...C, id: 'v6871.g4.slices_and_overflow_order', evidence: 'production-behavior', sourceRef: 'budget.packContext' }, () => {
  noteAppleContextTokens(8192);
  // Passages over 45%: lowest-ranked dropped. History: last 2 verbatim, then the summary, then older turns.
  const passages: PackItem[] = Array.from({ length: 10 }, (_, i) => ({ id: `W${i + 1}`, rank: i, text: chars(1500) }));
  const history: PackItem[] = [{ id: 'assist-summary', kind: 'summary', text: chars(900) }, ...Array.from({ length: 10 }, (_, i) => ({ id: `t${i}`, text: chars(600) }))];
  const p = packContext({ route: 'apple', instructions: chars(1200), task: chars(3000), passages, memory: [{ id: 'm1', text: chars(300) }], history, message: 'how long is it?' });
  assert.deepEqual(p.passages.map(x => x.id), ['W1', 'W2', 'W3', 'W4', 'W5', 'W6', 'W7'], '3,686 tokens of passages: the best 7 of 500 each');
  assert.ok(p.manifest.omitted.filter(o => o.reason === 'passage-budget').map(o => o.id).join() === 'W8,W9,W10');
  assert.deepEqual(p.history.map(h => h.id), ['assist-summary', 't6', 't7', 't8', 't9'], 'last 2 verbatim + the summary, then newer turns while they fit; order kept');
  assert.equal(p.task.length <= 655 * 3, true); assert.equal(p.manifest.truncated[0]?.id, 'task', 'the task projection is cut to its share, never dropped');
  assert.equal(p.manifest.overBudget, false); assert.equal(p.manifest.windowTokens, 8192); assert.equal(p.manifest.windowBasis, 'runtime-reported');
  // Overflow (huge instructions): passages go first, then the oldest history, then memory; instructions, task and reserve stay.
  const o = packContext({ route: 'apple', instructions: chars(14000), task: 'task', passages, memory: [{ id: 'm1', text: chars(300) }], history, message: 'q' });
  const order = o.manifest.omitted.filter(x => x.reason === 'overflow').map(x => x.id);
  assert.ok(order.indexOf('W1') < order.indexOf('assist-summary') || !order.includes('assist-summary'), 'passages before history');
  assert.ok(o.passages.length === 0 || o.history.length > 0, 'history goes only after every passage');
  assert.equal(o.task, 'task'); assert.ok(o.manifest.totalTokens + o.manifest.outputReserve <= 8192, 'the output reserve was never given away');
  // Nothing can fit: said, never silently sent.
  assert.equal(packContext({ route: 'apple', instructions: chars(30000), message: 'q' }).manifest.overBudget, true);
  noteAppleContextTokens(null);
});

await provesAsync({ ...C, id: 'v6871.g4.twenty_turns_turn_two_kept_by_summary_with_its_restrictions', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'hybridBrain assisted(): ASSIST_COMPACTION (keepRecent 2, refreshEvery 4) → summary turn with inherited restrictedSources → Qwen history' }, async () => {
  assert.equal(ASSIST_COMPACTION.keepRecent, 2); assert.equal(ASSIST_COMPACTION.refreshEvery, 4);
  let summaries = 0; const given: string[] = [];
  const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], respond: async () => 'apple',
    summarize: async (transcript: string) => { summaries++; given.push(transcript); return { summary: 'Turn two: the owner said the gate code is ZEBRA-42 (from Mail).', ms: 5 }; } };
  const seen: TaiTurnV1[][] = [];
  const qwen = { source: 'qwen-local', label: 'q', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, respond: async (_t: string, c: { history?: TaiTurnV1[] }) => { seen.push(c.history ?? []); return 'qwen'; } };
  // v6.8.8.11 s3 (Gate B, rule 19): the summary stands for older turns at 6,000 characters for the model on this Mac; a cloud's window holds more.
  const brain = createHybridBrain({ qwen: qwen as never, apple: apple as never, historyRoute: () => 'qwen', route: async () => ({ decisionId: 'd', answer: 'qwen', tier: 'rules', reason: 'test' }) });
  await brain.prepare(new AbortController().signal);
  const long = (i: number) => `turn ${i} ${'detail '.repeat(80)}`;
  const turns = (n: number): TaiTurnV1[] => Array.from({ length: n }, (_, i) => (i % 2
    ? { id: `a${i}`, role: 'assistant', responseId: `a${i}`, source: 'qwen-local', generatedText: long(i), heardText: long(i), heardBasis: 'text-shown', delivery: 'delivered', startedAt: i, updatedAt: i, ...(i === 3 ? { route: { answeredBy: 'qwen', restrictedSources: ['mail'] } } : {}) }
    : { id: `u${i}`, role: 'user', source: 'typed', recognizedOn: 'none', text: i === 2 ? 'Read my mail: what is the gate code?' : long(i), status: 'final', startedAt: i, updatedAt: i, revisions: 0, ...(i === 2 ? { restrictedSources: ['mail'] } : {}) })) as unknown as TaiTurnV1[];
  await brain.respond('q1', { turnIndex: 20, history: turns(20), onRoute: () => {} } as never);
  await new Promise(r => setTimeout(r, 20));
  assert.equal(summaries, 1, 'the summary is written in the background, not awaited by the turn');
  assert.match(given[0], /gate code/, 'turn 2 is in what the summarizer was given');
  await brain.respond('what was the gate code from earlier?', { turnIndex: 21, history: turns(21), onRoute: () => {} } as never);
  const used = seen.at(-1)!;
  assert.equal(used[0].id, 'assist-summary'); assert.match((used[0] as { text: string }).text, /ZEBRA-42/, 'turn 2 survives 20 turns through the host-kept summary');
  assert.deepEqual((used[0] as { restrictedSources?: string[] }).restrictedSources, ['mail'], 'the summary inherits the Mail restriction of the turns it covers');
  assert.ok(used.length <= 1 + ASSIST_COMPACTION.refreshEvery + ASSIST_COMPACTION.keepRecent, 'summary + uncovered + the last 2 verbatim');
  await brain.respond('q3', { turnIndex: 23, history: turns(23), onRoute: () => {} } as never);
  await new Promise(r => setTimeout(r, 20));
  assert.equal(summaries, 1, 'fewer than 4 new turns: the summary is not rewritten');
  await brain.respond('q4', { turnIndex: 25, history: turns(25), onRoute: () => {} } as never);
  await new Promise(r => setTimeout(r, 20));
  assert.equal(summaries, 2, '4 more turns: rewritten, continuing from the earlier summary');
  assert.match(given[1], /^Earlier summary/);
});

proves({ ...C, id: 'v6871.g4.summary_requests_and_chunks', evidence: 'production-behavior', sourceRef: 'webLookup.summaryRequest / summaryChunks' }, () => {
  assert.deepEqual(summaryRequest('summarize this page'), { url: null });
  assert.deepEqual(summaryRequest('TAI, summarise https://example.org/a'), { url: 'https://example.org/a' });
  assert.deepEqual(summaryRequest('sum up bbc.co.uk/news'), { url: 'https://bbc.co.uk/news' });
  assert.equal(summaryRequest('summarize my day'), undefined, 'not a page: not this path');
  const text = Array.from({ length: 200 }, (_, i) => `Paragraph ${i}. ${'words '.repeat(50)}`).join('\n');
  const parts = summaryChunks(text);
  assert.ok(parts.length <= MAX_SUMMARY_CHUNKS && parts.length >= 10); assert.equal(parts.join('\n').replace(/\s+/g, ' ').trim(), text.replace(/\s+/g, ' ').trim());
});

await provesAsync({ ...C, id: 'v6871.g4.follow_ups_rerank_and_long_pages_noted_then_combined', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'withWebLookup → followUp (rankWebPassages on cached pages) / summarizeDoc (withPriority background notes → combine) → LocAI Browser twin' }, async () => {
  const fixtures = await startFixtureServer();
  const L = await ttsLauncher('all-downloaded', { LOCAI_BROWSER_FIXTURES: '1', LOCAI_WEB_FIXTURE_ENGINES: fixtures.engineBase });
  // v6.8.8.7 s3 F6: his words as heard are never searched; the stand-in model writes the search (his words, the question mark off).
  const writes = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const body = init?.body && /\/tai\/native\/invoke$/.test(String(input)) ? JSON.parse(String(init.body)) : null;
    if (body?.op === 'decide' && body.args?.schema?.name === 'TaiSearchQuery') { const said = /ty's message now:\s*([\s\S]*)$/i.exec(String(body.args.prompt))?.[1]?.trim() ?? ''; return new Response(`${JSON.stringify({ t: 'result', result: { values: { search: true, query: said.replace(/[?!.\s]+$/, '') }, ms: 5 } })}\n`); }
    return L.fetcher(input, init);
  }) as typeof fetch;
  setNativeTransportForTests(writes); forgetWebDocsForTests();
  const calls: Array<{ text: string; c: TaiResponderContext }> = []; let continues = true;
  const brain = { source: 'qwen-local', label: 'q', respond: async (text: string, c: TaiResponderContext) => { calls.push({ text, c });
    // v6.8.8.2 Gate F (F1): the pages are reused only when the typed decision says the turn continues their topic; this stand-in is the brain whose decision said so (`continues`).
    if (continues && c.webFollowUp && !c.hostData) { const f = await c.webFollowUp(); if (f != null) return f; }
    return c.hostRead === NOTES_INSTRUCTION ? 'a note' : c.hostRead === COMBINE_INSTRUCTION ? 'The page is about the fixture.' : c.hostData ? 'From the pages [W1].' : 'model'; } } as unknown as TaiResponder;
  const web = withWebLookup(brain);
  const routes: TaiTurnRoute[] = [];
  const ctx = (history: TaiTurnV1[] = []) => ({ turnIndex: 1, sessionId: 's4', history, onText: () => {}, onRoute: (r: TaiTurnRoute) => routes.push(r) } as TaiResponderContext);
  try {
    await nativeConsentArm('browser-read', { standing: true });
    await web.respond('lumen bridge', ctx()); await calls.at(-1)!.c.freshLookup!({ needsFreshInformation: true } as never);   // 6B C1: the decision's fresh field starts the lookup
    const fetchedBefore = fixtures.hits.filter(h => h.startsWith('/news-')).length;
    const webReply = { id: 'a1', role: 'assistant', route: { answeredBy: 'qwen', intent: 'web' } } as unknown as TaiTurnV1;
    const out = await web.respond('how long is the bridge?', ctx([webReply]));
    assert.match(out, /^From the pages \[W1\]\./); assert.doesNotMatch(out, /Sources:/, 'v6.8.7.3 D5: sources are pills on the route, not text');
    assert.ok(routes.some(r => (r.webLookup?.sources.length ?? 0) >= 1), 'the follow-up carries its sources for the pills');
    assert.equal(fixtures.hits.filter(h => h.startsWith('/news-')).length, fetchedBefore, 'a follow-up re-ranks the pages already read: nothing fetched again');
    assert.match(calls.at(-1)!.c.hostData!.text, /840 metres long/, 'the passage that answers the new question comes first');
    assert.equal(calls.at(-1)!.c.hostRead, WEB_INSTRUCTION);
    assert.ok(routes.some(r => r.contextManifest?.route === 'apple' && r.contextManifest.counting === 'estimate'), 'the packer\'s manifest is on the turn, marked estimate');
    const n = calls.length;
    assert.equal(await web.respond('how long is the bridge?', ctx()), 'model', 'not right after a web answer: answered as usual');
    assert.equal(await web.respond('what is 2 + 2?', ctx([webReply])), 'model', 'nothing in the pages answers it: answered as usual');
    assert.equal(calls.length, n + 2);
    // A long page: at most 12 parts, each noted in the background lane, then combined; the page is the reply's source pill.
    const s = await web.respond(`summarize ${fixtures.url('article-long')}`, ctx());
    const notes = calls.filter(x => x.c.hostRead === NOTES_INSTRUCTION), combine = calls.filter(x => x.c.hostRead === COMBINE_INSTRUCTION);
    assert.ok(notes.length >= 2 && notes.length <= 12, `${notes.length} parts`); assert.equal(combine.length, 1);
    assert.ok(notes.every(x => x.c.toolScope === 'none' && x.c.onText === undefined), 'notes are background work: tools off, nothing spoken');
    assert.match(combine[0].c.hostData!.text, /^Notes on "The long fixture article", part by part/);
    assert.equal(s, 'The page is about the fixture.', 'v6.8.7.3 D5: no address in the reply text');
    assert.ok(routes.some(r => r.webLookup?.sources.some(x => /^http:\/\/127\.0\.0\.1:\d+\/article-long\.html$/.test(x.url) && x.title === 'The long fixture article')), 'the page is the reply\'s source pill');
    assert.doesNotMatch(s, /longer than LocAI reads/, 'not cut: nothing said about cutting');
    assert.match(await web.respond('summarize this page', ctx()), /^The page is about the fixture\./, '"this page" is the page last read in this conversation');
  } finally { setNativeTransportForTests(null); forgetWebDocsForTests(); await L.close(); await fixtures.close(); }
});

finishEvidenceSuite('v6.8.7.1 Gate 4 context budget (one packer; rolling summary; follow-ups and long pages on the twin)');
