// v6.8.6.5 Gate 5 — live conversation beats background work (Astra PLAN03, R64-06 recall, TAI10 residual). Fake embedders,
// fake Apple, a temporary memory store. Deterministic ordering checks only; the timing numbers come from the owner's Mac
// (knowing-responsiveness probe). $0, no network, no paid fallback.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { withPriority, priorityStats, resetPriorityForTests, FAIRNESS_GRANTS } from '../../src/utils/knowing/workPriority';
import { ensureEmbeddings, semanticRank, setEmbedBackend, setEmbedderForTests } from '../../src/utils/embeddings';
import { actionRecords, recallFor } from '../../src/utils/tai/memory/withMemory';
import { createHybridBrain, ASSIST_COMPACTION } from '../../src/utils/tai/brains/hybridBrain';
import { createMemoryStore } from '../../scripts/tai-store/memory.mjs';
import type { TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'v6865.live_beats_background' };
const tick = (ms = 5) => new Promise(r => setTimeout(r, ms));
const gate = () => { let open!: () => void; const p = new Promise<void>(r => { open = r; }); return { p, open }; };

await provesAsync({ ...C, id: 'v6865.g5.interactive_first_fairness_and_cancel', evidence: 'production-behavior', sourceRef: 'knowing/workPriority.withPriority (per-resource queue)' }, async () => {
  resetPriorityForTests();
  const order: string[] = [];
  const hold = gate();
  const job = (name: string, prio: 'interactive' | 'background', wait?: Promise<void>, signal?: AbortSignal) => withPriority('res', prio, async () => { order.push(name); await (wait ?? tick(1)); return name; }, { signal });
  const running = job('bg-running', 'background', hold.p);
  const bg1 = job('bg1', 'background'), bg2 = job('bg2', 'background');
  const ia = job('ia', 'interactive');
  const ac = new AbortController();
  const cancelled = job('bg-cancelled', 'background', undefined, ac.signal);
  ac.abort();
  await assert.rejects(cancelled, (e: Error) => e.name === 'AbortError', 'a queued job leaves the queue when cancelled');
  hold.open();
  await Promise.all([running, bg1, bg2, ia]);
  assert.deepEqual(order, ['bg-running', 'ia', 'bg1', 'bg2'], 'the interactive job jumps the queued background jobs; nothing running is cut off');
  // Fairness: background still runs after a streak of interactive grants.
  resetPriorityForTests(); order.length = 0;
  const h2 = gate();
  const first = job('ia0', 'interactive', h2.p);
  const bg = job('bg', 'background');
  const ias = Array.from({ length: FAIRNESS_GRANTS + 2 }, (_, i) => job(`ia${i + 1}`, 'interactive'));
  h2.open(); await Promise.all([first, bg, ...ias]);
  assert.ok(order.indexOf('bg') <= FAIRNESS_GRANTS, `background ran within ${FAIRNESS_GRANTS} interactive grants: ${order.join(',')}`);
  const st = priorityStats('res');
  assert.equal(typeof st.interactiveWaitP95Ms, 'number'); assert.equal(st.queued, 0);
  // Separate resources never wait for each other.
  const h3 = gate(); const a = withPriority('A', 'background', () => h3.p);
  const b = await withPriority('B', 'interactive', async () => 'b');
  assert.equal(b, 'b'); h3.open(); await a;
});

await provesAsync({ ...C, id: 'v6865.g5.search_query_goes_before_indexing_batches', evidence: 'production-behavior', sourceRef: 'embeddings.embed → withPriority(browser-embedder): index batches background, query interactive' }, async () => {
  resetPriorityForTests(); setEmbedBackend('local');
  const calls: string[] = []; const first = gate(); let n = 0;
  setEmbedderForTests(async (inputs, backend) => { const tag = inputs.length === 1 && inputs[0] === 'live question' ? 'query' : `batch${++n}`; calls.push(tag); if (tag === 'batch1') await first.p; return inputs.map(() => new Array(384).fill(0.1)); });
  try {
    const records = Array.from({ length: 70 }, (_, i) => ({ id: `g5-${i}`, prompt: `background prompt ${i}` }));
    const indexing = ensureEmbeddings(records, '');
    while (!calls.length) await tick();   // v6.8.8.11 s4: the first batch is running, however busy the machine (a fixed 5 ms lost beside other tests)
    const ranking = semanticRank('live question', '', records.slice(0, 3));
    await tick(); first.open();
    await Promise.all([indexing, ranking]);
    assert.deepEqual(calls.slice(0, 3), ['batch1', 'query', 'batch2'], 'the query ran before the next indexing batch, and the running batch finished');
    assert.ok(calls.every(c => c === 'query' || c.startsWith('batch')), 'no other backend was used: no automatic paid fallback');
  } finally { setEmbedderForTests(null); }
});

await provesAsync({ ...C, id: 'v6865.g5.recall_bounded_wait_dedupe_and_index_yield', evidence: 'production-behavior', sourceRef: 'tai-store/memory.mjs search (queryWaitMs, embedQuery dedupe) + index yieldToQueries' }, async () => {
  const embeds: string[][] = []; let slowQuery = false;
  const embedder = { embed: async (texts: string[]) => { embeds.push(texts); if (slowQuery && texts.length === 1 && texts[0].startsWith('slow')) await tick(300); else await tick(2); return { model: 'apple-nl-fixture', vectors: texts.map(() => [1, 0, 0]) }; } };
  const store = createMemoryStore({ dir: mkdtempSync(join(tmpdir(), 'v6865-mem-')), embedder, queryWaitMs: 50, indexYieldMaxMs: 500 });
  try {
    store.setBackend('apple-nl');
    for (let i = 0; i < 3; i++) store.put({ text: `The owner likes synthetic fact ${i}`, kind: 'fact', source: 'owner' });
    await store.idle();
    // Bounded wait: a slow query embedding falls back to keyword and says so.
    slowQuery = true;
    const t0 = Date.now();
    const r = await store.search({ text: 'slow synthetic fact' });
    assert.ok(Date.now() - t0 < 250, `answered within the bound (${Date.now() - t0} ms)`);
    assert.equal(r.basis, 'fts5'); assert.equal(r.fallback, 'query-embedding-slow');
    slowQuery = false; await tick(320);
    // Deduplicated: two identical concurrent queries embed once.
    const before = embeds.length;
    await Promise.all([store.search({ text: 'same question' }), store.search({ text: 'same question' })]);
    assert.equal(embeds.slice(before).filter(t => t.length === 1 && t[0] === 'same question').length, 1);
    assert.equal(typeof store.status().priority.queryWaitP95Ms, 'number');
  } finally { store.close(); }
});

await provesAsync({ ...C, id: 'v6865.g5.verified_actions_looked_up_in_parallel_in_order', evidence: 'production-behavior', sourceRef: 'withMemory.actionRecords (Promise.all, order kept) + recallFor(signal)' }, async () => {
  const hits = Array.from({ length: 4 }, (_, i) => ({ memory: { id: `m${i}`, text: `Did thing ${i}.`, source: 'tai-verified', sourceRefs: [`activity:e${i}`], kind: 'fact' }, score: 1, basis: 'keyword' })) as never;
  let concurrent = 0, peak = 0;
  const entry = async (id: string) => { concurrent++; peak = Math.max(peak, concurrent); await tick(40); concurrent--; return { id, outcome: 'verified' } as never; };
  const out = await actionRecords(hits, { entry });
  assert.equal(peak, 4, 'all four lookups at once (was one after another)');
  assert.deepEqual(out.map(r => r.id), ['m0', 'm1', 'm2', 'm3'], 'order and provenance unchanged');
  // A cancelled turn passes its signal to the recall transport.
  let seen: AbortSignal | undefined;
  const ac = new AbortController(); ac.abort();
  await recallFor('what did I do', ac.signal, (async (_q: unknown, s?: AbortSignal) => { seen = s; return { basis: 'keyword', model: null, hits: [] }; }) as never);
  assert.equal(seen, ac.signal);
});

await provesAsync({ ...C, id: 'v6865.g5.background_summary_never_publishes_after_close', evidence: 'production-behavior', sourceRef: 'hybridBrain generation + summaryAbort (close)' }, async () => {
  resetPriorityForTests();
  const h = gate(); let summarySignal: AbortSignal | undefined; const seen: TaiTurnV1[][] = [];
  const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], respond: async () => 'apple',
    summarize: async (_t: string, s?: AbortSignal) => { summarySignal = s; await h.p; return { summary: 'LATE SUMMARY', ms: 1 }; } };
  const qwen = { source: 'qwen-local', label: 'q', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, respond: async (_t: string, c: { history?: TaiTurnV1[] }) => { seen.push(c.history ?? []); return 'qwen'; } };
  const brain = createHybridBrain({ qwen: qwen as never, apple: apple as never, route: async () => ({ decisionId: 'd', answer: 'qwen', tier: 'rules', reason: 't' }) });
  await brain.prepare(new AbortController().signal);
  const turns = Array.from({ length: ASSIST_COMPACTION.minTurns + 4 }, (_, i) => (i % 2 ? { id: `a${i}`, role: 'assistant', responseId: `a${i}`, source: 'qwen-local', generatedText: 'a'.repeat(900), delivery: 'heard' } : { id: `u${i}`, role: 'user', source: 'typed', recognizedOn: 'none', text: 'q'.repeat(900), status: 'final', startedAt: 0, updatedAt: 0, revisions: 0 }) as unknown as TaiTurnV1);
  await brain.respond('one', { history: turns } as never);
  await brain.close!();
  assert.equal(summarySignal?.aborted, true, 'cancellation reaches the summarizer');
  h.open(); await tick(10);
  await brain.prepare(new AbortController().signal);
  await brain.respond('two', { history: turns } as never);
  assert.notEqual(seen.at(-1)![0]?.id, 'assist-summary', 'the late summary was never published into the new session');
});

finishEvidenceSuite('v6.8.6.5 Gate 5 — live conversation beats background work (deterministic ordering)');
