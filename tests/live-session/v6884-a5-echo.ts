// v6.8.8.4 Gate A5 — her voice heard back by WHEN its sound happened, and a turn the voice layer is unsure was his is not answered.
// Source: Ty's probe run tai-mx3dqwk9-9yq3cd (11-30, no export attached; the cases are built from its fields, with neutral stand-in
// words, house rule 1). During her 18-second reply apple-r4 LocAI Voice suppressed two turns (echoSuppressed,
// playback-turn-without-confirmed-interruption); 1.4 s after her last segment a final arrived whose audio BEGAN inside her playback
// (audioMs start 73,020 on the mic clock), 45 characters of her own words garbled so that no word rule matches. It became apple-u8
// and was answered twice. Separately apple-u11: a one-character final whose partials were held (partial `held: true`), no bargeIn;
// it was answered.
//   playback-start  audio that began inside her playback (± VOICE_CLOCK_ERROR_MS), no interruption of hers confirmed: hers, whatever
//                   its words, however late its text arrives. Her words in front of his are cut off, his part kept.
//   unsure          a turn whose held words were never confirmed by LocAI Voice's bargeIn is never answered ('held-during-playback');
//                   a confirmed barge-in (a sentence said over her) is answered once.
// Real Apple speech adapter + session controller against a scripted LocAI Voice helper and responder. No microphone, recognizer,
// voice or Mac is claimed.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createAppleSpeechAdapter, echoOfHerReply, judgeHerTurn, VOICE_CLOCK_ERROR_MS, CONTINUATION_MS, echoDropStats, type HelperEvent, type SpeechBridge, type HeardReply } from '../../src/utils/tai/appleSpeechAdapter';
import * as Adapter from '../../src/utils/tai/appleSpeechAdapter';
import { isEchoOfReply, allWordsHers } from '../../src/utils/tai/memory/echo';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import type { TaiResponder } from '../../src/utils/tai/responder';
import type { TaiAssistantTurnV1, TaiUserTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

// The counter the builder adds (read through the namespace, so a build without it fails an assertion, not the import).
const withheld = () => ((Adapter as unknown as { unsureWithheldStats?: { withheld: number } }).unsureWithheldStats?.withheld) ?? -1;
const C = { claim: undefined as never, evidence: ['production-behavior', 'production-callsite'] as ('production-behavior' | 'production-callsite')[] };
// Her 18-second reply (apple-r4 in the run) as neutral words, and what the recognizer made of it late: 43 characters, garbled.
const R4 = 'Honestly the simplest way to picture a cache is a small shelf by the door where the things you reach for most often are kept, so repeat questions come back fast and the slow trip to the far storeroom is saved for the rare ones.';
const GARBLED = 'ceash keeps recnt anwsers clse bi so repete';   // her words torn: matches no word rule
const HIS_QUESTION = 'Why is the sky blue? Keep it short.';
const MIC_AT = 1_763_837_520_000;
const START = 55_000, END = 73_500;   // her playback on LocAI Voice's clock (ms from mic start)

/* ── the pure rule ── */
const heardAt = (text: string, start: number, end: number | null, bargedIn = false): HeardReply =>
  ({ responseId: 'r4', text, endedAt: end == null ? null : 100_000, bargedIn, sound: { start, end, playing: end == null, clock: 'voice' } });

proves({ claim: undefined as never, id: 'v6884.a5.audio_that_began_in_her_playback_is_hers_whatever_its_words', evidence: ['production-behavior'], sourceRef: 'appleSpeechAdapter.ts judgeHerTurn rule playback-start (sound.began, heard.bargedIn), herLead trim' }, () => {
  const r4 = heardAt(R4, START, END);
  // Fixture check: the garbled words are none of the word rules' business (so only the sound can say they are hers).
  assert.equal(isEchoOfReply(GARBLED, R4), false); assert.equal(allWordsHers(GARBLED, R4), false);
  assert.equal(echoOfHerReply(GARBLED, 101_400, r4, 102_000), null, 'the page-clock rule alone does not catch it');
  // Audio began inside her playback (73,020 against her end 73,500), its text 1.4 s after she stopped: hers.
  const j = judgeHerTurn(GARBLED, 101_400, r4, 102_000, [73_020, 73_800]);
  assert.equal(j?.kind, 'drop'); assert.equal(j!.rule, 'playback-start'); assert.equal(j!.clock, 'voice');
  assert.ok(Object.values(j!.d).every(v => typeof v === 'number' || typeof v === 'boolean'), 'numbers only');
  assert.equal(j!.d.beganDuringPlayback, true);
  // However late its text arrives.
  assert.equal(judgeHerTurn(GARBLED, 109_000, r4, 112_000, [73_020, 73_800])?.rule, 'playback-start');
  // The clock's error margin: begun within it of her end, still hers.
  assert.equal(judgeHerTurn(GARBLED, 101_400, r4, 102_000, [END + VOICE_CLOCK_ERROR_MS, END + 500])?.rule, 'playback-start');
  // It must also END with her (within ECHO_TAIL_WORDS_MS of her end): audio that began in her last moments and runs on is his.
  assert.equal(judgeHerTurn(GARBLED, 101_400, r4, 102_000, [END - 167, END + 2300]), null, 'u14 shape: began 167 ms before her end, ended 2,300 ms after');
  assert.equal(judgeHerTurn(GARBLED, 101_400, r4, 102_000, [73_020, END + 1000]), null, 'began in her playback, ended 1,000 ms after her end: his');
  assert.equal(judgeHerTurn(GARBLED, 101_400, r4, 102_000, [73_020, END + 600])?.rule, 'playback-start', 'at the edge: still hers');
  assert.equal(judgeHerTurn(GARBLED, 101_400, r4, 102_000, [73_020, END + 601]), null);
  // Her playback still running: the same.
  assert.equal(judgeHerTurn(GARBLED, 99_000, heardAt(R4, START, null), 99_500, [60_000, 62_000])?.rule, 'playback-start');
  // A confirmed interruption of hers: his, whatever its words.
  assert.equal(judgeHerTurn(GARBLED, 101_400, heardAt(R4, START, END, true), 102_000, [73_020, 73_800]), null, 'bargedIn');
  // Audio began after her end plus the margin: his.
  assert.equal(judgeHerTurn(GARBLED, 101_400, r4, 102_000, [END + VOICE_CLOCK_ERROR_MS + 1, END + 3000]), null, 'after her end + margin');
  assert.equal(judgeHerTurn(GARBLED, 101_400, r4, 102_000, [END + 150 + 1, END + 3000]), null);
  // Without her sound or the turn's audio range the rule has nothing to go on.
  assert.equal(judgeHerTurn(GARBLED, 101_400, { ...r4, sound: undefined }, 102_000, [73_020, 73_800]), null);
  assert.equal(judgeHerTurn(GARBLED, 101_400, r4, 102_000), null);
  // Her words in front, then his: his part is kept (a trim, not a drop), whether her lead is long or short.
  const LEAD = 'the slow trip to the far storeroom is saved for the rare ones';
  const long = judgeHerTurn(`${LEAD}. ${HIS_QUESTION}`, 101_400, r4, 102_000, [72_900, 80_000]);
  assert.equal(long?.kind, 'trim'); assert.equal(long!.kind === 'trim' && long!.kept, HIS_QUESTION);
  const short = judgeHerTurn(`for the rare ones. ${HIS_QUESTION}`, 101_400, r4, 102_000, [73_020, 80_000]);
  assert.equal(short?.kind, 'trim', 'a short lead of hers, begun in her playback: trimmed'); assert.equal(short!.kind === 'trim' && short!.kept, HIS_QUESTION);
  // His own question, begun after her playback: not touched.
  assert.equal(judgeHerTurn(HIS_QUESTION, 101_400, r4, 102_000, [END + 400, END + 3000]), null);
});

/* ── the session: adapter + controller against a scripted LocAI Voice ── */
let push: (e: HelperEvent) => void = () => {};
const commands: Array<Record<string, unknown>> = [];
let endPlayback = true;
let audibleFor = 0, skew = 0;
let voice: { micAt: number; startAt: number; endAt: number } = { micAt: MIC_AT, startAt: START, endAt: END };
const playing = new Map<string, string>();
const stampAt = (ms: number) => ({ at: voice.micAt + ms });
const bridge: SpeechBridge = {
  get: async () => ({ ok: true, status: 200, body: { running: true, ready: true } }),
  post: async (path, body) => {
    const b = (body ?? {}) as Record<string, unknown>;
    if (path === '/tai/speech/command') {
      commands.push(b);
      if (b.cmd === 'hello') setTimeout(() => push({ type: 'ready', transcriberAvailable: true, fixture: true }), 1);
      if (b.cmd === 'start') setTimeout(() => push({ type: 'micStarted', ...stampAt(0) }), 1);
      if (b.cmd === 'speak') {
        const id = String(b.utteranceId); playing.set(id, String(b.text));
        setTimeout(() => { push({ type: 'ttsStarted', utteranceId: id, ...stampAt(voice.startAt) }); skew += audibleFor; }, 1);
        if (endPlayback) setTimeout(() => endUtterance(id), 3);
      }
    }
    return { ok: true, status: 200, body: { ok: true, running: true } };
  },
  events: async (onEvent, signal) => { push = onEvent; await new Promise<void>(r => signal.addEventListener('abort', () => r(), { once: true })); },
};
function endUtterance(id: string) { const text = playing.get(id); if (text != null && playing.delete(id)) push({ type: 'ttsEnded', utteranceId: id, completed: true, heardText: text, heardMs: 5, ...stampAt(voice.endAt) }); }
const asked: string[] = [];
const answers: string[] = [];
const responder: TaiResponder = { source: 'fixture', label: 'scripted', async respond(text) { asked.push(text); return answers.length ? answers.shift()! : 'Okay.'; } };
const records: Array<Record<string, unknown>> = [];
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const until = async (f: () => boolean, label: string, ms = 3000) => { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) throw new Error(`Timed out: ${label}`); await sleep(5); } };
const timing = (closedOn: 'final' | 'provisional') => ({ closedOn, partialTurnDelayMs: 1600, finalTurnDelayMs: 900, appliedRevision: 1, pending: false });
async function session() {
  commands.length = 0; asked.length = 0; records.length = 0; playing.clear(); endPlayback = true; skew = 0; answers.length = 0;
  voice = { micAt: MIC_AT, startAt: START, endAt: END }; audibleFor = CONTINUATION_MS + 100;
  const c = new TaiSessionController({ adapters: { 'apple-local': () => createAppleSpeechAdapter({ bridge, responder, now: () => Date.now() + skew, recordDecision: d => records.push(d), speechTimeoutMs: 3000 }) } });
  await c.start('apple-local'); await sleep(10);
  return c;
}
const users = (c: TaiSessionController) => c.getSnapshot().turns.filter(t => t.role === 'user') as TaiUserTurnV1[];
const replies = (c: TaiSessionController) => c.getSnapshot().turns.filter(t => t.role === 'assistant') as TaiAssistantTurnV1[];
function hearSound(id: string, text: string, audio: [number, number]) {
  const w = text.split(/\s+/);
  for (let i = 2; i <= w.length; i += 3) push({ type: 'partial', turnId: id, text: w.slice(0, i).join(' ') });
  push({ type: 'partial', turnId: id, text });
  push({ type: 'final', turnId: id, text, provisional: false, timing: timing('final'), audioMs: audio });
}
/** Ty's first question; her 18-second reply plays. `during` runs while it plays (before it ends). */
async function firstReply(c: TaiSessionController, during?: () => Promise<void> | void) {
  endPlayback = false; answers.push(R4);
  hearSound('apple-u1', 'How does a cache work?', [40_000, 42_000]);
  await until(() => playing.size === 1 && replies(c).some(r => r.playbackStartedAt != null), 'her reply is playing');
  if (during) await during();
  endPlayback = true; for (const id of [...playing.keys()]) endUtterance(id);
  await until(() => replies(c)[0]?.delivery === 'heard', 'her reply played');
}
/** LocAI Voice heard speech over her playback and dropped it: her own words held, then echoSuppressed. */
function suppressedOverHer(id: string, words: string) {
  push({ type: 'partial', turnId: id, text: words.split(' ')[0], held: true });
  push({ type: 'partial', turnId: id, text: words, held: true });
  push({ type: 'echoSuppressed', turnId: id, reason: 'playback-turn-without-confirmed-interruption' });
}

for (const gain of ['raised gain', 'old gain'] as const) {
  await provesAsync({ ...C, id: `v6884.a5.u8_the_late_turn_begun_in_her_playback_is_not_answered_${gain.replace(' ', '_')}`, sourceRef: 'appleSpeechAdapter.ts onFinal judgeHerTurn rule playback-start → dropEcho; echoSuppressed (playback-turn-without-confirmed-interruption); record echo-dropped' }, async () => {
    const c = await session();
    const dropsBefore = echoDropStats.dropped;
    await firstReply(c, gain === 'raised gain' ? async () => {
      // Two turns LocAI Voice heard over her and suppressed (her own opening words, so nothing is joined to the turn before).
      suppressedOverHer('apple-u6', 'honestly the simplest way to picture');
      suppressedOverHer('apple-u7', 'a small shelf by the door where');
      await sleep(30);
    } : undefined);
    assert.equal(asked.length, 1); assert.equal(replies(c).length, 1);
    records.length = 0;
    // 1.4 s after her last segment: a final whose audio began inside her playback (73,020 < 73,500), her words garbled.
    skew += 1400;
    hearSound('apple-u8', GARBLED, [73_020, 73_800]);
    await sleep(120);
    assert.equal(asked.length, 1, 'no second reply: the responder was not asked again');
    assert.equal(replies(c).length, 1, 'no second reply turn');
    assert.ok(!users(c).some(u => u.id === 'apple-u8'), 'never shown as his turn'); assert.equal(users(c).length, 1);
    const dropped = records.filter(r => r.kind === 'echo-dropped');
    assert.equal(dropped.length, 1, JSON.stringify(records)); assert.equal(dropped[0].rule, 'playback-start'); assert.equal(dropped[0].clock, 'voice');
    assert.ok(!JSON.stringify(dropped[0]).includes('ceash'), 'numbers and codes, not words');
    assert.equal(echoDropStats.dropped - dropsBefore, 1);
    // A later result for the same audio is absorbed, not made his turn.
    push({ type: 'final', turnId: 'apple-u8', text: GARBLED, provisional: false, revision: 1, timing: timing('final'), audioMs: [73_020, 73_800] });
    await sleep(40); assert.equal(asked.length, 1);
    await c.stop();
  });
}

await provesAsync({ ...C, id: 'v6884.a5.u11_a_final_whose_partials_were_held_with_no_barge_in_is_not_answered', sourceRef: 'appleSpeechAdapter.ts UNSURE_NOT_ANSWERED, withholdUnsure (record unsure-not-answered, unsureWithheldStats)' }, async () => {
  const c = await session();
  await firstReply(c);
  records.length = 0;
  const before = withheld();
  // LocAI Voice held the words over her playback (partial held:true) and never confirmed an interruption; the final is one character.
  push({ type: 'partial', turnId: 'apple-u11', text: 'A', held: true });
  push({ type: 'final', turnId: 'apple-u11', text: 'A', provisional: false, timing: timing('final') });
  await sleep(150);
  assert.equal(asked.length, 1, 'not answered'); assert.equal(replies(c).length, 1);
  const r = records.filter(x => x.kind === 'unsure-not-answered');
  assert.equal(r.length, 1, JSON.stringify(records)); assert.equal(r[0].unsure, 'held-during-playback'); assert.equal(r[0].turnId, 'apple-u11'); assert.equal(r[0].chars, 1);
  assert.equal(withheld() - before, 1);
  // It is not joined to the turn before either: the turn before is unchanged.
  assert.equal(users(c)[0].text, 'How does a cache work?');
  await c.stop();
});

await provesAsync({ ...C, id: 'v6884.a5.u11_control_a_sentence_said_over_her_with_a_confirmed_barge_in_is_answered_once', sourceRef: 'appleSpeechAdapter.ts bargeIn → heldConfirmed → no held-during-playback mark; judgeHerTurn heard.bargedIn' }, async () => {
  const c = await session();
  endPlayback = false; answers.push(R4);
  hearSound('apple-u1', 'How does a cache work?', [40_000, 42_000]);
  await until(() => playing.size === 1 && replies(c).some(r => r.playbackStartedAt != null), 'her reply is playing');
  records.length = 0;
  const before = withheld();
  const SAID = 'Actually just tell me the very first one';
  // Speech over her, held; then LocAI Voice confirms it as Ty interrupting her; then the final (its audio inside her playback).
  push({ type: 'partial', turnId: 'apple-u11', text: 'Actually just', held: true });
  push({ type: 'partial', turnId: 'apple-u11', text: 'Actually just tell me the', held: true });
  push({ type: 'bargeIn', replyId: replies(c)[0]!.responseId, cause: 'speech' });
  await until(() => replies(c)[0]?.delivery === 'interrupted' || replies(c)[0]?.delivery === 'cancelled', 'Ty talked over her');
  answers.push('The first one is the shelf by the door.');
  push({ type: 'final', turnId: 'apple-u11', text: SAID, provisional: false, timing: timing('final'), audioMs: [60_000, 62_500] });
  await until(() => asked.length === 2, 'answered');
  await sleep(150);
  assert.equal(asked.length, 2, 'answered once'); assert.equal(asked[1], SAID);
  assert.equal(records.filter(x => x.kind === 'unsure-not-answered' || x.kind === 'echo-dropped').length, 0, JSON.stringify(records));
  assert.equal(withheld() - before, 0);
  assert.equal(users(c).at(-1)!.text, SAID);
  await c.stop();
});

/** His question begun in her last moments and running on past her end (u14's shape): answered, never dropped by sound. */
async function runsOnPastHerEnd(text: string, audio: [number, number]) {
  const c = await session();
  await firstReply(c);
  records.length = 0;
  skew += 1400;
  answers.push('Okay, here is the short version.');
  hearSound('apple-u8', text, audio);
  await until(() => asked.length === 2, `answered ${JSON.stringify(records)}`);
  await sleep(100);
  assert.equal(asked[1], text); assert.equal(asked.length, 2);
  assert.equal(records.filter(x => x.kind === 'echo-dropped' || x.kind === 'unsure-not-answered').length, 0, JSON.stringify(records));
  await c.stop();
}
await provesAsync({ ...C, id: 'v6884.a5.u14_shape_began_167_ms_before_her_end_and_ended_2300_ms_after_is_answered', sourceRef: 'appleSpeechAdapter.ts judgeHerTurn playback-start needs audio[1] <= her end + ECHO_TAIL_WORDS_MS' }, () => runsOnPastHerEnd(HIS_QUESTION, [END - 167, END + 2300]));
await provesAsync({ ...C, id: 'v6884.a5.garbled_words_begun_in_her_playback_and_ended_1000_ms_after_her_end_are_his', sourceRef: 'appleSpeechAdapter.ts judgeHerTurn playback-start (audio end)' }, () => runsOnPastHerEnd(GARBLED, [73_020, END + 1000]));

/** His next question, its audio begun after her playback ended: answered, nothing dropped or withheld. */
async function nextQuestion(q: string) {
  const c = await session();
  await firstReply(c);
  records.length = 0;
  skew += 1400;
  answers.push('Queues hold work in order until something is free to do it.');
  hearSound('apple-u8', q, [END + 400, END + 3000]);
  await until(() => asked.length === 2, `his question answered ${JSON.stringify(records)} ${asked.length}`);
  await sleep(100);
  assert.equal(asked[1], q); assert.equal(asked.length, 2);
  assert.equal(records.filter(x => x.kind === 'echo-dropped' || x.kind === 'unsure-not-answered').length, 0, JSON.stringify(records));
  assert.equal(users(c).at(-1)!.text, q);
  await c.stop();
}
await provesAsync({ ...C, id: 'v6884.a5.a_genuine_next_question_begun_after_her_playback_is_answered', sourceRef: 'appleSpeechAdapter.ts judgeHerTurn: no playback-start when the audio began after her end + VOICE_CLOCK_ERROR_MS' }, () => nextQuestion('Tell me about queues please'));
// His first words share a word with her reply ("is", "the"): the adapter holds those partials back itself (echoLike), which is not
// LocAI Voice's `held` mark, so the turn must not be read as 'held-during-playback'.
await provesAsync({ ...C, id: 'v6884.a5.a_genuine_next_question_whose_first_words_look_like_hers_is_answered', sourceRef: 'appleSpeechAdapter.ts echoLike → notePartialSeen(null) vs partialFacts.held → unsure held-during-playback' }, () => nextQuestion(HIS_QUESTION));

finishEvidenceSuite('v6884 A5: echo by sound and unsure turns');
