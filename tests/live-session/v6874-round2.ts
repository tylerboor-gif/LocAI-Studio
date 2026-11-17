// v6.8.7.4 corrective round 2 (after Owner Checkpoint A2 on 0f664d19). Each case states the finding from Ty's Mac that it
// answers: R1 (a sentence that mentions the desk started a camera), R2/R3 (a pointing question with nothing to point at
// was answered from the carried thread), R4 (the page's own held connections filled the browser's six), Q1/Q2 (the speed
// and continuity checks' pacing), and the turn record's start time. Real code with recording stand-ins. $0, no model.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { lookRequest, iphoneLookHint, deskLookRequest, asksToLook, orderLook, takeLookOrder, resetLookForTests } from '../../src/utils/tai/senses/look';
import { withPointingAsk, pointsOutside, resetPointingAskForTests, POINTING_ASK_LINE, type PointingReader, type PointingRefersTo } from '../../src/utils/tai/senses/pointingAsk';
import { holdOpen, whileOpen, crowded, pollHoldMs, onCrowded, openWorst, openNow, resetLauncherPoolForTests } from '../../src/utils/launcherPool';
import { noteNativeHop, turnLoad, resetPageLoadForTests } from '../../src/utils/tai/telemetry/pageLoad';
import { registerSpeedScriptHost, runSpeedScript, speedScriptPart } from '../../src/utils/tai/telemetry/speedScript';
import { closesEarly } from '../../src/utils/tai/floor/finishRule';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import type { TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

proves({ ...C, id: 'v6874.r2.r1.a_sentence_that_mentions_a_subject_starts_no_sense', sourceRef: 'senses/look.ts asksToLook / iphoneLookHint / lookRequest' }, () => {
  // Ty, spoken, Desk Lab off: this sentence was routed as a desk look (Desk View, consent granted, blank capture).
  // The rule was: any look verb anywhere ("check") plus the word "desk" anywhere.
  const mentions = [
    'I am thinking about moving my desk closer to the window, so what should I check first?',
    'I am thinking about moving my desk closer to the window so what should I check first',
    'My desk is too small, what should I look at when buying a new one?',
    "I can't see my desk under all this paper",
    'I need to check my phone bill',
    'Can you check whether the store has a standing desk in stock',
    'Read me the reviews of that desk lamp',
    'Show me a good desk lamp',
    'Should I see a doctor about my wrist? It hurts at my desk.',
    'I see, so the window should stay closed',
    'We should look at moving the camera shop order',
    'The view from my desk is nice, what should I read next?',
    'I want to see if a second display is worth it',
    'my phone is on the desk', 'I bought a new desk', 'call my phone',
  ];
  for (const t of mentions) { assert.equal(lookRequest(t), null, t); assert.equal(iphoneLookHint(t), null, t); assert.equal(deskLookRequest(t), false, t); }
  // What he asks for in so many words still looks, exactly as before.
  const asks: Array<[string, 'camera' | 'screen']> = [['TAI look at my desk', 'camera'], ["What's on my desk?", 'camera'], ['can you look at my desk and find my keys', 'camera'], ['check my desk', 'camera'],
    ['TAI, look at the desk view', 'camera'], ['look at my phone', 'camera'], ['look at my phone screen', 'screen'], ['look at my screen', 'screen'], ['look at this window', 'screen'], ['can you see me on the camera', 'camera'], ['what is on the screen', 'screen']];
  for (const [t, want] of asks) assert.equal(lookRequest(t), want, t);
  assert.equal(asksToLook('check, and my desk is fine', 'check', '(?:my|the)\\s+desk'), false, 'a comma ends the clause');
  assert.equal(asksToLook('check my desk', 'check', '(?:my|the)\\s+desk'), true);
});

// ── R2 / R3 ──
const turn = (id: string, role: 'user' | 'assistant', text: string): TaiTurnV1 => (role === 'user'
  ? { id, role, source: 'typed', recognizedOn: 'none', status: 'final', revisions: 0, startedAt: 1, updatedAt: 1, text }
  : { id, role, responseId: id, source: 'typed', generatedText: text, heardText: text, heardMs: 0, delivery: 'heard', startedAt: 1, updatedAt: 1 }) as TaiTurnV1;
function rig(reader: Partial<PointingReader> = {}, deskLive = false) {
  resetPointingAskForTests(); resetLookForTests();
  const seen: Array<{ text: string; looked: ReturnType<typeof takeLookOrder>; request: ReturnType<typeof lookRequest> }> = [];
  const calls = { about: 0, refersTo: 0, last: null as null | { question: string; reply: string; lastReply: string | null; senses: readonly string[] } };
  const inner = { source: 'qwen-apple', label: 'x', respond: async (t: string) => { const request = lookRequest(t); seen.push({ text: t, request, looked: takeLookOrder(t) }); return `model: ${t}`; } } as unknown as TaiResponder;
  const r = withPointingAsk(inner, { desk: { fact: () => (deskLive ? ({ live: true } as never) : null) },
    reader: { about: async (q, l) => { calls.about++; return reader.about ? reader.about(q, l) : false; }, refersTo: async o => { calls.refersTo++; calls.last = o; return reader.refersTo ? reader.refersTo(o) : 'nothing'; } } });
  const routes: Array<Record<string, unknown>> = [];
  const ctx = (extra: Partial<TaiResponderContext> = {}): TaiResponderContext => ({ turnIndex: 1, currentTurnId: `t${Math.random()}`, sessionId: 's1', origin: 'active-speech', onRoute: x => routes.push(x as never), ...extra });
  return { r, seen, calls, routes, ctx };
}

await provesAsync({ ...C, id: 'v6874.r2.r3.a_pointing_question_first_in_a_conversation_is_asked_about_not_answered_from_the_thread', sourceRef: 'senses/pointingAsk.withPointingAsk (rule: nothing said yet in this conversation)' }, async () => {
  // Ty opened a conversation with "What is that?"; Apple answered about the carried thread's last topic (a guitar solo).
  const { r, seen, calls, routes, ctx } = rig();
  assert.equal(await r.respond('What is that?', ctx()), POINTING_ASK_LINE);
  assert.equal(seen.length, 0, 'no model was asked, so the earlier conversation could not answer it');
  assert.equal(calls.about + calls.refersTo, 0, 'and by rule: no model read either');
  assert.deepEqual([routes.at(-1)!.answeredBy, routes.at(-1)!.intent], ['none', 'clarify']);
  assert.equal(lookRequest('What is that?'), null, 'nothing was turned on');
  // The rule is the existing short pointing question, for words that point outside the conversation.
  for (const t of ['What is that?', "What's this?", 'who is that', 'What are these?', 'where does this go']) assert.equal(pointsOutside(t), true, t);
  for (const t of ['What is it?', 'Why is the sky blue?', 'What is the capital of France?', 'Thanks, that helps.', 'that is nice']) assert.equal(pointsOutside(t), false, t);
  assert.equal(closesEarly('What is that?'), true, 'and it still closes after the short silence');
});

await provesAsync({ ...C, id: 'v6874.r2.r2.his_reply_is_read_by_the_model_and_resolves_to_one_of_five', sourceRef: 'senses/pointingAsk.withPointingAsk → PointingReader.refersTo → look.ts orderLook / qwenResponder takeLookOrder' }, async () => {
  const cases: Array<[string, PointingRefersTo, 'camera' | 'screen' | null, 'desk' | null]> = [
    ['the little brass thing I just picked up', 'holding', 'camera', null], ['that error box that just popped up', 'screen', 'screen', null],
    ['the cable over there by the lamp', 'pointing', 'camera', 'desk'], ['the word you used a second ago', 'last-reply', null, null], ['oh, nothing', 'nothing', null, null]];
  for (const [reply, refers, source, subject] of cases) {
    const { r, seen, calls, ctx } = rig({ refersTo: async () => refers });
    await r.respond('What is that?', ctx());
    const out = await r.respond(reply, ctx());
    assert.equal(calls.refersTo, 1, `${refers}: a free-worded reply is read by the model, once`);
    assert.deepEqual([calls.last!.question, calls.last!.reply, calls.last!.lastReply], ['What is that?', reply, null], 'with the pending question');
    assert.ok(calls.last!.senses.length >= 3, 'and the senses available');
    assert.equal(seen.length, 1); assert.equal(out, `model: ${reply}`);
    if (source) { assert.equal(seen[0]!.request, source, `${refers}: the turn is routed as that look`); assert.deepEqual([seen[0]!.looked?.source, seen[0]!.looked?.subject, seen[0]!.looked?.question], [source, subject, 'What is that?'], 'one look, for the question he first asked'); }
    else { assert.equal(seen[0]!.request, null, `${refers}: nothing is looked at`); assert.equal(seen[0]!.looked, null); }
    // One clarifying question: the turn after his reply is never asked again.
    assert.equal(await r.respond('What is this?', ctx()), 'model: What is this?');
  }
});

await provesAsync({ ...C, id: 'v6874.r2.r2.rules_stay_for_the_obvious_cases_and_as_the_guard', sourceRef: 'senses/pointingAsk.withPointingAsk (lookClarificationAnswer, lookRequest, deskTurnIsMine, the Desk Lab, model failure)' }, async () => {
  // Obvious answers are LocAI's existing rule: no model.
  for (const [reply, source] of [['the screen', 'screen'], ['camera', 'camera']] as const) {
    const { r, seen, calls, ctx } = rig({ refersTo: async () => 'nothing' });
    await r.respond('What is that?', ctx()); await r.respond(reply, ctx());
    assert.equal(calls.refersTo, 0, `"${reply}" needs no model`); assert.equal(seen[0]!.looked?.source, source);
  }
  { const { r, seen, calls, ctx } = rig();
    await r.respond('What is that?', ctx());
    assert.equal(await r.respond('never mind', ctx()), 'Okay.'); assert.equal(calls.refersTo, 0); assert.equal(seen.length, 0, 'dropped: nothing looked at, no model'); }
  // The model unavailable: nothing is turned on; the reply is an ordinary turn.
  { const { r, seen, ctx } = rig({ refersTo: async () => { throw new Error('model unavailable'); } });
    await r.respond('What is that?', ctx()); await r.respond('the thing by the lamp', ctx());
    assert.deepEqual([seen.length, seen[0]!.request, seen[0]!.looked], [1, null, null]); }
  // The Desk Lab on: the desk's own rules handle a pointing question; this never asks.
  { const { r, seen, ctx } = rig({}, true); assert.equal(await r.respond('What is that?', ctx()), 'model: What is that?'); assert.equal(seen.length, 1); }
  // A turn that is not Ty's own here (the wake word, a phone, an automation) is never asked and never resolves a look.
  { const { r, seen, ctx } = rig(); assert.equal(await r.respond('What is that?', ctx({ origin: 'ambient-wake' })), 'model: What is that?'); assert.equal(seen.length, 1); }
  // Another conversation's question never carries over.
  { const { r, seen, calls, ctx } = rig({ refersTo: async () => 'screen' });
    await r.respond('What is that?', ctx()); await r.respond('the error box', ctx({ sessionId: 's2' }));
    assert.equal(calls.refersTo, 0); assert.equal(seen[0]!.looked, null); }
  // After a reply of TAI's in THIS conversation the model says whether the question is about it; only if not, TAI asks.
  const history = [turn('u1', 'user', 'Which capo should I buy?'), turn('a1', 'assistant', 'A Shubb C1 is a solid choice.')];
  { const { r, seen, calls, ctx } = rig({ about: async () => true });
    assert.equal(await r.respond('What is that?', ctx({ history })), 'model: What is that?'); assert.deepEqual([calls.about, seen.length], [1, 1]); }
  { const { r, seen, calls, ctx } = rig({ about: async () => false, refersTo: async () => 'last-reply' });
    assert.equal(await r.respond('What is that?', ctx({ history })), POINTING_ASK_LINE); assert.equal(seen.length, 0);
    await r.respond('the C1 you mentioned', ctx({ history })); assert.equal(calls.last!.lastReply, 'A Shubb C1 is a solid choice.'); assert.equal(seen[0]!.looked, null); }
  // A carried thread is not "this conversation": its turns never count as something just said (R3).
  { const { r, seen, calls, ctx } = rig({ about: async () => true });
    const carried = [turn('carried:u9', 'user', '(From the earlier conversation that ended at 2:14 pm) How should I attack a difficult guitar solo?'), turn('carried:a9', 'assistant', 'Slow it down and loop it.')];
    assert.equal(await r.respond('What is that?', ctx({ history: carried })), POINTING_ASK_LINE); assert.deepEqual([calls.about, seen.length], [0, 0]); }
  // An ordered look is for one exact sentence, once.
  resetLookForTests(); orderLook({ forText: 'the mug', source: 'camera', subject: null, question: 'What is that?' });
  assert.equal(lookRequest('another sentence'), null); assert.equal(lookRequest('the mug'), 'camera'); assert.ok(takeLookOrder('the mug')); assert.equal(lookRequest('the mug'), null);
});

// ── R4 ──
await provesAsync({ ...C, id: 'v6874.r2.r4.always_on_polls_give_way_while_a_conversation_or_the_desk_holds_a_stream', sourceRef: 'launcherPool.ts holdOpen / pollHoldMs / onCrowded / openWorst; telemetry/pageLoad.turnLoad' }, async () => {
  // Ty's receipts: the browser held launcher requests 4.9–5.7 s typically, 10.8 s worst. The page kept 2–4 long polls
  // open all the time, plus LocAI Voice's stream, the reply's stream and the Desk Lab's frames: six or more of six.
  resetLauncherPoolForTests(); resetPageLoadForTests();
  assert.equal(pollHoldMs(20_000), 20_000, 'with nothing else open a poll holds as before');
  const t0 = Date.now();
  const poll1 = holdOpen('poll'), poll2 = holdOpen('poll');
  assert.equal(crowded(), false, 'polls alone crowd nothing');
  let gaveWay = 0; const off = onCrowded(() => { gaveWay++; });
  const events = holdOpen('events');
  assert.equal(crowded(), true); assert.equal(pollHoldMs(20_000), 0, 'a conversation is on: the poll asks without holding a connection');
  assert.ok(gaveWay >= 1, 'a poll already holding one is told to give it back');
  const desk = holdOpen('desk'), reply = holdOpen('reply');
  await whileOpen('call', async () => { assert.equal(openNow().total, 6); });
  await sleep(2);
  const worst = openWorst(t0, Date.now())!;
  assert.deepEqual([worst.total, worst.kinds.poll, worst.kinds.events, worst.kinds.desk, worst.kinds.reply, worst.kinds.call], [6, 2, 1, 1, 1, 1], 'the receipt can say how many were open and of what kind');
  noteNativeHop(4100, { ms: 300, roundTripMs: 320 }, Date.now(), 'handPose.deskOp.look');
  const load = turnLoad(t0, Date.now() + 1, null)!;
  assert.deepEqual([load.openWorst, load.openKinds?.poll, load.slowOp, load.pageWorstMs, load.nativeWorstMs], [6, 2, 'handPose.deskOp.look', 4100, 300], 'and which call was slow: 4.1 s seen by the page, 0.3 s in the native app');
  reply(); desk(); events(); events();
  assert.equal(crowded(), false); assert.equal(pollHoldMs(25_000), 25_000, 'the conversation over: polls hold again');
  poll1(); poll2(); off();
  assert.equal(openNow().total, 0);
});

// ── Q1 / Q2 ──
await provesAsync({ ...C, id: 'v6874.r2.q1.the_speed_check_waits_for_the_voice_and_the_warm_read_then_two_seconds', sourceRef: 'telemetry/speedScript.runSpeedScript (answerState → endReply → quiet → quietMs)' }, async () => {
  // The Checkpoint A pacing typed the next sentence while Qwen's warm read of the last one was still running.
  const log: string[] = []; let active = false, warm = false, ended = 0;
  registerSpeedScriptHost({
    say: async () => { assert.equal(active, false, 'never typed over a reply'); assert.equal(warm, false, 'never typed during a warm read'); log.push('say'); active = true; return { accepted: true }; },
    replyActive: () => active, answerState: () => ({ firstSound: true, textDone: true }),
    endReply: async () => { ended++; log.push('end'); warm = true; setTimeout(() => { active = false; }, 20); setTimeout(() => { warm = false; log.push('warm-done'); }, 60); },
  });
  try {
    const turns = speedScriptPart('speed').slice(0, 3), t0 = Date.now();
    const out = await runSpeedScript({ turns, quietMs: 40, warmReading: () => warm });
    assert.deepEqual([out.state, out.done, ended], ['finished', 3, 3]);
    assert.deepEqual(log, ['say', 'end', 'warm-done', 'say', 'end', 'warm-done', 'say', 'end', 'warm-done'], 'each reply is ended at its first sound; the next sentence waits for the warm read');
    assert.ok(Date.now() - t0 >= 3 * (60 + 40) - 30, 'and then the pause');
  } finally { registerSpeedScriptHost(null); }
});

await provesAsync({ ...C, id: 'v6874.r2.q2.the_second_conversation_starts_after_the_note_is_written', sourceRef: 'telemetry/speedScript.runSpeedScript (second-conversation: noteWrittenAt ≥ the first conversation\'s end)' }, async () => {
  // On 0f664d19 the second conversation started 4 s after the first ended: no thread was found and no note could be loaded.
  const log: string[] = []; let noteAt: number | null = 1000, asked = 0;
  registerSpeedScriptHost({ say: async () => { log.push('say'); return { accepted: true }; }, replyActive: () => false, endConversation: async () => { log.push('end'); setTimeout(() => { noteAt = Date.now(); log.push('note'); }, 40); } });
  try {
    const waits: string[] = [];
    const out = await runSpeedScript({ part: 'continuity', settleMs: 0, restartSettleMs: 0, notePollMs: 10, noteWrittenAt: async () => { asked++; return noteAt; }, onProgress: p => { if (p.reason) waits.push(p.reason); } });
    assert.equal(out.state, 'finished');
    assert.deepEqual(log.slice(0, 4), ['say', 'end', 'note', 'say'], 'the second sentence is typed only after the note about the first conversation exists');
    assert.ok(asked >= 2 && waits.some(w => /note/.test(w)), 'and the card says what it is waiting for');
    // No note in time: it goes on, and the probe says the note was missing.
    await sleep(60); log.length = 0; noteAt = null;
    registerSpeedScriptHost({ say: async () => { log.push('say'); return { accepted: true }; }, replyActive: () => false, endConversation: async () => { log.push('end'); } });
    assert.equal((await runSpeedScript({ part: 'continuity', settleMs: 0, restartSettleMs: 0, notePollMs: 5, noteWaitMs: 30, noteWrittenAt: async () => null })).state, 'finished');
    assert.deepEqual(log.slice(0, 3), ['say', 'end', 'say']);
  } finally { registerSpeedScriptHost(null); }
});

finishEvidenceSuite('v6.8.7.4 corrective round 2: mentions start no sense, the clarifying question, held connections, check pacing');
