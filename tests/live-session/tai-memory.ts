// v6.8.5 M7 — TAI's memory out of the browser, end to end: launcher routes and node:sqlite store, apple-nl embeddings
// through the fixture LocAI Senses under the Language consent, the learner on owner turns, the one-time import from the
// browser's IndexedDB copy (which stays untouched), memory surviving the browser's data being cleared, budgeted packing,
// and recall reaching the real Qwen request and the Apple prompt in all three local options. $0, loopback only.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createTaiServices } from '../../scripts/locai-tai-services.mjs';
import { setNativeTransportForTests, nativeConsentArm, nativeConsentDisarm } from '../../src/utils/tai/nativeClient';
import { setMemoryTransportForTests, memoryList, memoryStatus, memorySearch, learnedLog, memoryRemove, memoryUpdate, memoryPut } from '../../src/utils/tai/memory/client';
import { learnFromOwnerText, learnFromTurn } from '../../src/utils/tai/memory/learner';
import { createMemoryObserver, SPOKEN_TURN_SETTLE_MS } from '../../src/utils/tai/memory/observer';
import { importBrowserMemory, browserMemorySources } from '../../src/utils/tai/memory/importer';
import { packMemory, MEMORY_BUDGETS } from '../../src/utils/tai/memory/packer';
import { withMemory, recallFor } from '../../src/utils/tai/memory/withMemory';
import { runMemoryCommand, readMemory, clearMemory, SHARED_MEMORY_FILE, PROVIDER_MEMORY_FILE } from '../../src/utils/memoryTool';
import { createQwenResponder } from '../../src/utils/tai/qwenResponder';
import { createAppleBrain } from '../../src/utils/tai/brains/appleBrain';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import { asQwenBrain } from '../../src/utils/tai/brains/qwenBrain';
import { checksForLoop, runCheck } from '../../src/utils/tai/acceptance';
import type { MemoryHit, TaiMemory } from '../../src/utils/tai/contracts';
import type { TaiTurnRoute } from '../../src/utils/tai/sessionProtocol';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

// v6.8.8.4 Gate A3: a spoken turn's lesson waits SPOKEN_TURN_SETTLE_MS; the cases shorten that wait (keyed on its exact value) and then await it.
const realSetTimeout = globalThis.setTimeout;
(globalThis as { setTimeout: unknown }).setTimeout = ((f: () => void, ms?: number, ...a: unknown[]) => realSetTimeout(f, ms === SPOKEN_TURN_SETTLE_MS ? 5 : ms, ...a)) as typeof setTimeout;
const afterSettle = () => new Promise<void>(r => realSetTimeout(r, 60));   // past the shortened wait and the lesson's own tick

const tai = createTaiServices({ selfRoot: process.cwd(), envValue: (k: string) => (k === 'LOCAI_TAI_NATIVE_FIXTURE' ? '1' : undefined), platform: 'linux' });
const server = createServer(async (req, res) => { const url = new URL(req.url || '/', 'http://127.0.0.1'); const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); }; if (!(await tai.handle(url, req, json, res))) json(404, {}); });
await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
const port = (server.address() as { port: number }).port;
const toLauncher = ((input: string, init?: RequestInit) => fetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`), init)) as typeof fetch;
setNativeTransportForTests(toLauncher); setMemoryTransportForTests(toLauncher);
const idle = () => tai.memory().idle();

// The real Qwen responder against a mocked local Qwen service: the request body is captured, nothing is inferred.
const identity = { id: 'mlx-community/Qwen3.5-4B-MLX-4bit', runtime: 'mlx-vlm', runtimeVersion: '0.7.8', configSha256: 'a'.repeat(64), contextTokens: 16384, fixture: false };
const qwenRequests: Array<{ messages: Array<{ role: string; content: string }> }> = [];
const qwenFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const path = String(input), body = init?.body ? JSON.parse(String(init.body)) : {};
  const json = (x: unknown) => new Response(JSON.stringify(x), { headers: { 'Content-Type': 'application/json' } });
  if (path.endsWith('/status')) return json({ state: 'ready', configured: { pythonExists: true, modelExists: true }, health: { identity } });
  if (path.endsWith('/launch') || path.endsWith('/stop') || path.endsWith('/cancel') || path.endsWith('/prime')) return json({ ok: true });   // v6.8.7.4 D2: the warm-up prime is not a turn
  qwenRequests.push(body);
  // The real worker's message rule (scripts/locai-qwen-worker.py), applied here so a request it would refuse fails here too.
  const bad = (body.messages ?? []).findIndex((m: { role: string }, i: number) => m.role === 'system' && i !== 0);
  if (bad >= 0) return new Response(JSON.stringify({ error: 'Only one leading system instruction is allowed.' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
  return new Response(new ReadableStream({ start(c) { const e = (p: Record<string, unknown>) => c.enqueue(new TextEncoder().encode(JSON.stringify({ ...p, requestId: body.requestId }) + '\n'));
    e({ type: 'started', identity }); e({ type: 'text', text: 'Pixel.' }); e({ type: 'metrics', outputTokens: 2, promptTokens: 40 }); e({ type: 'completed', metrics: { completionMs: 3 } }); c.close(); } }), { headers: { 'Content-Type': 'application/x-ndjson' } });
}) as typeof fetch;
// The mock's rule is the worker's rule: if the worker changes it, this fails.
assert.match(readFileSync(join(process.cwd(), 'scripts/locai-qwen-worker.py'), 'utf8'), /m\["role"\] == "system" and i != 0\):\s*\n\s*raise WorkerError\("messages", "Only one leading system instruction is allowed\."\)/);
// v6.8.7.4 D2: recalled memory is per-turn DATA: Qwen reads it in the final user message, after LocAI's turn note (the system
// message holds only the fixed and slow layers).
const memoryIn = (msgs: Array<{ role: string; content: string }>) => { const m = msgs.at(-1); return m?.role === 'user' && /What you remember about Ty/.test(m.content) ? m.content : ''; };

try {
  await provesAsync({ claim: ['v685.memory_store', 'v685.memory_embeddings'], id: 'v685.m7.launcher_memory_with_apple_nl_embeddings', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'memory/client → /tai/memory/* → createMemoryStore → embedder → consent(language) → supervisor → fixture language.embed' }, async () => {
    const st = await memoryStatus();
    assert.equal(st.manifest.location, 'launcher'); assert.equal(st.manifest.authority, 'canonical'); assert.equal(st.manifest.embedding?.backend, 'apple-nl');
    const { memory } = await memoryPut({ text: 'The studio cat is named Pixel.', kind: 'fact', source: 'owner', sourceRefs: [] });
    await memoryPut({ text: 'Quarterly tax filings are due in April.', kind: 'fact', source: 'owner', sourceRefs: [] });
    await idle();
    const s = await memoryStatus();
    assert.match(String(s.manifest.embedding?.model), /^apple-nl\/sentence\/en\//); assert.equal(s.pending, 0);
    const r = await memorySearch({ text: 'what is the studio cat called', limit: 5 });
    assert.equal(r.basis, 'embedding'); assert.equal(r.hits[0].memory.id, memory.id);
    // The Language consent governs the embedding too: turned off, search still works by keyword and says so.
    await nativeConsentDisarm('language');
    const kw = await memorySearch({ text: 'studio cat', limit: 5 });
    assert.equal(kw.basis, 'keyword'); assert.equal(kw.hits[0].memory.id, memory.id);
    await nativeConsentArm('language');
  });

  await provesAsync({ claim: ['v685.memory_learned'], id: 'v685.m7.tai_learned_log_with_correct_and_delete', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'learner.learnFromOwnerText/learnFromTurn → /tai/memory/put (tai-learned) → learned log; memoryUpdate / memoryRemove; observer on user.final in live local modes only' }, async () => {
    assert.deepEqual(learnFromOwnerText('Remember that the vocal booth mic is an SM7B.'), { text: 'Ty said: "the vocal booth mic is an SM7B"', kind: 'fact' });
    assert.deepEqual(learnFromOwnerText('Please call me Ty'), { text: "Ty's name is Ty.", kind: 'person' });
    assert.deepEqual(learnFromOwnerText('I prefer short answers in the morning'), { text: 'Ty prefers short answers in the morning.', kind: 'preference' });
    for (const t of ['What should I remember for the gig?', 'Can you call me later?', 'remember', 'The mix sounds muddy.']) assert.equal(learnFromOwnerText(t), null, t);
    const learned = await learnFromTurn('u7', 'Hey TAI, remember that the session starts at 7pm.');
    assert.ok(learned && learned.source === 'tai-learned' && /7pm/.test(learned.text));
    assert.equal(await learnFromTurn('u8', 'Hey TAI, remember that the session starts at 7pm.'), null, 'the same lesson is not stored twice');
    const fixed = await memoryUpdate(learned!.id, { text: 'Ty said: "the session starts at 8pm"' });
    assert.match(fixed.text, /8pm/);
    const log = await learnedLog(10);
    assert.equal(log[0].action, 'corrected'); assert.match(String(log[0].before), /7pm/); assert.equal(log.find(l => l.action === 'learned')?.turnRef, 'u7');
    assert.equal(await memoryRemove(learned!.id), true);
    assert.ok((await learnedLog(10)).every(l => l.memoryId !== learned!.id || (l.before === null && l.after === null)), 'a deletion scrubs the text from the log');
    // The observer learns only from live local sessions' finished owner turns.
    const lessons: string[] = [];
    const obs = createMemoryObserver(async (_id, text) => { lessons.push(text); return null; });
    const ev = (mode: string, text: string, turnId: string) => obs.observe({ type: 'user.final', at: 1, epoch: 1, turnId, text, source: 'apple-transcribed' } as never, { mode, turns: [] } as never);
    ev('qwen-apple', 'remember that the drummer is Sam', 't1'); ev('fixture', 'remember that rehearsal is fake', 't2'); ev('text', 'remember notes only', 't3'); ev('qwen-apple', 'remember that the drummer is Sam', 't1');
    assert.deepEqual(lessons, [], 'a spoken turn is not learned at once (it waits SPOKEN_TURN_SETTLE_MS)');
    await afterSettle();
    assert.deepEqual(lessons, ['remember that the drummer is Sam'], 'not from rehearsals or notes; each turn once');
  });

  await provesAsync({ claim: ['v685.memory_store', 'v685.memory_import'], id: 'v685.m7.import_from_indexeddb_survives_clearing_browser_data', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'importer.importBrowserMemory reads memoryTool (IndexedDB) → /tai/memory/import; browser copy unchanged; clearMemory() (site data cleared) leaves TAI memory intact' }, async () => {
    await runMemoryCommand({ command: 'create', path: SHARED_MEMORY_FILE, file_text: '- Ty mixes in Logic Pro.\n\n- The studio is in Nashville.' }, { by: 'Claude', surface: 'chat' } as never);
    await runMemoryCommand({ command: 'create', path: PROVIDER_MEMORY_FILE.Qwen, file_text: '- Ty likes short spoken answers.' }, { by: 'Qwen', surface: 'chat' } as never);
    await runMemoryCommand({ command: 'create', path: PROVIDER_MEMORY_FILE.Grok, file_text: '- Grok-only scratch note.' }, { by: 'Grok', surface: 'chat' } as never);
    const before = await readMemory(SHARED_MEMORY_FILE);
    assert.deepEqual((await browserMemorySources()).map(s => s.path).sort(), [PROVIDER_MEMORY_FILE.Qwen, SHARED_MEMORY_FILE].sort(), "TAI's sources: the shared and Qwen files, not other models' own files");
    const r = await importBrowserMemory();
    assert.equal(r.imported, 3); assert.equal(r.files, 2);
    assert.equal((await importBrowserMemory()).imported, 0, 'idempotent');
    assert.equal(await readMemory(SHARED_MEMORY_FILE), before, 'the browser copy is never written: it stays the rollback view');
    const imported = (await memoryList()).filter(m => m.source === 'imported').map(m => m.text).sort();
    assert.deepEqual(imported, ['The studio is in Nashville.', 'Ty likes short spoken answers.', 'Ty mixes in Logic Pro.']);
    // Clearing Chrome's site data removes the browser copy, not TAI's memory.
    await clearMemory();
    assert.equal(await readMemory(SHARED_MEMORY_FILE), '');
    const after = await memorySearch({ text: 'where is the studio', limit: 3 });
    assert.ok(after.hits.some(h => /Nashville/.test(h.memory.text)), 'TAI still remembers after the browser data is gone');
    assert.ok((await memoryStatus()).import?.imported === 3);
  });

  proves({ claim: ['v685.memory_packing'], id: 'v685.m7.budgeted_packing_per_brain', evidence: 'production-behavior', sourceRef: 'packer.packMemory compact (Apple) and full (Qwen)' }, () => {
    const hits: MemoryHit[] = Array.from({ length: 20 }, (_, i) => ({ memory: { id: `m${i}`, text: `Memory ${i}: ${'detail '.repeat(20)}`, kind: 'fact', source: 'owner', createdAt: 0, updatedAt: 0, sourceRefs: [] } as TaiMemory, score: 1 - i / 40, basis: 'embedding' }));
    const compact = packMemory(hits, 'compact', 'embedding'), full = packMemory(hits, 'full', 'embedding');
    assert.ok(compact.chars <= MEMORY_BUDGETS.compact.chars && compact.ids.length <= MEMORY_BUDGETS.compact.items);
    assert.ok(full.chars <= MEMORY_BUDGETS.full.chars && full.ids.length <= MEMORY_BUDGETS.full.items);
    assert.ok(full.ids.length > compact.ids.length);
    assert.deepEqual(compact.ids, full.ids.slice(0, compact.ids.length), 'the same best memories, fewer for Apple');
    assert.deepEqual(packMemory([], 'full'), { text: '', ids: [], chars: 0, basis: 'none' });
  });

  await provesAsync({ claim: ['v685.memory_recall_all_brains'], id: 'v685.m7.three_local_options_recall_the_same_fact', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'withMemory(recallFor → /tai/memory/search) → qwenResponder system message (mocked Qwen wire) | appleBrain prompt (fixture appleModel) | hybridBrain → both; route.memory counts' }, async () => {
    const q = 'What is the name of the studio cat?';
    // Qwen + Apple voice (control): the real Qwen request carries the memory.
    const control = withMemory(createQwenResponder({ fetchImpl: qwenFetch }));
    await control.prepare!(new AbortController().signal);
    await control.respond(q, { turnIndex: 1 });
    assert.match(memoryIn(qwenRequests.at(-1)!.messages), /Pixel/, 'control: Qwen reads the memory');
    // Apple Intelligence on-device: the prompt to Apple's model carries the compact memory.
    const apple = withMemory(createAppleBrain({ sessionPrefix: 'mem' }));
    await apple.prepare!(new AbortController().signal);
    const routes: TaiTurnRoute[] = [];
    const appleOut = await apple.respond(q, { turnIndex: 1, onRoute: r => routes.push(r) });
    assert.match(appleOut, /Pixel/, 'Apple-only: the fixture echoes the prompt it received, which held the memory');
    assert.ok((routes[0].memory?.recalled ?? 0) >= 1); assert.equal(routes[0].memory?.basis, 'embedding'); assert.ok(!JSON.stringify(routes).includes('Pixel'), 'the route keeps a count, not the memory');
    await apple.close!();
    // Qwen + Apple Intelligence: whichever brain answers reads the same memory.
    for (const answer of ['apple', 'qwen'] as const) {
      const hybrid = withMemory(createHybridBrain({ qwen: asQwenBrain(createQwenResponder({ fetchImpl: qwenFetch })), apple: createAppleBrain({ sessionPrefix: `memh-${answer}` }), route: async () => ({ decisionId: 'd', answer, tier: 'rules', reason: 't', intent: 'quick-fact' }) }));
      await hybrid.prepare!(new AbortController().signal);
      const n = qwenRequests.length;
      const out = await hybrid.respond(q, { turnIndex: 1 });
      if (answer === 'apple') assert.match(out, /Pixel/, 'hybrid, Apple answering');
      else { assert.equal(qwenRequests.length, n + 1); assert.match(memoryIn(qwenRequests.at(-1)!.messages), /Pixel/, 'hybrid, Qwen answering'); }
      await hybrid.close!();
    }
    // Nothing recalled: the turn is unchanged.
    const none = await recallFor('zzzz qqqq');
    assert.equal(none, null);
    await control.respond('zzzz qqqq', { turnIndex: 2 });
    assert.equal(memoryIn(qwenRequests.at(-1)!.messages), '', 'nothing recalled: the control request is exactly as before M7');
    assert.equal(qwenRequests.at(-1)!.messages.filter(m => m.role === 'system').length, 1);
    // Gate C: every request the worker would see has one system message, first. v6.8.7.4 D2: memory is per-turn data in the
    // final user message, after LocAI's turn note and before the owner's words; the system message is the same either way.
    for (const r of qwenRequests) { assert.equal(r.messages[0].role, 'system'); assert.equal(r.messages.filter(m => m.role === 'system').length, 1); }
    const recalled = qwenRequests.find(r => /What you remember about Ty/.test(r.messages.at(-1)!.content))!;
    const last = recalled.messages.at(-1)!.content;
    assert.ok(last.indexOf('What you remember about Ty') > 0 && last.indexOf('What you remember about Ty') < last.indexOf('Ty asks:'), 'the note comes first, memory after it, then the owner\'s words');
    assert.ok(qwenRequests.every(r => r.messages[0].content === qwenRequests[0].messages[0].content), 'memory never changes the system message');
  });

  await provesAsync({ claim: ['v685.memory_store', 'v685.acceptance_report'], id: 'v685.m7.loop_c_memory_check', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'acceptance memory-store → memoryPut → recallFor → fixture appleModel → (Qwen not running) → memoryRemove' }, async () => {
    const rec = await runCheck(checksForLoop('C').find(c => c.id === 'memory-store')!);
    assert.equal(rec.metrics?.packedForApple, true); assert.equal(rec.metrics?.packedForQwen, true); assert.equal(rec.metrics?.appleRecalled, true);
    assert.equal(rec.metrics?.deleted, true); assert.equal(rec.metrics?.goneAfterDelete, true);
    assert.equal(rec.metrics?.qwenRecalled, 'not-running'); assert.equal(rec.status, 'needs-owner'); assert.match(rec.detail, /Not checked for Qwen/);
    assert.ok(!(await memoryList()).some(m => /memory smoke/.test(m.text)), 'the test memory is gone');
  });
} finally { setNativeTransportForTests(null); setMemoryTransportForTests(null); await tai.native.shutdown(); tai.shutdown(); await new Promise<void>(r => server.close(() => r())); }

finishEvidenceSuite('v6.8.5 M7 TAI memory: launcher store, apple-nl, learner, import, recall in every local option');
