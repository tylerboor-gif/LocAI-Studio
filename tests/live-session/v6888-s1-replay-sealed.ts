// v6.8.8.8 session 1, Gate B1: a conversation replay's conversations are sealed from Ty's own, both ways, under one mark
// (telemetry/replayGate.ts replayRunning). Real sessionProtocol.newTaiSession, the real TaiSessionController, the real transcript
// store (fake IndexedDB), memory/thread.ts (resolveThread, lastOwnConversation), memory/handoverNote.ts loadHandoverNote and the real
// memory observer with stub deps. Made-up conversations and notes, fixed clocks, no network, no model. $0.
// Proves: newTaiSession and both of the controller's session creations carry `replay: true` only while the replay mark is on (absent
// otherwise); a saved record's session and the history index entry carry it (absent otherwise); no thread is carried in while the
// replay runs and one is carried when it does not; no handover note is read while it runs (and the note is read as before when not);
// no handover note is written from a conversation that carries the mark while the noticer is still told it ended (one that does
// not carry it still writes); and the conversation Ty has after a replay carries his last real conversation, never the replay's
// (by the index entry, or by the record's session).
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { newTaiSession, type TaiSessionV1, type TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import { saveTaiTranscript, loadTaiTranscript, taiHistoryIndex, type TaiHistoryIndex, type TaiTranscriptRecord } from '../../src/utils/tai/transcriptStore';
import { resolveThread, lastOwnConversation, THREAD_WINDOW_MS, type ThreadDeps } from '../../src/utils/tai/memory/thread';
import { loadHandoverNote, type HandoverNote } from '../../src/utils/tai/memory/handoverNote';
import { createMemoryObserver } from '../../src/utils/tai/memory/observer';
import { replayStarted, replayEnded, replayRunning } from '../../src/utils/tai/telemetry/replayGate';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const T0 = 1_700_000_000_000;
const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
/** Runs `f` with the replay mark on, and always takes it off. */
async function underReplay<T>(f: () => T | Promise<T>): Promise<T> { replayStarted(); try { return await f(); } finally { replayEnded(); } }

const uturn = (id: string, text: string): TaiTurnV1 => ({ id, role: 'user', source: 'typed', recognizedOn: 'none', text, status: 'final', startedAt: T0, updatedAt: T0, revisions: 0 } as unknown as TaiTurnV1);
const aturn = (id: string, text: string): TaiTurnV1 => ({ id, role: 'assistant', responseId: `r-${id}`, source: 'qwen-local', generatedText: text, heardText: text, heardMs: 1, delivery: 'heard', startedAt: T0, updatedAt: T0 } as unknown as TaiTurnV1);
const REAL = [uturn('r1', 'Help me pick a paint colour for the pottery shed.'), aturn('r2', 'A warm grey works well in a small shed.'), uturn('r3', 'And what about the door?'), aturn('r4', 'A deep green door would match.')];
const REPLAY = [uturn('p1', 'Tell me about the lighthouse on the made-up island.'), aturn('p2', 'It was built of white stone.'), uturn('p3', 'Who kept it?'), aturn('p4', 'A keeper named Odile.')];
const sessionOf = (id: string, turns: TaiTurnV1[], extra: Partial<TaiSessionV1> = {}): TaiSessionV1 => ({ ...newTaiSession({ sessionId: id, mode: 'qwen-apple', at: T0 - 600_000 }), endedAt: T0, state: 'stopped', turns, ...extra } as TaiSessionV1);
const NOTE: HandoverNote = { schema: 'locai-tai-handover/1', writtenAt: T0, by: 'template', sections: { about: [{ text: 'Ty keeps a pottery shed.' }], inProgress: [], lately: [{ text: 'Choosing paint for the shed.' }] } } as unknown as HandoverNote;

proves({ ...C, id: 'v6888.s1.b1.a_session_carries_the_replay_mark_only_when_it_is_asked_to', sourceRef: 'sessionProtocol.ts newTaiSession (replay)' }, () => {
  const on = newTaiSession({ sessionId: 's-on', mode: 'text', at: T0, replay: true }), off = newTaiSession({ sessionId: 's-off', mode: 'text', at: T0, replay: false }), none = newTaiSession({ sessionId: 's-none', mode: 'text', at: T0 });
  assert.equal(on.replay, true, 'asked: the mark is on the session');
  assert.equal('replay' in off, false, 'false: no key at all'); assert.equal('replay' in none, false, 'not given: no key at all');
});

await provesAsync({ ...C, id: 'v6888.s1.b1.the_controllers_sessions_carry_the_mark_while_the_replay_runs_and_not_after', sourceRef: 'sessionController.ts constructor and start (newTaiSession replay: replayRunning())' }, async () => {
  assert.equal(replayRunning(), false);
  const before = new TaiSessionController({ adapters: {}, replayMark: replayRunning });
  assert.equal('replay' in before.getSnapshot(), false, 'built with no replay running: no mark');
  await underReplay(async () => {
    const built = new TaiSessionController({ adapters: {}, replayMark: replayRunning });
    assert.equal(built.getSnapshot().replay, true, 'built while the replay runs: the first session carries the mark');
    const started = await built.start('text');
    assert.equal(started.replay, true, 'a session started while the replay runs carries the mark');
    await built.stop('done');
  });
  const after = new TaiSessionController({ adapters: {}, replayMark: replayRunning }); const s = await after.start('text');
  assert.equal('replay' in s, false, 'started after the replay ended: no mark'); await after.stop('done');
});

await provesAsync({ ...C, id: 'v6888.s1.b1.the_controllers_mark_follows_the_replayMark_it_is_given_and_none_given_means_no_mark', sourceRef: 'sessionController.ts TaiSessionControllerOptions.replayMark' }, async () => {
  let on = false; const stub = new TaiSessionController({ adapters: {}, replayMark: () => on });
  assert.equal('replay' in stub.getSnapshot(), false, 'the stub says no: no mark');
  on = true; const s1 = await stub.start('text'); assert.equal(s1.replay, true, 'the stub says yes at start: the mark'); await stub.stop('done');
  on = false; const s2 = await stub.start('text'); assert.equal('replay' in s2, false, 'the stub says no again: none'); await stub.stop('done');
  // no replayMark given (every caller but the host): never a mark, even while the replay runs
  await underReplay(async () => { const bare = new TaiSessionController({ adapters: {} }); assert.equal('replay' in bare.getSnapshot(), false); const s = await bare.start('text'); assert.equal('replay' in s, false, 'no option, no mark'); await bare.stop('done'); });
  // a mark that is truthy but not true is not the mark
  const odd = new TaiSessionController({ adapters: {}, replayMark: (() => 1) as never }); assert.equal('replay' in odd.getSnapshot(), false);
});

proves({ ...C, evidence: 'source-static' as const, id: 'v6888.s1.b1.the_host_hands_the_controller_replayRunning_and_the_controller_imports_nothing_of_telemetry', sourceRef: 'host.ts createTaiController (replayMark), sessionController.ts imports (source scan)' }, () => {
  const read = (f: string) => readFileSync(join(process.cwd(), 'src', 'utils', 'tai', f), 'utf8');
  const host = read('host.ts'), ctl = read('sessionController.ts');
  assert.match(host, /new TaiSessionController\(\{[^\n]*replayMark: replayRunning\b/, 'host.ts constructs the controller with replayMark: replayRunning');
  assert.match(host, /import \{ replayRunning \} from '\.\/telemetry\/replayGate'/, 'and imports it from the gate');
  const imports = ctl.split('\n').filter(l => /^\s*(import\b|\} from )/.test(l) || /^\s*export .* from /.test(l)).join('\n');
  assert.ok(!/telemetry/.test(imports), 'sessionController.ts imports nothing from telemetry/'); assert.ok(!/replayRunning|replayGate/.test(ctl.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').filter(l => !/^\s*\/\//.test(l) && !/^\s*\*/.test(l)).join('\n')), 'no use of the gate in code');
  assert.equal((ctl.match(/replay: this\.opts\.replayMark\?\.\(\) === true/g) ?? []).length, 2, 'both newTaiSession calls read the option');
});

await provesAsync({ ...C, id: 'v6888.s1.b1.a_saved_record_and_its_history_entry_carry_the_mark_and_one_without_it_carries_none', sourceRef: 'transcriptStore.ts taiTranscriptRecord, saveTaiTranscript' }, async () => {
  const sealed = sessionOf('sealed-1', REPLAY, { replay: true }), own = sessionOf('own-1', REAL);
  await saveTaiTranscript(sealed, T0); await saveTaiTranscript(own, T0 - 1000);
  const index: TaiHistoryIndex = await taiHistoryIndex(), entry = (id: string) => index.entries.find(e => e.id === id)!;
  assert.equal(entry('sealed-1').replay, true, 'the index entry of a replay conversation carries it'); assert.equal('replay' in entry('own-1'), false, 'his own does not');
  assert.equal((await loadTaiTranscript('sealed-1'))!.session.replay, true, 'the record\'s session carries it');
  assert.equal('replay' in (await loadTaiTranscript('own-1'))!.session, false);
  await saveTaiTranscript({ ...sealed, turns: [...REPLAY, uturn('p5', 'And then?')] }, T0 + 5);
  assert.equal((await taiHistoryIndex()).entries.find(e => e.id === 'sealed-1')!.replay, true, 'a later save of the same conversation keeps it');
});

/* ── the four ways it seals ── */
const stubDeps = (records: TaiTranscriptRecord[], indexed: Array<{ id: string; at: number; replay?: true }>, now: number): ThreadDeps => ({
  now: () => now, summary: async () => null,
  index: async () => ({ version: 1, preferences: { enabled: true, maxSessions: 20, maxAgeDays: 30 }, deletedIds: [], entries: indexed.map(e => ({ id: e.id, title: '', mode: 'qwen-apple', startedAt: T0, updatedAt: e.at, bytes: 1, state: 'stopped', ...(e.replay ? { replay: true as const } : {}) })) }) as TaiHistoryIndex,
  load: async id => records.find(r => r.session.sessionId === id) ?? null,
});
const rec = (s: TaiSessionV1): TaiTranscriptRecord => ({ version: 1, retainedAt: T0, rawAudioPersisted: false, restrictionsKept: true, session: s });

await provesAsync({ ...C, id: 'v6888.s1.b1.no_turn_is_carried_in_while_the_replay_runs_and_one_is_carried_when_it_does_not', sourceRef: 'memory/thread.ts resolveThread (replay)' }, async () => {
  const deps = stubDeps([rec(sessionOf('own-1', REAL))], [{ id: 'own-1', at: T0 }], T0 + 60_000);
  const plain = await resolveThread('new-1', deps);
  assert.ok(plain.thread && plain.prior, 'no replay: the last conversation is carried'); assert.equal(plain.thread!.fromSessionId, 'own-1'); assert.ok(plain.thread!.turns.some(t => t.id.endsWith('r3') || t.id.endsWith('r4')));
  const injected = await resolveThread('new-1', { ...deps, replay: () => true });
  assert.deepEqual(injected, { thread: null, prior: null }, 'deps.replay() true: nothing carried in and no prior read');
  const marked = await underReplay(() => resolveThread('new-1', deps));
  assert.deepEqual(marked, { thread: null, prior: null }, 'the replay mark on (the default): nothing carried in');
  assert.ok((await resolveThread('new-1', deps)).thread, 'the mark off again: carried as before');
  assert.ok((await resolveThread('new-1', { ...deps, replay: () => false })).thread, 'deps.replay() false: carried');
  assert.ok(THREAD_WINDOW_MS > 60_000);
});

await provesAsync({ ...C, id: 'v6888.s1.b1.no_handover_note_is_read_while_the_replay_runs_and_it_is_read_as_before_when_not', sourceRef: 'memory/handoverNote.ts loadHandoverNote (replay)' }, async () => {
  let reads = 0; const get = async () => { reads++; return NOTE; };
  const read = await loadHandoverNote(get, () => false);
  assert.ok(read && read.by === 'template' && read.qwen.includes('pottery shed') && read.apple.length > 0, 'no replay: the note is read'); assert.equal(reads, 1);
  assert.equal(await loadHandoverNote(get, () => true), null, 'replay() true: no note'); assert.equal(reads, 1, 'and the store is not even asked');
  assert.equal(await underReplay(() => loadHandoverNote(get)), null, 'the replay mark on (the default): no note'); assert.equal(reads, 1);
  assert.ok(await loadHandoverNote(get), 'the mark off again: read'); assert.equal(reads, 2);
});

await provesAsync({ ...C, id: 'v6888.s1.b1.no_handover_note_is_written_from_a_replay_conversation_but_the_noticer_is_still_told_it_ended', sourceRef: 'memory/observer.ts session.stopped (s.replay)' }, async () => {
  const run = async (replay: boolean) => {
    let ended = 0, handover = 0;
    const obs = createMemoryObserver({ ended: async () => { ended++; return { queued: 1 }; }, active: async () => ({}), learn: async () => null, handover: async () => { handover++; } });
    const s = sessionOf(replay ? 'obs-replay' : 'obs-own', [uturn('u1', 'hello there friend'), aturn('a1', 'Hello.')], replay ? { replay: true } : {});
    obs.observe({ type: 'session.stopped', epoch: 1, at: T0, reason: 'x' } as never, s);
    for (let i = 0; i < 100 && !ended; i++) await sleep(5);
    await sleep(40);
    return { ended, handover };
  };
  assert.deepEqual(await run(false), { ended: 1, handover: 1 }, 'his own conversation: ended and the note is scheduled');
  assert.deepEqual(await run(true), { ended: 1, handover: 0 }, 'a replay conversation: the noticer is told it ended, no note is written');
});

await provesAsync({ ...C, id: 'v6888.s1.b1.the_conversation_after_a_replay_carries_his_last_real_one_never_the_replays', sourceRef: 'memory/thread.ts lastOwnConversation (index entry replay, session replay), resolveThread' }, async () => {
  const own = sessionOf('own-1', REAL), replayed = sessionOf('rp-1', REPLAY, { replay: true });
  // the replay is the newest by the index entry's mark
  let deps = stubDeps([rec(own), rec(replayed)], [{ id: 'rp-1', at: T0 + 30_000, replay: true }, { id: 'own-1', at: T0 }], T0 + 120_000);
  assert.equal((await lastOwnConversation('new-1', deps))!.sessionId, 'own-1', 'by the entry: his own conversation, not the newer replay');
  let t = await resolveThread('new-1', deps); assert.equal(t.thread!.fromSessionId, 'own-1'); assert.ok(!t.thread!.turns.some(x => /lighthouse|Odile/.test(JSON.stringify(x))), 'nothing of the replay is carried');
  // an index entry without the mark (an older write), whose record's session has it
  deps = stubDeps([rec(own), rec(replayed)], [{ id: 'rp-1', at: T0 + 30_000 }, { id: 'own-1', at: T0 }], T0 + 120_000);
  assert.equal((await lastOwnConversation('new-1', deps))!.sessionId, 'own-1', 'by the record: his own conversation');
  // only a replay conversation exists: there is nothing of his to carry
  deps = stubDeps([rec(replayed)], [{ id: 'rp-1', at: T0 + 30_000, replay: true }], T0 + 120_000);
  assert.equal(await lastOwnConversation('new-1', deps), null, 'only the replay: none'); assert.deepEqual(await resolveThread('new-1', deps), { thread: null, prior: null });
  // without any replay in the index the newest conversation is carried as before
  deps = stubDeps([rec(own), rec(sessionOf('own-2', [uturn('n1', 'What is the time in Lisbon?'), aturn('n2', 'It is noon there.')]))], [{ id: 'own-2', at: T0 + 10_000 }, { id: 'own-1', at: T0 }], T0 + 120_000);
  assert.equal((await lastOwnConversation('new-1', deps))!.sessionId, 'own-2', 'his newest own conversation is still the one carried');
});

await provesAsync({ ...C, id: 'v6888.s1.b1.through_the_real_store_the_next_real_conversation_skips_the_saved_replay', sourceRef: 'transcriptStore.ts saveTaiTranscript + memory/thread.ts lastOwnConversation (default deps)' }, async () => {
  await saveTaiTranscript(sessionOf('store-own', REAL), T0 + 100); await saveTaiTranscript(sessionOf('store-replay', REPLAY, { replay: true }), T0 + 200);
  const prior = await lastOwnConversation('store-new');
  assert.ok(prior, 'a conversation is found'); assert.equal(prior!.sessionId, 'store-own', 'the saved replay (newer) is skipped; his own is carried');
});

finishEvidenceSuite('v6888-s1-replay-sealed');
