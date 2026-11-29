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
//   A2-6 (v6.8.8 Gate A2 item 6) her voice heard back, judged by when the SOUND happened (Ty's conversation
//      tai-mws71spg-aqgq49, echo cancellation off): a final's audio range against her playback on LocAI Voice's clock
//      (its micStarted/ttsStarted/ttsEnded stamps). u3 "Octopuses have 3 hearts." (short, a digit for her word) dropped;
//      u7 (long, its text 3,387 ms after she stopped, its audio begun in her playback) dropped; u9 (her words, then his
//      question) keeps his part; u14 (his, overlapping her by about 170 ms) and short answers after she stops are kept.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createAppleSpeechAdapter, echoOfHerReply, judgeHerTurn, hasWords, ECHO_TAIL_MS, ECHO_SHORT_OVERLAP_MS, ECHO_HOLD_MS, VOICE_CLOCK_ERROR_MS, HELPER_SILENT_GUARD_MS, CONTINUATION_MS, echoDropStats, type HelperEvent, type SpeechBridge, type HeardReply } from '../../src/utils/tai/appleSpeechAdapter';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import type { TaiResponder } from '../../src/utils/tai/responder';
import type { TaiAssistantTurnV1, TaiUserTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { appleDecide, createTypedRouter, decideParts } from '../../src/utils/tai/router/router';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { ECHO_MIN_WORDS, ECHO_LETTER_SIMILARITY, allWordsHers, isEchoOfReply, letterEchoMeasure } from '../../src/utils/tai/memory/echo';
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
/* v6.8.8.4 A3 (the one rule): his words begun less than CONTINUATION_MS after her reply became audible join the turn it answers.
   These cases are about echo and genuine answers, not the join, so her scripted reply has been audible past CONTINUATION_MS (the
   adapter's clock runs on by this much once it sounds; nothing measured from its end moves). The join is proved in v6884-turn-taking.ts. */
let audibleFor = 0;
const playing = new Set<string>();
/* A2-6: LocAI Voice's own event clock (`at` on its events, ms). When set, micStarted is stamped micAt (the audio clock's 0)
   and her sentences start at micAt + startAt and end at micAt + endAt (audio ms from mic start). Null: no stamps (as before). */
let voice: { micAt: number; startAt: number; endAt: number } | null = null;
const stampAt = (ms: number) => (voice ? { at: voice.micAt + ms } : {});
const bridge: SpeechBridge = {
  get: async () => ({ ok: true, status: 200, body: { running: true, ready: true } }),
  post: async (path, body) => {
    const b = (body ?? {}) as Record<string, unknown>;
    if (path === '/tai/speech/command') {
      commands.push(b);
      if (b.cmd === 'hello') setTimeout(() => push({ type: 'ready', transcriberAvailable: true, fixture: true }), 1);
      if (b.cmd === 'start') setTimeout(() => push({ type: 'micStarted', ...stampAt(0) }), 1);
      if (b.cmd === 'speak') {
        const id = String(b.utteranceId); playing.add(id);
        setTimeout(() => { push({ type: 'ttsStarted', utteranceId: id, ...stampAt(voice?.startAt ?? 0) }); skew += audibleFor; }, 1);
        if (endPlayback) setTimeout(() => endUtterance(id, String(b.text)), 1 + playbackMs);
      }
    }
    return { ok: true, status: 200, body: { ok: true, running: true } };
  },
  events: async (onEvent, signal) => { push = onEvent; await new Promise<void>(r => signal.addEventListener('abort', () => r(), { once: true })); },
};
function endUtterance(id: string, text: string) { if (playing.delete(id)) push({ type: 'ttsEnded', utteranceId: id, completed: true, heardText: text, heardMs: 5, ...stampAt(voice?.endAt ?? 0) }); }
const asked: string[] = [];
const answers: string[] = [];   // A2-6: her next replies, in order (otherwise the scripted rule below)
const responder: TaiResponder = { source: 'fixture', label: 'scripted', async respond(text) { asked.push(text); return answers.length ? answers.shift()! : /shelf|note/.test(text) ? REPLY : 'Okay.'; } };
const records: Array<Record<string, unknown>> = [];
let skew = 0;   // the adapter's clock runs ahead of the wall clock by this much (time passing between events)
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const until = async (f: () => boolean, label: string, ms = 3000) => { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) throw new Error(`Timed out: ${label}`); await sleep(5); } };
const timing = (closedOn: 'final' | 'provisional') => ({ closedOn, partialTurnDelayMs: 1600, finalTurnDelayMs: 900, appliedRevision: 1, pending: false });
async function session(clock: typeof voice = null) {
  commands.length = 0; asked.length = 0; records.length = 0; playing.clear(); endPlayback = true; playbackMs = 2; skew = 0; answers.length = 0; voice = clock; audibleFor = CONTINUATION_MS + 100;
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

await provesAsync({ claim: undefined as never, id: 'v688.a7.a_turn_begun_while_she_spoke_is_judged_unless_it_interrupted_her', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'appleSpeechAdapter.ts judgeHerTurn (endedAt null / bargedIn), bargeIn → heardReply.bargedIn' }, async () => {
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

/* ── A2-6: judged by when the sound happened (Ty's conversation tai-mws71spg-aqgq49) ── */
const R1 = 'Octopuses have three hearts!';
const R2 = 'Right, they do. Two pump blood to their gills, and one pumps it to the rest of their body.';
const R3 = "Exactly! It's a fascinating adaptation for their aquatic lifestyle.";
const U3 = 'Octopuses have 3 hearts.';
const U7 = 'two pumped blood to their gills and one pumps into the rest of their body.';
const U9 = "It's a fascinating adaptation for their aquatic lifestyle.  Why is the sky blue?  Keep it short.";
const U14 = 'Why is the sky blue? Keep it short.';
/** Her reply as the adapter keeps it: page end 100,000; her sound [start, end] in audio ms from mic start (LocAI Voice's clock). */
const heardAt = (text: string, start: number, end: number): HeardReply => ({ responseId: 'r', text, endedAt: 100_000, bargedIn: false, sound: { start, end, playing: false, clock: 'voice' } });
const noWords = (r: Record<string, unknown>, ...texts: string[]) => {
  const json = JSON.stringify(r).toLowerCase();
  for (const w of texts.flatMap(t => t.toLowerCase().split(/[^a-z]+/)).filter(w => w.length > 3)) assert.ok(!json.includes(w), `no words in the record (${w})`);
};

proves({ claim: undefined as never, id: 'v688.a2_6.her_voice_is_judged_by_when_its_sound_happened', evidence: ['production-behavior'], sourceRef: 'appleSpeechAdapter.ts judgeHerTurn (VOICE_CLOCK_ERROR_MS, ECHO_SHORT_OVERLAP_MS) → memory/echo.ts allWordsHers, herLead, isEchoOfReply' }, () => {
  // u3: four words, "3" for her "three"; its audio inside her playback; its text 1.7 s after she stopped.
  const r1 = heardAt(R1, 10_000, 11_600);
  const u3 = judgeHerTurn(U3, 101_700, r1, 102_000, [10_150, 11_700]);
  assert.equal(u3?.kind, 'drop'); assert.equal(u3!.rule, 'short-sound'); assert.equal(u3!.clock, 'voice');
  assert.deepEqual([u3!.d.overlapMs, u3!.d.userWords, u3!.d.shared, (u3!.d as { numbers?: number }).numbers, u3!.d.beganDuringPlayback], [1450, 3, 3, 1, true]);
  assert.ok(Object.values(u3!.d).every(v => typeof v === 'number' || typeof v === 'boolean'), 'numbers only');
  // The margin: all her words, overlapping her playback by u14's ~170 ms, is his; by exactly the margin, his; by one more, hers.
  assert.equal(judgeHerTurn(U3, 100_300, r1, 101_000, [11_430, 12_600]), null, 'u14\'s overlap (170 ms)');
  assert.equal(judgeHerTurn(U3, 100_300, r1, 101_000, [11_600 - ECHO_SHORT_OVERLAP_MS, 12_600]), null, 'at the margin');
  assert.equal(judgeHerTurn(U3, 100_300, r1, 101_000, [11_600 - ECHO_SHORT_OVERLAP_MS - 1, 12_600])?.kind, 'drop', 'over the margin');
  assert.ok(ECHO_SHORT_OVERLAP_MS > 170 + VOICE_CLOCK_ERROR_MS && ECHO_SHORT_OVERLAP_MS < 1000 - VOICE_CLOCK_ERROR_MS, 'the margin sits between u14\'s reading and an echo\'s');
  // Without her sound on the clock, or without the final's audio range: Gate A's rule, and a short turn is never dropped.
  assert.equal(judgeHerTurn(U3, 101_700, { ...r1, sound: undefined }, 102_000, [10_150, 11_700]), null);
  assert.equal(judgeHerTurn(U3, 101_700, r1, 102_000), null);
  assert.equal(judgeHerTurn(U3, 101_700, { ...r1, sound: { ...r1.sound!, lost: true } }, 102_000, [10_150, 11_700]), null, 'a lost stamp');
  // Ty's short answers after she stops are his, even when her reply holds the same words.
  const rq = heardAt('Yes, they do. Want me to add it to your notes?', 10_000, 11_600);
  for (const [text, audio] of [['yes', [12_600, 12_900]], ['add it', [12_100, 12_600]], ['yes, add it to your notes', [12_000, 13_400]]] as const)
    assert.equal(judgeHerTurn(text, 100_400, rq, 101_000, audio), null, text);
  // A confirmed barge-in while she played: his, whatever its words and overlap.
  assert.equal(judgeHerTurn(U3, 101_700, { ...r1, bargedIn: true }, 102_000, [10_150, 11_700]), null);

  // u7: 13 of 15 words hers; its text began reaching LocAI 3,387 ms after she stopped, past ECHO_TAIL_MS; its audio began in her playback.
  const r2 = heardAt(R2, 21_000, 28_000);
  assert.equal(echoOfHerReply(U7, 103_387, { ...r2, sound: undefined }, 110_000), null, 'Gate A\'s rule alone let it through');
  const u7 = judgeHerTurn(U7, 103_387, r2, 110_000, [22_860, 30_795]);
  assert.equal(u7?.kind, 'drop'); assert.equal(u7!.rule, 'sound');
  assert.deepEqual([u7!.d.msAfterPlaybackEnd, u7!.d.soundAfterEndMs, u7!.d.beganDuringPlayback, u7!.d.shared, u7!.d.userWords], [3387, -5140, true, 13, 15]);
  // Her words whose SOUND began after hers ended are his, however soon the text arrived (Ty quoting her).
  assert.equal(judgeHerTurn(U7, 100_800, r2, 103_000, [28_000 + VOICE_CLOCK_ERROR_MS + 200, 33_000]), null);
  assert.ok(judgeHerTurn(U7, 100_800, r2, 103_000, [28_000 + VOICE_CLOCK_ERROR_MS, 33_000]), 'within the clock\'s error of her end: judged');
  // While she still plays, her sound runs on.
  assert.equal(judgeHerTurn(U7, 99_000, { ...r2, endedAt: null, sound: { start: 21_000, end: null, playing: true, clock: 'audio' } }, 99_500, [22_860, 30_795])?.clock, 'audio');

  // u9: her words, then his question in the same final → his part only; the numbers say how many words were removed.
  const r3 = heardAt(R3, 32_000, 36_000);
  const u9 = judgeHerTurn(U9, 100_200, r3, 128_000, [35_100, 61_590]);
  assert.equal(u9?.kind, 'trim'); assert.equal(u9!.kind === 'trim' && u9!.kept, U14);
  assert.deepEqual([u9!.d.removedWords, (u9!.d as { keptWords: number }).keptWords, u9!.rule, u9!.d.beganDuringPlayback], [8, 8, 'sound', true]);
  assert.ok(Object.values(u9!.d).every(v => typeof v === 'number' || typeof v === 'boolean'), 'numbers only');
  assert.equal(judgeHerTurn(U9, 100_200, { ...r3, sound: undefined }, 128_000, [35_100, 61_590]), null, 'without the sound: kept whole, as before');
  assert.equal(judgeHerTurn(U9, 100_200, r3, 128_000, [37_000, 61_590]), null, 'begun after her sound: his words, kept whole');

  // u14: Ty's question; its audio overlapped her r5 playback (about 70,516–72,527) by about 170 ms.
  assert.equal(judgeHerTurn(U14, 100_300, heardAt('Honey never spoils; jars thousands of years old are still good to eat.', 70_516, 72_527), 113_000, [72_360, 84_594]), null);
});

/** The recognizer's words for one turn, then LocAI Voice's final with the turn's audio range (ms from mic start). */
function hearSound(id: string, text: string, audio: [number, number]) {
  const w = text.split(/\s+/);
  for (let i = 2; i <= w.length; i += 3) push({ type: 'partial', turnId: id, text: w.slice(0, i).join(' ') });
  push({ type: 'partial', turnId: id, text });
  push({ type: 'final', turnId: id, text, provisional: false, timing: timing('final'), audioMs: audio });
}
/** Ty says `text` (audio range), she answers `reply`, her sound playing [start, end] on LocAI Voice's clock. */
async function exchange(c: TaiSessionController, id: string, text: string, audio: [number, number], reply: string, start: number, end: number) {
  const n = replies(c).length;
  voice = { ...voice!, startAt: start, endAt: end }; answers.push(reply);
  hearSound(id, text, audio);
  await until(() => replies(c).length === n + 1 && replies(c)[n]!.delivery === 'heard', `she answered ${id}`);
}

await provesAsync({ claim: undefined as never, id: 'v688.a2_6.tys_octopus_conversation_by_the_sound', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'appleSpeechAdapter.ts onHelper micStarted/ttsStarted/ttsEnded (noteSound, micAnchor) → onFinal judgeHerTurn → dropEcho / noteTrim; echoLike (ECHO_HOLD_MS)' }, async () => {
  const c = await session({ micAt: 1_763_837_520_000, startAt: 0, endAt: 0 });
  await exchange(c, 'apple-u1', 'Do octopuses have more than one heart?', [5_000, 7_500], R1, 10_000, 11_600);
  const before = { ...echoDropStats };
  // u3, 1.7 s after she stopped: four words, a digit for her "three", its audio inside her playback → dropped.
  skew += 1700;
  hearSound('apple-u3', U3, [10_150, 11_700]);
  await sleep(60);
  assert.equal(users(c).length, 1, 'u3 is not his turn'); assert.equal(asked.length, 1, 'not answered');
  assert.equal(records.length, 1); let r = records[0];
  assert.deepEqual([r.kind, r.rule, r.clock, r.overlapMs, r.numbers, r.userWords, r.shown], ['echo-dropped', 'short-sound', 'voice', 1450, 1, 3, false]);
  noWords(r, U3, R1);
  // u5, then her r2; u7's text reaches LocAI 3,387 ms after she stopped, its audio began while she played → dropped.
  skew += 2000;
  await exchange(c, 'apple-u5', 'How do they work?', [14_000, 15_200], R2, 21_000, 28_000);
  skew += 3387;
  hearSound('apple-u7', U7, [22_860, 30_795]);
  await sleep(60);
  assert.equal(users(c).length, 2, 'u7 is not his turn'); assert.equal(asked.length, 2);
  assert.ok(!users(c).some(u => u.id === 'apple-u7'), 'its words were never shown (held for ECHO_HOLD_MS)'); assert.ok(3387 < ECHO_HOLD_MS);
  assert.equal(records.length, 2); r = records[1];
  assert.deepEqual([r.kind, r.rule, r.beganDuringPlayback, r.soundAfterEndMs, r.shared, r.userWords, r.shown], ['echo-dropped', 'sound', true, -5140, 13, 15, false]);
  assert.ok(Math.abs(Number(r.msAfterPlaybackEnd) - 3387) <= 60, `msAfterPlaybackEnd ${r.msAfterPlaybackEnd}`);
  noWords(r, U7, R2);
  // u8, then her r3; u9 runs from her words into his question → only his part is shown, routed and answered.
  skew += 1500;
  await exchange(c, 'apple-u8', 'Is that unusual?', [31_000, 31_700], R3, 32_000, 36_000);
  skew += 800;
  answers.push('Sunlight scatters in the air, and blue light scatters the most.');
  hearSound('apple-u9', U9, [35_100, 61_590]);
  await until(() => asked.length === 4, 'u9 answered');
  assert.equal(asked[3], U14, 'his part only'); assert.equal(users(c).find(u => u.id === 'apple-u9')?.text, U14);
  assert.equal(records.length, 3); r = records[2];
  assert.deepEqual([r.kind, r.rule, r.clock, r.removedWords, r.keptWords, r.closedOn], ['echo-trimmed', 'sound', 'voice', 8, 8, 'final']);
  noWords(r, U9);
  assert.equal(echoDropStats.dropped - before.dropped, 2); assert.equal(echoDropStats.trimmed - before.trimmed, 1);
  // A later result for u3's audio (her words still) is absorbed, not made his turn.
  push({ type: 'final', turnId: 'apple-u3', text: 'Octopuses have 3 hearts', provisional: false, revision: 1, timing: timing('final'), audioMs: [10_150, 11_700] });
  await sleep(30);
  assert.equal(asked.length, 4);
  await until(() => replies(c)[3]?.delivery === 'heard', 'her answer to u9');
  // u14: his question, its audio overlapping her r5 by about 170 ms → his, answered.
  skew += 2000;
  await exchange(c, 'apple-u12', 'Tell me a fun fact.', [67_000, 68_500], 'Honey never spoils.', 70_516, 72_527);
  skew += 12_500;
  hearSound('apple-u14', U14, [72_360, 84_594]);
  await until(() => asked.length === 6, 'u14 answered');
  assert.equal(asked[5], U14); assert.equal(records.length, 3, 'nothing recorded for his turn');
  await c.stop();
});

await provesAsync({ claim: undefined as never, id: 'v688.a2_6.his_short_answers_and_barge_in_are_kept', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'appleSpeechAdapter.ts judgeHerTurn (ECHO_SHORT_OVERLAP_MS, bargedIn) at onFinal; bargeIn → heardReply.bargedIn' }, async () => {
  const ASK = 'Yes, they do. Want me to add it to your notes?';
  for (const [text, audio, after] of [['yes', [12_600, 12_900], 1000], ['add it', [12_100, 12_500], 500], ['add it to your notes', [12_400, 13_800], 1200]] as const) {
    // (v6.8.8.2 Gate F2: his words that are exactly her closing words are her tail when their sound began in her playback or within
    // ECHO_TAIL_WORDS_MS (600 ms) after it, so this answer, her closing words said back, begins 800 ms after her playback ended.)
    const c = await session({ micAt: 1_763_837_520_000, startAt: 0, endAt: 0 });
    await exchange(c, 'apple-u1', 'Do octopuses have three hearts?', [5_000, 7_500], ASK, 10_000, 11_600);
    skew += after;
    hearSound('apple-u2', text, [...audio]);
    await until(() => asked.length === 2, `answered: ${text}`);
    assert.equal(asked[1], text); assert.equal(users(c)[1].text, text); assert.equal(records.length, 0, `nothing dropped: ${text}`);
    await c.stop();
  }
  // Ty talks over her (LocAI Voice confirms the barge-in): his turn, though its words are hers and its sound is in her playback.
  const c = await session({ micAt: 1_763_837_520_000, startAt: 10_000, endAt: 11_600 });
  endPlayback = false; answers.push(R1);
  push({ type: 'final', turnId: 'apple-u1', text: 'Do octopuses have three hearts?', provisional: false, timing: timing('final'), audioMs: [5_000, 7_500] });
  await until(() => playing.size === 1 && replies(c).some(x => x.playbackStartedAt != null), 'her reply is playing');
  push({ type: 'partial', turnId: 'apple-u2', text: 'octopuses have', held: true });
  push({ type: 'bargeIn', replyId: replies(c)[0]!.responseId, cause: 'speech' });
  await until(() => replies(c)[0]?.delivery === 'interrupted' || replies(c)[0]?.delivery === 'cancelled', 'Ty talked over her');
  hearSound('apple-u2', U3, [10_400, 11_500]);
  await until(() => asked.length === 2, 'the barge-in is answered');
  assert.equal(asked[1], U3); assert.equal(records.length, 0);
  await c.stop();
});

/* ── v6.8.8 close (F11, F13): Ty's closing-check runs on 21501da ──
   Run c (tai-mwtcq341-9oqqji, Blue Yeti, echo cancellation off): her r1 came back as u5, 17 of its 20 words hers in order, one
   final with audio 7,800–30,795 ms against her playback at about 18,740–27,467 (LocAI Voice's clock), delivered 4.9 s after
   she stopped. Kept, because the window asked only where the range BEGAN; the recognizer's range starts where its previous
   result ended (silence included). Run a (tai-mwtclhl7-yr9bzc, echo cancellation on, her Pocket voice): u5 "." (audio
   21,300–38,494) was answered with r3; r3 came back torn, u6 "fascinating creatureaptations.", and a later reply as u9
   "ingating cre wonder if curious about those faces the window". The brief carries her r1 (run c) and r4 (run a) only as
   "17 of 20 words hers" and "after r4": R1C and R4A below are stand-ins built around the heard words; R3A is her r3 as said.
   Her playback times in run a are not in the brief either: the ranges here put u6's range where u5's ended (38,494), as the
   recognizer does, and her r3 after it. */
const R1C = "That sounds like a pretty wild test! Pro tip: it clears up, or rather, all at once, like when you're ready to start.";
const U5C = "that sounds like a pretty wild test Pro XL ears or rather all like when you're ready to start free.";
const R3A = 'Octopuses are fascinating creatures with incredible adaptations!';
const U6A = 'fascinating creatureaptations.';
const R4A = "Octopuses really are fascinating creatures, and I wonder if you're curious about those faces in the window right now?";
const U9A = 'ingating cre wonder if curious about those faces the window';

proves({ claim: undefined as never, id: 'v688.close.her_voice_in_a_range_that_began_before_her', evidence: ['production-behavior'], sourceRef: 'appleSpeechAdapter.ts judgeHerTurn (inHer: began or overlap > ECHO_SHORT_OVERLAP_MS) → memory/echo.ts isEchoOfReply' }, () => {
  const r1 = heardAt(R1C, 18_740, 27_467);
  // The cause: its range began 10,940 ms before her playback, outside the clock's error; its words are hers.
  assert.ok(7_800 < 18_740 - VOICE_CLOCK_ERROR_MS); assert.equal(isEchoOfReply(U5C, R1C), true);
  const u5 = judgeHerTurn(U5C, 100_000, r1, 104_900, [7_800, 30_795]);
  assert.equal(u5?.kind, 'drop'); assert.equal(u5!.rule, 'sound'); assert.equal(u5!.clock, 'voice');
  assert.deepEqual([u5!.d.overlapMs, u5!.d.soundAfterEndMs, u5!.d.shared, u5!.d.userWords], [8_727, -19_667, 17, 20]);
  assert.ok(Object.values(u5!.d).every(v => typeof v === 'number' || typeof v === 'boolean'), 'numbers only');
  // What did not change: a range that only grazes her playback (u14's ~170 ms) and begins before it is not hers…
  assert.equal(judgeHerTurn(U5C, 100_000, r1, 104_900, [7_800, 18_740 + 170]), null);
  // …a short turn of her whole words is still judged only when its range BEGAN in her playback ("yes" after she stops,
  // its range running back over her playback to his last turn's end, is his)…
  const rq = heardAt('Yes, they do. Want me to add it to your notes?', 10_000, 11_600);
  for (const [text, audio] of [['yes', [7_500, 12_900]], ['add it to your notes', [7_500, 13_400]]] as const)
    assert.equal(judgeHerTurn(text, 100_400, rq, 101_000, [...audio]), null, text);
  // …and a long turn of his own words is his, whatever its range covers.
  assert.equal(judgeHerTurn(U14, 100_000, r1, 104_900, [7_800, 30_795]), null);
});

proves({ claim: undefined as never, id: 'v688.close.her_reply_torn_by_the_recognizer', evidence: ['production-behavior'], sourceRef: 'appleSpeechAdapter.ts judgeHerTurn rule sound-letters → memory/echo.ts isTornEchoOfReply, letterEchoMeasure' }, () => {
  // u6: two words, one not a word of hers: the word rules cannot see it.
  assert.equal(isEchoOfReply(U6A, R3A), false); assert.equal(allWordsHers(U6A, R3A), false);
  const l = letterEchoMeasure(U6A, R3A);
  assert.deepEqual([l.letters, l.hers, l.forms, l.fragments, l.others], [28, 1, 0, 1, 0]); assert.ok(l.similarity >= ECHO_LETTER_SIMILARITY, `${l.similarity}`);
  const r3 = heardAt(R3A, 41_200, 44_900);
  const u6 = judgeHerTurn(U6A, 100_300, r3, 101_500, [38_494, 47_100]);
  assert.equal(u6?.kind, 'drop'); assert.equal(u6!.rule, 'sound-letters'); assert.equal(u6!.clock, 'voice');
  assert.deepEqual([u6!.d.overlapMs, (u6!.d as { fragments?: number }).fragments, (u6!.d as { letters?: number }).letters], [3_700, 1, 28]);
  assert.ok(Object.values(u6!.d).every(v => typeof v === 'number' || typeof v === 'boolean'), 'numbers only');
  // u9: ten words, eight hers in order, but only 8 of her 19 (the reply share keeps it from the word rule); two torn pieces.
  assert.equal(isEchoOfReply(U9A, R4A), false);
  const u9 = judgeHerTurn(U9A, 100_300, heardAt(R4A, 60_000, 66_500), 103_000, [52_000, 69_800]);
  assert.equal(u9?.kind, 'drop'); assert.equal(u9!.rule, 'sound-letters'); assert.equal((u9!.d as { fragments?: number }).fragments, 2);
  // Never by its letters alone: its range after her playback, or overlapping it by no more than the margin, is his.
  assert.equal(judgeHerTurn(U6A, 100_300, r3, 101_500, [44_900 + VOICE_CLOCK_ERROR_MS + 1, 47_100]), null);
  assert.equal(judgeHerTurn(U6A, 100_300, r3, 101_500, [38_494, 41_200 + ECHO_SHORT_OVERLAP_MS]), null, 'at the margin');
  assert.equal(judgeHerTurn(U6A, 100_300, { ...r3, sound: undefined }, 101_500, [38_494, 47_100]), null, 'no sound clock: the letters never decide');
  // Ty's own turns with her words in them stay his, over the same range: a word of his own, or her words and their forms only.
  for (const text of ['fascinating creatures indeed', 'creature adaptations', 'incredible adaptation', 'fascinating creatures', 'Why is the sky blue? Keep it short.'])
    assert.equal(judgeHerTurn(text, 100_300, r3, 101_500, [38_494, 47_100]), null, text);
});

await provesAsync({ claim: undefined as never, id: 'v688.close.tys_runs_a_and_c_by_the_sound', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'appleSpeechAdapter.ts onHelper partial (hasWords, echoLike) → onFinal (hasWords → dropWordless; judgeHerTurn → dropEcho)' }, async () => {
  // Run c: Ty asks; her r1 plays 18,740–27,467; u5's text arrives as one final 4.9 s after she stopped, its range from 7,800.
  let c = await session({ micAt: 1_763_900_000_000, startAt: 0, endAt: 0 });
  await exchange(c, 'apple-u1', 'Can you run a quick test for me?', [3_000, 7_800], R1C, 18_740, 27_467);
  skew += 4_900;
  hearSound('apple-u5', U5C, [7_800, 30_795]);
  await sleep(60);
  assert.equal(users(c).length, 1, 'u5 is not his turn'); assert.equal(asked.length, 1, 'not answered');
  assert.equal(records.length, 1);
  assert.deepEqual([records[0].kind, records[0].rule, records[0].clock, records[0].overlapMs, records[0].shown], ['echo-dropped', 'sound', 'voice', 8_727, false]);
  noWords(records[0], U5C, R1C);
  await c.stop();
  // Run a: "." is not a turn; Ty's question is answered with r3; r3 torn (u6) is not his turn; then his next turn is answered.
  c = await session({ micAt: 1_763_900_000_000, startAt: 0, endAt: 0 });
  push({ type: 'partial', turnId: 'apple-u5', text: '.' });
  push({ type: 'final', turnId: 'apple-u5', text: '.', provisional: false, timing: timing('final'), audioMs: [21_300, 38_494] });
  await sleep(40);
  assert.equal(users(c).length, 0, '"." is not shown'); assert.equal(asked.length, 0, '"." is not routed or answered');
  assert.equal(records.length, 1);
  assert.deepEqual([records[0].kind, records[0].code, records[0].chars, records[0].audioMs, records[0].closedOn], ['turn-without-words', 'no-letters-or-digits', 1, 17_194, 'final']);
  assert.ok(Object.entries(records[0]).every(([k, v]) => typeof v === 'number' || typeof v === 'boolean' || ['id', 'kind', 'code', 'closedOn', 'turnId', 'sessionId'].includes(k)), 'codes and numbers');
  push({ type: 'final', turnId: 'apple-u5', text: '.', provisional: false, revision: 1, timing: timing('final'), audioMs: [21_300, 38_494] });
  await sleep(20);
  assert.equal(records.length, 1, 'recorded once per turn');
  await exchange(c, 'apple-u4', 'Tell me something about octopuses.', [12_000, 15_000], R3A, 41_200, 44_900);
  skew += 2_000;
  hearSound('apple-u6', U6A, [38_494, 47_100]);
  await sleep(60);
  assert.equal(users(c).length, 1, 'u6 is not his turn'); assert.equal(asked.length, 1, 'u6 is not answered');
  assert.equal(records.length, 2); const r = records[1];
  assert.deepEqual([r.kind, r.rule, r.clock, r.fragments, r.shown], ['echo-dropped', 'sound-letters', 'voice', 1, false]);
  noWords(r, U6A, R3A);
  // A later result for u6's audio, still torn, is absorbed.
  push({ type: 'final', turnId: 'apple-u6', text: 'fascinating creatureaptations', provisional: false, revision: 1, timing: timing('final'), audioMs: [38_494, 47_200] });
  await sleep(20);
  assert.equal(asked.length, 1);
  skew += 3_000;
  hearSound('apple-u7', 'What do they eat?', [47_100, 52_000]);
  await until(() => asked.length === 2, 'his next turn is answered');
  assert.equal(asked[1], 'What do they eat?'); assert.equal(records.length, 2);
  await c.stop();
});

await provesAsync({ claim: undefined as never, id: 'v688.close.a_final_without_words_is_never_a_turn', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'appleSpeechAdapter.ts onFinal (hasWords → dropWordless), onHelper partial (hasWords)' }, async () => {
  const c = await session();
  for (const [id, text] of [['apple-u1', '.'], ['apple-u2', ' … ?! '], ['apple-u3', '']] as const) {
    push({ type: 'partial', turnId: id, text });
    push({ type: 'final', turnId: id, text, provisional: true, timing: timing('provisional') });
  }
  await sleep(40);
  assert.equal(users(c).length, 0); assert.equal(asked.length, 0); assert.equal(records.filter(r => r.kind === 'turn-without-words').length, 3);
  // The same audio re-reported with words is his turn, judged afresh.
  push({ type: 'final', turnId: 'apple-u1', text: 'What time is it?', provisional: false, revision: 1, timing: timing('final') });
  await until(() => asked.length === 1, 'answered');
  assert.equal(asked[0], 'What time is it?');
  await until(() => replies(c).some(r => r.delivery === 'heard'), 'her reply played (so the next turn is not a continuation of it)');
  // A turn with words is never replaced by a later result without them; its settling still answers it, with his words.
  push({ type: 'partial', turnId: 'apple-u4', text: 'tell me a joke' });
  push({ type: 'final', turnId: 'apple-u4', text: 'tell me a joke', provisional: true, timing: timing('provisional') });
  push({ type: 'final', turnId: 'apple-u4', text: '.', provisional: false, settledBy: 'final', timing: { ...timing('final'), closedOn: 'settled' } });
  await until(() => asked.length === 2, 'settled and answered');
  assert.equal(asked[1], 'tell me a joke'); assert.equal(users(c).find(u => u.id === 'apple-u4')?.text, 'tell me a joke');
  // Numbers in any script are words; a digit alone is a turn.
  assert.equal(hasWords('42'), true); assert.equal(hasWords('¿Qué?'), true); assert.equal(hasWords('。'), false); assert.equal(hasWords('… —'), false);
  await c.stop();
});

/* ── B: the settle wait ── */
await provesAsync({ claim: undefined as never, id: 'v688.a7.a_reopened_turn_is_not_answered_half_way', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'appleSpeechAdapter.ts HELPER_SILENT_GUARD_MS (provisional close, turnReopened, partial); BargeIn.swift absorbLateResult turnReopened' }, async () => {
  const realSetTimeout = globalThis.setTimeout;
  const CAP = 80;
  (globalThis as { setTimeout: unknown }).setTimeout = ((fn: () => void, ms?: number) => realSetTimeout(fn, ms === HELPER_SILENT_GUARD_MS ? CAP : ms)) as typeof setTimeout;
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
    // A helper that goes silent after reopening still gets the page's guard (HELPER_SILENT_GUARD_MS), measured from its last event.
    c = await session();
    push({ type: 'final', turnId: 'apple-u7', text: 'tell me a joke about', provisional: true, timing: timing('provisional') });
    push({ type: 'turnReopened', turnId: 'apple-u7', chars: 20, final: false, audioRanges: true });
    const t1 = Date.now();
    await sleep(CAP / 2); push({ type: 'partial', turnId: 'apple-u7', text: 'tell me a joke about cats' });
    await until(() => asked.length === 1, 'helper guard');
    assert.ok(Date.now() - t1 >= CAP / 2 + CAP - 10, 'the guard ran from the last helper event');
    assert.equal(asked[0], 'tell me a joke about cats');
    const vt = users(c)[0].transcriptionReceipt?.voiceTiming;
    assert.equal(vt?.settledBy, 'helper-silent'); assert.ok((vt?.settleWaitMs ?? 0) >= CAP + CAP / 2 - 10, `settleWaitMs is the real wait (${vt?.settleWaitMs})`);
    await c.stop();
  } finally { globalThis.setTimeout = realSetTimeout; }
});

/* v6.8.8 close (F10): Ty's first spoken turn in run b waited 5,465 ms (run c: 5,497) with closedOn "settled", settledBy
   "final". The wait runs from the turn's FIRST close, a provisional one; LocAI Voice held it until the recognizer's own final;
   a settle by "final" after more than LocAI Voice's 4 s window means the window was started again by a reopen and a further
   provisional close. The page answers in the same event the settling final arrives, and records which step the wait was. */
await provesAsync({ claim: undefined as never, id: 'v688.close.the_first_turns_settle_wait_is_named', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'appleSpeechAdapter.ts onFinal (provisional close → settle) → noteSettle; turnReopened; BargeIn.swift closeTurn/absorbLateResult/settleClosed' }, async () => {
  const SAID = 'what time do the Pittsburgh Steelers play next';
  for (const [reopened, wait] of [[true, 5_465], [false, 3_900]] as const) {
    const c = await session();
    push({ type: 'partial', turnId: 'apple-u1', text: SAID });
    push({ type: 'final', turnId: 'apple-u1', text: SAID, provisional: true, timing: timing('provisional') });   // first close: words still volatile
    if (reopened) {
      push({ type: 'turnReopened', turnId: 'apple-u1', chars: SAID.length, final: false, audioRanges: true });   // re-reported at once
      push({ type: 'partial', turnId: 'apple-u1', text: SAID });
      skew += 1_600;                                                                    // partialCloseMs with no new result
      push({ type: 'final', turnId: 'apple-u1', text: SAID, provisional: true, timing: timing('provisional') });
      skew += wait - 1_600;
    } else skew += wait;
    await sleep(20);
    assert.equal(asked.length, 0, 'not answered before it settles');
    const t0 = Date.now();
    push({ type: 'final', turnId: 'apple-u1', text: SAID, provisional: false, settledBy: 'final', timing: { ...timing('final'), closedOn: 'settled' } });
    await until(() => asked.length === 1, 'answered on the settling final', 500);
    assert.ok(Date.now() - t0 < 200, 'nothing is waited for after the settling final');
    const vt = users(c)[0].transcriptionReceipt?.voiceTiming;
    assert.equal(vt?.settledBy, 'final'); assert.ok(Math.abs((vt?.settleWaitMs ?? 0) - wait) <= 60, `settleWaitMs ${vt?.settleWaitMs}`);
    const r = records.find(x => x.kind === 'provisional-settle')!;
    assert.ok(r, 'the settle record');
    assert.deepEqual([r.settledBy, r.closes, r.reopens], ['final', reopened ? 2 : 1, reopened ? 1 : 0]);
    assert.ok(Math.abs(Number(r.settleWaitMs) - wait) <= 60 && Math.abs(Number(r.sinceLastCloseMs) - (reopened ? wait - 1_600 : wait)) <= 60, JSON.stringify(r));
    assert.ok(Object.entries(r).every(([k, v]) => typeof v === 'number' || ['id', 'kind', 'settledBy', 'turnId', 'sessionId'].includes(k)), 'codes and numbers');
    assert.ok(!JSON.stringify(r).toLowerCase().includes('steelers'), 'no words');
    await c.stop();
  }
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

/* v6.8.8.2 R3 (Ty's tai-mwwohvkt u4 "Steel", u5 "mention Th name"): her reply heard back whose final arrives after her NEXT
   reply started is judged against the reply it overlaps, by its sound, and never interrupts the reply now playing. */
await provesAsync({ claim: undefined as never, id: 'v6882.r3.an_echo_of_her_previous_reply_is_dropped_after_her_next_one_starts', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'appleSpeechAdapter.ts pastHeard / judgeHer (every recent reply) → dropEcho; playback.started keeps the reply that was playing' }, async () => {
  const STEELERS = 'The Steelers next play the Denver Broncos on Friday, November 27 at 3:00 PM ET.';
  const c = await session({ micAt: 1_763_837_520_000, startAt: 0, endAt: 0 });
  await exchange(c, 'apple-u1', 'When do the Steelers play next?', [5_000, 7_500], STEELERS, 10_000, 15_000);
  // r2 starts playing and keeps playing; the echo of r1 (audio inside r1's playback) is finalised only now.
  voice = { ...voice!, startAt: 18_000, endAt: 24_000 }; endPlayback = false; answers.push('You mentioned Ty as your name, boss.');
  hearSound('apple-u2', 'What is my name?', [16_000, 17_200]);
  await until(() => playing.size === 1 && replies(c).length === 2 && replies(c)[1]!.playbackStartedAt != null, 'r2 is playing');
  const cmdsBefore = commands.length, recordsBefore = records.length;
  skew += 5000;
  hearSound('apple-u3', 'the Steelers next play the Denver Broncos on Friday', [10_400, 14_200]);
  await sleep(80);
  assert.equal(asked.length, 2, 'not answered'); assert.ok(!users(c).some(u => u.id === 'apple-u3'), 'not shown as his turn');
  assert.equal(records.length - recordsBefore, 1); assert.equal(records.at(-1)!.kind, 'echo-dropped');
  assert.ok(['sound', 'sound-tail'].includes(String(records.at(-1)!.rule)), String(records.at(-1)!.rule));
  const after = commands.slice(cmdsBefore).map(x => String(x.cmd));
  assert.ok(!after.includes('interrupt') && !after.includes('speak'), `r2 is not interrupted: ${after.join(',')}`);
  assert.notEqual(replies(c)[1]!.delivery, 'interrupted');
  // His own words after both replies (sound after hers ended) stay his.
  endPlayback = true; for (const id of [...playing]) endUtterance(id, 'You mentioned Ty as your name, boss.');
  await until(() => replies(c)[1]!.delivery === 'heard', 'r2 played');
  answers.push('Okay.');
  hearSound('apple-u4', 'Steelers tickets for that game?', [26_000, 27_500]);
  await until(() => asked.length === 3, 'his turn answered');
  await c.stop();
});

finishEvidenceSuite('v688 Gate A item 7: turn-taking');
