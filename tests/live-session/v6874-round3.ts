// v6.8.7.4 corrective round 3 (after Ty's six onit-a receipts on c4e3f88 and his session tai-mwjxxavm-p1504q). Each case
// states the finding it answers. K1 (swallowed speech) is in v6874-floor.ts and the LocAI Voice simulation
// (tai-voice-bargein.ts); here: K2 (the pending clarifying question), K3 (Qwen's prompt reuse), K4 (where native calls
// spend their time). Real code with recording stand-ins. $0, no model.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { lookRequest, takeLookOrder, resetLookForTests } from '../../src/utils/tai/senses/look';
import { withPointingAsk, resetPointingAskForTests, POINTING_ASK_LINE, endsPendingQuestion, replyMayTurnOnASense, type PointingReader, type PointingRefersTo } from '../../src/utils/tai/senses/pointingAsk';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { createQwenResponder, qwenHistory, warmDifference, interruptedNote } from '../../src/utils/tai/qwenResponder';
import { HANDOVER_HEADER } from '../../src/utils/tai/persona';
import { announceConversationNote } from '../../src/utils/tai/memory/conversationNote';
import { loadTaiBehavior } from '../../src/utils/tai/behaviorPrefs';
import type { TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { noteNativeHop, turnLoad, resetPageLoadForTests } from '../../src/utils/tai/telemetry/pageLoad';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };

function rig(reader: Partial<PointingReader> = {}) {
  resetPointingAskForTests(); resetLookForTests();
  const seen: Array<{ text: string; looked: ReturnType<typeof takeLookOrder>; request: ReturnType<typeof lookRequest> }> = [];
  const calls = { refersTo: 0 };
  const inner = { source: 'qwen-apple', label: 'x', respond: async (t: string) => { const request = lookRequest(t); seen.push({ text: t, request, looked: takeLookOrder(t) }); return `model: ${t}`; } } as unknown as TaiResponder;
  const r = withPointingAsk(inner, { desk: { fact: () => null },
    reader: { about: async () => false, refersTo: async o => { calls.refersTo++; return reader.refersTo ? reader.refersTo(o) : 'nothing'; } } });
  const routes: Array<Record<string, unknown>> = [];
  const ctx = (): TaiResponderContext => ({ turnIndex: 1, currentTurnId: `t${Math.random()}`, sessionId: 's1', origin: 'active-speech', onRoute: x => routes.push(x as never) });
  return { r, seen, calls, routes, ctx };
}

// ── K2: Ty's two sentences. "What is that?" got the clarifying question; his answer was lost (K1); "What is the capital
// of France?" was then taken as the answer, read as "holding", and the camera came on. ──
await provesAsync({ ...C, id: 'v6874.k2.a_complete_question_ends_the_pending_question_and_is_answered', sourceRef: 'senses/pointingAsk.withPointingAsk → endsPendingQuestion (completeRequest, pointsAtOne)' }, async () => {
  // Even a model that reads it as "holding" (what happened on Ty's Mac) never gets the chance.
  const { r, seen, calls, routes, ctx } = rig({ refersTo: async () => 'holding' });
  assert.equal(await r.respond('What is that?', ctx()), POINTING_ASK_LINE, 'sentence 1: one clarifying question');
  assert.equal(seen.length, 0);
  assert.equal(await r.respond('What is the capital of France?', ctx()), 'model: What is the capital of France?', 'sentence 2 is answered as itself');
  assert.equal(calls.refersTo, 0, 'it is not read as an answer at all');
  assert.equal(seen[0]!.request, null, 'no camera, no screen'); assert.equal(seen[0]!.looked, null, 'no look ordered');
  assert.match(String(routes.at(-1)!.reason), /new question/);
  // The pending question has ended: the next sentence is ordinary too.
  assert.equal(await r.respond('And what about Spain?', ctx()), 'model: And what about Spain?');
  assert.equal(seen.at(-1)!.looked, null);
  assert.equal(endsPendingQuestion('What is the capital of France?'), true);
  for (const t of ['the thing in my hand', 'What is this thing in my hand?', 'that error on the screen', 'camera', 'what I am holding']) assert.equal(endsPendingQuestion(t), false, t);
});

await provesAsync({ ...C, id: 'v6874.k2.a_sense_turns_on_only_when_the_reply_points_at_one', sourceRef: 'senses/pointingAsk.withPointingAsk → replyMayTurnOnASense (isQuestion, pointsAtOne)' }, async () => {
  // A short question that points at nothing, read by a model as "screen": nothing turns on.
  { const { r, seen, ctx } = rig({ refersTo: async () => 'screen' });
    await r.respond('What is that?', ctx());
    await r.respond('Is it going to rain?', ctx());
    assert.equal(seen[0]!.request, null); assert.equal(seen[0]!.looked, null); }
  // Replies that point at one still work, read by the model (a plain answer, or a question that points).
  const cases: Array<[string, PointingRefersTo, 'camera' | 'screen']> = [['the little brass thing I just picked up', 'holding', 'camera'], ['What is this thing in my hand?', 'holding', 'camera'], ['that error box on the screen', 'screen', 'screen']];
  for (const [reply, refers, source] of cases) {
    const { r, seen, ctx } = rig({ refersTo: async () => refers });
    await r.respond('What is that?', ctx()); await r.respond(reply, ctx());
    assert.equal(seen[0]!.request, source, reply); assert.equal(seen[0]!.looked?.question, 'What is that?', 'for the question he first asked');
  }
  for (const t of ['What is the capital of France?', 'Is it going to rain?', 'how far is the moon']) assert.equal(replyMayTurnOnASense(t), false, t);
  for (const t of ['the mug', 'the little brass thing I just picked up', 'What is this?', 'whats on my screen']) assert.equal(replyMayTurnOnASense(t), true, t);
});


// ── K3: Qwen read only 512 cached tokens of about 1,800 on every speed-check turn (36%). The warm read after a reply read
// that reply as written; the speed check then ended the reply (Stop), and the next turn wrote it as "[Previous response
// interrupted. …]". The first differing token was that reply's first: just under 1,024 (system about 980 tokens), so only
// the 512 checkpoint could be reused. And the first turn of a conversation was warmed with the previous conversation's note. ──
const user = (id: string, text: string) => ({ id, role: 'user', source: 'typed', recognizedOn: 'none', status: 'final', revisions: 0, startedAt: 1, updatedAt: 1, text }) as TaiTurnV1;
const said = (id: string, text: string, delivery: string, heardText = '') => ({ id, role: 'assistant', responseId: id, source: 'typed', generatedText: text, heardText, heardMs: 0, delivery, startedAt: 1, updatedAt: 1 }) as unknown as TaiTurnV1;

proves({ ...C, id: 'v6874.k3.a_cut_short_reply_stays_as_written', sourceRef: 'qwenResponder.historyMessages / qwenHistory (trailingNote)' }, () => {
  const h = qwenHistory([user('u1', 'Why is the sky blue?'), said('a1', 'Because of Rayleigh scattering.', 'interrupted', 'Because of'), user('u2', 'And sunsets?'), said('a2', 'Longer path.', 'cancelled')], undefined, null);
  assert.deepEqual(h.messages.map(m => m.content), ['Why is the sky blue?', 'Because of Rayleigh scattering.', `${interruptedNote('Because of')}\n\nAnd sunsets?`, 'Longer path.']);
  assert.equal(h.trailingNote, interruptedNote(''), 'the last cut-short reply is noted in the turn that follows it');
  assert.equal(qwenHistory([user('u1', 'Hi'), said('a1', 'Hello.', 'heard')], undefined, null).trailingNote, null);
  assert.match(interruptedNote('Because of'), /Reported spoken text: Because of\./, 'the same facts as before: what was heard, and that the rest may only have been shown');
});

proves({ ...C, id: 'v6874.k3.where_a_request_first_differs_from_the_warm_read', sourceRef: 'qwenResponder.warmDifference' }, () => {
  const sys = { role: 'system' as const, content: 'FIXED PART.SLOW PART' };
  const primed = [sys, { role: 'user' as const, content: 'Hi' }, { role: 'assistant' as const, content: 'Hello there.' }];
  assert.deepEqual(warmDifference(primed, [...primed, { role: 'user', content: 'Next' }], 11), { kind: 'none', message: 3, offset: 0, noteInWarm: false, noteInRequest: false });
  assert.deepEqual(warmDifference(primed, [sys, primed[1]!, { role: 'assistant', content: '[Previous response interrupted. Hello there.]' }, { role: 'user', content: 'x' }], 11), { kind: 'earlier-reply', message: 2, offset: 0, noteInWarm: false, noteInRequest: false });
  assert.deepEqual(warmDifference(primed, [{ role: 'system', content: 'FIXED PART.OTHER' }, { role: 'user', content: 'x' }], 11), { kind: 'system-slow', message: 0, offset: 11, noteInWarm: false, noteInRequest: false });
  assert.deepEqual(warmDifference(primed, [{ role: 'system', content: 'FIXED BART.SLOW PART' }, { role: 'user', content: 'x' }], 11), { kind: 'system-fixed', message: 0, offset: 6, noteInWarm: false, noteInRequest: false });
  assert.deepEqual(warmDifference([sys], [sys, { role: 'user', content: 'x' }], 11).kind, 'none');
  // v6.8.8.1 B1 (F5's carried check): whether her note was in the warm read and in the request, so a difference where the note
  // begins says which side lacked it.
  const noted = { role: 'system' as const, content: `FIXED PART.SLOW PART\n${HANDOVER_HEADER}\nA line.` };
  assert.deepEqual(warmDifference([sys, primed[1]!], [noted, primed[1]!, { role: 'user', content: 'x' }], 11), { kind: 'system-slow', message: 0, offset: 20, noteInWarm: false, noteInRequest: true });
  assert.deepEqual(warmDifference([noted], [sys, { role: 'user', content: 'x' }], 11), { kind: 'system-slow', message: 0, offset: 20, noteInWarm: true, noteInRequest: false });
});

await provesAsync({ ...C, id: 'v6874.k3.the_turn_after_a_cut_short_reply_starts_with_the_warm_read', sourceRef: 'qwenResponder.respond → nextPrefix prime → next respond (warmRead.differs); memory/conversationNote → prime(true)' }, async () => {
  const identity = { id: 'mlx-community/Qwen3.5-4B-MLX-4bit', runtime: 'mlx-vlm', runtimeVersion: '0.7.8', contextTokens: 16384, fixture: false, configSha256: 'a'.repeat(64) };
  const primes: Array<Array<{ role: string; content: string }>> = [], generates: Array<Array<{ role: string; content: string }>> = [];
  const nd = (lines: unknown[]) => new Response(lines.map(l => JSON.stringify(l)).join('\n') + '\n', { headers: { 'content-type': 'application/x-ndjson' } });
  const launcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input), body = init?.body ? JSON.parse(String(init.body)) : null;
    if (url.endsWith('/status')) return Response.json({ state: 'ready', configured: { pythonExists: true, modelExists: true }, health: { identity } });
    if (url.endsWith('/prime')) { primes.push(body.messages); return Response.json({ ok: true, ms: 5, boundaryTokens: 100 }); }
    if (url.endsWith('/generate')) { generates.push(body.messages); const requestId = body.requestId; return nd([{ requestId, type: 'started', identity }, { requestId, type: 'text', text: 'Because of Rayleigh scattering.' }, { requestId, type: 'completed', metrics: { promptTokens: 10, cachedPromptTokens: 0 } }]); }
    return Response.json({ ok: true });
  }) as typeof fetch;
  const q = createQwenResponder({ fetchImpl: launcher, pollMs: 1 });
  await q.prepare!(new AbortController().signal);
  const settle = async () => { for (let i = 0; i < 50 && !primes.length; i++) await new Promise(r => setTimeout(r, 5)); };
  await settle();
  // A new conversation loads a newer note than the last one Qwen saw: the system message is warm-read again with it.
  const before = primes.length;
  announceConversationNote('About Ty: plays guitar.');
  for (let i = 0; i < 50 && primes.length === before; i++) await new Promise(r => setTimeout(r, 5));
  assert.ok(primes.length > before, 'a newly loaded note is warm-read before the first turn');
  assert.match(primes.at(-1)![0]!.content, /plays guitar/);
  const receipts: Array<Record<string, unknown>> = [];
  const ctx = (history: TaiTurnV1[], id: string) => ({ turnIndex: 1, currentTurnId: id, sessionId: 's1', origin: 'typed' as const, history, handoverNote: 'About Ty: plays guitar.', behaviorText: loadTaiBehavior().text, onReceipt: (r: unknown) => receipts.push(r as Record<string, unknown>) });
  const firstWarm = primes.at(-1)!;
  await q.respond('Why is the sky blue?', ctx([user('u1', 'Why is the sky blue?')], 'u1'));
  assert.deepEqual(generates[0]!.slice(0, firstWarm.length), firstWarm, 'the first turn starts with the system message as warm-read (the new note in it)');
  for (let i = 0; i < 50 && primes.at(-1)!.length < 3; i++) await new Promise(r => setTimeout(r, 5));
  const warm = primes.at(-1)!;
  assert.equal(warm.length, 3, 'after the reply: the system message, his question and the reply, warm-read');
  // The speed check ends the reply (Stop): the next turn's history has it as interrupted.
  await q.respond('And sunsets?', ctx([user('u1', 'Why is the sky blue?'), said('a1', 'Because of Rayleigh scattering.', 'interrupted', 'Because of'), user('u2', 'And sunsets?')], 'u2'));
  assert.deepEqual(generates[1]!.slice(0, warm.length), warm, 'the next request begins with everything that was warm-read');
  assert.match(generates[1]!.at(-1)!.content, /^\[TIA's previous reply was interrupted\. Reported spoken text: Because of\./, 'the cut is noted in this turn\'s own message');
  const differs = (receipts.at(-1)?.warmRead as { differs?: { kind: string } } | undefined)?.differs;
  assert.deepEqual(differs?.kind, 'none', 'and the turn record says so');
});


// ── K4: native app calls took 1.8 s typically, 4.5 s worst (SLOWEST_NATIVE_APP_SLOW), and the receipt could not say which
// operation or whether the time was the work or a wait for the app's main thread. Each call is now kept by name with its
// page, launcher and app time and the app's main-thread wait; LocAI Voice's operations are timed the same way. ──
proves({ ...C, id: 'v6874.k4.native_calls_by_name_with_the_main_thread_wait', sourceRef: 'telemetry/pageLoad.noteNativeHop (queuedMs) → turnLoad.ops / slowQueuedMs' }, () => {
  resetPageLoadForTests();
  const t = 1_000_000;
  noteNativeHop(1840, { ms: 1835, roundTripMs: 1837, queuedMs: 4 }, t + 10, 'senses.appleModel.decide');
  noteNativeHop(120, { ms: 20, roundTripMs: 30, queuedMs: 95 }, t + 20, 'senses.hands.desk.look');
  noteNativeHop(15, { ms: 3, roundTripMs: 6 }, t + 30, 'voice.speak');
  noteNativeHop(9, null, t + 5000, 'voice.replyEnd');   // outside the turn
  const l = turnLoad(t, t + 1000, null)!;
  assert.equal(l.slowOp, 'senses.appleModel.decide'); assert.equal(l.slowQueuedMs, 4, 'the slowest call was the work, not a wait');
  assert.deepEqual(l.ops, [
    { op: 'senses.appleModel.decide', pageMs: 1840, launcherMs: 1837, nativeMs: 1835, queuedMs: 4 },
    { op: 'senses.hands.desk.look', pageMs: 120, launcherMs: 30, nativeMs: 20, queuedMs: 95 },
    { op: 'voice.speak', pageMs: 15, launcherMs: 6, nativeMs: 3 }]);
  assert.doesNotMatch(JSON.stringify(l), /[a-z]{3,} [a-z]{3,} [a-z]{3,}/i, 'names and numbers only');
});

finishEvidenceSuite('v6.8.7.4 corrective round 3 — K2 the clarifying question, K3 prompt reuse, K4 native calls');
