// v6.8.8.6 session 4B, Gate C4 (evidence). Gate W's heard-word parts were retired in session 5B R4 (heardWord.ts is deleted; the
// query writer replaces it: tests/live-session/v6886-s5b-gate-r-query.ts).
// C4: she asks which memory. Real modules: usage.ts (noteUsedForNext, usedBefore, openWhich, peekWhich, takeWhich), askWhich.ts
// (whichQuestion, askWhichIfUnclear with a scripted writer and clock) and observer.ts (spied page->store calls, scripted session
// events; the spoken-turn settle is shortened as in v6886-s4-gate-d.ts). Made-up data; no test reads today's date. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { noteUsedForNext, usedBefore, openWhich, peekWhich, takeWhich, resetWhichForTests, resetRecallsForTests, noteRecall, WHICH_OPEN_MS, type WhichAsk } from '../../src/utils/tai/memory/usage';
import { whichQuestion, askWhichIfUnclear } from '../../src/utils/tai/memory/askWhich';
import { withMemory } from '../../src/utils/tai/memory/withMemory';
import { createMemoryObserver, SPOKEN_TURN_SETTLE_MS } from '../../src/utils/tai/memory/observer';
import { newTaiSession, reduceTaiSession, type TaiSessionEvent, type TaiSessionV1, type TaiTurnRoute } from '../../src/utils/tai/sessionProtocol';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const realSetTimeout = globalThis.setTimeout;
(globalThis as { setTimeout: unknown }).setTimeout = ((f: () => void, ms?: number, ...a: unknown[]) => realSetTimeout(f, ms === SPOKEN_TURN_SETTLE_MS ? 5 : ms, ...a)) as typeof setTimeout;
const settle = () => new Promise<void>(r => realSetTimeout(r, 60));

/* ── C4: whichQuestion ── */
proves({ ...C, id: 'v6886.s4b.c4_whichQuestion_one_short_question_never_about_him', sourceRef: 'memory/askWhich.ts whichQuestion' }, () => {
  assert.equal(whichQuestion('Is it the Mac or the monitors?'), 'Is it the Mac or the monitors?');
  assert.equal(whichQuestion('  "Which one, the Mac or the monitors?"  '), 'Which one, the Mac or the monitors?', 'quotes are taken off');
  assert.equal(whichQuestion('**Which** one, the _Mac_ or the `monitors`?'), 'Which one, the Mac or the monitors?', 'markup is taken off');
  assert.equal(whichQuestion('The Mac or the monitors? Tell me soon.'), 'The Mac or the monitors?', 'only the first question');
  assert.equal(whichQuestion('The Mac or the monitors'), null, 'no question mark');
  assert.equal(whichQuestion(''), null); assert.equal(whichQuestion('?'), null); assert.equal(whichQuestion('So?'), null, 'too short to be a question');
  assert.equal(whichQuestion(`Is it ${'the very long thing '.repeat(10)}?`), null, 'over 140 characters');
  assert.equal(whichQuestion(`Is it ${'a'.repeat(120)}?`) !== null, true, 'a question of 128 characters is kept');
  assert.equal(whichQuestion('Does he mean the Mac or the monitors?'), null, 'third person: he');
  assert.equal(whichQuestion('Is it about his Mac or his monitors?'), null, 'third person: his');
  assert.equal(whichQuestion('Do you mean the Mac or the monitors?'), 'Do you mean the Mac or the monitors?', 'you is fine');
});

/* ── C4: usage.ts state ── */
proves({ ...C, id: 'v6886.s4b.c4_usage_state_used_before_and_the_open_question_lapses', sourceRef: 'memory/usage.ts noteUsedForNext / usedBefore / openWhich / peekWhich / takeWhich' }, () => {
  resetWhichForTests();
  const items = [{ id: 'n1', text: 'The owner works on a 16 GB Mac.' }, { id: 'n2', text: 'The owner mixes on Genelec monitors.' }];
  assert.equal(usedBefore('s'), null); assert.equal(usedBefore(undefined), null);
  noteUsedForNext('s', { turnId: 't1', items }); assert.deepEqual(usedBefore('s'), { turnId: 't1', items });
  noteUsedForNext(undefined, { turnId: 'x', items }); assert.equal(usedBefore(undefined), null);
  noteUsedForNext('s', { turnId: 't1', items: [] }); assert.equal(usedBefore('s'), null, 'an empty set clears');
  noteUsedForNext('s', { turnId: 't1', items }); noteUsedForNext('s', null); assert.equal(usedBefore('s'), null, 'null clears');
  const w: WhichAsk = { items, replacement: 'it is a Mac Studio', usedOn: 't1', askedOn: 't2', at: 1000 };
  assert.equal(peekWhich('s', 1000), null); openWhich('s', w);
  assert.deepEqual(peekWhich('s', 1000), w); assert.deepEqual(peekWhich('s', 1000 + WHICH_OPEN_MS), w, 'open at exactly the limit');
  assert.equal(WHICH_OPEN_MS, 180_000); assert.equal(peekWhich('s', 1000 + WHICH_OPEN_MS + 1), null, 'lapsed one ms after'); assert.equal(peekWhich('s', 1000), null, 'a lapsed question is gone');
  openWhich('s', w); assert.equal(takeWhich('s', 1000 + WHICH_OPEN_MS + 1), null, 'a lapsed one is not taken');
  openWhich('s', w); assert.deepEqual(takeWhich('s', 5000), w); assert.equal(takeWhich('s', 5000), null, 'taken once');
  openWhich('s', w); assert.equal(peekWhich('other', 1000), null, 'per conversation');
  resetWhichForTests(); assert.equal(peekWhich('s', 1000), null);
});

/* ── C4: askWhichIfUnclear ── */
const MAC = { id: 'n1', text: 'The owner works on a 16 GB Mac.' }, MONITORS = { id: 'n2', text: 'The owner mixes on Genelec monitors.' };
function whichCtx(over: Record<string, unknown> = {}) {
  const said: string[] = [], routes: Array<Record<string, any>> = [];
  const context = { turnIndex: 2, sessionId: 'c4-s', currentTurnId: 'T2', onText: (t: string) => said.push(t), onRoute: (r: Record<string, any>) => routes.push(r), ...over } as unknown as TaiResponderContext;
  return { context, said, routes };
}
const writer = (reply: string | null, log: unknown[][] = []) => async (said: string, items: ReadonlyArray<{ text: string }>) => { log.push([said, items.map(i => i.text)]); return reply; };
await provesAsync({ ...C, id: 'v6886.s4b.c4_ambiguous_correction_after_two_used_memories_asks_which', sourceRef: 'memory/askWhich.ts askWhichIfUnclear' }, async () => {
  resetWhichForTests(); noteUsedForNext('c4-s', { turnId: 'T1', items: [MAC, MONITORS] });
  const log: unknown[][] = [], m = whichCtx();
  const q = await askWhichIfUnclear("No, it's an old thing", m.context, { write: writer('Is it the Mac or the monitors?', log), now: () => 777 });
  assert.equal(q, 'Is it the Mac or the monitors?'); assert.deepEqual(m.said, [q], 'said through onText');
  assert.deepEqual(log, [["No, it's an old thing", [MAC.text, MONITORS.text]]], 'the writer got his words and both memories');
  assert.deepEqual(peekWhich('c4-s', 777), { items: [MAC, MONITORS], replacement: "it's an old thing", usedOn: 'T1', askedOn: 'T2', at: 777 }, 'the question is open with its replacement');
  assert.deepEqual(m.routes.map(r => ({ answeredBy: r.answeredBy, tier: r.tier, memory: r.memory })), [{ answeredBy: 'none', tier: 'rules', memory: { askedWhich: 2 } }]);
  // a plain "forget" (no replacement) opens with replacement null
  resetWhichForTests(); noteUsedForNext('c4-s', { turnId: 'T1', items: [MAC, MONITORS] });
  assert.equal(await askWhichIfUnclear("That's wrong.", whichCtx().context, { write: writer('Which one, the Mac or the monitors?'), now: () => 5 }), 'Which one, the Mac or the monitors?');
  assert.equal(peekWhich('c4-s', 5)?.replacement, null);
});
await provesAsync({ ...C, id: 'v6886.s4b.c4_it_stays_silent_when_the_words_single_one_out_or_nothing_to_ask', sourceRef: 'memory/askWhich.ts askWhichIfUnclear (null cases)' }, async () => {
  const run = async (text: string, used: { turnId: string; items: typeof MAC[] } | null, over: Record<string, unknown> = {}) => {
    resetWhichForTests(); noteUsedForNext('c4-s', used); const log: unknown[][] = [], m = whichCtx(over);
    const q = await askWhichIfUnclear(text, m.context, { write: writer('Is it the Mac or the monitors?', log), now: () => 1 });
    return { q, log, m, open: peekWhich('c4-s', 1) };
  };
  const two = { turnId: 'T1', items: [MAC, MONITORS] };
  for (const [label, r] of [
    ['a correction that singles one out', await run("No, it's a 32 GB Mac", two)],
    ['no correction', await run('How big should the buffer be?', two)],
    ['one used memory', await run("That's wrong.", { turnId: 'T1', items: [MAC] })],
    ['nothing used', await run("That's wrong.", null)],
    ['no session id', await run("That's wrong.", two, { sessionId: undefined })],
    ['no turn id', await run("That's wrong.", two, { currentTurnId: undefined })],
  ] as const) {
    assert.equal(r.q, null, label); assert.equal(r.log.length, 0, `${label}: the writer is not asked`); assert.deepEqual(r.m.said, [], label); assert.deepEqual(r.m.routes, [], label); assert.equal(r.open, null, `${label}: nothing opened`);
  }
});
await provesAsync({ ...C, id: 'v6886.s4b.c4_a_question_not_written_in_time_or_not_usable_is_not_said_and_nothing_opens', sourceRef: 'memory/askWhich.ts askWhichIfUnclear (writer failures)' }, async () => {
  const attempt = async (write: (...a: any[]) => Promise<string | null>, over: Record<string, unknown> = {}, writeMs?: number) => {
    resetWhichForTests(); noteUsedForNext('c4-s', { turnId: 'T1', items: [MAC, MONITORS] }); const m = whichCtx(over);
    const q = await askWhichIfUnclear("That's wrong.", m.context, { write, now: () => 1, ...(writeMs ? { writeMs } : {}) });
    return { q, m, open: peekWhich('c4-s', 1) };
  };
  let stopped = false;
  const slow = await attempt((_s: string, _i: unknown, signal: AbortSignal) => new Promise(res => { signal.addEventListener('abort', () => { stopped = true; }); realSetTimeout(() => res('Is it the Mac or the monitors?'), 150); }), {}, 20);
  const bad = [['too slow', slow], ['a statement', await attempt(writer('It is the Mac.'))], ['third person', await attempt(writer('Does he mean the Mac or the monitors?'))],
    ['null', await attempt(writer(null))], ['throws', await attempt(async () => { throw new Error('model down'); })], ['empty', await attempt(writer(''))],
    ['aborted turn', await attempt(writer('Is it the Mac or the monitors?'), { signal: AbortSignal.abort() })]] as const;
  for (const [label, r] of bad) { assert.equal(r.q, null, label); assert.deepEqual(r.m.said, [], `${label}: nothing said`); assert.deepEqual(r.m.routes, [], `${label}: no route`); assert.equal(r.open, null, `${label}: nothing opened`); }
  assert.equal(stopped, true, 'a slow writer is told to stop');
});
await provesAsync({ ...C, id: 'v6886.s4b.c4_withMemory_returns_the_question_as_the_turns_reply', sourceRef: 'memory/withMemory.ts → askWhichIfUnclear (Apple writer through the native client, scripted)' }, async () => {
  resetWhichForTests(); resetRecallsForTests(); noteUsedForNext('wm-s', { turnId: 'T1', items: [MAC, MONITORS] });
  const json = (body: unknown) => new Response(JSON.stringify(body) + '\n', { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } });
  const ops: string[] = [];
  setNativeTransportForTests((async (input: RequestInfo | URL, init?: RequestInit) => {
    if (!String(input).endsWith('/tai/native/invoke')) return new Response('{}', { status: 404, headers: { 'Content-Type': 'application/json' } });
    const b = JSON.parse(String(init?.body)); ops.push(`${b.module}.${b.op}`);
    return json({ t: 'result', result: b.op === 'respond' ? { text: 'Is it the Mac or the monitors?' } : {}, receipt: {} });
  }) as typeof fetch);
  try {
    let inner = 0; const responder = { source: 'qwen-local', label: 'q', respond: async () => { inner++; return 'inner'; } } as unknown as TaiResponder;
    const m = whichCtx({ sessionId: 'wm-s', currentTurnId: 'T2' });
    const out = await withMemory(responder, { search: (async () => ({ hits: [], episodes: [] })) as never }).respond("That's wrong.", m.context);
    assert.equal(out, 'Is it the Mac or the monitors?'); assert.equal(inner, 0, 'the inner responder was not asked'); assert.deepEqual(m.said, [out]);
    assert.ok(ops.includes('appleModel.open') && ops.includes('appleModel.respond'));
    assert.equal(peekWhich('wm-s', Number.MIN_SAFE_INTEGER)?.askedOn, 'T2', 'the question is open');
    // lookFirst turns are left to the desk
    resetWhichForTests(); noteUsedForNext('wm-s', { turnId: 'T1', items: [MAC, MONITORS] });
    await withMemory(responder, { search: (async () => ({ hits: [], episodes: [] })) as never }).respond("That's wrong.", whichCtx({ sessionId: 'wm-s', currentTurnId: 'T3', lookFirst: true }).context);
    assert.equal(inner, 1); assert.equal(peekWhich('wm-s', Number.MIN_SAFE_INTEGER), null);
  } finally { setNativeTransportForTests(null); resetWhichForTests(); }
});

/* ── C4: the observer ── */
type Call = [string, ...unknown[]];
function observerRig(sessionId: string, startedAt: number) {
  const calls: Call[] = [];
  const obs = createMemoryObserver({ learn: (async (id: string, text: string) => { calls.push(['learn', id, text]); return null; }) as never,
    used: (async (ids: string[], o: unknown) => { calls.push(['used', ids, o]); return []; }) as never,
    correct: (async (...a: unknown[]) => { calls.push(['correct', ...a]); return { corrected: true }; }) as never,
    ended: (async () => ({ queued: 0 })) as never, active: (async () => ({})) as never, handover: async () => null });
  let s: TaiSessionV1 = newTaiSession({ sessionId, mode: 'qwen-apple', at: startedAt });
  const send = (e: Record<string, unknown>) => { const ev = { epoch: s.epoch, at: startedAt + 1, ...e } as TaiSessionEvent; s = reduceTaiSession(s, ev); obs.observe(ev, s); };
  const reply = (id: string, text: string) => { send({ type: 'response.started', responseId: id, source: 'qwen-apple' }); send({ type: 'response.generated', responseId: id, text, cumulative: true }); send({ type: 'response.completed', responseId: id, audible: false }); };
  const said = (turnId: string, text: string) => send({ type: 'user.final', turnId, text, source: 'apple-transcribed' });
  send({ type: 'session.requested', mode: 'qwen-apple', egress: 'none' }); send({ type: 'session.connected' });
  return { calls, send, reply, said, started: () => s.startedAt, of: (k: string) => calls.filter(c => c[0] === k) };
}
const R1 = 'On the Genelec monitors and the 16 GB Mac, 256 is fine.';
const MAC_ITEM = { id: 'n1', text: 'The owner works on a 16 GB Mac.', tier: 'noticed' as const }, MON_ITEM = { id: 'n2', text: 'The owner mixes on Genelec monitors.', tier: 'noticed' as const };
async function twoUsed(sessionId: string, at: number) {
  resetWhichForTests(); resetRecallsForTests();
  const r = observerRig(sessionId, at);
  r.send({ type: 'user.typed', turnId: 'T1', text: 'How big a buffer on my setup?' }); await settle();
  noteRecall('T1', [MAC_ITEM, MON_ITEM]); r.reply('R1', R1); await settle();
  return r;
}
const OPEN = Number.MAX_SAFE_INTEGER;   // an `at` far ahead: the question is never lapsed by the real clock
await provesAsync({ ...C, id: 'v6886.s4b.c4_a_spoken_correction_still_finds_the_memory_when_her_reply_completes_first', sourceRef: 'observer.ts pendingByReply / takePending (the 6 s settle)' }, async () => {
  const r = await twoUsed('c4-o1', 1000);
  r.said('T2', "No, it's a 32 GB Mac");                 // spoken: read after SPOKEN_TURN_SETTLE_MS
  r.reply('R2', 'Got it, thirty-two it is.');           // her reply completes first, with nothing recalled for T2
  await settle();
  assert.deepEqual(r.of('correct'), [['correct', 'n1', "it's a 32 GB Mac", 'T1', r.started(), { sessionId: 'c4-o1', heardOn: 'T2' }]], 'the Mac memory is corrected on the turn it was used');
  assert.equal(r.of('used').length, 0, 'a correction is not a reinforcement');
  resetWhichForTests(); resetRecallsForTests();
});
await provesAsync({ ...C, id: 'v6886.s4b.c4_after_she_asks_which_his_answer_lands_the_correction', sourceRef: 'observer.ts which flow: peekWhich / takeWhich → correct(target.id, replacement, usedOn)' }, async () => {
  const r = await twoUsed('c4-o2', 2000);
  r.said('T2', "No, it's an old thing");
  openWhich('c4-o2', { items: [{ id: 'n1', text: MAC_ITEM.text }, { id: 'n2', text: MON_ITEM.text }], replacement: "it's an old thing", usedOn: 'T1', askedOn: 'T2', at: OPEN });
  r.reply('R2', 'Is it the Mac or the monitors?'); await settle();
  assert.deepEqual(r.of('correct'), [], 'no "unclear" record for the turn she asked on');
  assert.equal(r.of('learn').filter(c => /old thing/.test(String(c[2]))).length, 0, 'and it is not learned');
  r.said('T3', 'The monitors, the Genelec ones.'); await settle();
  assert.deepEqual(r.of('correct'), [['correct', 'n2', "it's an old thing", 'T1', r.started(), { sessionId: 'c4-o2', heardOn: 'T3' }]], 'the monitors memory gets the replacement, credited to the turn it was used on');
  assert.equal(r.of('learn').filter(c => /Genelec/.test(String(c[2]))).length, 0, 'his answer is not learned');
  assert.equal(r.of('used').length, 0); assert.equal(peekWhich('c4-o2', 0), null, 'the question is closed');
  // the next turn is ordinary again
  r.said('T4', 'Thanks.'); await settle(); assert.equal(r.of('correct').length, 1, 'nothing more is corrected');
  resetWhichForTests(); resetRecallsForTests();
});
await provesAsync({ ...C, id: 'v6886.s4b.c4_an_answer_that_names_neither_is_recorded_unclear_with_both_ids', sourceRef: 'observer.ts which flow (no memory singled out)' }, async () => {
  const r = await twoUsed('c4-o3', 3000);
  r.said('T2', "That's wrong.");
  openWhich('c4-o3', { items: [{ id: 'n1', text: MAC_ITEM.text }, { id: 'n2', text: MON_ITEM.text }], replacement: null, usedOn: 'T1', askedOn: 'T2', at: OPEN });
  r.reply('R2', 'Which one, the Mac or the monitors?'); await settle();
  r.said('T3', 'Neither, never mind that.'); await settle();
  assert.deepEqual(r.of('correct'), [['correct', null, null, 'T1', r.started(), { sessionId: 'c4-o3', heardOn: 'T3', unclear: ['n1', 'n2'] }]], 'recorded as not sure which, on T3');
  assert.equal(peekWhich('c4-o3', 0), null, 'the question is closed');
  resetWhichForTests(); resetRecallsForTests();
});
await provesAsync({ ...C, id: 'v6886.s4b.c4_a_lapsed_question_leaves_his_next_turn_an_ordinary_turn', sourceRef: 'observer.ts peekWhich lapse (WHICH_OPEN_MS)' }, async () => {
  const r = await twoUsed('c4-o4', 4000);
  r.said('T2', "That's wrong.");
  openWhich('c4-o4', { items: [{ id: 'n1', text: MAC_ITEM.text }, { id: 'n2', text: MON_ITEM.text }], replacement: null, usedOn: 'T1', askedOn: 'T2', at: 0 });   // asked at the epoch: long lapsed by any real clock
  r.reply('R2', 'Which one, the Mac or the monitors?'); await settle();
  r.said('T3', 'I always mix on the Genelec monitors at night.'); await settle();
  assert.deepEqual(r.of('correct').map(c => (c[5] as { heardOn: string }).heardOn), ['T2'], 'only T2 (the lapsed question counts as not asked, so it is "not sure which" as in session 4); his T3 corrected nothing');
  assert.equal(r.of('learn').filter(c => /Genelec/.test(String(c[2]))).length, 1, 'T3 is learned like any turn of his');
  resetWhichForTests(); resetRecallsForTests();
});

finishEvidenceSuite('v6.8.8.6 session 4B Gate C4 — she asks which memory (question, open state, his answer lands it, lapse), a spoken correction finds its memory');
