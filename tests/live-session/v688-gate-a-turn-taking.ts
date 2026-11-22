// v6.8.8 Gate A item 7 — turn-taking. Three named causes from Ty's checks (tai-mwr70kdf-5uylxp spoken; tai-mwr7a1h1-qkq6ny and
// tai-mwrzja64-sk4wzm typed). Real Apple speech adapter + session controller against a scripted LocAI Voice helper; the
// router's real decision transport against a scripted LocAI Senses. No microphone, recognizer, model or Mac is claimed.
//
//   A  echo tail: with echo cancellation off her reply came back as Ty's turn 1.6 s after it finished playing. A turn that
//      BEGINS within ECHO_TAIL_MS of her reply's end (or while it plays, unless LocAI Voice took it as Ty talking over her)
//      and whose words the shared matcher (memory/echo.ts) calls hers is dropped before it is shown, routed or answered;
//      recorded as numbers and codes. A quick genuine answer is never dropped; nothing is cancelled or restarted for it.
//   B  the settle wait: a long sentence hit the browser's 6 s cap because LocAI Voice reopened the turn (the recognizer
//      re-reported its audio with more words) while the cap ran from the first close. The cap now runs from LocAI Voice's
//      latest word of the turn, so the half sentence is not answered and then restarted.
//   C  the decision's in-app time: the decision's record carries what else Apple's model was doing (counts from LocAI
//      Senses) and the page's round trip.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createAppleSpeechAdapter, echoOfHerReply, ECHO_TAIL_MS, PROVISIONAL_SETTLE_CAP_MS, echoDropStats, type HelperEvent, type SpeechBridge, type HeardReply } from '../../src/utils/tai/appleSpeechAdapter';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import type { TaiResponder } from '../../src/utils/tai/responder';
import type { TaiAssistantTurnV1, TaiUserTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { appleDecide, createTypedRouter, decideParts } from '../../src/utils/tai/router/router';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { ECHO_MIN_WORDS } from '../../src/utils/tai/memory/echo';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

const REPLY = 'Sure, I added the cedar shelf to your build notes and set a reminder for Friday morning.';
// What the microphone heard of it (a recognizer drops and clips words of an echo).
const ECHO = 'i added the cedar shelf to your build notes and set a reminder for friday';

/* ── the pure rule ── */
proves({ claim: undefined as never, id: 'v688.a7.echo_window_is_judged_on_when_the_turn_began', evidence: ['production-behavior'], sourceRef: 'appleSpeechAdapter.ts echoOfHerReply, ECHO_TAIL_MS' }, () => {
  const ended: HeardReply = { responseId: 'r1', text: REPLY, endedAt: 10_000, bargedIn: false };
  const d = echoOfHerReply(ECHO, 11_600, ended, 15_000);   // began 1.6 s after her reply ended, closed 5 s after it
  assert.ok(d, 'Ty\'s case: began 1.6 s after the end; a long echo that closed late is still judged by its start');
  assert.equal(d!.msAfterPlaybackEnd, 1600); assert.equal(d!.beganDuringPlayback, false);
  assert.ok(d!.similarity >= 0.75 && d!.userWords >= ECHO_MIN_WORDS && d!.shared >= 12);
  assert.ok(Object.values(d!).every(v => typeof v === 'number' || typeof v === 'boolean'), 'numbers only');
  assert.equal(echoOfHerReply(ECHO, 10_000 + ECHO_TAIL_MS + 1, ended, 20_000), null, 'began after the window: never judged an echo');
  assert.ok(echoOfHerReply(ECHO, 10_000 + ECHO_TAIL_MS, ended, 20_000), 'the window is inclusive');
  // Began while she was still speaking: judged, unless LocAI Voice took it as Ty talking over her.
  const playing: HeardReply = { responseId: 'r1', text: REPLY, endedAt: null, bargedIn: false };
  assert.equal(echoOfHerReply(ECHO, 9_000, playing, 9_500)?.beganDuringPlayback, true);
  assert.equal(echoOfHerReply(ECHO, 9_000, { ...ended, bargedIn: true }, 12_000), null, 'a confirmed interruption is Ty\'s turn');
  assert.ok(echoOfHerReply(ECHO, 11_000, { ...ended, bargedIn: true }, 12_000), 'began after the end: the barge-in before it does not exempt it');
  // Quick genuine answers are never echoes, however quick.
  for (const quick of ['yes', 'thanks', 'yes please', 'Friday morning works', 'yes, add that to the build notes too', 'what did you add to my build notes for the cedar shelf?'])
    assert.equal(echoOfHerReply(quick, 10_100, ended, 10_500), null, quick);
  assert.equal(echoOfHerReply(ECHO, 10_100, null, 10_500), null, 'nothing played: nothing to echo');
});

/* ── the call site: adapter + controller against a scripted LocAI Voice ── */
let push: (e: HelperEvent) => void = () => {};
const commands: Array<Record<string, unknown>> = [];
let endPlayback = true, playbackMs = 2;
const playing = new Set<string>();
const bridge: SpeechBridge = {
  get: async () => ({ ok: true, status: 200, body: { running: true, ready: true } }),
  post: async (path, body) => {
    const b = (body ?? {}) as Record<string, unknown>;
    if (path === '/tai/speech/command') {
      commands.push(b);
      if (b.cmd === 'hello') setTimeout(() => push({ type: 'ready', transcriberAvailable: true, fixture: true }), 1);
      if (b.cmd === 'start') setTimeout(() => push({ type: 'micStarted' }), 1);
      if (b.cmd === 'speak') {
        const id = String(b.utteranceId); playing.add(id);
        setTimeout(() => push({ type: 'ttsStarted', utteranceId: id }), 1);
        if (endPlayback) setTimeout(() => endUtterance(id, String(b.text)), 1 + playbackMs);
      }
    }
    return { ok: true, status: 200, body: { ok: true, running: true } };
  },
  events: async (onEvent, signal) => { push = onEvent; await new Promise<void>(r => signal.addEventListener('abort', () => r(), { once: true })); },
};
function endUtterance(id: string, text: string) { if (playing.delete(id)) push({ type: 'ttsEnded', utteranceId: id, completed: true, heardText: text, heardMs: 5 }); }
const asked: string[] = [];
const responder: TaiResponder = { source: 'fixture', label: 'scripted', async respond(text) { asked.push(text); return /shelf|note/.test(text) ? REPLY : 'Okay.'; } };
const records: Array<Record<string, unknown>> = [];
let skew = 0;   // the adapter's clock runs ahead of the wall clock by this much (time passing between events)
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const until = async (f: () => boolean, label: string, ms = 3000) => { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) throw new Error(`Timed out: ${label}`); await sleep(5); } };
const timing = (closedOn: 'final' | 'provisional') => ({ closedOn, partialTurnDelayMs: 1600, finalTurnDelayMs: 900, appliedRevision: 1, pending: false });
async function session() {
  commands.length = 0; asked.length = 0; records.length = 0; playing.clear(); endPlayback = true; playbackMs = 2; skew = 0;
  const c = new TaiSessionController({ adapters: { 'apple-local': () => createAppleSpeechAdapter({ bridge, responder, now: () => Date.now() + skew, recordDecision: d => records.push(d), speechTimeoutMs: 3000 }) } });
  await c.start('apple-local'); await sleep(10);
  return c;
}
const users = (c: TaiSessionController) => c.getSnapshot().turns.filter(t => t.role === 'user') as TaiUserTurnV1[];
const replies = (c: TaiSessionController) => c.getSnapshot().turns.filter(t => t.role === 'assistant') as TaiAssistantTurnV1[];
/** Ty asks; TIA's reply plays to its end. */
async function firstExchange(c: TaiSessionController) {
  push({ type: 'partial', turnId: 'apple-u1', text: 'can you note the shelf' });
  push({ type: 'final', turnId: 'apple-u1', text: 'Can you note the shelf?', provisional: false, timing: timing('final') });
  await until(() => replies(c).some(r => r.delivery === 'heard'), 'her reply played');
}
/** The recognizer's words for one turn, partial by partial, then its close. */
function hear(id: string, text: string, close = true) {
  const w = text.split(' ');
  for (let i = 2; i <= w.length; i += 3) push({ type: 'partial', turnId: id, text: w.slice(0, i).join(' ') });
  push({ type: 'partial', turnId: id, text });
  if (close) push({ type: 'final', turnId: id, text, provisional: false, timing: timing('final') });
}
const PRIVATE_WORDS = ['cedar', 'shelf', 'build', 'notes', 'reminder', 'friday'];

await provesAsync({ claim: undefined as never, id: 'v688.a7.her_reply_heard_back_is_dropped_before_it_is_routed', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'appleSpeechAdapter.ts onHelper partial (echoLike) → onFinal (echoOfHerReply → dropEcho); emit notePlayback' }, async () => {
  const c = await session();
  await firstExchange(c);
  const before = { ...echoDropStats }, cmdsBefore = commands.length;
  skew += 1600;                                // Ty's case: the echo's first words reach LocAI 1.6 s after her reply ended
  hear('apple-u2', ECHO, false);
  await sleep(20);
  assert.equal(users(c).length, 1, 'her words are not shown as a half-heard turn of Ty\'s');
  skew += 2500;                                // a long echo closes late: 4.1 s after the end, still judged by its start
  push({ type: 'final', turnId: 'apple-u2', text: ECHO, provisional: false, timing: timing('final') });
  await sleep(60);
  assert.equal(users(c).length, 1, 'no turn of Ty\'s'); assert.deepEqual(asked, ['Can you note the shelf?'], 'not routed or answered');
  assert.equal(replies(c).length, 1, 'no reply started'); assert.equal(replies(c)[0].delivery, 'heard', 'her reply is not cancelled');
  const after = commands.slice(cmdsBefore).map(x => String(x.cmd));
  assert.ok(!after.includes('speak') && !after.includes('ackSpeak') && !after.includes('interrupt'), `nothing spoken, acknowledged or interrupted: ${after.join(',')}`);
  assert.equal(c.getSnapshot().state === 'deciding', false, 'the session is not left deciding');
  assert.equal(echoDropStats.dropped - before.dropped, 1); assert.equal(echoDropStats.shown - before.shown, 0);
  // The record: a code and numbers, no words.
  assert.equal(records.length, 1); const r = records[0];
  assert.equal(r.kind, 'echo-dropped'); assert.equal(r.turnId, 'apple-u2'); assert.equal(r.closedOn, 'final'); assert.equal(r.shown, false);
  assert.ok(Math.abs(Number(r.msAfterPlaybackEnd) - 1600) <= 60, `msAfterPlaybackEnd ${r.msAfterPlaybackEnd}`);
  assert.ok(Number(r.msToClose) >= 2500 && Number(r.similarity) >= 0.75 && Number(r.userWords) === 15 && Number(r.shared) >= 12);
  const json = JSON.stringify(r).toLowerCase();
  for (const w of PRIVATE_WORDS) assert.ok(!json.includes(w), `no words in the record (${w})`);
  // A later result for the same audio (a revision of the echo) is absorbed silently.
  push({ type: 'final', turnId: 'apple-u2', text: `${ECHO} morning`, provisional: false, revision: 1, timing: timing('final') });
  await sleep(40);
  assert.equal(users(c).length, 1); assert.equal(asked.length, 1); assert.equal(records.length, 1);
  // Ty's next turn is answered as ever.
  skew += 1000;
  hear('apple-u3', 'what time is it');
  await until(() => asked.length === 2, 'Ty is answered');
  assert.equal(asked[1], 'what time is it'); assert.equal(users(c).length, 2);
  await c.stop();
});

await provesAsync({ claim: undefined as never, id: 'v688.a7.a_quick_genuine_answer_is_never_dropped', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'appleSpeechAdapter.ts onFinal/respond echoOfHerReply → memory/echo.ts isEchoOfReply (ECHO_MIN_WORDS, ECHO_REPLY_SHARE)' }, async () => {
  for (const quick of ['yes', 'thanks', 'Friday morning', 'yes, add that to the build notes too']) {
    const c = await session();
    await firstExchange(c);
    skew += 300;   // right after her reply, well inside the window
    hear('apple-u2', quick);
    await until(() => asked.length === 2, `answered: ${quick}`);
    assert.equal(asked[1], quick); assert.equal(users(c).length, 2); assert.equal(users(c)[1].text, quick);
    assert.equal(records.length, 0, 'nothing recorded as an echo');
    await c.stop();
  }
});

await provesAsync({ claim: undefined as never, id: 'v688.a7.a_turn_begun_while_she_spoke_is_judged_unless_it_interrupted_her', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'appleSpeechAdapter.ts echoWindow (endedAt null / bargedIn), bargeIn → heardReply.bargedIn' }, async () => {
  // Not taken as an interruption: the turn began while she was still speaking and is her words → dropped.
  let c = await session();
  endPlayback = false;
  push({ type: 'final', turnId: 'apple-u1', text: 'Can you note the shelf?', provisional: false, timing: timing('final') });
  await until(() => playing.size === 1 && replies(c).some(r => r.playbackStartedAt != null), 'her reply is playing');
  const utterance = [...playing][0]!;
  push({ type: 'partial', turnId: 'apple-u2', text: 'i added the cedar shelf' });   // shown by LocAI Voice, began over her
  await sleep(10);
  endUtterance(utterance, REPLY);
  await until(() => replies(c)[0]?.delivery === 'heard', 'her reply ended');
  skew += 1200;
  hear('apple-u2', ECHO);
  await sleep(60);
  assert.equal(users(c).length, 1); assert.equal(asked.length, 1); assert.equal(records.length, 1);
  assert.equal(records[0].beganDuringPlayback, true); assert.ok(Number(records[0].msAfterPlaybackEnd) < 0, 'began before her reply ended');
  await c.stop();
  // Taken as an interruption (LocAI Voice's bargeIn for her reply): Ty's turn, whatever its words.
  c = await session();
  endPlayback = false;
  push({ type: 'final', turnId: 'apple-u1', text: 'Can you note the shelf?', provisional: false, timing: timing('final') });
  await until(() => playing.size === 1 && replies(c).some(r => r.playbackStartedAt != null), 'her reply is playing');
  const reply = replies(c)[0]!;
  push({ type: 'partial', turnId: 'apple-u2', text: 'i added the cedar shelf', held: true });
  push({ type: 'bargeIn', replyId: reply.responseId, cause: 'speech' });
  await until(() => replies(c)[0]?.delivery === 'interrupted' || replies(c)[0]?.delivery === 'cancelled', 'Ty talked over her');
  hear('apple-u2', ECHO);
  await until(() => asked.length === 2, 'the interruption is answered');
  assert.equal(records.length, 0);
  await c.stop();
});

/* ── B: the settle wait ── */
await provesAsync({ claim: undefined as never, id: 'v688.a7.a_reopened_turn_is_not_answered_half_way', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'appleSpeechAdapter.ts armSettleCap (provisional close, turnReopened, partial); BargeIn.swift absorbLateResult turnReopened' }, async () => {
  const realSetTimeout = globalThis.setTimeout;
  const CAP = 80;
  (globalThis as { setTimeout: unknown }).setTimeout = ((fn: () => void, ms?: number) => realSetTimeout(fn, ms === PROVISIONAL_SETTLE_CAP_MS ? CAP : ms)) as typeof setTimeout;
  try {
    let c = await session();
    // A long sentence with a pause: LocAI Voice closes it on provisional words, then reopens it as the recognizer re-reports
    // the audio with more words, while Ty keeps talking for far longer than the cap.
    const FULL = 'can you tell me about the cedar shelf I am building above my desk and what wood the brackets should be';
    const words = FULL.split(' ');
    push({ type: 'partial', turnId: 'apple-u1', text: words.slice(0, 6).join(' ') });
    push({ type: 'final', turnId: 'apple-u1', text: words.slice(0, 6).join(' '), provisional: true, timing: timing('provisional') });
    push({ type: 'turnReopened', turnId: 'apple-u1', chars: 40, final: false, audioRanges: true });
    const t0 = Date.now();
    for (let i = 7; i <= words.length; i++) { push({ type: 'partial', turnId: 'apple-u1', text: words.slice(0, i).join(' ') }); await sleep(25); }
    assert.ok(Date.now() - t0 > CAP * 2, 'Ty spoke for longer than the cap');
    assert.equal(asked.length, 0, 'the half sentence is not answered while LocAI Voice is still hearing the turn');
    push({ type: 'final', turnId: 'apple-u1', text: FULL, provisional: false, revision: 1, timing: timing('final') });
    await until(() => replies(c).some(r => r.delivery === 'heard'), 'one answer');
    await sleep(30);
    assert.deepEqual(asked, [FULL], 'answered once, with the whole sentence'); assert.equal(replies(c).length, 1, 'no first reply cancelled');
    assert.equal(users(c)[0].transcriptionReceipt?.voiceTiming?.lateRevision, undefined, 'no late revision');
    await c.stop();
    // A helper that goes silent after reopening still gets the browser's bound, measured from its last word.
    c = await session();
    push({ type: 'final', turnId: 'apple-u7', text: 'tell me a joke about', provisional: true, timing: timing('provisional') });
    push({ type: 'turnReopened', turnId: 'apple-u7', chars: 20, final: false, audioRanges: true });
    const t1 = Date.now();
    await sleep(CAP / 2); push({ type: 'partial', turnId: 'apple-u7', text: 'tell me a joke about cats' });
    await until(() => asked.length === 1, 'browser cap');
    assert.ok(Date.now() - t1 >= CAP / 2 + CAP - 10, 'the bound ran from the last word');
    assert.equal(asked[0], 'tell me a joke about cats');
    const vt = users(c)[0].transcriptionReceipt?.voiceTiming;
    assert.equal(vt?.settledBy, 'browser-cap'); assert.ok((vt?.settleWaitMs ?? 0) >= CAP + CAP / 2 - 10, `settleWaitMs is the real wait (${vt?.settleWaitMs})`);
    await c.stop();
  } finally { globalThis.setTimeout = realSetTimeout; }
});

/* ── C: the decision's record ── */
await provesAsync({ claim: undefined as never, id: 'v688.a7.the_decision_says_what_else_apples_model_was_doing', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'router.ts appleDecide → decideParts; AppleModelModule.swift decide (appleRepliesAtStart/AtEnd/EndedDuring/BegunDuring, otherAppleCallsAtStart)' }, async () => {
  assert.deepEqual(decideParts({ queuedMs: 0, setupMs: 2, modelMs: 2900, fields: 6, appleRepliesAtStart: 1, appleRepliesAtEnd: 0, appleRepliesEndedDuring: 1, appleRepliesBegunDuring: 0, otherAppleCallsAtStart: 0, guardrails: 'default', values: {}, junk: 'x' }),
    { queuedMs: 0, setupMs: 2, modelMs: 2900, fields: 6, appleRepliesAtStart: 1, appleRepliesAtEnd: 0, appleRepliesEndedDuring: 1, appleRepliesBegunDuring: 0, otherAppleCallsAtStart: 0, guardrails: 'default' });
  assert.equal(decideParts({}), undefined); assert.deepEqual(decideParts({ modelMs: Number.NaN, fields: '6' }), undefined, 'only finite numbers');
  // The real transport: LocAI Senses' answer as the Swift op sends it.
  const native = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    assert.equal(body.op, 'decide');
    const result = { values: { intent: 'quick-fact', fast_lane_ok: true, needs_fresh_information: false, reasoning_depth: 'light', needs_frontier: false }, ms: 2950, schemaValid: true, queuedMs: 0, setupMs: 1, modelMs: 2949, fields: 5, instructionChars: 900, guardrails: 'default',
      appleRepliesAtStart: 1, appleRepliesAtEnd: 1, appleRepliesEndedDuring: 0, appleRepliesBegunDuring: 0, otherAppleCallsAtStart: 0 };
    return new Response(JSON.stringify({ t: 'result', result, receipt: { callId: 'x', module: 'appleModel', op: 'decide', resultClass: 'ok', ms: 2950 } }) + '\n', { headers: { 'Content-Type': 'application/x-ndjson' } });
  }) as typeof fetch;
  setNativeTransportForTests(native);
  try {
    const d = await appleDecide('What is the capital of Australia?');
    assert.equal(d.parts?.appleRepliesAtStart, 1); assert.equal(d.parts?.appleRepliesAtEnd, 1); assert.equal(d.parts?.modelMs, 2949);
    assert.ok(typeof d.roundTripMs === 'number' && d.roundTripMs >= 0);
    const recorded: Array<Record<string, unknown>> = [];
    const route = createTypedRouter({ rules: async () => ({ rules: [], thresholds: {} }) as never, record: r => recorded.push(r) });
    const out = await route('What is the capital of Australia?', { turnIndex: 1, currentTurnId: 'apple-u1' } as never, { appleReady: true });
    assert.equal(out.decisionParts && (out.decisionParts as Record<string, unknown>).appleRepliesAtStart, 1, 'the turn\'s route carries it');
    const timings = recorded[0].timings as Record<string, unknown>;
    assert.equal((timings.decisionParts as Record<string, unknown>).appleRepliesAtStart, 1, 'the decision record carries it'); assert.equal(typeof timings.roundTripMs, 'number');
  } finally { setNativeTransportForTests(null); }
});

finishEvidenceSuite('v688 Gate A item 7: turn-taking');
