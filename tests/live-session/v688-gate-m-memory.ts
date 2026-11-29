// v6.8.8 Gate M — TAI's memory learns only from Ty. $0, no model, no network beyond loopback.
// Item 1: scripted windows. Cause (Ty's transcripts of 2026-11-21): the noticer kept the speed check's sentence 16 as Ty's
// own words; nothing marked a scripted conversation. A window (who opened it, when; timestamps only) refuses noticing,
// reinforcement and TAI's own puts for a conversation that started inside it, never Ty's own actions; the memory probe's
// marked records stay exempt; an open window closes itself after two hours; each refusal is one "TAI learned" line.
// Item 2: the forget button forgets everything TAI picked up by himself (any tier, summaries included), counted first.
// Item 3: route.memory carries each recalled memory's raw similarity, in the same order as its ids.
// The production launcher store (node:sqlite, temp folder), the launcher's own route handler on loopback, the production
// observer, speed check and withMemory with recording stand-ins for the model and the conversation.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createMemoryStore, SCRIPTED_MAX_MS, SCRIPTED_SKIPPED, PROBE_MARKER } from '../../scripts/tai-store/memory.mjs';
import { createTaiServices } from '../../scripts/locai-tai-services.mjs';
import { createMemoryObserver, SPOKEN_TURN_SETTLE_MS } from '../../src/utils/tai/memory/observer';
import { noteRecall } from '../../src/utils/tai/memory/usage';
import { withMemory, recallScores } from '../../src/utils/tai/memory/withMemory';
import { registerSpeedScriptHost, runSpeedScript } from '../../src/utils/tai/telemetry/speedScript';
import { newTaiSession, reduceTaiSession, type TaiSessionEvent, type TaiSessionV1, type TaiTurnRoute } from '../../src/utils/tai/sessionProtocol';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

// v6.8.8.4 Gate A3: a spoken turn's lesson waits SPOKEN_TURN_SETTLE_MS; the cases shorten that wait (keyed on its exact value) and then await it.
const realSetTimeout = globalThis.setTimeout;
(globalThis as { setTimeout: unknown }).setTimeout = ((f: () => void, ms?: number, ...a: unknown[]) => realSetTimeout(f, ms === SPOKEN_TURN_SETTLE_MS ? 5 : ms, ...a)) as typeof setTimeout;
const afterSettle = () => new Promise<void>(r => realSetTimeout(r, 60));   // past the shortened wait and the lesson's own tick

const MIN = 60_000;
type Store = ReturnType<typeof createMemoryStore>;
function rig() {
  let t = new Date(2026, 10, 21, 9, 0, 0).getTime();
  const s = createMemoryStore({ dir: mkdtempSync(join(tmpdir(), 'locai-gate-m-')), embedder: null, now: () => t, isVerifiedActivity: () => true });
  return { s, at: () => t, tick: (ms: number) => { t += ms; } };
}
const noticed = (s: Store, text: string, turnRef = 'u1', extra: Record<string, unknown> = {}) => s.put({ text, kind: 'fact', source: 'tai-noticed', category: 'about-you', sourceRefs: [`turn:${turnRef}`], ...extra }, { by: 'noticer', turnRef });
const skips = (s: Store) => s.learnedLog(1000).filter((l: { action: string }) => l.action === 'skipped');

const SCRIPTED = { claim: 'v688.m.scripted_runs', evidence: 'production-behavior' as const };

proves({ ...SCRIPTED, id: 'v688.m.a_window_refuses_noticing_reinforcement_and_tai_puts_never_owner_actions', sourceRef: 'memory.mjs openScripted, put (by tai), noteUse, scriptedSession, update, remove, correct, logLearned' }, () => {
  const { s, at, tick } = rig();
  const before = noticed(s, 'The owner keeps the small synths on the studio desk.').memory;
  const beforeStart = at();
  tick(MIN);
  const w = s.openScripted('speed-check');
  assert.deepEqual(Object.keys(w).sort(), ['by', 'endedAt', 'id', 'startedAt'], 'timestamps and who opened it; no text');
  assert.equal(w.endedAt, null); assert.equal(s.scriptedOpenNow(), true);
  tick(MIN);
  const inside = at();
  // Noticing: a conversation that started inside the window queues nothing for the noticer.
  assert.equal(s.scriptedSession({ sessionId: 'tai-scripted', startedAt: inside }), true);
  // Reinforcement and confirming, for that conversation: refused without error, nothing changes.
  const r1 = s.noteUse([before.id], { reinforce: true, turnRef: 'u5', sessionStartedAt: inside });
  assert.deepEqual([...r1], []); assert.equal((r1 as unknown as { skipped?: string }).skipped, 'scripted-run');
  assert.equal(s.get(before.id).reinforcedCount, 0, 'not reinforced');
  assert.equal(s.noteUse([before.id], { confirmed: true, turnRef: 'u6', sessionStartedAt: inside }).length, 0);
  assert.equal(s.get(before.id).confirmedAt, null, 'not confirmed');
  // TAI's own put while a window is open: refused without error.
  const tai = s.put({ text: 'The owner said: "three shelves above the studio desk"', kind: 'fact', source: 'tai-learned' }, { by: 'tai', turnRef: 'u7' });
  assert.deepEqual([tai.memory, tai.skipped], [null, 'scripted-run']);
  assert.ok(!s.list().some((m: { text: string }) => /three shelves/.test(m.text)));
  // One "TAI learned" line per refusal, the fixed line only.
  const lines = skips(s);
  assert.equal(lines.length, 4, 'session, reinforce, confirm, put');
  assert.ok(lines.every((l: { after: string; before: string | null; memoryId: string }) => l.after === SCRIPTED_SKIPPED && l.before === null && l.memoryId === ''));
  assert.deepEqual(lines.map((l: { by: string }) => l.by).sort(), ['noticer', 'tai', 'tai', 'tai']);
  // Ty's own actions are never refused: an owner put, an edit, a delete, a correction.
  const own = s.put({ text: 'A note I typed in myself during the check.', kind: 'note', source: 'owner' });
  assert.equal(own.memory.tier, 'core');
  assert.equal(s.update(own.memory.id, { text: 'A note I edited during the check.' }).text, 'A note I edited during the check.');
  assert.equal(s.correct(before.id, { replacement: "it's the shelf, not the desk", turnRef: 'u8' }).corrected, true);
  assert.deepEqual(s.remove(own.memory.id), { removed: true });
  assert.equal(skips(s).length, 4, 'none of those was skipped');
  // A conversation that started before the window opened is not scripted; its use reinforces.
  const other = noticed(s, 'The owner records vocals in the closet.', 'u9').memory;
  assert.equal(s.scriptedSession({ sessionId: 'tai-earlier', startedAt: beforeStart }), false);
  assert.equal(s.noteUse([other.id], { reinforce: true, turnRef: 'u10', sessionStartedAt: beforeStart })[0].reinforcedCount, 1);
  // Closed: a conversation started after it is not scripted, and TAI learns again.
  tick(MIN);
  const closed = s.closeScripted(w.id);
  assert.equal(closed.endedAt, at());
  tick(MIN);
  assert.equal(s.scriptedOpenNow(), false);
  assert.equal(s.startedScripted(inside), true, 'still scripted: it started inside');
  assert.equal(s.scriptedSession({ sessionId: 'tai-after', startedAt: at() }), false, 'started after the window: not scripted');
  assert.equal(s.noteUse([other.id], { reinforce: true, turnRef: 'u11', sessionStartedAt: at() })[0].tier, 'known', 'reinforced again: promoted');
  assert.ok(s.put({ text: 'The owner said: "the shelves are oak"', kind: 'fact', source: 'tai-learned' }, { by: 'tai', turnRef: 'u12' }).memory);
  assert.equal(skips(s).length, 4);
  // Without the conversation's start, the safer reading: refused while a window is open, allowed when none is.
  const w2 = s.openScripted('probe-kit');
  assert.equal(s.noteUse([other.id], { reinforce: true, turnRef: 'u13' }).length, 0);
  s.closeScripted(w2.id);
  assert.equal(s.noteUse([other.id], { reinforce: true, turnRef: 'u14' }).length, 1);
  assert.throws(() => s.openScripted('someone-else'), /by must be one of/);
});

proves({ ...SCRIPTED, id: 'v688.m.an_open_window_closes_itself_after_two_hours', sourceRef: 'memory.mjs scriptedWindows (SCRIPTED_MAX_MS), startedScripted' }, () => {
  const { s, at, tick } = rig();
  const w = s.openScripted('probe-kit');
  tick(SCRIPTED_MAX_MS - 1);
  assert.equal(s.scriptedOpenNow(), true, 'open until two hours have passed');
  tick(1);
  assert.equal(s.scriptedOpenNow(), false, 'closed at two hours');
  const kept = s.scriptedWindows().find((x: { id: string }) => x.id === w.id);
  assert.equal(kept.endedAt, w.startedAt + SCRIPTED_MAX_MS); assert.equal(kept.timedOut, true);
  tick(1);
  assert.equal(s.startedScripted(at()), false, 'a conversation after it is not scripted');
  assert.equal(s.startedScripted(w.startedAt + 30 * MIN), true, 'one inside it still is');
  assert.ok(s.put({ text: 'The owner said: "the Pi goes on the left shelf"', kind: 'fact', source: 'tai-learned' }, { by: 'tai', turnRef: 'u1' }).memory, 'TAI learns again');
  assert.equal(s.closeScripted(w.id).endedAt, w.startedAt + SCRIPTED_MAX_MS, 'closing it late changes nothing');
  assert.equal(s.closeScripted('sw-unknown'), null);
});

proves({ ...SCRIPTED, id: 'v688.m.the_memory_probes_marked_records_are_exempt', sourceRef: 'memory.mjs PROBE_MARKER exemption in scriptedSession, noteUse, put' }, () => {
  const { s, at } = rig();
  s.openScripted('probe-kit');
  const session = `${PROBE_MARKER}memory-abc123`;
  assert.equal(s.scriptedSession({ sessionId: session, startedAt: at() }), false, 'its scripted session is still noticed');
  const m = noticed(s, 'The owner keeps the probe fixture lamp on the left.', `${session}-t1`).memory;
  assert.equal(s.noteUse([m.id], { reinforce: true, turnRef: `${session}-reinforce-1` })[0].reinforcedCount, 1);
  assert.equal(s.noteUse([m.id], { reinforce: true, turnRef: `${session}-reinforce-2` })[0].tier, 'known', 'its reinforcement promotes, on purpose');
  assert.ok(s.put({ text: 'The owner said: "probe fixture"', kind: 'fact', source: 'tai-learned' }, { by: 'tai', turnRef: `${session}-t2` }).memory);
  assert.equal(skips(s).length, 0);
});

await provesAsync({ ...SCRIPTED, evidence: 'production-callsite', id: 'v688.m.the_launcher_route_opens_closes_and_skips_session_ended', sourceRef: 'locai-tai-services.mjs memoryNoticing session-ended → memory.mjs scriptedSession; /tai/memory/scripted' }, async () => {
  const tai = createTaiServices({ selfRoot: process.cwd(), envValue: (k: string) => (k === 'LOCAI_TAI_NATIVE_FIXTURE' ? '1' : k === 'LOCAI_TAI_NOTICE_IDLE_MS' ? '600000' : undefined), platform: 'linux' });
  const server = createServer(async (req, res) => { const url = new URL(req.url || '/', 'http://127.0.0.1'); const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); }; if (!(await tai.handle(url, req, json, res))) json(404, {}); });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const H = { 'x-locai-client': 'locai-app', 'content-type': 'application/json' };
  const post = async (p: string, body: unknown) => { const r = await fetch(base + p, { method: 'POST', headers: H, body: JSON.stringify(body) }); return { status: r.status, body: await r.json() as Record<string, any> }; };
  const get = async (p: string) => (await fetch(base + p, { headers: H })).json() as Promise<Record<string, any>>;
  const session = (id: string, startedAt: number) => ({ session: { sessionId: id, mode: 'qwen-apple', startedAt, turns: [{ id: `${id}-u1`, role: 'user', text: 'I want to put three shelves above the studio desk for the small synths.' }, { id: `${id}-a1`, role: 'assistant', text: 'Three shelves above the desk.' }] } });
  try {
    const opened = await post('/tai/memory/scripted', { action: 'open', by: 'speed-check' });
    assert.equal(opened.status, 200); const id = opened.body.window.id as string;
    assert.equal((await get('/tai/memory/scripted')).open, true);
    const skipped = await post('/tai/memory/session-ended', session('tai-speed-1', Date.now()));
    assert.deepEqual([skipped.status, skipped.body.skipped, skipped.body.queued], [200, 'scripted-run', 0], 'accepted; nothing queued for the noticer');
    assert.equal((await get('/tai/memory/notice-status')).queued, 0);
    const marked = await post('/tai/memory/session-ended', session(`${PROBE_MARKER}memory-x`, Date.now()));
    assert.deepEqual([marked.body.skipped, marked.body.queued], [undefined, 1], "the memory probe's session is still queued");
    const learned = (await get('/tai/memory/learned?limit=50')).log as Array<{ action: string; after: string }>;
    assert.equal(learned.filter(l => l.action === 'skipped' && l.after === SCRIPTED_SKIPPED).length, 1);
    const tPut = await post('/tai/memory/put', { memory: { text: 'The owner said: "small synths"', kind: 'fact', source: 'tai-learned' }, by: 'tai', turnRef: 'u1' });
    assert.deepEqual([tPut.status, tPut.body.memory, tPut.body.skipped], [200, null, 'scripted-run'], 'refused without error');
    const ownPut = await post('/tai/memory/put', { memory: { text: 'Typed in by Ty during a probe stage.', kind: 'note', source: 'owner' } });
    assert.equal(ownPut.body.memory.tier, 'core', "Ty's own put is never refused");
    assert.equal((await post('/tai/memory/used', { ids: [ownPut.body.memory.id], reinforce: true, turnRef: 'u2', sessionStartedAt: Date.now() })).body.skipped, 'scripted-run');
    const closed = await post('/tai/memory/scripted', { action: 'close', id });
    assert.ok(Number.isFinite(closed.body.window.endedAt));
    await new Promise(r => setTimeout(r, 5));
    const after = await post('/tai/memory/session-ended', session('tai-real-1', Date.now()));
    assert.deepEqual([after.body.skipped, after.body.queued], [undefined, 2], 'a conversation started after the window is queued as before');
    assert.equal((await post('/tai/memory/scripted', { action: 'open', by: 'nobody' })).status, 422);
  } finally { await new Promise<void>(r => server.close(() => r())); tai.shutdown(); }
});

await provesAsync({ ...SCRIPTED, evidence: 'production-callsite', id: 'v688.m.the_observer_says_when_the_conversation_started', sourceRef: 'observer.ts → memoryUsed(sessionStartedAt)' }, async () => {
  const calls: Array<[string, ...unknown[]]> = [];
  const obs = createMemoryObserver({ learn: (async () => null) as never, used: (async (ids: string[], o: unknown) => { calls.push(['used', ids, o]); return []; }) as never,
    correct: (async () => ({ corrected: true })) as never, ended: (async () => ({ queued: 0 })) as never, active: (async () => ({})) as never, handover: async () => null });
  let s: TaiSessionV1 = newTaiSession({ sessionId: 'tai-m-obs', mode: 'qwen-apple', at: 1234 });
  const send = (e: Record<string, unknown>) => { const ev = { epoch: s.epoch, at: Date.now(), ...e } as TaiSessionEvent; s = reduceTaiSession(s, ev); obs.observe(ev, s); };
  const flush = afterSettle;
  send({ type: 'session.requested', mode: 'qwen-apple', egress: 'none' }); send({ type: 'session.connected' });
  send({ type: 'user.final', turnId: 'u1', text: 'How big should my buffer be?', source: 'typed' }); await afterSettle();   // his spoken turn is learned (and decides nothing) before her reply is heard
  noteRecall('u1', [{ id: 'n1', text: 'The owner works on a 16 GB Mac.', tier: 'noticed', confirm: true }]);
  send({ type: 'response.started', responseId: 'r1', source: 'qwen-apple' }); send({ type: 'response.generated', responseId: 'r1', text: "You're on the 16 GB Mac, right?", cumulative: true }); send({ type: 'response.completed', responseId: 'r1', audible: false });
  await flush();
  send({ type: 'user.final', turnId: 'u2', text: 'Yes. And for mixing?', source: 'typed' }); await flush();
  const used = calls.filter(c => c[0] === 'used').map(c => c[2] as { sessionStartedAt?: number });
  assert.equal(used.length, 2, 'confirmed, then reinforced');
  assert.ok(used.every(o => o.sessionStartedAt === s.startedAt && Number.isFinite(o.sessionStartedAt)), 'each carries when the conversation started');
});

await provesAsync({ ...SCRIPTED, id: 'v688.m.the_speed_check_opens_a_window_before_its_first_sentence_and_closes_it', sourceRef: 'speedScript.runSpeedScript → scripted.open / close (memory/client memoryScriptedOpen, memoryScriptedClose)' }, async () => {
  const log: string[] = [];
  const scripted = { open: async () => { log.push('open'); return 'sw-1'; }, close: async (id: string) => { log.push(`close:${id}`); } };
  registerSpeedScriptHost({ say: async () => { log.push('say'); return { accepted: true }; }, replyActive: () => false });
  try {
    const end = await runSpeedScript({ part: 'thinking', settleMs: 0, scripted });
    assert.equal(end.state, 'finished');
    assert.equal(log[0], 'open', 'open before the first sentence, so the conversation starts inside it');
    assert.equal(log.at(-1), 'close:sw-1'); assert.equal(log.filter(x => x === 'open').length, 1);
    // Stopped: closed too.
    log.length = 0;
    const ac = new AbortController();
    registerSpeedScriptHost({ say: async () => { log.push('say'); ac.abort(); return { accepted: true }; }, replyActive: () => false });
    assert.equal((await runSpeedScript({ part: 'speed', settleMs: 0, signal: ac.signal, scripted })).state, 'stopped');
    assert.deepEqual([log[0], log.at(-1)], ['open', 'close:sw-1']);
    // A launcher that cannot be reached never stops the check.
    log.length = 0;
    registerSpeedScriptHost({ say: async () => { log.push('say'); return { accepted: true }; }, replyActive: () => false });
    const off = await runSpeedScript({ part: 'thinking', settleMs: 0, scripted: { open: async () => { throw new Error('launcher offline'); }, close: async () => { log.push('close'); } } });
    assert.equal(off.state, 'finished'); assert.ok(log.length > 0 && !log.includes('close'), 'no window, nothing to close');
  } finally { registerSpeedScriptHost(null); }
});

const FORGET = { claim: 'v688.m.forget_what_tai_picked_up', evidence: 'production-behavior' as const };
proves({ ...FORGET, id: 'v688.m.forget_removes_everything_tai_picked_up_and_counts_it_first', sourceRef: 'memory.mjs pickedUpCounts, forgetNoticed (source tai-noticed, any tier but core)' }, () => {
  const { s } = rig();
  // What stays: Ty's own, what he told TAI to remember, a correction, an import, a verified record.
  const owner = s.put({ text: 'A note I typed in myself.', kind: 'note', source: 'owner' }).memory;
  const learned = s.put({ text: 'The owner said: "the studio door code is on the whiteboard"', kind: 'fact', source: 'tai-learned' }, { by: 'tai' }).memory;
  const imported = s.put({ text: 'An imported line about Logic Pro.', kind: 'note', source: 'imported' }, { by: 'import' }).memory;
  const verified = s.put({ text: 'Added "Dentist" to the calendar for Friday.', kind: 'event', source: 'tai-verified', sourceRefs: ['activity:act-1'] }, { by: 'verifier' }).memory;
  const wrong = noticed(s, 'The owner has a 49-key keyboard.', 'u2').memory;
  const correction = s.correct(wrong.id, { replacement: "it's a 61-key keyboard", turnRef: 'u3' }).memory;
  // A noticed memory Ty then asked TAI to remember in so many words: promoted to core, kept.
  noticed(s, 'The owner tunes down a half step.', 'u4');
  s.put({ text: 'The owner tunes down a half step.', kind: 'fact', source: 'tai-learned' }, { by: 'tai' });
  // What goes: noticed, noticed and since reinforced into known, and the conversation summaries.
  const n1 = noticed(s, 'The owner keeps the small synths on three shelves.', 'u5').memory;
  const n2 = noticed(s, 'The owner records vocals in the closet.', 'u6').memory;
  s.noteUse([n2.id], { reinforce: true }); s.noteUse([n2.id], { reinforce: true });
  assert.equal(s.get(n2.id).tier, 'known');
  const ep = s.put({ text: 'Talked through the shelf layout for the small synths and the drum machine.', kind: 'episode', source: 'tai-noticed', sourceRefs: ['transcript:s-1'], importKey: 'episode:s-1' }, { by: 'noticer' }).memory;
  assert.deepEqual(s.pickedUpCounts(), { noticed: 1, known: 1, episodes: 1 });
  const out = s.forgetNoticed();
  assert.deepEqual(out, { removed: 3, noticed: 1, known: 1, episodes: 1 });
  for (const id of [n1.id, n2.id, ep.id]) assert.equal(s.get(id).text, '', 'deleted, text included');
  const live = s.list();
  for (const m of [owner, learned, imported, verified, correction]) assert.ok(live.some((x: { id: string }) => x.id === m.id), `${m.source} stays`);
  assert.ok(live.some((x: { text: string; tier: string; source: string }) => /half step/.test(x.text) && x.tier === 'core'), 'what Ty asked TAI to remember stays');
  assert.deepEqual(s.pickedUpCounts(), { noticed: 0, known: 0, episodes: 0 });
});

const SCORES = { claim: 'v688.m.recall_scores', evidence: 'production-behavior' as const };
await provesAsync({ ...SCORES, id: 'v688.m.route_memory_scores_line_up_with_ids', sourceRef: 'withMemory → recallFor scores → route.memory.scores (recallScores)' }, async () => {
  const hits = [
    { memory: { id: 'mem-core', text: 'The owner said: "the studio door code is on the whiteboard"', kind: 'fact', source: 'tai-learned', tier: 'core', createdAt: 1, updatedAt: 1, sourceRefs: [] }, score: 0.31234, basis: 'embedding' },
    { memory: { id: 'mem-a', text: 'The owner keeps the small synths on three shelves.', kind: 'fact', source: 'tai-noticed', tier: 'known', createdAt: 1, updatedAt: 1, sourceRefs: [] }, score: 0.876, basis: 'embedding' },
    { memory: { id: 'mem-b', text: 'The owner records vocals in the closet.', kind: 'fact', source: 'owner', tier: 'known', createdAt: 1, updatedAt: 1, sourceRefs: [] }, score: 0.205, basis: 'embedding' },
  ];
  const routes: TaiTurnRoute[] = [];
  const inner = { source: 'qwen-local' as const, label: 'x', model: { requested: 'q', resolved: 'q' }, async respond(_t: string, c: { onRoute?: (r: TaiTurnRoute) => void; memory?: unknown }) { c.onRoute?.({ answeredBy: 'qwen' } as TaiTurnRoute); return c.memory ? 'ok' : 'none'; } };
  const r = withMemory(inner as never, { search: async () => ({ hits, basis: 'embedding', model: 'm' }) as never });
  assert.equal(await r.respond('where should the synths go on the studio shelves', { turnIndex: 1, onRoute: (x: TaiTurnRoute) => routes.push(x) } as never), 'ok');
  const m = routes[0]!.memory!;
  assert.deepEqual(m.ids, ['mem-core', 'mem-a', 'mem-b'], 'core first, then the store’s order (unchanged)');
  assert.deepEqual(m.scores, [0.31, 0.88, 0.21], 'raw similarity, two decimals, in the order of the ids');
  assert.equal(m.scores!.length, m.ids!.length);
  assert.ok(m.scores!.every(x => typeof x === 'number'), 'numbers only');
  assert.ok(!JSON.stringify(routes).includes('shelves'), 'no memory text on the route');
  assert.deepEqual(recallScores(['a', 'b'], { a: 0.555 }), [0.56, 0], 'a missing score is 0, never a gap that would shift the order');
});

finishEvidenceSuite('v6.8.8 Gate M — TAI\'s memory learns only from Ty: scripted windows, the forget button, recall scores');
