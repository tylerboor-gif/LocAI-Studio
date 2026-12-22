// v6.8.7.4 Owner Checkpoint A — correctives C1, C3, C4, C5, C7 below the speech adapter (C2 and the acknowledgment record
// are in v6874-floor.ts, on the adapter's own harness). Each case states the finding from Ty's Mac that it answers.
// Real wrappers and brains with recording stand-ins. $0, no model, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { withTriggerNotices, NOTICE_WAIT_MS } from '../../src/utils/tai/triggers/nextConversation';
import { withMemory, MEMORY_WAIT_MS } from '../../src/utils/tai/memory/withMemory';
import { withDeskFirst } from '../../src/utils/tai/senses/deskFirst';
import { createSenseContext } from '../../src/utils/tai/senses/senseContext';
import { setDispatchInputsForTests } from '../../src/utils/tai/capabilities/dispatch';
import { chooseAckLine, resetAcknowledgmentForTests, GENERIC_ACK_LINE, ACK_LINES, setAckPickForTests } from '../../src/utils/tai/floor/acknowledgment';
import { beginTurnFloor, turnFloor, resetTurnFloorForTests } from '../../src/utils/tai/floor/turnFloor';
import { beginTurnTimings, peekTurnTimings, resetTurnTimingsForTests } from '../../src/utils/tai/telemetry/turnTimings';
import { noteNativeHop, turnLoad, resetPageLoadForTests } from '../../src/utils/tai/telemetry/pageLoad';
import { resetLauncherPoolForTests } from '../../src/utils/launcherPool';
import { createAppleBrain } from '../../src/utils/tai/brains/appleBrain';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import type { DeskFact } from '../../src/utils/tai/senses/deskSense';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const echo = (seen: TaiResponderContext[] = []): TaiResponder => ({ source: 'qwen-apple', label: 'x', respond: async (t, c) => { seen.push(c); return `ok: ${t}`; } }) as TaiResponder;
const ctx = (id: string, extra: Partial<TaiResponderContext> = {}): TaiResponderContext => ({ turnIndex: 1, currentTurnId: id, sessionId: 's1', ...extra });

await provesAsync({ ...C, id: 'v6874.cpa.c4.notices_never_hold_a_turn', sourceRef: 'triggers/nextConversation.withTriggerNotices load (NOTICE_WAIT_MS, kept list, fetch behind the turn)' }, async () => {
  // Ty's desk session: reply 1 waited 9.4 s on automation-notices.
  resetTurnTimingsForTests();
  let calls = 0, release: (v: never[]) => void = () => undefined;
  const slow = () => { calls++; return new Promise<never[]>(r => { release = r; }); };
  const r = withTriggerNotices(echo(), { notices: slow });
  beginTurnTimings('n1');
  const t0 = Date.now();
  assert.equal(await r.respond('what is the tallest mountain', ctx('n1')), 'ok: what is the tallest mountain');
  assert.ok(Date.now() - t0 < NOTICE_WAIT_MS + 120, `the turn waited at most ${NOTICE_WAIT_MS} ms for a list that had not arrived`);
  const w = peekTurnTimings('n1')!.waits.find(x => x.name === 'automation-notices')!;
  assert.ok(w.ms <= NOTICE_WAIT_MS + 120, 'and the record says how long');
  release([]); await sleep(5);
  // A reminder that arrives late leads the next turn; it is never lost.
  const late = [{ id: 'nt1', triggerId: 't', kind: 'reminder', text: 'Call the vet.', headline: 'Call the vet.', createdAt: 1 }] as never[];
  let n = 0; const r2 = withTriggerNotices(echo(), { notices: async () => { if (n++ === 0) { await sleep(NOTICE_WAIT_MS + 150); } return late; }, present: async () => undefined, consume: async () => undefined });
  assert.equal(await r2.respond('hello there friend', ctx('n2')), 'ok: hello there friend', 'this turn went on without it');
  await sleep(NOTICE_WAIT_MS + 220);
  assert.match(await r2.respond('and another thing', ctx('n3')), /^Reminder: Call the vet\./, 'the next turn leads with it (v6.8.8.6 B5: as a "Reminder: …" block)');
  // A look at the desk never waits for the list at all.
  const r3 = withTriggerNotices(echo(), { notices: slow });
  const t1 = Date.now(); await r3.respond("what's this", ctx('n4', { lookFirst: true }));
  assert.ok(Date.now() - t1 < 60, 'a look turn takes the list as last read');
  assert.ok(calls >= 2);
});

await provesAsync({ ...C, id: 'v6874.cpa.c4.memory_never_holds_a_turn', sourceRef: 'memory/withMemory (MEMORY_WAIT_MS; memory-recall-gave-up; lookFirst)' }, async () => {
  // Ty's desk session: reply 4 waited 7.6 s on memory-recall (3.6–7.6 s under Desk Lab load).
  resetTurnTimingsForTests();
  const seen: TaiResponderContext[] = [];
  const never = () => new Promise<never>(() => undefined);
  const r = withMemory(echo(seen), { search: never as never, waitMs: 80 });
  beginTurnTimings('m1');
  const t0 = Date.now();
  await r.respond('tell me about the projector mount in the studio', ctx('m1', { history: [] }));
  assert.ok(Date.now() - t0 < 400, 'the turn went on without memory');
  assert.equal(seen[0]!.memory, undefined);
  const waits = peekTurnTimings('m1')!.waits.map(w => w.name);
  assert.ok(waits.includes('memory-recall') && waits.includes('memory-recall-gave-up'), 'the record names the wait and that LocAI gave up on it');
  assert.equal(MEMORY_WAIT_MS, 500);
  // A look at the desk recalls nothing.
  let searched = 0;
  const r2 = withMemory(echo(seen), { search: (async () => { searched++; return { hits: [], basis: 'keyword' }; }) as never });
  await r2.respond('tell me about the projector mount in the studio', ctx('m2', { lookFirst: true, history: [] }));
  assert.equal(searched, 0);
});

await provesAsync({ ...C, id: 'v6874.cpa.c4.senses_use_the_kept_answer_off_calendar_turns', sourceRef: 'senses/senseContext.forTurn (currentCapabilitySnapshot; dispatchSnapshot only for a calendar turn)' }, async () => {
  // onit-a: a wait named "senses" cost 1.2 s median and up to 9.4 s on speed-check turns. It was one launcher read per turn.
  let reads = 0;
  setDispatchInputsForTests(() => { reads++; return { manifests: [], consent: {}, shortcuts: [], lanes: [] } as never; });
  try {
    const s = createSenseContext();
    const before = reads;
    const out = await s.forTurn(undefined, undefined, 'why do floors creak in winter');
    assert.ok(Array.isArray(out.facts));
    assert.ok(reads - before <= 2, 'an ordinary turn reads only what LocAI already holds');
  } finally { setDispatchInputsForTests(null); }
});

await provesAsync({ ...C, id: 'v6874.cpa.c1.a_desk_look_comes_first', sourceRef: 'senses/deskFirst.withDeskFirst → noteTurnDoing(looking), desk.prepare, context.lookFirst; host.ts wraps it outermost' }, async () => {
  // Ty's desk session: the look waited on notices (9.4 s) and memory (7.6 s), and the acknowledgment said a thinking line.
  resetTurnFloorForTests();
  const fact: DeskFact = { live: true, objects: [{ number: 1, name: null }], indicated: { number: 1, how: 'pointing', name: null } };
  const order: string[] = [], seen: TaiResponderContext[] = [];
  const inner: TaiResponder = { source: 'qwen-apple', label: 'x', respond: async (_t, c) => { order.push('inner'); seen.push(c); return 'ok'; } } as TaiResponder;
  const desk = { fact: () => fact, prepare: (kind?: 'object' | 'desk') => { order.push(`prepare:${kind}`); } };
  const chain = withDeskFirst(withTriggerNotices(withMemory(inner, { search: (async () => { order.push('memory'); return { hits: [], basis: 'keyword' }; }) as never }), { notices: async () => { order.push('notices'); return []; } }), desk);
  beginTurnFloor('d1');
  await chain.respond("What's this?", ctx('d1', { origin: 'active-speech' }));
  assert.equal(order[0], 'prepare:object', 'the picture is taken before anything else in the turn');
  assert.ok(!order.includes('memory'), 'a look recalls nothing');
  assert.equal(seen[0]!.lookFirst, true);
  assert.equal(turnFloor('d1')!.doing, 'looking', 'so the acknowledgment says a looking line');
  assert.equal(chooseAckLine(turnFloor('d1')!.doing, null, () => true)!.doing, 'looking');
  // Not a pointing sentence, or the desk not live: nothing changes.
  order.length = 0; beginTurnFloor('d2');
  await chain.respond('why do floors creak in winter', ctx('d2', { origin: 'active-speech' }));
  assert.ok(!order.some(x => x.startsWith('prepare')) && seen[1]!.lookFirst === undefined && turnFloor('d2')!.doing === 'thinking');
  const off = withDeskFirst(inner, { fact: () => null, prepare: () => { throw new Error('no look without the desk'); } });
  await off.respond("What's this?", ctx('d3', { origin: 'active-speech' }));
});

proves({ ...C, id: 'v6874.cpa.c7.a_ready_line_is_said_never_the_last_one', sourceRef: 'floor/acknowledgment.chooseAckLine(doing, last, ready)' }, () => {
  // onit-a: three slow turns had no acknowledgment. One line whose audio was not held yet silenced the whole row.
  resetAcknowledgmentForTests();
  const only = (...ready: string[]) => (t: string) => ready.includes(t);
  assert.equal(chooseAckLine('thinking', null, only('Let me think.'))!.text, 'Let me think.', 'the row’s first line is not ready: the next ready one is said');
  assert.equal(chooseAckLine('looking', null, only(GENERIC_ACK_LINE))!.text, GENERIC_ACK_LINE, 'no line of the row is ready: the line that is true of any turn');
  assert.equal(chooseAckLine('looking', GENERIC_ACK_LINE, only(GENERIC_ACK_LINE)), null, 'never the same line twice running');
  assert.equal(chooseAckLine('thinking', null, () => false), null, 'nothing ready: nothing is said (never a synthesis on the turn)');
  resetAcknowledgmentForTests(); setAckPickForTests(() => 0);   // v6.8.8.10 s1 (A1): the pick is random (fixed here); never one of the last four, so five lines at least are in use
  const said: string[] = []; let last: string | null = null;
  for (let i = 0; i < 14; i++) { const c = chooseAckLine('thinking', last, () => true)!; assert.notEqual(c.text, last); assert.ok(!said.slice(-4).includes(c.text)); said.push(c.text); last = c.text; }
  assert.ok(new Set(said).size >= 5); resetAcknowledgmentForTests();
});

await provesAsync({ ...C, id: 'v6874.cpa.c3.apple_sessions_open_with_the_note_at_warm_up', sourceRef: 'brains/appleBrain.prepare (loadNote) → open(main/light, note); reply → no reopen on the first turn' }, async () => {
  // Ty's desk session: a light turn waited 14.3 s on apple-session-open. The sessions were opened at warm-up without the
  // handover note, so the first turn that carried it found different instructions and reopened the session.
  resetTurnTimingsForTests();
  const calls: Array<{ op: string; instructions?: string }> = [];
  const invoke = (async (_app: string, _module: string, op: string, args: Record<string, unknown>, o?: { onChunk?: (c: unknown) => void }) => {
    calls.push({ op, ...(typeof args.instructions === 'string' ? { instructions: args.instructions } : {}) });
    if (op === 'availability') return { result: { state: 'available', detail: '', osBuild: '26B1' }, receipt: {} };
    if (op === 'respond') { o?.onChunk?.({ text: 'Hi.' }); return { result: { text: 'Hi.', ttftMs: 1, totalMs: 2, chars: 3 }, receipt: {} }; }
    return { result: {}, receipt: {} };
  }) as never;
  const NOTE = 'About Ty: he is mounting a projector in the studio.';
  const brain = createAppleBrain({ invoke, loadNote: async () => NOTE });
  await brain.prepare!(new AbortController().signal);
  const opened = calls.filter(c => c.op === 'open');
  assert.ok(opened.length >= 1 && opened.every(c => c.instructions!.includes('projector')), 'opened at warm-up with the note the conversation will carry');
  const before = calls.filter(c => c.op === 'open' || c.op === 'close').length;
  beginTurnTimings('a1');
  await brain.respond('hello', ctx('a1', { handoverNoteCompact: NOTE, onText: () => undefined }));
  assert.equal(calls.filter(c => c.op === 'open' || c.op === 'close').length, before, 'the first turn that brings the note reopens nothing');
  assert.ok(!peekTurnTimings('a1')!.waits.some(w => w.name.startsWith('apple-session-reopened')), 'and the record names no reopen');
  // A different note on the first turn (it was rewritten in between) does reopen, and the record says why.
  const b2 = createAppleBrain({ invoke, loadNote: async () => undefined });
  await b2.prepare!(new AbortController().signal);
  beginTurnTimings('a2');
  await b2.respond('hello', ctx('a2', { handoverNoteCompact: NOTE, onText: () => undefined }));
  assert.ok(peekTurnTimings('a2')!.waits.some(w => w.name === 'apple-session-reopened-note'), 'a reopen on a turn’s path is named with its cause');
  await brain.close?.(); await b2.close?.();
});

proves({ ...C, id: 'v6874.cpa.load.where_a_slow_call_spent_its_time', sourceRef: 'telemetry/pageLoad.noteNativeHop / turnLoad (page, launcher round trip, native; browser queue from Resource Timing)' }, () => {
  // Checkpoint A: calls through the launcher took seconds with the Desk Lab running and nothing said where. Numbers only.
  resetPageLoadForTests();
  noteNativeHop(4100, { ms: 12, roundTripMs: 40 }, 2000);
  noteNativeHop(300, { ms: 250, roundTripMs: 280 }, 2500);
  noteNativeHop(9000, { ms: 5, roundTripMs: 9 }, 99_000);   // outside the window
  const perf = { timeOrigin: 1000, getEntriesByType: () => [
    { name: 'http://localhost/launcher/tai/native/invoke', startTime: 900, fetchStart: 900, requestStart: 4800, responseStart: 4850 },
    { name: 'http://localhost/launcher/tai/memory/search', startTime: 1200, fetchStart: 1200, requestStart: 1205, responseStart: 1300 },
    { name: 'http://localhost/assets/app.js', startTime: 1000, fetchStart: 1000, requestStart: 1001, responseStart: 1002 }] };
  // Round 2 adds the browser's hold by what was asked for (R5/R6): 3.9 s on the native call, 5 ms on the memory store.
  resetLauncherPoolForTests();
  assert.deepEqual(turnLoad(1500, 3000, perf), { calls: 2, pageWorstMs: 4100, launcherWorstMs: 40, nativeWorstMs: 12, fetches: 2, stalledWorstMs: 3900, firstByteWorstMs: 95, stalledNativeMs: 3900, stalledStoreMs: 5,
    // corrective round 3 (K4): the turn's calls by name (these two were not named), slowest first
    ops: [{ op: 'unnamed', pageMs: 4100, launcherMs: 40, nativeMs: 12 }, { op: 'unnamed', pageMs: 300, launcherMs: 280, nativeMs: 250 }] },
    'the slowest call took 4.1 s on the page, 40 ms at the launcher and 12 ms in the native app, and the browser held a request 3.9 s before sending it');
  assert.equal(turnLoad(50_000, 60_000, perf), null, 'nothing measured: nothing recorded');
});

finishEvidenceSuite('v6.8.7.4 Owner Checkpoint A — correctives: nothing slow in front of the first sound, the desk look first, Apple’s session, the acknowledgment');
